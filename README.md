# Audio Crate Auditor

Fast, offline Rust CLI to audit DJ music libraries for **fake lossless / upscaled files**, **duplicate tracks**, and **missing metadata** — without modifying or deleting your original files.

## Features
- **Spectral Cutoff Analysis (FFT):** Flags potential upscaled FLAC/WAV/AIFF/M4A files using multi-segment Hann-windowed FFT via `symphonia` and `rustfft` (no FFmpeg required).
- **2-Layer Duplicate Detection:** Detects exact bit-for-bit duplicates (`BLAKE3`) and probable cross-format duplicates (duration + normalized tag matching).
- **Metadata Audit:** Checks missing Artist, Title, BPM, Key, and embedded artwork via `lofty`.
- **Parallel & Lightweight:** Multi-core scanning powered by `rayon` with chunk-based decoding for low RAM usage.
- **Read-Only Safety:** Strictly inspects files and outputs a terminal summary plus optional CSV/JSON reports.

## Usage
```powershell
# Basic scan
audio-crate-auditor scan "D:\DJ_Crate"

# Export full report to CSV with custom thread count
audio-crate-auditor scan "D:\DJ_Crate" --export csv --out report.csv --threads 4

# Export to JSON
audio-crate-auditor scan "D:\DJ_Crate" --export json --out report.json
```
