import type { Locale, Messages } from "../i18n";

export type AppMode = "auditor" | "spectrogram";

interface TopBarProps {
  mode: AppMode;
  locale: Locale;
  t: Messages;
  hasFolder: boolean;
  hasReport: boolean;
  isBusy: boolean;
  minCutoff: number;
  threads: string;
  theme: "light" | "dark";
  onModeChange: (mode: AppMode) => void;
  onPickFolder: () => void;
  onPickAudioFile: () => void;
  onRescan: () => void;
  onMinCutoffChange: (value: number) => void;
  onThreadsChange: (value: string) => void;
  onExportCsv: () => void;
  onExportJson: () => void;
  onToggleTheme: () => void;
  onToggleLocale: () => void;
}

export function TopBar({
  mode,
  locale,
  t,
  hasFolder,
  hasReport,
  isBusy,
  minCutoff,
  threads,
  theme,
  onModeChange,
  onPickFolder,
  onPickAudioFile,
  onRescan,
  onMinCutoffChange,
  onThreadsChange,
  onExportCsv,
  onExportJson,
  onToggleTheme,
  onToggleLocale,
}: TopBarProps) {
  return (
    <header className="topbar">
      <div className="topbar-left">
        <div className="brand">
          <h1>Audio Crate Auditor</h1>
          <span className="brand-meta">{t.appSubtitle}</span>
        </div>

        <nav className="mode-switch" aria-label="Workspace mode">
          <button
            type="button"
            className={`mode-btn ${mode === "auditor" ? "mode-active" : ""}`}
            aria-pressed={mode === "auditor"}
            onClick={() => onModeChange("auditor")}
          >
            {t.modeAuditor}
          </button>
          <button
            type="button"
            className={`mode-btn ${mode === "spectrogram" ? "mode-active" : ""}`}
            aria-pressed={mode === "spectrogram"}
            onClick={() => onModeChange("spectrogram")}
          >
            {t.modeSpectrogram}
          </button>
        </nav>
      </div>

      <div className="topbar-controls">
        <label className="field-inline" htmlFor="min-cutoff-input">
          <span>{t.cutoffLabel}</span>
          <input
            id="min-cutoff-input"
            type="number"
            className="input input-cutoff"
            min={10000}
            max={22050}
            step={500}
            value={minCutoff}
            disabled={isBusy}
            onChange={(e) => {
              const parsed = Number(e.target.value);
              if (Number.isFinite(parsed) && parsed > 0) {
                onMinCutoffChange(parsed);
              }
            }}
          />
        </label>

        {mode === "auditor" && (
          <label className="field-inline" htmlFor="threads-select">
            <span>{t.threadsLabel}</span>
            <select
              id="threads-select"
              className="select select-threads"
              value={threads}
              disabled={isBusy}
              onChange={(e) => onThreadsChange(e.target.value)}
            >
              <option value="auto">{t.threadsAuto}</option>
              <option value="2">2</option>
              <option value="4">4</option>
              <option value="8">8</option>
            </select>
          </label>
        )}

        {mode === "auditor" ? (
          <>
            <button
              type="button"
              className="btn btn-primary"
              onClick={onPickFolder}
              disabled={isBusy}
            >
              {t.selectFolder}
            </button>

            <button
              type="button"
              className="btn"
              onClick={onRescan}
              disabled={!hasFolder || isBusy}
            >
              {t.rescan}
            </button>

            <button
              type="button"
              className="btn"
              onClick={onExportCsv}
              disabled={!hasReport || isBusy}
            >
              {t.exportCsv}
            </button>

            <button
              type="button"
              className="btn"
              onClick={onExportJson}
              disabled={!hasReport || isBusy}
            >
              {t.exportJson}
            </button>
          </>
        ) : (
          <button
            type="button"
            className="btn btn-primary"
            onClick={onPickAudioFile}
            disabled={isBusy}
          >
            {t.selectAudioFile}
          </button>
        )}

        <button
          type="button"
          className="btn btn-lang"
          onClick={onToggleLocale}
          aria-label={t.langToggleAria}
        >
          {locale.toUpperCase()}
        </button>

        <button
          type="button"
          className="btn"
          onClick={onToggleTheme}
          aria-pressed={theme === "dark"}
          aria-label={theme === "dark" ? t.lightModeAria : t.darkModeAria}
        >
          {theme === "dark" ? t.lightMode : t.darkMode}
        </button>
      </div>
    </header>
  );
}
