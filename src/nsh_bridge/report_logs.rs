//! The app's rolling log as a report carries it: the lines of the window the
//! person chose, with the things that point at them taken out.
//!
//! nsh's logger writes one record per line, `<UTC time> <LEVEL> <target>:
//! <message>`, and rolls `app.log` into `app.1.log` … `app.3.log` past 5 MiB
//! (`nsh_engine::logging`; the path is `process.logFile` for a screen). A
//! window is therefore a timestamp comparison, not a byte count: the first
//! token of a line is RFC 3339, so a line older than the cutoff is dropped and
//! the rest kept, oldest file first. A line with no timestamp of its own — a
//! panic's backtrace continues the record above it — stays with that record.
//! When a file holds no timestamp at all (another writer, another format) it is
//! not misread as an empty window: its whole text goes instead, which is the
//! best a foreign format allows, and the tail of it is what survives the size
//! cap below.

use std::{
    path::{Path, PathBuf},
    time::Duration,
};

use chrono::{DateTime, Utc};

/// How many rolled-over files sit beside `app.log`: nsh's logger keeps
/// `app.1.log` up to `app.3.log`.
const ROLLED: u32 = 3;

/// How much of a window a report carries. One can hold megabytes; the endpoint
/// answers 413 to a body it cannot take, and a ticket nobody can read helps
/// nobody, so the newest part of the window is what goes.
pub(super) const MAX_BYTES: usize = 128 * 1024;

/// How much of the end of the log a crash heuristic reads: a start's own first
/// lines sit after the crash, and nothing else does.
const NEWEST_BYTES: usize = 8 * 1024;

/// The lines the rolling log at `log_file` (and the files it rolled into) holds
/// for `span` before `now`, formatted for a report body.
pub(super) fn window(log_file: &Path, span: Duration, now: DateTime<Utc>) -> String {
    let cutoff = now - chrono::Duration::from_std(span).unwrap_or_default();
    let mut kept = String::new();
    for file in files(log_file) {
        let Ok(text) = std::fs::read_to_string(&file) else {
            continue;
        };
        // A file the logger wrote is filtered line by line; one it did not is
        // taken whole (`window`'s note above).
        if text.lines().any(|line| stamp(line).is_some()) {
            let mut keep = false;
            for line in text.lines() {
                if let Some(time) = stamp(line) {
                    keep = time >= cutoff;
                }
                if keep {
                    kept.push_str(line);
                    kept.push('\n');
                }
            }
        } else {
            kept.push_str(&text);
            if !text.ends_with('\n') {
                kept.push('\n');
            }
        }
    }
    tail(&kept).to_owned()
}

/// The end of the rolling log, the newest file that holds anything, as much of it
/// as [`NEWEST_BYTES`].
pub(super) fn newest(log_file: &Path) -> String {
    for file in files(log_file).into_iter().rev() {
        let Ok(text) = std::fs::read_to_string(&file) else {
            continue;
        };
        if !text.trim().is_empty() {
            return tail_of(&text, NEWEST_BYTES).to_owned();
        }
    }
    String::new()
}

/// The record's own time: the first token of a line, when it is an RFC 3339
/// stamp with `Z` as nsh writes it.
fn stamp(line: &str) -> Option<DateTime<Utc>> {
    let token = line.split(' ').next()?;
    if !token.ends_with('Z') || token.len() < 20 {
        return None;
    }
    DateTime::parse_from_rfc3339(token)
        .ok()
        .map(|time| time.with_timezone(&Utc))
}

/// The log file and the rolled-over ones beside it, oldest first.
fn files(log_file: &Path) -> Vec<PathBuf> {
    let stem = log_file
        .file_stem()
        .and_then(|stem| stem.to_str())
        .unwrap_or("app");
    let extension = log_file
        .extension()
        .and_then(|extension| extension.to_str())
        .unwrap_or("log");
    let mut files: Vec<PathBuf> = (1..=ROLLED)
        .rev()
        .map(|index| log_file.with_file_name(format!("{stem}.{index}.{extension}")))
        .collect();
    files.push(log_file.to_path_buf());
    files
}

