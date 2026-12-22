/**
 * Historique classé d'une saison : pagine les identifiants de parties d'une file depuis une date, puis
 * télécharge celles qu'on n'a pas encore, en priorité `Background`. Sert à reconstituer la courbe de LP.
 */
import { matchToRows } from '../analytics/rows.js';
import { RiotApiError, type RiotClient } from '../riot/client.js';
import { getMatch, getMatchIds } from '../riot/endpoints/match.js';
import { Priority } from '../riot/rateLimiter.js';
import type { MatchStore, SyncProgress } from './history.js';

export interface RankedSyncOptions {
  client: RiotClient;
  store: MatchStore;
  platform: string;
  region: string;
  puuid: string;
  /** 420 = Solo/Duo, 440 = Flex. */
  queue: number;
  /** Début de la période, en secondes epoch. */
  startTime: number;
  /** Plafond de sécurité (défaut 1000). */
  maxGames?: number;
  concurrency?: number;
  signal?: { aborted: boolean };
  onProgress?: (p: SyncProgress) => void;
}

export async function syncRankedSeason(opts: RankedSyncOptions): Promise<SyncProgress> {
  const { client, store, platform, region, puuid, signal } = opts;
  const max = opts.maxGames ?? 1000;

  // 1. Identifiants, 100 par page, du plus récent au plus ancien.
  const ids: string[] = [];
  for (let start = 0; start < max; start += 100) {
    if (signal?.aborted) break;
    const page = await getMatchIds(client, region, puuid, { queue: opts.queue, startTime: opts.startTime, start, count: 100 }, Priority.Background);
    ids.push(...page);
    if (page.length < 100) break;
  }

  const known = new Set(await store.knownMatchIds(ids));
  const progress: SyncProgress = { done: known.size, total: ids.length, failed: 0 };
  opts.onProgress?.({ ...progress });
  const queue = ids.filter((id) => !known.has(id));

  async function worker(): Promise<void> {
    for (;;) {
      if (signal?.aborted) return;
      const id = queue.shift();
      if (!id) return;
      try {
        const match = await getMatch(client, region, id, Priority.Background);
        if (match) {
          await store.saveMatch(platform, match, matchToRows(match));
          progress.done++;
        } else progress.failed++;
      } catch (err) {
        if (err instanceof RiotApiError && (err.status === 401 || err.status === 403)) throw err;
        progress.failed++;
      }
      opts.onProgress?.({ ...progress });
    }
  }
  await Promise.all(Array.from({ length: Math.min(opts.concurrency ?? 4, queue.length) }, worker));
  return progress;
}
