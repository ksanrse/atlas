//! Where a preview may go: http and https, to a public address. The check sits
//! in the resolver, on the very addresses the connection then uses, so neither
//! a redirect nor a public name that points inside gets past it.

use std::{
    io,
    net::{IpAddr, Ipv4Addr, Ipv6Addr, SocketAddr, ToSocketAddrs},
    sync::mpsc,
    thread,
    time::Duration,
};

use url::{Host, Url};

/// An address longer than this is not something a person links to.
const MAX_LENGTH: usize = 4096;
/// The system's resolver has no deadline of its own.
const LOOKUP_TIME: Duration = Duration::from_secs(5);

/// Names that are only ever a machine nearby. Refused before the lookup: on
/// macOS asking for a `.local` name raises the local network prompt.
const LOCAL_NAMES: [&str; 6] = [
    "localhost",
    "local",
    "internal",
    "lan",
    "home.arpa",
    "localdomain",
];

/// `text` as an address a preview may ask for. The fragment never reaches a
/// server, and a name and password in the address are not ours to send.
pub(super) fn parse(text: &str) -> Option<Url> {
    if text.len() > MAX_LENGTH {
        return None;
    }
    clean(Url::parse(text.trim()).ok()?)
}

/// The same for an address a page or a redirect gave.
pub(super) fn clean(mut url: Url) -> Option<Url> {
    if !matches!(url.scheme(), "http" | "https") || url.as_str().len() > MAX_LENGTH {
        return None;
    }
    url.set_fragment(None);
    url.set_username("").ok()?;
    url.set_password(None).ok()?;
    Some(url)
}

/// The site an address belongs to, as its icon is kept: scheme, host and port.
pub(super) fn site(url: &Url) -> String {
    url.origin().ascii_serialization()
}

type Lookup = fn(&str) -> io::Result<Vec<SocketAddr>>;

/// Decides which addresses a request may connect to.
#[derive(Clone, Copy)]
pub(super) struct Guard {
    pub lookup: Lookup,
    /// Lets the tests reach their own server on 127.0.0.1; [`Guard::public`]
    /// is what the app runs with.
    pub allow_loopback: bool,
}

impl Guard {
    pub(super) fn public() -> Self {
        Self {
            lookup: |netloc| netloc.to_socket_addrs().map(Iterator::collect),
            allow_loopback: false,
        }
    }

    /// Whether the name itself may be asked for at all.
    pub(super) fn allows_name(&self, url: &Url) -> bool {
        match url.host() {
            Some(Host::Domain(name)) => {
                let name = name.trim_end_matches('.');
                name.contains('.')
                    && !LOCAL_NAMES.iter().any(|local| {
                        name.strip_suffix(local)
                            .is_some_and(|rest| rest.is_empty() || rest.ends_with('.'))
                    })
            }
            Some(_) => true,
            None => false,
        }
    }

    /// The public addresses behind `netloc` (`host:port`), and an error when
    /// there are none.
    pub(super) fn resolve(&self, netloc: &str) -> io::Result<Vec<SocketAddr>> {
        let host = netloc.rsplit_once(':').map_or(netloc, |(host, _)| host);
        let literal = host.trim_matches(['[', ']']).parse::<IpAddr>().is_ok();
        let (sender, answer) = mpsc::channel();
        let (lookup, asked) = (self.lookup, netloc.to_owned());
        thread::spawn(move || sender.send(lookup(&asked)));
        let mut found = answer
            .recv_timeout(LOOKUP_TIME)
            .map_err(|_| io::Error::from(io::ErrorKind::TimedOut))??;
        found.retain(|address| {
            let ip = address.ip();
            public(ip) || (!literal && stand_in(ip)) || (self.allow_loopback && ip.is_loopback())
        });
        if found.is_empty() {
            return Err(io::Error::from(io::ErrorKind::PermissionDenied));
        }
        // ureq tries them one after another: a network that announces IPv6 and
        // drops it would eat the time of the IPv4 address behind it.
        found.sort_by_key(SocketAddr::is_ipv6);
        Ok(found)
    }
}

/// VPN clients with their own DNS (Clash, sing-box) answer every name with an
/// address of 198.18.0.0/15 and connect it on the far side. The range is no
/// private network, so a name may resolve to it; written out in a link it is
/// refused like the rest.
fn stand_in(ip: IpAddr) -> bool {
    matches!(ip, IpAddr::V4(ip) if ip.octets()[0] == 198 && ip.octets()[1] & 0xfe == 18)
}

fn public(ip: IpAddr) -> bool {
    match ip {
        IpAddr::V4(ip) => public_v4(ip),
        IpAddr::V6(ip) => public_v6(ip),
    }
}

/// Everything but the ranges IANA keeps from the public internet.
fn public_v4(ip: Ipv4Addr) -> bool {
    let [a, b, c, _] = ip.octets();
    !(ip.is_private()
        || ip.is_loopback()
        || ip.is_link_local()
        || ip.is_documentation()
        || a == 0
        || a >= 224
        || (a == 100 && b & 0xc0 == 64)
        || (a == 192 && b == 0 && c == 0)
        || (a == 192 && b == 88 && c == 99)
        || (a == 198 && b & 0xfe == 18))
}

