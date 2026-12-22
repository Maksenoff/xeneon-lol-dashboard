import { useMemo, useState } from 'react';
import { groupSessions, queueLabel, scoreGames, SCORE_FORMULA, type DataDragon, type GameRow } from '@xeneon/core';
import { EmptyState } from '../../components/EmptyState';
import { MatchRow } from '../../components/MatchRow';
import { labels } from '../../i18n/fr';
import { Select } from '../../ui/Select';
import { VirtualList } from '../../ui/VirtualList';

type Item = { kind: 'header'; text: string; wins: number; games: number } | { kind: 'game'; row: GameRow };

export const ROW_H = 100;
const HEAD_H = 44;
const heightOf = (it: Item) => (it.kind === 'header' ? HEAD_H : ROW_H);

export function OverviewTab({ rows, dragon, platform }: { rows: GameRow[]; dragon: DataDragon; platform: string }) {
  const [queue, setQueue] = useState('');
  const [champion, setChampion] = useState('');
  const [role, setRole] = useState('');
  const now = Date.now();

  const queueOptions = useMemo(() => [{ value: '', label: labels.overview.all }, ...[...new Set(rows.map((r) => r.queueId))].map((q) => ({ value: String(q), label: queueLabel(q) }))], [rows]);
  const championOptions = useMemo(() => {
    const m = new Map(rows.map((r) => [r.championId, dragon.championName(r.championId) ?? r.championName] as const));
    return [
      { value: '', label: labels.overview.all },
      ...[...m.entries()].sort((a, b) => a[1].localeCompare(b[1])).map(([id, name]) => ({
        value: String(id),
        label: name,
        icon: dragon.imageUrls.champion(id) ? <img className="sel__img" src={dragon.imageUrls.champion(id)!} alt="" width={20} height={20} /> : undefined,
      })),
    ];
  }, [rows, dragon]);
  const roleOptions = useMemo(() => [{ value: '', label: labels.overview.all }, ...Object.entries(labels.roles).map(([value, label]) => ({ value, label }))], []);
  const scores = useMemo(() => new Map((scoreGames(rows) ?? []).map((s) => [s.row.matchId, s.score])), [rows]);

  const filtered = useMemo(
    () => rows.filter((r) => (!queue || String(r.queueId) === queue) && (!champion || String(r.championId) === champion) && (!role || r.position === role)),
    [rows, queue, champion, role],
  );
  const items = useMemo(() => {
    const out: Item[] = [];
    const sessions = groupSessions(filtered).reverse();
    sessions.forEach((s, i) => {
      const wins = s.games.filter((g) => g.win).length;
      out.push({ kind: 'header', text: labels.overview.session(sessions.length - i, s.games.length, wins), wins, games: s.games.length });
      for (const g of [...s.games].reverse()) out.push({ kind: 'game', row: g });
    });
    for (const r of filtered.filter((x) => x.remake)) out.push({ kind: 'game', row: r });
    return out;
  }, [filtered]);

  if (rows.length === 0) return <EmptyState icon="list" message={labels.overview.noHistory} />;
  const wins = filtered.filter((r) => r.win && !r.remake).length;
  const played = filtered.filter((r) => !r.remake).length;

  return (
    <>
      <div className="toolbar">
        <div className="filters">
          <label className="field"><span className="field__label">{labels.overview.filterQueue}</span><Select value={queue} options={queueOptions} onChange={setQueue} label={labels.overview.filterQueue} minWidth={200} /></label>
          <label className="field"><span className="field__label">{labels.overview.filterChampion}</span><Select value={champion} options={championOptions} onChange={setChampion} label={labels.overview.filterChampion} minWidth={220} /></label>
          <label className="field"><span className="field__label">{labels.overview.filterRole}</span><Select value={role} options={roleOptions} onChange={setRole} label={labels.overview.filterRole} minWidth={160} /></label>
        </div>
        <div className="toolbar__count"><strong>{played}</strong> parties · <span className="win-text">{wins} V</span> · <span className="loss-text">{played - wins} D</span></div>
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
