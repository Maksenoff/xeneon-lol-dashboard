import { useMemo } from 'react';
import { MIN_BASELINE_GAMES, SCORE_FORMULA, scoreGames, type DataDragon, type GameRow } from '@xeneon/core';
import { EmptyState } from '../../components/EmptyState';
import { MatchRow } from '../../components/MatchRow';
import { labels } from '../../i18n/fr';

export function BestTab({ rows, dragon, platform }: { rows: GameRow[]; dragon: DataDragon; platform: string }) {
  const scored = useMemo(() => scoreGames(rows), [rows]);
  const now = Date.now();
  if (!scored) return <EmptyState message={`${labels.best.notEnough} (${rows.filter((r) => !r.remake).length}/${MIN_BASELINE_GAMES})`} />;
  const top = [...scored].sort((a, b) => b.score - a.score).slice(0, 20);
  return (
    <>
      <h2 title={SCORE_FORMULA}>{labels.best.title}</h2>
      <details className="card">
        <summary>{labels.best.formulaTitle}</summary>
        <p className="muted">{SCORE_FORMULA}</p>
      </details>
      <div className="list">
        {top.map(({ row, score }) => (
          <div key={row.matchId} className="list__item" title={SCORE_FORMULA}>
            <MatchRow row={row} dragon={dragon} now={now} score={score} href={`/match/${platform}/${row.matchId}`} />
          </div>
        ))}
      </div>
    </>
  );
}
