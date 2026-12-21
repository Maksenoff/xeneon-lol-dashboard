/**
 * Ports : les seules choses dont `core` a besoin du monde extérieur.
 * `core` ne connaît ni le réseau, ni la base de données, ni l'horloge système :
 * `desktop/` (Tauri) et `backend/` (Node) fournissent chacun leurs implémentations.
 */

/** Requête vers l'API Riot : l'hôte de routage est une région (`europe`) ou une plateforme (`euw1`). */
export interface RiotHttpRequest {
  target: 'riot';
  host: string;
  /** Chemin déjà encodé, ex. `/riot/account/v1/accounts/by-riot-id/x/y`. */
  path: string;
  query?: Record<string, string>;
}

/** Requête vers Data Dragon (`ddragon.leagueoflegends.com`), sans clé. */
export interface DdragonHttpRequest {
  target: 'ddragon';
  path: string;
}

export type HttpRequest = RiotHttpRequest | DdragonHttpRequest;

export interface HttpResponse {
  status: number;
  /** Noms d'en-têtes en minuscules. */
  headers: Record<string, string>;
  body: string;
}

/**
 * Envoie une requête GET. La clé Riot est ajoutée par l'implémentation (jamais par `core`),
 * qui lève une erreur sur échec réseau ou délai dépassé, et renvoie tout statut HTTP tel quel.
 */
export interface HttpTransport {
  request(req: HttpRequest): Promise<HttpResponse>;
}

/**
 * Erreur levée par un transport. `retryable: false` = inutile de réessayer
 * (ex. aucune clé configurée, destination refusée par la liste blanche).
 */
export class TransportError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly retryable: boolean,
  ) {
    super(message);
    this.name = 'TransportError';
  }
}

export interface CacheEntry {
  status: number;
  body: string | null;
  fetchedAt: number;
  /** null = n'expire jamais. */
  expiresAt: number | null;
}

/**
 * Stockage persistant. Pour l'instant : le cache HTTP (clé = URL complète).
 * Les parties, timelines compactes, snapshots de rang, favoris… s'ajoutent ici avec leurs phases.
 */
export interface Storage {
  /** Entrée encore valide, sinon undefined. */
  cacheGet(key: string): Promise<CacheEntry | undefined>;
  /** Entrée même expirée (repli si Riot est indisponible). */
  cacheGetAny(key: string): Promise<CacheEntry | undefined>;
  /** `ttlMs` = Infinity pour une donnée immuable. */
  cacheSet(key: string, status: number, body: string | null, ttlMs: number): Promise<void>;
  /** Supprime les entrées expirées depuis plus de `graceMs`. Renvoie le nombre supprimé. */
  cachePurge(graceMs: number): Promise<number>;
}

export interface Clock {
  now(): number;
  sleep(ms: number): Promise<void>;
}

export interface Logger {
  debug(obj: object, msg?: string): void;
  info(obj: object, msg?: string): void;
  warn(obj: object, msg?: string): void;
}

export const noopLogger: Logger = { debug() {}, info() {}, warn() {} };

/** Horloge système (Date + setTimeout). */
export const systemClock: Clock = {
  now: () => Date.now(),
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
};
