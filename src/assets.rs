use std::borrow::Cow;

/// The app's faces. The system picks a weight among the instances a variable
/// font names, so Inter carries one more than its release: 450, the weight of a
/// note's text (`NOTE_WEIGHT` in `ui/note-look.ts`). Without it 450 draws as 400.
pub fn font_bytes() -> Vec<Cow<'static, [u8]>> {
    vec![
        Cow::Borrowed(include_bytes!("../assets/fonts/Inter.ttf") as &[u8]),
        Cow::Borrowed(include_bytes!("../assets/fonts/GeistMono-Regular.ttf") as &[u8]),
        Cow::Borrowed(include_bytes!("../assets/fonts/GeistMono-Medium.ttf") as &[u8]),
        Cow::Borrowed(include_bytes!("../assets/fonts/GeistMono-SemiBold.ttf") as &[u8]),
    ]
}

#[cfg(test)]
mod tests {
    #[test]
    fn inter_names_the_weight_of_a_notes_text() {
        // An instance's coordinates in `fvar`: 14 on `opsz`, 450 on `wght`.
        let instance = [0, 14, 0, 0, 0x01, 0xc2, 0, 0];
        assert!(super::font_bytes()[0]
            .windows(instance.len())
            .any(|bytes| bytes == instance));
    }
}
