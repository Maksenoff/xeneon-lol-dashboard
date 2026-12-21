/**
 * Client Riot : cache → file d'attente du limiteur → transport.
 * Gère les 429 (`Retry-After`), les 5xx (backoff), la fusion des requêtes identiques simultanées
 * et le repli sur une réponse expirée du cache quand Riot est indisponible.
 * Ne connaît ni la clé API ni le réseau : tout passe par les ports `HttpTransport` et `Storage`.
 */
import { noopLogger, systemClock, TransportError, type Clock, type HttpResponse, type HttpTransport, type Logger, type Storage } from '../ports/index.js';
import { Priority, type RateLimiterRegistry } from './rateLimiter.js';

export type { Logger } from '../ports/index.js';

export interface RiotRequest {
  /** Hôte de routage : région (`europe`) ou plateforme (`euw1`). */
  host: string;
  /** Chemin déjà encodé, ex. `/riot/account/v1/accounts/by-riot-id/x/y`. */
  path: string;
  query?: Record<string, string | number | undefined>;
  /** Clé stable de l'endpoint pour les limites « méthode », ex. `match-v5:ids`. */
  methodKey: string;
  /** Durée de cache ; Infinity pour une donnée immuable, 0 pour ne pas cacher. */
  ttlMs: number;
  priority?: Priority;
  /** Un 404 est une réponse normale (ex. « pas en partie ») → renvoie null. */
  notFoundAsNull?: boolean;
}

export class RiotApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly path: string,
    message: string,
  ) {
    super(message);
    this.name = 'RiotApiError';
  }
}

const HOST_RE = /^[a-z0-9]+$/;

export interface RiotClientOptions {
  transport: HttpTransport;
  storage: Storage;
  limiters: RateLimiterRegistry;
  clock?: Clock;
  logger?: Logger;
  maxRetries?: number;
}

export class RiotClient {
  private readonly clock: Clock;
  private readonly logger: Logger;
  private readonly maxRetries: number;
  private readonly inflight = new Map<string, Promise<unknown>>();

  constructor(private readonly opts: RiotClientOptions) {
    this.clock = opts.clock ?? systemClock;
    this.logger = opts.logger ?? noopLogger;
    this.maxRetries = opts.maxRetries ?? 4;
  }

  /** GET JSON via cache → file/limiteur → Riot. */
  async get<T>(req: RiotRequest): Promise<T | null> {
    const url = this.buildUrl(req);

    const cached = req.ttlMs > 0 ? await this.opts.storage.cacheGet(url) : undefined;
    if (cached) return this.fromCache<T>(cached.status, cached.body, req);

    // Évite de lancer deux fois la même requête en parallèle.
    const existing = this.inflight.get(url);
    if (existing) return existing as Promise<T | null>;

    const promise = this.fetchWithRetry<T>(url, req).finally(() => this.inflight.delete(url));
    this.inflight.set(url, promise);
    return promise;
  }

  /** URL canonique : sert de clé de cache et de journal, jamais d'adresse réellement appelée. */
  private buildUrl(req: RiotRequest): string {
    if (!HOST_RE.test(req.host)) throw new Error(`Hôte de routage invalide : ${req.host}`);
    const url = new URL(`https://${req.host}.api.riotgames.com${req.path}`);
    for (const [k, v] of Object.entries(req.query ?? {})) {
      if (v !== undefined) url.searchParams.set(k, String(v));
    }
    return url.toString();
  }

  private fromCache<T>(status: number, body: string | null, req: RiotRequest): T | null {
    if (status === 404 && req.notFoundAsNull) return null;
    return JSON.parse(body ?? 'null') as T;
  }

  private queryStrings(req: RiotRequest): Record<string, string> {
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(req.query ?? {})) if (v !== undefined) out[k] = String(v);
    return out;
  }

  private async fetchWithRetry<T>(url: string, req: RiotRequest): Promise<T | null> {
    const limiter = this.opts.limiters.forHost(req.host);
    const logCtx = { method: req.methodKey, path: req.path };
    let lastError: unknown;

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      await limiter.acquire(req.methodKey, req.priority ?? Priority.Visible);

      let res: HttpResponse;
      try {
        res = await this.opts.transport.request({ target: 'riot', host: req.host, path: req.path, query: this.queryStrings(req) });
      } catch (err) {
        if (err instanceof TransportError && !err.retryable) throw err;
        lastError = err;
        this.logger.warn({ ...logCtx, attempt, err: String(err) }, 'Erreur réseau Riot, nouvel essai');
        await this.clock.sleep(backoffMs(attempt));
        continue;
      }

      limiter.updateFromHeaders(req.methodKey, res.headers);

      if (res.status >= 200 && res.status < 300) {
        if (req.ttlMs > 0) await this.opts.storage.cacheSet(url, res.status, res.body, req.ttlMs);
        return JSON.parse(res.body) as T;
      }

      if (res.status === 404 && req.notFoundAsNull) {
        if (req.ttlMs > 0) await this.opts.storage.cacheSet(url, 404, null, req.ttlMs);
        return null;
      }

      if (res.status === 429) {
        const retryAfterMs = parseRetryAfter(res.headers['retry-after']) ?? backoffMs(attempt);
        const type = res.headers['x-rate-limit-type']; // application | method | service
        this.logger.warn({ ...logCtx, attempt, retryAfterMs, type }, 'Riot 429 : attente de Retry-After');
        if (type === 'application') limiter.block(retryAfterMs);
        else if (type === 'method') limiter.block(retryAfterMs, req.methodKey);
        else await this.clock.sleep(retryAfterMs); // limite « service » côté Riot : on attend sans bloquer l'hôte
        lastError = new RiotApiError(429, req.path, 'Rate limit Riot dépassé');
        continue;
      }

      if (res.status >= 500) {
        lastError = new RiotApiError(res.status, req.path, `Erreur serveur Riot ${res.status}`);
        this.logger.warn({ ...logCtx, attempt, status: res.status }, 'Erreur serveur Riot, nouvel essai');
        await this.clock.sleep(backoffMs(attempt));
        continue;
      }

      // 400, 401, 403, 404 inattendu… : inutile de réessayer.
      throw new RiotApiError(res.status, req.path, describeStatus(res.status));
    }

    // Plus d'essais : on sert la dernière valeur connue si elle existe.
    const stale = await this.opts.storage.cacheGetAny(url);
    if (stale) {
      this.logger.warn({ ...logCtx }, 'Riot indisponible : réponse en cache expirée servie');
      return this.fromCache<T>(stale.status, stale.body, req);
    }
    throw lastError instanceof Error ? lastError : new Error(String(lastError));
  }
}

function parseRetryAfter(value: string | undefined): number | undefined {
  if (!value) return undefined;
  const seconds = Number(value);
  return Number.isFinite(seconds) && seconds >= 0 ? seconds * 1000 : undefined;
}

function backoffMs(attempt: number): number {
  return Math.min(500 * 2 ** attempt, 8_000);
}

export function describeStatus(status: number): string {
  switch (status) {
    case 400:
      return 'Requête invalide (400)';
    case 401:
      return 'Clé API inconnue de Riot (401) : vérifie la clé dans les Réglages';
    case 403:
      return 'Clé API refusée (403) : une clé de développement expire après 24 h, régénère-la sur developer.riotgames.com';
    case 404:
      return 'Ressource introuvable (404)';
    default:
      return `Erreur Riot ${status}`;
  }
}
