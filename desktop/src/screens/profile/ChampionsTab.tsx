import { useMemo, useState } from 'react';
import { championStats, getTopMastery, type ChampionStats, type DataDragon, type GameRow, type Platform } from '@xeneon/core';
import { EmptyState } from '../../components/EmptyState';
import { formatPts, oneDecimal, pct, timeAgo } from '../../format';
import { labels } from '../../i18n/fr';
import { riotClient } from '../../platform/services';
import { useAsync } from '../../useAsync';
import { ChampionIcon } from '../../ui/GameIcons';
import { Icon } from '../../ui/Icon';
import { MasteryBadge } from '../../ui/MasteryBadge';
import { RoleIcon } from '../../ui/RoleIcon';
import { Select } from '../../ui/Select';
import { Tooltip } from '../../ui/Tooltip';

type SortKey = 'games' | 'winrate' | 'kda' | 'csPerMin' | 'goldPerMin' | 'damagePerMin' | 'visionPerMin' | 'lastPlayed';
const COLS: Array<[SortKey, string]> = [
  ['games', 'Parties'], ['winrate', 'Winrate'], ['kda', 'KDA'], ['csPerMin', 'CS/min'], ['goldPerMin', 'Or/min'], ['damagePerMin', 'Dégâts/min'], ['visionPerMin', 'Vision/min'], ['lastPlayed', 'Dernière'],
];

