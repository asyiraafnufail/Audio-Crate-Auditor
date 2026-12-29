use std::collections::{HashMap, HashSet};
use std::fs::File;
use std::io::{BufReader, Read};
use std::path::Path;

use anyhow::{Context, Result};

use crate::models::{DuplicateGroup, DuplicateKind, TrackReport};

const HASH_BUFFER_SIZE: usize = 64 * 1024;
const DURATION_TOLERANCE_SECS: f64 = 1.5;

pub fn compute_blake3(path: &Path) -> Result<String> {
    let file = File::open(path)
        .with_context(|| format!("Gagal membuka file untuk hash: {}", path.display()))?;
    let mut reader = BufReader::with_capacity(HASH_BUFFER_SIZE, file);
    let mut hasher = blake3::Hasher::new();
    let mut buffer = [0u8; HASH_BUFFER_SIZE];

    loop {
        let bytes_read = reader
            .read(&mut buffer)
            .with_context(|| format!("Gagal membaca file saat hashing: {}", path.display()))?;
        if bytes_read == 0 {
            break;
        }
        hasher.update(&buffer[..bytes_read]);
    }

    Ok(hasher.finalize().to_hex().to_string())
}

fn strip_leading_track_number(input: &str) -> &str {
    let trimmed = input.trim_start();
    let digit_end = trimmed
        .char_indices()
        .take_while(|(_, c)| c.is_ascii_digit())
        .map(|(i, c)| i + c.len_utf8())
        .last();

    let Some(end) = digit_end else {
        return trimmed;
    };

    if end == 0 || end > 4 {
        return trimmed;
    }

    let rest = &trimmed[end..];
    let sep_stripped = rest.trim_start_matches(|c: char| {
        c.is_whitespace() || c == '-' || c == '.' || c == '_' || c == ')'
    });

    if sep_stripped.len() < rest.len() && !sep_stripped.is_empty() {
        sep_stripped
    } else {
        trimmed
    }
}

pub fn normalize_text(input: &str) -> String {
    let stripped = strip_leading_track_number(input);
    let mut out = String::with_capacity(stripped.len());
    let mut prev_space = true;

    for ch in stripped.chars() {
        if ch.is_alphanumeric() {
            for lc in ch.to_lowercase() {
                out.push(lc);
            }
            prev_space = false;
        } else if !prev_space {
            out.push(' ');
            prev_space = true;
        }
    }

    if out.ends_with(' ') {
        out.pop();
    }
    out
}

fn probable_match_key(report: &TrackReport) -> Option<String> {
    if let (Some(artist), Some(title)) = (&report.artist, &report.title) {
        let combined = normalize_text(&format!("{artist} {title}"));
        if !combined.is_empty() {
            return Some(combined);
        }
    }

    let stem = report
        .path
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or(&report.file_name);
    let normalized = normalize_text(stem);
    if normalized.is_empty() {
        None
    } else {
        Some(normalized)
    }
}

pub fn group_duplicates(reports: &mut [TrackReport]) -> Vec<DuplicateGroup> {
    let mut groups = Vec::new();
    let mut next_group_id = 1usize;

    // Lapis 1: Exact duplicate berdasarkan BLAKE3 hash identik.
    let mut by_hash: HashMap<String, Vec<usize>> = HashMap::new();
    for (idx, report) in reports.iter().enumerate() {
        if let Some(hash) = &report.blake3_hash {
            by_hash.entry(hash.clone()).or_default().push(idx);
        }
    }

    let mut exact_buckets: Vec<(String, Vec<usize>)> = by_hash
        .into_iter()
        .filter(|(_, indices)| indices.len() >= 2)
        .collect();
    exact_buckets.sort_by(|a, b| a.0.cmp(&b.0));

    for (hash, indices) in exact_buckets {
        let group_id = next_group_id;
        next_group_id += 1;
        let files = indices
            .iter()
            .map(|&idx| reports[idx].path.clone())
            .collect();

        for idx in indices {
            reports[idx].duplicate_group_id = Some(group_id);
        }

        groups.push(DuplicateGroup {
            group_id,
            kind: DuplicateKind::Exact,
            match_key: hash,
            files,
        });
    }

    // Lapis 2: Probable duplicate berdasarkan teks normalisasi + toleransi durasi ±1.5 detik.
    let mut by_key: HashMap<String, Vec<usize>> = HashMap::new();
    for (idx, report) in reports.iter().enumerate() {
        if let Some(key) = probable_match_key(report) {
            by_key.entry(key).or_default().push(idx);
        }
    }

    let mut probable_buckets: Vec<(String, Vec<usize>)> = by_key
        .into_iter()
        .filter(|(_, indices)| indices.len() >= 2)
        .collect();
    probable_buckets.sort_by(|a, b| a.0.cmp(&b.0));

    for (key, mut indices) in probable_buckets {
        // Urutkan berdasarkan durasi agar clustering ±1.5 detik deterministik.
        indices.sort_by(|&a, &b| {
            let da = reports[a].duration_secs.unwrap_or(f64::NAN);
            let db = reports[b].duration_secs.unwrap_or(f64::NAN);
            da.total_cmp(&db)
        });

        let mut cluster: Vec<usize> = Vec::new();
        let flush_cluster = |cluster: &mut Vec<usize>,
                                 reports: &mut [TrackReport],
                                 groups: &mut Vec<DuplicateGroup>,
                                 next_group_id: &mut usize| {
            if cluster.len() < 2 {
                cluster.clear();
                return;
            }

            // Lewati cluster jika semua anggotanya sudah identik bit-per-bit.
            let unique_hashes: HashSet<&str> = cluster
                .iter()
                .filter_map(|&idx| reports[idx].blake3_hash.as_deref())
                .collect();
            let all_hashed = cluster.iter().all(|&idx| reports[idx].blake3_hash.is_some());
            if all_hashed && unique_hashes.len() <= 1 {
                cluster.clear();
                return;
            }

            let group_id = *next_group_id;
            *next_group_id += 1;
            let files = cluster
                .iter()
                .map(|&idx| reports[idx].path.clone())
                .collect();

            for &idx in cluster.iter() {
                if reports[idx].duplicate_group_id.is_none() {
                    reports[idx].duplicate_group_id = Some(group_id);
                }
            }

            groups.push(DuplicateGroup {
                group_id,
                kind: DuplicateKind::Probable,
                match_key: key.clone(),
                files,
            });
            cluster.clear();
        };

        let mut anchor_dur: Option<f64> = None;
        for idx in indices {
            let dur = match reports[idx].duration_secs {
                Some(d) => d,
                None => continue,
            };

            match anchor_dur {
                Some(anchor) if (dur - anchor).abs() <= DURATION_TOLERANCE_SECS => {
                    cluster.push(idx);
                }
                _ => {
                    flush_cluster(&mut cluster, reports, &mut groups, &mut next_group_id);
                    anchor_dur = Some(dur);
                    cluster.push(idx);
                }
            }
        }
        flush_cluster(&mut cluster, reports, &mut groups, &mut next_group_id);
    }

    groups
}

