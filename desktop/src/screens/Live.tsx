import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useRoute } from 'wouter';
import {
  Priority, computeTags, estimateRoles, formatPoints, getAccountByRiotId, getLeagueEntries, getMasteryByChampion, isPlatform, parseRiotId, queueLabel,
  rankLabel, recentStats, regionOf, roleOrder, syncHistory,
  type CurrentGameInfo, type CurrentGameParticipant, type DataDragon, type GameRow, type LeagueEntryDto, type Platform, type RiotId,
} from '@xeneon/core';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { Skeleton } from '../components/Skeleton';
import { pct } from '../format';
import { labels, liveLabels as L, t } from '../i18n/fr';
import { loadPlayerRows, matchStore, vsChampion, type VsStats } from '../platform/db';
import { riotClient } from '../platform/services';
import { RANK_TTL_MS } from '../profile/loadProfile';
import { useSettings } from '../store/settings';
import { useDragon } from '../useDragon';
import { useLiveGame, WATCH_INTERVAL_S } from '../useLiveGame';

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
    <div className="container">
      <h1>{L.title} <span className="muted small">{id.gameName}#{id.tagLine}</span></h1>
      {state.status === 'checking' && <div className="card" aria-busy="true"><Skeleton height="var(--space-6)" /><p className="muted small">{L.checking}</p></div>}
      {state.status === 'error' && <ErrorState message={state.message} onRetry={() => void check()} />}
      {state.status === 'idle' && (
        <div className="card">
          <p>{L.notInGame}</p>
          <div className="row">
            <button onClick={() => void check()}>{L.recheck}</button>
            <button className={watching ? '' : 'primary'} onClick={() => setWatching(!watching)}>{watching ? L.stopWatch : L.watch}</button>
          </div>
          {watching && <p className="muted small">{L.watching(WATCH_INTERVAL_S)}{paused && ` — ${L.paused}`}</p>}
        </div>
      )}
      {state.status === 'live' && <Lobby platform={platform} game={state.game} viewedPuuid={state.puuid} dragon={dragon} />}
    </div>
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

function Lobby({ platform, game, viewedPuuid, dragon }: { platform: Platform; game: CurrentGameInfo; viewedPuuid: string; dragon: DataDragon }) {
  const players = game.participants;
  const [rows, setRows] = useState<Rows>({});
  const myPuuid = useMyPuuid();
  const [analyzeAll, setAnalyzeAll] = useState(0);

  const reloadRows = useCallback(async (puuid: string) => {
    const r = await loadPlayerRows(puuid);
    setRows((prev) => ({ ...prev, [puuid]: r }));
  }, []);

  // Parties déjà connues localement (aucune requête Riot).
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

  return (
    <>
      <div className="card row">
        <span>{queueLabel(game.gameQueueConfigId ?? 0)}</span>
        {game.gameLength !== undefined && game.gameLength > 0 && <span className="muted">{L.elapsed(Math.floor(game.gameLength / 60))}</span>}
        <span className="nav__spacer" />
        <button onClick={() => setAnalyzeAll((n) => n + 1)} title={L.historyCost}>{L.loadHistoryAll}</button>
      </div>
      {!myPuuid && <p className="muted small">{L.noMine}</p>}
      <div className="grid-2">
        {teams.map((team, ti) => (
          <section key={ti}>
            <h2>{ti === 0 ? L.blue : L.red}</h2>
            {team.map(({ p, role, i }) => (
              <PlayerCard
                key={`${p.puuid ?? 'hidden'}-${i}`}
                platform={platform}
                p={p}
                role={role}
                dragon={dragon}
                rows={p.puuid ? rows[p.puuid] : undefined}
                myPuuid={myPuuid}
                showVsMe={!!myPuuid && p.puuid !== myPuuid && (myTeam === undefined || p.teamId !== myTeam)}
                onHistory={reloadRows}
                analyzeSignal={analyzeAll}
                isViewed={p.puuid === viewedPuuid}
              />
            ))}
          </section>
        ))}
      </div>
    </>
  );
}

