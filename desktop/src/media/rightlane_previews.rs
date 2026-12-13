//! Right Lane: what a Work card shows of a tab or an imported file, so the
//! card is a preview rather than a box with a name.
//!
//! - `rightlane_work_tab_preview` answers with the newest capture of a tab at
//!   its current address, taken by the tab switcher's own bounded capture
//!   (`zephium-app`'s `shell/tab_previews/rightlane_work.rs`), and queues a
//!   fresh one. Only tabs in the focused window's profile and space.
//! - `rightlane_media_preview` answers with a PDF's first page (macOS) or the
//!   first lines of a text file, from the profile's own media store. A PDF's
//!   picture is kept in the media thumbnail cache, so it is drawn once.
//!
//! Both are main-chrome only, like every other media command, and are
//! registered beside the generated bindings (see `rightlane/README.md`).

use super::{media_asset, profile_of, thumb, MediaBlobs};
use base64::Engine as _;
use std::time::Duration;
use tauri::{AppHandle, Manager, State, WebviewWindow};
use zephium_core::ids::ItemId;
use zephium_core::resources::{MediaKind, MAX_MEDIA_FILE_BYTES};

/// The cache width a PDF's first page is kept under.
const PDF_WIDTH: u32 = rightlane_previews::PICTURE_SIDE;

/// What a file card shows.
#[derive(Debug, PartialEq, Eq, serde::Serialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub(crate) enum MediaPreview {
    /// A picture, as a `data:` URL the chrome's CSP already admits.
    Picture { src: String },
    /// The first lines of a text file.
    Text { text: String },
}

fn jpeg_data_url(bytes: &[u8]) -> String {
    format!(
        "data:image/jpeg;base64,{}",
        base64::engine::general_purpose::STANDARD.encode(bytes)
    )
}

/// The commands `lib.rs` routes to [`handler`]; any other goes to the
/// generated bindings.
pub(crate) const COMMANDS: [&str; 2] = ["rightlane_work_tab_preview", "rightlane_media_preview"];

pub(crate) fn handler() -> impl Fn(tauri::ipc::Invoke<tauri::Wry>) -> bool + Send + Sync + 'static {
    tauri::generate_handler![rightlane_work_tab_preview, rightlane_media_preview]
}

#[tauri::command]
pub(crate) async fn rightlane_work_tab_preview(
    caller: WebviewWindow,
    app: AppHandle,
    shell: State<'_, zephium_app::Handle>,
    tab: String,
) -> Result<Option<String>, ()> {
    if !crate::authorize(
        &caller,
        crate::CallerPolicy::Main,
        "rightlane_work_tab_preview",
    ) || crate::shutdown_started(&app)
        || tab.len() > 64
    {
        return Ok(None);
    }
    let Some(tab) = ItemId::parse(&tab) else {
        return Ok(None);
    };
    let (done, reply) = std::sync::mpsc::sync_channel(1);
    if !shell.dispatch(zephium_app::Command::RightlaneWorkTabPreview { tab, done }) {
        return Ok(None);
    }
    let bytes = tokio::task::spawn_blocking(move || {
        reply.recv_timeout(Duration::from_secs(2)).ok().flatten()
    })
    .await
    .ok()
    .flatten();
    Ok(bytes
        .filter(|bytes| bytes.starts_with(&[0xff, 0xd8]))
        .map(|bytes| jpeg_data_url(&bytes)))
}