/// The newest [`MAX_BYTES`] of `text`, cut at a line start so a record arrives
/// whole.
fn tail(text: &str) -> &str {
    tail_of(text, MAX_BYTES)
}

/// The newest `limit` bytes of `text`, cut at a line start.
fn tail_of(text: &str, limit: usize) -> &str {
    if text.len() <= limit {
        return text;
    }
    let mut start = text.len() - limit;
    while start < text.len() && !text.is_char_boundary(start) {
        start += 1;
    }
    let start = text[start..]
        .find('\n')
        .map(|at| start + at + 1)
        .unwrap_or(start);
    &text[start..]
}

/// What identifies the person, taken out of `text`: their home directory and
/// the addresses a log line likes to carry. Applied to the words of the report
/// as well, since a pasted path is the same path.
pub(super) fn redact(text: &str) -> String {
    redact_with(text, &homes())
}

/// The home directory of the run: `HOME` on the unices, `USERPROFILE` on
/// Windows (`HOME` wins, as Git for Windows sets both).
fn homes() -> Vec<String> {
    ["HOME", "USERPROFILE"]
        .iter()
        .filter_map(|name| std::env::var(name).ok())
        .filter(|home| home.trim_end_matches(['/', '\\']).len() > 2)
        .map(|home| home.trim_end_matches(['/', '\\']).to_owned())
        .collect()
}

fn redact_with(text: &str, homes: &[String]) -> String {
    let mut text = text.to_owned();
    for home in homes {
        text = text.replace(home.as_str(), "~");
    }
    redact_addresses(&text)
}

/// IPv4 addresses, and the bracketed IPv6 ones, become `<ip>`. A bare IPv6
/// address is left alone on purpose: every log line carries `12:30:05`-shaped
/// colons, and rewriting those would cost the report its timestamps.
fn redact_addresses(text: &str) -> String {
    let bytes = text.as_bytes();
    let mut out = String::with_capacity(text.len());
    let mut at = 0;
    while at < bytes.len() {
        if bytes[at].is_ascii_digit() {
            let start = at;
            while at < bytes.len() && (bytes[at].is_ascii_digit() || bytes[at] == b'.') {
                at += 1;
            }
            let token = &text[start..at];
            if is_ipv4(token) {
                out.push_str("<ip>");
            } else {
                out.push_str(token);
            }
            continue;
        }
        if bytes[at] == b'[' {
            if let Some(offset) = text[at..].find(']') {
                let inner = &text[at + 1..at + offset];
                if is_ipv6(inner) {
                    out.push_str("<ip>");
                    at += offset + 1;
                    continue;
                }
            }
        }
        // One whole character: the text is UTF-8 and `at` sits on a boundary.
        let length = utf8_len(bytes[at]);
        out.push_str(&text[at..at + length]);
        at += length;
    }
    out
}

fn is_ipv4(token: &str) -> bool {
    let octets: Vec<&str> = token.split('.').collect();
    octets.len() == 4
        && octets.iter().all(|octet| {
            !octet.is_empty()
                && octet.len() <= 3
                && octet.bytes().all(|byte| byte.is_ascii_digit())
                && octet.parse::<u8>().is_ok()
        })
}

fn is_ipv6(inner: &str) -> bool {
    inner.contains(':')
        && inner
            .bytes()
            .all(|byte| byte.is_ascii_hexdigit() || byte == b':' || byte == b'.')
}

/// The length of the UTF-8 sequence a leading byte starts.
fn utf8_len(first: u8) -> usize {
    match first {
        0x00..=0x7f => 1,
        0xc0..=0xdf => 2,
        0xe0..=0xef => 3,
        0xf0..=0xff => 4,
        _ => 1,
    }
}

#[cfg(test)]
#[path = "report_logs_tests.rs"]
mod tests;
