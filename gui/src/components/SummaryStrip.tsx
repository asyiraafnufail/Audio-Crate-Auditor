import type { Messages } from "../i18n";
import type { AuditSummary, QualityStatus } from "../types";

export type StatusFilter = "ALL" | "ISSUES" | QualityStatus | "MISSING_TAGS";

interface SummaryStripProps {
  summary: AuditSummary;
  activeFilter: StatusFilter;
  t: Messages;
  onSelectFilter: (filter: StatusFilter) => void;
  onOpenDuplicates: () => void;
}

export function SummaryStrip({
  summary,
  activeFilter,
  t,
  onSelectFilter,
  onOpenDuplicates,
}: SummaryStripProps) {
  const totalDupGroups =
    summary.exact_duplicate_groups + summary.probable_duplicate_groups;

  return (
    <section className="summary-strip" aria-label="Audit summary">
      <button
        type="button"
        className={`summary-cell ${activeFilter === "ALL" ? "selected" : ""}`}
        onClick={() => onSelectFilter("ALL")}
      >
        <span className="summary-label">{t.summaryTotal}</span>
        <span className="summary-value">{summary.total_files}</span>
      </button>

      <button
        type="button"
        className={`summary-cell ${activeFilter === "TrueLossless" ? "selected" : ""}`}
        onClick={() => onSelectFilter("TrueLossless")}
      >
        <span className="summary-label">{t.summaryTrueLossless}</span>
        <span className="summary-value val-ok">{summary.true_lossless_count}</span>
      </button>

      <button
        type="button"
        className={`summary-cell ${activeFilter === "SuspectedUpscale" ? "selected" : ""}`}
        onClick={() => onSelectFilter("SuspectedUpscale")}
      >
        <span className="summary-label">{t.summarySuspectedUpscale}</span>
        <span className="summary-value val-warn">
          {summary.suspected_upscale_count}
        </span>
      </button>

      <button
        type="button"
        className={`summary-cell ${activeFilter === "LowQualityLossy" ? "selected" : ""}`}
        onClick={() => onSelectFilter("LowQualityLossy")}
      >
        <span className="summary-label">{t.summaryLowLossy}</span>
        <span className="summary-value val-low">
          {summary.low_quality_lossy_count}
        </span>
      </button>

      <button
        type="button"
        className={`summary-cell ${activeFilter === "Unreadable" ? "selected" : ""}`}
        onClick={() => onSelectFilter("Unreadable")}
      >
        <span className="summary-label">{t.summaryUnreadable}</span>
        <span className="summary-value val-err">{summary.unreadable_count}</span>
      </button>

      <button
        type="button"
        className={`summary-cell ${activeFilter === "MISSING_TAGS" ? "selected" : ""}`}
        onClick={() => onSelectFilter("MISSING_TAGS")}
      >
        <span className="summary-label">{t.summaryMissingTags}</span>
        <span className="summary-value">{summary.missing_metadata_count}</span>
      </button>

      <button
        type="button"
        className="summary-cell"
        onClick={onOpenDuplicates}
      >
        <span className="summary-label">{t.summaryDuplicates}</span>
        <span className="summary-value">{totalDupGroups}</span>
      </button>

      <div className="summary-cell">
        <span className="summary-label">{t.summaryElapsed}</span>
        <span className="summary-value">{summary.elapsed_secs.toFixed(2)}s</span>
      </div>
    </section>
  );
}