#[tauri::command]
pub(crate) async fn rightlane_media_preview(
    caller: WebviewWindow,
    app: AppHandle,
    shell: State<'_, zephium_app::Handle>,
    expected_profile: String,
    id: String,
) -> Result<Option<MediaPreview>, ()> {
    if !crate::authorize(
        &caller,
        crate::CallerPolicy::Main,
        "rightlane_media_preview",
    ) || crate::shutdown_started(&app)
    {
        return Ok(None);
    }
    let Some(profile) = profile_of(&expected_profile) else {
        return Ok(None);
    };
    let Ok(asset) = media_asset(&shell, profile, &id).await else {
        return Ok(None);
    };
    let Some(path) = app
        .try_state::<MediaBlobs>()
        .and_then(|blobs| blobs.0.blob_path(profile, &asset.digest))
    else {
        return Ok(None);
    };
    let profile_text = expected_profile;
    let digest = asset.digest;
    let preview = tokio::task::spawn_blocking(move || match asset.kind {
        MediaKind::Image => None,
        MediaKind::Pdf => {
            if let Some((bytes, "image/jpeg")) =
                thumb::cached(&app, &profile_text, &digest, PDF_WIDTH)
            {
                return Some(MediaPreview::Picture {
                    src: jpeg_data_url(&bytes),
                });
            }
            let bytes = read_bounded(&path, u64::from(MAX_MEDIA_FILE_BYTES))?;
            let picture = {
                static ONE_AT_A_TIME: std::sync::Mutex<()> = std::sync::Mutex::new(());
                let _turn = ONE_AT_A_TIME.lock().unwrap_or_else(|p| p.into_inner());
                rightlane_previews::pdf_first_page(&bytes)?
            };
            thumb::keep(
                &app,
                &profile_text,
                &digest,
                PDF_WIDTH,
                &picture,
                "image/jpeg",
            );
            Some(MediaPreview::Picture {
                src: jpeg_data_url(&picture),
            })
        }
        MediaKind::File => {
            let head = read_bounded_head(&path, rightlane_previews::TEXT_HEAD_BYTES)?;
            rightlane_previews::text_excerpt(&head).map(|text| MediaPreview::Text { text })
        }
    })
    .await
    .ok()
    .flatten();
    Ok(preview)
}

/// The whole blob, when it is a regular file of at most `max` bytes.
fn read_bounded(path: &std::path::Path, max: u64) -> Option<Vec<u8>> {
    use std::io::Read;
    let metadata = std::fs::metadata(path).ok()?;
    if !metadata.is_file() || metadata.len() > max {
        return None;
    }
    let mut bytes = Vec::new();
    std::fs::File::open(path)
        .ok()?
        .take(max + 1)
        .read_to_end(&mut bytes)
        .ok()?;
    (bytes.len() as u64 <= max).then_some(bytes)
}

/// At most the first `max` bytes of a regular file.
fn read_bounded_head(path: &std::path::Path, max: usize) -> Option<Vec<u8>> {
    use std::io::Read;
    if !std::fs::metadata(path).ok()?.is_file() {
        return None;
    }
    let mut bytes = Vec::with_capacity(max);
    std::fs::File::open(path)
        .ok()?
        .take(max as u64)
        .read_to_end(&mut bytes)
        .ok()?;
    Some(bytes)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn previews_serialize_as_tagged_objects() {
        let text = serde_json::to_value(MediaPreview::Text {
            text: "# Hi".into(),
        })
        .unwrap();
        assert_eq!(text, serde_json::json!({ "kind": "text", "text": "# Hi" }));
        let picture = serde_json::to_value(MediaPreview::Picture {
            src: jpeg_data_url(&[0xff, 0xd8]),
        })
        .unwrap();
        assert_eq!(picture["kind"], "picture");
        assert_eq!(picture["src"], "data:image/jpeg;base64,/9g=");
    }

    #[test]
    fn reads_stay_within_their_bounds() {
        let dir = std::env::temp_dir().join(format!("rightlane-previews-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let file = dir.join("blob");
        std::fs::write(&file, b"0123456789").unwrap();
        assert_eq!(read_bounded_head(&file, 4).unwrap(), b"0123");
        assert_eq!(read_bounded(&file, 9), None);
        assert_eq!(read_bounded(&file, 10).unwrap().len(), 10);
        assert_eq!(read_bounded(&dir, 100), None);
        assert_eq!(read_bounded_head(&dir, 4), None);
        std::fs::remove_dir_all(dir).unwrap();
    }
}
