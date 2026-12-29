use std::f32::consts::PI;
use std::fs::File;
use std::io::ErrorKind;
use std::path::Path;

use anyhow::{anyhow, Context, Result};
use rustfft::num_complex::Complex;
use rustfft::FftPlanner;
use symphonia::core::audio::SampleBuffer;
use symphonia::core::codecs::{
    CodecType, DecoderOptions, CODEC_TYPE_ALAC, CODEC_TYPE_FLAC, CODEC_TYPE_NULL,
};
use symphonia::core::errors::Error as SymphoniaError;
use symphonia::core::formats::{FormatOptions, SeekMode, SeekTo};
use symphonia::core::io::MediaSourceStream;
use symphonia::core::meta::MetadataOptions;
use symphonia::core::probe::Hint;
use symphonia::core::units::Time;

use crate::metadata;
use crate::models::{ClippingLevel, QualityStatus, SpectrogramData};

pub const DEFAULT_MIN_CUTOFF_HZ: f32 = 19_000.0;
pub const SPECTRUM_PROFILE_BINS: usize = 64;
const SPEC_FFT_SIZE: usize = 2048;
const SPEC_MIN_DB: f32 = -120.0;
const SPEC_MAX_DB: f32 = 0.0;
const CLIP_SAMPLE_THRESHOLD: f32 = 0.9999;
const FFT_SIZE: usize = 4096;
const HOP_SIZE: usize = 2048;
const SEGMENT_SECS: f64 = 5.0;
const SAMPLE_POSITIONS: [f64; 4] = [0.20, 0.40, 0.60, 0.80];
const MAX_SEQUENTIAL_SECS: f64 = 90.0;
const SILENCE_RMS_THRESHOLD: f32 = 1e-5;
const CUTOFF_DB_THRESHOLD: f32 = -65.0;
const LOSSY_LOW_CUTOFF_HZ: f32 = 16_500.0;
const LOSSY_LOW_BITRATE_KBPS: u32 = 192;
const SMOOTH_RADIUS: usize = 3;

#[derive(Debug, Clone)]
pub struct SpectralResult {
    pub cutoff_hz: Option<f32>,
    pub spectrum_profile: Vec<f32>,
    pub peak_dbfs: Option<f32>,
    pub clipped_samples: u64,
    pub clipping_level: ClippingLevel,
    pub sample_rate_hz: u32,
    pub duration_secs: Option<f64>,
    pub is_lossless_codec: bool,
    pub quality_status: QualityStatus,
}

pub fn classify_clipping(peak_dbfs: Option<f32>, clipped_samples: u64) -> ClippingLevel {
    let Some(peak) = peak_dbfs else {
        return ClippingLevel::Clean;
    };

    if peak > 1.0 || clipped_samples > 500 {
        ClippingLevel::Heavy
    } else if peak > 0.3 || clipped_samples > 50 {
        ClippingLevel::Normal
    } else if peak >= -0.1 || clipped_samples > 0 {
        ClippingLevel::Safe
    } else {
        ClippingLevel::Clean
    }
}

fn update_peak_stats(samples: &[f32], max_abs: &mut f32, clipped: &mut u64) {
    for &s in samples {
        let a = s.abs();
        if a.is_finite() {
            if a > *max_abs {
                *max_abs = a;
            }
            if a >= CLIP_SAMPLE_THRESHOLD {
                *clipped += 1;
            }
        }
    }
}

pub fn amplitude_to_dbfs(max_abs: f32) -> Option<f32> {
    if max_abs > 1e-9 && max_abs.is_finite() {
        Some(20.0 * max_abs.log10())
    } else {
        None
    }
}

fn is_lossless_codec(codec: CodecType) -> bool {
    if codec == CODEC_TYPE_FLAC || codec == CODEC_TYPE_ALAC {
        return true;
    }

    if let Some(desc) = symphonia::default::get_codecs().get_codec(codec) {
        let name = desc.short_name.to_ascii_lowercase();
        if name.starts_with("pcm_") || name == "flac" || name == "alac" {
            return true;
        }
    }

    false
}

fn hann_window(size: usize) -> Vec<f32> {
    if size <= 1 {
        return vec![1.0; size];
    }
    let denom = (size - 1) as f32;
    (0..size)
        .map(|i| 0.5 * (1.0 - (2.0 * PI * i as f32 / denom).cos()))
        .collect()
}

