import type { DataDragon } from '@xeneon/core';

/** Icône de champion (URL Data Dragon) ; pastille neutre tant que Data Dragon n'est pas chargé. */
export function ChampionIcon({ dragon, championId, name }: { dragon: DataDragon; championId: number; name: string }) {
  const url = dragon.imageUrls.champion(championId);
  return url ? <img className="champ-icon" src={url} alt={name} loading="lazy" width={40} height={40} /> : <div className="champ-icon" aria-label={name} />;
}
