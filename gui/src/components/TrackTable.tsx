import { useEffect, useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { Messages } from "../i18n";
import { SpectrumChart } from "./SpectrumChart";
import type { StatusFilter } from "./SummaryStrip";
import {
  type TrackReport,
  formatCutoff,
  formatDuration,
  formatFileSize,
  formatPeakDbfs,
  isClipping,
  isFlaggedTrack,
} from "../types";

type SortKey = "file_name" | "quality_status" | "cutoff_hz" | "duration_secs";

interface TrackTableProps {
  tracks: TrackReport[];
  filter: StatusFilter;
  t: Messages;
  onFilterChange: (filter: StatusFilter) => void;
  onOpenSpectrogram: (path: string) => void;
  onActionError: (message: string) => void;
}

export function TrackTable({
  tracks,
  filter,
  t,
  onFilterChange,
  onOpenSpectrogram,
  onActionError,
}: TrackTableProps) {
  const [query, setQuery] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("file_name");
  const [sortAsc, setSortAsc] = useState(true);
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [copiedPath, setCopiedPath] = useState<string | null>(null);

  const filterOptions: { value: StatusFilter; label: string }[] = [
    { value: "ALL", label: t.filterAll },
    { value: "ISSUES", label: t.filterIssues },
    { value: "TrueLossless", label: t.filterTrueLossless },
    { value: "SuspectedUpscale", label: t.filterUpscale },
    { value: "LowQualityLossy", label: t.filterLowLossy },
    { value: "LossyOk", label: t.filterLossyOk },
    { value: "Unreadable", label: t.filterUnreadable },
    { value: "MISSING_TAGS", label: t.filterMissingTags },
  ];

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
        t.statusLabels[track.quality_status],
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });

    return [...list].sort((a, b) => {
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
  }, [tracks, filter, query, sortKey, sortAsc, t.statusLabels]);

  const selectedTrack = useMemo(
    () => tracks.find((tr) => tr.path === selectedPath) ?? null,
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
          placeholder={t.searchPlaceholder}
          aria-label={t.searchAria}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />

        <div className="filter-buttons" role="group" aria-label="Status filters">
          {filterOptions.map((opt) => (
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
            <colgroup>
              <col />
              <col style={{ width: "132px" }} />
              <col style={{ width: "88px" }} />
              <col style={{ width: "86px" }} />
              <col style={{ width: "66px" }} />
              <col style={{ width: "130px" }} />
            </colgroup>
            <thead>
              <tr>
                <th>
                  <button
                    type="button"
                    className="sort-btn"
                    onClick={() => toggleSort("file_name")}
                  >
                    {t.colFile}
                    {sortIndicator("file_name")}
                  </button>
                </th>
                <th>
                  <button
                    type="button"
                    className="sort-btn"
                    onClick={() => toggleSort("quality_status")}
                  >
                    {t.colStatus}
                    {sortIndicator("quality_status")}
                  </button>
                </th>
                <th>
                  <button
                    type="button"
                    className="sort-btn"
                    onClick={() => toggleSort("cutoff_hz")}
                  >
                    {t.colCutoff}
                    {sortIndicator("cutoff_hz")}
                  </button>
                </th>
                <th>{t.colFormat}</th>
                <th>
                  <button
                    type="button"
                    className="sort-btn"
                    onClick={() => toggleSort("duration_secs")}
                  >
                    {t.colDuration}
                    {sortIndicator("duration_secs")}
                  </button>
                </th>
                <th>{t.colMissingTags}</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="table-empty">
                    {t.noFilterMatch}{" "}
                    <button
                      type="button"
                      className="btn"
                      onClick={() => {
                        setQuery("");
                        onFilterChange("ALL");
                      }}
                    >
                      {t.resetFilter}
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
                          {t.statusLabels[track.quality_status]}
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
                      <td
                        className="cell-sub"
                        title={
                          track.missing_tags.length > 0
                            ? track.missing_tags.join(", ")
                            : undefined
                        }
                      >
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
          <aside className="detail-panel" aria-label={t.detailAria}>
            <div className="detail-header">
              <h3>{selectedTrack.file_name}</h3>
              <button
                type="button"
                className="btn"
                onClick={() => setSelectedPath(null)}
                aria-label={t.closeDetailAria}
              >
                {t.close}
              </button>
            </div>

            <div className="detail-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => onOpenSpectrogram(selectedTrack.path)}
              >
                {t.openInSpectrogram}
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  void invoke("reveal_in_explorer", {
                    path: selectedTrack.path,
                  }).catch((err) => onActionError(String(err)));
                }}
              >
                {t.revealExplorer}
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
                    .catch(() => onActionError(t.copyFailed));
                }}
              >
                {copiedPath === selectedTrack.path ? t.copied : t.copyPath}
              </button>
            </div>

            <SpectrumChart
              profile={selectedTrack.spectrum_profile}
              sampleRateHz={selectedTrack.sample_rate_hz}
              cutoffHz={selectedTrack.cutoff_hz}
              t={t}
            />

            <dl className="detail-list">
              <dt>{t.labelStatus}</dt>
              <dd>
                <span
                  className={`status-tag status-${selectedTrack.quality_status}`}
                >
                  {t.statusLabels[selectedTrack.quality_status]}
                </span>
              </dd>

              <dt>{t.labelCutoff}</dt>
              <dd className="detail-mono">
                {formatCutoff(selectedTrack.cutoff_hz)}
              </dd>

              <dt>{t.labelPeak}</dt>
              <dd className="detail-mono">
                {formatPeakDbfs(selectedTrack.peak_dbfs)}
              </dd>

              <dt>{t.labelClipping}</dt>
              <dd>
                {isClipping(
                  selectedTrack.peak_dbfs,
                  selectedTrack.clipped_samples
                ) ? (
                  <span className="status-tag status-Unreadable">
                    {t.clippedSamplesCount(selectedTrack.clipped_samples)}
                  </span>
                ) : (
                  t.clippingClean
                )}
              </dd>

              <dt>{t.labelArtist}</dt>
              <dd>{selectedTrack.artist ?? "-"}</dd>

              <dt>{t.labelTitle}</dt>
              <dd>{selectedTrack.title ?? "-"}</dd>

              <dt>{t.labelBpmKey}</dt>
              <dd className="detail-mono">
                {selectedTrack.bpm ?? "-"} / {selectedTrack.initial_key ?? "-"}
              </dd>

              <dt>{t.labelArtwork}</dt>
              <dd>{selectedTrack.has_artwork ? t.artworkPresent : t.artworkMissing}</dd>

              <dt>{t.labelBitrate}</dt>
              <dd className="detail-mono">
                {selectedTrack.bitrate_kbps
                  ? `${selectedTrack.bitrate_kbps} kbps`
                  : "-"}
              </dd>

              <dt>{t.labelSampleRate}</dt>
              <dd className="detail-mono">
                {selectedTrack.sample_rate_hz
                  ? `${selectedTrack.sample_rate_hz} Hz`
                  : "-"}
              </dd>

              <dt>{t.labelDuration}</dt>
              <dd className="detail-mono">
                {formatDuration(selectedTrack.duration_secs)}
              </dd>

              <dt>{t.labelSize}</dt>
              <dd className="detail-mono">
                {formatFileSize(selectedTrack.file_size_bytes)}
              </dd>

              <dt>{t.labelMissingTags}</dt>
              <dd>
                {selectedTrack.missing_tags.length > 0
                  ? selectedTrack.missing_tags.join(", ")
                  : t.tagsComplete}
              </dd>

              <dt>{t.labelDuplicateGroup}</dt>
              <dd className="detail-mono">
                {selectedTrack.duplicate_group_id ?? "-"}
              </dd>

              <dt>BLAKE3</dt>
              <dd className="detail-mono">
                {selectedTrack.blake3_hash
                  ? `${selectedTrack.blake3_hash.slice(0, 16)}...`
                  : "-"}
              </dd>

              <dt>{t.labelLocation}</dt>
              <dd className="detail-mono">{selectedTrack.path}</dd>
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
