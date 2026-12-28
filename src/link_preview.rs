//! What stands beside a link in a note: the page's name and the site's icon,
//! asked from the site itself. No icon service is involved: nobody but the site
//! learns where the person links to.
//!
//! The page is somebody else's, so everything about it is bounded: where a
//! request may go (`address.rs`), how long and how much it may answer
//! (`fetch.rs`), and what is read out of it (`page.rs`, `icon.rs`). The answers
//! are kept on disk for a while (`cache.rs`).
//!
//! One thread takes the questions and answers from the cache at once; the few
//! workers behind it are the only ones that wait for the network.

mod address;
mod cache;
mod fetch;
mod icon;
mod page;
#[cfg(test)]
mod tests;

use std::{
    collections::HashMap,
    panic::{catch_unwind, AssertUnwindSafe},
    path::PathBuf,
    sync::{mpsc, Arc, Mutex, MutexGuard, PoisonError},
    thread,
    time::{Duration, Instant},
};

use url::Url;

use cache::{Cache, Entry};
pub(crate) use fetch::Fetcher;
pub(crate) use icon::dark;

/// Sites asked at the same time.
const WORKERS: usize = 4;
/// How long the page may take, its redirects included.
const PAGE_TIME: Duration = Duration::from_secs(10);
/// How long the icon may take on top, every candidate together.
const ICON_TIME: Duration = Duration::from_secs(6);
/// Icon files tried before the site is said to have none.
const ICON_TRIES: usize = 4;

/// What the site said; `None` where it said nothing usable.
#[derive(Clone, Debug, Default, PartialEq)]
pub(crate) struct Preview {
    pub title: Option<String>,
    /// A PNG as a data URI.
    pub icon: Option<String>,
}

type Reply = Box<dyn FnOnce(Preview) + Send>;

/// The running service. Dropping it ends its threads once their work is done.
pub(crate) struct Previews {
    questions: mpsc::Sender<(String, Reply)>,
}

struct Shared {
    fetcher: Fetcher,
    cache: Cache,
    /// Who waits for each address being asked right now.
    waiting: Mutex<HashMap<String, Vec<Reply>>>,
    /// Held while a site's icon is fetched, so ten links to one site fetch it
    /// once. Sites share the locks by hash: the set never grows.
    icon_locks: [Mutex<()>; 16],
}

impl Previews {
    pub(crate) fn start(fetcher: Fetcher, folder: Option<PathBuf>) -> Self {
        let shared = Arc::new(Shared {
            fetcher,
            cache: Cache::new(folder),
            waiting: Mutex::default(),
            icon_locks: Default::default(),
        });
        let (jobs, queue) = mpsc::channel::<(String, Url)>();
        let queue = Arc::new(Mutex::new(queue));
        for _ in 0..WORKERS {
            let (queue, shared) = (queue.clone(), shared.clone());
            thread::spawn(move || loop {
                // The guard goes with this statement: the next worker waits
                // for a job, not for this one's network.
                let job = lock(&queue).recv();
                let Ok((key, url)) = job else { return };
                shared.work(&key, &url);
            });
        }
        let (questions, asked) = mpsc::channel::<(String, Reply)>();
        thread::spawn(move || {
            for (text, reply) in asked {
                let Some(url) = address::parse(&text) else {
                    reply(Preview::default());
                    continue;
                };
                let key = url.as_str().to_owned();
                if let Some(preview) = shared.cached(&key) {
                    reply(preview);
                    continue;
                }
                let mut waiting = lock(&shared.waiting);
                if let Some(others) = waiting.get_mut(&key) {
                    others.push(reply);
                } else {
                    waiting.insert(key.clone(), vec![reply]);
                    let _ = jobs.send((key, url));
                }
            }
        });
        Self { questions }
    }

    /// `reply` is called once, on another thread, whatever comes of it.
    pub(crate) fn ask(&self, url: String, reply: impl FnOnce(Preview) + Send + 'static) {
        let _ = self.questions.send((url, Box::new(reply)));
    }
}

