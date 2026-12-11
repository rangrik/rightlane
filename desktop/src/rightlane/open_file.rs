//! Right Lane: opens a Work file (a PDF, a Markdown note, any document added
//! from Media & Files) in the app that handles it.
//!
//! The media store keeps each file under its SHA-256 digest with no extension,
//! so handing the blob straight to the OS fails: macOS `open` has no type to go
//! by and refuses it, and Windows has no handler either. Instead we open a copy
//! under the file's own name in a private temporary folder. The copy carries an
//! extension only when it is a known document or picture type, so a stored file
//! never becomes a script or app the OS would run. Text with no handler for its
//! extension (Markdown on a stock Mac) opens in the default text editor.

use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime};
use zephium_core::resources::{MediaAssetV1, MediaKind};

/// Folder under the system temporary directory that holds the named copies.
const FOLDER: &str = "Right Lane Files";
/// Copies older than this are removed the next time a file is opened.
const KEEP_FOR: Duration = Duration::from_secs(7 * 24 * 60 * 60);
/// Longest file name, in bytes, given to a copy.
const MAX_NAME_BYTES: usize = 200;
/// Largest file that is checked for being text before the text editor fallback.
const MAX_TEXT_BYTES: u64 = 16 * 1024 * 1024;

/// Extensions a copy may keep: documents, text and pictures that open in a
/// viewer or editor, never in a shell or an installer.
const OPENABLE: &[&str] = &[
    "pdf", "md", "markdown", "mdown", "mkd", "mdx", "txt", "text", "rtf", "csv", "tsv", "json",
    "xml", "yaml", "yml", "toml", "log", "html", "htm", "doc", "docx", "xls", "xlsx", "ppt",
    "pptx", "odt", "ods", "odp", "pages", "numbers", "key", "epub", "png", "jpg", "jpeg", "gif",
    "webp", "heic", "heif", "tif", "tiff", "bmp", "avif", "svg",
];

/// Opens `blob`, the stored bytes of `asset`, with the OS. `os_open` is the
/// platform opener; it is tried on the named copy, then on the blob itself,
/// and text still unopened goes to the default text editor.
pub(crate) fn open(blob: &Path, asset: &MediaAssetV1, os_open: fn(&Path) -> bool) -> bool {
    let root = std::env::temp_dir().join(FOLDER);
    prune(&root, SystemTime::now());
    let target = copy_name(asset)
        .and_then(|name| named_copy(blob, &root.join(&asset.digest), &name).ok())
        .unwrap_or_else(|| blob.to_path_buf());
    if os_open(&target) {
        return true;
    }
    is_text(&target) && open_as_text(&target)
}

/// The file name a copy is given, or `None` when its extension is not one the
/// OS may be asked to open. A PDF always ends in `.pdf`.
fn copy_name(asset: &MediaAssetV1) -> Option<String> {
    let mut name: String = asset
        .name
        .trim()
        .chars()
        .map(|c| {
            if c.is_control() || matches!(c, '/' | '\\' | ':' | '*' | '?' | '"' | '<' | '>' | '|') {
                '_'
            } else {
                c
            }
        })
        .collect();
    name = name
        .trim_start_matches('.')
        .trim_end_matches(['.', ' '])
        .to_owned();
    let extension = |name: &str| {
        Path::new(name)
            .extension()
            .and_then(|extension| extension.to_str())
            .map(str::to_ascii_lowercase)
    };
    if asset.kind == MediaKind::Pdf && extension(&name).as_deref() != Some("pdf") {
        name.push_str(".pdf");
    }
    let extension = extension(&name)?;
    if !OPENABLE.contains(&extension.as_str()) {
        return None;
    }
    if name.len() > MAX_NAME_BYTES {
        let keep = MAX_NAME_BYTES - extension.len() - 1;
        let mut end = keep;
        while !name.is_char_boundary(end) {
            end -= 1;
        }
        name = format!("{}.{extension}", name[..end].trim_end());
    }
    (Path::new(&name)
        .file_stem()
        .is_some_and(|stem| !stem.is_empty()))
    .then_some(name)
}

/// Copies `blob` to `folder/name` unless that copy already exists. Copied,
/// never linked, so an app that saves in place cannot change the stored file.
fn named_copy(blob: &Path, folder: &Path, name: &str) -> std::io::Result<PathBuf> {
    let target = folder.join(name);
    if target.is_file() {
        return Ok(target);
    }
    std::fs::create_dir_all(folder)?;
    let partial = folder.join(format!(".{name}.partial"));
    std::fs::copy(blob, &partial)?;
    std::fs::rename(&partial, &target)?;
    Ok(target)
}

/// Removes copies last touched more than `KEEP_FOR` before `now`. Best effort.
fn prune(root: &Path, now: SystemTime) {
    let Ok(entries) = std::fs::read_dir(root) else {
        return;
    };
    for entry in entries.flatten() {
        let old = entry
            .metadata()
            .and_then(|metadata| metadata.modified())
            .ok()
            .and_then(|modified| now.duration_since(modified).ok())
            .is_some_and(|age| age > KEEP_FOR);
        if old && entry.file_type().is_ok_and(|kind| kind.is_dir()) {
            let _ = std::fs::remove_dir_all(entry.path());
        }
    }
}