function Podium({ list, dragon, mastery, now }: { list: ChampionStats[]; dragon: DataDragon; mastery: Map<number, { championLevel: number; championPoints: number }>; now: number }) {
  return (
    <div className="podium">
      {list.slice(0, 3).map((c, i) => {
        const key = dragon.champion(c.championId)?.key;
        const art = key ? dragon.imageUrls.loading(key, 0) : null;
        const m = mastery.get(c.championId);
        return (
          <article key={c.championId} className="glass podium__card interactive reveal" style={{ '--i': i } as React.CSSProperties}>
            {art && <div className="podium__art" style={{ backgroundImage: `url(${art})` }} aria-hidden />}
            <div className="podium__veil" aria-hidden />
            <span className="podium__rank">{i + 1}</span>
            <div className="podium__body">
              <div className="row" style={{ gap: 10, flexWrap: 'nowrap' }}>
                <ChampionIcon dragon={dragon} championId={c.championId} name={c.championName} size={52} />
                <div className="grow">
                  <h3 className="podium__name">{dragon.championName(c.championId) ?? c.championName}</h3>
                  <div className="xs muted row" style={{ gap: 6 }}>{c.mainRole && <><RoleIcon role={c.mainRole} size={14} />{labels.roles[c.mainRole]}</>}<span>· {timeAgo(c.lastPlayed, now)}</span></div>
                </div>
                {m && <MasteryBadge level={m.championLevel} points={m.championPoints} size={44} />}
              </div>
              <div className="podium__stats">
                <div><b>{c.games}</b><span>parties</span></div>
                <div><b className={c.winrate >= 0.5 ? 'win-text' : 'loss-text'}>{pct(c.winrate)} %</b><span>winrate</span></div>
                <div><b>{oneDecimal(c.kda)}</b><span>KDA</span></div>
                <div><b>{m ? formatPts(m.championPoints) : '–'}</b><span>points</span></div>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}

export function ChampionsTab({ rows, dragon, platform, puuid }: { rows: GameRow[]; dragon: DataDragon; platform: Platform; puuid: string }) {
  const [role, setRole] = useState('');
  const [sort, setSort] = useState<SortKey>('games');
  const [mastery] = useAsync(() => getTopMastery(riotClient, platform, puuid, 300).catch(() => []), [platform, puuid]);
  const now = Date.now();

  const byId = useMemo(() => new Map(mastery.status === 'done' ? mastery.data.map((m) => [m.championId, m]) : []), [mastery]);
  const all = useMemo(() => championStats(rows, role || undefined), [rows, role]);
  const stats = useMemo(() => [...all].sort((a, b) => b[sort] - a[sort] || b.games - a.games), [all, sort]);
  const maxGames = Math.max(1, ...stats.map((c) => c.games));
  const roleOptions = useMemo(() => [{ value: '', label: labels.overview.all }, ...Object.entries(labels.roles).map(([value, label]) => ({ value, label }))], []);

  return (
    <>
      <div className="toolbar">
        <div className="filters"><label className="field"><span className="field__label">{labels.overview.filterRole}</span><Select value={role} options={roleOptions} onChange={setRole} label={labels.overview.filterRole} minWidth={160} /></label></div>
        <div className="toolbar__count"><strong>{all.length}</strong> champions joués</div>
      </div>
      {stats.length === 0 ? (
        <EmptyState icon="users" message={labels.champions.empty} />
      ) : (
        <>
          <Podium list={[...all].sort((a, b) => b.games - a.games)} dragon={dragon} mastery={byId} now={now} />
          <div className="glass table-card">
            <div className="table-scroll">
              <table className="table table--champs">
                <thead>
                  <tr>
                    <th>Champion</th>
                    {COLS.slice(0, 2).map(([k, l]) => <SortTh key={k} k={k} label={l} sort={sort} setSort={setSort} />)}
                    <th className="num">K / D / A</th>
                    {COLS.slice(2).map(([k, l]) => <SortTh key={k} k={k} label={l} sort={sort} setSort={setSort} />)}
                    <th className="num">Part.</th>
                    <th className="num">Forme</th>
                    <th className="num">Maîtrise</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.map((c, i) => {
                    const m = byId.get(c.championId);
                    return (
                      <tr key={c.championId} className="reveal" style={{ '--i': Math.min(i, 12) } as React.CSSProperties}>
                        <td>
                          <div className="champ-cell">
                            <ChampionIcon dragon={dragon} championId={c.championId} name={c.championName} size={42} />
                            <div>
                              <strong>{dragon.championName(c.championId) ?? c.championName}</strong>
                              <div className="xs faint row" style={{ gap: 4 }}>{c.mainRole && <RoleIcon role={c.mainRole} size={13} />}{c.mainRole ? labels.roles[c.mainRole] : ''}{c.pentaKills > 0 && <span className="chip chip--gold">{c.pentaKills} penta</span>}</div>
                            </div>
                          </div>
                        </td>
                        <td className="num"><div>{c.games}</div><div className="mini-bar"><span style={{ width: `${(c.games / maxGames) * 100}%` }} /></div></td>
                        <td className="num"><div className={c.winrate >= 0.5 ? 'win-text' : 'loss-text'}>{pct(c.winrate)} %</div><div className="mini-bar mini-bar--wr"><span style={{ width: `${pct(c.winrate)}%` }} /></div></td>
                        <td className="num nowrap">{oneDecimal(c.avgKills)} / <span className="loss-text">{oneDecimal(c.avgDeaths)}</span> / {oneDecimal(c.avgAssists)}</td>
                        <td className="num">{oneDecimal(c.kda)}</td>
                        <td className="num">{oneDecimal(c.csPerMin)}</td>
                        <td className="num">{Math.round(c.goldPerMin)}</td>
                        <td className="num">{Math.round(c.damagePerMin)}</td>
                        <td className="num">{oneDecimal(c.visionPerMin)}</td>
                        <td className="num faint">{timeAgo(c.lastPlayed, now)}</td>
                        <td className="num">{c.killParticipation === null ? '–' : `${pct(c.killParticipation)} %`}</td>
                        <td className="num">
                          <span className="form-dots form-dots--tight">
                            {c.recent.map((w, k) => <span key={k} className={`form-dot form-dot--sm form-dot--${w ? 'win' : 'loss'}`} />)}
                          </span>
                        </td>
                        <td className="num">
                          {m ? (
                            <Tooltip content={`${m.championPoints.toLocaleString('fr-FR')} points · niveau ${m.championLevel}`}>
                              <span className="mastery-cell"><MasteryBadge level={m.championLevel} size={30} /><b>{formatPts(m.championPoints)}</b></span>
                            </Tooltip>
                          ) : <span className="faint">–</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </>
  );
}

function SortTh({ k, label, sort, setSort }: { k: SortKey; label: string; sort: SortKey; setSort: (k: SortKey) => void }) {
  return (
    <th className="num">
      <button className={`link-btn th-sort${sort === k ? ' th-sort--on' : ''}`} onClick={() => setSort(k)} aria-pressed={sort === k}>
        {label}{sort === k && <Icon name="chevron" size={11} style={{ transform: 'rotate(90deg)' }} />}
      </button>
    </th>
  );
}
