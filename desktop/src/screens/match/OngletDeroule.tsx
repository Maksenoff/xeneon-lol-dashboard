import { useMemo, useState } from 'react';
import { KEY_POINT_RULES, type CompactTimeline, type DataDragon, type GameRow, type KeyPoint, type ObjectiveEvent } from '@xeneon/core';
import { LineChart } from '../../components/LineChart';
import { formatDuration } from '../../format';
import { matchLabels as ML, partieLabels as L } from '../../i18n/fr';
import { ItemIcon } from '../../ui/GameIcons';
import { Icon } from '../../ui/Icon';
import { Select } from '../../ui/Select';
import { Tooltip } from '../../ui/Tooltip';
import { abscisses, idJoueur, nombre } from './donnees';

const mmss = (ms: number) => formatDuration(ms / 1000);
const signe = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${nombre(Math.abs(Math.round(n)))}`;
const equipe = (id: number | undefined) => (id === 200 ? L.red : L.blue);
const GLYPHE: Record<ObjectiveEvent['kind'], string> = { dragon: 'D', herald: 'H', baron: 'N', grubs: 'L', tower: 'T', inhibitor: 'I' };
const ICONE = { first_blood: 'skull', max_lead: 'coin', turning_point: 'flame', baron: 'bolt', soul: 'sparkle', first_inhibitor: 'shield' } as const;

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

export function OngletDeroule({ compact, rows, dragon, chargement }: { compact: CompactTimeline | null; rows: GameRow[]; dragon: DataDragon; chargement: boolean }) {
  const [mode, setMode] = useState<'gold' | 'cs'>('gold');
  const [joueur, setJoueur] = useState('1');
  const serie = compact ? (mode === 'gold' ? compact.goldDiff : compact.csDiff) : [];
  const xs = useMemo(() => (compact ? abscisses(serie.length, compact.durationMs) : []), [compact, serie.length]);
  if (chargement) return <div className="panneau" aria-busy="true"><p className="muted">{L.timelineLoading}</p></div>;
  if (!compact) return <div className="panneau"><p className="muted">{L.timelineMissing}</p></div>;

  const points = serie.map((y, i) => ({ x: xs[i]!, y }));
  const max = Math.max(compact.durationMs, 1);
  const objs = compact.objectives.filter((o) => o.kind !== 'tower');
  const build = compact.builds[joueur];
  const options = rows.map((r, i) => ({
    value: String(i + 1),
    label: `${idJoueur(r)}, ${dragon.championName(r.championId) ?? r.championName}`,
    icon: dragon.imageUrls.champion(r.championId) ? <img className="sel__img" src={dragon.imageUrls.champion(r.championId)!} alt="" width={20} height={20} /> : undefined,
  }));
  const unite = mode === 'gold' ? ML.teamStats.gold.toLowerCase() : 'CS';

  return (
    <div className="deroule">
      <div className="deroule__haut">
      <section className="panneau" data-a>
        <header className="deroule__tete">
          <h2>{mode === 'gold' ? L.goldGap : L.csGap}</h2>
          <div className="puces" role="group" aria-label={L.goldGap}>
            <button type="button" className={`puce${mode === 'gold' ? ' puce--on' : ''}`} aria-pressed={mode === 'gold'} onClick={() => setMode('gold')}>{ML.teamStats.gold}</button>
            <button type="button" className={`puce${mode === 'cs' ? ' puce--on' : ''}`} aria-pressed={mode === 'cs'} onClick={() => setMode('cs')}>CS</button>
          </div>
        </header>
        <p className="deroule__aide">Chaque point de la courbe est l’écart entre les deux équipes à cette minute. Quand elle est <b className="texte-win">au-dessus de la ligne pointillée, l’équipe bleue est devant</b> ; <b className="texte-loss">en dessous, c’est la rouge</b>. Survole la courbe pour lire la valeur.</p>
        <LineChart lisse zeroLine points={points}  height={250} yLabel={signe} xFormat={(x) => `${Math.round(x)} min`} tipFormat={(p) => `${mmss(p.x * 60_000)}, ${signe(p.y)} ${unite}`} />
        <div className="lignes-obj" aria-label={ML.objectives}>
          {[100, 200].map((id) => (
            <div key={id} className="lignes-obj__ligne">
              <span className={`lignes-obj__nom lignes-obj__nom--${id === 100 ? 'bleu' : 'rouge'}`}>{id === 100 ? L.blue : L.red}</span>
              <span className="lignes-obj__piste">
                {objs.filter((o) => o.teamId === id).map((o, i) => (
                  <Tooltip key={i} focusable={false} delay={80} content={`${mmss(o.t)}, ${ML.objectiveKinds[o.kind]}, ${equipe(o.teamId)}`}>
                    <span className={`marque marque--${id}`} style={{ left: `${(Math.min(o.t, max) / max) * 100}%` }}>{GLYPHE[o.kind]}</span>
                  </Tooltip>
                ))}
              </span>
            </div>
          ))}
        </div>
        <p className="xs faint">{L.objectivesLegend}</p>
      </section>

      <section className="panneau" data-a>
        <h2>{L.keyPoints}</h2>
        <p className="deroule__aide">Les moments qui ont fait basculer la partie, dans l’ordre.</p>
        <ol className="points">
          {compact.keyPoints.map((k, i) => (
            <li key={i}><span className="points__icone"><Icon name={ICONE[k.id]} size={15} /></span><strong>{mmss(k.t)}</strong><span>{texte(k, rows, compact)}</span></li>
          ))}
        </ol>
        <details className="formule">
          <summary>{L.howComputed}</summary>
          <ul>
            {Object.entries(KEY_POINT_RULES).map(([id, regle]) => <li key={id}>{regle}</li>)}
            <li>Remontada : l’équipe gagnante a été menée d’au moins 3 000 or à un moment de la partie.</li>
          </ul>
        </details>
      </section>
      </div>

      <section className="panneau" data-a>
        <header className="deroule__tete"><h2>{L.itemsSkills}</h2><Select value={joueur} options={options} onChange={setJoueur} label={L.itemsSkills} minWidth={320} /></header>
        <p className="deroule__aide">Choisis un joueur : la grille montre l’ordre dans lequel il a monté ses compétences (le chiffre est le niveau), puis ses achats avec l’heure.</p>
        {build ? (
          <>
            <div className="comp">
              {[1, 2, 3, 4].map((slot) => (
                <div key={slot} className="comp__ligne">
                  <span className={`comp__touche skill--${slot}`}>{ML.skillSlots[slot]}</span>
                  {Array.from({ length: 18 }, (_, n) => <span key={n} className={`comp__case${build.skills[n] === slot ? ' comp__case--on' : ''}`}>{build.skills[n] === slot ? n + 1 : ''}</span>)}
                </div>
              ))}
            </div>
            <p className="xs faint">{L.levelNote}</p>
            <div className="achats">
              {build.items.map((it, i) => <div key={i} className="achat"><ItemIcon dragon={dragon} itemId={it.itemId} size={40} /><span className="xs faint">{mmss(it.t)}</span></div>)}
            </div>
          </>
        ) : <p className="muted">{ML.timelineUnavailable}</p>}
      </section>
    </div>
  );
}
