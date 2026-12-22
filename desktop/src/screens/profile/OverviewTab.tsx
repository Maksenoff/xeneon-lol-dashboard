import { useMemo, useState } from 'react';
import { groupSessions, queueLabel, scoreGames, SCORE_FORMULA, type DataDragon, type GameRow } from '@xeneon/core';
import { EmptyState } from '../../components/EmptyState';
import { MatchRow } from '../../components/MatchRow';
import { labels } from '../../i18n/fr';
import { VirtualList } from '../../ui/VirtualList';

type Item = { kind: 'header'; text: string; wins: number; games: number } | { kind: 'game'; row: GameRow };

const ROW_H = 84;
const HEAD_H = 38;
const heightOf = (it: Item) => (it.kind === 'header' ? HEAD_H : ROW_H);

export function OverviewTab({ rows, dragon, platform }: { rows: GameRow[]; dragon: DataDragon; platform: string }) {
  const [queue, setQueue] = useState('');
  const [champion, setChampion] = useState('');
  const [role, setRole] = useState('');
  const now = Date.now();

  const queues = useMemo(() => [...new Set(rows.map((r) => r.queueId))], [rows]);
  const champions = useMemo(
    () => [...new Map(rows.map((r) => [r.championId, dragon.championName(r.championId) ?? r.championName])).entries()].sort((a, b) => a[1].localeCompare(b[1])),
    [rows, dragon],
  );
  const scores = useMemo(() => new Map((scoreGames(rows) ?? []).map((s) => [s.row.matchId, s.score])), [rows]);

  const items = useMemo(() => {
    const filtered = rows.filter((r) => (!queue || String(r.queueId) === queue) && (!champion || String(r.championId) === champion) && (!role || r.position === role));
    const out: Item[] = [];
    const sessions = groupSessions(filtered).reverse();
    sessions.forEach((s, i) => {
      const wins = s.games.filter((g) => g.win).length;
      out.push({ kind: 'header', text: labels.overview.session(sessions.length - i, s.games.length, wins), wins, games: s.games.length });
      for (const g of [...s.games].reverse()) out.push({ kind: 'game', row: g });
    });
    for (const r of filtered.filter((x) => x.remake)) out.push({ kind: 'game', row: r });
    return out;
  }, [rows, queue, champion, role]);

  if (rows.length === 0) return <EmptyState icon="list" message={labels.overview.noHistory} />;

  return (
    <>
      <div className="filters">
        <label className="field"><span className="field__label">{labels.overview.filterQueue}</span>
          <select className="select" value={queue} onChange={(e) => setQueue(e.target.value)}>
            <option value="">{labels.overview.all}</option>
            {queues.map((q) => <option key={q} value={q}>{queueLabel(q)}</option>)}
          </select>
        </label>
        <label className="field"><span className="field__label">{labels.overview.filterChampion}</span>
          <select className="select" value={champion} onChange={(e) => setChampion(e.target.value)}>
            <option value="">{labels.overview.all}</option>
            {champions.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
        <label className="field"><span className="field__label">{labels.overview.filterRole}</span>
          <select className="select" value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="">{labels.overview.all}</option>
            {Object.entries(labels.roles).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
      </div>
      {items.length === 0 ? (
        <EmptyState icon="search" message={labels.overview.noGames} />
      ) : (
        <VirtualList
          items={items}
          heightOf={heightOf}
          gap={8}
          getKey={(it) => (it.kind === 'header' ? `h-${it.text}` : it.row.matchId)}
          render={(item) =>
            item.kind === 'header' ? (
              <div className="session-header">
                <span>{item.text}</span>
                <span className="session-header__bar"><span style={{ width: `${(item.wins / Math.max(1, item.games)) * 100}%` }} /></span>
              </div>
            ) : (
              <MatchRow row={item.row} dragon={dragon} now={now} score={scores.get(item.row.matchId)} scoreHint={SCORE_FORMULA} href={`/match/${platform}/${item.row.matchId}`} />
            )
          }
        />
      )}
    </>
  );
}
