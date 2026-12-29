use std::fs::File;
use std::io::BufWriter;
use std::path::Path;

use anyhow::{Context, Result};
use comfy_table::{Cell, Color, ContentArrangement, Table};
use serde::Serialize;

use crate::models::{AuditReport, QualityStatus, TrackReport};

#[derive(Serialize)]
struct CsvTrackRow<'a> {
    path: String,
    file_name: &'a str,
    extension: &'a str,
    file_size_bytes: u64,
    blake3_hash: &'a str,
    title: &'a str,
    artist: &'a str,
    bpm: &'a str,
    initial_key: &'a str,
    has_artwork: bool,
    bitrate_kbps: Option<u32>,
    sample_rate_hz: Option<u32>,
    duration_secs: Option<String>,
    missing_tags: String,
    cutoff_hz: Option<String>,
    peak_dbfs: Option<String>,
    clipped_samples: u64,
    clipping_level: String,
    quality_status: String,
    is_lossless_format: bool,
    duplicate_group_id: Option<usize>,
    error: &'a str,
}

fn status_cell(status: QualityStatus) -> Cell {
    let color = match status {
        QualityStatus::TrueLossless | QualityStatus::LossyOk => Color::Green,
        QualityStatus::SuspectedUpscale => Color::Yellow,
        QualityStatus::LowQualityLossy => Color::DarkYellow,
        QualityStatus::Unreadable => Color::Red,
    };
    Cell::new(status.to_string()).fg(color)
}

pub fn print_terminal_report(report: &AuditReport) {
    let s = &report.summary;

    let mut summary_table = Table::new();
    summary_table.set_content_arrangement(ContentArrangement::Dynamic);
    summary_table.set_header(vec!["Metrik", "Nilai"]);
    summary_table.add_row(vec!["Folder Dipindai", &s.scanned_root.display().to_string()]);
    summary_table.add_row(vec!["Total File Audio", &s.total_files.to_string()]);
    summary_table.add_row(vec!["True Lossless", &s.true_lossless_count.to_string()]);
    summary_table.add_row(vec![
        "Suspected Upscale",
        &s.suspected_upscale_count.to_string(),
    ]);
    summary_table.add_row(vec!["Lossy OK", &s.lossy_ok_count.to_string()]);
    summary_table.add_row(vec![
        "Low Quality Lossy",
        &s.low_quality_lossy_count.to_string(),
    ]);
    summary_table.add_row(vec!["Unreadable / Corrupt", &s.unreadable_count.to_string()]);
    summary_table.add_row(vec![
        "File dengan Metadata Kosong",
        &s.missing_metadata_count.to_string(),
    ]);
    summary_table.add_row(vec![
        "Grup Duplikat Exact (BLAKE3)",
        &s.exact_duplicate_groups.to_string(),
    ]);
    summary_table.add_row(vec![
        "Grup Duplikat Probable",
        &s.probable_duplicate_groups.to_string(),
    ]);
    summary_table.add_row(vec!["Waktu Pindai", &format!("{:.2}s", s.elapsed_secs)]);

    println!("\n=== Audio Crate Auditor — Ringkasan Audit ===");
    println!("{summary_table}");

    let flagged: Vec<&TrackReport> = report
        .tracks
        .iter()
        .filter(|t| {
            matches!(
                t.quality_status,
                QualityStatus::SuspectedUpscale
                    | QualityStatus::LowQualityLossy
                    | QualityStatus::Unreadable
            ) || !t.missing_tags.is_empty()
                || t.error.is_some()
        })
        .collect();

    if !flagged.is_empty() {
        let mut issue_table = Table::new();
        issue_table.set_content_arrangement(ContentArrangement::Dynamic);
        issue_table.set_header(vec!["File", "Status", "Cutoff (Hz)", "Tag Kosong", "Catatan"]);

        for track in flagged {
            let cutoff_str = track
                .cutoff_hz
                .map(|hz| format!("{hz:.0}"))
                .unwrap_or_else(|| "-".to_string());
            let missing_str = if track.missing_tags.is_empty() {
                "-".to_string()
            } else {
                track.missing_tags.join(", ")
            };
            let note = track.error.as_deref().unwrap_or("-");

            issue_table.add_row(vec![
                Cell::new(&track.file_name),
                status_cell(track.quality_status),
                Cell::new(cutoff_str),
                Cell::new(missing_str),
                Cell::new(note),
            ]);
        }

        println!("\n=== File yang Perlu Diperhatikan ===");
        println!("{issue_table}");
    }

    if !report.duplicate_groups.is_empty() {
        let mut dup_table = Table::new();
        dup_table.set_content_arrangement(ContentArrangement::Dynamic);
        dup_table.set_header(vec!["Grup", "Jenis", "Kunci", "File"]);

        for group in &report.duplicate_groups {
            let key_display = if group.match_key.len() > 16 {
                format!("{}...", &group.match_key[..16])
            } else {
                group.match_key.clone()
            };
            let files_display = group
                .files
                .iter()
                .map(|p| {
                    p.file_name()
                        .and_then(|n| n.to_str())
                        .map(|s| s.to_string())
                        .unwrap_or_else(|| p.display().to_string())
                })
                .collect::<Vec<_>>()
                .join("\n");

            dup_table.add_row(vec![
                group.group_id.to_string(),
                group.kind.to_string(),
                key_display,
                files_display,
            ]);
        }

        println!("\n=== Grup Duplikat ===");
        println!("{dup_table}");
    }
}

