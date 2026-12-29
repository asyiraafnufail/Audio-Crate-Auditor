# Agent Execution Plan — Audio Crate Auditor

## Context & Environment
- OS: Windows 10 Pro x64 (`x86_64-pc-windows-msvc`).
- Hardware constraint: Selalu gunakan `cargo check -j 4` dan `cargo build -j 4` agar CPU tidak overheating.
- Aturan kode: Pure Rust, **read-only** terhadap file audio user, tanpa FFmpeg eksternal, tanpa `.unwrap()` pada parsing file.

## Tahapan Eksekusi (Kerjakan Berurutan)

### Phase 1: Scaffold & Models
1. Inisialisasi proyek dengan `Cargo.toml` yang sudah ditentukan.
2. Buat `src/models.rs` berisi enum `QualityStatus`, struct `TrackReport`, `DuplicateGroup`, `AuditSummary`. Semua struct wajib derive `Serialize`.
3. Buat `src/scanner.rs` untuk scan rekursif ekstensi `.flac`, `.wav`, `.aiff`, `.mp3`, `.m4a` (case-insensitive).
4. **Verifikasi:** `cargo check -j 4`.

### Phase 2: Metadata & Exact Duplicate
1. Implementasikan `src/metadata.rs` memakai `lofty` untuk mengambil: `title`, `artist`, `bpm`, `initial_key`, `has_artwork`, `bitrate_kbps`, `sample_rate_hz`, `duration_secs`, dan daftar `missing_tags`.
2. Implementasikan `src/duplicate.rs` dengan fungsi:
   - `compute_blake3(path)` menggunakan streaming reader (buffer 64 KB).
   - `group_duplicates(reports)` untuk mengelompokkan exact duplicate (hash sama) dan probable duplicate (durasi ±1.5 detik + normalisasi teks `artist - title`).
3. **Verifikasi:** `cargo check -j 4`.

### Phase 3: Spectral Analyzer (Fake Lossless Detection)
1. Implementasikan `src/spectral.rs` memakai `symphonia` dan `rustfft`:
   - Buka file dan cari default audio track.
   - Ambil hingga 4 cuplikan masing-masing ~5 detik (posisi 20%, 40%, 60%, 80%). Jika tidak bisa seek (misal sebagian MP3 VBR), fallback baca sequential dari awal dan pilih jendela dengan energi RMS tertinggi.
   - Konversi ke mono `f32`, terapkan Hann window (FFT size `4096`).
   - Hitung rata-rata spektrum daya dalam dB relatif terhadap puncak.
   - Tentukan `cutoff_hz` dan klasifikasikan ke `QualityStatus`.
2. **Verifikasi:** `cargo check -j 4` + unit test sederhana dengan sinyal sinus/noise sintetis.

### Phase 4: CLI Orchestrator & Reporter
1. Implementasikan `src/reporter.rs` memakai `comfy-table` untuk output ringkasan terminal, serta fungsi ekspor CSV dan JSON.
2. Hubungkan semua modul di `src/main.rs` memakai `clap` (`scan` subcommand), `rayon` thread pool, dan `indicatif` progress bar.
3. **Verifikasi:** `cargo build --release -j 4`.

### Phase 5: Pengujian Manual (User)
1. Uji binary di folder sampel kecil (10–20 file) yang berisi campuran FLAC asli, FLAC hasil upscale dari MP3 128 kbps, file duplikat, dan file tanpa tag.
2. Bandingkan hasil `cutoff_hz` terhadap tampilan spektrogram di **Spek**.