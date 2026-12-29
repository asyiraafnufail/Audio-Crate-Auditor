use std::fmt;
use std::path::PathBuf;

use serde::Serialize;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
pub enum QualityStatus {
    TrueLossless,
    SuspectedUpscale,
    LossyOk,
    LowQualityLossy,
    Unreadable,
}

impl fmt::Display for QualityStatus {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        let label = match self {
            Self::TrueLossless => "TRUE_LOSSLESS",
            Self::SuspectedUpscale => "SUSPECTED_UPSCALE",
            Self::LossyOk => "LOSSY_OK",
            Self::LowQualityLossy => "LOW_QUALITY_LOSSY",
            Self::Unreadable => "UNREADABLE",
        };
        f.write_str(label)
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
pub enum ClippingLevel {
    Clean,
    Safe,
    Normal,
    Heavy,
}

impl fmt::Display for ClippingLevel {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        let label = match self {
            Self::Clean => "CLEAN",
            Self::Safe => "SAFE_CLIPPING",
            Self::Normal => "NORMAL_CLIPPING",
            Self::Heavy => "HEAVY_NOT_RECOMMENDED",
        };
        f.write_str(label)
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
pub enum DuplicateKind {
    Exact,
    Probable,
}

impl fmt::Display for DuplicateKind {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        let label = match self {
            Self::Exact => "EXACT",
            Self::Probable => "PROBABLE",
        };
        f.write_str(label)
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct TrackReport {
    pub path: PathBuf,
    pub file_name: String,
    pub extension: String,
    pub file_size_bytes: u64,
    pub blake3_hash: Option<String>,
    pub title: Option<String>,
    pub artist: Option<String>,
    pub bpm: Option<String>,
    pub initial_key: Option<String>,
    pub has_artwork: bool,
    pub bitrate_kbps: Option<u32>,
    pub sample_rate_hz: Option<u32>,
    pub duration_secs: Option<f64>,
    pub missing_tags: Vec<String>,
    pub cutoff_hz: Option<f32>,
    pub spectrum_profile: Vec<f32>,
    pub peak_dbfs: Option<f32>,
    pub clipped_samples: u64,
    pub clipping_level: ClippingLevel,
    pub quality_status: QualityStatus,
    pub is_lossless_format: bool,
    pub duplicate_group_id: Option<usize>,
    pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct DuplicateGroup {
    pub group_id: usize,
    pub kind: DuplicateKind,
    pub match_key: String,
    pub files: Vec<PathBuf>,
}

#[derive(Debug, Clone, Serialize)]
pub struct AuditSummary {
    pub scanned_root: PathBuf,
    pub total_files: usize,
    pub true_lossless_count: usize,
    pub suspected_upscale_count: usize,
    pub lossy_ok_count: usize,
    pub low_quality_lossy_count: usize,
    pub unreadable_count: usize,
    pub missing_metadata_count: usize,
    pub exact_duplicate_groups: usize,
    pub probable_duplicate_groups: usize,
    pub elapsed_secs: f64,
}

#[derive(Debug, Clone, Serialize)]
pub struct AuditReport {
    pub summary: AuditSummary,
    pub tracks: Vec<TrackReport>,
    pub duplicate_groups: Vec<DuplicateGroup>,
}

#[derive(Debug, Clone, Serialize)]
pub struct SpectrogramData {
    pub path: PathBuf,
    pub file_name: String,
    pub codec_name: String,
    pub channels: u32,
    pub sample_rate_hz: u32,
    pub bitrate_kbps: Option<u32>,
    pub duration_secs: f64,
    pub cutoff_hz: Option<f32>,
    pub peak_dbfs: Option<f32>,
    pub clipped_samples: u64,
    pub clipping_level: ClippingLevel,
    pub quality_status: QualityStatus,
    pub is_lossless_codec: bool,
    pub width: usize,
    pub height: usize,
    pub min_db: f32,
    pub max_db: f32,
    pub pixels: Vec<u8>,
}