fn compute_rms(samples: &[f32]) -> f32 {
    if samples.is_empty() {
        return 0.0;
    }
    let sum_sq: f32 = samples.iter().map(|s| s * s).sum();
    (sum_sq / samples.len() as f32).sqrt()
}

fn downsample_profile(db_spectrum: &[f32], bins: usize) -> Vec<f32> {
    if db_spectrum.is_empty() || bins == 0 {
        return Vec::new();
    }

    let len = db_spectrum.len();
    let mut profile = Vec::with_capacity(bins);
    for b in 0..bins {
        let start = b * len / bins;
        let end = ((b + 1) * len / bins).max(start + 1).min(len);
        let peak = db_spectrum[start..end]
            .iter()
            .copied()
            .reduce(f32::max)
            .unwrap_or(-90.0);
        profile.push(peak.clamp(-90.0, 0.0));
    }
    profile
}

fn estimate_cutoff_and_profile(samples: &[f32], sample_rate: u32) -> Option<(f32, Vec<f32>)> {
    if sample_rate == 0 || samples.len() < FFT_SIZE {
        return None;
    }

    let window = hann_window(FFT_SIZE);
    let mut planner = FftPlanner::<f32>::new();
    let fft = planner.plan_fft_forward(FFT_SIZE);

    let num_bins = FFT_SIZE / 2 + 1;
    let mut avg_power = vec![0.0f64; num_bins];
    let mut active_frames = 0usize;
    let mut fft_buf = vec![Complex::new(0.0f32, 0.0f32); FFT_SIZE];

    let mut offset = 0usize;
    while offset + FFT_SIZE <= samples.len() {
        let frame = &samples[offset..offset + FFT_SIZE];
        let rms = compute_rms(frame);
        if rms >= SILENCE_RMS_THRESHOLD {
            for (dst, (&s, &w)) in fft_buf.iter_mut().zip(frame.iter().zip(window.iter())) {
                *dst = Complex::new(s * w, 0.0);
            }

            fft.process(&mut fft_buf);

            for (dst, bin) in avg_power.iter_mut().zip(fft_buf.iter().take(num_bins)) {
                let power = (bin.re * bin.re + bin.im * bin.im) as f64;
                *dst += power;
            }
            active_frames += 1;
        }
        offset += HOP_SIZE;
    }

    if active_frames == 0 {
        return None;
    }

    let inv_frames = 1.0 / active_frames as f64;
    for p in &mut avg_power {
        *p *= inv_frames;
    }

    let nyquist = sample_rate as f32 * 0.5;
    let bin_hz = sample_rate as f32 / FFT_SIZE as f32;

    let mid_lo = (200.0 / bin_hz).floor().max(1.0) as usize;
    let mid_hi = ((10_000.0f32.min(nyquist * 0.8)) / bin_hz)
        .ceil()
        .min((num_bins - 1) as f32) as usize;

    let reference_power = avg_power
        .get(mid_lo..=mid_hi)
        .and_then(|slice| slice.iter().copied().reduce(f64::max))
        .unwrap_or(0.0);

    let ref_power = if reference_power > 0.0 {
        reference_power
    } else {
        avg_power
            .iter()
            .skip(1)
            .copied()
            .reduce(f64::max)
            .unwrap_or(0.0)
    };

    if ref_power <= 1e-18 {
        return None;
    }

    let db_spectrum: Vec<f32> = avg_power
        .iter()
        .map(|&p| {
            let ratio = (p / ref_power).max(1e-12);
            (10.0 * ratio.log10()) as f32
        })
        .collect();

    let scan_lo = (1_000.0 / bin_hz).floor().max(1.0) as usize;
    let scan_hi = ((nyquist * 0.96) / bin_hz)
        .floor()
        .min((num_bins - 1) as f32) as usize;

    if scan_hi <= scan_lo {
        return None;
    }

    let profile = downsample_profile(&db_spectrum, SPECTRUM_PROFILE_BINS);

    for i in (scan_lo..=scan_hi).rev() {
        let win_start = i.saturating_sub(SMOOTH_RADIUS);
        let win_end = (i + SMOOTH_RADIUS).min(num_bins - 1);
        let count = (win_end - win_start + 1) as f32;
        let smoothed: f32 = db_spectrum[win_start..=win_end].iter().sum::<f32>() / count;

        if smoothed >= CUTOFF_DB_THRESHOLD {
            return Some(((i as f32 * bin_hz).min(nyquist), profile));
        }
    }

    Some((scan_lo as f32 * bin_hz, profile))
}

