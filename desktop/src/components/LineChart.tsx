export interface ChartPoint {
  x: number;
  y: number;
}

/** Courbe SVG légère (sans librairie) : l'échelle s'adapte aux données. */
export function LineChart({ points, yLabel, xFormat, width = 720, height = 220 }: {
  points: ChartPoint[];
  yLabel: (y: number) => string;
  xFormat: (x: number) => string;
  width?: number;
  height?: number;
}) {
  const pad = { l: 96, r: 16, t: 12, b: 24 };
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  const lo = Math.min(...ys);
  const hi = Math.max(...ys);
  const [y0, y1] = lo === hi ? [lo - 10, hi + 10] : [lo, hi];
  const sx = (x: number) => pad.l + (x1 === x0 ? 0.5 : (x - x0) / (x1 - x0)) * (width - pad.l - pad.r);
  const sy = (y: number) => pad.t + (1 - (y - y0) / (y1 - y0)) * (height - pad.t - pad.b);
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join(' ');
  return (
    <svg className="chart" viewBox={`0 0 ${width} ${height}`} role="img">
      <line className="chart__axis" x1={pad.l} x2={width - pad.r} y1={sy(y0)} y2={sy(y0)} />
      <line className="chart__axis" x1={pad.l} x2={width - pad.r} y1={sy(y1)} y2={sy(y1)} />
      <text className="chart__label" x={pad.l - 8} y={sy(y1) + 4} textAnchor="end">{yLabel(y1)}</text>
      <text className="chart__label" x={pad.l - 8} y={sy(y0) + 4} textAnchor="end">{yLabel(y0)}</text>
      <text className="chart__label" x={pad.l} y={height - 6}>{xFormat(x0)}</text>
      <text className="chart__label" x={width - pad.r} y={height - 6} textAnchor="end">{xFormat(x1)}</text>
      <path className="chart__line" d={d} fill="none" />
      {points.map((p, i) => (
        <circle key={i} className="chart__dot" cx={sx(p.x)} cy={sy(p.y)} r={3} />
      ))}
    </svg>
  );
}
