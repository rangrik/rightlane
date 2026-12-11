//! Right Lane: small previews of files the person imported into Work, so a
//! card shows what the file is instead of only its type.
//!
//! - A PDF's first page, drawn by the system's PDF renderer on macOS into a
//!   bounded JPEG. Other platforms have no picture and keep the plain card.
//! - The first lines of a text file (Markdown, code, notes), as text.
//!
//! Everything here is bounded: inputs are the bytes the media store already
//! capped, the picture is at most [`PICTURE_SIDE`] pixels and
//! [`PICTURE_BYTES`] bytes, and an excerpt at most [`EXCERPT_LINES`] lines and
//! [`EXCERPT_CHARS`] characters. Nothing is fetched and nothing runs: a PDF's
//! scripts, links and forms are never evaluated by a page draw.

/// How many leading bytes of a file are read to make an excerpt.
pub const TEXT_HEAD_BYTES: usize = 16 * 1024;
/// The longest side of a picture preview, in pixels.
pub const PICTURE_SIDE: u32 = 540;
/// The largest picture preview, encoded.
pub const PICTURE_BYTES: usize = 160 * 1024;
pub const EXCERPT_LINES: usize = 40;
pub const EXCERPT_CHARS: usize = 2_000;

/// Whether `bytes` start like a PDF.
pub fn is_pdf(bytes: &[u8]) -> bool {
    bytes.starts_with(b"%PDF-")
}

/// The first lines of a text file from its leading bytes, or `None` when the
/// bytes are not text: not UTF-8 (allowing one character cut off at the end),
/// holding a NUL, or more than a few control characters.
pub fn text_excerpt(head: &[u8]) -> Option<String> {
    let head = &head[..head.len().min(TEXT_HEAD_BYTES)];
    let text = match std::str::from_utf8(head) {
        Ok(text) => text,
        // A character the head cut through is dropped; anything else is binary.
        Err(error) if error.error_len().is_none() => {
            std::str::from_utf8(&head[..error.valid_up_to()]).ok()?
        }
        Err(_) => return None,
    };
    let text = text.strip_prefix('\u{feff}').unwrap_or(text);
    let mut controls = 0usize;
    for c in text.chars() {
        if c == '\0' {
            return None;
        }
        if c.is_control() && !matches!(c, '\n' | '\r' | '\t' | '\u{c}') {
            controls += 1;
        }
    }
    if controls * 100 > text.chars().count().max(1) {
        return None;
    }
    let mut out = String::new();
    let mut chars = 0usize;
    for line in text.lines().take(EXCERPT_LINES) {
        let line = line.trim_end();
        let room = EXCERPT_CHARS.saturating_sub(chars);
        if room == 0 {
            break;
        }
        let kept: String = line.chars().take(room).collect();
        chars += kept.chars().count() + 1;
        out.push_str(&kept);
        out.push('\n');
    }
    let out = out.trim_end().trim_start_matches(['\n', '\r']).to_owned();
    (!out.trim().is_empty()).then_some(out)
}

/// A JPEG of a PDF's first page on a white sheet, at most [`PICTURE_SIDE`]
/// pixels on its longer side. `None` for a PDF that is encrypted, empty or
/// unreadable, and on platforms without a system PDF renderer.
pub fn pdf_first_page(bytes: &[u8]) -> Option<Vec<u8>> {
    if !is_pdf(bytes) {
        return None;
    }
    #[cfg(target_os = "macos")]
    {
        let (width, height, pixels) = macos::render_first_page(bytes, PICTURE_SIDE)?;
        encode_rgbx(width, height, &pixels)
    }
    #[cfg(not(target_os = "macos"))]
    {
        None
    }
}

/// Encodes tightly packed RGBX rows as a bounded JPEG.
#[cfg_attr(not(any(target_os = "macos", test)), allow(dead_code))]
fn encode_rgbx(width: u32, height: u32, pixels: &[u8]) -> Option<Vec<u8>> {
    let expected = (width as usize)
        .checked_mul(height as usize)?
        .checked_mul(4)?;
    if width == 0 || height == 0 || pixels.len() != expected {
        return None;
    }
    let rgb: Vec<u8> = pixels
        .chunks_exact(4)
        .flat_map(|px| [px[0], px[1], px[2]])
        .collect();
    let mut out = Vec::new();
    image::codecs::jpeg::JpegEncoder::new_with_quality(&mut out, 82)
        .encode(&rgb, width, height, image::ExtendedColorType::Rgb8)
        .ok()?;
    (out.len() <= PICTURE_BYTES).then_some(out)
}

#[cfg(target_os = "macos")]
mod macos {
    use objc2_core_foundation::{CFData, CGFloat, CGPoint, CGRect, CGSize};
    use objc2_core_graphics::{
        CGBitmapContextCreate, CGColorSpace, CGContext, CGDataProvider, CGImageAlphaInfo,
        CGInterpolationQuality, CGPDFBox, CGPDFDocument, CGPDFPage,
    };

