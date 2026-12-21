import { Link } from 'wouter';
import { BADGE_LABELS, badgesFor, queueLabel, type DataDragon, type GameRow } from '@xeneon/core';
import { formatDuration, formatKda, oneDecimal, timeAgo } from '../format';
import { labels } from '../i18n/fr';
import { ChampionIcon } from './ChampionIcon';

export function MatchRow({ row, dragon, now, score, href }: { row: GameRow; dragon: DataDragon; now: number; score?: number; href?: string }) {
  const outcome = row.remake ? 'remake' : row.win ? 'win' : 'loss';
  const items = row.items.slice(0, 6);
  const body = (
    <div className={`match-row match-row--${outcome}`}>
      <ChampionIcon dragon={dragon} championId={row.championId} name={dragon.championName(row.championId) ?? row.championName} />
      <div className="match-row__main">
        <div>
          <strong>{row.remake ? labels.overview.remake : row.win ? labels.overview.win : labels.overview.loss}</strong>
          <span className="muted small"> · {queueLabel(row.queueId)} · {timeAgo(row.gameEnd, now)}</span>
        </div>
        <div className="muted small">
          {row.kills}/{row.deaths}/{row.assists} ({formatKda(row.kills, row.deaths, row.assists)}) · {oneDecimal(row.cs / Math.max(1, row.durationS / 60))} CS/min · {formatDuration(row.durationS)}
        </div>
      </div>
      <div className="match-row__badges">
        {badgesFor(row).map((b) => (
          <span key={b} className="chip">{BADGE_LABELS[b]}</span>
        ))}
        {score !== undefined && <span className="chip chip--score">{Math.round(score)}</span>}
      </div>
      <div className="match-row__items" aria-hidden>
        {items.map((id, i) => {
          const url = dragon.imageUrls.item(id);
          return url ? <img key={i} className="item-icon" src={url} alt="" loading="lazy" width={24} height={24} /> : <div key={i} className="item-icon" />;
        })}
      </div>
    </div>
  );
  return href ? <Link className="match-row__link" to={href}>{body}</Link> : body;
}
