import { useEffect, useMemo, useRef, useState } from 'react';
import type { CompactTimeline, DataDragon, GameRow } from '@xeneon/core';
import { Tooltip } from '../../ui/Tooltip';
import { courbe } from '../../ui/mouvement';
import { ecarter } from './achats';
import { abscisses, nombre } from './donnees';
import { combats, meurtres, mmss, type Marqueur } from './evenements';
import { LogoObjectif, Tete, TeteMulti, TetePremierSang, camp } from './LogosEvenements';
import { couleur } from './moments';

/** Largeur suivie d'un élément (l'axe du temps se redessine quand la fenêtre change). */
export function useLargeur<T extends HTMLElement>(defaut = 1100) {
  const ref = useRef<T>(null);
  const [w, setW] = useState(defaut);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const lire = () => setW(Math.max(620, el.clientWidth));
    const ro = new ResizeObserver(lire);
    ro.observe(el);
    lire();
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

export const GAUCHE = 132;
export const DROITE = 26;
export const jalons = (fin: number): number[] => [5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60].filter((m) => m < fin - 0.5);

const Y_COURBE = 172;
const H_COURBE = 250;
const BAS = Y_COURBE + H_COURBE;
const TOTAL = BAS + 200;
/** Hauteur de chaque rangée (combats, monstres, bâtiments), du bord vers la courbe. */
const RANG = { 100: { combat: 0, monstre: 68, batiment: 136 }, 200: { combat: BAS + 110, monstre: BAS + 42, batiment: BAS + 8 } } as const;
const MONSTRES = ['dragon', 'ame', 'nashor', 'heraut', 'larves'];

interface Repere { cle: string; t: number; larg: number; titre: string; lignes: string[]; contenu: React.ReactNode; heure?: string; badge?: string; cote?: boolean; /** Version étroite, quand la rangée est trop remplie. */ serre?: React.ReactNode }

export function FilmPartie({ compact, mode, marqueurs, rows, dragon }: { compact: CompactTimeline; mode: 'gold' | 'cs'; marqueurs: Marqueur[]; rows: GameRow[]; dragon: DataDragon }) {
  const [zone, W] = useLargeur<HTMLDivElement>();
  const [survol, setSurvol] = useState<number | null>(null);
  const serie = mode === 'gold' ? compact.goldDiff : compact.csDiff;
  const fin = Math.max(1, compact.durationMs / 60_000);
  const x = (m: number) => GAUCHE + (Math.min(m, fin) / fin) * (W - GAUCHE - DROITE);
  const xs = useMemo(() => abscisses(serie.length, compact.durationMs), [serie.length, compact.durationMs]);

  const haut = Math.max(0, ...serie) * 1.1 + (mode === 'gold' ? 50 : 2);
  const bas = Math.min(0, ...serie) * 1.25 - (mode === 'gold' ? 50 : 3);
  const y = (v: number) => Y_COURBE + ((haut - v) / (haut - bas)) * H_COURBE;
  const zero = y(0);
  const f = courbe(serie);
  const pts: string[] = [];
  for (let i = 0; i <= (serie.length - 1) * 8; i++) {
    const k = Math.min(serie.length - 1, Math.floor(i / 8));
    const a = xs[k]!;
    const b = xs[Math.min(serie.length - 1, k + 1)]!;
    pts.push(`${x(a + (b - a) * (i / 8 - k)).toFixed(1)},${y(f(i / 8)).toFixed(1)}`);
  }
  const trait = `M${pts.join('L')}`;
  const aire = `${trait}L${x(xs.at(-1) ?? 0)},${zero}L${x(0)},${zero}Z`;
  // Graduations rondes, 5 ou 6 au plus, quel que soit l'écart.
  const brut = (haut - bas) / 5;
  const p10 = 10 ** Math.floor(Math.log10(brut));
  const pas = [1, 2, 2.5, 5, 10].map((k) => k * p10).find((k) => k >= brut) ?? brut;
  const grille: number[] = [];
  for (let v = Math.ceil(bas / pas) * pas; v < haut; v += pas) grille.push(Math.round(v));

  const reperes = useMemo(() => {
    const ms = meurtres(compact);
    const cb = combats(ms, (p) => rows[p - 1]?.teamId ?? 0);
    const de = (e: 100 | 200) => {
      const c: Repere[] = [];
      const m: Repere[] = [];
      const b: Marqueur[] = [];
      for (const k of marqueurs) {
        if (k.equipe !== e) continue;
        const r = k.joueur ? rows[k.joueur - 1] : undefined;
        const commun = { cle: k.id, t: k.t, titre: k.titre, lignes: k.lignes, heure: mmss(k.t) };
        if (k.type === 'sang') c.push({ ...commun, larg: 56, contenu: <TetePremierSang dragon={dragon} r={r} /> });
        else if (k.type === 'combat') {
          const f2 = cb.find((q) => q.t === k.t)!;
          const gros = f2.meilleurN >= 3;
          c.push({ ...commun, larg: gros ? 104 : 62, cote: gros, badge: `${Math.max(f2.bleu, f2.rouge)}–${Math.min(f2.bleu, f2.rouge)}`, serre: <Tete dragon={dragon} r={r} taille={36} />, contenu: gros ? <TeteMulti dragon={dragon} r={r} n={f2.meilleurN} taille={38} ornement={60} /> : <Tete dragon={dragon} r={r} taille={44} /> });
        } else if (k.type === 'multi') {
          // Un multi-kill réussi pendant un combat gagné est déjà montré par ce combat.
          const dedans = cb.some((q) => q.gagnant === e && q.meilleur === k.joueur && k.t >= q.t && k.t <= q.fin);
          if (!dedans) c.push({ ...commun, larg: 104, cote: true, badge: `×${k.n ?? 3}`, serre: <Tete dragon={dragon} r={r} taille={36} />, contenu: <TeteMulti dragon={dragon} r={r} n={k.n ?? 3} taille={38} ornement={60} /> });
        } else if (MONSTRES.includes(k.type)) m.push({ ...commun, larg: 56, contenu: <LogoObjectif m={k} taille={46} /> });
        else if (k.type === 'tour' || k.type === 'inhibiteur') b.push(k);
      }
      // Bâtiments trop proches pour être lisibles : une seule icône avec leur nombre.
      const bat: Repere[] = [];
      let groupe: Marqueur[] = [];
      const poser = () => {
        const chef = groupe.find((k) => k.type === 'inhibiteur') ?? groupe[0];
        if (!chef) return;
        bat.push({ cle: chef.id, t: groupe[0]!.t, larg: 34, titre: groupe.length > 1 ? `${groupe.length} bâtiments détruits` : chef.titre, lignes: groupe.length > 1 ? groupe.map((k) => `${mmss(k.t)} : ${k.titre.toLowerCase()}`) : chef.lignes, badge: groupe.length > 1 ? `×${groupe.length}` : undefined, contenu: <LogoObjectif m={chef} taille={30} /> });
      };
      for (const k of b) {
        if (groupe.length && x(k.t / 60_000) - x(groupe[0]!.t / 60_000) > 40) { poser(); groupe = []; }
        groupe.push(k);
      }
      poser();
      return { combat: c, monstre: m, batiment: bat };
    };
    return { 100: de(100), 200: de(200) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [marqueurs, rows, dragon, compact, W]);

  const rangee = (e: 100 | 200, sorte: 'combat' | 'monstre' | 'batiment') => {
    const l = [...reperes[e][sorte]].sort((a, b) => a.t - b.t);
    // Partie très chargée : si l'ornement pousse un repère trop loin de sa minute, on passe en portraits simples.
    const voulu = l.map((r) => x(r.t / 60_000));
    const large = ecarter(voulu, l.map((r) => r.larg), GAUCHE - 24, W);
    const plein = large.some((v, i) => Math.abs(v - (voulu[i] ?? v)) > 45);
    const px = plein ? ecarter(voulu, l.map((r) => (r.serre ? 48 : r.larg)), GAUCHE - 24, W) : large;
    return l.map((r, i) => (
      <Tooltip key={r.cle} delay={60} content={() => (<div className="evt__bulle"><div className="tt__title">{r.titre}</div><div className="tt__sub">{mmss(r.t)}</div>{r.lignes.map((t, k) => <p key={k}>{t}</p>)}</div>)}>
        <button type="button" className={`repere ${camp(e)}${r.cote && !(plein && r.serre) ? ' repere--cote' : ''}`} style={{ left: px[i], top: RANG[e][sorte] }} aria-label={`${mmss(r.t)}, ${couleur(e)} : ${r.titre}`}>
          <span className="repere__logo">{plein && r.serre ? r.serre : r.contenu}{r.badge && <em>{r.badge}</em>}</span>
          {r.heure && <small>{r.heure}</small>}
        </button>
      </Tooltip>
    ));
  };

  const lire = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const m = ((e.clientX - r.left) / r.width) * fin;
    let best = 0;
    xs.forEach((v, i) => { if (Math.abs(v - m) < Math.abs(xs[best]! - m)) best = i; });
    setSurvol(best);
  };
  const v = survol === null ? 0 : (serie[survol] ?? 0);
  const faits = survol === null ? [] : (compact.kills ?? []).filter(([t]) => t <= xs[survol]! * 60_000);
  const bleus = faits.filter(([, k]) => rows[k - 1]?.teamId === 100).length;
  const libelle = (haut2: number, h: number, texte: string, e: number) => <span className={`film__lib ${camp(e)}`} style={{ top: haut2, height: h }}>{texte}</span>;

  return (
    <div className="film" ref={zone} style={{ height: TOTAL }}>
      <svg width={W} height={TOTAL} role="img" aria-label={mode === 'gold' ? "Écart d'or entre les équipes, minute par minute" : 'Écart de CS entre les équipes, minute par minute'}>
        <defs>
          <linearGradient id="film-b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#62bdf0" stopOpacity=".5" /><stop offset="1" stopColor="#62bdf0" stopOpacity=".05" /></linearGradient>
          <linearGradient id="film-r" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stopColor="#ff7d86" stopOpacity=".5" /><stop offset="1" stopColor="#ff7d86" stopOpacity=".05" /></linearGradient>
          <clipPath id="film-h"><rect width={W} height={zero} /></clipPath>
          <clipPath id="film-l"><rect y={zero} width={W} height={TOTAL} /></clipPath>
        </defs>
        <rect x={GAUCHE} y={0} width={W - GAUCHE - DROITE} height={Y_COURBE - 4} rx="10" fill="#62bdf0" opacity=".045" />
        <rect x={GAUCHE} y={BAS + 4} width={W - GAUCHE - DROITE} height={TOTAL - BAS - 28} rx="10" fill="#ff7d86" opacity=".045" />
        {grille.map((g) => (
          <g key={g}><line x1={GAUCHE} x2={W - DROITE} y1={y(g)} y2={y(g)} stroke="#c8aa6e" strokeOpacity={g ? 0.12 : 0.55} /><text x={GAUCHE - 12} y={y(g) + 4} textAnchor="end">{g ? `+${nombre(Math.abs(g))}` : '0'}</text></g>
        ))}
        {jalons(fin).map((m) => (
          <g key={m}><line x1={x(m)} x2={x(m)} y1={0} y2={TOTAL - 24} stroke="#f0e6d2" strokeOpacity=".13" strokeDasharray="3 6" /><text x={x(m)} y={TOTAL - 4} textAnchor="middle">{m} min</text></g>
        ))}
        <path d={aire} fill="url(#film-b)" clipPath="url(#film-h)" />
        <path d={aire} fill="url(#film-r)" clipPath="url(#film-l)" />
        <path d={trait} fill="none" stroke="#62bdf0" strokeWidth="3" clipPath="url(#film-h)" />
        <path d={trait} fill="none" stroke="#ff7d86" strokeWidth="3" clipPath="url(#film-l)" />
        {survol !== null && <g><line x1={x(xs[survol]!)} x2={x(xs[survol]!)} y1={Y_COURBE} y2={BAS} stroke="#f0e6d2" strokeOpacity=".7" /><circle cx={x(xs[survol]!)} cy={y(v)} r="6" fill={v >= 0 ? '#62bdf0' : '#ff7d86'} stroke="#fff" strokeWidth="2" /></g>}
      </svg>
      {libelle(0, 44, 'Combats gagnés', 100)}{libelle(68, 46, 'Dragons et monstres', 100)}{libelle(136, 30, 'Bâtiments', 100)}
      {libelle(BAS + 8, 30, 'Bâtiments', 200)}{libelle(BAS + 42, 46, 'Dragons et monstres', 200)}{libelle(BAS + 110, 44, 'Combats gagnés', 200)}
      <div className="film__zone" style={{ left: GAUCHE, top: Y_COURBE, width: W - GAUCHE - DROITE, height: H_COURBE }} onPointerMove={lire} onPointerLeave={() => setSurvol(null)} />
      {([100, 200] as const).map((e) => (['combat', 'monstre', 'batiment'] as const).map((s) => rangee(e, s)))}
      {survol !== null && (
        <div className="film__lecture" style={{ left: Math.min(W - 204, x(xs[survol]!) + 14), top: Y_COURBE + 8 }}>
          <b>{mmss(xs[survol]! * 60_000)}</b>
          <span className={v >= 0 ? 'texte-win' : 'texte-loss'}>{v === 0 ? 'Égalité' : `${couleur(v > 0 ? 100 : 200)} +${nombre(Math.abs(Math.round(v)))} ${mode === 'gold' ? 'or' : 'CS'}`}</span>
          {compact.kills && <span>Kills {bleus} – {faits.length - bleus}</span>}
        </div>
      )}
    </div>
  );
}

/** Écart relevé toutes les 5 minutes : qui était devant, et de combien. */
export function Etapes({ serie, fin, unite }: { serie: number[]; fin: number; unite: string }) {
  const l = [...jalons(fin).filter((m) => serie[m] !== undefined).map((m) => ({ nom: `À ${m} min`, v: serie[m]! })), { nom: 'Fin de partie', v: serie.at(-1) ?? 0 }];
  return (
    <div className="etapes5">
      {l.map((e) => (
        <div key={e.nom} className={e.v > 0 ? 'dr-b' : e.v < 0 ? 'dr-r' : ''}>
          <small>{e.nom}</small><b>{e.v === 0 ? '0' : `+${nombre(Math.abs(Math.round(e.v)))}`}</b><span>{e.v === 0 ? 'Égalité' : `${couleur(e.v > 0 ? 100 : 200)} devant`} · {unite}</span>
        </div>
      ))}
    </div>
  );
}
