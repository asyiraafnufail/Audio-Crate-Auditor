# PRD — Audio Crate Auditor (v1.0 MVP)

## 1. Ringkasan Produk
**Audio Crate Auditor** adalah utilitas CLI lintas platform (fokus awal: Windows 10 x64 MSVC) berbasis Rust untuk mengaudit library musik secara **cepat, otomatis, 100% offline, dan read-only**. Aplikasi ini menggantikan pengecekan manual file satu per satu (seperti membuka Spek atau Kid3) sebelum file dimasukkan ke USB Rekordbox/Serato.

## 2. Tujuan & Metrik Keberhasilan
- **Tujuan Utama:** Mendeteksi file *fake lossless* / *upscaled*, menemukan lagu duplikat (identik maupun beda format), dan melaporkan metadata kosong tanpa memodifikasi/menghapus file asli.
- **Target Performa:** Mampu memindai 1.000 file audio secara paralel dengan konsumsi RAM stabil (streaming/chunk sampling, tidak memuat seluruh file ke memori).
- **Portabilitas:** Satu binary `.exe` mandiri tanpa ketergantungan FFmpeg eksternal.

## 3. Ruang Lingkup MVP (v1.0)
### Termasuk (In-Scope)
- Pemindaian rekursif folder audio (`.flac`, `.wav`, `.aiff`, `.mp3`, `.m4a`).
- Deteksi **Fake Lossless / Upscale** via analisis spektrum FFT (*hard cutoff* frekuensi).
- Deteksi **Duplikat 2 Lapis**:
  - Lapis 1: Hash file **BLAKE3** (duplikat identik bit-per-bit).
  - Lapis 2: Kecocokan durasi (toleransi ±1.5 detik) + *normalized filename/tag* atau *energy envelope* ringan (lagu sama beda format/bitrate).
- Audit **Metadata**: Artist, Title, BPM, Key, Artwork, Bitrate, Sample Rate, dan durasi.
- Output ringkasan tabel di terminal + opsi ekspor laporan ke **JSON** atau **CSV**.
- Mode **Read-Only** secara default (tidak menghapus/memindahkan file).
- *Graceful error handling* untuk file corrupt agar scan tidak berhenti total.

### Tidak Termasuk (Out-of-Scope v1.0)
- GUI Desktop (masuk roadmap v1.5 dengan Tauri v2 + React).
- Fitur auto-delete atau auto-rename file.
- Pengambilan metadata dari internet (Spotify/Discogs API).

## 4. Perintah CLI
```text
audio-crate-auditor scan <PATH> [--export <csv|json>] [--out <FILE>] [--threads <N>] [--min-cutoff <HZ>]
```
