//! The whole service against a server on 127.0.0.1: the names of the tests end
//! in `.example`, and the guard's lookup leads them to it.

use super::{address::Guard, icon::tests::picture, *};
use image::ImageFormat;
use std::{
    io::{Read, Write},
    net::{SocketAddr, TcpListener, TcpStream},
};

/// A folder of one test, gone with it.
pub(super) struct Folder(PathBuf);

impl Folder {
    pub(super) fn new() -> Self {
        let name = format!("atlas-links-{}", uuid::Uuid::new_v4());
        Self(std::env::temp_dir().join(name))
    }

    pub(super) fn path(&self) -> PathBuf {
        self.0.clone()
    }
}

impl Drop for Folder {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.0);
    }
}

struct Site {
    port: u16,
    asked: Arc<Mutex<Vec<String>>>,
}

impl Site {
    /// Answers each path with the bytes `answer` writes for it.
    fn start(answer: fn(&str, &mut TcpStream)) -> Self {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let port = listener.local_addr().unwrap().port();
        let asked = Arc::new(Mutex::new(Vec::new()));
        let log = asked.clone();
        thread::spawn(move || {
            for stream in listener.incoming() {
                let (mut stream, log) = (stream.unwrap(), log.clone());
                thread::spawn(move || {
                    let mut request = Vec::new();
                    let mut byte = [0];
                    while !request.ends_with(b"\r\n\r\n") {
                        if stream.read(&mut byte).unwrap_or(0) == 0 {
                            return;
                        }
                        request.push(byte[0]);
                    }
                    let request = String::from_utf8_lossy(&request).into_owned();
                    let path = request.split(' ').nth(1).unwrap().to_owned();
                    lock(&log).push(path.clone());
                    answer(&path, &mut stream);
                });
            }
        });
        Self { port, asked }
    }

    fn url(&self, path: &str) -> String {
        format!("http://site.example:{}{path}", self.port)
    }

    fn asked(&self, path: &str) -> usize {
        lock(&self.asked)
            .iter()
            .filter(|seen| *seen == path)
            .count()
    }
}

fn send(stream: &mut TcpStream, status: &str, headers: &str, body: &[u8]) {
    let head = format!(
        "HTTP/1.1 {status}\r\ncontent-length: {}\r\nconnection: close\r\n{headers}\r\n",
        body.len()
    );
    let _ = stream.write_all(head.as_bytes());
    let _ = stream.write_all(body);
}

const HTML: &str = "content-type: text/html; charset=utf-8\r\n";

fn answer(path: &str, stream: &mut TcpStream) {
    match path {
        "/" | "/other" | "/slow" => {
            if path == "/slow" {
                thread::sleep(Duration::from_millis(300));
            }
            let page = "<title>Имя</title><link rel=icon href=/broken.png sizes=48x48>\
                <link rel=icon href=/icon.png>";
            send(stream, "200 OK", HTML, page.as_bytes());
        }
        "/icon.png" => send(stream, "200 OK", "", &picture(32, ImageFormat::Png)),
        "/refused" => send(
            stream,
            "403 Forbidden",
            HTML,
            b"<title>Just a moment</title>",
        ),
        "/file.pdf" => send(
            stream,
            "200 OK",
            "content-type: application/pdf\r\n",
            b"%PDF",
        ),
        "/moved" => send(stream, "302 Found", "location: /\r\n", b""),
        "/loop" => send(stream, "302 Found", "location: /loop\r\n", b""),
        "/inside" => send(stream, "302 Found", "location: http://10.0.0.1/\r\n", b""),
        "/scheme" => send(stream, "302 Found", "location: file:///etc/passwd\r\n", b""),
        "/hang" => {
            let _ = stream.write_all(b"HTTP/1.1 200 OK\r\ncontent-type: text/html\r\n\r\n");
            thread::sleep(Duration::from_secs(3));
        }
        "/endless" | "/endless.png" => {
            let _ = stream.write_all(format!("HTTP/1.1 200 OK\r\n{HTML}\r\n").as_bytes());
            while stream.write_all(&[b' '; 65536]).is_ok() {}
        }
        // Says its name, and then never ends.
        "/head" => {
            let page = format!("HTTP/1.1 200 OK\r\n{HTML}\r\n<head><title>Имя</title></head>");
            let _ = stream.write_all(page.as_bytes());
            thread::sleep(Duration::from_secs(3));
        }
        _ => send(stream, "404 Not Found", HTML, b"<title>404</title>"),
    }
}

fn local() -> Fetcher {
    Fetcher::with(Guard {
        lookup: |netloc| {
            let port = netloc.rsplit(':').next().unwrap().parse().unwrap();
            let host = if netloc.starts_with("10.") {
                [10, 0, 0, 1]
            } else {
                [127, 0, 0, 1]
            };
            Ok(vec![SocketAddr::from((host, port))])
        },
        allow_loopback: true,
    })
}

fn ask_all(previews: &Previews, urls: &[String]) -> Vec<Preview> {
    let (sender, answers) = mpsc::channel();
    for (index, url) in urls.iter().enumerate() {
        let sender = sender.clone();
        previews.ask(url.clone(), move |preview| {
            let _ = sender.send((index, preview));
        });
    }
    let mut found: Vec<_> = urls
        .iter()
        .map(|_| answers.recv_timeout(Duration::from_secs(15)).unwrap())
        .collect();
    found.sort_by_key(|(index, _)| *index);
    found.into_iter().map(|(_, preview)| preview).collect()
}

