import { useMemo, useState } from 'react';
import { groupSessions, queueLabel, type DataDragon, type GameRow } from '@xeneon/core';
import { EmptyState } from '../../components/EmptyState';
import { MatchRow } from '../../components/MatchRow';
import { VirtualList } from '../../components/VirtualList';
import { labels } from '../../i18n/fr';

type Item = { kind: 'header'; text: string } | { kind: 'game'; row: GameRow };

const ROW_HEIGHT = 64;
const LIST_HEIGHT = 560;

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

  const items = useMemo(() => {
    const filtered = rows.filter(
      (r) => (!queue || String(r.queueId) === queue) && (!champion || String(r.championId) === champion) && (!role || r.position === role),
    );
    const out: Item[] = [];
    const sessions = groupSessions(filtered).reverse();
    sessions.forEach((s, i) => {
      out.push({ kind: 'header', text: labels.overview.session(sessions.length - i, s.games.length, s.games.filter((g) => g.win).length) });
      for (const g of [...s.games].reverse()) out.push({ kind: 'game', row: g });
    });
    // Les remakes sortent des sessions : on les garde visibles en fin de liste.
    for (const r of filtered.filter((x) => x.remake)) out.push({ kind: 'game', row: r });
    return out;
  }, [rows, queue, champion, role]);

  if (rows.length === 0) return <EmptyState message={labels.overview.noHistory} />;

  return (
    <>
      <div className="row filters">
        <label className="field"><span className="field__label">{labels.overview.filterQueue}</span>
          <select value={queue} onChange={(e) => setQueue(e.target.value)}>
            <option value="">{labels.overview.all}</option>
            {queues.map((q) => <option key={q} value={q}>{queueLabel(q)}</option>)}
          </select>
        </label>
        <label className="field"><span className="field__label">{labels.overview.filterChampion}</span>
          <select value={champion} onChange={(e) => setChampion(e.target.value)}>
            <option value="">{labels.overview.all}</option>
            {champions.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
        <label className="field"><span className="field__label">{labels.overview.filterRole}</span>
          <select value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="">{labels.overview.all}</option>
            {Object.entries(labels.roles).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
      </div>
      {items.length === 0 ? (
        <EmptyState message={labels.overview.noGames} />
      ) : (
        <VirtualList
          items={items}
          itemHeight={ROW_HEIGHT}
          height={LIST_HEIGHT}
          render={(item) => (item.kind === 'header' ? <div className="session-header">{item.text}</div> : <MatchRow row={item.row} dragon={dragon} now={now} href={`/match/${platform}/${item.row.matchId}`} />)}
        />
      )}
    </>
  );
}
