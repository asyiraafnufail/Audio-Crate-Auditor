export type QualityStatus =
  | "TrueLossless"
  | "SuspectedUpscale"
  | "LossyOk"
  | "LowQualityLossy"
  | "Unreadable";

export type DuplicateKind = "Exact" | "Probable";

export interface TrackReport {
  path: string;
  file_name: string;
  extension: string;
  file_size_bytes: number;
  blake3_hash: string | null;
  title: string | null;
  artist: string | null;
  bpm: string | null;
  initial_key: string | null;
  has_artwork: boolean;
  bitrate_kbps: number | null;
  sample_rate_hz: number | null;
  duration_secs: number | null;
  missing_tags: string[];
  cutoff_hz: number | null;
  spectrum_profile: number[];
  peak_dbfs: number | null;
  clipped_samples: number;
  quality_status: QualityStatus;
  is_lossless_format: boolean;
  duplicate_group_id: number | null;
  error: string | null;
}

export interface DuplicateGroup {
  group_id: number;
  kind: DuplicateKind;
  match_key: string;
  files: string[];
}

export interface AuditSummary {
  scanned_root: string;
  total_files: number;
  true_lossless_count: number;
  suspected_upscale_count: number;
  lossy_ok_count: number;
  low_quality_lossy_count: number;
  unreadable_count: number;
  missing_metadata_count: number;
  exact_duplicate_groups: number;
  probable_duplicate_groups: number;
  elapsed_secs: number;
}

export interface AuditReport {
  summary: AuditSummary;
  tracks: TrackReport[];
  duplicate_groups: DuplicateGroup[];
}

export interface ScanProgress {
  current: number;
  total: number;
  file_name: string;
}

export interface SpectrogramData {
  path: string;
  file_name: string;
  codec_name: string;
  channels: number;
  sample_rate_hz: number;
  bitrate_kbps: number | null;
  duration_secs: number;
  cutoff_hz: number | null;
  peak_dbfs: number | null;
  clipped_samples: number;
  quality_status: QualityStatus;
  is_lossless_codec: boolean;
  width: number;
  height: number;
  min_db: number;
  max_db: number;
  pixels: number[];
}

export const STATUS_LABEL: Record<QualityStatus, string> = {
  TrueLossless: "True Lossless",
  SuspectedUpscale: "Suspected Upscale",
  LossyOk: "Lossy OK",
  LowQualityLossy: "Low Quality Lossy",
  Unreadable: "Unreadable",
};

export function formatDuration(secs: number | null): string {
  if (secs === null || !Number.isFinite(secs) || secs <= 0) return "-";
  const total = Math.round(secs);
  const mins = Math.floor(total / 60);
  const rem = total % 60;
  return `${mins}:${rem.toString().padStart(2, "0")}`;
}

export function formatCutoff(hz: number | null): string {
  if (hz === null || !Number.isFinite(hz)) return "-";
  return `${Math.round(hz).toLocaleString("id-ID")} Hz`;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "-";
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${bytes} B`;
}

export function formatPeakDbfs(db: number | null): string {
  if (db === null || !Number.isFinite(db)) return "-";
  const sign = db >= 0 ? "+" : "";
  return `${sign}${db.toFixed(2)} dBFS`;
}

export function isClipping(
  peakDbfs: number | null,
  clippedSamples: number
): boolean {
  return (peakDbfs !== null && peakDbfs > 0.05) || clippedSamples >= 10;
}

export function isFlaggedTrack(track: TrackReport): boolean {
  return (
    track.quality_status === "SuspectedUpscale" ||
    track.quality_status === "LowQualityLossy" ||
    track.quality_status === "Unreadable" ||
    track.missing_tags.length > 0 ||
    track.error !== null
  );
}