#[test]
fn a_link_gets_its_name_and_icon_once() {
    let (site, folder) = (Site::start(answer), Folder::new());
    let previews = Previews::start(local(), Some(folder.path()));
    // The same address twice at once, and its neighbours on the same site.
    let slow = site.url("/slow");
    let urls = [slow.clone(), slow, site.url("/"), site.url("/other")];
    for preview in ask_all(&previews, &urls) {
        assert_eq!(preview.title.as_deref(), Some("Имя"));
        let icon = preview.icon.expect("the second icon is a picture");
        assert!(icon.starts_with("data:image/png;base64,"));
    }
    assert_eq!(site.asked("/slow"), 1);
    assert_eq!(site.asked("/icon.png"), 1);
    // The next run answers from the disk.
    let previews = Previews::start(local(), Some(folder.path()));
    assert!(ask_all(&previews, &urls)[0].icon.is_some());
    assert_eq!(site.asked("/slow"), 1);
    assert_eq!(site.asked("/"), 1);
}

#[test]
fn an_answer_comes_for_what_has_no_preview() {
    let site = Site::start(answer);
    let previews = Previews::start(local(), None);
    let urls = ["file:///etc/passwd", "просто текст", "http://localhost/"].map(String::from);
    for preview in ask_all(&previews, &urls) {
        assert_eq!(preview, Preview::default());
    }
    let urls = ["/refused", "/file.pdf", "/loop"].map(|path| site.url(path));
    for preview in ask_all(&previews, &urls) {
        assert_eq!(preview.title, None);
    }
    // A failure is remembered: asking again costs the site nothing.
    ask_all(&previews, &urls);
    assert_eq!(site.asked("/refused"), 1);
    assert_eq!(site.asked("/loop"), 6);
}

fn page(site: &Site, path: &str, time: Duration) -> Result<fetch::Answer, String> {
    let url = address::parse(&site.url(path)).unwrap();
    local().page(&url, Instant::now() + time)
}

#[test]
fn redirects_are_followed_only_where_a_link_may_lead() {
    let site = Site::start(answer);
    let time = Duration::from_secs(5);
    assert_eq!(
        page(&site, "/moved", time).unwrap().title.as_deref(),
        Some("Имя")
    );
    for (path, reason) in [
        ("/loop", "too many redirects"),
        ("/scheme", "a redirect to no web address"),
        ("/inside", "permission denied"),
    ] {
        let error = page(&site, path, time).err().unwrap();
        assert!(error.contains(reason), "{path}: {error}");
        assert!(!error.contains("http"), "the log keeps no address: {error}");
    }
}

#[test]
fn the_app_itself_never_reaches_a_local_server() {
    let site = Site::start(answer);
    let url = Url::parse(&format!("http://127.0.0.1:{}/", site.port)).unwrap();
    let deadline = Instant::now() + Duration::from_secs(5);
    assert!(Fetcher::new().page(&url, deadline).is_err());
    assert_eq!(site.asked("/"), 0);
}

#[test]
fn a_site_cannot_hold_or_flood_a_worker() {
    let site = Site::start(answer);
    let started = Instant::now();
    assert!(page(&site, "/hang", Duration::from_millis(400)).is_err());
    assert!(started.elapsed() < Duration::from_secs(2));
    // Past the limit the page is read for what it has said: nothing.
    assert_eq!(
        page(&site, "/endless", Duration::from_secs(10))
            .unwrap()
            .title,
        None
    );
    let url = Url::parse(&site.url("/endless.png")).unwrap();
    let error = local().icon(&url, Instant::now() + Duration::from_secs(10));
    assert_eq!(error.unwrap_err(), "too large");
    // The name is enough: the rest of the page is not waited for.
    let started = Instant::now();
    let named = page(&site, "/head", Duration::from_secs(10)).unwrap();
    assert_eq!(named.title.as_deref(), Some("Имя"));
    assert!(started.elapsed() < Duration::from_secs(2));
}

#[test]
fn a_demo_never_writes_into_the_real_folder() {
    let nowhere = |_: &str| None;
    assert_eq!(folder_from(true, &nowhere), None);
    let home = |key: &str| (key != "MUNDUS_DATA_DIR").then(|| PathBuf::from("/home"));
    assert_eq!(folder_from(true, &home), None);
    assert!(folder_from(false, &home).unwrap().starts_with("/home"));
    let given = |_: &str| Some(PathBuf::from("/run"));
    for demo in [true, false] {
        let folder = folder_from(demo, &given).unwrap();
        assert_eq!(folder, PathBuf::from("/run/Atlas Dev/link-previews"));
    }
}

/// The real sites, by hand:
/// `cargo test link_preview::tests::real_sites -- --ignored --nocapture`.
#[test]
#[ignore = "goes to the internet"]
fn real_sites() {
    let folder = Folder::new();
    let previews = Previews::start(Fetcher::new(), Some(folder.path()));
    let sites = std::env::var("ATLAS_TEST_LINKS").unwrap_or_else(|_| {
        "https://github.com/longbridge/gpui-component https://habr.com/ru/articles/ \
         https://ru.wikipedia.org/wiki/Rust https://www.youtube.com/watch?v=dQw4w9WgXcQ"
            .into()
    });
    for url in sites.split_whitespace() {
        for visit in ["network", "cache"] {
            let started = Instant::now();
            let preview = ask_all(&previews, &[url.to_owned()]).remove(0);
            eprintln!(
                "{url} [{visit}, {} ms] {:?}, icon: {:?} bytes",
                started.elapsed().as_millis(),
                preview.title,
                preview.icon.as_ref().map(String::len)
            );
            if let (Some(icon), Ok(out)) = (&preview.icon, std::env::var("ATLAS_TEST_OUT")) {
                let (_, bytes) = nsh_core::image::decode_data_uri(icon).unwrap();
                let host = Url::parse(url).unwrap().host_str().unwrap().to_owned();
                std::fs::write(format!("{out}/{host}.png"), bytes).unwrap();
            }
        }
    }
}
