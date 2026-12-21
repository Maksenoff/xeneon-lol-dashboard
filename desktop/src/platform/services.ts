import { DataDragon, RateLimiterRegistry, RiotClient } from '@xeneon/core';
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

let dragon: DataDragon | null = null;
let dragonLocale = '';

/** Data Dragon pour la langue choisie (recréé si elle change) ; les JSON sont mis en cache localement. */
export function getDragon(locale: string): DataDragon {
  if (!dragon || dragonLocale !== locale) {
    dragon = new DataDragon(tauriTransport, tauriStorage, { locale });
    dragonLocale = locale;
  }
  return dragon;
}
