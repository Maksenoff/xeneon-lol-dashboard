import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useRoute } from 'wouter';
import { championStats, computePlayerTags, isPlatform, parseRiotId, snapshotChanged, type Platform, type RankSnapshotRow } from '@xeneon/core';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { Skeleton } from '../components/Skeleton';
import { REGION_LONGUE, labels, profilLabels as P, t } from '../i18n/fr';
import { explainError } from '../platform/errors';
import { addFavorite, addRecent, addSnapshot, listFavorites, listSnapshots, removeFavorite, type PlayerRef } from '../platform/db';
import { riotClient } from '../platform/services';
import { loadProfileHeader, type ProfileHeader } from '../profile/loadProfile';
import type { DataDragon, GameRow } from '@xeneon/core';
import { useSettings } from '../store/settings';
import { useAsync } from '../useAsync';
import { useDragon } from '../useDragon';
import { useGameRows } from '../useGameRows';
import { Icon } from '../ui/Icon';
import { Illustration } from '../ui/Illustration';
import { Tabs } from '../ui/Tabs';
import { Tag } from '../ui/Tag';
import { Tooltip } from '../ui/Tooltip';
import { useCascade } from '../ui/mouvement';
import { comparePath } from './Compare';
import { ProfilRail } from './profile/ProfilRail';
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
        <div className="profil profil--charge" aria-busy="true" aria-label={t.profile.loading}>
          <div className="profil__tete"><Skeleton width="116px" height="116px" radius="26px" /><div className="stack" style={{ flex: 1 }}><Skeleton width="40%" height="3rem" radius="12px" /><Skeleton width="60%" height="1.4rem" radius="8px" /></div></div>
          <div className="profil__corps"><div className="profil__rail"><Skeleton height="16rem" radius="18px" /><Skeleton height="9rem" radius="18px" /></div><Skeleton height="34rem" radius="18px" /></div>
        </div>
      )}
      {state.status === 'error' && <ErrorState message={explainError(state.error)} onRetry={reload} />}
      {state.status === 'done' && state.data === null && <EmptyState icon="search" message={t.profile.notFound} />}
      {state.status === 'done' && state.data && <Profile platform={platform} header={state.data} />}
    </>
  );
}

/** Dix dernières parties : visages des champions, barre bleue (victoire) ou rouge (défaite) dessous. */
function DixDernieres({ rows, dragon }: { rows: GameRow[]; dragon: DataDragon }) {
  const dix = rows.filter((r) => !r.remake).slice(0, 10);
  if (dix.length === 0) return null;
  const v = dix.filter((r) => r.win).length;
  const libelle = P.lastTen(v, dix.length - v);
  return (
    <div className="forme10">
      <div className="forme10__faces" role="img" aria-label={libelle}>
        {dix.map((r) => (
          <Tooltip key={r.matchId} focusable={false} content={`${r.win ? 'Victoire' : 'Défaite'} · ${dragon.championName(r.championId) ?? r.championName} · ${r.kills}/${r.deaths}/${r.assists}`}>
            <span className="forme10__case">
              {dragon.imageUrls.champion(r.championId) ? <img src={dragon.imageUrls.champion(r.championId)!} alt="" width={30} height={30} draggable={false} /> : <span className="forme10__vide" />}
              <span className={`forme10__barre forme10__barre--${r.win ? 'win' : 'loss'}`} />
            </span>
          </Tooltip>
        ))}
      </div>
      <span className="forme10__texte">{libelle}</span>
    </div>
  );
}