function PlayerCard({ platform, p, role, dragon, rows, myPuuid, showVsMe, onHistory, analyzeSignal, isViewed }: {
  platform: Platform; p: CurrentGameParticipant; role: string | null; dragon: DataDragon; rows: GameRow[] | undefined;
  myPuuid: string | null; showVsMe: boolean; onHistory: (puuid: string) => Promise<void>; analyzeSignal: number; isViewed: boolean;
}) {
  const negative = useSettings((s) => s.settings.tags_negative);
  const [rank, setRank] = useState<LeagueEntryDto | null | undefined>(undefined);
  const [mastery, setMastery] = useState<number | null | undefined>(undefined);
  const [vs, setVs] = useState<VsStats | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const puuid = p.puuid || null;
  const champName = dragon.championName(p.championId) ?? `#${p.championId}`;

  // Rang et maîtrise : « écran affiché » (2 requêtes par joueur, mises en cache).
  useEffect(() => {
    if (!puuid || p.bot) return;
    let live = true;
    getLeagueEntries(riotClient, platform, puuid, Priority.Visible, RANK_TTL_MS)
      .then((e) => live && setRank(e.find((x) => x.queueType === 'RANKED_SOLO_5x5') ?? null))
      .catch(() => live && setRank(null));
    getMasteryByChampion(riotClient, platform, puuid, p.championId, Priority.Visible)
      .then((m) => live && setMastery(m ? m.championPoints : null))
      .catch(() => live && setMastery(undefined));
    return () => {
      live = false;
    };
  }, [platform, puuid, p.championId, p.bot]);

  // Mon historique contre ce champion : calculé en local depuis mes parties.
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
      /* l'erreur est visible via les statistiques manquantes ; la clé invalide est signalée ailleurs */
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
          masteryPoints: mastery ?? null,
          recent,
          position: role,
        },
        { includeNegative: negative },
      ),
    [puuid, p.bot, champName, rank, mastery, recent, role, negative],
  );

  const [name, tag] = (p.riotId ?? '').split('#');
  const spells = [p.spell1Id, p.spell2Id].map((s) => (s ? dragon.imageUrls.spell(s) : null));
  const keystone = p.perks?.perkIds[0] ? dragon.imageUrls.rune(p.perks.perkIds[0]) : null;
  const subStyle = p.perks?.perkSubStyle ? dragon.imageUrls.rune(p.perks.perkSubStyle) : null;
  const champRows = rows?.filter((r) => r.championId === p.championId && !r.remake) ?? [];
  const champWr = champRows.length ? champRows.filter((r) => r.win).length / champRows.length : null;
  const opponent = champName;

  return (
    <div className={`card live-card${isViewed ? ' live-card--viewed' : ''}`}>
      <div className="live-card__head">
        <img className="champ-icon" src={dragon.imageUrls.champion(p.championId) ?? undefined} alt="" width={40} height={40} />
        <div className="live-card__title">
          <div><strong>{p.bot ? L.bot : puuid ? (name ?? '?') : L.hidden}</strong>{tag && <span className="muted"> #{tag}</span>}</div>
          <div className="muted small">{champName}{role && ` · ${labels.roles[role]} (${L.roleEstimated})`}</div>
        </div>
        <div className="row" style={{ gap: 2 }}>
          {spells.map((u, i) => <img key={i} className="spell-icon" src={u ?? undefined} alt="" />)}
          {keystone && <img className="spell-icon" src={keystone} alt="" />}
          {subStyle && <img className="spell-icon" src={subStyle} alt="" />}
        </div>
      </div>

      {puuid && !p.bot ? (
        <div className="live-card__body small">
          <div>
            {rank === undefined ? <span className="muted">…</span> : rank ? (
              <><strong>{rankLabel(rank.tier, rank.rank)} {rank.leaguePoints} LP</strong> <span className="muted">· {L.season(pct(rank.wins / Math.max(1, rank.wins + rank.losses)), rank.wins + rank.losses)}</span></>
            ) : <span className="muted">{L.unranked}</span>}
          </div>
          <div className="muted">{mastery === undefined ? '…' : mastery === null ? L.masteryNone : L.mastery(formatPoints(mastery))}</div>
          <div className="muted">{recent && recent.winrate !== null ? L.recent(pct(recent.winrate), recent.games) : L.recentNone}</div>
          <div className="muted">{champRows.length > 0 && champWr !== null ? L.onChampion(champRows.length, pct(champWr)) : L.onChampionNone}</div>
          {showVsMe && vs && (
            <div>
              {vs.games > 0 ? L.vsMe(opponent, vs.games, vs.wins) : L.vsMeNone(opponent)}
              {vs.laneGames > 0 && <span className="muted"> — {L.vsMeLane(vs.laneGames, vs.laneWins)}</span>}
            </div>
          )}
          <div className="live-card__tags">
            {tags.map((tg) => <span key={tg.id} className={`chip chip--${tg.tone}`} title={`${tg.title} — ${tg.explain} ${tg.hint}`}>{tg.label}</span>)}
          </div>
          <div className="row">
            <button onClick={() => void analyze()} disabled={analyzing} title={L.historyCost}>{analyzing ? L.loadingHistory : L.loadHistory}</button>
            {p.riotId && <Link to={`/summoner/${platform}/${encodeURIComponent(p.riotId)}`}>{L.openProfile}</Link>}
          </div>
        </div>
      ) : <EmptyState message={p.bot ? L.bot : L.hidden} />}
    </div>
  );
}
