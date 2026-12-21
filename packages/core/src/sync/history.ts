/**
 * Chargement progressif de l'historique : ids des 100 dernières parties → détails manquants uniquement.
 * Les 20 plus récentes en priorité `Visible`, le reste en `Background`, sans bloquer l'interface.
 * À la 2e visite, tout vient du stockage local : aucune requête de détail.
 */
import { matchToRows, type GameRow } from '../analytics/rows.js';
import { RiotApiError, type RiotClient } from '../riot/client.js';
import { getMatch, getMatchIds } from '../riot/endpoints/match.js';
import { Priority } from '../riot/rateLimiter.js';
import type { MatchDto } from '../riot/types.js';

export interface MatchStore {
  /** Parmi `ids`, ceux déjà stockés. */
  knownMatchIds(ids: string[]): Promise<string[]>;
  saveMatch(platform: string, match: MatchDto, rows: GameRow[]): Promise<void>;
}

export interface SyncProgress {
  /** Parties disponibles localement (déjà connues + téléchargées). */
  done: number;
  total: number;
  /** Parties illisibles (404, erreur Riot) ignorées. */
  failed: number;
}

export interface SyncOptions {
  client: RiotClient;
  store: MatchStore;
  platform: string;
  region: string;
  puuid: string;
  target?: number;
  firstBatch?: number;
  concurrency?: number;
  signal?: { aborted: boolean };
  onProgress?: (p: SyncProgress) => void;
}

export async function syncHistory(opts: SyncOptions): Promise<SyncProgress> {
  const { client, store, platform, region, puuid, signal } = opts;
  const target = Math.min(opts.target ?? 100, 100);
  const firstBatch = opts.firstBatch ?? 20;
  const concurrency = opts.concurrency ?? 4;

  const ids = await getMatchIds(client, region, puuid, { count: target }, Priority.UserAction);
  const known = new Set(await store.knownMatchIds(ids));
  const progress: SyncProgress = { done: known.size, total: ids.length, failed: 0 };
  opts.onProgress?.({ ...progress });

  const queue = ids.map((id, index) => ({ id, index })).filter((x) => !known.has(x.id));

  async function worker(): Promise<void> {
    for (;;) {
      if (signal?.aborted) return;
      const next = queue.shift();
      if (!next) return;
      const priority = next.index < firstBatch ? Priority.Visible : Priority.Background;
      try {
        const match = await getMatch(client, region, next.id, priority);
        if (match) {
          await store.saveMatch(platform, match, matchToRows(match));
          progress.done++;
        } else progress.failed++;
      } catch (err) {
        // Clé refusée : inutile de continuer. Autre erreur : on saute cette partie.
        if (err instanceof RiotApiError && (err.status === 401 || err.status === 403)) throw err;
        progress.failed++;
      }
      opts.onProgress?.({ ...progress });
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, queue.length) }, worker));
  return progress;
}
