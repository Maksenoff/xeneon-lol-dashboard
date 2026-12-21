import { invoke } from '@tauri-apps/api/core';
import { create } from 'zustand';

export interface Settings {
  my_riot_id: string;
  my_platform: string;
  locale: string;
  tags_negative: boolean;
  watch_background: boolean;
}

const DEFAULTS: Settings = { my_riot_id: '', my_platform: 'euw1', locale: 'fr_FR', tags_negative: false, watch_background: false };

interface SettingsState {
  settings: Settings;
  loaded: boolean;
  keyConfigured: boolean;
  load(): Promise<void>;
  set<K extends keyof Settings>(key: K, value: Settings[K]): Promise<void>;
  refreshKeyStatus(): Promise<void>;
}

export function parseSettings(raw: Record<string, string>): Settings {
  return {
    my_riot_id: raw.my_riot_id ?? DEFAULTS.my_riot_id,
    my_platform: raw.my_platform ?? DEFAULTS.my_platform,
    locale: raw.locale ?? DEFAULTS.locale,
    tags_negative: raw.tags_negative === '1',
    watch_background: raw.watch_background === '1',
  };
}

export const useSettings = create<SettingsState>((set, get) => ({
  settings: DEFAULTS,
  loaded: false,
  keyConfigured: false,
  async load() {
    const raw = await invoke<Record<string, string>>('settings_get_all');
    set({ settings: parseSettings(raw), loaded: true });
    await get().refreshKeyStatus();
  },
  async set(key, value) {
    await invoke('settings_set', { key, value: typeof value === 'boolean' ? (value ? '1' : '0') : String(value) });
    set({ settings: { ...get().settings, [key]: value } });
  },
  async refreshKeyStatus() {
    set({ keyConfigured: await invoke<boolean>('key_status') });
  },
}));