#[cfg(test)]
mod tests {
    use std::path::PathBuf;

    use super::*;
    use crate::models::{ClippingLevel, QualityStatus};

    fn make_track(
        name: &str,
        hash: Option<&str>,
        artist: Option<&str>,
        title: Option<&str>,
        duration_secs: Option<f64>,
    ) -> TrackReport {
        TrackReport {
            path: PathBuf::from(name),
            file_name: name.to_string(),
            extension: "flac".to_string(),
            file_size_bytes: 1000,
            blake3_hash: hash.map(|s| s.to_string()),
            title: title.map(|s| s.to_string()),
            artist: artist.map(|s| s.to_string()),
            bpm: None,
            initial_key: None,
            has_artwork: false,
            bitrate_kbps: None,
            sample_rate_hz: Some(44100),
            duration_secs,
            missing_tags: Vec::new(),
            cutoff_hz: Some(20000.0),
            spectrum_profile: Vec::new(),
            peak_dbfs: Some(-0.5),
            clipped_samples: 0,
            clipping_level: ClippingLevel::Clean,
            quality_status: QualityStatus::TrueLossless,
            is_lossless_format: true,
            duplicate_group_id: None,
            error: None,
        }
    }

    #[test]
    fn normalizes_track_numbers_and_symbols() {
        assert_eq!(
            normalize_text("01 - DJ Test _ Summer_Mix (VIP)!"),
            "dj test summer mix vip"
        );
        assert_eq!(normalize_text("02. Sunset.Groove"), "sunset groove");
        assert_eq!(normalize_text("Artist - Title"), "artist title");
    }

    #[test]
    fn groups_exact_duplicates_without_duplicating_as_probable() {
        let mut tracks = vec![
            make_track("a.flac", Some("hash1"), Some("A"), Some("Song"), Some(200.0)),
            make_track("b.flac", Some("hash1"), Some("A"), Some("Song"), Some(200.0)),
        ];

        let groups = group_duplicates(&mut tracks);
        assert_eq!(groups.len(), 1);
        assert_eq!(groups[0].kind, DuplicateKind::Exact);
        assert_eq!(tracks[0].duplicate_group_id, Some(1));
        assert_eq!(tracks[1].duplicate_group_id, Some(1));
    }

    #[test]
    fn groups_probable_duplicates_within_tolerance() {
        let mut tracks = vec![
            make_track("a.flac", Some("h1"), Some("Artist"), Some("Track"), Some(210.0)),
            make_track("b.mp3", Some("h2"), Some("artist"), Some("track!"), Some(211.2)),
            make_track("c.wav", Some("h3"), Some("Artist"), Some("Track"), Some(240.0)),
        ];

        let groups = group_duplicates(&mut tracks);
        assert_eq!(groups.len(), 1);
        assert_eq!(groups[0].kind, DuplicateKind::Probable);
        assert_eq!(groups[0].files.len(), 2);
        assert_eq!(tracks[0].duplicate_group_id, Some(1));
        assert_eq!(tracks[1].duplicate_group_id, Some(1));
        assert_eq!(tracks[2].duplicate_group_id, None);
    }
}