pub fn export_csv(tracks: &[TrackReport], out_path: &Path) -> Result<()> {
    let mut writer = csv::Writer::from_path(out_path)
        .with_context(|| format!("Gagal membuat file CSV: {}", out_path.display()))?;

    for track in tracks {
        let row = CsvTrackRow {
            path: track.path.display().to_string(),
            file_name: &track.file_name,
            extension: &track.extension,
            file_size_bytes: track.file_size_bytes,
            blake3_hash: track.blake3_hash.as_deref().unwrap_or(""),
            title: track.title.as_deref().unwrap_or(""),
            artist: track.artist.as_deref().unwrap_or(""),
            bpm: track.bpm.as_deref().unwrap_or(""),
            initial_key: track.initial_key.as_deref().unwrap_or(""),
            has_artwork: track.has_artwork,
            bitrate_kbps: track.bitrate_kbps,
            sample_rate_hz: track.sample_rate_hz,
            duration_secs: track.duration_secs.map(|d| format!("{d:.2}")),
            missing_tags: track.missing_tags.join(";"),
            cutoff_hz: track.cutoff_hz.map(|hz| format!("{hz:.0}")),
            peak_dbfs: track
                .peak_dbfs
                .map(|db| if db >= 0.0 { format!("+{db:.2}") } else { format!("{db:.2}") }),
            clipped_samples: track.clipped_samples,
            clipping_level: track.clipping_level.to_string(),
            quality_status: track.quality_status.to_string(),
            is_lossless_format: track.is_lossless_format,
            duplicate_group_id: track.duplicate_group_id,
            error: track.error.as_deref().unwrap_or(""),
        };

        writer
            .serialize(row)
            .with_context(|| format!("Gagal menulis baris CSV untuk {}", track.file_name))?;
    }

    writer
        .flush()
        .with_context(|| format!("Gagal menyimpan file CSV: {}", out_path.display()))?;
    Ok(())
}

pub fn export_json(report: &AuditReport, out_path: &Path) -> Result<()> {
    let file = File::create(out_path)
        .with_context(|| format!("Gagal membuat file JSON: {}", out_path.display()))?;
    let writer = BufWriter::new(file);
    serde_json::to_writer_pretty(writer, report)
        .with_context(|| format!("Gagal menulis JSON ke {}", out_path.display()))?;
    Ok(())
}
