import { invoke } from '@tauri-apps/api/core';
import type { CacheEntry, Storage } from '@xeneon/core';

/** Stockage via les commandes Rust (SQLite) : aucune requête SQL ne sort de Rust. */
export const tauriStorage: Storage = {
  async cacheGet(key) {
    return (await invoke<CacheEntry | null>('cache_get', { key, any: false })) ?? undefined;
  },
  async cacheGetAny(key) {
    return (await invoke<CacheEntry | null>('cache_get', { key, any: true })) ?? undefined;
  },
  async cacheSet(key, status, body, ttlMs) {
    await invoke('cache_set', { key, status, body, ttlMs: Number.isFinite(ttlMs) ? ttlMs : null });
  },
  async cachePurge(graceMs) {
    return invoke<number>('cache_purge', { graceMs });
  },
};
