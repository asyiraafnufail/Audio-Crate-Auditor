#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::path::PathBuf;
use std::sync::Mutex;

use serde::Serialize;
use tauri::{Emitter, State};

use audio_crate_auditor::models::{AuditReport, SpectrogramData};
use audio_crate_auditor::{reporter, run_audit, spectral};

#[derive(Default)]
struct LastReport(Mutex<Option<AuditReport>>);

#[derive(Clone, Serialize)]
struct ScanProgressPayload {
    current: usize,
    total: usize,
    file_name: String,
}

#[tauri::command]
async fn scan_crate(
    app: tauri::AppHandle,
    state: State<'_, LastReport>,
    path: String,
    threads: Option<usize>,
    min_cutoff: Option<f32>,
) -> Result<AuditReport, String> {
    let target = PathBuf::from(path);
    let cutoff = min_cutoff.unwrap_or(spectral::DEFAULT_MIN_CUTOFF_HZ);
    let app_handle = app.clone();

    let report = tauri::async_runtime::spawn_blocking(move || {
        run_audit(target, threads, cutoff, move |current, total, file_name| {
            let _ = app_handle.emit(
                "scan-progress",
                ScanProgressPayload {
                    current,
                    total,
                    file_name,
                },
            );
        })
    })
    .await
    .map_err(|err| format!("Task scan gagal dijalankan: {err}"))?
    .map_err(|err| format!("{err}"))?;

    if let Ok(mut guard) = state.0.lock() {
        *guard = Some(report.clone());
    }

    Ok(report)
}

#[tauri::command]
fn export_report(
    state: State<'_, LastReport>,
    format: String,
    out_path: String,
) -> Result<String, String> {
    let report = state
        .0
        .lock()
        .map_err(|_| "Gagal membaca state laporan terakhir.".to_string())?
        .clone()
        .ok_or_else(|| "Belum ada hasil scan untuk diekspor.".to_string())?;

    let path = PathBuf::from(&out_path);
    match format.to_ascii_lowercase().as_str() {
        "csv" => reporter::export_csv(&report.tracks, &path).map_err(|err| format!("{err}"))?,
        "json" => reporter::export_json(&report, &path).map_err(|err| format!("{err}"))?,
        other => return Err(format!("Format ekspor tidak didukung: {other}")),
    }

    Ok(out_path)
}

#[tauri::command]
fn reveal_in_explorer(path: String) -> Result<(), String> {
    let target = std::path::Path::new(&path);
    if !target.exists() {
        return Err(format!("File tidak ditemukan: {path}"));
    }

    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("explorer.exe")
            .arg(format!("/select,{path}"))
            .spawn()
            .map_err(|err| format!("Gagal membuka File Explorer: {err}"))?;
        Ok(())
    }

    #[cfg(not(target_os = "windows"))]
    {
        Err("Fitur Buka di Explorer saat ini hanya tersedia di Windows.".to_string())
    }
}

#[tauri::command]
async fn analyze_spectrogram(
    path: String,
    min_cutoff: Option<f32>,
) -> Result<SpectrogramData, String> {
    let target = PathBuf::from(path);
    let cutoff = min_cutoff.unwrap_or(spectral::DEFAULT_MIN_CUTOFF_HZ);

    tauri::async_runtime::spawn_blocking(move || {
        spectral::generate_spectrogram(&target, 520, 256, cutoff)
    })
    .await
    .map_err(|err| format!("Spectrogram task failed: {err}"))?
    .map_err(|err| format!("{err}"))
}

#[tauri::command]
fn inspect_drop_target(path: String) -> Result<String, String> {
    let target = std::path::Path::new(&path);
    if target.is_dir() {
        Ok("dir".to_string())
    } else if target.is_file() {
        Ok("file".to_string())
    } else {
        Err(format!("Path not found: {path}"))
    }
}

fn main() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(LastReport::default())
        .invoke_handler(tauri::generate_handler![
            scan_crate,
            export_report,
            reveal_in_explorer,
            analyze_spectrogram,
            inspect_drop_target
        ])
        .build(tauri::generate_context!());

    match app {
        Ok(instance) => instance.run(|_, _| {}),
        Err(err) => {
            eprintln!("Gagal menjalankan Audio Crate Auditor GUI: {err}");
        }
    }
}
