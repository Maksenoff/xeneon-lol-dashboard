import { useMemo, useState } from 'react';
import { KEY_POINT_RULES, type CompactTimeline, type DataDragon, type GameRow } from '@xeneon/core';
import { matchLabels as ML, partieLabels as L } from '../../i18n/fr';
import { IconeEvt } from './IconesEvenements';
import { analyser, mmss as hms, nomEquipe, type Decisif } from './evenements';
import { ItemIcon } from '../../ui/GameIcons';
import { Icon } from '../../ui/Icon';
import { Illustration } from '../../ui/Illustration';
import { Chronologie } from './Chronologie';
import { idJoueur, nombre } from './donnees';

const mmss = hms;
const signe = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${nombre(Math.abs(Math.round(n)))}`;
const TOUCHES = ['', 'A', 'Z', 'E', 'R'];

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


function CarteDecisive({ d }: { d: Decisif }) {
  return (
    <article className={`decisif decisif--${d.equipe === 200 ? 'r' : 'b'}`} data-a>
      <header>
        <IconeEvt type={d.type} detail={d.detail} equipe={d.equipe} n={d.n} taille={44} />
        <div><strong>{d.titre}</strong><span>{mmss(d.t)} · équipe {nomEquipe(d.equipe)}</span></div>
        <b className="decisif__gain">{d.gain > 0 ? `+${nombre(Math.round(d.gain))} or` : ''}</b>
      </header>
      {d.lignes.map((l, i) => <p key={i}>{l}</p>)}
      {d.garde && <span className="decisif__puce"><Icon name="check" size={13} />Avantage conservé jusqu'à la fin</span>}
    </article>
  );
}

const ICONES_EXTRA = { combat: 'swords', remontada: 'flame', vol: 'target', sang: 'skull', domination: 'trophy' } as const;

export function OngletDeroule({ compact, rows, dragon, chargement }: { compact: CompactTimeline | null; rows: GameRow[]; dragon: DataDragon; chargement: boolean }) {
  const [mode, setMode] = useState<'gold' | 'cs'>('gold');
  const [joueur, setJoueur] = useState(() => String(Math.max(1, rows.findIndex((r) => r.win) + 1)));
  const [formule, setFormule] = useState(false);
  const idx = Number(joueur) - 1;
  const sel = rows[idx];
  const build = compact?.builds[joueur];
  const trajets = useMemo(() => (build ? passages(build.items) : []), [build]);
  const analyse = useMemo(() => (compact ? analyser(compact, rows, (r) => dragon.championName(r.championId) ?? r.championName) : null), [compact, rows, dragon]);
  const priorite = useMemo(() => {
    if (!build) return '';
    const n = [1, 2, 3].map((s) => ({ s, n: build.skills.filter((x) => x === s).length, premier: build.skills.indexOf(s) }));
    return n.sort((a, b) => b.n - a.n || a.premier - b.premier).map((x) => TOUCHES[x.s]).join(' › ');
  }, [build]);

  if (chargement) return <div className="panneau" aria-busy="true"><p className="muted">{L.timelineLoading}</p></div>;
  if (!compact || !analyse) return <div className="panneau"><p className="muted">{L.timelineMissing}</p></div>;
  const serie = mode === 'gold' ? compact.goldDiff : compact.csDiff;
  const fin = compact.durationMs / 60_000;
  const { clutch, extras, decisifs, marqueurs } = analyse;
  const cl = clutch ? rows[clutch.joueur - 1] : undefined;

  return (
    <div className="deroule2">
      <section className="panneau" data-a>
        <header className="deroule__tete">
          <div><h2>{mode === 'gold' ? L.goldGap : L.csGap}</h2><p className="deroule__aide">Au-dessus de la ligne, l’équipe <b className="texte-win">bleue</b> est devant ; en dessous, la <b className="texte-loss">rouge</b>. Passe la souris sur une icône pour voir ce qui s’est passé : premier sang, multi-kills, combats, dragons, Nashor, inhibiteurs…</p></div>
          <div className="puces" role="group" aria-label={L.goldGap}>
            <button type="button" className="puce" aria-pressed={mode === 'gold'} onClick={() => setMode('gold')}>{ML.teamStats.gold}</button>
            <button type="button" className="puce" aria-pressed={mode === 'cs'} onClick={() => setMode('cs')}>CS</button>
          </div>
        </header>
        <Chronologie compact={compact} mode={mode} marqueurs={marqueurs} />
        {!compact.kills && <p className="xs faint">Les combats et multi-kills ne sont pas disponibles pour cette partie (timeline enregistrée avec une ancienne version).</p>}
        <Etapes serie={serie} fin={fin} unite={mode === 'gold' ? 'or' : 'CS'} />
      </section>

      {(clutch || extras.length > 0) && (
        <div className="clutchzone">
          {clutch && cl && (
            <section className={`clutch clutch--${clutch.equipe === 200 ? 'r' : 'b'}`} data-a>
              <span className="clutch__art"><Illustration dragon={dragon} championId={cl.championId} position="50% 15%" /></span>
              <div className="clutch__contenu">
                <span className="clutch__etiquette"><Icon name="bolt" size={14} />{clutch.vrai ? 'CLUTCH' : 'FAIT D’ARMES'}</span>
                <h2>{idJoueur(cl)}</h2>
                <p className="clutch__champ">{dragon.championName(cl.championId) ?? cl.championName} · équipe {nomEquipe(clutch.equipe)}</p>
                <p className="clutch__phrase">{clutch.titre} à {mmss(clutch.t)}{clutch.retard > 0 ? <> alors que son équipe était menée de <b>{nombre(Math.round(clutch.retard))} or</b></> : <> pour l’équipe {nomEquipe(clutch.equipe)}</>}.</p>
                <div className="clutch__chiffres">
                  <div><small>Écart avant</small><b className={clutch.avant >= 0 ? 'texte-win' : 'texte-loss'}>{signe(clutch.avant)}</b></div>
                  <Icon name="chevron" size={20} />
                  <div><small>3 min plus tard</small><b className={clutch.apres >= 0 ? 'texte-win' : 'texte-loss'}>{signe(clutch.apres)}</b></div>
                  <div className="clutch__sep" />
                  <div><small>{clutch.vrai ? 'Retournement' : 'Variation'}</small><b className="texte-or">{signe(clutch.apres - clutch.avant)} or</b></div>
                </div>
              </div>
            </section>
          )}
          {extras.length > 0 && (
            <div className="extras">
              {extras.slice(0, 3).map((x) => (
                <article key={x.id} className={`extra extra--${x.equipe === 200 ? 'r' : x.equipe === 100 ? 'b' : 'n'}`} data-a>
                  <span className="extra__medaille"><Icon name={ICONES_EXTRA[x.icone]} size={20} /></span>
                  <div><small>{x.titre}</small><b>{x.valeur}</b><p>{x.detail}</p></div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      <section className="panneau" data-a>
        <h2>Moments décisifs</h2>
        <p className="deroule__aide">Les évènements qui ont le plus fait pencher l’écart d’or en faveur de leur équipe, avec ce qui s’est passé ensuite.</p>
        {decisifs.length > 0 ? <div className="decisifs">{decisifs.map((d) => <CarteDecisive key={d.id} d={d} />)}</div> : <p className="muted">Aucun moment ne ressort nettement dans cette partie.</p>}
        <button type="button" className="lien-discret" onClick={() => setFormule((v) => !v)} aria-expanded={formule}>{L.howComputed}</button>
        {formule && (
          <ul className="formule__liste">
            <li>Multi-kill : au moins 3 éliminations du même joueur, chacune à moins de 10 secondes de la précédente.</li>
            <li>Combat : au moins 4 éliminations dans un enchaînement, chacune à moins de 15 secondes de la précédente. ACE : les 5 joueurs d’une équipe y sont éliminés.</li>
            <li>Moment décisif : parmi les multi-kills, combats, Nashor, âmes de dragon et le basculement de la partie, ceux qui font gagner le plus d’or d’écart à leur équipe dans les 3 minutes qui suivent (l’écart est relevé à la minute).</li>
            <li>Clutch : le multi-kill, ou le meilleur joueur d’un combat (3 kills ou plus), qui retourne le plus l’écart d’or alors que son équipe était menée.</li>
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
