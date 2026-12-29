mod duplicate;
mod metadata;
mod models;
mod reporter;
mod scanner;
mod spectral;

use std::fs;
use std::path::{Path, PathBuf};
use std::time::Instant;

use anyhow::{Context, Result};
use clap::{Parser, Subcommand, ValueEnum};
use indicatif::{ParallelProgressIterator, ProgressBar, ProgressStyle};
use rayon::prelude::*;

use crate::models::{AuditReport, AuditSummary, DuplicateKind, QualityStatus, TrackReport};

#[derive(Parser)]
#[command(
    name = "audio-crate-auditor",
    version,
    about = "Audit DJ audio crates for fake lossless files, duplicates, and missing metadata (read-only, offline, no FFmpeg)."
)]
struct Cli {
    #[command(subcommand)]
    command: Commands,
}

#[derive(Subcommand)]
enum Commands {
    /// Pindai folder audio secara rekursif (read-only)
    Scan {
        /// Folder atau file audio target
        path: PathBuf,

        /// Format ekspor laporan tambahan (csv atau json)
        #[arg(long, value_enum)]
        export: Option<ExportFormat>,

        /// Lokasi file output laporan (default: audit_report.<ext> di folder kerja saat ini)
        #[arg(long)]
        out: Option<PathBuf>,

        /// Jumlah thread paralel rayon (default: otomatis sesuai CPU)
        #[arg(long)]
        threads: Option<usize>,

        /// Ambang frekuensi cutoff minimum (Hz) untuk file lossless
        #[arg(long, default_value_t = spectral::DEFAULT_MIN_CUTOFF_HZ)]
        min_cutoff: f32,
    },
}

#[derive(Clone, Copy, ValueEnum)]
enum ExportFormat {
    Csv,
    Json,
}

fn extension_is_lossless(ext: &str) -> bool {
    matches!(ext, "flac" | "wav" | "aiff" | "aif")
}

fn audit_single_file(path: &Path, min_cutoff_hz: f32) -> TrackReport {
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

    let (cutoff_hz, sample_rate_hz, duration_secs, is_lossless_format, quality_status) =
        match spectral::analyze_spectrum(path, meta.bitrate_kbps, min_cutoff_hz) {
            Ok(spec) => (
                spec.cutoff_hz,
                Some(spec.sample_rate_hz).or(meta.sample_rate_hz),
                meta.duration_secs.or(spec.duration_secs),
                spec.is_lossless_codec,
                spec.quality_status,
            ),
            Err(err) => {
                errors.push(format!("spectral: {err}"));
                (
                    None,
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
        quality_status,
        is_lossless_format,
        duplicate_group_id: None,
        error,
    }
}

fn build_summary(
    scanned_root: PathBuf,
    tracks: &[TrackReport],
    duplicate_groups: &[crate::models::DuplicateGroup],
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

fn run_scan(
    path: PathBuf,
    export: Option<ExportFormat>,
    out: Option<PathBuf>,
    threads: Option<usize>,
    min_cutoff: f32,
) -> Result<()> {
    let start = Instant::now();
    let files = scanner::scan_audio_files(&path)?;

    if files.is_empty() {
        println!(
            "Tidak ditemukan file audio yang didukung (.flac, .wav, .aiff, .aif, .mp3, .m4a) di {}",
            path.display()
        );
        return Ok(());
    }

    let pb = ProgressBar::new(files.len() as u64);
    let style = ProgressStyle::with_template(
        "[{elapsed_precise}] [{bar:40.cyan/blue}] {pos}/{len} ({eta})",
    )
    .unwrap_or_else(|_| ProgressStyle::default_bar())
    .progress_chars("#>-");
    pb.set_style(style);

    let mut tracks: Vec<TrackReport> = if let Some(n_threads) = threads {
        let pool = rayon::ThreadPoolBuilder::new()
            .num_threads(n_threads.max(1))
            .build()
            .context("Gagal menginisialisasi thread pool rayon")?;
        pool.install(|| {
            files
                .par_iter()
                .progress_with(pb.clone())
                .map(|file| audit_single_file(file, min_cutoff))
                .collect()
        })
    } else {
        files
            .par_iter()
            .progress_with(pb.clone())
            .map(|file| audit_single_file(file, min_cutoff))
            .collect()
    };

    pb.finish_and_clear();
    tracks.sort_by(|a, b| a.path.cmp(&b.path));

    let duplicate_groups = duplicate::group_duplicates(&mut tracks);
    let elapsed_secs = start.elapsed().as_secs_f64();
    let summary = build_summary(path, &tracks, &duplicate_groups, elapsed_secs);
    let report = AuditReport {
        summary,
        tracks,
        duplicate_groups,
    };

    reporter::print_terminal_report(&report);

    if let Some(format) = export {
        let out_path = out.unwrap_or_else(|| match format {
            ExportFormat::Csv => PathBuf::from("audit_report.csv"),
            ExportFormat::Json => PathBuf::from("audit_report.json"),
        });

        match format {
            ExportFormat::Csv => reporter::export_csv(&report.tracks, &out_path)?,
            ExportFormat::Json => reporter::export_json(&report, &out_path)?,
        }
        println!("\nLaporan berhasil diekspor ke: {}", out_path.display());
    }

    Ok(())
}

fn main() -> Result<()> {
    let cli = Cli::parse();

    match cli.command {
        Commands::Scan {
            path,
            export,
            out,
            threads,
            min_cutoff,
        } => run_scan(path, export, out, threads, min_cutoff),
    }
}
