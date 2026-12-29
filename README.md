<p align="center">
  <img src="assets/logo.svg" alt="Audio Crate Auditor logo" width="88" height="88" />
</p>

<h1 align="center">Audio Crate Auditor</h1>

<p align="center">
  Fast, offline, read-only DJ crate auditor built with Rust and Tauri v2.<br />
  Detect fake lossless files, inspect 2D spectrograms, catch duplicates, check clipping, and audit missing metadata without FFmpeg.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Rust-2021-orange" alt="Rust 2021" />
  <img src="https://img.shields.io/badge/Tauri-v2-24C8DB" alt="Tauri v2" />
  <img src="https://img.shields.io/badge/Platform-Windows%20x64-0078D6" alt="Windows x64" />
  <img src="https://img.shields.io/badge/Mode-Read--Only%20%26%20Offline-16A34A" alt="Read-Only and Offline" />
  <img src="https://img.shields.io/badge/License-MIT-blue" alt="MIT License" />
</p>

---

## Preview

<p align="center">
  <img src="assets/preview.png" alt="Audio Crate Auditor Desktop GUI preview" width="900" />
</p>

## Features

### Desktop GUI (`audio-crate-auditor-gui.exe`)
- **Crate Auditor Mode:** Recursively scan folders (`.flac`, `.wav`, `.aiff`, `.aif`, `.mp3`, `.m4a`) with live progress, quick status filters (`All`, `Issues`, `True Lossless`, `Upscale`, `Low Lossy`, `Lossy OK`, `Unreadable`, `Missing Tags`), sorting, and search.
- **2D Spectrogram Mode (Spek-style):** Inspect any single audio file with a time-frequency canvas, dynamic Nyquist axis, dB colorbar (`-120 dB` to `0 dB`), interactive hover crosshair (`Time | Freq | Level`), cutoff line toggle, and 3 palettes (`Spek Classic`, `Inferno`, `Grayscale`).
- **Peak dBFS & 4-Tier Clipping Detection:** Measures raw per-channel sample peaks (including positive `> 0 dBFS` lossy overshoots) and classifies tracks into:
  - `Clean` (`Peak < -0.1 dBFS`, 0 clipped samples)
  - `Safe Clipping` (`Peak <= +0.3 dBFS`, `<= 50` clipped samples)
  - `Normal Clipping` (`Peak <= +1.0 dBFS`, `<= 500` clipped samples)
  - `Heavy (Not Recommended)` (`Peak > +1.0 dBFS` or `> 500` clipped samples)
- **2-Layer Duplicate Finder:** Detects exact bit-for-bit copies (`BLAKE3`) and probable cross-format duplicates (normalized name/tag + `±1.5s` duration tolerance).
- **Workflow Helpers:** One-click `Open in Spectrogram`, `Reveal in Explorer`, `Copy Path`, drag-and-drop folder/file support, and `CSV` / `JSON` export.
- **Bilingual & Themed:** Full English interface by default with an `EN / ID` toggle (Indonesian) and `Light / Dark` mode.

### Standalone CLI (`audio-crate-auditor.exe`)
- Zero external dependencies (no FFmpeg required).
- Multi-core scanning via `rayon` with streaming chunk decode for low memory usage.
- Strictly read-only toward user audio files, with graceful error handling for corrupt files.

## Quick Start

### Desktop GUI
Download `audio-crate-auditor-gui.exe` from Releases (or build it below) and double-click to launch. No installer or FFmpeg setup required.

### CLI Usage
```powershell
# Basic folder scan
.\target\release\audio-crate-auditor.exe scan "D:\DJ_Crate" --threads 4

# Export full audit report to CSV
.\target\release\audio-crate-auditor.exe scan "D:\DJ_Crate" --export csv --out report.csv --threads 4

# Export full audit report to JSON with custom cutoff threshold (Hz)
.\target\release\audio-crate-auditor.exe scan "D:\DJ_Crate" --export json --out report.json --min-cutoff 18500
```

## Build from Source (Windows x64 MSVC)

Prerequisites: Rust (`stable-x86_64-pc-windows-msvc`), Node.js, and WebView2 Runtime (pre-installed on Windows 10/11).

```powershell
# Build & test the CLI + shared Rust core
cargo test -j 4
cargo build --release -j 4

# Build the standalone Desktop GUI executable
cd gui
npm.cmd install
npm.cmd run build
cd src-tauri
cargo build --release -j 4 --features tauri/custom-protocol
```

Output binaries:
- CLI: `target\release\audio-crate-auditor.exe`
- GUI: `gui\src-tauri\target\release\audio-crate-auditor-gui.exe`

## License

MIT License. See [LICENSE](LICENSE) for details.
