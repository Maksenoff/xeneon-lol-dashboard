import { useMemo, useState } from 'react';
import { championStats, getTopMastery, type DataDragon, type GameRow, type Platform } from '@xeneon/core';
import { ChampionIcon } from '../../components/ChampionIcon';
import { EmptyState } from '../../components/EmptyState';
import { StatTile } from '../../components/StatTile';
import { oneDecimal, pct } from '../../format';
import { labels } from '../../i18n/fr';
import { riotClient } from '../../platform/services';
import { useAsync } from '../../useAsync';

type SortKey = 'games' | 'winrate' | 'kda' | 'csPerMin' | 'damagePerMin';

export function ChampionsTab({ rows, dragon, platform, puuid }: { rows: GameRow[]; dragon: DataDragon; platform: Platform; puuid: string }) {
  const [role, setRole] = useState('');
  const [sort, setSort] = useState<SortKey>('games');
  const [mastery] = useAsync(() => getTopMastery(riotClient, platform, puuid, 200).catch(() => []), [platform, puuid]);

  const points = useMemo(() => new Map(mastery.status === 'done' ? mastery.data.map((m) => [m.championId, m.championPoints]) : []), [mastery]);
  const stats = useMemo(() => championStats(rows, role || undefined).sort((a, b) => b[sort] - a[sort] || b.games - a.games), [rows, role, sort]);

  return (
    <>
      <div className="row filters">
        <label className="field"><span className="field__label">{labels.overview.filterRole}</span>
          <select value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="">{labels.overview.all}</option>
            {Object.entries(labels.roles).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
      </div>
      {stats.length === 0 ? (
        <EmptyState message={labels.champions.empty} />
      ) : (
        <div className="card table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th />
                {([['games', labels.champions.games], ['winrate', labels.champions.winrate], ['kda', labels.champions.kda], ['csPerMin', labels.champions.cs], ['damagePerMin', labels.champions.damage]] as Array<[SortKey, string]>).map(([k, l]) => (
                  <th key={k}><button className="link-button" onClick={() => setSort(k)} aria-pressed={sort === k}>{l}{sort === k ? ' ▾' : ''}</button></th>
                ))}
                <th>{labels.champions.kp}</th>
                <th>{labels.champions.mastery}</th>
              </tr>
            </thead>
            <tbody>
              {stats.map((c) => (
                <tr key={c.championId}>
                  <td className="table__champ"><ChampionIcon dragon={dragon} championId={c.championId} name={c.championName} /> {dragon.championName(c.championId) ?? c.championName}</td>
                  <td>{c.games}</td>
                  <td>{pct(c.winrate)} %</td>
                  <td>{oneDecimal(c.kda)}</td>
                  <td>{oneDecimal(c.csPerMin)}</td>
                  <td>{Math.round(c.damagePerMin)}</td>
                  <td>{c.killParticipation === null ? '–' : `${pct(c.killParticipation)} %`}</td>
                  <td>{points.has(c.championId) ? points.get(c.championId)!.toLocaleString('fr-FR') : '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="row"><StatTile label={labels.champions.games} value={String(stats.reduce((s, c) => s + c.games, 0))} /></div>
    </>
  );
}
