import { useId } from 'react';
import type { CompactTimeline, DataDragon, GameRow } from '@xeneon/core';
import { Illustration } from '../../ui/Illustration';
import { courbe } from '../../ui/mouvement';
import { nombre, nomJoueur } from './donnees';
import { mmss, type Marqueur, type Meurtre } from './evenements';
import { LogoObjectif, Tete, TeteMulti } from './LogosEvenements';
import { couleur, type FaitClutch, type Moment } from './moments';

const abs = (n: number) => nombre(Math.abs(Math.round(n)));
const Fleche = () => <svg width="18" height="12" role="img" aria-label="puis"><path d="M1 6h14M10 1l5 5-5 5" fill="none" stroke="#a0adb5" strokeWidth="2" /></svg>;
/** Écart nommé (« Bleu +810 ») : jamais la couleur seule. */
const Qui = ({ v }: { v: number }) => <b className={v >= 0 ? 'texte-win' : 'texte-loss'}>{v === 0 ? 'Égalité' : `${couleur(v > 0 ? 100 : 200)} +${abs(v)}`}</b>;
/** Écart signé du point de vue du joueur ou de son équipe. */
const Signe = ({ v }: { v: number }) => <b className={v >= 0 ? 'texte-win' : 'texte-loss'}>{v >= 0 ? '+' : '−'}{abs(v)}</b>;

/** Courbe d'or autour d'un moment : 4 minutes avant, 4 minutes après. */
function MiniCourbe({ serie, t }: { serie: number[]; t: number }) {
  const id = useId().replace(/:/g, '');
  const w = 250;
  const h = 70;
  const n = serie.length - 1;
  if (n < 1) return null;
  const f = courbe(serie);
  const m = Math.min(n, t / 60_000);
  const a = Math.max(0, m - 4);
  const b = Math.min(n, m + 4);
  const v = Array.from({ length: 49 }, (_, i) => f(a + ((b - a) * i) / 48));
  const hi = Math.max(0, ...v);
  const lo = Math.min(0, ...v);
  const d = (hi - lo) * 0.14 || 1;
  const y = (q: number) => 4 + ((hi + d - q) / (hi - lo + 2 * d)) * (h - 8);
  const p = `M${v.map((q, i) => `${((i / 48) * w).toFixed(1)},${y(q).toFixed(1)}`).join('L')}`;
  const z = y(0);
  const x = ((m - a) / (b - a)) * w;
  return (
    <svg className="minicourbe" viewBox={`0 0 ${w} ${h}`} aria-hidden>
      <defs><clipPath id={`${id}h`}><rect width={w} height={z} /></clipPath><clipPath id={`${id}l`}><rect y={z} width={w} height={h} /></clipPath></defs>
      {[['h', '#62bdf0'], ['l', '#ff7d86']].map(([k, c]) => <g key={k} clipPath={`url(#${id}${k})`}><path d={`${p}L${w},${z}L0,${z}Z`} fill={c} opacity=".22" /><path d={p} fill="none" stroke={c} strokeWidth="2.5" /></g>)}
      <line x2={w} y1={z} y2={z} stroke="#c8aa6e" strokeOpacity=".5" />
      <line x1={x} x2={x} y2={h} stroke="#e3c98a" strokeDasharray="2 4" /><circle cx={x} cy={y(f(m))} r="5" fill="#e3c98a" stroke="#04111d" strokeWidth="2" />
    </svg>
  );
}

function Morts({ liste, rows, dragon, taille }: { liste: Meurtre[]; rows: GameRow[]; dragon: DataDragon; taille: number }) {
  const uniques = [...new Map(liste.map((m) => [m.victime, m])).values()];
  const de = (e: number) => uniques.filter((m) => rows[m.victime - 1]?.teamId === e).map((m) => <Tete key={`${m.t}-${m.victime}`} dragon={dragon} r={rows[m.victime - 1]} taille={taille} mort />);
  const r = de(200);
  const b = de(100);
  return <>{r}{r.length > 0 && b.length > 0 && <i />}{b}</>;
}
const Logos = ({ liste, taille }: { liste: Marqueur[]; taille: number }) => <>{liste.slice(0, 5).map((m) => <LogoObjectif key={m.id} m={m} taille={taille} />)}</>;

