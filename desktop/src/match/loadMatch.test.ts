import { describe, expect, it, vi } from 'vitest';
import { COMPACT_VERSION, RateLimiterRegistry, RiotClient, type CacheEntry, type HttpRequest, type HttpResponse, type MatchDto, type Storage } from '@xeneon/core';
import { loadCompactTimeline, loadMatch, type MatchDeps } from './loadMatch';

const storage: Storage = { cacheGet: async () => undefined, cacheGetAny: async () => undefined, cacheSet: async () => {}, cachePurge: async () => 0 } satisfies Storage & Record<string, unknown>;
void ({} as CacheEntry);

const part = (i: number) => ({ puuid: `P${i}`, teamId: i <= 5 ? 100 : 200, championId: i, championName: 'X', teamPosition: 'TOP', win: i <= 5, kills: 1, deaths: 1, assists: 1, totalMinionsKilled: 1, neutralMinionsKilled: 0, visionScore: 1, goldEarned: 1, totalDamageDealtToChampions: 1 });
const MATCH = { metadata: { matchId: 'EUW1_1', participants: [] }, info: { queueId: 420, gameCreation: 0, gameStartTimestamp: 0, gameDuration: 600, participants: Array.from({ length: 10 }, (_, i) => part(i + 1)) } } as MatchDto;
const TL = { metadata: { matchId: 'EUW1_1', participants: [] }, info: { frameInterval: 60000, participants: Array.from({ length: 10 }, (_, i) => ({ participantId: i + 1, puuid: `P${i + 1}` })), frames: [{ timestamp: 0, participantFrames: {}, events: [] }] } };

function deps(handler: (r: HttpRequest) => HttpResponse, store: { raw?: string; compact?: string } = {}) {
  const calls: string[] = [];
  const d: MatchDeps = {
    client: new RiotClient({ transport: { request: async (r) => (calls.push(r.target === 'riot' ? r.path : r.path), handler(r)) }, storage, limiters: new RateLimiterRegistry() }),
    getRaw: async () => store.raw ?? null,
    save: vi.fn(async () => {}),
    getCompact: async () => store.compact ?? null,
    saveCompact: vi.fn(async () => {}),
  };
  return { d, calls };
}
const ok = (b: unknown): HttpResponse => ({ status: 200, headers: {}, body: JSON.stringify(b) });

describe('loadMatch / loadCompactTimeline', () => {
  it('lit la partie en local sans appeler Riot', async () => {
    const { d, calls } = deps(() => ok({}), { raw: JSON.stringify(MATCH) });
    expect((await loadMatch(d, 'euw1', 'EUW1_1'))?.metadata.matchId).toBe('EUW1_1');
    expect(calls).toEqual([]);
  });

  it('télécharge puis stocke une partie inconnue (région de routage europe)', async () => {
    const { d, calls } = deps(() => ok(MATCH));
    await loadMatch(d, 'euw1', 'EUW1_1');
    expect(calls).toEqual(['/lol/match/v5/matches/EUW1_1']);
    expect(d.save).toHaveBeenCalledTimes(1);
  });

  it('renvoie null si la partie n’existe pas', async () => {
    const { d } = deps(() => ({ status: 404, headers: {}, body: '{}' }));
    expect(await loadMatch(d, 'euw1', 'EUW1_X')).toBeNull();
  });

  it('stocke la timeline COMPACTE (pas le brut) et la relit ensuite sans requête', async () => {
    const first = deps(() => ok(TL));
    const compact = await loadCompactTimeline(first.d, 'euw1', MATCH);
    expect(compact?.v).toBe(COMPACT_VERSION);
    expect(first.d.saveCompact).toHaveBeenCalledTimes(1);
    const saved = (first.d.saveCompact as ReturnType<typeof vi.fn>).mock.calls[0]![1] as string;
    expect(saved).not.toContain('participantFrames');

    const second = deps(() => ok({}), { compact: saved });
    expect((await loadCompactTimeline(second.d, 'euw1', MATCH))?.v).toBe(COMPACT_VERSION);
    expect(second.calls).toEqual([]);
  });
});
