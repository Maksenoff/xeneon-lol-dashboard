import { useMemo } from 'react';
import { MIN_BASELINE_GAMES, SCORE_FORMULA, scoreGames, type DataDragon, type GameRow } from '@xeneon/core';
import { EmptyState } from '../../components/EmptyState';
import { MatchRow } from '../../components/MatchRow';
import { labels } from '../../i18n/fr';
import { Icon } from '../../ui/Icon';
import { ROW_H } from './OverviewTab';

export function BestTab({ rows, dragon, platform }: { rows: GameRow[]; dragon: DataDragon; platform: string }) {
  const scored = useMemo(() => scoreGames(rows), [rows]);
  const now = Date.now();
  if (!scored) return <EmptyState icon="trophy" message={`${labels.best.notEnough} (${rows.filter((r) => !r.remake).length}/${MIN_BASELINE_GAMES})`} />;
  const top = [...scored].sort((a, b) => b.score - a.score).slice(0, 20);
  return (
    <>
      <h2 className="section-title"><Icon name="trophy" size={18} />{labels.best.title}</h2>
      <details className="glass card card--tight formula">
        <summary>{labels.best.formulaTitle}</summary>
        <p className="muted small">{SCORE_FORMULA}</p>
      </details>
      <div className="stack" style={{ gap: 8 }}>
        {top.map(({ row, score }, i) => (
          <div key={row.matchId} className="reveal best-row" style={{ '--i': Math.min(i, 10), height: ROW_H } as React.CSSProperties}>
            <span className="best-row__rank">{i + 1}</span>
            <div className="grow" style={{ height: '100%' }}><MatchRow row={row} dragon={dragon} now={now} score={score} scoreHint={SCORE_FORMULA} href={`/match/${platform}/${row.matchId}`} /></div>
          </div>
        ))}
      </div>
    </>
  );
}