function CarteClutch({ c, rows, dragon }: { c: FaitClutch; rows: GameRow[]; dragon: DataDragon }) {
  const r = rows[c.joueur - 1];
  const gain = c.apres - c.avant;
  const duel = c.duel;
  const premier = c.suite[0];
  return (
    <article className="clutch3">
      <span className="clutch3__art"><Illustration dragon={dragon} championId={r?.championId} position="60% 20%" /></span>
      <header><span className="etiq etiq--or">{c.vrai ? 'Clutch' : 'Fait d’armes'}</span><span className="heure">{mmss(c.elimines.at(-1)?.t ?? c.t)}</span></header>
      <div className="clutch3__nom">
        <TeteMulti dragon={dragon} r={r} n={c.n} taille={92} ornement={150} />
        <div><h3>{nomJoueur(r)}</h3><span>{r ? (dragon.championName(r.championId) ?? r.championName) : ''}, équipe {couleur(c.equipe).toLowerCase() === 'bleu' ? 'bleue' : 'rouge'}</span><strong>{c.titre}</strong></div>
      </div>
      <p>{c.elimines.length} éliminations en {c.dureeS} secondes{c.retard > 0 ? <>, alors que son équipe était menée de <b>{abs(c.retard)}&nbsp;or</b></> : ''}.</p>
      <div className="rang"><small>Éliminés</small><Morts liste={c.elimines} rows={rows} dragon={dragon} taille={44} /></div>
      <div className="clutch3__tuiles">
        <div><small>Écart d’équipe</small><span><Signe v={c.avant} /><Fleche /><Signe v={c.apres} /></span><em>{gain >= 0 ? '+' : '−'}{abs(gain)} or en 3 min</em></div>
        {duel && <div><small>Face à {nomJoueur(rows[duel.adversaire - 1])}</small><span><Signe v={duel.avant} /><Fleche /><Signe v={duel.apres} /></span><em>{duel.avant <= 0 && duel.apres > 0 ? 'prend l’avantage' : `${duel.apres >= duel.avant ? '+' : '−'}${abs(duel.apres - duel.avant)} or en 3 min`}</em></div>}
        <div><small>Ensuite</small><span>{premier ? <Logos liste={c.suite.slice(0, 3)} taille={34} /> : '–'}</span><em>{premier ? `dès ${mmss(premier.t)}` : 'aucun objectif'}</em></div>
      </div>
    </article>
  );
}

function LigneMoment({ m, compact, rows, dragon }: { m: Moment; compact: CompactTimeline; rows: GameRow[]; dragon: DataDragon }) {
  const heros = m.heros ? rows[m.heros - 1] : undefined;
  const reste = compact.durationMs - m.t;
  const finit = m.suite.length === 0 && compact.winner === m.equipe && reste <= 300_000;
  return (
    <article className="moment">
      <div className="moment__art">
        {heros ? <Illustration dragon={dragon} championId={heros.championId} position="50% 20%" /> : m.objectif ? <div><LogoObjectif m={m.objectif} taille={104} /></div> : null}
        <span className="heure">{mmss(m.t)}</span>
      </div>
      <div className="moment__texte"><span className={`etiq etiq--${m.sorte === 'tournant' ? 'ivoire' : m.equipe === 200 ? 'rouge' : 'bleu'}`}>{m.sorte === 'tournant' ? 'Tournant' : 'Avance confirmée'}</span><h3>{m.titre}</h3><p>{m.phrase}</p></div>
      <div className="moment__faits">
        {m.dragons ? <div><small>Ses 4 dragons</small><span className="rang"><Logos liste={m.dragons} taille={34} /></span></div> : m.elimines.length > 0 ? <div><small>Éliminés</small><span className="rang"><Morts liste={m.elimines} rows={rows} dragon={dragon} taille={new Set(m.elimines.map((k) => k.victime)).size > 5 ? 28 : 34} /></span></div> : null}
        {m.suite.length > 0 ? <div><small>Ensuite</small><span className="rang"><Logos liste={m.suite} taille={34} /></span></div> : finit ? <div><small>Fin de partie</small><span className="rang"><b>Victoire {mmss(reste)} plus tard</b></span></div> : null}
      </div>
      <div className="moment__or"><MiniCourbe serie={compact.goldDiff} t={m.t} /><span><Qui v={m.avant} /><Fleche /><Qui v={m.apres} /></span><small>{m.retard ? `Retard comblé : ${abs(m.retard)} or` : 'écart d’or, 3 min plus tard'}</small></div>
    </article>
  );
}

export function MomentsDecisifs({ compact, clutch, liste, rows, dragon }: { compact: CompactTimeline; clutch: FaitClutch | null; liste: Moment[]; rows: GameRow[]; dragon: DataDragon }) {
  return (
    <section className="panneau" data-a>
      <h2>Moments décisifs</h2>
      <p>{compact.winner ? `Ce qui a fait tourner la partie, et ce qui a mis ${couleur(compact.winner)} à l’abri.` : 'Ce qui a fait tourner la partie.'}</p>
      {!compact.kills && <p className="faint">Les combats et multi-kills ne sont pas disponibles pour cette partie.</p>}
      {clutch || liste.length > 0 ? (
        <div className={`instants${clutch && liste.length ? '' : ' instants--seul'}`}>
          {clutch && <CarteClutch c={clutch} rows={rows} dragon={dragon} />}
          {liste.length > 0 && <div className="instants__liste">{liste.map((m) => <LigneMoment key={m.id} m={m} compact={compact} rows={rows} dragon={dragon} />)}</div>}
        </div>
      ) : <p className="muted">Aucun moment ne ressort nettement dans cette partie.</p>}
      <details className="regles"><summary>Comment ces moments sont choisis</summary>
        <p><b>Clutch</b> : un joueur fait au moins 3 kills d’affilée, ou dans un même combat, alors que son équipe est derrière en or, et l’écart se réduit d’au moins 400 or dans les 3 minutes. Sans retard à combler, la carte s’appelle « Fait d’armes ».</p>
        <p><b>Tournant</b> : la minute où l’équipe gagnante passe devant pour de bon, après avoir été menée.</p>
        <p><b>Avance confirmée</b> : un combat, un Nashor ou une âme pris par l’équipe gagnante alors qu’elle est déjà devant, et qui augmente encore son avance dans les 3 minutes.</p>
      </details>
    </section>
  );
}
