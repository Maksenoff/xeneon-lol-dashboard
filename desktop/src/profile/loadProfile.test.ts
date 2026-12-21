import { describe, expect, it } from 'vitest';
import { RateLimiterRegistry, RiotClient, type CacheEntry, type HttpRequest, type HttpResponse, type Storage } from '@xeneon/core';
import { loadProfileHeader } from './loadProfile';

const memory: Storage = (() => {
  const m = new Map<string, CacheEntry>();
  return {
    cacheGet: async (k) => m.get(k),
    cacheGetAny: async (k) => m.get(k),
    cacheSet: async (k, status, body) => void m.set(k, { status, body, fetchedAt: 0, expiresAt: null }),
    cachePurge: async () => 0,
  };
})();

function client(handler: (req: HttpRequest) => HttpResponse) {
  return new RiotClient({ transport: { request: async (r) => handler(r) }, storage: memory, limiters: new RateLimiterRegistry() });
}
const ok = (b: unknown): HttpResponse => ({ status: 200, headers: {}, body: JSON.stringify(b) });

describe('loadProfileHeader (réponses Riot simulées)', () => {
  it('assemble compte, niveau et rangs solo/flex', async () => {
    const calls: string[] = [];
    const c = client((req) => {
      if (req.target !== 'riot') throw new Error('hôte inattendu');
      calls.push(`${req.host}${req.path}`);
      if (req.path.includes('/accounts/by-riot-id/')) return ok({ puuid: 'P1', gameName: 'Mak', tagLine: 'EUW' });
      if (req.path.includes('/summoners/by-puuid/')) return ok({ profileIconId: 12, summonerLevel: 321 });
      return ok([
        { queueType: 'RANKED_FLEX_SR', tier: 'GOLD', rank: 'I', leaguePoints: 10, wins: 5, losses: 4 },
        { queueType: 'RANKED_SOLO_5x5', tier: 'EMERALD', rank: 'II', leaguePoints: 55, wins: 60, losses: 50 },
      ]);
    });
    const res = await loadProfileHeader(c, 'euw1', { gameName: 'Mak', tagLine: 'EUW' });
    expect(res?.summoner?.summonerLevel).toBe(321);
    expect(res?.solo?.tier).toBe('EMERALD');
    expect(res?.flex?.tier).toBe('GOLD');
    expect(calls[0]).toBe('europe/riot/account/v1/accounts/by-riot-id/Mak/EUW'); // compte : région
    expect(calls.slice(1).every((x) => x.startsWith('euw1/'))).toBe(true); // reste : plateforme
  });

  it('renvoie null si le compte n’existe pas (404)', async () => {
    const c = client(() => ({ status: 404, headers: {}, body: '{}' }));
    expect(await loadProfileHeader(c, 'euw1', { gameName: 'Nobody', tagLine: 'ZZZ' })).toBeNull();
  });
});
