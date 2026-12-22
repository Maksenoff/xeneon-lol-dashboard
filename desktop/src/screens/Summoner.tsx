import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useRoute } from 'wouter';
import { championStats, isPlatform, parseRiotId, snapshotChanged, summarize, type DataDragon, type GameRow, type Platform, type RankSnapshotRow } from '@xeneon/core';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { RankCard } from '../components/RankCard';
import { Skeleton } from '../components/Skeleton';
import { StatTile } from '../components/StatTile';
import { formatKda, pct } from '../format';
import { cmpLabels, labels, liveLabels, t } from '../i18n/fr';
import { explainError } from '../platform/errors';
import { addFavorite, addRecent, addSnapshot, listFavorites, listSnapshots, removeFavorite, type PlayerRef } from '../platform/db';
import { riotClient } from '../platform/services';
import { loadProfileHeader, type ProfileHeader } from '../profile/loadProfile';
import { useSettings } from '../store/settings';
import { useAsync } from '../useAsync';
import { useDragon } from '../useDragon';
import { useGameRows } from '../useGameRows';
import { ChampionIcon } from '../ui/GameIcons';
import { Icon } from '../ui/Icon';
import { RoleIcon } from '../ui/RoleIcon';
import { Tabs } from '../ui/Tabs';
import { Tooltip } from '../ui/Tooltip';
import { comparePath } from './Compare';
import { BestTab } from './profile/BestTab';
import { ChampionsTab } from './profile/ChampionsTab';
import { HabitsTab } from './profile/HabitsTab';
import { LpTab } from './profile/LpTab';
import { OverviewTab } from './profile/OverviewTab';

type TabId = 'overview' | 'champions' | 'habits' | 'best' | 'lp';
const TAB_ICONS = { overview: 'list', champions: 'users', habits: 'chart', best: 'trophy', lp: 'bolt' } as const;

function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

export function Summoner() {
  const [, params] = useRoute('/summoner/:platform/:riotId');
  const platform = params?.platform ?? '';
  const parsed = parseRiotId(safeDecode(params?.riotId ?? ''));

  const [state, reload] = useAsync(async () => {
    if (!isPlatform(platform) || !parsed.ok) return null;
    return loadProfileHeader(riotClient, platform, parsed.value);
  }, [platform, params?.riotId]);

  if (!isPlatform(platform) || !parsed.ok) return <ErrorState message={t.search.errors.missing_tag} />;

  return (
    <>
      {state.status === 'loading' && (
        <div className="stack" aria-busy="true" aria-label={t.profile.loading}>
          <div className="glass card"><div className="row"><Skeleton width="5.25rem" height="5.25rem" radius="22px" /><div className="grow stack"><Skeleton width="45%" height="2rem" /><Skeleton width="25%" height="1.2rem" /></div></div></div>
          <div className="grid-2"><Skeleton height="9.5rem" radius="20px" /><Skeleton height="9.5rem" radius="20px" /></div>
        </div>
      )}
      {state.status === 'error' && <ErrorState message={explainError(state.error)} onRetry={reload} />}
      {state.status === 'done' && state.data === null && <EmptyState icon="search" message={t.profile.notFound} />}
      {state.status === 'done' && state.data && <Profile platform={platform} header={state.data} />}
    </>
  );
}

/** Dix dernières parties en pastilles victoire/défaite, survol = détail. */
function FormDots({ rows, dragon }: { rows: GameRow[]; dragon: DataDragon }) {
  const last = rows.filter((r) => !r.remake).slice(0, 10).reverse();
  if (last.length === 0) return null;
  return (
    <div className="form-dots" aria-label="Dix dernières parties">
      {last.map((r) => (
        <Tooltip key={r.matchId} content={`${r.win ? 'Victoire' : 'Défaite'} · ${dragon.championName(r.championId) ?? r.championName} · ${r.kills}/${r.deaths}/${r.assists}`}>
          <span className={`form-dot form-dot--${r.win ? 'win' : 'loss'}`} />
        </Tooltip>
      ))}
    </div>
  );
}

