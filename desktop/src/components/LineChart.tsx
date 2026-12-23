import { useId, useMemo, useState } from 'react';
import { courbe } from '../ui/mouvement';

export interface ChartPoint {
  x: number;
  y: number;
}
export interface ChartMarker extends ChartPoint {
  tone: 'win' | 'loss' | 'real';
}
export interface RefLine {
  y: number;
  label: string;
}

/**
 * Courbe SVG légère : aire dégradée, repère au survol avec valeur exacte, marqueurs (victoire/défaite),
 * lignes de repère (ex. limites de divisions). Version compacte pour les tableaux de bord, grande pour l'agrandissement.
 */
export function LineChart({ points, yLabel, xFormat, tipFormat, markers, refLines, compact = false, zeroLine = false, dashed = false, lisse = false, height }: {
  points: ChartPoint[];
  yLabel: (y: number) => string;
  xFormat: (x: number) => string;
  tipFormat?: (p: ChartPoint, index: number) => string;
  markers?: ChartMarker[];
  refLines?: RefLine[];
  compact?: boolean;
  /** Trace la ligne y = 0 (écarts d'or, de CS…). */
  zeroLine?: boolean;
  /** Trait pointillé : donnée estimée. */
  dashed?: boolean;
  /** Courbe lissée passant exactement par chaque point (sans jamais dépasser entre deux). */
  lisse?: boolean;
  height?: number;
}) {
  const gid = useId();
  const [hover, setHover] = useState<number | null>(null);
  const width = 760;
  const h = height ?? (compact ? 170 : 380);
  const pad = compact ? { l: 56, r: 12, t: 12, b: 24 } : { l: 92, r: 24, t: 20, b: 34 };
  const fs = compact ? 10.5 : 12;

  const g = useMemo(() => {
    const xs = points.map((p) => p.x);
    const ys = [...points.map((p) => p.y), ...(markers?.map((m) => m.y) ?? [])];
    const x0 = Math.min(...xs);
    const x1 = Math.max(...xs);
    let lo = Math.min(...ys, zeroLine ? 0 : Infinity);
    let hi = Math.max(...ys, zeroLine ? 0 : -Infinity);
    if (lo === hi) [lo, hi] = [lo - 10, hi + 10];
    const margin = (hi - lo) * 0.06;
    lo -= margin;
    hi += margin;
    const sx = (x: number) => pad.l + (x1 === x0 ? 0.5 : (x - x0) / (x1 - x0)) * (width - pad.l - pad.r);
    const sy = (y: number) => pad.t + (1 - (y - lo) / (hi - lo)) * (h - pad.t - pad.b);
    return { x0, x1, lo, hi, sx, sy };
  }, [points, markers, width, h, zeroLine, pad.l, pad.r, pad.t, pad.b]);

  const line = useMemo(() => {
    if (lisse && points.length > 2) {
      const f = courbe(points.map((p) => p.y));
      const pas = points.length > 80 ? 2 : 6;
      const n = (points.length - 1) * pas;
      return Array.from({ length: n + 1 }, (_, i) => {
        const t = i / pas;
        const a = points[Math.min(points.length - 1, Math.floor(t))]!;
        const b = points[Math.min(points.length - 1, Math.floor(t) + 1)]!;
        const x = a.x + (b.x - a.x) * (t - Math.floor(t));
        return `${i ? 'L' : 'M'}${g.sx(x).toFixed(1)},${g.sy(f(t)).toFixed(1)}`;
      }).join(' ');
    }
    return points.map((p, i) => `${i ? 'L' : 'M'}${g.sx(p.x).toFixed(1)},${g.sy(p.y).toFixed(1)}`).join(' ');
  }, [points, g, lisse]);
  const area = `${line} L${g.sx(points.at(-1)!.x).toFixed(1)},${h - pad.b} L${g.sx(points[0]!.x).toFixed(1)},${h - pad.b} Z`;
  const hp = hover === null ? null : points[hover]!;
  const ticks = compact ? [g.lo, g.hi] : [g.lo, g.lo + (g.hi - g.lo) / 3, g.lo + ((g.hi - g.lo) * 2) / 3, g.hi];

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
    <div className={`chart-wrap${compact ? ' chart-wrap--compact' : ''}`}>
      <svg className="chart" viewBox={`0 0 ${width} ${h}`} role="img" onPointerMove={onMove} onPointerLeave={() => setHover(null)}>
        <defs>
          <linearGradient id={`${gid}-a`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--accent)" stopOpacity="0.34" />
            <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((v, i) => (
          <g key={i}>
            <line className="chart__grid" x1={pad.l} x2={width - pad.r} y1={g.sy(v)} y2={g.sy(v)} />
            <text className="chart__label" fontSize={fs} x={pad.l - 8} y={g.sy(v) + 4} textAnchor="end">{yLabel(v)}</text>
          </g>
        ))}
        {refLines?.filter((r) => r.y > g.lo && r.y < g.hi).map((r) => (
          <g key={r.y}>
            <line className="chart__ref" x1={pad.l} x2={width - pad.r} y1={g.sy(r.y)} y2={g.sy(r.y)} />
            <text className="chart__reflabel" fontSize={fs - 1} x={width - pad.r - 4} y={g.sy(r.y) - 4} textAnchor="end">{r.label}</text>
          </g>
        ))}
        {zeroLine && <line className="chart__zero" x1={pad.l} x2={width - pad.r} y1={g.sy(0)} y2={g.sy(0)} />}
        <text className="chart__label" fontSize={fs} x={pad.l} y={h - 8}>{xFormat(g.x0)}</text>
        <text className="chart__label" fontSize={fs} x={width - pad.r} y={h - 8} textAnchor="end">{xFormat(g.x1)}</text>
        <path d={area} fill={`url(#${gid}-a)`} className="chart__area" />
        <path className={`chart__line${dashed ? ' chart__line--dashed' : ''}`} d={line} fill="none" pathLength={dashed ? undefined : 1} />
        {markers?.map((m, i) => <circle key={i} className={`chart__marker chart__marker--${m.tone}`} cx={g.sx(m.x)} cy={g.sy(m.y)} r={m.tone === 'real' ? 5 : compact ? 2.2 : 3.2} />)}
        {!markers && points.length <= 40 && points.map((p, i) => <circle key={i} className="chart__dot" cx={g.sx(p.x)} cy={g.sy(p.y)} r={compact ? 2 : 2.8} />)}
        {hp && (
          <g>
            <line className="chart__cursor" x1={g.sx(hp.x)} x2={g.sx(hp.x)} y1={pad.t} y2={h - pad.b} />
            <circle className="chart__focus" cx={g.sx(hp.x)} cy={g.sy(hp.y)} r={5} />
          </g>
        )}
      </svg>
      {hp && (
        <div className="chart__tip" style={{ left: `${Math.min(88, Math.max(12, (g.sx(hp.x) / width) * 100))}%` }}>
          {tipFormat ? tipFormat(hp, hover!) : `${xFormat(hp.x)} · ${yLabel(hp.y)}`}
        </div>
      )}
    </div>
  );
}
