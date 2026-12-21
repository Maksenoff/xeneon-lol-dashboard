import { RiotApiError, TransportError } from '@xeneon/core';
import { t } from '../i18n/fr';

/** Message lisible pour l'utilisateur à partir de n'importe quelle erreur de la couche réseau. */
export function explainError(err: unknown): string {
  if (err instanceof TransportError) {
    if (err.code === 'no_key') return t.errors.noKey;
    if (err.code === 'network') return t.errors.network;
    return t.errors.generic;
  }
  if (err instanceof RiotApiError) {
    if (err.status === 401) return t.errors.keyUnknown;
    if (err.status === 403) return t.errors.keyExpired;
    if (err.status === 429) return t.errors.rateLimited;
    if (err.status >= 500) return t.errors.riotDown;
    return err.message;
  }
  return t.errors.generic;
}
