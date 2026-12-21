import { describe, expect, it } from 'vitest';
import { RiotApiError, TransportError } from '@xeneon/core';
import { explainError } from './errors';
import { toTransportError } from './tauriTransport';
import { t } from '../i18n/fr';

describe('explainError', () => {
  it('explique clé absente, expirée ou inconnue', () => {
    expect(explainError(new TransportError('no_key', 'no_key', false))).toBe(t.errors.noKey);
    expect(explainError(new RiotApiError(403, '/x', 'x'))).toBe(t.errors.keyExpired);
    expect(explainError(new RiotApiError(401, '/x', 'x'))).toBe(t.errors.keyUnknown);
  });
  it('explique réseau, limite de débit et panne Riot', () => {
    expect(explainError(new TransportError('network: x', 'network', true))).toBe(t.errors.network);
    expect(explainError(new RiotApiError(429, '/x', 'x'))).toBe(t.errors.rateLimited);
    expect(explainError(new RiotApiError(503, '/x', 'x'))).toBe(t.errors.riotDown);
    expect(explainError('???')).toBe(t.errors.generic);
  });
});

describe('toTransportError', () => {
  it('les refus définitifs ne sont pas réessayables, les erreurs réseau le sont', () => {
    expect(toTransportError('no_key').retryable).toBe(false);
    expect(toTransportError('host_not_allowed').retryable).toBe(false);
    expect(toTransportError('network: timeout').retryable).toBe(true);
    expect(toTransportError('network: timeout').code).toBe('network');
  });
});