pub fn estimate_cutoff_hz(samples: &[f32], sample_rate: u32) -> Option<f32> {
    estimate_cutoff_and_profile(samples, sample_rate).map(|(cutoff, _)| cutoff)
}

pub fn classify_quality(
    cutoff_hz: Option<f32>,
    sample_rate_hz: u32,
    is_lossless: bool,
    bitrate_kbps: Option<u32>,
    min_cutoff_hz: f32,
) -> QualityStatus {
    let Some(cutoff) = cutoff_hz else {
        return QualityStatus::Unreadable;
    };

    if is_lossless {
        let nyquist = sample_rate_hz as f32 * 0.5;
        let effective_threshold = min_cutoff_hz.min(nyquist * 0.90);
        if cutoff >= effective_threshold {
            QualityStatus::TrueLossless
        } else {
            QualityStatus::SuspectedUpscale
        }
    } else if cutoff < LOSSY_LOW_CUTOFF_HZ
        || bitrate_kbps.is_some_and(|b| b < LOSSY_LOW_BITRATE_KBPS)
    {
        QualityStatus::LowQualityLossy
    } else {
        QualityStatus::LossyOk
    }
}

fn append_mono_samples(
    decoded: symphonia::core::audio::AudioBufferRef<'_>,
    out: &mut Vec<f32>,
    max_samples: usize,
    max_abs: &mut f32,
    clipped: &mut u64,
) {
    let spec = *decoded.spec();
    let channels = spec.channels.count();
    if channels == 0 {
        return;
    }

    let capacity = decoded.capacity() as u64;
    let mut sample_buf = SampleBuffer::<f32>::new(capacity, spec);
    sample_buf.copy_interleaved_ref(decoded);
    let interleaved = sample_buf.samples();

    // Ukur peak & clipping pada sampel mentah per channel sebelum downmix ke mono.
    update_peak_stats(interleaved, max_abs, clipped);

    if channels == 1 {
        let remaining = max_samples.saturating_sub(out.len());
        let take = remaining.min(interleaved.len());
        out.extend_from_slice(&interleaved[..take]);
    } else {
        let inv_ch = 1.0 / channels as f32;
        for frame in interleaved.chunks_exact(channels) {
            if out.len() >= max_samples {
                break;
            }
            let sum: f32 = frame.iter().sum();
            out.push(sum * inv_ch);
        }
    }
}

fn decode_segment(
    format: &mut Box<dyn symphonia::core::formats::FormatReader>,
    decoder: &mut Box<dyn symphonia::core::codecs::Decoder>,
    track_id: u32,
    max_samples: usize,
    max_abs: &mut f32,
    clipped: &mut u64,
) -> Vec<f32> {
    let mut samples = Vec::with_capacity(max_samples.min(44_100 * 6));

    while samples.len() < max_samples {
        let packet = match format.next_packet() {
            Ok(p) => p,
            Err(SymphoniaError::IoError(ref err)) if err.kind() == ErrorKind::UnexpectedEof => {
                break;
            }
            Err(SymphoniaError::ResetRequired) => {
                decoder.reset();
                continue;
            }
            Err(_) => break,
        };

        if packet.track_id() != track_id {
            continue;
        }

        match decoder.decode(&packet) {
            Ok(decoded) => append_mono_samples(decoded, &mut samples, max_samples, max_abs, clipped),
            Err(SymphoniaError::DecodeError(_)) => continue,
            Err(SymphoniaError::IoError(ref err)) if err.kind() == ErrorKind::UnexpectedEof => {
                break;
            }
            Err(_) => break,
        }
    }

    samples
}

