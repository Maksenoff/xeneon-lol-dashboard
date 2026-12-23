import { useEffect, useState } from 'react';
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

/** Anneau bleu/rouge : la part de chaque équipe sur un total. */
export function Anneau({ nom, a, b, fmt }: { nom: string; a: number; b: number; fmt: (n: number) => string }) {
  const monte = useMonte();
  const R = 44;
  const C = 2 * Math.PI * R;
  const part = a + b > 0 ? a / (a + b) : 0.5;
  const trou = 5;
  const lb = Math.max(0, part * C - trou);
  const lr = Math.max(0, (1 - part) * C - trou);
  return (
    <div className="anneau">
      <svg viewBox="0 0 120 120" role="img" aria-label={`${nom} : ${fmt(a)} contre ${fmt(b)}`}>
        <g transform="rotate(-90 60 60)" fill="none" strokeWidth="13" strokeLinecap="round">
          <circle className="anneau__r" cx="60" cy="60" r={R} stroke="var(--loss)" strokeDasharray={`${monte ? lr : 0} ${C}`} strokeDashoffset={-(part * C)} />
          <circle className="anneau__b" cx="60" cy="60" r={R} stroke="var(--win)" strokeDasharray={`${monte ? lb : 0} ${C}`} />
        </g>
        <text x="60" y="58" textAnchor="middle" className="anneau__pct">{Math.round(part * 100)} %</text>
        <text x="60" y="76" textAnchor="middle" className="anneau__nom">{nom}</text>
      </svg>
      <div className="anneau__vals"><b className="texte-win">{fmt(a)}</b><b className="texte-loss">{fmt(b)}</b></div>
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