function Profile({ platform, header }: { platform: Platform; header: ProfileHeader }) {
  const { account, summoner, solo, flex } = header;
  const puuid = account.puuid;
  const { dragon, ready } = useDragon();
  const mine = useSettings((s) => s.settings);
  const [tab, setTab] = useState<TabId>('overview');
  const [sens, setSens] = useState(0);
  const [champion, setChampion] = useState('');
  const [favorite, setFavorite] = useState(false);
  const [snapshots, setSnapshots] = useState<RankSnapshotRow[]>([]);
  const game = useGameRows(platform, puuid);
  const panneau = useRef<HTMLDivElement>(null);

  const me = parseRiotId(mine.my_riot_id);
  const isMine =
    me.ok && mine.my_platform === platform && me.value.gameName.toLowerCase() === (account.gameName ?? '').toLowerCase() && me.value.tagLine.toLowerCase() === (account.tagLine ?? '').toLowerCase();
  const tracked = favorite || isMine;
  const ref: PlayerRef = { puuid, gameName: account.gameName ?? '', tagLine: account.tagLine ?? '', platform, iconId: summoner?.profileIconId ?? null };

  useEffect(() => {
    void addRecent(ref);
    void listFavorites().then((l) => {
      const estFavori = l.some((f) => f.puuid === puuid);
      setFavorite(estFavori);
      if (estFavori) void addFavorite(ref); // rafraîchit l'icône d'un favori, sans changer sa date d'ajout
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [puuid]);

  // Relevés de rang réels : uniquement pour les comptes suivis.
  useEffect(() => {
    let live = true;
    void (async () => {
      if (tracked) {
        const existing = await listSnapshots(puuid);
        for (const [queueType, entry] of [['RANKED_SOLO_5x5', solo], ['RANKED_FLEX_SR', flex]] as const) {
          if (!entry) continue;
          const next = { queueType, tier: entry.tier, division: entry.rank, lp: entry.leaguePoints, wins: entry.wins, losses: entry.losses, takenAt: Date.now() };
          const last = existing.filter((s) => s.queueType === queueType).at(-1);
          if (snapshotChanged(last, next)) await addSnapshot({ puuid, queueType, tier: next.tier, division: next.division, lp: next.lp, wins: next.wins, losses: next.losses });
        }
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
  const tags = useMemo(() => computePlayerTags(rows).slice(0, 7), [rows]);
  const tabs = (Object.keys(labels.tabs) as TabId[]).map((id) => ({ id, label: labels.tabs[id] }));
  const iconUrl = summoner ? dragon.imageUrls.profileIcon(summoner.profileIconId) : null;
  const riotId = `${account.gameName}#${account.tagLine}`;
  const roleTexte = main?.mainRole ? (main.mainRole === 'BOTTOM' ? 'ADC' : (labels.roles[main.mainRole] ?? '').toLowerCase()) : '';
  const idTabs = tabs.map((x) => x.id);
  const changeTab = (next: TabId) => {
    setSens(Math.sign(idTabs.indexOf(next) - idTabs.indexOf(tab)));
    setTab(next);
  };
  useCascade(panneau, tab, sens);

  return (
    <div className="profil">
      <div className="bandeau" aria-hidden>
        <div className="bandeau__image"><Illustration dragon={dragon} championId={main?.championId} position="50% 22%" /></div>
      </div>

      <section className="profil__tete" aria-label="Joueur">
        <div className="profil__identite">
          <div className="avatar-or">
            {iconUrl ? <img src={iconUrl} alt="" width={116} height={116} draggable={false} /> : <span className="skeleton" style={{ width: '100%', height: '100%', borderRadius: 23 }} />}
            {summoner && <span className="avatar-or__niveau">{summoner.summonerLevel}</span>}
          </div>
          <div className="profil__texte">
            <h1 className="profil__nom">{account.gameName}<span>#{account.tagLine}</span></h1>
            <div className="profil__meta">
              {tracked && <span className="profil__moi"><Icon name="star" size={16} filled />{isMine ? P.mine : labels.tracked}</span>}
              <span>{REGION_LONGUE[platform] ?? platform.toUpperCase()}</span>
              {main && <span>{P.playsMostly(dragon.championName(main.championId) ?? main.championName, roleTexte)}</span>}
            </div>
            {tags.length > 0 && <div className="profil__tags">{tags.map((tg) => <Tag key={tg.id} label={tg.label} level={tg.level} hint={tg.hint} explain={tg.explain} />)}</div>}
          </div>
        </div>
        <div className="profil__droite">
          <DixDernieres rows={rows} dragon={dragon} />
          <div className="profil__actions">
            {!isMine && me.ok && <Link className="btn-ghost" to={comparePath(mine.my_platform, `${me.value.gameName}#${me.value.tagLine}`, platform, riotId)}>{t.nav.compareWithMe}</Link>}
            {!isMine && <button type="button" className="btn-ghost" onClick={() => void toggleFollow()} aria-pressed={favorite}><Icon name="star" size={16} filled={favorite} />{favorite ? labels.unfollow : labels.follow}</button>}
            <Link className="btn-or" to={`/live/${platform}/${encodeURIComponent(riotId)}`}><Icon name="live" size={18} />{P.liveButton}</Link>
          </div>
        </div>
      </section>

      <div className="profil__corps">
        <ProfilRail solo={solo} flex={flex} rows={rows} dragon={dragon} onPickChampion={(id) => { setChampion(String(id)); changeTab('overview'); }} />
        <div className="profil__main">
          {game.syncing && game.progress && (
            <div className="sync__row reveal" role="status">
              <Icon name="refresh" size={14} className="spin" />
              <span className="xs muted">{labels.progress(game.progress.done, game.progress.total)}</span>
              <div className="progress grow"><div className="progress__fill" style={{ width: `${game.progress.total ? (game.progress.done / game.progress.total) * 100 : 0}%` }} /></div>
            </div>
          )}
          {game.error && <ErrorState message={game.error} />}
          <Tabs tabs={tabs} active={tab} onChange={changeTab} />
          <div ref={panneau} key={tab}>
            {game.rows === null ? (
              <div className="stack" aria-busy="true">{[0, 1, 2, 3].map((i) => <Skeleton key={i} height="6rem" radius="14px" />)}</div>
            ) : (
              <>
                {tab === 'overview' && <OverviewTab rows={rows} dragon={dragon} platform={platform} champion={champion} setChampion={setChampion} key={ready ? 'r' : 'n'} />}
                {tab === 'champions' && <ChampionsTab rows={rows} dragon={dragon} platform={platform} puuid={puuid} />}
                {tab === 'habits' && <HabitsTab rows={rows} />}
                {tab === 'best' && <BestTab rows={rows} dragon={dragon} platform={platform} />}
                {tab === 'lp' && <LpTab rows={rows} solo={solo} flex={flex} snapshots={snapshots} tracked={tracked} platform={platform} puuid={puuid} dragon={dragon} onFollow={() => void toggleFollow()} onRowsChanged={game.reload} />}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