/// UTF-8 with no NUL bytes, small enough to read.
fn is_text(path: &Path) -> bool {
    let small = std::fs::metadata(path).is_ok_and(|metadata| metadata.len() <= MAX_TEXT_BYTES);
    small
        && std::fs::read(path)
            .is_ok_and(|bytes| !bytes.contains(&0) && std::str::from_utf8(&bytes).is_ok())
}

#[cfg(target_os = "macos")]
fn open_as_text(path: &Path) -> bool {
    std::process::Command::new("open")
        .arg("-t")
        .arg(path)
        .status()
        .is_ok_and(|status| status.success())
}

#[cfg(not(target_os = "macos"))]
fn open_as_text(_path: &Path) -> bool {
    false
}

#[cfg(test)]
mod tests {
    use super::*;
    use zephium_core::resources::MediaOrigin;

    fn asset(kind: MediaKind, name: &str) -> MediaAssetV1 {
        MediaAssetV1 {
            version: 1,
            kind,
            mime: match kind {
                MediaKind::Pdf => "application/pdf",
                MediaKind::Image => "image/png",
                MediaKind::File => "application/octet-stream",
            }
            .into(),
            bytes: 4,
            digest: "a".repeat(64),
            name: name.into(),
            origin: MediaOrigin::Imported,
            width: None,
            height: None,
        }
    }

    #[test]
    fn documents_keep_their_names() {
        assert_eq!(
            copy_name(&asset(MediaKind::Pdf, "Report.pdf")).as_deref(),
            Some("Report.pdf")
        );
        assert_eq!(
            copy_name(&asset(MediaKind::File, "notes.md")).as_deref(),
            Some("notes.md")
        );
        assert_eq!(
            copy_name(&asset(MediaKind::File, "Plan.MD")).as_deref(),
            Some("Plan.MD")
        );
        assert_eq!(
            copy_name(&asset(MediaKind::File, "a b.docx")).as_deref(),
            Some("a b.docx")
        );
    }

    #[test]
    fn a_pdf_always_ends_in_pdf() {
        assert_eq!(
            copy_name(&asset(MediaKind::Pdf, "scan")).as_deref(),
            Some("scan.pdf")
        );
        assert_eq!(
            copy_name(&asset(MediaKind::Pdf, "run.sh")).as_deref(),
            Some("run.sh.pdf")
        );
    }

    #[test]
    fn runnable_or_unknown_types_get_no_name() {
        for name in [
            "setup.command",
            "x.sh",
            "a.app",
            "b.pkg",
            "c.exe",
            "d.bat",
            "README",
            "e.zzz",
        ] {
            assert_eq!(copy_name(&asset(MediaKind::File, name)), None, "{name}");
        }
    }

    #[test]
    fn names_are_made_safe() {
        assert_eq!(
            copy_name(&asset(MediaKind::File, "a:b?.md")).as_deref(),
            Some("a_b_.md")
        );
        assert_eq!(copy_name(&asset(MediaKind::File, "..md")), None);
        assert_eq!(copy_name(&asset(MediaKind::File, ".md")), None);
        let long = format!("{}.md", "é".repeat(150));
        let name = copy_name(&asset(MediaKind::File, &long)).expect("named");
        assert!(name.len() <= MAX_NAME_BYTES && name.ends_with(".md"));
    }

    #[test]
    fn copies_are_made_once_and_old_ones_pruned() {
        let dir = tempfile::tempdir().expect("dir");
        let blob = dir.path().join("blob");
        std::fs::write(&blob, b"# hi\n").expect("blob");
        let root = dir.path().join(FOLDER);
        let folder = root.join("a".repeat(64));
        let copy = named_copy(&blob, &folder, "notes.md").expect("copy");
        assert_eq!(std::fs::read(&copy).expect("read"), b"# hi\n");
        std::fs::write(&copy, b"edited").expect("edit");
        assert_eq!(named_copy(&blob, &folder, "notes.md").expect("again"), copy);
        assert_eq!(std::fs::read(&blob).expect("blob"), b"# hi\n");
        prune(&root, SystemTime::now());
        assert!(copy.is_file());
        prune(
            &root,
            SystemTime::now() + KEEP_FOR + Duration::from_secs(60),
        );
        assert!(!folder.exists());
    }

    #[test]
    fn only_text_falls_back_to_the_editor() {
        let dir = tempfile::tempdir().expect("dir");
        let text = dir.path().join("t");
        let binary = dir.path().join("b");
        std::fs::write(&text, "# Plan\n- one\n").expect("text");
        std::fs::write(&binary, [0x25, 0x50, 0x00, 0xff]).expect("binary");
        assert!(is_text(&text));
        assert!(!is_text(&binary));
    }
}
