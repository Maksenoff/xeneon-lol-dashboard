import { useEffect, useMemo, useRef, useState } from 'react';
import { useRoute } from 'wouter';
import { Priority, getLeagueEntries, isPlatform, matchScores, matchToRows, type GameRow, type LeagueEntryDto, type MatchDto, type Platform } from '@xeneon/core';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { Skeleton } from '../components/Skeleton';
import { matchLabels as ML, partieLabels as L, t } from '../i18n/fr';
import { getCompactTimeline, getMatchRaw, matchStore, saveCompactTimeline } from '../platform/db';
import { explainError } from '../platform/errors';
import { riotClient } from '../platform/services';
import { loadCompactTimeline, loadMatch, type MatchDeps } from '../match/loadMatch';
import { RANK_TTL_MS } from '../profile/loadProfile';
import { useSettings } from '../store/settings';
import { useAsync } from '../useAsync';
import { useDragon } from '../useDragon';
import { Tabs } from '../ui/Tabs';
import { useCascade } from '../ui/mouvement';
import { MatchEntete } from './match/MatchEntete';
import { OngletDeroule } from './match/OngletDeroule';
import { OngletDuels } from './match/OngletDuels';
import { OngletEquipes } from './match/OngletEquipes';
import { perspective } from './match/donnees';

const deps: MatchDeps = { client: riotClient, getRaw: getMatchRaw, save: matchStore.saveMatch, getCompact: getCompactTimeline, saveCompact: saveCompactTimeline };
type Onglet = 'teams' | 'duels' | 'timeline';
const ORDRE: Onglet[] = ['teams', 'duels', 'timeline'];

export function Match() {
  const [, params] = useRoute('/match/:platform/:matchId');
  const platform = params?.platform ?? '';
  const matchId = params?.matchId ?? '';
  const [state, reload] = useAsync(async () => (isPlatform(platform) ? loadMatch(deps, platform, matchId) : null), [platform, matchId]);

  if (!isPlatform(platform)) return <ErrorState message={t.errors.generic} />;
  if (state.status === 'loading') return <div className="stack" aria-busy="true" aria-label={ML.loading}><Skeleton height="14rem" radius="0" /><Skeleton height="22rem" radius="14px" /></div>;
  if (state.status === 'error') return <ErrorState message={explainError(state.error)} onRetry={reload} />;
  if (!state.data) return <EmptyState icon="search" message={t.profile.notFound} />;
  return <PostGame platform={platform} match={state.data} />;
}

function useRanks(platform: Platform, rows: GameRow[]): Map<string, LeagueEntryDto | null> {
  const [ranks, setRanks] = useState<Map<string, LeagueEntryDto | null>>(new Map());
  useEffect(() => {
    let live = true;
    // Rangs actuels des 10 joueurs : « écran affiché », mis en cache 5 min.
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

function PostGame({ platform, match }: { platform: Platform; match: MatchDto }) {
  const { dragon } = useDragon();
  const monId = useSettings((s) => s.settings.my_riot_id).toLowerCase();
  const rows = useMemo(() => matchToRows(match), [match]);
  const scores = useMemo(() => new Map(matchScores(rows).map((s) => [s.puuid, s])), [rows]);
  const [tl] = useAsync(() => loadCompactTimeline(deps, platform, match).catch(() => null), [match.metadata.matchId]);
  const ranks = useRanks(platform, rows);
  const compact = tl.status === 'done' ? tl.data : null;
  const vue = useMemo(() => perspective(rows, monId, scores), [rows, monId, scores]);
  const moi = monId !== '' && monId === `${vue.riotIdName ?? ''}#${vue.riotIdTag ?? ''}`.toLowerCase();
  const [onglet, setOnglet] = useState<Onglet>('teams');
  const [sens, setSens] = useState(0);
  const zone = useRef<HTMLDivElement>(null);
  useCascade(zone, onglet, sens);
  const change = (n: Onglet) => {
    setSens(Math.sign(ORDRE.indexOf(n) - ORDRE.indexOf(onglet)));
    setOnglet(n);
  };
  const retour = `/summoner/${platform}/${encodeURIComponent(`${vue.riotIdName ?? ''}#${vue.riotIdTag ?? ''}`)}`;
  const tabs = ORDRE.map((id) => ({ id, label: L.tabs[id] }));

  return (
    <div className="partie">
      <MatchEntete match={match} vue={vue} score={scores.get(vue.puuid)} dragon={dragon} compact={compact} retour={retour} />
      <div className="partie__corps-onglets">
        <Tabs tabs={tabs} active={onglet} onChange={change} />
        <div ref={zone} key={onglet}>
          {onglet === 'teams' && <OngletEquipes rows={rows} match={match} dragon={dragon} ranks={ranks} scores={scores} moiPuuid={moi ? vue.puuid : null} />}
          {onglet === 'duels' && <OngletDuels rows={rows} dragon={dragon} compact={compact} />}
          {onglet === 'timeline' && <OngletDeroule compact={compact} rows={rows} dragon={dragon} chargement={tl.status === 'loading'} />}
        </div>
      </div>
    </div>
  );
}
