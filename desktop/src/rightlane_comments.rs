//! Right Lane: the two page reads behind the Comments tool. It reads the
//! text the person selected in a tab, and brings a quoted passage back into
//! view. Both go through the engine's page reader, so they follow its rules:
//! never on sensitive sites, and only while the reader is on. Comments
//! themselves are Markdown notes, written by the frame through `note_call`.
//! See `rightlane/README.md`.

use super::*;

/// Longest selection handed to the frame, in characters. Matches the reader's
/// own limit for a passage it can find again.
const MAX_SELECTION_CHARS: usize = 2_048;

#[cfg(feature = "work-product")]
static ENGINE: std::sync::OnceLock<Arc<zephium_engine::WebviewEngine>> = std::sync::OnceLock::new();

#[cfg(feature = "work-product")]
pub(crate) fn install(engine: Arc<zephium_engine::WebviewEngine>) {
    let _ = ENGINE.set(engine);
}

fn valid_tab(tab: &str) -> bool {
    (1..=64).contains(&tab.len())
        && tab
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
}

/// Trims a selection to what the frame shows and the reader can find again.
fn bounded_selection(text: &str) -> Option<String> {
    let text = text.trim();
    if text.is_empty() {
        return None;
    }
    Some(match text.char_indices().nth(MAX_SELECTION_CHARS) {
        Some((end, _)) => text[..end].trim_end().to_owned(),
        None => text.to_owned(),
    })
}

/// The text selected in `tab`'s current document, or none when nothing is
/// selected or the page cannot be read.
#[tauri::command]
#[specta::specta]
pub(crate) async fn rightlane_comment_selection(
    caller: WebviewWindow,
    tab: String,
) -> Option<String> {
    if !authorize(&caller, CallerPolicy::Main, "rightlane_comment_selection") || !valid_tab(&tab) {
        return None;
    }
    read_selection(&tab).await
}

/// Scrolls `tab` to `quote` and marks it briefly. False when the passage is
/// not on the page or the page cannot be read.
#[tauri::command]
#[specta::specta]
pub(crate) async fn rightlane_comment_reveal(
    caller: WebviewWindow,
    tab: String,
    quote: String,
) -> bool {
    if !authorize(&caller, CallerPolicy::Main, "rightlane_comment_reveal")
        || !valid_tab(&tab)
        || quote.trim().is_empty()
        || quote.chars().count() > MAX_SELECTION_CHARS
    {
        return false;
    }
    reveal(&tab, quote).await
}

#[cfg(feature = "work-product")]
const READER_WAIT: std::time::Duration = std::time::Duration::from_secs(10);

#[cfg(feature = "work-product")]
fn readable_epoch(tab: &str) -> Option<(zephium_core::ids::ItemId, u64)> {
    let item = zephium_core::ids::ItemId::parse(tab)?;
    let epoch = zephium_engine::page_reader::committed_epoch(item)?;
    zephium_engine::page_reader::readable(item).then_some((item, epoch))
}

#[cfg(feature = "work-product")]
async fn read_selection(tab: &str) -> Option<String> {
    let engine = ENGINE.get()?;
    let (item, epoch) = readable_epoch(tab)?;
    let (sender, receiver) = tokio::sync::oneshot::channel();
    engine.page_selection(item, epoch, move |selection| {
        let _ = sender.send(selection);
    });
    let selection = tokio::time::timeout(READER_WAIT, receiver)
        .await
        .ok()?
        .ok()??;
    bounded_selection(&selection)
}

#[cfg(feature = "work-product")]
async fn reveal(tab: &str, quote: String) -> bool {
    let Some(engine) = ENGINE.get() else {
        return false;
    };
    let Some((item, epoch)) = readable_epoch(tab) else {
        return false;
    };
    let (sender, receiver) = tokio::sync::oneshot::channel();
    engine.page_highlight(item, epoch, quote, move |found| {
        let _ = sender.send(found);
    });
    matches!(
        tokio::time::timeout(READER_WAIT, receiver).await,
        Ok(Ok(true))
    )
}

#[cfg(not(feature = "work-product"))]
async fn read_selection(_tab: &str) -> Option<String> {
    None
}

#[cfg(not(feature = "work-product"))]
async fn reveal(_tab: &str, _quote: String) -> bool {
    false
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tab_ids_are_bounded_and_plain() {
        assert!(valid_tab("0123456789abcdef"));
        assert!(!valid_tab(""));
        assert!(!valid_tab("../tab"));
        assert!(!valid_tab(&"a".repeat(65)));
    }

    #[test]
    fn selections_are_trimmed_and_bounded() {
        assert_eq!(bounded_selection("  \n "), None);
        assert_eq!(
            bounded_selection("  some words \n").as_deref(),
            Some("some words")
        );
        let long = "é".repeat(MAX_SELECTION_CHARS + 10);
        assert_eq!(
            bounded_selection(&long).map(|text| text.chars().count()),
            Some(MAX_SELECTION_CHARS)
        );
    }
}
