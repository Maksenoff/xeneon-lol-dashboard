import { useEffect, useState } from 'react';
import { useLocation } from 'wouter';
import { formatRiotId, parseRiotId } from '@xeneon/core';
import { PlatformSelect } from '../components/PlatformSelect';
import { labels, t } from '../i18n/fr';
import { listFavorites, listRecents, type PlayerRef } from '../platform/db';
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
  const [favorites, setFavorites] = useState<PlayerRef[]>([]);
  const [recents, setRecents] = useState<PlayerRef[]>([]);
  useEffect(() => {
    void listFavorites().then(setFavorites);
    void listRecents().then(setRecents);
  }, []);

  const list = (title: string, players: PlayerRef[]) =>
    players.length > 0 && (
      <section className="card">
        <h2>{title}</h2>
        <div className="row">
          {players.map((p) => (
            <button key={p.puuid} onClick={() => navigate(profilePath(p.platform, formatRiotId({ gameName: p.gameName, tagLine: p.tagLine })))}>
              {p.gameName}#{p.tagLine} <span className="muted small">{p.platform.toUpperCase()}</span>
            </button>
          ))}
        </div>
      </section>
    );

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
      {list(labels.favorites, favorites)}
      {list(labels.recents, recents)}
    </div>
  );
}
