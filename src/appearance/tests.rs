use super::*;
fn sample() -> serde_json::Value {
    json!({"settings":{"schema_version":1,"mode":"system","light_theme":"cobalt-foundry","dark_theme":"claude","accent_source":"custom","accent_color":"#123ABC","follow_apps":true,"material":"frosted","font_family":"Inter","font_size":13,"revision":3},"capabilities":{"materials":["default","frosted"],"wallpaper_accent":true},"wallpaper_accent":"#DEAD00"})
}
#[test]
fn parses_and_resolves_modes_accents_material() {
    let r = Response::parse(&sample()).unwrap();
    assert_eq!(r.theme_index(false), 0);
    assert_eq!(crate::palettes::THEMES[r.theme_index(true)].key, "claude");
    assert_eq!(r.accent(), Some(0x123abc));
}
#[test]
fn omitted_optional_values_use_contract_defaults() {
    let mut value = sample();
    let settings = value["settings"].as_object_mut().unwrap();
    settings.remove("font_size");
    settings.remove("accent_color");
    value.as_object_mut().unwrap().remove("wallpaper_accent");
    let parsed = Response::parse(&value).unwrap();
    assert_eq!(parsed.settings.font_size, 13.0);
    assert_eq!(parsed.accent(), None);
}
#[test]
fn rejects_invalid_contract_and_falls_back_for_missing_wallpaper_accent() {
    let mut v = sample();
    v["settings"]["font_size"] = json!(19);
    assert!(Response::parse(&v).is_err());
    let mut v = sample();
    v["settings"]["font_size"] = json!(12.5);
    assert_eq!(Response::parse(&v).unwrap().settings.font_size, 12.5);
    let mut v = sample();
    v["settings"]["light_theme"] = json!("unknown");
    assert!(Response::parse(&v).is_err());
    let mut v = sample();
    v["settings"]["accent_color"] = json!("red");
    assert!(Response::parse(&v).is_err());
    let mut v = sample();
    v["settings"]["accent_source"] = json!("wallpaper");
    v["wallpaper_accent"] = serde_json::Value::Null;
    assert_eq!(Response::parse(&v).unwrap().accent(), None);
}

#[test]
fn default_material_is_opaque_and_wallpaper_accent_arrives_later() {
    let mut value = sample();
    value["settings"]["material"] = json!("default");
    value["settings"]["accent_source"] = json!("wallpaper");
    value["wallpaper_accent"] = serde_json::Value::Null;
    let pending = Response::parse(&value).unwrap();
    assert_eq!(pending.accent(), None);
    value["wallpaper_accent"] = json!("#DEAD00");
    let sampled = Response::parse(&value).unwrap();
    assert_ne!(pending, sampled);
    assert_eq!(sampled.accent(), Some(0xdead00));
}

#[test]
fn the_stored_patch_carries_the_fields_the_screens_change() {
    let settings = Response::parse(&sample()).unwrap().settings;
    let patch = settings.patch();
    let mut keys: Vec<&str> = patch
        .as_object()
        .unwrap()
        .keys()
        .map(String::as_str)
        .collect();
    keys.sort_unstable();
    assert_eq!(
        keys,
        [
            "accent_color",
            "accent_source",
            "font_family",
            "font_size",
            "material",
            "mode"
        ]
    );
    assert_eq!(patch["mode"], json!("system"));
    assert_eq!(patch["font_size"], json!(13.0));
}

#[test]
fn engine_theme_ids_do_not_repaint_the_app() {
    let stored = Response::parse(&sample()).unwrap().in_local_palette();
    assert_eq!(stored.settings.light_theme, PALETTE);
    assert_eq!(stored.settings.dark_theme, PALETTE);
    assert_eq!(
        crate::palettes::THEMES[stored.theme_index(true)].key,
        PALETTE
    );
}
