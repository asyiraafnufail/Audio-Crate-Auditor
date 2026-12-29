use std::path::Path;

use anyhow::{Context, Result};
use lofty::file::{AudioFile, TaggedFileExt};
use lofty::probe::Probe;
use lofty::tag::{Accessor, ItemKey};

pub fn all_missing_tags() -> Vec<String> {
    vec![
        "artist".to_string(),
        "title".to_string(),
        "bpm".to_string(),
        "key".to_string(),
        "artwork".to_string(),
    ]
}

#[derive(Debug, Clone, Default)]
pub struct TrackMetadata {
    pub title: Option<String>,
    pub artist: Option<String>,
    pub bpm: Option<String>,
    pub initial_key: Option<String>,
    pub has_artwork: bool,
    pub bitrate_kbps: Option<u32>,
    pub sample_rate_hz: Option<u32>,
    pub duration_secs: Option<f64>,
    pub missing_tags: Vec<String>,
}

fn clean_opt(value: Option<String>) -> Option<String> {
    value.and_then(|s| {
        let trimmed = s.trim();
        if trimmed.is_empty() {
            None
        } else {
            Some(trimmed.to_string())
        }
    })
}

pub fn extract_metadata(path: &Path) -> Result<TrackMetadata> {
    let tagged_file = Probe::open(path)
        .with_context(|| format!("Gagal membuka file metadata: {}", path.display()))?
        .guess_file_type()
        .with_context(|| format!("Gagal mendeteksi tipe file audio: {}", path.display()))?
        .read()
        .with_context(|| format!("Gagal membaca metadata: {}", path.display()))?;

    let properties = tagged_file.properties();
    let bitrate_kbps = properties
        .audio_bitrate()
        .or_else(|| properties.overall_bitrate());
    let sample_rate_hz = properties.sample_rate();
    let duration = properties.duration();
    let duration_secs = if duration.is_zero() {
        None
    } else {
        Some(duration.as_secs_f64())
    };

    let mut title: Option<String> = None;
    let mut artist: Option<String> = None;
    let mut bpm: Option<String> = None;
    let mut initial_key: Option<String> = None;
    let mut has_artwork = false;

    let primary_first = tagged_file
        .primary_tag()
        .into_iter()
        .chain(tagged_file.tags().iter());

    for tag in primary_first {
        if !has_artwork && !tag.pictures().is_empty() {
            has_artwork = true;
        }
        if title.is_none() {
            title = clean_opt(tag.title().map(|v| v.into_owned()));
        }
        if artist.is_none() {
            artist = clean_opt(tag.artist().map(|v| v.into_owned()));
        }
        if bpm.is_none() {
            bpm = clean_opt(
                tag.get_string(&ItemKey::Bpm)
                    .or_else(|| tag.get_string(&ItemKey::IntegerBpm))
                    .map(|v| v.to_string()),
            );
        }
        if initial_key.is_none() {
            initial_key = clean_opt(tag.get_string(&ItemKey::InitialKey).map(|v| v.to_string()));
        }
    }

    let mut missing_tags = Vec::new();
    if artist.is_none() {
        missing_tags.push("artist".to_string());
    }
    if title.is_none() {
        missing_tags.push("title".to_string());
    }
    if bpm.is_none() {
        missing_tags.push("bpm".to_string());
    }
    if initial_key.is_none() {
        missing_tags.push("key".to_string());
    }
    if !has_artwork {
        missing_tags.push("artwork".to_string());
    }

    Ok(TrackMetadata {
        title,
        artist,
        bpm,
        initial_key,
        has_artwork,
        bitrate_kbps,
        sample_rate_hz,
        duration_secs,
        missing_tags,
    })
}
