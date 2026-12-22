import { useMemo, useState } from 'react';
import { championStats, getTopMastery, type DataDragon, type GameRow, type Platform } from '@xeneon/core';
import { EmptyState } from '../../components/EmptyState';
import { oneDecimal, pct } from '../../format';
import { labels } from '../../i18n/fr';
import { riotClient } from '../../platform/services';
import { useAsync } from '../../useAsync';
import { ChampionIcon } from '../../ui/GameIcons';
import { Icon } from '../../ui/Icon';
import { Tooltip } from '../../ui/Tooltip';

type SortKey = 'games' | 'winrate' | 'kda' | 'csPerMin' | 'damagePerMin';
const COLS: Array<[SortKey, string]> = [['games', labels.champions.games], ['winrate', labels.champions.winrate], ['kda', labels.champions.kda], ['csPerMin', labels.champions.cs], ['damagePerMin', labels.champions.damage]];

export function ChampionsTab({ rows, dragon, platform, puuid }: { rows: GameRow[]; dragon: DataDragon; platform: Platform; puuid: string }) {
  const [role, setRole] = useState('');
  const [sort, setSort] = useState<SortKey>('games');
  const [mastery] = useAsync(() => getTopMastery(riotClient, platform, puuid, 200).catch(() => []), [platform, puuid]);

  const byId = useMemo(() => new Map(mastery.status === 'done' ? mastery.data.map((m) => [m.championId, m]) : []), [mastery]);
  const stats = useMemo(() => championStats(rows, role || undefined).sort((a, b) => b[sort] - a[sort] || b.games - a.games), [rows, role, sort]);
  const maxGames = Math.max(1, ...stats.map((c) => c.games));

  return (
    <>
      <div className="filters">
        <label className="field"><span className="field__label">{labels.overview.filterRole}</span>
          <select className="select" value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="">{labels.overview.all}</option>
            {Object.entries(labels.roles).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
      </div>
      {stats.length === 0 ? (
        <EmptyState icon="users" message={labels.champions.empty} />
      ) : (
        <div className="glass table-card">
          <div className="table-scroll">
            <table className="table">
              <thead>
                <tr>
                  <th>Champion</th>
                  {COLS.map(([k, l]) => (
                    <th key={k} className="num"><button className={`link-btn th-sort${sort === k ? ' th-sort--on' : ''}`} onClick={() => setSort(k)} aria-pressed={sort === k}>{l}{sort === k && <Icon name="chevron" size={11} style={{ transform: 'rotate(90deg)' }} />}</button></th>
                  ))}
                  <th className="num">{labels.champions.kp}</th>
                  <th className="num">{labels.champions.mastery}</th>
                </tr>
              </thead>
              <tbody>
                {stats.map((c, i) => {
                  const m = byId.get(c.championId);
                  return (
                    <tr key={c.championId} className="reveal" style={{ '--i': Math.min(i, 12) } as React.CSSProperties}>
                      <td>
                        <div className="champ-cell">
                          <ChampionIcon dragon={dragon} championId={c.championId} name={c.championName} size={38} />
                          <strong>{dragon.championName(c.championId) ?? c.championName}</strong>
                        </div>
                      </td>
                      <td className="num"><div>{c.games}</div><div className="mini-bar"><span style={{ width: `${(c.games / maxGames) * 100}%` }} /></div></td>
                      <td className={`num ${c.winrate >= 0.5 ? 'win-text' : 'loss-text'}`}>{pct(c.winrate)} %</td>
                      <td className="num">{oneDecimal(c.kda)}</td>
                      <td className="num">{oneDecimal(c.csPerMin)}</td>
                      <td className="num">{Math.round(c.damagePerMin)}</td>
                      <td className="num">{c.killParticipation === null ? '–' : `${pct(c.killParticipation)} %`}</td>
                      <td className="num">
                        {m ? (
                          <Tooltip content={`Niveau de maîtrise ${m.championLevel}`}><span className="chip chip--gold">M{m.championLevel} · {m.championPoints.toLocaleString('fr-FR')}</span></Tooltip>
                        ) : '–'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
}
