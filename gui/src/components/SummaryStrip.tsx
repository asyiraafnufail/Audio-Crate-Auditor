import type { AuditSummary, QualityStatus } from "../types";

export type StatusFilter = "ALL" | "ISSUES" | QualityStatus | "MISSING_TAGS";

interface SummaryStripProps {
  summary: AuditSummary;
  activeFilter: StatusFilter;
  onSelectFilter: (filter: StatusFilter) => void;
  onOpenDuplicates: () => void;
}

export function SummaryStrip({
  summary,
  activeFilter,
  onSelectFilter,
  onOpenDuplicates,
}: SummaryStripProps) {
  const totalDupGroups =
    summary.exact_duplicate_groups + summary.probable_duplicate_groups;

  return (
    <section className="summary-strip" aria-label="Ringkasan hasil audit">
      <button
        type="button"
        className={`summary-cell ${activeFilter === "ALL" ? "selected" : ""}`}
        onClick={() => onSelectFilter("ALL")}
      >
        <span className="summary-label">Total File</span>
        <span className="summary-value">{summary.total_files}</span>
      </button>

      <button
        type="button"
        className={`summary-cell ${activeFilter === "TrueLossless" ? "selected" : ""}`}
        onClick={() => onSelectFilter("TrueLossless")}
      >
        <span className="summary-label">True Lossless</span>
        <span className="summary-value val-ok">{summary.true_lossless_count}</span>
      </button>

      <button
        type="button"
        className={`summary-cell ${activeFilter === "SuspectedUpscale" ? "selected" : ""}`}
        onClick={() => onSelectFilter("SuspectedUpscale")}
      >
        <span className="summary-label">Suspected Upscale</span>
        <span className="summary-value val-warn">
          {summary.suspected_upscale_count}
        </span>
      </button>

      <button
        type="button"
        className={`summary-cell ${activeFilter === "LowQualityLossy" ? "selected" : ""}`}
        onClick={() => onSelectFilter("LowQualityLossy")}
      >
        <span className="summary-label">Low Quality Lossy</span>
        <span className="summary-value val-low">
          {summary.low_quality_lossy_count}
        </span>
      </button>

      <button
        type="button"
        className={`summary-cell ${activeFilter === "Unreadable" ? "selected" : ""}`}
        onClick={() => onSelectFilter("Unreadable")}
      >
        <span className="summary-label">Unreadable</span>
        <span className="summary-value val-err">{summary.unreadable_count}</span>
      </button>

      <button
        type="button"
        className={`summary-cell ${activeFilter === "MISSING_TAGS" ? "selected" : ""}`}
        onClick={() => onSelectFilter("MISSING_TAGS")}
      >
        <span className="summary-label">Tag Kosong</span>
        <span className="summary-value">{summary.missing_metadata_count}</span>
      </button>

      <button
        type="button"
        className="summary-cell"
        onClick={onOpenDuplicates}
      >
        <span className="summary-label">Grup Duplikat</span>
        <span className="summary-value">{totalDupGroups}</span>
      </button>

      <div className="summary-cell">
        <span className="summary-label">Waktu Pindai</span>
        <span className="summary-value">{summary.elapsed_secs.toFixed(2)}s</span>
      </div>
    </section>
  );
}