function SummaryTiles({ rows }: { rows: GameRow[] }) {
  const played = rows.filter((r) => !r.remake);
  const cur = summarize(played.slice(0, 20));
  const prev = played.length >= 30 ? summarize(played.slice(20, 40)) : null;
  const trend = (a: number | null, b: number | null | undefined, mult = 1, decimals = 1, suffix = '') =>
    a !== null && b != null && prev && prev.games >= 10 ? { delta: (a - b) * mult, decimals, suffix } : null;
  if (cur.games < 3) return null;
  return (
    <section className="tiles reveal" style={{ '--i': 3 } as React.CSSProperties}>
      <StatTile icon="trophy" label="Winrate" value={cur.winrate === null ? null : cur.winrate * 100} suffix=" %" hint={`${cur.games} dernières parties`} trend={trend(cur.winrate, prev?.winrate, 100, 0, ' pts')} />
      <StatTile icon="swords" label="KDA" value={cur.kda} decimals={1} trend={trend(cur.kda, prev?.kda)} />
      <StatTile icon="target" label="CS / min" value={cur.csPerMin} decimals={1} trend={trend(cur.csPerMin, prev?.csPerMin)} />
      <StatTile icon="eye" label="Vision / min" value={cur.visionPerMin} decimals={1} trend={trend(cur.visionPerMin, prev?.visionPerMin)} />
      <StatTile icon="bolt" label="Dégâts / min" value={cur.damagePerMin} trend={trend(cur.damagePerMin, prev?.damagePerMin, 1, 0)} />
      <StatTile icon="users" label="Part. kills" value={cur.killParticipation === null ? null : cur.killParticipation * 100} suffix=" %" trend={trend(cur.killParticipation, prev?.killParticipation, 100, 0, ' pts')} />
    </section>
  );
}

