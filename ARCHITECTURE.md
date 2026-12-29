# Arsitektur Teknis — Audio Crate Auditor

## 1. Struktur Folder Proyek
```text
audio-crate-auditor/
├── Cargo.toml
├── PRD.md
├── ARCHITECTURE.md
├── AGENT_PLAN.md
├── README.md
└── src/
    ├── main.rs            # Entry point, CLI parsing (clap), orchestrator
    ├── models.rs          # Struct TrackReport, DuplicateGroup, AuditSummary, QualityStatus
    ├── scanner.rs         # WalkDir recursive discovery + filter ekstensi
    ├── metadata.rs        # Ekstraksi tag & properti audio via lofty
    ├── duplicate.rs       # BLAKE3 exact hash + durasi/fingerprint similarity grouping
    ├── spectral.rs        # Audio decoding (symphonia) + FFT cutoff detection (rustfft)
    └── reporter.rs        # Tampilan tabel CLI + ekspor CSV/JSON
```