fn pick_highest_energy_segments(
    samples: &[f32],
    window_len: usize,
    max_windows: usize,
) -> Vec<Vec<f32>> {
    if samples.len() < FFT_SIZE || window_len == 0 {
        return Vec::new();
    }

    let mut ranked: Vec<(f32, usize, usize)> = Vec::new();
    let mut start = 0usize;
    while start < samples.len() {
        let end = (start + window_len).min(samples.len());
        if end - start >= FFT_SIZE {
            let rms = compute_rms(&samples[start..end]);
            ranked.push((rms, start, end));
        }
        start = end;
    }

    ranked.sort_by(|a, b| b.0.total_cmp(&a.0));
    ranked
        .into_iter()
        .take(max_windows)
        .map(|(_, s, e)| samples[s..e].to_vec())
        .collect()
}

pub fn analyze_spectrum(
    path: &Path,
    bitrate_kbps: Option<u32>,
    min_cutoff_hz: f32,
) -> Result<SpectralResult> {
    let file = File::open(path)
        .with_context(|| format!("Gagal membuka file audio: {}", path.display()))?;
    let mss = MediaSourceStream::new(Box::new(file), Default::default());

    let mut hint = Hint::new();
    if let Some(ext) = path.extension().and_then(|e| e.to_str()) {
        hint.with_extension(ext);
    }

    let probed = symphonia::default::get_probe()
        .format(
            &hint,
            mss,
            &FormatOptions::default(),
            &MetadataOptions::default(),
        )
        .with_context(|| format!("Format audio tidak dikenali: {}", path.display()))?;

    let mut format = probed.format;

    let track = format
        .tracks()
        .iter()
        .find(|t| t.codec_params.codec != CODEC_TYPE_NULL)
        .ok_or_else(|| anyhow!("Tidak ada audio track di {}", path.display()))?;

    let track_id = track.id;
    let codec = track.codec_params.codec;
    let sample_rate_hz = track
        .codec_params
        .sample_rate
        .ok_or_else(|| anyhow!("Sample rate tidak tersedia di {}", path.display()))?;

    let duration_secs = match (track.codec_params.n_frames, track.codec_params.time_base) {
        (Some(n_frames), Some(tb)) => {
            let t = tb.calc_time(n_frames);
            Some(t.seconds as f64 + t.frac)
        }
        (Some(n_frames), None) => Some(n_frames as f64 / sample_rate_hz as f64),
        _ => None,
    };

    let lossless = is_lossless_codec(codec);
    let mut decoder = symphonia::default::get_codecs()
        .make(&track.codec_params, &DecoderOptions::default())
        .with_context(|| format!("Gagal inisialisasi decoder: {}", path.display()))?;

    let segment_samples = (sample_rate_hz as f64 * SEGMENT_SECS).round() as usize;
    let mut segments: Vec<Vec<f32>> = Vec::new();
    let mut seek_worked = false;
    let mut max_abs = 0.0f32;
    let mut clipped_samples = 0u64;

    if let Some(total_secs) = duration_secs {
        if total_secs >= 10.0 {
            for pos in SAMPLE_POSITIONS {
                let target = total_secs * pos;
                let seek_time = Time::from(target);
                let seek_result = format.seek(
                    SeekMode::Coarse,
                    SeekTo::Time {
                        time: seek_time,
                        track_id: Some(track_id),
                    },
                );

                if seek_result.is_ok() {
                    seek_worked = true;
                    decoder.reset();
                    let seg = decode_segment(
                        &mut format,
                        &mut decoder,
                        track_id,
                        segment_samples,
                        &mut max_abs,
                        &mut clipped_samples,
                    );
                    if seg.len() >= FFT_SIZE {
                        segments.push(seg);
                    }
                }
            }
        }
    }

    // Fallback sequential untuk file pendek atau stream yang tidak mendukung seek (misal sebagian MP3 VBR).
    if segments.is_empty() && !seek_worked {
        let max_seq_samples = (sample_rate_hz as f64 * MAX_SEQUENTIAL_SECS).round() as usize;
        let sequential = decode_segment(
            &mut format,
            &mut decoder,
            track_id,
            max_seq_samples,
            &mut max_abs,
            &mut clipped_samples,
        );
        segments = pick_highest_energy_segments(&sequential, segment_samples, SAMPLE_POSITIONS.len());
    }

    // Gunakan segmen aktif dengan cutoff tertinggi beserta profil spektrumnya agar intro/breakdown pelan tidak memicu false positive.
    let best = segments
        .iter()
        .filter_map(|seg| estimate_cutoff_and_profile(seg, sample_rate_hz))
        .max_by(|a, b| a.0.total_cmp(&b.0));

    let (cutoff_hz, spectrum_profile) = match best {
        Some((hz, profile)) => (Some(hz), profile),
        None => (None, Vec::new()),
    };

    let peak_dbfs = amplitude_to_dbfs(max_abs);
    let clipping_level = classify_clipping(peak_dbfs, clipped_samples);
    let quality_status =
        classify_quality(cutoff_hz, sample_rate_hz, lossless, bitrate_kbps, min_cutoff_hz);

    Ok(SpectralResult {
        cutoff_hz,
        spectrum_profile,
        peak_dbfs,
        clipped_samples,
        clipping_level,
        sample_rate_hz,
        duration_secs,
        is_lossless_codec: lossless,
        quality_status,
    })
}

