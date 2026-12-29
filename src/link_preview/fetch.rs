//! The requests themselves: a deadline over every redirect and byte, a limit on
//! what is read, and the address check on each hop.
//!
//! An error is a few words for the log and never the address: ureq's own text
//! carries it whole.

use std::{
    io::Read,
    time::{Duration, Instant},
};

use url::Url;

use super::{
    address::{clean, site, Guard},
    icon, page,
};

/// A page is read up to its name; one that hides it past this has none.
const PAGE_BYTES: usize = 2 * 1024 * 1024;
const ICON_BYTES: usize = 1024 * 1024;
const REDIRECTS: usize = 5;
/// Says what asks, in the form sites expect of a reader of link previews.
const AGENT: &str = concat!(
    "Mozilla/5.0 (compatible; Atlas/",
    env!("CARGO_PKG_VERSION"),
    "; link preview)"
);

pub(crate) struct Fetcher {
    agent: ureq::Agent,
    guard: Guard,
}

/// What the site answered about an address.
pub(super) struct Answer {
    /// The site the redirects ended on: the icon is its, not the shortener's.
    pub site: String,
    /// A 2xx: the name is the page's, not that of a refusal.
    pub ok: bool,
    pub title: Option<String>,
    /// The icons the page names, the best first.
    pub icons: Vec<Url>,
}

impl Fetcher {
    pub(crate) fn new() -> Self {
        Self::with(Guard::public())
    }

    pub(super) fn with(guard: Guard) -> Self {
        let agent = ureq::AgentBuilder::new()
            .redirects(0)
            .user_agent(AGENT)
            .resolver(move |netloc: &str| guard.resolve(netloc))
            .build();
        Self { agent, guard }
    }

    pub(super) fn page(&self, url: &Url, deadline: Instant) -> Result<Answer, String> {
        let accept = "text/html,application/xhtml+xml;q=0.9,*/*;q=0.1";
        let (url, response) = self.get(url, accept, deadline)?;
        let mut answer = Answer {
            site: site(&url),
            ok: (200..300).contains(&response.status()),
            title: None,
            icons: Vec::new(),
        };
        // `Content-Type` as ureq reads it, `text/plain` when there is none.
        if !matches!(
            response.content_type(),
            "text/html" | "application/xhtml+xml"
        ) {
            return Ok(answer);
        }
        // `charset()` invents utf-8 when the header names none.
        let charset = response.header("content-type").and_then(|value| {
            value
                .to_ascii_lowercase()
                .split_once("charset=")
                .map(|(_, name)| name.trim_matches([' ', '"', '\'', ';']).to_owned())
        });
        let page = read_page(response.into_reader(), charset.as_deref())?;
        answer.title = page.title();
        answer.icons = page.icons(&url);
        Ok(answer)
    }

    /// The icon behind `url` as a PNG data URI.
    pub(super) fn icon(&self, url: &Url, deadline: Instant) -> Result<String, String> {
        if url.scheme() == "data" {
            let (_, bytes) = nsh_core::image::decode_data_uri(url.as_str())?;
            return icon::png(&bytes);
        }
        let (_, response) = self.get(url, "image/*,*/*;q=0.1", deadline)?;
        if !(200..300).contains(&response.status()) {
            return Err(format!("status {}", response.status()));
        }
        let mut bytes = Vec::new();
        response
            .into_reader()
            .take(ICON_BYTES as u64 + 1)
            .read_to_end(&mut bytes)
            .map_err(|error| error.kind().to_string())?;
        if bytes.len() > ICON_BYTES {
            return Err("too large".into());
        }
        icon::png(&bytes)
    }

    /// The answer at the end of the redirects, and the address it came from.
    fn get(
        &self,
        url: &Url,
        accept: &str,
        deadline: Instant,
    ) -> Result<(Url, ureq::Response), String> {
        let mut url = clean(url.clone()).ok_or("not a web address")?;
        for _ in 0..=REDIRECTS {
            if !self.guard.allows_name(&url) {
                return Err("a local name".into());
            }
            let left = deadline.saturating_duration_since(Instant::now());
            if left < Duration::from_millis(1) {
                return Err("out of time".into());
            }
            let answer = self
                .agent
                .request_url("GET", &url)
                .timeout(left)
                .set("accept", accept)
                .set("accept-language", "ru,en;q=0.8")
                .call();
            let response = match answer {
                Ok(response) | Err(ureq::Error::Status(_, response)) => response,
                Err(ureq::Error::Transport(error)) => return Err(reason(&error)),
            };
            let target = response
                .header("location")
                .filter(|_| matches!(response.status(), 301 | 302 | 303 | 307 | 308));
            let Some(target) = target else {
                return Ok((url, response));
            };
            url = url
                .join(target)
                .ok()
                .and_then(clean)
                .ok_or("a redirect to no web address")?;
        }
        Err("too many redirects".into())
    }
}

/// What went wrong, without ureq's text: it starts with the whole address.
fn reason(error: &ureq::Transport) -> String {
    let cause = std::error::Error::source(error)
        .and_then(|source| source.downcast_ref::<std::io::Error>())
        .map(|source| source.kind().to_string());
    match cause {
        Some(cause) => format!("{}: {cause}", error.kind()),
        None => error.kind().to_string(),
    }
}

/// Reads until the page has said its name. Everything a preview needs stands in
/// `<head>`, and the body behind it is often most of a megabyte.
fn read_page(mut body: impl Read, charset: Option<&str>) -> Result<page::Page, String> {
    let mut bytes = Vec::new();
    let mut chunk = [0; 16 * 1024];
    let mut searched = 0;
    loop {
        let room = chunk.len().min(PAGE_BYTES - bytes.len());
        let read = match body.read(&mut chunk[..room]) {
            Ok(read) => read,
            // A page cut short by the deadline may have said enough.
            Err(_) if !bytes.is_empty() => 0,
            Err(error) => return Err(error.kind().to_string()),
        };
        bytes.extend_from_slice(&chunk[..read]);
        if read == 0 {
            return Ok(page::read(&bytes, charset));
        }
        // The mark may sit in a script's text, so the parser has the last word.
        let from = searched.max(6) - 6;
        let ends = bytes[from..]
            .windows(6)
            .any(|part| part.eq_ignore_ascii_case(b"</head"));
        searched = bytes.len();
        if ends {
            let page = page::read(&bytes, charset);
            if page.head_ended && page.title().is_some() {
                return Ok(page);
            }
        }
    }
}
