import { vi } from 'vitest';
import type { CacheEntry, HttpRequest, HttpResponse, HttpTransport, Storage } from '../src/ports/index.js';

export const TEST_API_KEY = 'RGAPI-test-key-not-real';

export function res(body: unknown, status = 200, headers: Record<string, string> = {}): HttpResponse {
  return { status, headers, body: body === null ? '' : JSON.stringify(body) };
}

/** Stockage en mémoire, horloge injectable (fonctionne avec les faux timers de vitest). */
export class MemoryStorage implements Storage {
  private map = new Map<string, CacheEntry>();
  constructor(private readonly now: () => number = Date.now) {}
  async cacheGet(key: string) {
    const e = this.map.get(key);
    return e && (e.expiresAt === null || e.expiresAt > this.now()) ? e : undefined;
  }
  async cacheGetAny(key: string) {
    return this.map.get(key);
  }
  async cacheSet(key: string, status: number, body: string | null, ttlMs: number) {
    const now = this.now();
    this.map.set(key, { status, body, fetchedAt: now, expiresAt: Number.isFinite(ttlMs) ? now + ttlMs : null });
  }
  async cachePurge(graceMs: number) {
    let n = 0;
    for (const [k, e] of this.map) if (e.expiresAt !== null && e.expiresAt < this.now() - graceMs) (this.map.delete(k), n++);
    return n;
  }
}

/** Faux transport : chaque appel consomme la réponse suivante de la liste. */
export function sequenceTransport(...responses: Array<HttpResponse | Error>) {
  const queue = [...responses];
  const fn = vi.fn(async (_req: HttpRequest): Promise<HttpResponse> => {
    const next = queue.shift();
    if (!next) throw new Error('transport appelé plus de fois que prévu');
    if (next instanceof Error) throw next;
    return next;
  });
  return Object.assign({ request: fn } satisfies HttpTransport, { fn });
}

/** Faux transport routé par chemin. */
export function routerTransport(handler: (req: HttpRequest) => HttpResponse | undefined) {
  const fn = vi.fn(async (req: HttpRequest) => handler(req) ?? res({ status: { status_code: 404 } }, 404));
  return Object.assign({ request: fn } satisfies HttpTransport, { fn });
}
