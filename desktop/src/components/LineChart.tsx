import { useId, useMemo, useState } from 'react';

export interface ChartPoint {
  x: number;
  y: number;
}

/** Courbe SVG légère : aire dégradée, repère au survol avec valeur exacte. L'échelle s'adapte aux données. */
export function LineChart({ points, yLabel, xFormat, tipFormat, width = 760, height = 240, zeroLine = false }: {
  points: ChartPoint[];
  yLabel: (y: number) => string;
  xFormat: (x: number) => string;
  tipFormat?: (p: ChartPoint) => string;
  width?: number;
  height?: number;
  /** Trace la ligne y = 0 (écarts d'or, de CS…). */
  zeroLine?: boolean;
}) {
  const gid = useId();
  const [hover, setHover] = useState<number | null>(null);
  const pad = { l: 78, r: 16, t: 16, b: 28 };
  const g = useMemo(() => {
    const xs = points.map((p) => p.x);
    const ys = points.map((p) => p.y);
    const x0 = Math.min(...xs);
    const x1 = Math.max(...xs);
    let lo = Math.min(...ys, zeroLine ? 0 : Infinity);
    let hi = Math.max(...ys, zeroLine ? 0 : -Infinity);
    if (lo === hi) [lo, hi] = [lo - 10, hi + 10];
    const sx = (x: number) => pad.l + (x1 === x0 ? 0.5 : (x - x0) / (x1 - x0)) * (width - pad.l - pad.r);
    const sy = (y: number) => pad.t + (1 - (y - lo) / (hi - lo)) * (height - pad.t - pad.b);
    return { x0, x1, lo, hi, sx, sy };
  }, [points, width, height, zeroLine]);

  const line = points.map((p, i) => `${i ? 'L' : 'M'}${g.sx(p.x).toFixed(1)},${g.sy(p.y).toFixed(1)}`).join(' ');
  const area = `${line} L${g.sx(points.at(-1)!.x).toFixed(1)},${height - pad.b} L${g.sx(points[0]!.x).toFixed(1)},${height - pad.b} Z`;
  const base = zeroLine ? g.sy(0) : height - pad.b;
  const hp = hover === null ? null : points[hover]!;

  function onMove(e: React.PointerEvent<SVGSVGElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * width;
    let best = 0;
    points.forEach((p, i) => {
      if (Math.abs(g.sx(p.x) - px) < Math.abs(g.sx(points[best]!.x) - px)) best = i;
    });
    setHover(best);
  }

  return (
    <div className="chart-wrap">
      <svg className="chart" viewBox={`0 0 ${width} ${height}`} role="img" onPointerMove={onMove} onPointerLeave={() => setHover(null)}>
        <defs>
          <linearGradient id={`${gid}-a`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--accent)" stopOpacity="0.38" />
            <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[g.lo, (g.lo + g.hi) / 2, g.hi].map((v, i) => (
          <g key={i}>
            <line className="chart__grid" x1={pad.l} x2={width - pad.r} y1={g.sy(v)} y2={g.sy(v)} />
            <text className="chart__label" x={pad.l - 10} y={g.sy(v) + 4} textAnchor="end">{yLabel(v)}</text>
          </g>
        ))}
        {zeroLine && <line className="chart__zero" x1={pad.l} x2={width - pad.r} y1={base} y2={base} />}
        <text className="chart__label" x={pad.l} y={height - 6}>{xFormat(g.x0)}</text>
        <text className="chart__label" x={width - pad.r} y={height - 6} textAnchor="end">{xFormat(g.x1)}</text>
        <path d={area} fill={`url(#${gid}-a)`} className="chart__area" />
        <path className="chart__line" d={line} fill="none" pathLength={1} />
        {points.length <= 40 && points.map((p, i) => <circle key={i} className="chart__dot" cx={g.sx(p.x)} cy={g.sy(p.y)} r={2.6} />)}
        {hp && (
          <g>
            <line className="chart__cursor" x1={g.sx(hp.x)} x2={g.sx(hp.x)} y1={pad.t} y2={height - pad.b} />
            <circle className="chart__focus" cx={g.sx(hp.x)} cy={g.sy(hp.y)} r={5} />
          </g>
        )}
      </svg>
      {hp && (
        <div className="chart__tip" style={{ left: `${(g.sx(hp.x) / width) * 100}%` }}>
          {tipFormat ? tipFormat(hp) : `${xFormat(hp.x)} · ${yLabel(hp.y)}`}
        </div>
      )}
    </div>
  );
}
