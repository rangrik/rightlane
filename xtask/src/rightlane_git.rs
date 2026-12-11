//! Right Lane: Git blob identities for provenance checks.
//!
//! Upstream records vendored files by their SHA-1 Git blob ID. Right Lane's
//! repository uses SHA-256 objects, so `git hash-object` run inside it prints
//! 64-character IDs that never match those records. Running it from outside any
//! repository makes Git fall back to SHA-1, which is what the records expect.

use std::path::Path;
use std::process::Command;

/// A `git hash-object` command that always hashes with SHA-1, whatever the
/// object format of the repository the file lives in. Pass an absolute path.
pub(crate) fn sha1_hash_object() -> Command {
    let outside = std::env::temp_dir();
    let mut command = Command::new("git");
    command
        .current_dir(&outside)
        .env("GIT_CEILING_DIRECTORIES", &outside)
        .env_remove("GIT_DIR")
        .env_remove("GIT_WORK_TREE")
        .env_remove("GIT_DEFAULT_HASH")
        .arg("hash-object");
    command
}

/// Makes `path` absolute against the current directory, because
/// [`sha1_hash_object`] runs Git from another directory.
pub(crate) fn absolute(path: &Path) -> std::path::PathBuf {
    std::path::absolute(path).unwrap_or_else(|_| path.to_path_buf())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hashes_with_sha1_even_inside_a_sha256_repository() {
        let file = std::env::temp_dir().join(format!("rightlane-git-{}.txt", std::process::id()));
        std::fs::write(&file, b"hi\n").unwrap();
        let output = sha1_hash_object()
            .arg("--no-filters")
            .arg(absolute(&file))
            .output()
            .unwrap();
        std::fs::remove_file(&file).ok();
        assert!(output.status.success());
        assert_eq!(
            std::str::from_utf8(&output.stdout).unwrap().trim(),
            "45b983be36b73c0788dc9cbcb76cbb80fc7bb057"
        );
    }
}
