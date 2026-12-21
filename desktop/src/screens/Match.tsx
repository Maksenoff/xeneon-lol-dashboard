import { useEffect, useMemo, useState } from 'react';
import { useRoute } from 'wouter';
import {
  KEY_POINT_RULES, Priority, getLeagueEntries, isPlatform, laneDuels, matchToRows, queueLabel, rankLabel,
  type CompactTimeline, type DataDragon, type GameRow, type KeyPoint, type LeagueEntryDto, type MatchDto, type ObjectiveEvent, type Platform,
} from '@xeneon/core';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { LineChart } from '../components/LineChart';
import { Skeleton } from '../components/Skeleton';
import { formatDuration, formatKda, oneDecimal, pct } from '../format';
import { labels, matchLabels as L, t } from '../i18n/fr';
import { getCompactTimeline, getMatchRaw, matchStore, saveCompactTimeline } from '../platform/db';
import { explainError } from '../platform/errors';
import { riotClient } from '../platform/services';
import { loadCompactTimeline, loadMatch, type MatchDeps } from '../match/loadMatch';
import { RANK_TTL_MS } from '../profile/loadProfile';
import { useSettings } from '../store/settings';
import { useAsync } from '../useAsync';
import { useDragon } from '../useDragon';

const deps: MatchDeps = {
  client: riotClient,
  getRaw: getMatchRaw,
  save: matchStore.saveMatch,
  getCompact: getCompactTimeline,
  saveCompact: saveCompactTimeline,
};

const teamName = (id: number | undefined) => (id === 200 ? L.red : L.blue);
const playerName = (r: GameRow | undefined) => (r?.riotIdName ? `${r.riotIdName}#${r.riotIdTag ?? ''}` : (r?.championName ?? '?'));
const mmss = (ms: number) => formatDuration(ms / 1000);

export function Match() {
  const [, params] = useRoute('/match/:platform/:matchId');
  const platform = params?.platform ?? '';
  const matchId = params?.matchId ?? '';
  const [state, reload] = useAsync(async () => (isPlatform(platform) ? loadMatch(deps, platform, matchId) : null), [platform, matchId]);

  if (!isPlatform(platform)) return <ErrorState message={t.errors.generic} />;
  return (
    <div className="container">
      <p><a href="#" onClick={(e) => { e.preventDefault(); history.back(); }}>{L.back}</a></p>
      {state.status === 'loading' && <div className="card" aria-busy="true" aria-label={L.loading}><Skeleton height="var(--space-6)" /><div style={{ height: 'var(--space-3)' }} /><Skeleton height="12rem" /></div>}
      {state.status === 'error' && <ErrorState message={explainError(state.error)} onRetry={reload} />}
      {state.status === 'done' && state.data === null && <EmptyState message={t.profile.notFound} />}
      {state.status === 'done' && state.data && <PostGame platform={platform} match={state.data} />}
    </div>
  );
}

function PostGame({ platform, match }: { platform: Platform; match: MatchDto }) {
  const { dragon } = useDragon();
  const myId = useSettings((s) => s.settings.my_riot_id).toLowerCase();
  const rows = useMemo(() => matchToRows(match), [match]);
  const [tl] = useAsync(() => loadCompactTimeline(deps, platform, match).catch(() => null), [match.metadata.matchId]);
  const ranks = useRanks(platform, rows);
  const compact = tl.status === 'done' ? tl.data : null;
  const info = match.info;

  return (
    <>
      <div className="card">
        <h1>{L.title} <span className="muted small">{queueLabel(info.queueId)} · {formatDuration(info.gameDuration)} · {new Date(info.gameStartTimestamp).toLocaleString('fr-FR')}</span></h1>
        {compact?.comeback && <span className="chip chip--score">{L.comeback}</span>}
      </div>

      {[100, 200].map((team) => (
        <TeamTable key={team} team={team} rows={rows.filter((r) => r.teamId === team)} dragon={dragon} match={match} ranks={ranks} myId={myId} />
      ))}

      <Duels rows={rows} dragon={dragon} />

      <section className="card">
        <h2>{L.timeline}</h2>
        {tl.status === 'loading' && <Skeleton height="12rem" />}
        {tl.status === 'done' && !compact && <p className="muted">{L.timelineUnavailable}</p>}
        {compact && <TimelineView compact={compact} rows={rows} dragon={dragon} />}
      </section>
    </>
  );
}

