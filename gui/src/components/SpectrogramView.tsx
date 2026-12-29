import { useEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { Messages } from "../i18n";
import {
  type SpectrogramData,
  formatCutoff,
  formatDuration,
  formatPeakDbfs,
} from "../types";

export type SpectrogramPalette = "classic" | "inferno" | "grayscale";

interface SpectrogramViewProps {
  data: SpectrogramData | null;
  isLoading: boolean;
  loadingFileName: string | null;
  t: Messages;
  onPickAudioFile: () => void;
  onActionError: (message: string) => void;
}

function samplePalette(palette: SpectrogramPalette, norm: number): [number, number, number] {
  const v = Math.max(0, Math.min(1, norm));
  if (palette === "grayscale") {
    const g = Math.round(v * 255);
    return [g, g, g];
  }

  const stops: Array<[number, number, number, number]> =
    palette === "inferno"
      ? [
          [0.0, 0, 0, 4],
          [0.2, 40, 11, 84],
          [0.4, 101, 21, 110],
          [0.6, 159, 42, 99],
          [0.78, 229, 92, 48],
          [0.92, 251, 182, 26],
          [1.0, 252, 255, 164],
        ]
      : [
          // Spek Classic: black -> indigo -> magenta -> red -> orange -> yellow -> white
          [0.0, 0, 0, 0],
          [0.18, 28, 0, 74],
          [0.36, 98, 0, 128],
          [0.54, 178, 20, 62],
          [0.72, 232, 92, 12],
          [0.88, 252, 204, 24],
          [1.0, 255, 255, 238],
        ];

  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i];
    const b = stops[i + 1];
    if (v >= a[0] && v <= b[0]) {
      const f = (v - a[0]) / Math.max(1e-6, b[0] - a[0]);
      return [
        Math.round(a[1] + (b[1] - a[1]) * f),
        Math.round(a[2] + (b[2] - a[2]) * f),
        Math.round(a[3] + (b[3] - a[3]) * f),
      ];
    }
  }
  const last = stops[stops.length - 1];
  return [last[1], last[2], last[3]];
}

interface HoverReadout {
  xPct: number;
  yPct: number;
  timeSecs: number;
  freqHz: number;
  db: number;
}

