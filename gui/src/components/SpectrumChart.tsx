import type { Messages } from "../i18n";

interface SpectrumChartProps {
  profile: number[];
  sampleRateHz: number | null;
  cutoffHz: number | null;
  t: Messages;
}

const WIDTH = 308;
const HEIGHT = 128;
const PAD_LEFT = 28;
const PAD_RIGHT = 8;
const PAD_TOP = 12;
const PAD_BOTTOM = 22;
const DB_MIN = -90;
const DB_MAX = 0;

export function SpectrumChart({
  profile,
  sampleRateHz,
  cutoffHz,
  t,
}: SpectrumChartProps) {
  if (!profile || profile.length < 2) {
    return (
      <div className="spectrum-box spectrum-empty">
        {t.spectrumUnavailable}
      </div>
    );
  }

  const nyquistHz = sampleRateHz && sampleRateHz > 0 ? sampleRateHz / 2 : 22050;
  const nyquistKhz = (nyquistHz / 1000).toFixed(1);
  const midKhz = (nyquistHz / 2000).toFixed(1);

  const plotW = WIDTH - PAD_LEFT - PAD_RIGHT;
  const plotH = HEIGHT - PAD_TOP - PAD_BOTTOM;

  const toX = (ratio: number) => PAD_LEFT + Math.max(0, Math.min(1, ratio)) * plotW;
  const toY = (db: number) => {
    const clamped = Math.max(DB_MIN, Math.min(DB_MAX, db));
    const norm = (clamped - DB_MIN) / (DB_MAX - DB_MIN);
    return PAD_TOP + (1 - norm) * plotH;
  };

  const points = profile.map((db, idx) => {
    const x = toX(idx / (profile.length - 1));
    const y = toY(db);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const linePath = `M ${points.join(" L ")}`;
  const areaPath = `${linePath} L ${toX(1).toFixed(1)},${(PAD_TOP + plotH).toFixed(1)} L ${toX(0).toFixed(1)},${(PAD_TOP + plotH).toFixed(1)} Z`;

  const cutoffX =
    cutoffHz !== null && Number.isFinite(cutoffHz)
      ? toX(cutoffHz / nyquistHz)
      : null;

  const y30 = toY(-30);
  const y60 = toY(-60);

  return (
    <div className="spectrum-box">
      <div className="spectrum-title">
        <span>{t.spectrumTitle}</span>
        {cutoffHz !== null && (
          <span className="cell-mono">{Math.round(cutoffHz)} Hz</span>
        )}
      </div>
      <svg
        className="spectrum-svg"
        width={WIDTH}
        height={HEIGHT}
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label={`Kurva spektrum 0 sampai ${nyquistKhz} kHz${cutoffHz !== null ? `, batas cutoff ${Math.round(cutoffHz)} Hz` : ""}`}
      >
        <line x1={PAD_LEFT} y1={y30} x2={WIDTH - PAD_RIGHT} y2={y30} className="spec-grid" />
        <line x1={PAD_LEFT} y1={y60} x2={WIDTH - PAD_RIGHT} y2={y60} className="spec-grid" />
        <line x1={PAD_LEFT} y1={PAD_TOP + plotH} x2={WIDTH - PAD_RIGHT} y2={PAD_TOP + plotH} className="spec-axis" />

        <path d={areaPath} className="spec-area" />
        <path d={linePath} className="spec-line" />

        {cutoffX !== null && (
          <line
            x1={cutoffX}
            y1={PAD_TOP}
            x2={cutoffX}
            y2={PAD_TOP + plotH}
            className="spec-cutoff"
          />
        )}

        <text x={PAD_LEFT - 4} y={y30 + 3} textAnchor="end" className="spec-label">
          -30
        </text>
        <text x={PAD_LEFT - 4} y={y60 + 3} textAnchor="end" className="spec-label">
          -60
        </text>

        <text x={PAD_LEFT} y={HEIGHT - 6} textAnchor="start" className="spec-label">
          0k
        </text>
        <text x={toX(0.5)} y={HEIGHT - 6} textAnchor="middle" className="spec-label">
          {midKhz}k
        </text>
        <text x={WIDTH - PAD_RIGHT} y={HEIGHT - 6} textAnchor="end" className="spec-label">
          {nyquistKhz}k
        </text>
      </svg>
    </div>
  );
}
