import { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { open, save } from "@tauri-apps/plugin-dialog";

import { DuplicateView } from "./components/DuplicateView";
import { SummaryStrip, type StatusFilter } from "./components/SummaryStrip";
import { TopBar } from "./components/TopBar";
import { TrackTable } from "./components/TrackTable";
import type { AuditReport, ScanProgress } from "./types";

type ActiveTab = "tracks" | "duplicates";

export default function App() {
  const [theme, setTheme] = useState<"light" | "dark">(() => {
    const saved = window.localStorage.getItem("aca-theme");
    return saved === "dark" ? "dark" : "light";
  });
  const [folderPath, setFolderPath] = useState<string | null>(null);
  const [minCutoff, setMinCutoff] = useState<number>(19000);
  const [threads, setThreads] = useState<string>("4");
  const [isScanning, setIsScanning] = useState(false);
  const [progress, setProgress] = useState<ScanProgress | null>(null);
  const [report, setReport] = useState<AuditReport | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>("tracks");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    window.localStorage.setItem("aca-theme", theme);
  }, [theme]);

  const startScan = useCallback(
    async (targetPath: string) => {
      setFolderPath(targetPath);
      setIsScanning(true);
      setErrorMsg(null);
      setExportNotice(null);
      setProgress({ current: 0, total: 0, file_name: "Menyiapkan pemindaian..." });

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
    [threads, minCutoff]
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
            void startScan(dropped[0]);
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
  }, [startScan]);

  const handlePickFolder = async () => {
    const selected = await open({
      directory: true,
      multiple: false,
      title: "Pilih folder crate audio",
    });
    if (typeof selected === "string" && selected.length > 0) {
      await startScan(selected);
    }
  };

  const handleExport = async (format: "csv" | "json") => {
    if (!report) return;
    setErrorMsg(null);
    setExportNotice(null);

    const outPath = await save({
      title: `Simpan laporan ${format.toUpperCase()}`,
      defaultPath: `audit_report.${format}`,
      filters: [{ name: format.toUpperCase(), extensions: [format] }],
    });

    if (!outPath) return;

    try {
      const saved = await invoke<string>("export_report", {
        format,
        outPath,
      });
      setExportNotice(`Laporan berhasil disimpan ke: ${saved}`);
    } catch (err) {
      setErrorMsg(String(err));
    }
  };

  const progressPct =
    progress && progress.total > 0
      ? Math.round((progress.current / progress.total) * 100)
      : 0;

  return (
    <div className="app-shell">
      <TopBar
        hasFolder={folderPath !== null}
        hasReport={report !== null && report.tracks.length > 0}
        isScanning={isScanning}
        minCutoff={minCutoff}
        threads={threads}
        theme={theme}
        onPickFolder={() => void handlePickFolder()}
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
              Tutup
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
              Tutup
            </button>
          </div>
        )}

        {isScanning && progress && (
          <section className="progress-panel" aria-live="polite">
            <div className="progress-header">
              <h2>Memindai file audio...</h2>
              <span className="progress-count">
                {progress.total > 0
                  ? `${progress.current} / ${progress.total} (${progressPct}%)`
                  : "Menghitung file..."}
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
            <h2>Pilih folder crate untuk mulai audit</h2>
            <p>
              Tarik dan lepas folder musik ke jendela ini, atau klik tombol di
              bawah. Aplikasi hanya membaca file secara lokal tanpa mengubah
              atau menghapus file asli.
            </p>
            <div className="empty-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void handlePickFolder()}
              >
                Pilih Folder Crate
              </button>
            </div>
            <div className="format-hint">
              Format didukung: .flac .wav .aiff .aif .mp3 .m4a
            </div>
          </section>
        )}

        {!isScanning && report && report.tracks.length === 0 && (
          <section className="empty-panel">
            <h2>Tidak ditemukan file audio yang didukung</h2>
            <p>
              Folder <code>{report.summary.scanned_root}</code> tidak berisi file{" "}
              .flac, .wav, .aiff, .aif, .mp3, atau .m4a.
            </p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void handlePickFolder()}
            >
              Pilih Folder Lain
            </button>
          </section>
        )}

        {!isScanning && report && report.tracks.length > 0 && (
          <>
            <SummaryStrip
              summary={report.summary}
              activeFilter={statusFilter}
              onSelectFilter={(next) => {
                setStatusFilter(next);
                setActiveTab("tracks");
              }}
              onOpenDuplicates={() => setActiveTab("duplicates")}
            />

            <div className="view-bar">
              <div className="tabs" role="tablist" aria-label="Tampilan hasil">
                <button
                  type="button"
                  role="tab"
                  className="tab-btn"
                  aria-selected={activeTab === "tracks"}
                  onClick={() => setActiveTab("tracks")}
                >
                  Daftar Track ({report.tracks.length})
                </button>
                <button
                  type="button"
                  role="tab"
                  className="tab-btn"
                  aria-selected={activeTab === "duplicates"}
                  onClick={() => setActiveTab("duplicates")}
                >
                  Grup Duplikat ({report.duplicate_groups.length})
                </button>
              </div>
              <span className="scanned-path" title={report.summary.scanned_root}>
                {report.summary.scanned_root}
              </span>
            </div>

            {activeTab === "tracks" ? (
              <TrackTable
                tracks={report.tracks}
                filter={statusFilter}
                onFilterChange={setStatusFilter}
                onActionError={setErrorMsg}
              />
            ) : (
              <DuplicateView
                groups={report.duplicate_groups}
                onActionError={setErrorMsg}
              />
            )}
          </>
        )}
      </main>

      {isDragging && (
        <div className="drag-overlay" aria-hidden="true">
          Lepaskan folder audio untuk mulai memindai
        </div>
      )}
    </div>
  );
}
