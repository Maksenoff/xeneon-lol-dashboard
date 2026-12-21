import { useCallback, useEffect, useState } from 'react';
import { Link, useRoute } from 'wouter';
import { isPlatform, parseRiotId, snapshotChanged, type Platform, type RankSnapshotRow } from '@xeneon/core';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { ProgressBar } from '../components/ProgressBar';
import { RankBadge } from '../components/RankBadge';
import { Skeleton } from '../components/Skeleton';
import { StatTile } from '../components/StatTile';
import { Tabs } from '../components/Tabs';
import { cmpLabels, labels, liveLabels, t } from '../i18n/fr';
import { comparePath } from './Compare';
import { explainError } from '../platform/errors';
import { addFavorite, addRecent, addSnapshot, listFavorites, listSnapshots, removeFavorite, type PlayerRef } from '../platform/db';
import { riotClient } from '../platform/services';
import { loadProfileHeader, type ProfileHeader } from '../profile/loadProfile';
import { useSettings } from '../store/settings';
import { useAsync } from '../useAsync';
import { useDragon } from '../useDragon';
import { useGameRows } from '../useGameRows';
import { BestTab } from './profile/BestTab';
import { ChampionsTab } from './profile/ChampionsTab';
import { HabitsTab } from './profile/HabitsTab';
import { LpTab } from './profile/LpTab';
import { OverviewTab } from './profile/OverviewTab';

type TabId = 'overview' | 'champions' | 'habits' | 'best' | 'lp';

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
    <div className="container">
      {state.status === 'loading' && (
        <div className="card" aria-busy="true" aria-label={t.profile.loading}>
          <Skeleton height="var(--icon-size-lg)" />
          <div style={{ height: 'var(--space-3)' }} />
          <Skeleton height="var(--space-6)" width="40%" />
        </div>
      )}
      {state.status === 'error' && <ErrorState message={explainError(state.error)} onRetry={reload} />}
      {state.status === 'done' && state.data === null && <EmptyState message={t.profile.notFound} />}
      {state.status === 'done' && state.data && <Profile platform={platform} header={state.data} />}
    </div>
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

  // Historique de recherche + état « favori ».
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
  const tabs = (Object.keys(labels.tabs) as TabId[]).map((id) => ({ id, label: labels.tabs[id] }));
  const iconUrl = summoner ? dragon.imageUrls.profileIcon(summoner.profileIconId) : null;

  return (
    <>
      <div className="card profile-head">
        {iconUrl ? <img className="profile-head__icon" src={iconUrl} alt="" width={80} height={80} /> : <div className="profile-head__icon" aria-hidden />}
        <div className="profile-head__main">
          <h1>{account.gameName}<span className="muted"> #{account.tagLine}</span></h1>
          <div className="row">
            {summoner && <StatTile label={t.profile.level(summoner.summonerLevel)} value={platform.toUpperCase()} />}
            {tracked && <span className="chip">{labels.tracked}</span>}
            <Link className="nav__link" to={`/live/${platform}/${encodeURIComponent(`${account.gameName}#${account.tagLine}`)}`}>{liveLabels.title}</Link>
            {!isMine && me.ok && (
              <Link className="nav__link" to={comparePath(mine.my_platform, `${me.value.gameName}#${me.value.tagLine}`, platform, `${account.gameName}#${account.tagLine}`)}>{cmpLabels.withMe}</Link>
            )}
            {!isMine && <button onClick={() => void toggleFollow()}>{favorite ? labels.unfollow : labels.follow}</button>}
          </div>
        </div>
      </div>

      <div className="ranks">
        <RankBadge title={t.profile.soloDuo} entry={solo} />
        <RankBadge title={t.profile.flex} entry={flex} />
      </div>

      <div className="sync">
        {game.progress && (game.syncing || game.progress.failed > 0) && (
          <>
            <div className="muted small">
              {game.syncing ? labels.progress(game.progress.done, game.progress.total) : labels.progressDone(game.progress.done)}
              {game.progress.failed > 0 && ` · ${game.progress.failed} illisible(s)`}
            </div>
            {game.syncing && <ProgressBar done={game.progress.done} total={game.progress.total} />}
          </>
        )}
        {game.progress && !game.syncing && game.progress.failed === 0 && <div className="muted small">{labels.progressDone(game.progress.done)}</div>}
        {game.error && <ErrorState message={game.error} />}
      </div>

      <Tabs tabs={tabs} active={tab} onChange={setTab} />
      <div className="tab-panel">
        {game.rows === null ? (
          <div aria-busy="true"><Skeleton height="var(--space-6)" /><div style={{ height: 'var(--space-2)' }} /><Skeleton height="var(--space-6)" /><div style={{ height: 'var(--space-2)' }} /><Skeleton height="var(--space-6)" /></div>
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
