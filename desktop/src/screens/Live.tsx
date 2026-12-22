import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useRoute } from 'wouter';
import {
  Priority, absoluteLp, computePlayerTags, computeTags, estimateRoles, formatPoints, getAccountByRiotId, getLeagueEntries, getMasteryByChampion, isPlatform, parseRiotId, queueLabel,
  rankFromAbsolute, rankLabel, recentStats, regionOf, roleOrder, syncHistory,
  type CurrentGameInfo, type CurrentGameParticipant, type DataDragon, type GameRow, type LeagueEntryDto, type Platform, type RiotId,
} from '@xeneon/core';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { Skeleton } from '../components/Skeleton';
import { formatDuration, pct } from '../format';
import { labels, liveLabels as L, t } from '../i18n/fr';
import { loadPlayerRows, matchStore, vsChampion, type VsStats } from '../platform/db';
import { riotClient } from '../platform/services';
import { RANK_TTL_MS } from '../profile/loadProfile';
import { useSettings } from '../store/settings';
import { useDragon } from '../useDragon';
import { useLiveGame, WATCH_INTERVAL_S } from '../useLiveGame';
import { ChampionIcon, RuneIcon, SpellIcon } from '../ui/GameIcons';
import { Icon } from '../ui/Icon';
import { RankEmblem } from '../ui/RankEmblem';
import { RoleIcon } from '../ui/RoleIcon';
import { Tag, type TagLevelUi } from '../ui/Tag';
import { Tooltip } from '../ui/Tooltip';

function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

export function Live() {
  const [, params] = useRoute('/live/:platform/:riotId');
  const platform = params?.platform ?? '';
  const parsed = parseRiotId(safeDecode(params?.riotId ?? ''));
  if (!isPlatform(platform) || !parsed.ok) return <ErrorState message={t.search.errors.missing_tag} />;
  return <LiveGame platform={platform} id={parsed.value} />;
}

function useMyPuuid(): string | null {
  const settings = useSettings((s) => s.settings);
  const [puuid, setPuuid] = useState<string | null>(null);
  useEffect(() => {
    const me = parseRiotId(settings.my_riot_id);
    if (!me.ok || !isPlatform(settings.my_platform)) return setPuuid(null);
    let live = true;
    getAccountByRiotId(riotClient, regionOf(settings.my_platform), me.value.gameName, me.value.tagLine, Priority.Visible)
      .then((a) => live && setPuuid(a?.puuid ?? null))
      .catch(() => live && setPuuid(null));
    return () => {
      live = false;
    };
  }, [settings.my_riot_id, settings.my_platform]);
  return puuid;
}

function LiveGame({ platform, id }: { platform: Platform; id: RiotId }) {
  const { state, check, watching, setWatching, paused } = useLiveGame(platform, id);
  const { dragon } = useDragon();
  return (
    <>
      <div className="page-head reveal">
        <h1>{L.title}</h1>
        <span className="chip">{id.gameName}#{id.tagLine}</span>
      </div>
      {state.status === 'checking' && <div className="glass card" aria-busy="true"><Skeleton height="2rem" /><p className="muted small" style={{ marginTop: 12 }}>{L.checking}</p></div>}
      {state.status === 'error' && <ErrorState message={state.message} onRetry={() => void check()} />}
      {state.status === 'idle' && (
        <div className="glass card idle reveal">
          <div className="idle__icon"><Icon name="live" size={30} /></div>
          <h2>{L.notInGame}</h2>
          <div className="row" style={{ justifyContent: 'center' }}>
            <button className="btn" onClick={() => void check()}><Icon name="refresh" size={15} />{L.recheck}</button>
            <button className={`btn${watching ? '' : ' btn--primary'}`} onClick={() => setWatching(!watching)}><Icon name="eye" size={15} />{watching ? L.stopWatch : L.watch}</button>
          </div>
          {watching && <p className="muted small" style={{ marginTop: 12 }}><span className="live-dot" /> {L.watching(WATCH_INTERVAL_S)}{paused && ` — ${L.paused}`}</p>}
        </div>
      )}
      {state.status === 'live' && <Lobby platform={platform} game={state.game} viewedPuuid={state.puuid} dragon={dragon} />}
    </>
  );
}

type Rows = Record<string, GameRow[]>;

