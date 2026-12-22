import { invoke } from '@tauri-apps/api/core';
import type { GameRow, MatchDto, MatchStore, RankSnapshotRow } from '@xeneon/core';

export interface PlayerRef {
  puuid: string;
  gameName: string;
  tagLine: string;
  platform: string;
  /** Date d'ajout (favoris) ou de dernière recherche (récents), en ms. */
  at?: number;
  /** Icône de profil du compte (Summoner-V4), si connue. */
  iconId?: number | null;
}

/** Stockage des parties via les commandes Rust. */
export const matchStore: MatchStore = {
  knownMatchIds: (ids) => invoke<string[]>('match_known', { ids }),
  async saveMatch(platform, match: MatchDto, rows: GameRow[]) {
    const first = rows[0];
    if (!first) return;
    await invoke('match_save', {
      m: {
        matchId: match.metadata.matchId,
        platform,
        queueId: match.info.queueId,
        gameStart: first.gameStart,
        gameEnd: first.gameEnd,
        durationS: match.info.gameDuration,
        gameVersion: match.info.gameVersion ?? null,
        rawJson: JSON.stringify(match),
        rows,
      },
    });
  },
};

export const loadPlayerRows = (puuid: string, limit = 3000) => invoke<GameRow[]>('player_rows', { puuid, limit });
export const listFavorites = () => invoke<PlayerRef[]>('favorites_list');
export const addFavorite = (player: PlayerRef) => invoke('favorite_add', { player });
export const removeFavorite = (puuid: string) => invoke('favorite_remove', { puuid });
export const listRecents = () => invoke<PlayerRef[]>('recents_list');
export const addRecent = (player: PlayerRef) => invoke('recent_add', { player });
export const listSnapshots = (puuid: string) => invoke<RankSnapshotRow[]>('snapshots_list', { puuid });
export const addSnapshot = (s: { puuid: string; queueType: string; tier: string; division: string; lp: number; wins: number; losses: number }) =>
  invoke('snapshot_add', { s });

export const getMatchRaw = (matchId: string) => invoke<string | null>('match_raw', { matchId });
export const getCompactTimeline = (matchId: string) => invoke<string | null>('timeline_get', { matchId });
export const saveCompactTimeline = (matchId: string, compactJson: string) => invoke<void>('timeline_save', { matchId, compactJson });

export interface VsStats {
  games: number;
  wins: number;
  laneGames: number;
  laneWins: number;
}
export const vsChampion = (me: string, championId: number) => invoke<VsStats>('vs_champion', { me, championId });