pub fn compute_spectrogram_pixels(
    columns_power: &[Vec<f32>],
    width: usize,
    height: usize,
) -> Vec<u8> {
    if columns_power.is_empty() || width == 0 || height == 0 {
        return vec![0u8; width.saturating_mul(height)];
    }

    let mut peak_power = 0.0f32;
    for col in columns_power {
        for &p in col {
            if p > peak_power {
                peak_power = p;
            }
        }
    }

    if peak_power <= 1e-18 {
        return vec![0u8; width.saturating_mul(height)];
    }

    let num_cols = columns_power.len();
    let db_span = (SPEC_MAX_DB - SPEC_MIN_DB).max(1.0);
    let mut pixels = vec![0u8; width.saturating_mul(height)];

    for x in 0..width {
        let src_start = x * num_cols / width;
        let src_end = ((x + 1) * num_cols / width).max(src_start + 1).min(num_cols);

        for y in 0..height {
            // y = 0 adalah Nyquist (paling atas), y = height - 1 adalah 0 Hz (bawah).
            let freq_bin = height - 1 - y;
            let mut max_p = 0.0f32;
            for col in &columns_power[src_start..src_end] {
                if let Some(&p) = col.get(freq_bin) {
                    if p > max_p {
                        max_p = p;
                    }
                }
            }

            let ratio = (max_p / peak_power).max(1e-12);
            let db = (10.0 * ratio.log10()).clamp(SPEC_MIN_DB, SPEC_MAX_DB);
            let norm = (db - SPEC_MIN_DB) / db_span;
            pixels[y * width + x] = (norm * 255.0).round().clamp(0.0, 255.0) as u8;
        }
    }

    pixels
}

fn push_stft_column(
    frame: &[f32],
    window: &[f32],
    fft: &std::sync::Arc<dyn rustfft::Fft<f32>>,
    fft_buf: &mut [Complex<f32>],
    height_bins: usize,
) -> Vec<f32> {
    let num_bins = SPEC_FFT_SIZE / 2 + 1;
    for (dst, (&s, &w)) in fft_buf.iter_mut().zip(frame.iter().zip(window.iter())) {
        *dst = Complex::new(s * w, 0.0);
    }
    fft.process(fft_buf);

    let mut col = Vec::with_capacity(height_bins);
    for b in 0..height_bins {
        let start = b * num_bins / height_bins;
        let end = ((b + 1) * num_bins / height_bins)
            .max(start + 1)
            .min(num_bins);
        let mut max_p = 0.0f32;
        for bin in &fft_buf[start..end] {
            let p = bin.re * bin.re + bin.im * bin.im;
            if p > max_p {
                max_p = p;
            }
        }
        col.push(max_p);
    }
    col
}

