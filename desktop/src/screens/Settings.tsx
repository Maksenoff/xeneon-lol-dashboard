import { invoke } from '@tauri-apps/api/core';
import { useEffect, useState } from 'react';
import { parseRiotId } from '@xeneon/core';
import { PlatformSelect } from '../components/PlatformSelect';
import { t } from '../i18n/fr';
import { explainError } from '../platform/errors';
import { tauriTransport } from '../platform/tauriTransport';
import { useSettings } from '../store/settings';

type Msg = { kind: 'ok' | 'error' | 'info'; text: string } | null;

const LOCALES = ['fr_FR', 'en_US', 'es_ES', 'de_DE', 'it_IT', 'pt_BR'];

function KeySection() {
  const { keyConfigured, refreshKeyStatus, settings } = useSettings();
  const [value, setValue] = useState('');
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    try {
      await invoke('key_set', { key: value });
      setValue(''); // la clé ne reste jamais dans l'état de l'interface
      await refreshKeyStatus();
      setMsg({ kind: 'ok', text: t.settings.keySaved });
    } catch (err) {
      setMsg({ kind: 'error', text: String(err) === 'invalid_key_format' ? t.settings.keyBadFormat : t.errors.generic });
    } finally {
      setBusy(false);
    }
  }

  async function test() {
    setBusy(true);
    try {
      const res = await tauriTransport.request({ target: 'riot', host: settings.my_platform, path: '/lol/status/v4/platform-data' });
      if (res.status === 200) setMsg({ kind: 'ok', text: t.settings.keyValid });
      else if (res.status === 401) setMsg({ kind: 'error', text: t.settings.keyUnknown });
      else if (res.status === 403) setMsg({ kind: 'error', text: t.settings.keyExpired });
      else setMsg({ kind: 'info', text: `Riot ${res.status}` });
    } catch (err) {
      setMsg({ kind: 'error', text: explainError(err) });
    } finally {
      setBusy(false);
    }
  }

  async function clear() {
    await invoke('key_clear');
    await refreshKeyStatus();
    setMsg({ kind: 'info', text: t.settings.keyCleared });
  }

  return (
    <section className="card">
      <h2>{t.settings.keyTitle}</h2>
      <p className="muted small">{t.settings.keyHelp}</p>
      <p>{keyConfigured ? t.settings.keyConfigured : t.settings.keyMissing}</p>
      <div className="row">
        <input type="password" autoComplete="off" spellCheck={false} placeholder={t.settings.keyPlaceholder} value={value} onChange={(e) => setValue(e.target.value)} />
        <button className="primary" disabled={busy || !value.trim()} onClick={save}>{t.settings.keySave}</button>
        <button disabled={busy || !keyConfigured} onClick={test}>{t.settings.keyTest}</button>
        <button disabled={busy || !keyConfigured} onClick={clear}>{t.settings.keyClear}</button>
      </div>
      {msg && <div className={`notice notice--${msg.kind}`} style={{ marginTop: 'var(--space-3)' }} role="status">{msg.text}</div>}
    </section>
  );
}

function AccountSection() {
  const { settings, set } = useSettings();
  const [riotId, setRiotId] = useState(settings.my_riot_id);
  const [msg, setMsg] = useState<Msg>(null);

  async function saveId() {
    if (riotId.trim() && !parseRiotId(riotId).ok) return setMsg({ kind: 'error', text: t.search.errors.missing_tag });
    await set('my_riot_id', riotId.trim());
    setMsg({ kind: 'ok', text: t.settings.saved });
  }

  return (
    <section className="card">
      <h2>{t.settings.accountTitle}</h2>
      <div className="field">
        <label className="field__label" htmlFor="my-id">{t.settings.myRiotId}</label>
        <div className="row">
          <input id="my-id" placeholder={t.search.placeholder} value={riotId} onChange={(e) => setRiotId(e.target.value)} />
          <button onClick={saveId}>{t.settings.keySave}</button>
        </div>
      </div>
      <div className="field">
        <label className="field__label" htmlFor="my-platform">{t.settings.myPlatform}</label>
        <PlatformSelect id="my-platform" value={settings.my_platform} onChange={(v) => void set('my_platform', v)} />
      </div>
      <div className="field">
        <label className="field__label" htmlFor="locale">{t.settings.localeTitle}</label>
        <select id="locale" value={settings.locale} onChange={(e) => void set('locale', e.target.value)}>
          {LOCALES.map((l) => <option key={l} value={l}>{l}</option>)}
        </select>
      </div>
      {msg && <div className={`notice notice--${msg.kind}`} role="status">{msg.text}</div>}
    </section>
  );
}

function TagsSection() {
  const { settings, set } = useSettings();
  return (
    <section className="card">
      <h2>{t.settings.tagsTitle}</h2>
      <label className="row">
        <input type="checkbox" style={{ minWidth: 0, height: 'auto' }} checked={settings.tags_negative} onChange={(e) => void set('tags_negative', e.target.checked)} />
        <span>{t.settings.tagsNegative}</span>
      </label>
    </section>
  );
}

function StartupSection() {
  const [on, setOn] = useState(false);
  useEffect(() => void invoke<boolean>('autostart_get').then(setOn).catch(() => undefined), []);
  async function toggle(next: boolean) {
    await invoke('autostart_set', { enabled: next });
    setOn(next);
  }
  return (
    <section className="card">
      <h2>{t.settings.startupTitle}</h2>
      <label className="row">
        <input type="checkbox" style={{ minWidth: 0, height: 'auto' }} checked={on} onChange={(e) => void toggle(e.target.checked)} />
        <span>{t.settings.autostart}</span>
      </label>
    </section>
  );
}

function WatchSection() {
  const { settings, set } = useSettings();
  return (
    <section className="card">
      <h2>{t.settings.watchTitle}</h2>
      <label className="row">
        <input type="checkbox" style={{ minWidth: 0, height: 'auto' }} checked={settings.watch_background} onChange={(e) => void set('watch_background', e.target.checked)} />
        <span>{t.settings.watchBackground}</span>
      </label>
    </section>
  );
}

function CacheSection() {
  const [stats, setStats] = useState<{ entries: number; bytes: number } | null>(null);
  const [msg, setMsg] = useState<Msg>(null);
  const refresh = () => invoke<{ entries: number; bytes: number }>('cache_stats').then(setStats);
  useEffect(() => { void refresh(); }, []);

  async function clear() {
    await invoke('cache_clear');
    await refresh();
    setMsg({ kind: 'ok', text: t.settings.cacheCleared });
  }

  return (
    <section className="card">
      <h2>{t.settings.cacheTitle}</h2>
      {stats && <p className="muted">{t.settings.cacheStats(stats.entries, (stats.bytes / 1_048_576).toFixed(1))}</p>}
      <button onClick={clear}>{t.settings.cacheClear}</button>
      {msg && <div className={`notice notice--${msg.kind}`} style={{ marginTop: 'var(--space-3)' }} role="status">{msg.text}</div>}
    </section>
  );
}

export function Settings() {
  return (
    <div className="container">
      <h1>{t.settings.title}</h1>
      <KeySection />
      <AccountSection />
      <TagsSection />
      <WatchSection />
      <StartupSection />
      <CacheSection />
    </div>
  );
}
