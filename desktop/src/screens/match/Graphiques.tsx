import { useEffect, useId, useState } from 'react';
import { scoreTier } from '@xeneon/core';
import { calme } from '../../ui/mouvement';

/** Nombre qui monte de 0 à sa valeur (immédiat si les animations sont coupées). */
export function useCompte(cible: number, ms = 900): number {
  const [v, setV] = useState(calme() ? cible : 0);
  useEffect(() => {
    if (calme()) { setV(cible); return; }
    let raf = 0;
    const t0 = performance.now();
    const pas = (t: number) => {
      const p = Math.min(1, (t - t0) / ms);
      setV(cible * (1 - Math.pow(1 - p, 3)));
      if (p < 1) raf = requestAnimationFrame(pas);
    };
    raf = requestAnimationFrame(pas);
    return () => cancelAnimationFrame(raf);
  }, [cible, ms]);
  return v;
}

/** Apparition différée d'une frame : permet aux transitions CSS de partir de l'état initial. */
function useMonte(): boolean {
  const [m, setM] = useState(calme());
  useEffect(() => { const id = requestAnimationFrame(() => setM(true)); return () => cancelAnimationFrame(id); }, []);
  return m;
}

/** Anneau bleu/rouge « cadran » : couronne graduée dorée, arcs dégradés lumineux, disque central. */
export function Anneau({ nom, a, b, fmt }: { nom: string; a: number; b: number; fmt: (n: number) => string }) {
  const monte = useMonte();
  const id = useId().replace(/:/g, '');
  const R = 54;
  const C = 2 * Math.PI * R;
  const part = a + b > 0 ? a / (a + b) : 0.5;
  const trou = 0;
  const lb = Math.max(0, part * C - trou);
  const lr = Math.max(0, (1 - part) * C - trou);
  const arcs = (
    <g transform="rotate(-90 80 80)" fill="none" strokeWidth="11" strokeLinecap="butt">
      <circle cx="80" cy="80" r={R} stroke={`url(#${id}r)`} strokeDasharray={`${C} ${C}`} strokeDashoffset={0} />
      <circle cx="80" cy="80" r={R} stroke={`url(#${id}b)`} strokeDasharray={`${monte ? lb : 0} ${C}`} strokeDashoffset={-lr} />
    </g>
  );
  return (
    <div className="anneau">
      <svg viewBox="0 0 160 160" role="img" aria-label={`${nom} : ${fmt(a)} contre ${fmt(b)}`}>
        <defs>
          <linearGradient id={`${id}b`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#bfe8ff" /><stop offset="1" stopColor="#3d93e8" /></linearGradient>
          <linearGradient id={`${id}r`} x1="1" y1="1" x2="0" y2="0"><stop offset="0" stopColor="#ffc2c7" /><stop offset="1" stopColor="#ee4d5c" /></linearGradient>
          <radialGradient id={`${id}d`} cx="50%" cy="38%" r="70%"><stop offset="0" stopColor="#10283b" /><stop offset="1" stopColor="#030d17" /></radialGradient>
          <filter id={`${id}g`} x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="4" /></filter>
        </defs>
        <circle className="anneau__graduation" cx="80" cy="80" r="73" />
        <circle className="anneau__filet" cx="80" cy="80" r="68" />
        <g opacity="0.55" filter={`url(#${id}g)`}>{arcs}</g>
        {arcs}
        <circle className="anneau__disque" cx="80" cy="80" r="43" fill={`url(#${id}d)`} />
        <text x="80" y="82" textAnchor="middle" className={`anneau__pct ${part >= 0.5 ? 'anneau__pct--b' : 'anneau__pct--r'}`}>{Math.round(Math.max(part, 1 - part) * 100)}<tspan className="anneau__sym">%</tspan></text>
        <text x="80" y="102" textAnchor="middle" className="anneau__nom">{nom}</text>
      </svg>
      <div className="anneau__vals">
        <span className="anneau__val anneau__val--b">{fmt(a)}</span>
        <span className="anneau__vs">vs</span>
        <span className="anneau__val anneau__val--r">{fmt(b)}</span>
      </div>
    </div>
  );
}

const PALIER_CLASSE: Record<string, string> = { legend: 'legend', excellent: 'excellent', great: 'great', good: 'good', average: 'average', poor: 'poor', bad: 'bad' };

/** Jauge de score : l'arc se remplit jusqu'à la note et prend la couleur de son palier. */
export function ScoreAnneau({ score }: { score: number | null | undefined }) {
  const monte = useMonte();
  const id = useId().replace(/:/g, '');
  if (score === null || score === undefined) return <div className="sa sa--vide"><strong>–</strong></div>;
  const R = 24;
  const C = 2 * Math.PI * R;
  const palier = PALIER_CLASSE[scoreTier(score)] ?? 'average';
  return (
    <div className={`sa sa--${palier}`}>
      <svg viewBox="0 0 58 58" aria-hidden>
        <defs><linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="var(--c1)" /><stop offset="1" stopColor="var(--c2)" /></linearGradient></defs>
        <circle className="sa__piste" cx="29" cy="29" r={R} />
        <circle className="sa__arc" cx="29" cy="29" r={R} stroke={`url(#${id})`} strokeDasharray={`${monte ? (Math.min(100, score) / 100) * C : 0} ${C}`} transform="rotate(-90 29 29)" />
      </svg>
      <strong>{Math.floor(score)}</strong>
    </div>
  );
}

/** Radar : deux polygones (valeurs 0..1, la meilleure des deux touche le bord). */
export function Radar({ axes, a, b, taille = 280 }: { axes: string[]; a: Array<number | null>; b: Array<number | null>; taille?: number }) {
  const monte = useMonte();
  const c = taille / 2;
  const R = c - 64;
  const n = axes.length;
  const pt = (i: number, k: number) => {
    const ang = (i / n) * 2 * Math.PI - Math.PI / 2;
    return [c + Math.cos(ang) * R * k, c + Math.sin(ang) * R * k] as const;
  };
  const poly = (v: Array<number | null>) => v.map((x, i) => pt(i, Math.max(0.04, x ?? 0)).map((q) => q.toFixed(1)).join(',')).join(' ');
  return (
    <svg className="radar" viewBox={`0 0 ${taille} ${taille}`} role="img" aria-label="Comparaison">
      {[0.34, 0.67, 1].map((k) => <polygon key={k} className="radar__grille" points={axes.map((_, i) => pt(i, k).join(',')).join(' ')} />)}
      {axes.map((_, i) => <line key={i} className="radar__axe" x1={c} y1={c} x2={pt(i, 1)[0]} y2={pt(i, 1)[1]} />)}
      <g className="radar__formes" style={{ transform: `scale(${monte ? 1 : 0.15})`, transformOrigin: `${c}px ${c}px` }}>
        <polygon className="radar__b" points={poly(b)} />
        <polygon className="radar__a" points={poly(a)} />
      </g>
      {axes.map((t, i) => {
        const [x, y] = pt(i, 1.18);
        return <text key={t} className="radar__lib" x={x} y={y + 4} textAnchor={Math.abs(x - c) < 6 ? 'middle' : x > c ? 'start' : 'end'}>{t}</text>;
      })}
    </svg>
  );
}
