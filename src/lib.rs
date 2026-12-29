pub mod duplicate;
pub mod metadata;
pub mod models;
pub mod reporter;
pub mod scanner;
pub mod spectral;

use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::time::Instant;

use anyhow::{Context, Result};
use rayon::prelude::*;

use crate::models::{
    AuditReport, AuditSummary, ClippingLevel, DuplicateGroup, DuplicateKind, QualityStatus,
    TrackReport,
};

fn extension_is_lossless(ext: &str) -> bool {
    matches!(ext, "flac" | "wav" | "aiff" | "aif")
}

pub fn audit_single_file(path: &Path, min_cutoff_hz: f32) -> TrackReport {
    let file_name = path
        .file_name()
        .and_then(|n| n.to_str())
        .map(|s| s.to_string())
        .unwrap_or_else(|| path.display().to_string());
    let extension = path
        .extension()
        .and_then(|e| e.to_str())
        .map(|s| s.to_ascii_lowercase())
        .unwrap_or_default();
    let file_size_bytes = fs::metadata(path).map(|m| m.len()).unwrap_or(0);

    let mut errors: Vec<String> = Vec::new();

    let blake3_hash = match duplicate::compute_blake3(path) {
        Ok(hash) => Some(hash),
        Err(err) => {
            errors.push(format!("hash: {err}"));
            None
        }
    };

    let meta = match metadata::extract_metadata(path) {
        Ok(m) => m,
        Err(err) => {
            errors.push(format!("metadata: {err}"));
            metadata::TrackMetadata {
                missing_tags: metadata::all_missing_tags(),
                ..metadata::TrackMetadata::default()
            }
        }
    };

    let (
        cutoff_hz,
        spectrum_profile,
        peak_dbfs,
        clipped_samples,
        clipping_level,
        sample_rate_hz,
        duration_secs,
        is_lossless_format,
        quality_status,
    ) = match spectral::analyze_spectrum(path, meta.bitrate_kbps, min_cutoff_hz) {
        Ok(spec) => (
            spec.cutoff_hz,
            spec.spectrum_profile,
            spec.peak_dbfs,
            spec.clipped_samples,
            spec.clipping_level,
            Some(spec.sample_rate_hz).or(meta.sample_rate_hz),
            meta.duration_secs.or(spec.duration_secs),
            spec.is_lossless_codec,
            spec.quality_status,
        ),
        Err(err) => {
            errors.push(format!("spectral: {err}"));
            (
                None,
                Vec::new(),
                None,
                0,
                ClippingLevel::Clean,
                meta.sample_rate_hz,
                meta.duration_secs,
                extension_is_lossless(&extension),
                QualityStatus::Unreadable,
            )
        }
    };

    let error = if errors.is_empty() {
        None
    } else {
        Some(errors.join(" | "))
    };

    TrackReport {
        path: path.to_path_buf(),
        file_name,
        extension,
        file_size_bytes,
        blake3_hash,
        title: meta.title,
        artist: meta.artist,
        bpm: meta.bpm,
        initial_key: meta.initial_key,
        has_artwork: meta.has_artwork,
        bitrate_kbps: meta.bitrate_kbps,
        sample_rate_hz,
        duration_secs,
        missing_tags: meta.missing_tags,
        cutoff_hz,
        spectrum_profile,
        peak_dbfs,
        clipped_samples,
        clipping_level,
        quality_status,
        is_lossless_format,
        duplicate_group_id: None,
        error,
    }
}

pub fn build_summary(
    scanned_root: PathBuf,
    tracks: &[TrackReport],
    duplicate_groups: &[DuplicateGroup],
    elapsed_secs: f64,
) -> AuditSummary {
    let mut true_lossless_count = 0usize;
    let mut suspected_upscale_count = 0usize;
    let mut lossy_ok_count = 0usize;
    let mut low_quality_lossy_count = 0usize;
    let mut unreadable_count = 0usize;
    let mut missing_metadata_count = 0usize;

    for track in tracks {
        match track.quality_status {
            QualityStatus::TrueLossless => true_lossless_count += 1,
            QualityStatus::SuspectedUpscale => suspected_upscale_count += 1,
            QualityStatus::LossyOk => lossy_ok_count += 1,
            QualityStatus::LowQualityLossy => low_quality_lossy_count += 1,
            QualityStatus::Unreadable => unreadable_count += 1,
        }
        if !track.missing_tags.is_empty() {
            missing_metadata_count += 1;
        }
    }

    let exact_duplicate_groups = duplicate_groups
        .iter()
        .filter(|g| g.kind == DuplicateKind::Exact)
        .count();
    let probable_duplicate_groups = duplicate_groups
        .iter()
        .filter(|g| g.kind == DuplicateKind::Probable)
        .count();

    AuditSummary {
        scanned_root,
        total_files: tracks.len(),
        true_lossless_count,
        suspected_upscale_count,
        lossy_ok_count,
        low_quality_lossy_count,
        unreadable_count,
        missing_metadata_count,
        exact_duplicate_groups,
        probable_duplicate_groups,
        elapsed_secs,
    }
}

pub fn run_audit<F>(
    path: PathBuf,
    threads: Option<usize>,
    min_cutoff_hz: f32,
    on_progress: F,
) -> Result<AuditReport>
where
    F: Fn(usize, usize, String) + Send + Sync,
{
    let start = Instant::now();
    let files = scanner::scan_audio_files(&path)?;
    let total = files.len();

    if total == 0 {
        let elapsed_secs = start.elapsed().as_secs_f64();
        let summary = build_summary(path, &[], &[], elapsed_secs);
        return Ok(AuditReport {
            summary,
            tracks: Vec::new(),
            duplicate_groups: Vec::new(),
        });
    }

    let done = AtomicUsize::new(0);
    let run_items = || -> Vec<TrackReport> {
        files
            .par_iter()
            .map(|file| {
                let report = audit_single_file(file, min_cutoff_hz);
                let current = done.fetch_add(1, Ordering::Relaxed) + 1;
                on_progress(current, total, report.file_name.clone());
                report
            })
            .collect()
    };

    let mut tracks: Vec<TrackReport> = if let Some(n_threads) = threads {
        let pool = rayon::ThreadPoolBuilder::new()
            .num_threads(n_threads.max(1))
            .build()
            .context("Gagal menginisialisasi thread pool rayon")?;
        pool.install(run_items)
    } else {
        run_items()
    };

    tracks.sort_by(|a, b| a.path.cmp(&b.path));

    let duplicate_groups = duplicate::group_duplicates(&mut tracks);
    let elapsed_secs = start.elapsed().as_secs_f64();
    let summary = build_summary(path, &tracks, &duplicate_groups, elapsed_secs);

    Ok(AuditReport {
        summary,
        tracks,
        duplicate_groups,
    })
}