function mainRoleOn(rows: GameRow[] | undefined, championId: number): string | null {
  if (!rows?.length) return null;
  const count = (list: GameRow[]) => {
    const m = new Map<string, number>();
    for (const r of list) if (r.position && !r.remake) m.set(r.position, (m.get(r.position) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  };
  return count(rows.filter((r) => r.championId === championId)) ?? count(rows);
}

/** Chrono de la partie : repart de la durée annoncée par Riot et avance chaque seconde. */
function useGameClock(startLength: number): number {
  const [t0] = useState(() => Date.now());
  const [now, setNow] = useState(t0);
  useEffect(() => {
    const i = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(i);
  }, []);
  return startLength + Math.floor((now - t0) / 1000);
}

function Lobby({ platform, game, viewedPuuid, dragon }: { platform: Platform; game: CurrentGameInfo; viewedPuuid: string; dragon: DataDragon }) {
  const players = game.participants;
  const [rows, setRows] = useState<Rows>({});
  const [ranks, setRanks] = useState<Record<string, LeagueEntryDto | null>>({});
  const myPuuid = useMyPuuid();
  const [analyzeAll, setAnalyzeAll] = useState(0);
  const clock = useGameClock(game.gameLength ?? 0);

  const reloadRows = useCallback(async (puuid: string) => {
    const r = await loadPlayerRows(puuid);
    setRows((prev) => ({ ...prev, [puuid]: r }));
  }, []);
  const onRank = useCallback((puuid: string, e: LeagueEntryDto | null) => setRanks((m) => (m[puuid] === e ? m : { ...m, [puuid]: e })), []);

  useEffect(() => {
    for (const p of players) if (p.puuid) void reloadRows(p.puuid);
  }, [players, reloadRows]);

  const roles = useMemo(
    () => estimateRoles(players.map((p) => ({ championId: p.championId, teamId: p.teamId, spell1Id: p.spell1Id, spell2Id: p.spell2Id, knownRole: mainRoleOn(p.puuid ? rows[p.puuid] : undefined, p.championId) }))),
    [players, rows],
  );
  const teams = [100, 200].map((team) =>
    players
      .map((p, i) => ({ p, role: roles[i] ?? null, i }))
      .filter((x) => x.p.teamId === team)
      .sort((a, b) => roleOrder(a.role, a.i) - roleOrder(b.role, b.i)),
  );
  const myTeam = players.find((p) => p.puuid === myPuuid)?.teamId;
  const bans = (team: number) => (game.bannedChampions ?? []).filter((b) => b.teamId === team && b.championId > 0).sort((a, b) => a.pickTurn - b.pickTurn);

  const avg = (team: number) => {
    const vals = players
      .filter((p) => p.teamId === team && p.puuid && ranks[p.puuid])
      .map((p) => absoluteLp(ranks[p.puuid!]!.tier, ranks[p.puuid!]!.rank, ranks[p.puuid!]!.leaguePoints))
      .filter((v): v is number => v !== null);
    return vals.length ? { ...rankFromAbsolute(vals.reduce((a, b) => a + b, 0) / vals.length), n: vals.length } : null;
  };

  return (
    <>
      <section className="glass card live-head reveal">
        <span className="chip chip--loss"><span className="live-dot" />{L.liveBadge}</span>
        <strong>{queueLabel(game.gameQueueConfigId ?? 0)}</strong>
        <span className="live-timer"><Icon name="clock" size={15} />{formatDuration(clock)}</span>
        <span className="grow" />
        <Tooltip content={L.historyCost}><button className="btn btn--sm" onClick={() => setAnalyzeAll((n) => n + 1)}><Icon name="chart" size={14} />{L.loadHistoryAll}</button></Tooltip>
      </section>
      {!myPuuid && <p className="muted small">{L.noMine}</p>}
      <div className="grid-2 teams">
        {teams.map((team, ti) => {
          const a = avg(ti === 0 ? 100 : 200);
          return (
            <section key={ti} className="team-col">
              <header className={`team-col__head team-col__head--${ti === 0 ? 'blue' : 'red'}`}>
                <h2>{ti === 0 ? L.blue : L.red}</h2>
                {a && (
                  <Tooltip content={`${L.avgRank} (${a.n} joueurs classés)`}>
                    <span className="chip"><RankEmblem tier={a.tier} size={20} />{rankLabel(a.tier, a.division)}</span>
                  </Tooltip>
                )}
                <span className="grow" />
                {bans(ti === 0 ? 100 : 200).map((b) => <ChampionIcon key={b.pickTurn} dragon={dragon} championId={b.championId} size={22} />)}
              </header>
              {team.map(({ p, role, i }, k) => (
                <PlayerCard
                  key={`${p.puuid ?? 'hidden'}-${i}`}
                  index={k}
                  platform={platform}
                  p={p}
                  role={role}
                  dragon={dragon}
                  rows={p.puuid ? rows[p.puuid] : undefined}
                  myPuuid={myPuuid}
                  showVsMe={!!myPuuid && p.puuid !== myPuuid && (myTeam === undefined || p.teamId !== myTeam)}
                  onHistory={reloadRows}
                  onRank={onRank}
                  analyzeSignal={analyzeAll}
                  isViewed={p.puuid === viewedPuuid}
                />
              ))}
            </section>
          );
        })}
      </div>
    </>
  );
}

function PlayerCard({ index, platform, p, role, dragon, rows, myPuuid, showVsMe, onHistory, onRank, analyzeSignal, isViewed }: {
  index: number; platform: Platform; p: CurrentGameParticipant; role: string | null; dragon: DataDragon; rows: GameRow[] | undefined;
  myPuuid: string | null; showVsMe: boolean; onHistory: (puuid: string) => Promise<void>; onRank: (puuid: string, e: LeagueEntryDto | null) => void;
  analyzeSignal: number; isViewed: boolean;
}) {
  const negative = useSettings((s) => s.settings.tags_negative);
  const [rank, setRank] = useState<LeagueEntryDto | null | undefined>(undefined);
  const [mastery, setMastery] = useState<{ level: number; points: number } | null | undefined>(undefined);
  const [vs, setVs] = useState<VsStats | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const puuid = p.puuid || null;
  const champName = dragon.championName(p.championId) ?? `#${p.championId}`;

  useEffect(() => {
    if (!puuid || p.bot) return;
    let live = true;
    getLeagueEntries(riotClient, platform, puuid, Priority.Visible, RANK_TTL_MS)
      .then((e) => {
        const solo = e.find((x) => x.queueType === 'RANKED_SOLO_5x5') ?? null;
        if (live) {
          setRank(solo);
          onRank(puuid, solo);
        }
      })
      .catch(() => live && setRank(null));
    getMasteryByChampion(riotClient, platform, puuid, p.championId, Priority.Visible)
      .then((m) => live && setMastery(m ? { level: m.championLevel, points: m.championPoints } : null))
      .catch(() => live && setMastery(undefined));
    return () => {
      live = false;
    };
  }, [platform, puuid, p.championId, p.bot, onRank]);

  useEffect(() => {
    if (!showVsMe || !myPuuid) return setVs(null);
    void vsChampion(myPuuid, p.championId).then(setVs);
  }, [showVsMe, myPuuid, p.championId]);

  const analyze = useCallback(async () => {
    if (!puuid || analyzing) return;
    setAnalyzing(true);
    try {
      await syncHistory({ client: riotClient, store: matchStore, platform, region: regionOf(platform), puuid, target: 10, firstBatch: 10, concurrency: 2 });
      await onHistory(puuid);
    } catch {
      /* clé invalide : signalée ailleurs ; ici on laisse simplement les statistiques vides */
    } finally {
      setAnalyzing(false);
    }
  }, [puuid, analyzing, platform, onHistory]);

  useEffect(() => {
    if (analyzeSignal > 0) void analyze();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [analyzeSignal]);

  const recent = useMemo(() => (rows ? recentStats(rows, p.championId) : null), [rows, p.championId]);
  const tags = useMemo(
    () =>
      computeTags(
        {
          isPlayer: !!puuid && !p.bot,
          championName: champName,
          rank: rank ? { tier: rank.tier, division: rank.rank, wins: rank.wins, losses: rank.losses, hotStreak: !!rank.hotStreak, veteran: !!rank.veteran, freshBlood: !!rank.freshBlood } : null,
          masteryLoaded: mastery !== undefined,
          masteryPoints: mastery?.points ?? null,
          recent,
          position: role,
        },
        { includeNegative: negative },
      ),
    [puuid, p.bot, champName, rank, mastery, recent, role, negative],
  );

  // Repères de CONTEXTE (champion, rang) du catalogue d'origine, sans ceux que les tags de performance couvrent déjà.
  const contextTags = useMemo(
    () => tags.filter((tg) => !['in_form', 'struggling', 'win_streak', 'loss_streak', 'death_prone', 'teamfighter', 'duelist'].includes(tg.id)),
    [tags],
  );
  const perfTags = useMemo(() => (rows ? computePlayerTags(rows) : []), [rows]);
  const TONE: Record<string, TagLevelUi> = { elite: 'elite', strong: 'good', weak: 'bad', info: 'info' };
  const [name, tag] = (p.riotId ?? '').split('#');
  const champRows = rows?.filter((r) => r.championId === p.championId && !r.remake) ?? [];
  const champWr = champRows.length ? champRows.filter((r) => r.win).length / champRows.length : null;
  const games = rank ? rank.wins + rank.losses : 0;

  return (
    <article className={`glass pcard interactive reveal${isViewed ? ' pcard--viewed' : ''}`} style={{ '--i': index } as React.CSSProperties}>
      <div className="pcard__head">
        <ChampionIcon dragon={dragon} championId={p.championId} size={52} />
        <div className="pcard__pair"><SpellIcon dragon={dragon} spellId={p.spell1Id} size={23} /><SpellIcon dragon={dragon} spellId={p.spell2Id} size={23} /></div>
        <div className="pcard__pair"><RuneIcon dragon={dragon} runeId={p.perks?.perkIds[0]} size={23} /><RuneIcon dragon={dragon} runeId={p.perks?.perkSubStyle} size={23} /></div>
        <div className="grow">
          <div className="truncate"><strong>{p.bot ? L.bot : puuid ? (name ?? '?') : L.hidden}</strong>{tag && <span className="faint">#{tag}</span>}</div>
          <div className="xs muted truncate row" style={{ gap: 5, flexWrap: 'nowrap' }}>
            {role && <Tooltip content={L.roleEstimated}><span className="row" style={{ gap: 4, flexWrap: 'nowrap' }}><RoleIcon role={role} size={14} />{labels.roles[role]}</span></Tooltip>}
            <span>{champName}</span>
          </div>
        </div>
      </div>

      {puuid && !p.bot ? (
        <div className="pcard__body">
          <div className="pcard__rank">
            <RankEmblem tier={rank?.tier} size={44} />
            <div className="grow">
              {rank === undefined ? <Skeleton width="60%" height="1rem" /> : rank ? (
                <>
                  <div><strong>{rankLabel(rank.tier, rank.rank)}</strong> <span className="muted">{rank.leaguePoints} LP</span></div>
                  <div className="xs muted">{L.season(pct(rank.wins / Math.max(1, games)), games)}</div>
                  <div className="meter" style={{ marginTop: 4 }}><div className={`meter__fill ${rank.wins / Math.max(1, games) >= 0.5 ? 'meter__fill--win' : ''}`} style={{ width: `${pct(rank.wins / Math.max(1, games))}%` }} /></div>
                </>
              ) : <div className="muted">{L.unranked}</div>}
            </div>
          </div>

          <div className="pcard__facts xs">
            <Tooltip content={mastery ? L.masteryLevel(mastery.level, mastery.points.toLocaleString('fr-FR')) : undefined}>
              <span className="chip chip--gold"><Icon name="trophy" size={12} />{mastery === undefined ? '…' : mastery === null ? L.masteryNone : `M${mastery.level} · ${formatPoints(mastery.points)}`}</span>
            </Tooltip>
            <span className="chip"><Icon name="chart" size={12} />{recent && recent.winrate !== null && recent.games >= 3 ? L.recent(pct(recent.winrate), recent.games) : L.recentNone}</span>
            <span className="chip">{champRows.length > 0 && champWr !== null ? L.onChampion(champRows.length, pct(champWr)) : L.onChampionNone}</span>
          </div>

          {showVsMe && vs && (
            <div className="pcard__vs xs">
              <Icon name="swords" size={13} />
              <span>{vs.games > 0 ? L.vsMe(champName, vs.games, vs.wins) : L.vsMeNone(champName)}{vs.laneGames > 0 && <span className="muted"> — {L.vsMeLane(vs.laneGames, vs.laneWins)}</span>}</span>
            </div>
          )}

          {(perfTags.length > 0 || contextTags.length > 0) && (
            <div className="tags">
              {perfTags.slice(0, 6).map((tg) => <Tag key={tg.id} label={tg.label} level={tg.level} hint={tg.hint} explain={tg.explain} />)}
              {contextTags.slice(0, 4).map((tg) => <Tag key={tg.id} label={tg.label} level={TONE[tg.tone] ?? 'info'} title={tg.title} hint={tg.hint} explain={tg.explain} />)}
            </div>
          )}

          <div className="row" style={{ gap: 6 }}>
            <button className="btn btn--sm" onClick={() => void analyze()} disabled={analyzing}><Icon name={analyzing ? 'refresh' : 'chart'} size={14} className={analyzing ? 'spin' : undefined} />{analyzing ? L.loadingHistory : L.loadHistory}</button>
            {p.riotId && <Link className="btn btn--sm btn--ghost" to={`/summoner/${platform}/${encodeURIComponent(p.riotId)}`}>{L.openProfile}<Icon name="chevron" size={13} /></Link>}
          </div>
        </div>
      ) : <EmptyState icon="user" message={p.bot ? L.bot : L.hidden} />}
    </article>
  );
}