pub fn generate_spectrogram(
    path: &Path,
    width_cols: usize,
    height_bins: usize,
    min_cutoff_hz: f32,
) -> Result<SpectrogramData> {
    let width = width_cols.clamp(64, 1024);
    let height = height_bins.clamp(64, 512);

    let file_name = path
        .file_name()
        .and_then(|n| n.to_str())
        .map(|s| s.to_string())
        .unwrap_or_else(|| path.display().to_string());

    let bitrate_kbps = metadata::extract_metadata(path)
        .ok()
        .and_then(|m| m.bitrate_kbps);
    let spectral_info = analyze_spectrum(path, bitrate_kbps, min_cutoff_hz)?;

    let file = File::open(path)
        .with_context(|| format!("Gagal membuka file audio: {}", path.display()))?;
    let mss = MediaSourceStream::new(Box::new(file), Default::default());

    let mut hint = Hint::new();
    if let Some(ext) = path.extension().and_then(|e| e.to_str()) {
        hint.with_extension(ext);
    }

    let probed = symphonia::default::get_probe()
        .format(
            &hint,
            mss,
            &FormatOptions::default(),
            &MetadataOptions::default(),
        )
        .with_context(|| format!("Format audio tidak dikenali: {}", path.display()))?;

    let mut format = probed.format;
    let track = format
        .tracks()
        .iter()
        .find(|t| t.codec_params.codec != CODEC_TYPE_NULL)
        .ok_or_else(|| anyhow!("Tidak ada audio track di {}", path.display()))?;

    let track_id = track.id;
    let codec = track.codec_params.codec;
    let codec_name = symphonia::default::get_codecs()
        .get_codec(codec)
        .map(|c| c.short_name.to_ascii_uppercase())
        .unwrap_or_else(|| "UNKNOWN".to_string());
    let sample_rate_hz = track
        .codec_params
        .sample_rate
        .ok_or_else(|| anyhow!("Sample rate tidak tersedia di {}", path.display()))?;
    let channels = track
        .codec_params
        .channels
        .map(|c| c.count() as u32)
        .unwrap_or(2);
    let est_frames = track.codec_params.n_frames;

    let mut decoder = symphonia::default::get_codecs()
        .make(&track.codec_params, &DecoderOptions::default())
        .with_context(|| format!("Gagal inisialisasi decoder: {}", path.display()))?;

    // Target sekitar width_cols kolom STFT dengan batas memori konstan (rolling buffer).
    let hop_samples = match est_frames {
        Some(nf) if nf > SPEC_FFT_SIZE as u64 => {
            ((nf as usize).saturating_sub(SPEC_FFT_SIZE) / width.max(1)).max(SPEC_FFT_SIZE / 2)
        }
        _ => (sample_rate_hz as usize / 4).max(SPEC_FFT_SIZE / 2),
    };

    let window = hann_window(SPEC_FFT_SIZE);
    let mut planner = FftPlanner::<f32>::new();
    let fft = planner.plan_fft_forward(SPEC_FFT_SIZE);
    let mut fft_buf = vec![Complex::new(0.0f32, 0.0f32); SPEC_FFT_SIZE];

    let mut rolling: Vec<f32> = Vec::with_capacity(SPEC_FFT_SIZE * 2);
    let mut columns: Vec<Vec<f32>> = Vec::with_capacity(width.saturating_add(16));
    let mut total_frames_decoded: u64 = 0;
    let mut full_max_abs = 0.0f32;
    let mut full_clipped_samples = 0u64;

    loop {
        let packet = match format.next_packet() {
            Ok(p) => p,
            Err(SymphoniaError::IoError(ref err)) if err.kind() == ErrorKind::UnexpectedEof => {
                break;
            }
            Err(SymphoniaError::ResetRequired) => {
                decoder.reset();
                continue;
            }
            Err(_) => break,
        };

        if packet.track_id() != track_id {
            continue;
        }

        let decoded = match decoder.decode(&packet) {
            Ok(d) => d,
            Err(SymphoniaError::DecodeError(_)) => continue,
            Err(SymphoniaError::IoError(ref err)) if err.kind() == ErrorKind::UnexpectedEof => {
                break;
            }
            Err(_) => break,
        };

        let spec = *decoded.spec();
        let ch = spec.channels.count();
        if ch == 0 {
            continue;
        }
        let mut sample_buf = SampleBuffer::<f32>::new(decoded.capacity() as u64, spec);
        sample_buf.copy_interleaved_ref(decoded);
        let interleaved = sample_buf.samples();
        update_peak_stats(interleaved, &mut full_max_abs, &mut full_clipped_samples);

        if ch == 1 {
            total_frames_decoded += interleaved.len() as u64;
            rolling.extend_from_slice(interleaved);
        } else {
            let inv_ch = 1.0 / ch as f32;
            for frame in interleaved.chunks_exact(ch) {
                total_frames_decoded += 1;
                let sum: f32 = frame.iter().sum();
                rolling.push(sum * inv_ch);
            }
        }

        while rolling.len() >= SPEC_FFT_SIZE {
            let col = push_stft_column(
                &rolling[..SPEC_FFT_SIZE],
                &window,
                &fft,
                &mut fft_buf,
                height,
            );
            columns.push(col);

            let drop_count = hop_samples.min(rolling.len());
            rolling.drain(..drop_count);
        }
    }

    if columns.is_empty() && rolling.len() >= 256 {
        let mut padded = vec![0.0f32; SPEC_FFT_SIZE];
        let copy_len = rolling.len().min(SPEC_FFT_SIZE);
        padded[..copy_len].copy_from_slice(&rolling[..copy_len]);
        columns.push(push_stft_column(&padded, &window, &fft, &mut fft_buf, height));
    }

    let decoded_dur = if sample_rate_hz > 0 {
        total_frames_decoded as f64 / sample_rate_hz as f64
    } else {
        0.0
    };
    let duration_secs = spectral_info.duration_secs.unwrap_or(decoded_dur).max(decoded_dur);
    let pixels = compute_spectrogram_pixels(&columns, width, height);

    let full_peak_dbfs = amplitude_to_dbfs(full_max_abs).or(spectral_info.peak_dbfs);
    let full_clipping_level = classify_clipping(full_peak_dbfs, full_clipped_samples);

    Ok(SpectrogramData {
        path: path.to_path_buf(),
        file_name,
        codec_name,
        channels,
        sample_rate_hz,
        bitrate_kbps,
        duration_secs,
        cutoff_hz: spectral_info.cutoff_hz,
        peak_dbfs: full_peak_dbfs,
        clipped_samples: full_clipped_samples,
        clipping_level: full_clipping_level,
        quality_status: spectral_info.quality_status,
        is_lossless_codec: spectral_info.is_lossless_codec,
        width,
        height,
        min_db: SPEC_MIN_DB,
        max_db: SPEC_MAX_DB,
        pixels,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn generate_multitone(sample_rate: u32, duration_secs: f32, max_freq_hz: f32) -> Vec<f32> {
        let total_samples = (sample_rate as f32 * duration_secs) as usize;
        let mut samples = vec![0.0f32; total_samples];

        let freqs: Vec<f64> = (1..=80)
            .map(|i| 250.0 + (i as f64 / 80.0) * (max_freq_hz as f64 - 250.0))
            .collect();
        let amp = 0.8f64 / freqs.len() as f64;
        let two_pi = 2.0 * std::f64::consts::PI;

        for (n, s) in samples.iter_mut().enumerate() {
            let t = n as f64 / sample_rate as f64;
            let mut val = 0.0f64;
            for (k, &f) in freqs.iter().enumerate() {
                let phase = (k as f64) * 1.37;
                val += (two_pi * f * t + phase).sin();
            }
            *s = (val * amp) as f32;
        }

        samples
    }

    #[test]
    fn detects_broadband_signal_as_true_lossless() {
        let sr = 44_100;
        let signal = generate_multitone(sr, 2.0, 20_500.0);
        let cutoff = estimate_cutoff_hz(&signal, sr);
        assert!(cutoff.is_some());
        let cutoff_hz = cutoff.unwrap_or(0.0);
        assert!(
            cutoff_hz >= 19_000.0,
            "expected cutoff >= 19000 Hz, got {cutoff_hz}"
        );
        assert_eq!(
            classify_quality(Some(cutoff_hz), sr, true, None, DEFAULT_MIN_CUTOFF_HZ),
            QualityStatus::TrueLossless
        );
    }

    #[test]
    fn detects_band_limited_signal_as_suspected_upscale() {
        let sr = 44_100;
        let signal = generate_multitone(sr, 2.0, 15_500.0);
        let cutoff = estimate_cutoff_hz(&signal, sr);
        assert!(cutoff.is_some());
        let cutoff_hz = cutoff.unwrap_or(0.0);
        assert!(
            (15_000.0..=16_500.0).contains(&cutoff_hz),
            "expected cutoff near 15.5 kHz, got {cutoff_hz}"
        );
        assert_eq!(
            classify_quality(Some(cutoff_hz), sr, true, None, DEFAULT_MIN_CUTOFF_HZ),
            QualityStatus::SuspectedUpscale
        );
    }

    #[test]
    fn handles_silence_without_panic() {
        let silence = vec![0.0f32; 44_100];
        assert_eq!(estimate_cutoff_hz(&silence, 44_100), None);
        assert_eq!(
            classify_quality(None, 44_100, true, None, DEFAULT_MIN_CUTOFF_HZ),
            QualityStatus::Unreadable
        );
    }

    #[test]
    fn classifies_youtube_rip_lossy_as_low_quality() {
        assert_eq!(
            classify_quality(Some(15_800.0), 44_100, false, None, DEFAULT_MIN_CUTOFF_HZ),
            QualityStatus::LowQualityLossy
        );
        assert_eq!(
            classify_quality(Some(19_500.0), 44_100, false, Some(320), DEFAULT_MIN_CUTOFF_HZ),
            QualityStatus::LossyOk
        );
    }

    #[test]
    fn profile_captures_band_limit_drop() {
        let sr = 44_100;
        let signal = generate_multitone(sr, 2.0, 15_500.0);
        let res = estimate_cutoff_and_profile(&signal, sr);
        assert!(res.is_some());
        let (_cutoff, profile) = res.unwrap_or((0.0, Vec::new()));
        assert_eq!(profile.len(), SPECTRUM_PROFILE_BINS);
        // Bin di atas ~17.5 kHz (index >= 51 dari 64 untuk Nyquist 22.05 kHz) harus jauh di bawah -65 dB.
        assert!(
            profile.iter().skip(52).all(|&db| db < -65.0),
            "expected high bins < -65 dB, got {:?}",
            &profile[52..]
        );
    }

    #[test]
    fn spectrogram_pixels_reflect_band_limit() {
        let width = 16;
        let height = 32;
        let mut col = vec![0.0f32; height];
        for (i, val) in col.iter_mut().enumerate() {
            // Energi hanya di setengah bawah (bin 0..20)
            *val = if i < 20 { 1.0 } else { 0.0 };
        }
        let cols = vec![col; 8];
        let pixels = compute_spectrogram_pixels(&cols, width, height);
        assert_eq!(pixels.len(), width * height);
        // Baris atas (y = 0, Nyquist) harus 0 (gelap), baris bawah (y = height - 1, 0 Hz) harus 255 (terang).
        assert_eq!(pixels[0], 0);
        assert_eq!(pixels[(height - 1) * width], 255);
    }

    #[test]
    fn measures_positive_peak_and_clipping() {
        let mut max_abs = 0.0f32;
        let mut clipped = 0u64;
        update_peak_stats(&[0.5, -0.5, 1.0, -1.12], &mut max_abs, &mut clipped);
        let db = amplitude_to_dbfs(max_abs).unwrap_or(-99.0);
        assert!(db > 0.9 && db < 1.1, "expected ~+0.98 dBFS, got {db}");
        assert_eq!(clipped, 2);

        let mut clean_max = 0.0f32;
        let mut clean_clipped = 0u64;
        update_peak_stats(&[0.5, -0.5], &mut clean_max, &mut clean_clipped);
        let clean_db = amplitude_to_dbfs(clean_max).unwrap_or(0.0);
        assert!(clean_db < -5.9 && clean_db > -6.1, "expected ~-6 dBFS, got {clean_db}");
        assert_eq!(clean_clipped, 0);
    }

    #[test]
    fn classifies_four_clipping_tiers() {
        assert_eq!(classify_clipping(None, 0), ClippingLevel::Clean);
        assert_eq!(classify_clipping(Some(-1.2), 0), ClippingLevel::Clean);
        assert_eq!(classify_clipping(Some(0.0), 12), ClippingLevel::Safe);
        assert_eq!(classify_clipping(Some(0.6), 40), ClippingLevel::Normal);
        assert_eq!(classify_clipping(Some(0.1), 120), ClippingLevel::Normal);
        assert_eq!(classify_clipping(Some(1.3), 10), ClippingLevel::Heavy);
        assert_eq!(classify_clipping(Some(0.2), 600), ClippingLevel::Heavy);
    }
}
