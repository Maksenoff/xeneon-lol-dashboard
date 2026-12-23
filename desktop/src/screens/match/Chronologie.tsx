import { useEffect, useMemo, useRef, useState } from 'react';
import type { CompactTimeline, KeyPoint, ObjectiveEvent } from '@xeneon/core';
import { formatDuration } from '../../format';
import { matchLabels as ML, partieLabels as L } from '../../i18n/fr';
import { Tooltip } from '../../ui/Tooltip';
import { courbe } from '../../ui/mouvement';
import { abscisses, nombre } from './donnees';

const GLYPHE: Record<ObjectiveEvent['kind'], string> = { dragon: 'D', herald: 'H', baron: 'N', grubs: 'L', tower: 'T', inhibitor: 'I' };
const mmss = (ms: number) => formatDuration(ms / 1000);
const signe = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${nombre(Math.abs(Math.round(n)))}`;

/** Courbe d'écart entre les deux équipes : bleu au-dessus de zéro, rouge en dessous, repères numérotés, objectifs dessous. */
export function Chronologie({ compact, mode, points }: { compact: CompactTimeline; mode: 'gold' | 'cs'; points: KeyPoint[] }) {
  const zone = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(900);
  const [survol, setSurvol] = useState<number | null>(null);
  useEffect(() => {
    const el = zone.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(Math.max(420, el.clientWidth)));
    ro.observe(el);
    setW(Math.max(420, el.clientWidth));
    return () => ro.disconnect();
  }, []);

  const H = 250;
  const pl = 62;
  const pr = 22;
  const pt = 40;
  const pb = 30;
  const serie = mode === 'gold' ? compact.goldDiff : compact.csDiff;
  const xs = useMemo(() => abscisses(serie.length, compact.durationMs), [serie.length, compact.durationMs]);
  const fin = Math.max(1, compact.durationMs / 60_000);
  const g = useMemo(() => {
    const hi0 = Math.max(0, ...serie);
    const lo0 = Math.min(0, ...serie);
    const marge = (hi0 - lo0) * 0.12 || 10;
    const hi = hi0 + marge;
    const lo = lo0 - marge;
    const x = (m: number) => pl + (m / fin) * (W - pl - pr);
    const y = (v: number) => pt + (1 - (v - lo) / (hi - lo)) * (H - pt - pb);
    return { hi, lo, x, y };
  }, [serie, fin, W]);

  const chemin = useMemo(() => {
    const f = courbe(serie);
    const pas = 8;
    const n = (serie.length - 1) * pas;
    const pts = Array.from({ length: n + 1 }, (_, i) => {
      const t = i / pas;
      const a = xs[Math.min(serie.length - 1, Math.floor(t))]!;
      const b = xs[Math.min(serie.length - 1, Math.floor(t) + 1)]!;
      return [g.x(a + (b - a) * (t - Math.floor(t))), g.y(f(t))] as const;
    });
    return pts.map(([px, py], i) => `${i ? 'L' : 'M'}${px.toFixed(1)},${py.toFixed(1)}`).join(' ');
  }, [serie, xs, g]);

  const zeroY = g.y(0);
  const x0 = g.x(0);
  const x1 = g.x(fin);
  const aire = `${chemin} L${x1.toFixed(1)},${zeroY.toFixed(1)} L${x0.toFixed(1)},${zeroY.toFixed(1)} Z`;
  const pas = fin > 40 ? 10 : 5;
  const repX: number[] = [];
  for (let m = 0; m <= fin; m += pas) repX.push(m);
  const repY = [g.hi, g.hi / 2, 0, g.lo / 2, g.lo].map((v) => Math.round(v)).filter((v) => v === 0 || Math.abs(g.y(v) - g.y(0)) > 26);

  function onMove(e: React.PointerEvent<SVGSVGElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    let best = 0;
    xs.forEach((m, i) => { if (Math.abs(g.x(m) - px) < Math.abs(g.x(xs[best]!) - px)) best = i; });
    setSurvol(best);
  }
  const hv = survol === null ? null : { m: xs[survol]!, v: serie[survol]! };
  const unite = mode === 'gold' ? 'or' : 'CS';
  const objs = compact.objectives.filter((o) => o.kind !== 'tower');

  return (
    <div className="chrono" ref={zone}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} onPointerMove={onMove} onPointerLeave={() => setSurvol(null)} role="img" aria-label={mode === 'gold' ? L.goldGap : L.csGap}>
        <defs>
          <linearGradient id="chb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#62bdf0" stopOpacity="0.55" /><stop offset="1" stopColor="#62bdf0" stopOpacity="0.02" /></linearGradient>
          <linearGradient id="chr" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stopColor="#ff7d86" stopOpacity="0.55" /><stop offset="1" stopColor="#ff7d86" stopOpacity="0.02" /></linearGradient>
          <clipPath id="chh"><rect x="0" y="0" width={W} height={zeroY} /></clipPath>
          <clipPath id="chl"><rect x="0" y={zeroY} width={W} height={H} /></clipPath>
          <filter id="chg" x="-5%" y="-30%" width="110%" height="160%"><feGaussianBlur stdDeviation="3.5" /></filter>
        </defs>
        {repY.map((v, i) => (
          <g key={i}>
            <line className="chrono__grille" x1={pl} x2={W - pr} y1={g.y(v)} y2={g.y(v)} />
            <text className="chrono__lib" x={pl - 10} y={g.y(v) + 4} textAnchor="end">{v === 0 ? '0' : signe(v)}</text>
          </g>
        ))}
        {repX.map((m) => <text key={m} className="chrono__lib" x={g.x(m)} y={H - 8} textAnchor="middle">{m} min</text>)}
        <path d={aire} fill="url(#chb)" clipPath="url(#chh)" />
        <path d={aire} fill="url(#chr)" clipPath="url(#chl)" />
        <g className="chrono__trait">
          <path d={chemin} fill="none" stroke="#62bdf0" strokeWidth="6" opacity="0.5" filter="url(#chg)" clipPath="url(#chh)" />
          <path d={chemin} fill="none" stroke="#ff7d86" strokeWidth="6" opacity="0.5" filter="url(#chg)" clipPath="url(#chl)" />
          <path d={chemin} fill="none" stroke="#7fcdf5" strokeWidth="2.6" strokeLinejoin="round" clipPath="url(#chh)" />
          <path d={chemin} fill="none" stroke="#ff8f97" strokeWidth="2.6" strokeLinejoin="round" clipPath="url(#chl)" />
        </g>
        <line className="chrono__zero" x1={pl} x2={W - pr} y1={zeroY} y2={zeroY} />
        {points.map((k, i) => {
          const px = g.x(Math.min(k.t, compact.durationMs) / 60_000);
          const proche = i > 0 && px - g.x(Math.min(points[i - 1]!.t, compact.durationMs) / 60_000) < 26;
          const dy = proche ? 24 : 0;
          return (
            <g key={i} className="chrono__repere">
              <line x1={px} x2={px} y1={pt - 8 + dy} y2={H - pb} />
              <circle cx={px} cy={pt - 18 + dy} r="11" /><text x={px} y={pt - 14 + dy} textAnchor="middle">{i + 1}</text>
            </g>
          );
        })}
        {hv && (
          <g className="chrono__curseur">
            <line x1={g.x(hv.m)} x2={g.x(hv.m)} y1={pt - 8} y2={H - pb} />
            <circle cx={g.x(hv.m)} cy={g.y(hv.v)} r="5.5" className={hv.v >= 0 ? 'est-bleu' : 'est-rouge'} />
          </g>
        )}
      </svg>
      {hv && (
        <div className="chrono__bulle" style={{ left: Math.min(Math.max(g.x(hv.m), 90), W - 90) }}>
          <b>{mmss(hv.m * 60_000)}</b>
          <span className={hv.v >= 0 ? 'texte-win' : 'texte-loss'}>{hv.v === 0 ? 'Égalité' : `${hv.v > 0 ? L.blue : L.red} ${signe(Math.abs(hv.v))} ${unite}`}</span>
        </div>
      )}
      <div className="chrono__objectifs">
        {[100, 200].map((id, k) => (
          <div key={id} className="chrono__couloir">
            <span className={`chrono__equipe chrono__equipe--${id === 100 ? 'b' : 'r'}`} style={{ width: pl - 8 }}>{id === 100 ? L.blue : L.red}</span>
            {objs.filter((o) => o.teamId === id).map((o, i) => (
              <Tooltip key={i} focusable={false} delay={80} content={`${mmss(o.t)}, ${ML.objectiveKinds[o.kind]}, ${id === 100 ? L.blue : L.red}`}>
                <span className={`hexa hexa--${id === 100 ? 'b' : 'r'}`} style={{ left: g.x(Math.min(o.t, compact.durationMs) / 60_000) - 12 }}>{GLYPHE[o.kind]}</span>
              </Tooltip>
            ))}
            {k === 0 && <span />}
          </div>
        ))}
      </div>
    </div>
  );
}
