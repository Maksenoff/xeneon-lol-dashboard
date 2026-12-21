import { RateLimiterRegistry, RiotClient } from '@xeneon/core';
import { tauriStorage } from './tauriStorage';
import { tauriTransport } from './tauriTransport';

/** Un seul limiteur de débit et un seul client pour toute l'application. */
export const limiters = new RateLimiterRegistry();

export const riotClient = new RiotClient({
  transport: tauriTransport,
  storage: tauriStorage,
  limiters,
  logger: {
    // Jamais de clé ni de corps de réponse dans les logs : uniquement méthode et chemin.
    debug() {},
    info() {},
    warn: (obj, msg) => console.warn(msg, obj),
  },
});
