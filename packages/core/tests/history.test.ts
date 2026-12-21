import { describe, expect, it } from 'vitest';
import { RiotClient } from '../src/riot/client.js';
import { RateLimiterRegistry as Reg } from '../src/riot/rateLimiter.js';
import { syncHistory, type MatchStore } from '../src/sync/history.js';
import type { MatchDto } from '../src/riot/types.js';
import { matchDto, participant } from './factories.js';
import { MemoryStorage, res, routerTransport } from './helpers.js';


function setup(ids: string[], missing: string[] = [], known: string[] = []) {
  const t = routerTransport((req) => {
    if (req.target !== 'riot') return undefined;
    if (req.path.endsWith('/ids')) return res(ids);
    const id = decodeURIComponent(req.path.split('/').pop()!);
    if (missing.includes(id)) return res({}, 404);
    return res(matchDto(id, [participant({ puuid: 'P' })]));
  });
  const saved: string[] = [];
  const store: MatchStore = {
    knownMatchIds: async (xs) => xs.filter((x) => known.includes(x)),
    saveMatch: async (_p, m: MatchDto) => void saved.push(m.metadata.matchId),
  };
  const client = new RiotClient({ transport: t, storage: new MemoryStorage(), limiters: new Reg() });
  return { t, store, saved, client };
}

describe('syncHistory', () => {
  it('ne télécharge que les parties inconnues et rapporte la progression', async () => {
    const { client, store, saved, t } = setup(['M1', 'M2', 'M3', 'M4'], [], ['M2', 'M4']);
    const seen: number[] = [];
    const p = await syncHistory({ client, store, platform: 'euw1', region: 'europe', puuid: 'P', onProgress: (x) => seen.push(x.done) });
    expect(saved.sort()).toEqual(['M1', 'M3']);
    expect(p).toEqual({ done: 4, total: 4, failed: 0 });
    expect(seen[0]).toBe(2); // d'emblée : les parties déjà connues
    expect(t.fn).toHaveBeenCalledTimes(3); // 1 liste d'ids + 2 détails
  });

  it('2e visite : plus aucune requête de détail', async () => {
    const { client, store, t } = setup(['M1', 'M2'], [], ['M1', 'M2']);
    await syncHistory({ client, store, platform: 'euw1', region: 'europe', puuid: 'P' });
    expect(t.fn).toHaveBeenCalledTimes(1);
  });

  it('saute les parties introuvables et peut être interrompue', async () => {
    const a = setup(['M1', 'M2'], ['M2']);
    expect(await syncHistory({ client: a.client, store: a.store, platform: 'euw1', region: 'europe', puuid: 'P' })).toMatchObject({ done: 1, failed: 1 });
    const b = setup(['M1', 'M2', 'M3']);
    await syncHistory({ client: b.client, store: b.store, platform: 'euw1', region: 'europe', puuid: 'P', signal: { aborted: true } });
    expect(b.saved).toEqual([]);
  });

  it('plafonne la demande à 100 parties', async () => {
    const { client, store, t } = setup([]);
    await syncHistory({ client, store, platform: 'euw1', region: 'europe', puuid: 'P', target: 500 });
    expect(t.fn.mock.calls[0]![0]).toMatchObject({ query: { count: '100' } });
  });
});