impl Shared {
    fn work(&self, key: &str, url: &Url) {
        // A decoder that panics on somebody's file must not leave the screen
        // without an answer, nor the pool without a worker.
        let preview = catch_unwind(AssertUnwindSafe(|| {
            // Another worker may have answered between the question and now.
            self.cached(key).unwrap_or_else(|| self.fetch(key, url))
        }))
        .unwrap_or_default();
        let replies = lock(&self.waiting).remove(key).unwrap_or_default();
        for reply in replies {
            reply(preview.clone());
        }
    }

    /// Both halves of the answer from the cache, when both are still fresh.
    fn cached(&self, key: &str) -> Option<Preview> {
        let page = self.cache.page(key).filter(Entry::fresh)?;
        let icon = self.cache.icon(&page.site).filter(Entry::fresh)?;
        Some(Preview {
            title: page.value,
            icon: icon.value,
        })
    }

    fn fetch(&self, key: &str, url: &Url) -> Preview {
        let deadline = Instant::now() + PAGE_TIME;
        let answer = self.fetcher.page(url, deadline);
        let (site, title, links) = match answer {
            Ok(page) => {
                let title = if page.ok {
                    self.cache.keep_page(key, &page.site, page.title.clone());
                    page.title
                } else {
                    self.cache.fail_page(key, &page.site)
                };
                (page.site, title, page.icons)
            }
            Err(error) => {
                report(url, "page", &error);
                // The site did not answer at all: its icon would not either.
                // What an earlier visit left is still the best answer.
                let site = self
                    .cache
                    .page(key)
                    .map_or_else(|| address::site(url), |page| page.site);
                let title = self.cache.fail_page(key, &site);
                let icon = match self.cache.icon(&site) {
                    Some(icon) if icon.fresh() => icon.value,
                    _ => self.cache.fail_icon(&site),
                };
                return Preview { title, icon };
            }
        };
        Preview {
            title,
            icon: self.site_icon(&site, links),
        }
    }

    fn site_icon(&self, site: &str, mut links: Vec<Url>) -> Option<String> {
        let shard = usize::from(cache::digest(site)[0]) % self.icon_locks.len();
        let _turn = lock(&self.icon_locks[shard]);
        if let Some(icon) = self.cache.icon(site).filter(Entry::fresh) {
            return icon.value;
        }
        links.truncate(ICON_TRIES - 1);
        links.extend(Url::parse(site).and_then(|site| site.join("/favicon.ico")));
        let deadline = Instant::now() + ICON_TIME;
        for link in links {
            match self.fetcher.icon(&link, deadline) {
                Ok(icon) => {
                    self.cache.keep_icon(site, &icon);
                    return Some(icon);
                }
                Err(error) => report(&link, "icon", &error),
            }
        }
        self.cache.fail_icon(site)
    }
}

/// One line for the log. Only the host: the rest of an address may carry a key.
fn report(url: &Url, what: &str, error: &str) {
    let host = url.host_str().unwrap_or("data:");
    eprintln!("[atlas-links] {host}: {what}: {error}");
}

fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

/// Where the answers are kept: the data dir this run was given, otherwise the
/// app's own folder. A demo without a data dir of its own keeps them in memory:
/// it must not write into the real one.
pub(crate) fn cache_folder(demo: bool) -> Option<PathBuf> {
    folder_from(demo, &|key| std::env::var_os(key).map(PathBuf::from))
}

fn folder_from(demo: bool, get: &dyn Fn(&str) -> Option<PathBuf>) -> Option<PathBuf> {
    let given = get(crate::brand::DATA_DIR_ENV).filter(|path| !path.as_os_str().is_empty());
    let base = match given {
        Some(path) => path,
        None if demo => return None,
        None => crate::store::config_base(get)?,
    };
    Some(base.join(crate::brand::FOLDER).join("link-previews"))
}
