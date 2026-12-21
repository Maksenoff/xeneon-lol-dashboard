import { Priority } from '../rateLimiter.js';
import type { RiotClient } from '../client.js';

/** SummonerDto — Summoner-V4 (icône de profil et niveau). */
export interface SummonerDto {
  puuid?: string;
  profileIconId: number;
  revisionDate?: number;
  summonerLevel: number;
}

/** GET /lol/summoner/v4/summoners/by-puuid/{puuid} (routage plateforme). */
export function getSummonerByPuuid(
  client: RiotClient,
  platform: string,
  puuid: string,
  priority: Priority = Priority.Visible,
): Promise<SummonerDto | null> {
  return client.get<SummonerDto>({
    host: platform,
    path: `/lol/summoner/v4/summoners/by-puuid/${encodeURIComponent(puuid)}`,
    methodKey: 'summoner-v4:by-puuid',
    ttlMs: 10 * 60_000,
    priority,
    notFoundAsNull: true,
  });
}
