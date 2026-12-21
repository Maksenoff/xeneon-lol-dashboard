import { Priority } from '../rateLimiter.js';
import type { RiotClient } from '../client.js';
import type { MatchDto, MatchTimelineDto } from '../types.js';

export interface MatchIdsQuery {
  startTime?: number; // secondes epoch
  endTime?: number; // secondes epoch
  queue?: number;
  start?: number;
  count?: number; // 0..100
}

/** GET /lol/match/v5/matches/by-puuid/{puuid}/ids (routage régional). Plus récent en premier. */
export async function getMatchIds(
  client: RiotClient,
  region: string,
  puuid: string,
  query: MatchIdsQuery,
  priority: Priority = Priority.Visible,
): Promise<string[]> {
  const ids = await client.get<string[]>({
    host: region,
    path: `/lol/match/v5/matches/by-puuid/${encodeURIComponent(puuid)}/ids`,
    query: { ...query },
    methodKey: 'match-v5:ids',
    ttlMs: 30_000,
    priority,
  });
  return ids ?? [];
}

/**
 * GET /lol/match/v5/matches/{matchId}. Une partie terminée est immuable : cache sans expiration.
 */
export function getMatch(
  client: RiotClient,
  region: string,
  matchId: string,
  priority: Priority = Priority.Visible,
): Promise<MatchDto | null> {
  return client.get<MatchDto>({
    host: region,
    path: `/lol/match/v5/matches/${encodeURIComponent(matchId)}`,
    methodKey: 'match-v5:match',
    ttlMs: Infinity,
    priority,
    notFoundAsNull: true,
  });
}

/**
 * GET /lol/match/v5/matches/{matchId}/timeline. Réponse lourde : jamais mise en cache brute,
 * l'appelant en dérive une version compacte qu'il stocke lui-même.
 */
export function getMatchTimeline(
  client: RiotClient,
  region: string,
  matchId: string,
  priority: Priority = Priority.UserAction,
): Promise<MatchTimelineDto | null> {
  return client.get<MatchTimelineDto>({
    host: region,
    path: `/lol/match/v5/matches/${encodeURIComponent(matchId)}/timeline`,
    methodKey: 'match-v5:timeline',
    ttlMs: 0,
    priority,
    notFoundAsNull: true,
  });
}