    /// Draws page 1 into an sRGB bitmap: `(width, height, RGBX pixels)`.
    pub(super) fn render_first_page(bytes: &[u8], side: u32) -> Option<(u32, u32, Vec<u8>)> {
        let data = CFData::from_bytes(bytes);
        let provider = CGDataProvider::with_cf_data(Some(&data))?;
        let document = CGPDFDocument::with_provider(Some(&provider))?;
        if CGPDFDocument::is_encrypted(Some(&document))
            && !CGPDFDocument::is_unlocked(Some(&document))
        {
            return None;
        }
        if CGPDFDocument::number_of_pages(Some(&document)) == 0 {
            return None;
        }
        let page = CGPDFDocument::page(Some(&document), 1)?;
        let crop = CGPDFPage::box_rect(Some(&page), CGPDFBox::CropBox);
        let rotation = CGPDFPage::rotation_angle(Some(&page)).rem_euclid(360);
        let (mut w, mut h) = (crop.size.width, crop.size.height);
        if rotation == 90 || rotation == 270 {
            std::mem::swap(&mut w, &mut h);
        }
        if !(w.is_finite() && h.is_finite()) || w < 1.0 || h < 1.0 {
            return None;
        }
        let scale = CGFloat::from(side) / w.max(h);
        let width = ((w * scale).round() as u32).clamp(1, side);
        let height = ((h * scale).round() as u32).clamp(1, side);
        let row = width as usize * 4;
        let mut pixels = vec![0u8; row * height as usize];
        let space = CGColorSpace::new_device_rgb()?;
        // SAFETY: `pixels` outlives the context, which is dropped at the end of
        // this function, and holds exactly `row * height` bytes.
        let context: objc2_core_foundation::CFRetained<CGContext> = unsafe {
            CGBitmapContextCreate(
                pixels.as_mut_ptr().cast(),
                width as usize,
                height as usize,
                8,
                row,
                Some(&space),
                CGImageAlphaInfo::NoneSkipLast.0,
            )
        }?;
        let bounds = CGRect::new(
            CGPoint::new(0.0, 0.0),
            CGSize::new(CGFloat::from(width), CGFloat::from(height)),
        );
        CGContext::set_rgb_fill_color(Some(&context), 1.0, 1.0, 1.0, 1.0);
        CGContext::fill_rect(Some(&context), bounds);
        CGContext::set_interpolation_quality(Some(&context), CGInterpolationQuality::High);
        let transform =
            CGPDFPage::drawing_transform(Some(&page), CGPDFBox::CropBox, bounds, 0, true);
        CGContext::concat_ctm(Some(&context), transform);
        CGContext::draw_pdf_page(Some(&context), Some(&page));
        drop(context);
        Some((width, height, pixels))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn excerpt_keeps_first_lines_of_markdown() {
        let text = "# Trip plan\r\n\r\n- Book train\n- Pack\n";
        assert_eq!(
            text_excerpt(text.as_bytes()).as_deref(),
            Some("# Trip plan\n\n- Book train\n- Pack")
        );
    }

    #[test]
    fn excerpt_is_bounded() {
        let long = "x".repeat(10_000);
        assert!(text_excerpt(long.as_bytes()).unwrap().chars().count() <= EXCERPT_CHARS);
        let many = "line\n".repeat(500);
        assert_eq!(
            text_excerpt(many.as_bytes()).unwrap().lines().count(),
            EXCERPT_LINES
        );
    }

    #[test]
    fn excerpt_survives_a_character_cut_at_the_end_and_a_bom() {
        let mut bytes = "\u{feff}café ünïcode".as_bytes().to_vec();
        bytes.extend_from_slice(&"é".as_bytes()[..1]);
        assert_eq!(text_excerpt(&bytes).as_deref(), Some("café ünïcode"));
    }

    #[test]
    fn excerpt_refuses_binary_and_empty() {
        assert_eq!(text_excerpt(b"PK\x03\x04\0\0binary"), None);
        assert_eq!(text_excerpt(&[0xff, 0xfe, 0x41, 0x42]), None);
        assert_eq!(text_excerpt(b"   \n\n\t"), None);
        let noisy: Vec<u8> = (0..200u8)
            .map(|i| if i % 3 == 0 { 0x01 } else { b'a' })
            .collect();
        assert_eq!(text_excerpt(&noisy), None);
    }

    #[test]
    fn pdf_is_sniffed_from_bytes() {
        assert!(is_pdf(b"%PDF-1.7\n"));
        assert!(!is_pdf(b"<html>"));
        assert_eq!(pdf_first_page(b"not a pdf"), None);
    }

    #[test]
    fn encoder_refuses_mismatched_buffers_and_encodes_jpeg() {
        assert_eq!(encode_rgbx(2, 2, &[0; 15]), None);
        assert_eq!(encode_rgbx(0, 2, &[]), None);
        let jpeg = encode_rgbx(4, 3, &[200; 48]).unwrap();
        assert!(jpeg.starts_with(&[0xff, 0xd8]));
    }
}
