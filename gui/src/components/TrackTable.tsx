import { useEffect, useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { SpectrumChart } from "./SpectrumChart";
import type { StatusFilter } from "./SummaryStrip";
import {
  STATUS_LABEL,
  type TrackReport,
  formatCutoff,
  formatDuration,
  formatFileSize,
  isFlaggedTrack,
} from "../types";

type SortKey = "file_name" | "quality_status" | "cutoff_hz" | "duration_secs";

interface TrackTableProps {
  tracks: TrackReport[];
  filter: StatusFilter;
  onFilterChange: (filter: StatusFilter) => void;
  onActionError: (message: string) => void;
}

const FILTER_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: "ALL", label: "Semua" },
  { value: "ISSUES", label: "Bermasalah" },
  { value: "TrueLossless", label: "True Lossless" },
  { value: "SuspectedUpscale", label: "Upscale" },
  { value: "LowQualityLossy", label: "Lossy Rendah" },
  { value: "LossyOk", label: "Lossy OK" },
  { value: "Unreadable", label: "Unreadable" },
  { value: "MISSING_TAGS", label: "Tag Kosong" },
];

export function TrackTable({
  tracks,
  filter,
  onFilterChange,
  onActionError,
}: TrackTableProps) {
  const [query, setQuery] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("file_name");
  const [sortAsc, setSortAsc] = useState(true);
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [copiedPath, setCopiedPath] = useState<string | null>(null);

  const issuesCount = useMemo(
    () => tracks.filter(isFlaggedTrack).length,
    [tracks]
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSelectedPath(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = tracks.filter((track) => {
      if (filter === "ISSUES") {
        if (!isFlaggedTrack(track)) return false;
      } else if (filter === "MISSING_TAGS") {
        if (track.missing_tags.length === 0) return false;
      } else if (filter !== "ALL" && track.quality_status !== filter) {
        return false;
      }

      if (!q) return true;
      const haystack = [
        track.file_name,
        track.artist ?? "",
        track.title ?? "",
        track.missing_tags.join(" "),
        STATUS_LABEL[track.quality_status],
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });

    const sorted = [...list].sort((a, b) => {
      let cmp = 0;
      switch (sortKey) {
        case "file_name":
          cmp = a.file_name.localeCompare(b.file_name);
          break;
        case "quality_status":
          cmp = a.quality_status.localeCompare(b.quality_status);
          break;
        case "cutoff_hz":
          cmp = (a.cutoff_hz ?? -1) - (b.cutoff_hz ?? -1);
          break;
        case "duration_secs":
          cmp = (a.duration_secs ?? -1) - (b.duration_secs ?? -1);
          break;
      }
      return sortAsc ? cmp : -cmp;
    });

    return sorted;
  }, [tracks, filter, query, sortKey, sortAsc]);

  const selectedTrack = useMemo(
    () => tracks.find((t) => t.path === selectedPath) ?? null,
    [tracks, selectedPath]
  );

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc((prev) => !prev);
    } else {
      setSortKey(key);
      setSortAsc(key === "file_name" || key === "quality_status");
    }
  };

  const sortIndicator = (key: SortKey) => {
    if (sortKey !== key) return "";
    return sortAsc ? " ▲" : " ▼";
  };

  return (
    <>
      <div className="filter-bar">
        <input
          type="search"
          className="input search-input"
          placeholder="Cari nama file, artist, title, atau tag kosong..."
          aria-label="Cari track"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />

        <div className="filter-buttons" role="group" aria-label="Filter status">
          {FILTER_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              className={`btn ${filter === opt.value ? "btn-active" : ""}`}
              onClick={() => onFilterChange(opt.value)}
            >
              {opt.value === "ISSUES" ? `${opt.label} (${issuesCount})` : opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className={`results-layout ${selectedTrack ? "has-detail" : ""}`}>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>
                  <button
                    type="button"
                    className="sort-btn"
                    onClick={() => toggleSort("file_name")}
                  >
                    File{sortIndicator("file_name")}
                  </button>
                </th>
                <th>
                  <button
                    type="button"
                    className="sort-btn"
                    onClick={() => toggleSort("quality_status")}
                  >
                    Status{sortIndicator("quality_status")}
                  </button>
                </th>
                <th>
                  <button
                    type="button"
                    className="sort-btn"
                    onClick={() => toggleSort("cutoff_hz")}
                  >
                    Cutoff{sortIndicator("cutoff_hz")}
                  </button>
                </th>
                <th>Format</th>
                <th>
                  <button
                    type="button"
                    className="sort-btn"
                    onClick={() => toggleSort("duration_secs")}
                  >
                    Durasi{sortIndicator("duration_secs")}
                  </button>
                </th>
                <th>Tag Kosong</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="table-empty">
                    Tidak ada track yang cocok dengan filter saat ini.{" "}
                    <button
                      type="button"
                      className="btn"
                      onClick={() => {
                        setQuery("");
                        onFilterChange("ALL");
                      }}
                    >
                      Reset Filter
                    </button>
                  </td>
                </tr>
              ) : (
                filtered.map((track) => {
                  const isSelected = track.path === selectedPath;
                  return (
                    <tr
                      key={track.path}
                      className={isSelected ? "row-selected" : ""}
                    >
                      <td className="cell-file">
                        <button
                          type="button"
                          className="file-btn"
                          title={track.path}
                          onClick={() =>
                            setSelectedPath(isSelected ? null : track.path)
                          }
                        >
                          {track.file_name}
                        </button>
                        {(track.artist || track.title) && (
                          <div className="cell-sub">
                            {[track.artist, track.title].filter(Boolean).join(" / ")}
                          </div>
                        )}
                      </td>
                      <td>
                        <span
                          className={`status-tag status-${track.quality_status}`}
                        >
                          {STATUS_LABEL[track.quality_status]}
                        </span>
                      </td>
                      <td className="cell-mono">
                        {formatCutoff(track.cutoff_hz)}
                      </td>
                      <td className="cell-mono">
                        {track.extension.toUpperCase()}
                        {track.sample_rate_hz
                          ? ` ${(track.sample_rate_hz / 1000).toFixed(1)}k`
                          : ""}
                      </td>
                      <td className="cell-mono">
                        {formatDuration(track.duration_secs)}
                      </td>
                      <td className="cell-sub">
                        {track.missing_tags.length > 0
                          ? track.missing_tags.join(", ")
                          : "-"}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {selectedTrack && (
          <aside className="detail-panel" aria-label="Detail track">
            <div className="detail-header">
              <h3>{selectedTrack.file_name}</h3>
              <button
                type="button"
                className="btn"
                onClick={() => setSelectedPath(null)}
                aria-label="Tutup panel detail"
              >
                Tutup
              </button>
            </div>

            <div className="detail-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  void invoke("reveal_in_explorer", {
                    path: selectedTrack.path,
                  }).catch((err) => onActionError(String(err)));
                }}
              >
                Buka di Explorer
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  void navigator.clipboard
                    .writeText(selectedTrack.path)
                    .then(() => {
                      setCopiedPath(selectedTrack.path);
                      window.setTimeout(() => setCopiedPath(null), 1500);
                    })
                    .catch(() => onActionError("Gagal menyalin path ke clipboard."));
                }}
              >
                {copiedPath === selectedTrack.path ? "Tersalin" : "Salin Path"}
              </button>
            </div>

            <SpectrumChart
              profile={selectedTrack.spectrum_profile}
              sampleRateHz={selectedTrack.sample_rate_hz}
              cutoffHz={selectedTrack.cutoff_hz}
            />

            <dl className="detail-list">
              <dt>Status</dt>
              <dd>
                <span
                  className={`status-tag status-${selectedTrack.quality_status}`}
                >
                  {STATUS_LABEL[selectedTrack.quality_status]}
                </span>
              </dd>

              <dt>Cutoff</dt>
              <dd className="cell-mono">
                {formatCutoff(selectedTrack.cutoff_hz)}
              </dd>

              <dt>Artist</dt>
              <dd>{selectedTrack.artist ?? "-"}</dd>

              <dt>Title</dt>
              <dd>{selectedTrack.title ?? "-"}</dd>

              <dt>BPM / Key</dt>
              <dd className="cell-mono">
                {selectedTrack.bpm ?? "-"} / {selectedTrack.initial_key ?? "-"}
              </dd>

              <dt>Artwork</dt>
              <dd>{selectedTrack.has_artwork ? "Ada" : "Tidak ada"}</dd>

              <dt>Bitrate</dt>
              <dd className="cell-mono">
                {selectedTrack.bitrate_kbps
                  ? `${selectedTrack.bitrate_kbps} kbps`
                  : "-"}
              </dd>

              <dt>Sample Rate</dt>
              <dd className="cell-mono">
                {selectedTrack.sample_rate_hz
                  ? `${selectedTrack.sample_rate_hz} Hz`
                  : "-"}
              </dd>

              <dt>Durasi</dt>
              <dd className="cell-mono">
                {formatDuration(selectedTrack.duration_secs)}
              </dd>

              <dt>Ukuran</dt>
              <dd className="cell-mono">
                {formatFileSize(selectedTrack.file_size_bytes)}
              </dd>

              <dt>Tag Kosong</dt>
              <dd>
                {selectedTrack.missing_tags.length > 0
                  ? selectedTrack.missing_tags.join(", ")
                  : "Lengkap"}
              </dd>

              <dt>Grup Duplikat</dt>
              <dd className="cell-mono">
                {selectedTrack.duplicate_group_id ?? "-"}
              </dd>

              <dt>BLAKE3</dt>
              <dd className="cell-mono">
                {selectedTrack.blake3_hash
                  ? `${selectedTrack.blake3_hash.slice(0, 16)}...`
                  : "-"}
              </dd>

              <dt>Lokasi</dt>
              <dd className="cell-mono">{selectedTrack.path}</dd>
            </dl>

            {selectedTrack.error && (
              <div className="detail-error">{selectedTrack.error}</div>
            )}
          </aside>
        )}
      </div>
    </>
  );
}
