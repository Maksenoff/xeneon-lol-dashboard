import { useMemo, useState } from 'react';
import { BADGE_LABELS, MIN_BASELINE_GAMES, SCORE_FORMULA, badgesFor, scoreGames, scoreTier, type DataDragon, type GameRow } from '@xeneon/core';
import { EmptyState } from '../../components/EmptyState';
import { MatchRow, fileCourte, type Moyennes } from '../../components/MatchRow';
import { summarize } from '@xeneon/core';
import { pct } from '../../format';
import { labels } from '../../i18n/fr';
import { Illustration } from '../../ui/Illustration';
import { TIER_TEXT } from '../../ui/ScoreBadge';

const virgule = (n: number, d = 1) => n.toFixed(d).replace('.', ',');

export function BestTab({ rows, dragon, platform }: { rows: GameRow[]; dragon: DataDragon; platform: string }) {
  const [nb, setNb] = useState(10);
  const [formule, setFormule] = useState(false);
  const scored = useMemo(() => scoreGames(rows), [rows]);
  const moyennes = useMemo<Moyennes>(() => {
    const s = summarize(rows);
    return { kda: s.kda, csPerMin: s.csPerMin, damagePerMin: s.damagePerMin, visionPerMin: s.visionPerMin, killParticipation: s.killParticipation };
  }, [rows]);
  if (!scored) return <EmptyState icon="trophy" message={`${labels.best.notEnough} (${rows.filter((r) => !r.remake).length}/${MIN_BASELINE_GAMES})`} />;

  const top = [...scored].sort((a, b) => b.score - a.score).slice(0, 20);
  const [meilleure, ...suite] = top;
  if (!meilleure) return <EmptyState icon="trophy" message={labels.best.notEnough} />;
  const r = meilleure.row;
  const mins = Math.max(1, r.durationS / 60);
  const tier = scoreTier(meilleure.score);
  const badge = badgesFor(r)[0];
  const nom = dragon.championName(r.championId) ?? r.championName;
  const date = new Date(r.gameEnd).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });

  return (
    <div>
      <section className="meilleure" data-a>
        <div className="meilleure__image"><Illustration dragon={dragon} championId={r.championId} position="70% 20%" /></div>
        <div className="meilleure__texte">
          <span className="meilleure__sur">Ta meilleure partie</span>
          <h2 className="meilleure__nom">{nom}</h2>
          <p>{r.win ? 'Victoire' : 'Défaite'} en {fileCourte(r.queueId)}{r.position ? `, ${r.position === 'BOTTOM' ? 'ADC' : (labels.roles[r.position] ?? '').toLowerCase()}` : ''}, le {date}, {Math.round(mins)} min</p>
          <div className="meilleure__stats">
            <div className="meilleure__score"><strong className={tier === 'legend' ? 'or__score' : undefined}>{Math.floor(meilleure.score)}</strong><span>{TIER_TEXT[tier]}</span></div>
            <div><b>{r.kills} / <span className="loss-text">{r.deaths}</span> / {r.assists}</b><span>{virgule((r.kills + r.assists) / Math.max(1, r.deaths))} KDA</span></div>
            <div><b>{virgule(r.cs / mins)}</b><span>CS/min</span></div>
            <div><b>{virgule(r.damage / 1000)} k</b><span>dégâts</span></div>
            <div><b>{r.killParticipation === null ? '–' : `${pct(r.killParticipation)} %`}</b><span>des kills</span></div>
            {badge && <div className="meilleure__badge">{BADGE_LABELS[badge]}</div>}
          </div>
        </div>
      </section>

      <div className="best__titre" data-a>
        <h2 className="titre-bloc">Ton top 20</h2>
        <button type="button" className="btn-ghost" aria-expanded={formule} onClick={() => setFormule((f) => !f)}>{labels.best.formulaTitle}</button>
      </div>
      {formule && <p className="panneau best__formule">{SCORE_FORMULA}</p>}

      <ol className="best__liste">
        {suite.slice(0, nb - 1).map(({ row, score }, i) => (
          <li key={row.matchId} data-a={i < 10 ? '' : undefined}>
            <span className="best__rang">{i + 2}</span>
            <div className="grow"><MatchRow row={row} dragon={dragon} score={score} href={`/match/${platform}/${row.matchId}`} moyennes={moyennes} retard={i} /></div>
          </li>
        ))}
      </ol>
      {nb < top.length && <button type="button" className="plus" onClick={() => setNb((n) => Math.min(top.length, n + 10))}>Afficher les {Math.min(10, top.length - nb)} suivantes</button>}
    </div>
  );
}