function useRanks(platform: Platform, rows: GameRow[]): Map<string, LeagueEntryDto | null> {
  const [ranks, setRanks] = useState<Map<string, LeagueEntryDto | null>>(new Map());
  useEffect(() => {
    let live = true;
    // Rangs actuels des 10 joueurs, en priorité « écran affiché » (10 requêtes, cache de 5 min).
    for (const r of rows) {
      void getLeagueEntries(riotClient, platform, r.puuid, Priority.Visible, RANK_TTL_MS)
        .then((entries) => live && setRanks((m) => new Map(m).set(r.puuid, entries.find((e) => e.queueType === 'RANKED_SOLO_5x5') ?? null)))
        .catch(() => undefined);
    }
    return () => {
      live = false;
    };
  }, [platform, rows]);
  return ranks;
}

function runesOf(match: MatchDto, puuid: string): { keystone?: number; secondary?: number } {
  const styles = match.info.participants.find((p) => p.puuid === puuid)?.perks?.styles;
  return { keystone: styles?.[0]?.selections[0]?.perk, secondary: styles?.[1]?.style };
}

function TeamTable({ team, rows, dragon, match, ranks, myId }: { team: number; rows: GameRow[]; dragon: DataDragon; match: MatchDto; ranks: Map<string, LeagueEntryDto | null>; myId: string }) {
  const win = rows[0]?.win ?? false;
  const kills = rows.reduce((s, r) => s + r.kills, 0);
  const gold = rows.reduce((s, r) => s + r.gold, 0);
  const c = L.columns;
  return (
    <section className="card table-wrap">
      <div className={`team-head team-head--${win ? 'win' : 'loss'}`}>
        <h2>{teamName(team)} — {win ? L.victory : L.defeat}</h2>
        <span className="muted small">{kills} kills · {gold.toLocaleString('fr-FR')} or</span>
      </div>
      <table className="table">
        <thead><tr><th>{c.player}</th><th>{L.rank}</th><th>{c.kda}</th><th>{c.cs}</th><th>{c.damage}</th><th>{c.gold}</th><th>{c.vision}</th><th>{c.kp}</th><th>{c.items}</th></tr></thead>
        <tbody>
          {rows.map((r) => {
            const rank = ranks.get(r.puuid);
            const runes = runesOf(match, r.puuid);
            const keystone = runes.keystone ? dragon.imageUrls.rune(runes.keystone) : null;
            const second = runes.secondary ? dragon.imageUrls.rune(runes.secondary) : null;
            const sp = [r.spell1, r.spell2].map((s) => (s ? dragon.imageUrls.spell(s) : null));
            const me = myId !== '' && myId === `${r.riotIdName ?? ''}#${r.riotIdTag ?? ''}`.toLowerCase();
            return (
              <tr key={r.puuid} className={me ? 'player-row--me' : undefined}>
                <td>
                  <div className="table__champ">
                    <img className="champ-icon" src={dragon.imageUrls.champion(r.championId) ?? undefined} alt="" width={40} height={40} />
                    <div>
                      <div><strong>{playerName(r)}</strong></div>
                      <div className="muted small">{dragon.championName(r.championId) ?? r.championName} · {labels.roles[r.position ?? ''] ?? '–'} · niv. {r.champLevel ?? '–'}</div>
                    </div>
                    <div className="row" style={{ gap: 2 }}>
                      {sp.map((u, i) => <img key={i} className="spell-icon" src={u ?? undefined} alt="" />)}
                      {keystone && <img className="spell-icon" src={keystone} alt="" />}
                      {second && <img className="spell-icon" src={second} alt="" />}
                    </div>
                  </div>
                </td>
                <td>{rank === undefined ? '…' : rank ? `${rankLabel(rank.tier, rank.rank)} ${rank.leaguePoints} LP` : '–'}</td>
                <td>{r.kills}/{r.deaths}/{r.assists} <span className="muted small">({formatKda(r.kills, r.deaths, r.assists)})</span></td>
                <td>{r.cs}</td>
                <td>{r.damage.toLocaleString('fr-FR')} {r.damageShare !== null && <span className="share-bar" title={`${pct(r.damageShare)} %`}><div style={{ width: `${pct(r.damageShare)}%` }} /></span>}</td>
                <td>{r.gold.toLocaleString('fr-FR')}</td>
                <td>{r.vision}</td>
                <td>{r.killParticipation === null ? '–' : `${pct(r.killParticipation)} %`}</td>
                <td><div className="match-row__items">{r.items.slice(0, 6).map((id, i) => <img key={i} className="item-icon" src={dragon.imageUrls.item(id) ?? undefined} alt="" width={24} height={24} />)}</div></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

function fmtStat(id: string, v: number | null): string {
  if (v === null) return '–';
  if (id === 'kp') return `${pct(v)} %`;
  if (id === 'gold') return Math.round(v).toLocaleString('fr-FR');
  if (id === 'damage') return String(Math.round(v));
  return oneDecimal(v);
}

function Duels({ rows, dragon }: { rows: GameRow[]; dragon: DataDragon }) {
  const duels = useMemo(() => laneDuels(rows), [rows]);
  if (duels.length === 0) return null;
  return (
    <section className="card">
      <h2>{L.duels}</h2>
      {duels.map((d) => (
        <div key={d.position} className="duel">
          <div className="duel__side"><img className="champ-icon" src={dragon.imageUrls.champion(d.a.championId) ?? undefined} alt="" width={40} height={40} /><div><strong>{playerName(d.a)}</strong><div className="muted small">{labels.roles[d.position]}</div></div></div>
          <div className="duel__stats">
            {d.stats.map((s) => {
              const better = s.a !== null && s.b !== null && s.a !== s.b ? (s.a > s.b ? 'a' : 'b') : null;
              return (
                <div key={s.id} className={`duel__stat${better ? ` duel__stat--${better}-better` : ''}`}>
                  <span>{fmtStat(s.id, s.a)}</span><span className="muted">{L.duelStats[s.id]}</span><span>{fmtStat(s.id, s.b)}</span>
                </div>
              );
            })}
          </div>
          <div className="duel__side duel__side--right"><div><strong>{playerName(d.b)}</strong><div className="muted small">{labels.roles[d.position]}</div></div><img className="champ-icon" src={dragon.imageUrls.champion(d.b.championId) ?? undefined} alt="" width={40} height={40} /></div>
        </div>
      ))}
    </section>
  );
}

const signed = (n: number | null) => (n === null ? '–' : `${n > 0 ? '+' : ''}${Math.round(n).toLocaleString('fr-FR')}`);

function keyPointText(k: KeyPoint, rows: GameRow[], compact: CompactTimeline): string {
  // participantId → ligne : l'ordre des 10 joueurs de la partie suit celui de la timeline.
  const who = (pid?: number) => (pid ? playerName(rows[pid - 1]) : '');
  const team = teamName(k.teamId);
  const kp = L.keyPoint;
  switch (k.id) {
    case 'first_blood': return kp.first_blood(who(k.killer));
    case 'max_lead': return kp.max_lead(team, Math.round(k.gold ?? 0));
    case 'turning_point': return kp.turning_point(team, Math.round(k.gold ?? compact.winnerMaxDeficit));
    case 'baron': return kp.baron(team);
    case 'soul': return kp.soul(team);
    case 'first_inhibitor': return kp.first_inhibitor(team);
  }
}

function TimelineView({ compact, rows, dragon }: { compact: CompactTimeline; rows: GameRow[]; dragon: DataDragon }) {
  const [player, setPlayer] = useState('1');
  const minutes = (arr: number[]) => arr.map((y, x) => ({ x, y }));
  const build = compact.builds[player];
  const max = Math.max(compact.durationMs, 1);
  const objs = compact.objectives.filter((o: ObjectiveEvent) => o.kind !== 'tower');

  return (
    <>
      <h3>{L.goldDiff}</h3>
      <LineChart points={minutes(compact.goldDiff)} yLabel={(y) => signed(y)} xFormat={(x) => `${x} min`} />
      <h3>{L.csDiff}</h3>
      <LineChart points={minutes(compact.csDiff)} yLabel={(y) => signed(y)} xFormat={(x) => `${x} min`} />

      <h3>{L.lanes}</h3>
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th /><th>Or 10 min</th><th>CS 10 min</th><th>Or 15 min</th><th>CS 15 min</th></tr></thead>
          <tbody>
            {compact.duels.map((d) => (
              <tr key={d.position}><td>{labels.roles[d.position]} <span className="muted small">{playerName(rows[d.blue - 1])} vs {playerName(rows[d.red - 1])}</span></td><td>{signed(d.goldDiff10)}</td><td>{signed(d.csDiff10)}</td><td>{signed(d.goldDiff15)}</td><td>{signed(d.csDiff15)}</td></tr>
            ))}
          </tbody>
        </table>
      </div>

      <h3>{L.objectives}</h3>
      <div className="strip" role="img" aria-label={L.objectives}>
        {objs.map((o, i) => (
          <div key={i} className={`strip__mark strip__mark--${o.teamId} strip__mark--${o.kind}`} style={{ left: `${(o.t / max) * 100}%`, top: o.teamId === 100 ? 4 : 28 }} title={`${mmss(o.t)} · ${L.objectiveKinds[o.kind]} · ${teamName(o.teamId)}`} />
        ))}
      </div>

      <h3>{L.keyPoints}</h3>
      <ul className="keypoints">
        {compact.keyPoints.map((k, i) => (
          <li key={i}><strong>{mmss(k.t)}</strong> — {keyPointText(k, rows, compact)}</li>
        ))}
      </ul>
      <details>
        <summary>{L.rules}</summary>
        <ul className="muted small">
          {Object.entries(KEY_POINT_RULES).map(([id, rule]) => <li key={id}>{rule}</li>)}
          <li>Remontada : l’équipe gagnante a été menée d’au moins 3 000 or à un moment de la partie.</li>
        </ul>
      </details>

      <h3>{L.builds}</h3>
      <select value={player} onChange={(e) => setPlayer(e.target.value)} aria-label={L.builds}>
        {rows.map((r, i) => <option key={r.puuid} value={String(i + 1)}>{playerName(r)} — {dragon.championName(r.championId) ?? r.championName}</option>)}
      </select>
      {build ? (
        <>
          <p className="muted small">{L.builds} — {build.skills.map((s) => L.skillSlots[s]).join(' › ') || '–'}</p>
          <div className="row">
            {build.items.map((it, i) => (
              <div key={i} title={`${mmss(it.t)} · ${dragon.item(it.itemId)?.name ?? it.itemId}`}>
                <img className="item-icon" src={dragon.imageUrls.item(it.itemId) ?? undefined} alt={dragon.item(it.itemId)?.name ?? ''} width={24} height={24} />
                <div className="muted small">{Math.floor(it.t / 60_000)}′</div>
              </div>
            ))}
          </div>
        </>
      ) : <p className="muted">{L.timelineUnavailable}</p>}
    </>
  );
}
