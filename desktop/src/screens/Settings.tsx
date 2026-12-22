import { invoke } from '@tauri-apps/api/core';
import { useEffect, useState } from 'react';
import { parseRiotId } from '@xeneon/core';
import { PlatformSelect } from '../components/PlatformSelect';
import { t } from '../i18n/fr';
import { explainError } from '../platform/errors';
import { tauriTransport } from '../platform/tauriTransport';
import { useSettings } from '../store/settings';
import { Icon, type IconName } from '../ui/Icon';
import { Select } from '../ui/Select';
import { Toggle } from '../ui/Toggle';

type Msg = { kind: 'ok' | 'error' | 'info'; text: string } | null;
const LOCALES: Array<[string, string]> = [['fr_FR', 'Français'], ['en_US', 'English'], ['es_ES', 'Español'], ['de_DE', 'Deutsch'], ['it_IT', 'Italiano'], ['pt_BR', 'Português']];

function Section({ icon, title, children, index }: { icon: IconName; title: string; children: React.ReactNode; index: number }) {
  return (
    <section className="glass card reveal settings-section" style={{ '--i': index } as React.CSSProperties}>
      <h2 className="section-title"><span className="section-title__icon"><Icon name={icon} size={17} /></span>{title}</h2>
      {children}
    </section>
  );
}

function Notice({ msg }: { msg: Msg }) {
  if (!msg) return null;
  return <div className={`notice notice--${msg.kind} reveal`} style={{ marginTop: 'var(--s-3)', marginBottom: 0 }} role="status"><Icon name={msg.kind === 'ok' ? 'check' : msg.kind === 'error' ? 'alert' : 'info'} size={17} />{msg.text}</div>;
}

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
      // Une clé fraîchement générée est parfois refusée (401) pendant quelques secondes : on réessaie avant de conclure.
      let res = await tauriTransport.request({ target: 'riot', host: settings.my_platform, path: '/lol/status/v4/platform-data' });
      for (let essai = 1; res.status === 401 && essai <= 3; essai++) {
        setMsg({ kind: 'info', text: t.settings.keyRetrying(essai) });
        await new Promise((r) => setTimeout(r, 4000));
        res = await tauriTransport.request({ target: 'riot', host: settings.my_platform, path: '/lol/status/v4/platform-data' });
      }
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
    <Section icon="key" title={t.settings.keyTitle} index={0}>
      <p className="muted small">{t.settings.keyHelp}</p>
      <div className="row" style={{ marginBottom: 'var(--s-3)' }}>
        <span className={`chip ${keyConfigured ? 'chip--win' : 'chip--weak'}`}><span className={`nav__dot${keyConfigured ? ' nav__dot--ok' : ''}`} />{keyConfigured ? t.settings.keyConfigured : t.settings.keyMissing}</span>
      </div>
      <div className="row" style={{ flexWrap: 'nowrap' }}>
        <input className="input grow" type="password" autoComplete="off" spellCheck={false} placeholder={t.settings.keyPlaceholder} value={value} onChange={(e) => setValue(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && value.trim() && void save()} />
        <button className="btn btn--primary" disabled={busy || !value.trim()} onClick={save}>{t.settings.keySave}</button>
      </div>
      <div className="row" style={{ marginTop: 'var(--s-3)' }}>
        <button className="btn btn--sm" disabled={busy || !keyConfigured} onClick={test}><Icon name="bolt" size={14} />{t.settings.keyTest}</button>
        <button className="btn btn--sm btn--danger" disabled={busy || !keyConfigured} onClick={clear}><Icon name="trash" size={14} />{t.settings.keyClear}</button>
        <a className="btn btn--sm btn--ghost" href="https://developer.riotgames.com" target="_blank" rel="noreferrer">developer.riotgames.com</a>
      </div>
      <Notice msg={msg} />
    </Section>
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
    <Section icon="user" title={t.settings.accountTitle} index={1}>
      <div className="settings-grid">
        <div className="field">
          <label className="field__label" htmlFor="my-id">{t.settings.myRiotId}</label>
          <div className="row" style={{ flexWrap: 'nowrap' }}>
            <input id="my-id" className="input grow" placeholder={t.search.placeholder} value={riotId} onChange={(e) => setRiotId(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void saveId()} spellCheck={false} />
            <button className="btn" onClick={saveId}>{t.settings.keySave}</button>
          </div>
        </div>
        <div className="field">
          <label className="field__label" htmlFor="my-platform">{t.settings.myPlatform}</label>
          <PlatformSelect id="my-platform" value={settings.my_platform} onChange={(v) => void set('my_platform', v)} />
        </div>
        <div className="field">
          <label className="field__label" htmlFor="locale">{t.settings.localeTitle}</label>
          <Select value={settings.locale} options={LOCALES.map(([id, name]) => ({ value: id, label: name }))} onChange={(v) => void set('locale', v)} label={t.settings.localeTitle} />
        </div>
      </div>
      <Notice msg={msg} />
    </Section>
  );
}

function PreferencesSection() {
  const { settings, set } = useSettings();
  const [auto, setAuto] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => void invoke<boolean>('autostart_get').then(setAuto).catch(() => undefined), []);
  async function toggleAuto(next: boolean) {
    try {
      await invoke('autostart_set', { enabled: next });
      setAuto(next);
      setErr(null);
    } catch (e) {
      setErr(String(e));
    }
  }
  return (
    <Section icon="settings" title={t.settings.prefsTitle} index={2}>
      <div className="stack" style={{ gap: 'var(--s-4)' }}>
        <Toggle checked={settings.tags_negative} onChange={(v) => void set('tags_negative', v)} label={t.settings.tagsNegative} />
        <Toggle checked={settings.watch_background} onChange={(v) => void set('watch_background', v)} label={t.settings.watchBackground} />
        <Toggle checked={auto} onChange={(v) => void toggleAuto(v)} label={t.settings.autostart} />
        {err && <div className="notice notice--error" style={{ marginBottom: 0 }}><Icon name="alert" size={17} />{err}</div>}
      </div>
    </Section>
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
    <Section icon="database" title={t.settings.cacheTitle} index={3}>
      {stats && <p className="muted">{t.settings.cacheStats(stats.entries, (stats.bytes / 1_048_576).toFixed(1))}</p>}
      <button className="btn btn--sm btn--danger" onClick={clear}><Icon name="trash" size={14} />{t.settings.cacheClear}</button>
      <Notice msg={msg} />
    </Section>
  );
}

export function Settings() {
  return (
    <>
      <div className="page-head reveal"><h1>{t.settings.title}</h1></div>
      <div className="settings">
        <KeySection />
        <AccountSection />
        <PreferencesSection />
        <CacheSection />
      </div>
    </>
  );
}
