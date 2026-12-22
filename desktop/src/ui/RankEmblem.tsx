import { tierLabel } from '@xeneon/core';

// Emblèmes officiels Riot (256 px), importés au build : aucun téléchargement.
const files = import.meta.glob('../assets/emblems/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const URLS: Record<string, string> = {};
for (const [path, url] of Object.entries(files)) URLS[path.split('/').pop()!.replace('.png', '')] = url;

export const tierKey = (tier: string | null | undefined): string => (tier ? tier.toLowerCase() : 'unranked');
export const tierColor = (tier: string | null | undefined): string => `var(--tier-${URLS[tierKey(tier)] ? tierKey(tier) : 'unranked'})`;

/** Emblème de rang ; pastille grise pour un joueur sans classement. */
export function RankEmblem({ tier, size = 56, glow = false }: { tier: string | null | undefined; size?: number; glow?: boolean }) {
  const url = URLS[tierKey(tier)];
  if (!url) {
    return (
      <span className="emblem emblem--none" style={{ width: size, height: size }} role="img" aria-label="Sans classement">
        <svg viewBox="0 0 24 24" width={size * 0.5} height={size * 0.5} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M12 3l7 3v5c0 5-3 8.5-7 10-4-1.5-7-5-7-10V6l7-3z" />
        </svg>
      </span>
    );
  }
  return (
    <img
      className={`emblem${glow ? ' emblem--glow' : ''}`}
      style={{ width: size, height: size, '--tier': tierColor(tier) } as React.CSSProperties}
      src={url}
      alt={tierLabel(tier ?? '')}
      draggable={false}
    />
  );
}
