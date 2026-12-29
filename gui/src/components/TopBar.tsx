interface TopBarProps {
  hasFolder: boolean;
  hasReport: boolean;
  isScanning: boolean;
  minCutoff: number;
  threads: string;
  theme: "light" | "dark";
  onPickFolder: () => void;
  onRescan: () => void;
  onMinCutoffChange: (value: number) => void;
  onThreadsChange: (value: string) => void;
  onExportCsv: () => void;
  onExportJson: () => void;
  onToggleTheme: () => void;
}

export function TopBar({
  hasFolder,
  hasReport,
  isScanning,
  minCutoff,
  threads,
  theme,
  onPickFolder,
  onRescan,
  onMinCutoffChange,
  onThreadsChange,
  onExportCsv,
  onExportJson,
  onToggleTheme,
}: TopBarProps) {
  return (
    <header className="topbar">
      <div className="brand">
        <h1>Audio Crate Auditor</h1>
        <span className="brand-meta">Offline, read-only, tanpa FFmpeg</span>
      </div>

      <div className="topbar-controls">
        <label className="field-inline" htmlFor="min-cutoff-input">
          <span>Cutoff (Hz)</span>
          <input
            id="min-cutoff-input"
            type="number"
            className="input input-cutoff"
            min={10000}
            max={22050}
            step={500}
            value={minCutoff}
            disabled={isScanning}
            onChange={(e) => {
              const parsed = Number(e.target.value);
              if (Number.isFinite(parsed) && parsed > 0) {
                onMinCutoffChange(parsed);
              }
            }}
          />
        </label>

        <label className="field-inline" htmlFor="threads-select">
          <span>Thread</span>
          <select
            id="threads-select"
            className="select select-threads"
            value={threads}
            disabled={isScanning}
            onChange={(e) => onThreadsChange(e.target.value)}
          >
            <option value="auto">Auto</option>
            <option value="2">2</option>
            <option value="4">4</option>
            <option value="8">8</option>
          </select>
        </label>

        <button
          type="button"
          className="btn btn-primary"
          onClick={onPickFolder}
          disabled={isScanning}
        >
          Pilih Folder
        </button>

        <button
          type="button"
          className="btn"
          onClick={onRescan}
          disabled={!hasFolder || isScanning}
        >
          Scan Ulang
        </button>

        <button
          type="button"
          className="btn"
          onClick={onExportCsv}
          disabled={!hasReport || isScanning}
        >
          Ekspor CSV
        </button>

        <button
          type="button"
          className="btn"
          onClick={onExportJson}
          disabled={!hasReport || isScanning}
        >
          Ekspor JSON
        </button>

        <button
          type="button"
          className="btn"
          onClick={onToggleTheme}
          aria-pressed={theme === "dark"}
          aria-label={theme === "dark" ? "Aktifkan mode terang" : "Aktifkan mode gelap"}
        >
          {theme === "dark" ? "Mode Terang" : "Mode Gelap"}
        </button>
      </div>
    </header>
  );
}
