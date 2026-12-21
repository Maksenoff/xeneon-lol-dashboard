import { useState } from 'react';
import { useLocation } from 'wouter';
import { formatRiotId, parseRiotId } from '@xeneon/core';
import { PlatformSelect } from '../components/PlatformSelect';
import { t } from '../i18n/fr';
import { useSettings } from '../store/settings';

export function profilePath(platform: string, riotId: string): string {
  return `/summoner/${platform}/${encodeURIComponent(riotId)}`;
}

export function Search() {
  const [, navigate] = useLocation();
  const { settings } = useSettings();
  const [input, setInput] = useState('');
  const [platform, setPlatform] = useState(settings.my_platform);
  const [error, setError] = useState<string | null>(null);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = parseRiotId(input);
    if (!parsed.ok) return setError(t.search.errors[parsed.error]);
    setError(null);
    navigate(profilePath(platform, formatRiotId(parsed.value)));
  }

  const mine = parseRiotId(settings.my_riot_id);

  return (
    <div className="container">
      <h1>{t.search.title}</h1>
      <form className="card row" onSubmit={submit}>
        <input aria-label={t.search.placeholder} placeholder={t.search.placeholder} value={input} onChange={(e) => setInput(e.target.value)} autoFocus />
        <PlatformSelect value={platform} onChange={setPlatform} />
        <button className="primary" type="submit">{t.search.submit}</button>
        {mine.ok && (
          <button type="button" onClick={() => navigate(profilePath(settings.my_platform, formatRiotId(mine.value)))}>
            {t.search.myAccount}
          </button>
        )}
      </form>
      {error && <div className="notice notice--error" role="alert">{error}</div>}
    </div>
  );
}
