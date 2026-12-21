import { invoke } from '@tauri-apps/api/core';
import { TransportError, type HttpRequest, type HttpResponse, type HttpTransport } from '@xeneon/core';

/** Codes renvoyés par le Rust pour un refus définitif : inutile de réessayer. */
const FINAL_CODES = new Set(['no_key', 'host_not_allowed', 'bad_path', 'bad_host']);

export function toTransportError(raw: unknown): TransportError {
  const message = typeof raw === 'string' ? raw : String(raw);
  if (FINAL_CODES.has(message)) return new TransportError(message, message, false);
  return new TransportError(message, message.startsWith('network') ? 'network' : 'unknown', true);
}

/** Transport vers Riot / Data Dragon via la commande Rust `http_request` (clé et liste blanche côté Rust). */
export const tauriTransport: HttpTransport = {
  async request(req: HttpRequest): Promise<HttpResponse> {
    try {
      return await invoke<HttpResponse>('http_request', { req });
    } catch (err) {
      throw toTransportError(err);
    }
  },
};
