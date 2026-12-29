use std::path::{Path, PathBuf};

use anyhow::{bail, Result};
use walkdir::WalkDir;

pub const SUPPORTED_EXTENSIONS: &[&str] = &["flac", "wav", "aiff", "aif", "mp3", "m4a"];

pub fn is_supported_audio_file(path: &Path) -> bool {
    if !path.is_file() {
        return false;
    }

    match path.extension().and_then(|ext| ext.to_str()) {
        Some(ext) => SUPPORTED_EXTENSIONS
            .iter()
            .any(|supported| ext.eq_ignore_ascii_case(supported)),
        None => false,
    }
}

pub fn scan_audio_files(root: &Path) -> Result<Vec<PathBuf>> {
    if !root.exists() {
        bail!("Path tidak ditemukan: {}", root.display());
    }

    let mut files = Vec::new();

    if root.is_file() {
        if is_supported_audio_file(root) {
            files.push(root.to_path_buf());
        }
        return Ok(files);
    }

    for entry in WalkDir::new(root).follow_links(false) {
        let entry = match entry {
            Ok(e) => e,
            Err(_) => continue,
        };

        if !entry.file_type().is_file() {
            continue;
        }

        let path = entry.path();
        if is_supported_audio_file(path) {
            files.push(path.to_path_buf());
        }
    }

    files.sort();
    Ok(files)
}
