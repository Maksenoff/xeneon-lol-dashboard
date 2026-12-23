import { useMemo, useState } from 'react';
import { KEY_POINT_RULES, type CompactTimeline, type DataDragon, type GameRow, type KeyPoint } from '@xeneon/core';
import { formatDuration } from '../../format';
import { matchLabels as ML, partieLabels as L } from '../../i18n/fr';
import { ItemIcon } from '../../ui/GameIcons';
import { Icon } from '../../ui/Icon';
import { Illustration } from '../../ui/Illustration';
import { Chronologie } from './Chronologie';
import { idJoueur, nombre } from './donnees';

const mmss = (ms: number) => formatDuration(ms / 1000);
const signe = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${nombre(Math.abs(Math.round(n)))}`;
const equipe = (id: number | undefined) => (id === 200 ? L.red : L.blue);
const ICONE = { first_blood: 'skull', max_lead: 'coin', turning_point: 'flame', baron: 'bolt', soul: 'sparkle', first_inhibitor: 'shield' } as const;
const TOUCHES = ['', 'A', 'Z', 'E', 'R'];

function texte(k: KeyPoint, rows: GameRow[], c: CompactTimeline): string {
  const qui = (pid?: number) => (pid ? idJoueur(rows[pid - 1]) : '');
  const kp = ML.keyPoint;
  switch (k.id) {
    case 'first_blood': return kp.first_blood(qui(k.killer));
    case 'max_lead': return kp.max_lead(equipe(k.teamId), Math.round(k.gold ?? 0));
    case 'turning_point': return kp.turning_point(equipe(k.teamId), Math.round(k.gold ?? c.winnerMaxDeficit));
    case 'baron': return kp.baron(equipe(k.teamId));
    case 'soul': return kp.soul(equipe(k.teamId));
    case 'first_inhibitor': return kp.first_inhibitor(equipe(k.teamId));
  }
}

/** Écart relevé à intervalles réguliers : qui était devant, et de combien. */
function Etapes({ serie, fin, unite }: { serie: number[]; fin: number; unite: string }) {
  const jalons = [5, 10, 15, 20, 25, 30, 35, 40].filter((m) => m < fin - 0.5 && serie[m] !== undefined);
  const items = [...jalons.map((m) => ({ nom: `À ${m} min`, v: serie[m]! })), { nom: 'Fin de partie', v: serie[serie.length - 1]! }];
  return (
    <div className="etapes">
      {items.map((e) => (
        <div key={e.nom} className={`etape${e.v > 0 ? ' etape--b' : e.v < 0 ? ' etape--r' : ''}`}>
          <small>{e.nom}</small>
          <b>{signe(Math.abs(e.v)) === '0' ? '0' : `${e.v >= 0 ? '+' : '−'}${nombre(Math.abs(Math.round(e.v)))}`}</b>
          <span>{e.v === 0 ? 'Égalité' : `${e.v > 0 ? L.blue : L.red} devant`}<em> · {unite}</em></span>
        </div>
      ))}
    </div>
  );
}

/** Achats regroupés par passage en boutique (moins d'une minute d'écart). */
function passages(items: Array<{ t: number; itemId: number }>) {
  const out: Array<{ t: number; ids: number[] }> = [];
  for (const it of items) {
    const dernier = out.at(-1);
    if (dernier && it.t - dernier.t < 60_000) dernier.ids.push(it.itemId);
    else out.push({ t: it.t, ids: [it.itemId] });
  }
  return out;
}

export function OngletDeroule({ compact, rows, dragon, chargement }: { compact: CompactTimeline | null; rows: GameRow[]; dragon: DataDragon; chargement: boolean }) {
  const [mode, setMode] = useState<'gold' | 'cs'>('gold');
  const [joueur, setJoueur] = useState(() => String(Math.max(1, rows.findIndex((r) => r.win) + 1)));
  const [formule, setFormule] = useState(false);
  const idx = Number(joueur) - 1;
  const sel = rows[idx];
  const build = compact?.builds[joueur];
  const trajets = useMemo(() => (build ? passages(build.items) : []), [build]);
  const priorite = useMemo(() => {
    if (!build) return '';
    const n = [1, 2, 3].map((s) => ({ s, n: build.skills.filter((x) => x === s).length, premier: build.skills.indexOf(s) }));
    return n.sort((a, b) => b.n - a.n || a.premier - b.premier).map((x) => TOUCHES[x.s]).join(' › ');
  }, [build]);

  if (chargement) return <div className="panneau" aria-busy="true"><p className="muted">{L.timelineLoading}</p></div>;
  if (!compact) return <div className="panneau"><p className="muted">{L.timelineMissing}</p></div>;
  const serie = mode === 'gold' ? compact.goldDiff : compact.csDiff;
  const fin = compact.durationMs / 60_000;

  return (
    <div className="deroule2">
      <section className="panneau" data-a>
        <header className="deroule__tete">
          <div><h2>{mode === 'gold' ? L.goldGap : L.csGap}</h2><p className="deroule__aide">Au-dessus de la ligne, l’équipe <b className="texte-win">bleue</b> est devant ; en dessous, la <b className="texte-loss">rouge</b>. Les numéros dorés renvoient aux points clés ci-dessous.</p></div>
          <div className="puces" role="group" aria-label={L.goldGap}>
            <button type="button" className="puce" aria-pressed={mode === 'gold'} onClick={() => setMode('gold')}>{ML.teamStats.gold}</button>
            <button type="button" className="puce" aria-pressed={mode === 'cs'} onClick={() => setMode('cs')}>CS</button>
          </div>
        </header>
        <Chronologie compact={compact} mode={mode} points={compact.keyPoints} />
        <Etapes serie={serie} fin={fin} unite={mode === 'gold' ? 'or' : 'CS'} />
      </section>

      <section className="panneau" data-a>
        <h2>{L.keyPoints}</h2>
        <ol className="moments">
          {compact.keyPoints.map((k, i) => (
            <li key={i}>
              <span className="moments__num">{i + 1}</span>
              <span className="moments__icone"><Icon name={ICONE[k.id]} size={16} /></span>
              <strong>{mmss(k.t)}</strong>
              <span>{texte(k, rows, compact)}</span>
            </li>
          ))}
        </ol>
        <button type="button" className="lien-discret" onClick={() => setFormule((v) => !v)} aria-expanded={formule}>{L.howComputed}</button>
        {formule && (
          <ul className="formule__liste">
            {Object.entries(KEY_POINT_RULES).map(([id, regle]) => <li key={id}>{regle}</li>)}
            <li>Remontada : l’équipe gagnante a été menée d’au moins 3 000 or à un moment de la partie.</li>
          </ul>
        )}
      </section>

      <section className="panneau profilj" data-a>
        <h2>{L.itemsSkills}</h2>
        <p className="deroule__aide">Choisis un joueur pour voir ses compétences et ses achats.</p>
        <div className="choix10" role="tablist" aria-label="Joueur">
          {rows.map((r, i) => {
            const url = dragon.imageUrls.champion(r.championId);
            return (
              <button key={r.puuid} type="button" role="tab" aria-selected={joueur === String(i + 1)} className={`choix10__j choix10__j--${r.teamId === 100 ? 'b' : 'r'}`} onClick={() => setJoueur(String(i + 1))} title={`${idJoueur(r)}, ${dragon.championName(r.championId) ?? r.championName}`}>
                {url ? <img src={url} alt="" width={46} height={46} draggable={false} /> : <span className="gi gi--empty" style={{ width: 46, height: 46 }} />}
              </button>
            );
          })}
        </div>
        {sel && (
          <div className="joueurcarte">
            <span className="joueurcarte__art"><Illustration dragon={dragon} championId={sel.championId} position="50% 18%" /></span>
            <div className="joueurcarte__texte">
              <strong>{idJoueur(sel)}</strong>
              <span>{dragon.championName(sel.championId) ?? sel.championName} · {sel.kills}/{sel.deaths}/{sel.assists}</span>
            </div>
            <div className="joueurcarte__final"><small>Objets en fin de partie</small><div>{sel.items.slice(0, 6).map((id, i) => <ItemIcon key={i} dragon={dragon} itemId={id} size={34} />)}<ItemIcon dragon={dragon} itemId={sel.items[6] ?? 0} size={34} /></div></div>
          </div>
        )}
        {build ? (
          <div className="joueurdet">
            <div className="comp2">
              <div className="comp2__tete"><h3>Compétences</h3>{priorite && <span>Ordre de priorité : <b>{priorite}</b></span>}</div>
              {[1, 2, 3, 4].map((slot) => (
                <div key={slot} className="comp2__ligne">
                  <span className={`comp2__touche comp2__touche--${slot}`}>{TOUCHES[slot]}</span>
                  <span className="comp2__cases">{Array.from({ length: 18 }, (_, n) => <span key={n} className={`comp2__case${build.skills[n] === slot ? ' comp2__case--on' : ''}`}>{build.skills[n] === slot ? n + 1 : ''}</span>)}</span>
                </div>
              ))}
              <p className="xs faint">Le numéro est le niveau auquel la compétence a été montée.</p>
            </div>
            <div className="achats2">
              <div className="comp2__tete"><h3>Passages en boutique</h3><span>{build.items.length} achats</span></div>
              <ol className="trajet">
                {trajets.map((p, i) => (
                  <li key={i} className="trajet__etape">
                    <span className="trajet__heure">{mmss(p.t)}</span>
                    <span className="trajet__icones">{p.ids.map((id, k) => <ItemIcon key={k} dragon={dragon} itemId={id} size={36} />)}</span>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        ) : <p className="muted">{ML.timelineUnavailable}</p>}
      </section>
    </div>
  );
}
