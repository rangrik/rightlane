//! Right Lane: a picture of a tab for its card on the Work canvas.
//!
//! Work cards for tabs reuse the tab switcher's captures: the same bounded
//! native capture, the same in-memory cache, the same focused-scope check.
//! A card asks for its tab; a held picture of the tab's current address is
//! returned, and a fresh one is queued so the card can ask again shortly.
//! Nothing is written to disk. See `rightlane/README.md`.

use super::*;

impl Shell {
    /// The newest held picture of `tab` at its current address, if any.
    /// Queues a capture whenever the held one is missing or older than the
    /// switcher's freshness window. Only a tab in the focused window's
    /// profile and space is ever answered or captured.
    pub(in crate::shell) fn rightlane_work_tab_preview(&mut self, tab: ItemId) -> Option<Vec<u8>> {
        let window = self.windows.focused()?.id;
        if !self.item_in_focused_scope(tab) {
            return None;
        }
        let url = self.items.tab(tab)?.url.as_ref()?.to_string();
        let held = held(&self.tab_previews, tab, &url);
        self.queue_tab_preview(window, tab, false);
        held
    }
}

/// A picture of `tab` at `url` from any window's cache, newest first.
fn held(previews: &TabPreviews, tab: ItemId, url: &str) -> Option<Vec<u8>> {
    previews
        .windows
        .values()
        .flat_map(|cache| cache.0.iter())
        .filter(|p| p.tab == tab && p.url == url)
        .max_by_key(|p| p.revision)
        .map(|p| p.bytes.to_vec())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn preview(tab: u128, url: &str, revision: u64) -> Preview {
        Preview {
            tab: tab.into(),
            url: url.into(),
            revision,
            captured: Instant::now(),
            bytes: vec![revision as u8; 4].into_boxed_slice(),
        }
    }

    #[test]
    fn held_picture_matches_tab_and_address_and_prefers_newest() {
        let mut previews = TabPreviews::default();
        previews
            .windows
            .entry(1)
            .or_default()
            .insert(preview(7, "https://a.test/", 3));
        previews
            .windows
            .entry(2)
            .or_default()
            .insert(preview(7, "https://a.test/", 5));
        previews
            .windows
            .entry(2)
            .or_default()
            .insert(preview(8, "https://b.test/", 9));
        assert_eq!(
            held(&previews, 7.into(), "https://a.test/"),
            Some(vec![5; 4])
        );
        // A picture of an address the tab has since left is never shown.
        assert_eq!(held(&previews, 7.into(), "https://moved.test/"), None);
        assert_eq!(held(&previews, 9.into(), "https://a.test/"), None);
    }
}