function Profile({ platform, header }: { platform: Platform; header: ProfileHeader }) {
  const { account, summoner, solo, flex } = header;
  const puuid = account.puuid;
  const { dragon, ready } = useDragon();
  const mine = useSettings((s) => s.settings);
  const [tab, setTab] = useState<TabId>('overview');
  const [favorite, setFavorite] = useState(false);
  const [snapshots, setSnapshots] = useState<RankSnapshotRow[]>([]);
  const game = useGameRows(platform, puuid);

  const me = parseRiotId(mine.my_riot_id);
  const isMine =
    me.ok && mine.my_platform === platform && me.value.gameName.toLowerCase() === (account.gameName ?? '').toLowerCase() && me.value.tagLine.toLowerCase() === (account.tagLine ?? '').toLowerCase();
  const tracked = favorite || isMine;
  const ref: PlayerRef = { puuid, gameName: account.gameName ?? '', tagLine: account.tagLine ?? '', platform };

  useEffect(() => {
    void addRecent(ref);
    void listFavorites().then((l) => setFavorite(l.some((f) => f.puuid === puuid)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [puuid]);

  // Relevés de rang : uniquement pour les comptes suivis (Riot ne fournit pas d'historique de LP).
  useEffect(() => {
    if (!tracked) return;
    let live = true;
    void (async () => {
      const existing = await listSnapshots(puuid);
      for (const [queueType, entry] of [['RANKED_SOLO_5x5', solo], ['RANKED_FLEX_SR', flex]] as const) {
        if (!entry) continue;
        const next = { queueType, tier: entry.tier, division: entry.rank, lp: entry.leaguePoints, wins: entry.wins, losses: entry.losses, takenAt: Date.now() };
        const last = existing.filter((s) => s.queueType === queueType).at(-1);
        if (snapshotChanged(last, next)) await addSnapshot({ puuid, queueType, tier: next.tier, division: next.division, lp: next.lp, wins: next.wins, losses: next.losses });
      }
      if (live) setSnapshots(await listSnapshots(puuid));
    })();
    return () => {
      live = false;
    };
  }, [tracked, puuid, solo, flex]);

  const toggleFollow = useCallback(async () => {
    if (favorite) await removeFavorite(puuid);
    else await addFavorite(ref);
    setFavorite(!favorite);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [favorite, puuid]);

  const rows = game.rows ?? [];
  const main = useMemo(() => championStats(rows)[0], [rows]);
  const mainRole = useMemo(() => {
    const c = new Map<string, number>();
    for (const r of rows) if (r.position && !r.remake) c.set(r.position, (c.get(r.position) ?? 0) + 1);
    return [...c.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  }, [rows]);
  const tabs = (Object.keys(labels.tabs) as TabId[]).map((id) => ({ id, label: labels.tabs[id], icon: TAB_ICONS[id] }));
  const iconUrl = summoner ? dragon.imageUrls.profileIcon(summoner.profileIconId) : null;
  const riotId = `${account.gameName}#${account.tagLine}`;

  return (
    <>
      <section className="glass card profile-head reveal">
        <div className="profile-head__avatar">
          {iconUrl ? <img src={iconUrl} alt="" width={84} height={84} draggable={false} /> : <span className="skeleton" style={{ width: 84, height: 84, borderRadius: 24 }} />}
          {summoner && <span className="profile-head__level">{summoner.summonerLevel}</span>}
        </div>
        <div className="profile-head__main">
          <h1 className="profile-head__name">{account.gameName}<span className="faint">#{account.tagLine}</span></h1>
          <div className="row" style={{ gap: 8 }}>
            <span className="chip">{platform.toUpperCase()}</span>
            {tracked && <span className="chip chip--gold"><Icon name="star" size={12} filled />{labels.tracked}</span>}
            {main && (
              <Tooltip content={`${main.games} parties · ${pct(main.winrate)} % de victoires · KDA ${formatKda(main.kda, 1, 0)}`}>
                <span className="chip chip--accent"><ChampionIcon dragon={dragon} championId={main.championId} name={main.championName} size={18} round />Main : {dragon.championName(main.championId) ?? main.championName}</span>
              </Tooltip>
            )}
            {mainRole && <span className="chip"><RoleIcon role={mainRole} size={14} />{labels.roles[mainRole]}</span>}
          </div>
          <FormDots rows={rows} dragon={dragon} />
        </div>
        <div className="profile-head__actions">
          <Link className="btn btn--primary" to={`/live/${platform}/${encodeURIComponent(riotId)}`}><Icon name="live" size={16} />{liveLabels.title}</Link>
          {!isMine && me.ok && (
            <Link className="btn" to={comparePath(mine.my_platform, `${me.value.gameName}#${me.value.tagLine}`, platform, riotId)}><Icon name="compare" size={16} />{cmpLabels.withMe}</Link>
          )}
          {!isMine && (
            <button className="btn" onClick={() => void toggleFollow()} aria-pressed={favorite}><Icon name="star" size={16} filled={favorite} />{favorite ? labels.unfollow : labels.follow}</button>
          )}
        </div>
      </section>

      <div className="grid-2">
        <RankCard title={t.profile.soloDuo} entry={solo} index={1} />
        <RankCard title={t.profile.flex} entry={flex} index={2} />
      </div>

      <SummaryTiles rows={rows} />

      <div className="sync">
        {game.syncing && game.progress && (
          <div className="sync__row reveal">
            <Icon name="refresh" size={14} className="spin" />
            <span className="xs muted">{labels.progress(game.progress.done, game.progress.total)}</span>
            <div className="progress grow"><div className="progress__fill" style={{ width: `${game.progress.total ? (game.progress.done / game.progress.total) * 100 : 0}%` }} /></div>
          </div>
        )}
        {!game.syncing && game.progress && (
          <div className="xs faint">{labels.progressDone(game.progress.done)}{game.progress.failed > 0 && ` · ${game.progress.failed} illisible(s)`}</div>
        )}
        {game.error && <ErrorState message={game.error} />}
      </div>

      <Tabs tabs={tabs} active={tab} onChange={setTab} />
      <div key={tab} className="tab-panel">
        {game.rows === null ? (
          <div className="stack" aria-busy="true">{[0, 1, 2, 3].map((i) => <Skeleton key={i} height="5.2rem" radius="14px" />)}</div>
        ) : (
          <>
            {tab === 'overview' && <OverviewTab rows={rows} dragon={dragon} platform={platform} key={ready ? 'r' : 'n'} />}
            {tab === 'champions' && <ChampionsTab rows={rows} dragon={dragon} platform={platform} puuid={puuid} />}
            {tab === 'habits' && <HabitsTab rows={rows} />}
            {tab === 'best' && <BestTab rows={rows} dragon={dragon} platform={platform} />}
            {tab === 'lp' && <LpTab tracked={tracked} snapshots={snapshots} onFollow={() => void toggleFollow()} />}
          </>
        )}
      </div>
    </>
  );
}