/// Global unicast only, and an address that carries an IPv4 one inside is as
/// public as that one.
fn public_v6(ip: Ipv6Addr) -> bool {
    if let Some(inner) = ip.to_ipv4_mapped() {
        return public_v4(inner);
    }
    let parts = ip.segments();
    let embedded = |high: u16, low: u16| {
        let ([a, b], [c, d]) = (high.to_be_bytes(), low.to_be_bytes());
        public_v4(Ipv4Addr::new(a, b, c, d))
    };
    match parts {
        // NAT64: how an IPv6-only network reaches IPv4 sites.
        [0x64, 0xff9b, 0, 0, 0, 0, high, low] => embedded(high, low),
        // 6to4.
        [0x2002, high, low, ..] => embedded(high, low),
        // Teredo and the rest of the protocol block, documentation.
        [0x2001, second, ..] if second < 0x200 || second == 0xdb8 => false,
        [0x3fff, second, ..] if second < 0x1000 => false,
        [first, ..] => first & 0xe000 == 0x2000,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn guard(lookup: Lookup) -> Guard {
        Guard {
            lookup,
            ..Guard::public()
        }
    }

    #[test]
    fn only_web_addresses_are_asked_for() {
        for text in [
            "file:///etc/passwd",
            "ftp://example.com/",
            "javascript:alert(1)",
            "example.com",
            "",
        ] {
            assert_eq!(parse(text), None, "{text}");
        }
        assert_eq!(parse(&format!("https://e.com/{}", "a".repeat(5000))), None);
        let url = parse(" https://me:secret@Example.com/a?b=c#part ").unwrap();
        assert_eq!(url.as_str(), "https://example.com/a?b=c");
        assert_eq!(site(&url), "https://example.com");
    }

    #[test]
    fn private_addresses_are_refused() {
        for text in [
            "127.0.0.1",
            "10.1.2.3",
            "172.16.0.1",
            "172.31.255.1",
            "192.168.0.1",
            "169.254.169.254",
            "100.64.0.1",
            "0.0.0.0",
            "224.0.0.1",
            "255.255.255.255",
            "198.18.0.1",
            "::1",
            "::",
            "fe80::1",
            "fc00::1",
            "fd12::1",
            "ff02::1",
            "::ffff:127.0.0.1",
            "::ffff:192.168.0.1",
            "64:ff9b::a00:1",
            "2002:7f00:1::",
            "2001:db8::1",
            "2001::1",
        ] {
            assert!(!public(text.parse().unwrap()), "{text}");
        }
        for text in [
            "8.8.8.8",
            "172.130.18.192",
            "100.128.0.1",
            "198.20.0.1",
            "2a02:ec80:300:ed1a::1",
            "2001:4860:4860::8888",
            "64:ff9b::808:808",
        ] {
            assert!(public(text.parse().unwrap()), "{text}");
        }
    }

    /// The URL parser has already turned `2130706433` and `0x7f.1` into
    /// 127.0.0.1 by the time the guard sees them.
    #[test]
    fn a_literal_address_goes_through_the_same_check() {
        for text in [
            "http://127.0.0.1:8080/",
            "http://2130706433/",
            "http://0x7f.1/",
            "http://[::1]/",
            "http://192.168.1.1/",
            "http://198.18.0.1/",
        ] {
            let url = parse(text).unwrap();
            let netloc = format!("{}:{}", url.host_str().unwrap(), 80);
            let error = Guard::public().resolve(&netloc).unwrap_err();
            assert_eq!(error.kind(), io::ErrorKind::PermissionDenied, "{text}");
        }
    }

    #[test]
    fn a_public_name_that_points_inside_is_refused() {
        let inside = guard(|_| Ok(vec!["192.168.0.1:80".parse().unwrap()]));
        assert!(inside.resolve("site.example:80").is_err());
        // Of a mixed answer only the public address is connected to.
        let mixed = guard(|_| {
            Ok(vec![
                "127.0.0.1:80".parse().unwrap(),
                "[2a02:ec80::1]:80".parse().unwrap(),
                "8.8.8.8:80".parse().unwrap(),
            ])
        });
        let found = mixed.resolve("site.example:80").unwrap();
        assert_eq!(found[0], "8.8.8.8:80".parse().unwrap());
        assert_eq!(found.len(), 2);
        let vpn = guard(|_| Ok(vec!["198.18.0.7:443".parse().unwrap()]));
        assert!(vpn.resolve("site.example:443").is_ok());
    }

    #[test]
    fn names_of_nearby_machines_are_not_looked_up() {
        for (text, allowed) in [
            ("http://localhost/", false),
            ("http://api.localhost./", false),
            ("http://printer.local/", false),
            ("http://router/", false),
            ("http://nas.home.arpa/", false),
            ("https://mylocal.com/", true),
            ("https://notlocal/", false),
            ("https://github.com/", true),
        ] {
            let url = parse(text).unwrap();
            assert_eq!(Guard::public().allows_name(&url), allowed, "{text}");
        }
    }
}