export function SpectrogramView({
  data,
  isLoading,
  loadingFileName,
  t,
  onPickAudioFile,
  onActionError,
}: SpectrogramViewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [palette, setPalette] = useState<SpectrogramPalette>("classic");
  const [showCutoff, setShowCutoff] = useState(true);
  const [copied, setCopied] = useState(false);
  const [hover, setHover] = useState<HoverReadout | null>(null);

  const nyquistHz = data ? data.sample_rate_hz / 2 : 22050;

  const yTicks = useMemo(() => {
    const maxKhz = nyquistHz / 1000;
    const step = maxKhz > 30 ? 4 : 2;
    const ticks: number[] = [];
    for (let k = 0; k <= Math.floor(maxKhz); k += step) {
      ticks.push(k);
    }
    return ticks;
  }, [nyquistHz]);

  const xTicks = useMemo(() => {
    const dur = data?.duration_secs ?? 0;
    if (dur <= 0) return [0];
    const parts = 6;
    return Array.from({ length: parts + 1 }, (_, i) => (dur * i) / parts);
  }, [data?.duration_secs]);

  useEffect(() => {
    if (!data || !canvasRef.current) return;
    const canvas = canvasRef.current;
    canvas.width = data.width;
    canvas.height = data.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const img = ctx.createImageData(data.width, data.height);
    const out = img.data;
    const src = data.pixels;

    for (let i = 0; i < src.length; i++) {
      const [r, g, b] = samplePalette(palette, src[i] / 255);
      const o = i * 4;
      out[o] = r;
      out[o + 1] = g;
      out[o + 2] = b;
      out[o + 3] = 255;
    }

    ctx.putImageData(img, 0, 0);
  }, [data, palette]);

  if (isLoading) {
    return (
      <section className="progress-panel" aria-live="polite">
        <div className="progress-header">
          <h2>{t.specLoading}</h2>
        </div>
        <div className="progress-track">
          <div className="progress-fill" style={{ width: "45%" }} />
        </div>
        <p className="progress-file">
          {loadingFileName ? t.specLoadingSub(loadingFileName) : t.specLoading}
        </p>
      </section>
    );
  }

  if (!data) {
    return (
      <section className="empty-panel">
        <h2>{t.specEmptyTitle}</h2>
        <p>{t.specEmptyDesc}</p>
        <button
          type="button"
          className="btn btn-primary"
          onClick={onPickAudioFile}
        >
          {t.selectAudioFile}
        </button>
        <div className="format-hint">{t.supportedFormats}</div>
      </section>
    );
  }

  const channelLabel =
    data.channels === 1
      ? t.specChannelsMono
      : data.channels === 2
        ? t.specChannelsStereo
        : t.specChannelsN(data.channels);

  const cutoffTopPct =
    data.cutoff_hz !== null
      ? Math.max(0, Math.min(100, (1 - data.cutoff_hz / nyquistHz) * 100))
      : null;

  const colorbarStops = Array.from({ length: 11 }, (_, i) => {
    const pct = i * 10;
    const norm = 1 - i / 10;
    const [r, g, b] = samplePalette(palette, norm);
    return `rgb(${r},${g},${b}) ${pct}%`;
  }).join(", ");

  const handleMouseMove = (event: React.MouseEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const xRatio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    const yRatio = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));
    const px = Math.min(data.width - 1, Math.floor(xRatio * data.width));
    const py = Math.min(data.height - 1, Math.floor(yRatio * data.height));
    const pixelVal = data.pixels[py * data.width + px] ?? 0;
    const db = data.min_db + (pixelVal / 255) * (data.max_db - data.min_db);
    setHover({
      xPct: xRatio * 100,
      yPct: yRatio * 100,
      timeSecs: xRatio * data.duration_secs,
      freqHz: (1 - yRatio) * nyquistHz,
      db,
    });
  };

  return (
    <section className="spec-view">
      <div className="spec-header-card">
        <div className="spec-title-row">
          <div className="spec-title-group">
            <h2 title={data.path}>{data.file_name}</h2>
            <span className={`status-tag status-${data.quality_status}`}>
              {t.statusLabels[data.quality_status]}
            </span>
            {data.clipping_level !== "Clean" && (
              <span className={`status-tag clip-${data.clipping_level}`}>
                {t.clippingLabels[data.clipping_level]}
              </span>
            )}
          </div>
          <div className="spec-actions">
            <button
              type="button"
              className="btn"
              onClick={() => {
                void invoke("reveal_in_explorer", { path: data.path }).catch(
                  (err) => onActionError(String(err))
                );
              }}
            >
              {t.revealExplorer}
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => {
                void navigator.clipboard
                  .writeText(data.path)
                  .then(() => {
                    setCopied(true);
                    window.setTimeout(() => setCopied(false), 1500);
                  })
                  .catch(() => onActionError(t.copyFailed));
              }}
            >
              {copied ? t.copied : t.copyPath}
            </button>
          </div>
        </div>

        <div className="spec-meta-row">
          <span className="cell-mono">{data.codec_name}</span>
          <span className="cell-mono">{(data.sample_rate_hz / 1000).toFixed(1)} kHz</span>
          <span className="cell-mono">{channelLabel}</span>
          <span className="cell-mono">
            {data.bitrate_kbps ? `${data.bitrate_kbps} kbps` : data.is_lossless_codec ? "Lossless" : "-"}
          </span>
          <span className="cell-mono">{formatDuration(data.duration_secs)}</span>
          <span className="cell-mono">
            {t.labelCutoff}: {formatCutoff(data.cutoff_hz)}
          </span>
          <span className="cell-mono">
            {t.labelPeak}: {formatPeakDbfs(data.peak_dbfs)}
          </span>
          {data.clipped_samples > 0 && (
            <span className="cell-mono">
              {t.clippedSamplesCount(data.clipped_samples)}
            </span>
          )}
        </div>

        <div className="spec-toolbar">
          <label className="field-inline" htmlFor="spec-palette-select">
            <span>{t.specPaletteLabel}</span>
            <select
              id="spec-palette-select"
              className="select"
              value={palette}
              onChange={(e) => setPalette(e.target.value as SpectrogramPalette)}
            >
              <option value="classic">{t.specPaletteClassic}</option>
              <option value="inferno">{t.specPaletteInferno}</option>
              <option value="grayscale">{t.specPaletteGray}</option>
            </select>
          </label>

          <button
            type="button"
            className={`btn ${showCutoff ? "btn-active" : ""}`}
            aria-pressed={showCutoff}
            onClick={() => setShowCutoff((prev) => !prev)}
            disabled={data.cutoff_hz === null}
          >
            {t.specShowCutoff}
          </button>

          <div className="spec-readout cell-mono" aria-live="polite">
            {hover ? (
              <span>
                {t.specTime}: {formatDuration(hover.timeSecs)} | {t.specFreq}:{" "}
                {Math.round(hover.freqHz)} Hz | {t.specLevel}: {hover.db.toFixed(1)} dB
              </span>
            ) : (
              <span className="spec-hint-text">{t.specHoverHint}</span>
            )}
          </div>
        </div>
      </div>

      <div className="spec-canvas-shell">
        <div className="spec-y-axis" aria-hidden="true">
          {yTicks.map((khz) => {
            const topPct = (1 - (khz * 1000) / nyquistHz) * 100;
            return (
              <span
                key={khz}
                className="spec-y-tick"
                style={{ top: `${topPct}%` }}
              >
                {khz} kHz
              </span>
            );
          })}
        </div>

        <div
          className="spec-stage"
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHover(null)}
        >
          <canvas
            ref={canvasRef}
            className="spec-canvas"
            role="img"
            aria-label={`${data.file_name} spectrogram from 0 to ${(nyquistHz / 1000).toFixed(1)} kHz`}
          />

          <div className="spec-grid-layer" aria-hidden="true">
            {yTicks.map((khz) => {
              const topPct = (1 - (khz * 1000) / nyquistHz) * 100;
              return (
                <div
                  key={khz}
                  className="spec-hline"
                  style={{ top: `${topPct}%` }}
                />
              );
            })}
          </div>

          {showCutoff && cutoffTopPct !== null && (
            <div
              className="spec-cutoff-line"
              style={{ top: `${cutoffTopPct}%` }}
              aria-hidden="true"
            >
              <span className="spec-cutoff-badge">
                {formatCutoff(data.cutoff_hz)}
              </span>
            </div>
          )}

          {hover && (
            <>
              <div
                className="spec-cross-x"
                style={{ left: `${hover.xPct}%` }}
                aria-hidden="true"
              />
              <div
                className="spec-cross-y"
                style={{ top: `${hover.yPct}%` }}
                aria-hidden="true"
              />
            </>
          )}
        </div>

        <div className="spec-colorbar-wrap" aria-hidden="true">
          <div
            className="spec-colorbar"
            style={{ background: `linear-gradient(to bottom, ${colorbarStops})` }}
          />
          <div className="spec-cb-labels">
            <span>{Math.round(data.max_db)} dB</span>
            <span>-30 dB</span>
            <span>-60 dB</span>
            <span>-90 dB</span>
            <span>{Math.round(data.min_db)} dB</span>
          </div>
        </div>

        <div className="spec-x-axis" aria-hidden="true">
          {xTicks.map((sec, idx) => (
            <span key={idx}>{formatDuration(sec)}</span>
          ))}
        </div>
      </div>
    </section>
  );
}
