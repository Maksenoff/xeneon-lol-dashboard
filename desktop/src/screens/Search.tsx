import { useEffect, useState } from 'react';
import { useLocation } from 'wouter';
import { formatRiotId, parseRiotId } from '@xeneon/core';
import { PlatformSelect } from '../components/PlatformSelect';
import { labels, t } from '../i18n/fr';
import { listFavorites, listRecents, type PlayerRef } from '../platform/db';
import { useSettings } from '../store/settings';
import { Icon } from '../ui/Icon';

export function profilePath(platform: string, riotId: string): string {
  return `/summoner/${platform}/${encodeURIComponent(riotId)}`;
}

export function Search() {
  const [, navigate] = useLocation();
  const { settings } = useSettings();
  const [input, setInput] = useState('');
  const [platform, setPlatform] = useState(settings.my_platform);
  const [error, setError] = useState<string | null>(null);
  const [favorites, setFavorites] = useState<PlayerRef[]>([]);
  const [recents, setRecents] = useState<PlayerRef[]>([]);
  useEffect(() => {
    void listFavorites().then(setFavorites);
    void listRecents().then(setRecents);
  }, []);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = parseRiotId(input);
    if (!parsed.ok) return setError(t.search.errors[parsed.error]);
    setError(null);
    navigate(profilePath(platform, formatRiotId(parsed.value)));
  }

  const mine = parseRiotId(settings.my_riot_id);
  const list = (title: string, icon: 'star' | 'clock', players: PlayerRef[], base: number) =>
    players.length > 0 && (
      <section className="reveal" style={{ '--i': base } as React.CSSProperties}>
        <h2 className="section-title"><Icon name={icon} size={16} />{title}</h2>
        <div className="grid-auto">
          {players.map((p, i) => (
            <button key={p.puuid} className="glass-lite player-chip interactive reveal" style={{ '--i': base + i + 1 } as React.CSSProperties} onClick={() => navigate(profilePath(p.platform, formatRiotId({ gameName: p.gameName, tagLine: p.tagLine })))}>
              <span className="player-chip__avatar" aria-hidden>{p.gameName.slice(0, 1).toUpperCase()}</span>
              <span className="grow truncate"><strong>{p.gameName}</strong><span className="faint">#{p.tagLine}</span></span>
              <span className="chip">{p.platform.toUpperCase()}</span>
            </button>
          ))}
        </div>
      </section>
    );

  return (
    <div className="container">
      <section className="hero">
        <h1 className="hero__title reveal">{t.search.title}</h1>
        <p className="hero__sub muted reveal" style={{ '--i': 1 } as React.CSSProperties}>{t.search.subtitle}</p>
        <form className="glass hero__form reveal" style={{ '--i': 2 } as React.CSSProperties} onSubmit={submit}>
          <Icon name="search" size={20} className="hero__icon" />
          <input className="hero__input" aria-label={t.search.placeholder} placeholder={t.search.placeholder} value={input} onChange={(e) => setInput(e.target.value)} autoFocus spellCheck={false} />
          <PlatformSelect value={platform} onChange={setPlatform} />
          <button className="btn btn--primary" type="submit">{t.search.submit}</button>
        </form>
        {error && <div className="notice notice--error reveal" role="alert"><Icon name="alert" size={18} />{error}</div>}
        {mine.ok && (
          <button className="btn reveal" style={{ '--i': 3 } as React.CSSProperties} onClick={() => navigate(profilePath(settings.my_platform, formatRiotId(mine.value)))}>
            <Icon name="user" size={16} />{t.search.myAccount} · <strong>{formatRiotId(mine.value)}</strong>
          </button>
        )}
      </section>
      {list(labels.favorites, 'star', favorites, 3)}
      {list(labels.recents, 'clock', recents, 5)}
    </div>
  );
}
