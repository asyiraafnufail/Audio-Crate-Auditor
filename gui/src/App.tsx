import { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { open, save } from "@tauri-apps/plugin-dialog";

import { DuplicateView } from "./components/DuplicateView";
import { SpectrogramView } from "./components/SpectrogramView";
import { SummaryStrip, type StatusFilter } from "./components/SummaryStrip";
import { TopBar, type AppMode } from "./components/TopBar";
import { TrackTable } from "./components/TrackTable";
import { MESSAGES, type Locale } from "./i18n";
import type { AuditReport, ScanProgress, SpectrogramData } from "./types";

type ActiveTab = "tracks" | "duplicates";

export default function App() {
  const [theme, setTheme] = useState<"light" | "dark">(() => {
    const saved = window.localStorage.getItem("aca-theme");
    return saved === "dark" ? "dark" : "light";
  });
  const [locale, setLocale] = useState<Locale>(() => {
    const saved = window.localStorage.getItem("aca-lang");
    return saved === "id" ? "id" : "en";
  });
  const [mode, setMode] = useState<AppMode>("auditor");
  const [folderPath, setFolderPath] = useState<string | null>(null);
  const [minCutoff, setMinCutoff] = useState<number>(19000);
  const [threads, setThreads] = useState<string>("4");
  const [isScanning, setIsScanning] = useState(false);
  const [progress, setProgress] = useState<ScanProgress | null>(null);
  const [report, setReport] = useState<AuditReport | null>(null);
  const [spectrogram, setSpectrogram] = useState<SpectrogramData | null>(null);
  const [isSpecLoading, setIsSpecLoading] = useState(false);
  const [specLoadingName, setSpecLoadingName] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>("tracks");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [isDragging, setIsDragging] = useState(false);

  const t = MESSAGES[locale];

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    window.localStorage.setItem("aca-theme", theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.setAttribute("lang", locale);
    window.localStorage.setItem("aca-lang", locale);
  }, [locale]);

  const startScan = useCallback(
    async (targetPath: string) => {
      setMode("auditor");
      setFolderPath(targetPath);
      setIsScanning(true);
      setErrorMsg(null);
      setExportNotice(null);
      setProgress({ current: 0, total: 0, file_name: t.countingFiles });

      try {
        const threadOpt = threads === "auto" ? null : Number(threads);
        const result = await invoke<AuditReport>("scan_crate", {
          path: targetPath,
          threads: threadOpt,
          minCutoff,
        });
        setReport(result);
        setStatusFilter("ALL");
        setActiveTab("tracks");
      } catch (err) {
        setErrorMsg(String(err));
      } finally {
        setIsScanning(false);
        setProgress(null);
      }
    },
    [threads, minCutoff, t.countingFiles]
  );

  const openSpectrogramFile = useCallback(
    async (targetPath: string) => {
      const name = targetPath.split(/[\\/]/).pop() ?? targetPath;
      setMode("spectrogram");
      setIsSpecLoading(true);
      setSpecLoadingName(name);
      setErrorMsg(null);
      setExportNotice(null);

      try {
        const result = await invoke<SpectrogramData>("analyze_spectrogram", {
          path: targetPath,
          minCutoff,
        });
        setSpectrogram(result);
      } catch (err) {
        setErrorMsg(String(err));
      } finally {
        setIsSpecLoading(false);
        setSpecLoadingName(null);
      }
    },
    [minCutoff]
  );

  useEffect(() => {
    let unlistenProgress: (() => void) | undefined;
    let unlistenDrag: (() => void) | undefined;

    listen<ScanProgress>("scan-progress", (event) => {
      setProgress(event.payload);
    }).then((fn) => {
      unlistenProgress = fn;
    });

    getCurrentWebview()
      .onDragDropEvent((event) => {
        if (event.payload.type === "over" || event.payload.type === "enter") {
          setIsDragging(true);
        } else if (event.payload.type === "drop") {
          setIsDragging(false);
          const dropped = event.payload.paths;
          if (dropped && dropped.length > 0) {
            const first = dropped[0];
            void invoke<string>("inspect_drop_target", { path: first })
              .then((kind) => {
                if (kind === "dir") {
                  void startScan(first);
                } else {
                  void openSpectrogramFile(first);
                }
              })
              .catch((err) => setErrorMsg(String(err)));
          }
        } else {
          setIsDragging(false);
        }
      })
      .then((fn) => {
        unlistenDrag = fn;
      });

    return () => {
      unlistenProgress?.();
      unlistenDrag?.();
    };
  }, [startScan, openSpectrogramFile]);

  const handlePickFolder = async () => {
    const selected = await open({
      directory: true,
      multiple: false,
      title: t.selectFolder,
    });
    if (typeof selected === "string" && selected.length > 0) {
      await startScan(selected);
    }
  };

  const handlePickAudioFile = async () => {
    const selected = await open({
      directory: false,
      multiple: false,
      title: t.selectAudioFile,
      filters: [
        {
          name: "Audio",
          extensions: ["flac", "wav", "aiff", "aif", "mp3", "m4a"],
        },
      ],
    });
    if (typeof selected === "string" && selected.length > 0) {
      await openSpectrogramFile(selected);
    }
  };

  const handleExport = async (format: "csv" | "json") => {
    if (!report) return;
    setErrorMsg(null);
    setExportNotice(null);

    const outPath = await save({
      title: `Export ${format.toUpperCase()}`,
      defaultPath: `audit_report.${format}`,
      filters: [{ name: format.toUpperCase(), extensions: [format] }],
    });

    if (!outPath) return;

    try {
      const saved = await invoke<string>("export_report", {
        format,
        outPath,
      });
      setExportNotice(t.exportSaved(saved));
    } catch (err) {
      setErrorMsg(String(err));
    }
  };

  const isBusy = isScanning || isSpecLoading;
  const progressPct =
    progress && progress.total > 0
      ? Math.round((progress.current / progress.total) * 100)
      : 0;

  return (
    <div className="app-shell">
      <TopBar
        mode={mode}
        locale={locale}
        t={t}
        hasFolder={folderPath !== null}
        hasReport={report !== null && report.tracks.length > 0}
        isBusy={isBusy}
        minCutoff={minCutoff}
        threads={threads}
        theme={theme}
        onModeChange={(next) => {
          setErrorMsg(null);
          setMode(next);
        }}
        onPickFolder={() => void handlePickFolder()}
        onPickAudioFile={() => void handlePickAudioFile()}
        onRescan={() => {
          if (folderPath) void startScan(folderPath);
        }}
        onMinCutoffChange={setMinCutoff}
        onThreadsChange={setThreads}
        onExportCsv={() => void handleExport("csv")}
        onExportJson={() => void handleExport("json")}
        onToggleTheme={() =>
          setTheme((prev) => (prev === "light" ? "dark" : "light"))
        }
        onToggleLocale={() =>
          setLocale((prev) => (prev === "en" ? "id" : "en"))
        }
      />

      <main className="workspace">
        {errorMsg && (
          <div className="notice-bar notice-error" role="alert">
            <span>{errorMsg}</span>
            <button
              type="button"
              className="btn"
              onClick={() => setErrorMsg(null)}
            >
              {t.close}
            </button>
          </div>
        )}

        {exportNotice && (
          <div className="notice-bar notice-ok" role="status">
            <span>{exportNotice}</span>
            <button
              type="button"
              className="btn"
              onClick={() => setExportNotice(null)}
            >
              {t.close}
            </button>
          </div>
        )}

        {mode === "spectrogram" ? (
          <SpectrogramView
            data={spectrogram}
            isLoading={isSpecLoading}
            loadingFileName={specLoadingName}
            t={t}
            onPickAudioFile={() => void handlePickAudioFile()}
            onActionError={setErrorMsg}
          />
        ) : (
          <>
            {isScanning && progress && (
              <section className="progress-panel" aria-live="polite">
                <div className="progress-header">
                  <h2>{t.scanningTitle}</h2>
                  <span className="progress-count">
                    {progress.total > 0
                      ? `${progress.current} / ${progress.total} (${progressPct}%)`
                      : t.countingFiles}
                  </span>
                </div>
                <div className="progress-track">
                  <div
                    className="progress-fill"
                    style={{ width: `${progress.total > 0 ? progressPct : 12}%` }}
                  />
                </div>
                <p className="progress-file">{progress.file_name}</p>
              </section>
            )}

            {!isScanning && !report && (
              <section
                className={`empty-panel ${isDragging ? "drag-active" : ""}`}
              >
                <h2>{t.emptyAuditorTitle}</h2>
                <p>{t.emptyAuditorDesc}</p>
                <div className="empty-actions">
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => void handlePickFolder()}
                  >
                    {t.emptyAuditorBtn}
                  </button>
                </div>
                <div className="format-hint">{t.supportedFormats}</div>
              </section>
            )}

            {!isScanning && report && report.tracks.length === 0 && (
              <section className="empty-panel">
                <h2>{t.emptyFolderTitle}</h2>
                <p>{t.emptyFolderDesc(report.summary.scanned_root)}</p>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => void handlePickFolder()}
                >
                  {t.chooseAnotherFolder}
                </button>
              </section>
            )}

            {!isScanning && report && report.tracks.length > 0 && (
              <>
                <SummaryStrip
                  summary={report.summary}
                  activeFilter={statusFilter}
                  t={t}
                  onSelectFilter={(next) => {
                    setStatusFilter(next);
                    setActiveTab("tracks");
                  }}
                  onOpenDuplicates={() => setActiveTab("duplicates")}
                />

                <div className="view-bar">
                  <div className="tabs" role="tablist" aria-label="Result view">
                    <button
                      type="button"
                      role="tab"
                      className="tab-btn"
                      aria-selected={activeTab === "tracks"}
                      onClick={() => setActiveTab("tracks")}
                    >
                      {t.tabTracks(report.tracks.length)}
                    </button>
                    <button
                      type="button"
                      role="tab"
                      className="tab-btn"
                      aria-selected={activeTab === "duplicates"}
                      onClick={() => setActiveTab("duplicates")}
                    >
                      {t.tabDuplicates(report.duplicate_groups.length)}
                    </button>
                  </div>
                  <span
                    className="scanned-path"
                    title={report.summary.scanned_root}
                  >
                    {report.summary.scanned_root}
                  </span>
                </div>

                {activeTab === "tracks" ? (
                  <TrackTable
                    tracks={report.tracks}
                    filter={statusFilter}
                    t={t}
                    onFilterChange={setStatusFilter}
                    onOpenSpectrogram={(p) => void openSpectrogramFile(p)}
                    onActionError={setErrorMsg}
                  />
                ) : (
                  <DuplicateView
                    groups={report.duplicate_groups}
                    t={t}
                    onActionError={setErrorMsg}
                  />
                )}
              </>
            )}
          </>
        )}
      </main>

      {isDragging && (
        <div className="drag-overlay" aria-hidden="true">
          {mode === "spectrogram" ? t.dragOverlayFile : t.dragOverlayEither}
        </div>
      )}
    </div>
  );
}
