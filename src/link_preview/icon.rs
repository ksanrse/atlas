//! Somebody's icon file made into a small PNG of our own. The screen's `Image`
//! could draw most of these itself; redrawing them here keeps the file of a
//! stranger away from it, stops animation, and bounds what crosses the bridge.

use std::io::Cursor;

use base64::{engine::general_purpose::STANDARD, Engine as _};
use image::{imageops::FilterType, DynamicImage, ImageFormat, ImageReader, Limits, RgbaImage};

/// The longest side of what the screen gets.
const SIDE: u32 = 64;
/// The largest picture that is decoded at all.
const MAX_SIDE: u32 = 4096;
const MAX_MEMORY: u64 = 80 * 1024 * 1024;

/// `bytes` as a PNG data URI, or why they are no icon.
pub(super) fn png(bytes: &[u8]) -> Result<String, String> {
    let mut picture = if nsh_core::svg::sniff(bytes) {
        drawing(bytes)?
    } else {
        raster(bytes)?
    };
    if picture.width().max(picture.height()) > SIDE {
        picture = picture.resize(SIDE, SIDE, FilterType::CatmullRom);
    }
    let picture = picture.into_rgba8();
    // A site without an icon often serves an empty pixel under its name.
    if picture.pixels().all(|pixel| pixel[3] == 0) {
        return Err("an empty picture".into());
    }
    let mut out = Cursor::new(Vec::new());
    picture
        .write_to(&mut out, ImageFormat::Png)
        .map_err(|_| "cannot be written as PNG")?;
    let data = STANDARD.encode(out.into_inner());
    Ok(format!("data:image/png;base64,{data}"))
}

/// Whether an icon made here has nothing bright enough to be seen on a dark
/// page, like a black mark on a transparent ground.
pub(crate) fn dark(uri: &str) -> bool {
    let Some(picture) = nsh_core::image::decode_data_uri(uri)
        .ok()
        .and_then(|(_, bytes)| image::load_from_memory(&bytes).ok())
    else {
        return false;
    };
    let (mut seen, mut bright) = (0, 0);
    for pixel in picture.into_rgba8().pixels() {
        let [red, green, blue, alpha] = pixel.0.map(u64::from);
        seen += alpha;
        if red.max(green).max(blue) >= 96 {
            bright += alpha;
        }
    }
    bright * 10 < seen
}

fn raster(bytes: &[u8]) -> Result<DynamicImage, String> {
    let mut reader = ImageReader::new(Cursor::new(bytes))
        .with_guessed_format()
        .map_err(|_| "not a picture")?;
    // The file's own bytes decide; the formats beyond these are linked in for
    // other parts of the app and have no business here.
    match reader.format() {
        Some(
            ImageFormat::Png
            | ImageFormat::Ico
            | ImageFormat::Jpeg
            | ImageFormat::Gif
            | ImageFormat::WebP
            | ImageFormat::Bmp,
        ) => {}
        _ => return Err("not a picture".into()),
    }
    let mut limits = Limits::default();
    limits.max_image_width = Some(MAX_SIDE);
    limits.max_image_height = Some(MAX_SIDE);
    limits.max_alloc = Some(MAX_MEMORY);
    reader.limits(limits);
    reader
        .decode()
        .map_err(|_| "a broken or huge picture".into())
}

/// NSH's own SVG renderer: it loads nothing an `href` names, and bounds the
/// work a drawing may ask for.
fn drawing(bytes: &[u8]) -> Result<DynamicImage, String> {
    let drawn = nsh_core::svg::rasterize(bytes, SIDE).map_err(|_| "a broken drawing")?;
    let mut pixels = drawn.pixels;
    for pixel in pixels.as_chunks_mut::<4>().0 {
        let alpha = u32::from(pixel[3]);
        if alpha > 0 && alpha < 255 {
            for color in &mut pixel[..3] {
                *color = ((u32::from(*color) * 255 + alpha / 2) / alpha).min(255) as u8;
            }
        }
    }
    RgbaImage::from_raw(drawn.width, drawn.height, pixels)
        .map(DynamicImage::ImageRgba8)
        .ok_or_else(|| "a broken drawing".into())
}

#[cfg(test)]
pub(super) mod tests {
    use super::*;

    pub(in crate::link_preview) fn picture(side: u32, format: ImageFormat) -> Vec<u8> {
        let mut out = Cursor::new(Vec::new());
        let red = RgbaImage::from_pixel(side, side, image::Rgba([255, 0, 0, 255]));
        let red = DynamicImage::ImageRgba8(red);
        // JPEG has no alpha to write.
        let red = if format == ImageFormat::Jpeg {
            DynamicImage::ImageRgb8(red.into_rgb8())
        } else {
            red
        };
        red.write_to(&mut out, format).unwrap();
        out.into_inner()
    }

    fn decoded(uri: &str) -> RgbaImage {
        let (kind, bytes) = nsh_core::image::decode_data_uri(uri).unwrap();
        assert_eq!(kind, "image/png");
        image::load_from_memory_with_format(&bytes, ImageFormat::Png)
            .unwrap()
            .into_rgba8()
    }

    #[test]
    fn every_kind_of_icon_becomes_a_small_png() {
        for format in [
            ImageFormat::Png,
            ImageFormat::Ico,
            ImageFormat::Jpeg,
            ImageFormat::Gif,
            ImageFormat::WebP,
            ImageFormat::Bmp,
        ] {
            let small = decoded(&png(&picture(32, format)).unwrap());
            assert_eq!(small.dimensions(), (32, 32), "{format:?}");
            assert!(small.get_pixel(9, 9)[0] > 250, "{format:?}");
            let large = decoded(&png(&picture(200, format)).unwrap());
            assert_eq!(large.dimensions(), (SIDE, SIDE), "{format:?}");
        }
    }

    #[test]
    fn a_drawing_keeps_its_colors_under_transparency() {
        let svg = br##"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><rect width="8" height="8" fill="#f00" fill-opacity="0.5"/></svg>"##;
        let drawn = decoded(&png(svg).unwrap());
        assert_eq!(drawn.width(), SIDE);
        let pixel = drawn.get_pixel(30, 30);
        assert!(
            pixel[0] > 250 && (120..136).contains(&pixel[3]),
            "{pixel:?}"
        );
    }

    #[test]
    fn only_an_icon_without_bright_parts_is_dark() {
        let icon = |mark: &str| {
            let svg = format!(
                r##"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8">{mark}</svg>"##
            );
            dark(&png(svg.as_bytes()).unwrap())
        };
        let black = r##"<circle cx="4" cy="4" r="3" fill="#24292f"/>"##;
        let white = r##"<rect x="3" y="3" width="2" height="2" fill="#fff"/>"##;
        assert!(icon(black));
        assert!(!icon(&format!("{black}{white}")), "a white mark on black");
        assert!(!icon(r##"<rect width="8" height="6" fill="#f00"/>"##));
        assert!(!icon(r##"<rect width="8" height="6" fill="#00f"/>"##));
    }

    #[test]
    fn what_is_no_icon_is_refused() {
        assert!(png(b"<!doctype html><title>404</title>").is_err());
        assert!(png(b"").is_err());
        assert!(png(&picture(64, ImageFormat::Png)[..80]).is_err());
        assert!(png(&picture(MAX_SIDE + 1, ImageFormat::Png)).is_err());
        let mut out = Cursor::new(Vec::new());
        RgbaImage::new(1, 1)
            .write_to(&mut out, ImageFormat::Png)
            .unwrap();
        assert!(png(&out.into_inner()).is_err(), "an empty pixel");
    }
}
