use std::path::PathBuf;
use std::sync::Mutex;

use anyhow::Result;
use clap::{Parser, Subcommand, ValueEnum};
use indicatif::{ProgressBar, ProgressStyle};

use audio_crate_auditor::{reporter, run_audit, spectral};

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

fn run_scan(
    path: PathBuf,
    export: Option<ExportFormat>,
    out: Option<PathBuf>,
    threads: Option<usize>,
    min_cutoff: f32,
) -> Result<()> {
    let pb_slot: Mutex<Option<ProgressBar>> = Mutex::new(None);

    let report = run_audit(path.clone(), threads, min_cutoff, |current, total, _| {
        if let Ok(mut guard) = pb_slot.lock() {
            let pb = guard.get_or_insert_with(|| {
                let bar = ProgressBar::new(total as u64);
                let style = ProgressStyle::with_template(
                    "[{elapsed_precise}] [{bar:40.cyan/blue}] {pos}/{len} ({eta})",
                )
                .unwrap_or_else(|_| ProgressStyle::default_bar())
                .progress_chars("#>-");
                bar.set_style(style);
                bar
            });
            pb.set_position(current as u64);
        }
    })?;

    if let Ok(mut guard) = pb_slot.lock() {
        if let Some(pb) = guard.take() {
            pb.finish_and_clear();
        }
    }

    if report.tracks.is_empty() {
        println!(
            "Tidak ditemukan file audio yang didukung (.flac, .wav, .aiff, .aif, .mp3, .m4a) di {}",
            path.display()
        );
        return Ok(());
    }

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
