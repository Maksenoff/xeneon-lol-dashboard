import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RiotApiError, RiotClient, type RiotRequest } from '../src/riot/client.js';
import { RateLimiterRegistry } from '../src/riot/rateLimiter.js';
import { MemoryStorage, res, sequenceTransport, TEST_API_KEY } from './helpers.js';
import { TransportError, type HttpTransport } from '../src/ports/index.js';

const REQ: RiotRequest = { host: 'europe', path: '/test/v1/thing', methodKey: 'test', ttlMs: 60_000 };

describe('RiotClient', () => {
  let storage: MemoryStorage;

  beforeEach(() => {
    vi.useFakeTimers({ now: 1_000_000 });
    storage = new MemoryStorage();
  });
  afterEach(() => vi.useRealTimers());

  function client(transport: HttpTransport, maxRetries = 4) {
    return new RiotClient({ transport, storage, limiters: new RateLimiterRegistry(), maxRetries });
  }

  it('transmet hôte, chemin et paramètres au transport, sans clé ni URL complète', async () => {
    const t = sequenceTransport(res({ ok: 1 }));
    await client(t).get({ ...REQ, query: { count: 5, start: undefined } });
    const req = t.fn.mock.calls[0]![0];
    expect(req).toEqual({ target: 'riot', host: 'europe', path: '/test/v1/thing', query: { count: '5' } });
    expect(JSON.stringify(req)).not.toContain(TEST_API_KEY);
  });

  it('sert la 2e requête depuis le cache, puis refait l’appel après expiration', async () => {
    const t = sequenceTransport(res({ v: 1 }), res({ v: 2 }));
    const c = client(t);
    expect(await c.get(REQ)).toEqual({ v: 1 });
    expect(await c.get(REQ)).toEqual({ v: 1 });
    expect(t.fn).toHaveBeenCalledTimes(1);
    vi.setSystemTime(Date.now() + 61_000);
    expect(await c.get(REQ)).toEqual({ v: 2 });
    expect(t.fn).toHaveBeenCalledTimes(2);
  });

  it('une donnée immuable (ttl infini) n’expire jamais', async () => {
    const t = sequenceTransport(res({ v: 1 }));
    const c = client(t);
    await c.get({ ...REQ, ttlMs: Infinity });
    vi.setSystemTime(Date.now() + 365 * 24 * 3600_000);
    expect(await c.get({ ...REQ, ttlMs: Infinity })).toEqual({ v: 1 });
    expect(t.fn).toHaveBeenCalledTimes(1);
  });

  it('ne met rien en cache quand ttl = 0', async () => {
    const t = sequenceTransport(res({ v: 1 }), res({ v: 2 }));
    const c = client(t);
    await c.get({ ...REQ, ttlMs: 0 });
    expect(await c.get({ ...REQ, ttlMs: 0 })).toEqual({ v: 2 });
  });

  it('fusionne deux requêtes identiques simultanées', async () => {
    const t = sequenceTransport(res({ v: 1 }));
    const c = client(t);
    const [a, b] = await Promise.all([c.get(REQ), c.get(REQ)]);
    expect(a).toEqual(b);
    expect(t.fn).toHaveBeenCalledTimes(1);
  });

  it('sur 429, attend Retry-After puis réessaie', async () => {
    const t = sequenceTransport(
      res({ status: { status_code: 429 } }, 429, { 'retry-after': '3', 'x-rate-limit-type': 'application' }),
      res({ v: 'ok' }),
    );
    const start = Date.now();
    const p = client(t).get(REQ);
    await vi.advanceTimersByTimeAsync(2_900);
    expect(t.fn).toHaveBeenCalledTimes(1); // toujours bloqué
    await vi.advanceTimersByTimeAsync(300);
    expect(await p).toEqual({ v: 'ok' });
    expect(t.fn).toHaveBeenCalledTimes(2);
    expect(Date.now() - start).toBeGreaterThanOrEqual(3_000);
  });

  it('sur 429 « service » sans type, attend quand même Retry-After', async () => {
    const t = sequenceTransport(res(null, 429, { 'retry-after': '2' }), res({ v: 1 }));
    const p = client(t).get(REQ);
    await vi.advanceTimersByTimeAsync(2_100);
    expect(await p).toEqual({ v: 1 });
  });

  it('renvoie null sur 404 attendu et le met en cache', async () => {
    const t = sequenceTransport(res({ status: { status_code: 404 } }, 404));
    const c = client(t);
    expect(await c.get({ ...REQ, notFoundAsNull: true })).toBeNull();
    expect(await c.get({ ...REQ, notFoundAsNull: true })).toBeNull();
    expect(t.fn).toHaveBeenCalledTimes(1);
  });

  it('ne réessaie pas sur 403 et explique la clé expirée', async () => {
    const t = sequenceTransport(res({}, 403));
    await expect(client(t).get(REQ)).rejects.toThrow(/expire après 24 h/);
    expect(t.fn).toHaveBeenCalledTimes(1);
  });

  it('401 : clé inconnue, pas de nouvel essai', async () => {
    const t = sequenceTransport(res({}, 401));
    const p = client(t).get(REQ);
    await expect(p).rejects.toMatchObject({ status: 401 });
    expect(t.fn).toHaveBeenCalledTimes(1);
  });

  it('réessaie les 5xx avec backoff', async () => {
    const t = sequenceTransport(res({}, 503), res({}, 500), res({ v: 1 }));
    const p = client(t).get(REQ);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(await p).toEqual({ v: 1 });
    expect(t.fn).toHaveBeenCalledTimes(3);
  });

  it('ne réessaie pas une erreur de transport non réessayable (ex. pas de clé)', async () => {
    const t = sequenceTransport(new TransportError('Aucune clé', 'no_key', false));
    await expect(client(t).get(REQ)).rejects.toMatchObject({ code: 'no_key' });
    expect(t.fn).toHaveBeenCalledTimes(1);
  });

  it('réessaie après une erreur réseau', async () => {
    const t = sequenceTransport(new Error('réseau coupé'), res({ v: 1 }));
    const p = client(t).get(REQ);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(await p).toEqual({ v: 1 });
  });

  it('après épuisement des essais, sert la valeur expirée du cache', async () => {
    const t = sequenceTransport(res({ v: 'old' }), ...Array.from({ length: 3 }, () => res({}, 503)));
    const c = client(t, 2);
    await c.get(REQ);
    vi.setSystemTime(Date.now() + 120_000);
    const p = c.get(REQ);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await p).toEqual({ v: 'old' });
  });

  it('lève RiotApiError si rien en cache après épuisement des essais', async () => {
    const t = sequenceTransport(...Array.from({ length: 3 }, () => res({}, 503)));
    const p = client(t, 2).get(REQ);
    const assertion = expect(p).rejects.toBeInstanceOf(RiotApiError);
    await vi.advanceTimersByTimeAsync(10_000);
    await assertion;
  });

  it('refuse un hôte de routage invalide', async () => {
    await expect(client(sequenceTransport()).get({ ...REQ, host: 'evil.com/x' })).rejects.toThrow(/invalide/);
  });
});
