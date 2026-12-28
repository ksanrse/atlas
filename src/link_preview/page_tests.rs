use super::*;

fn title(html: &str) -> Option<String> {
    read(html.as_bytes(), None).title()
}

fn icons(html: &str) -> Vec<String> {
    let page = Url::parse("https://site.example/a/b").unwrap();
    read(html.as_bytes(), None)
        .icons(&page)
        .into_iter()
        .map(String::from)
        .collect()
}

#[test]
fn the_name_is_og_title_and_then_title() {
    let both = r#"<title>Имя &mdash; сайт</title><meta property="og:title" content="A &amp; B">"#;
    assert_eq!(title(both).as_deref(), Some("A & B"));
    let empty = r#"<meta property=og:title content=" "><title>
        Имя &mdash;
        сайт &#x1F600;</title>"#;
    assert_eq!(title(empty).as_deref(), Some("Имя — сайт 😀"));
    assert_eq!(title("<p>нет имени</p>"), None);
}

#[test]
fn only_the_pages_own_title_counts() {
    let html = "<!-- <title>нет</title> --><script>'<title>нет</title>'</script>\
        <svg><title>рисунок</title></svg><title>да</title><title>второе</title>";
    assert_eq!(title(html).as_deref(), Some("да"));
}

#[test]
fn a_name_is_one_short_line() {
    let turned = "<title>a\u{202e}b\u{0}\tc</title>";
    assert!(!title(turned).unwrap().contains('\u{202e}'));
    let long = title(&format!("<title>{}</title>", "щ".repeat(5000))).unwrap();
    assert_eq!(long.chars().count(), TITLE_CHARS);
    assert!(long.ends_with('…'));
}

#[test]
fn the_encoding_is_the_headers_the_pages_or_a_guess() {
    let (bytes, _, _) = WINDOWS_1251.encode("<title>Привет</title>");
    assert_eq!(
        read(&bytes, Some("windows-1251")).title().as_deref(),
        Some("Привет")
    );
    assert_eq!(read(&bytes, None).title().as_deref(), Some("Привет"));
    for meta in [
        "<meta charset=koi8-r>",
        r#"<meta http-equiv="Content-Type" content="text/html; charset=KOI8-R">"#,
    ] {
        let html = format!("{meta}<title>Привет</title>");
        let (bytes, _, _) = encoding_rs::KOI8_R.encode(&html);
        assert_eq!(read(&bytes, None).title().as_deref(), Some("Привет"));
    }
    // A page cut in the middle of a letter is still UTF-8.
    let whole = "<title>Привет</title><p>щ".as_bytes();
    let cut = read(&whole[..whole.len() - 1], None);
    assert_eq!(cut.title().as_deref(), Some("Привет"));
}

#[test]
fn the_best_icon_comes_first() {
    let html = r#"
        <link rel="apple-touch-icon" href="/touch.png">
        <link rel="icon" sizes="16x16" href="/16.png">
        <link rel="icon" sizes="192x192" href="/192.png">
        <link rel="icon" sizes="48x48" href="/48.png">
        <link rel="icon" media="(prefers-color-scheme: dark)" href="/dark.svg">
        <link rel="mask-icon" href="/mask.svg">
        <link rel="stylesheet" href="/site.css">
        <link rel="shortcut icon" href="/bare.ico">"#;
    let names = ["48", "192", "touch", "bare", "16", "dark"];
    let found = icons(html);
    assert_eq!(found.len(), names.len(), "{found:?}");
    for (url, name) in found.iter().zip(names) {
        assert!(url.contains(name), "{found:?}");
    }
    let drawn = r#"<link rel=icon sizes=48x48 href=/48.png><link rel=icon href="/i.svg?v=1">"#;
    assert_eq!(icons(drawn)[0], "https://site.example/i.svg?v=1");
}

#[test]
fn an_icon_address_is_made_whole() {
    assert_eq!(
        icons("<link rel=icon href=i.png>"),
        ["https://site.example/a/i.png"]
    );
    assert_eq!(
        icons("<base href=//cdn.example/x/><link rel=icon href=i.png><link rel=icon href=''>"),
        ["https://cdn.example/x/i.png"]
    );
}

#[test]
fn the_end_of_the_head_is_the_tag_and_not_a_word_in_a_script() {
    assert!(!read(b"<script>'</head>'</script>", None).head_ended);
    assert!(read(b"<head></head>", None).head_ended);
    assert!(read(b"<title>a</title><body>", None).head_ended);
}
