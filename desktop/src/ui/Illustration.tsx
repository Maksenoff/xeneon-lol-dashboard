import { useEffect, useState } from 'react';
import type { DataDragon } from '@xeneon/core';

/**
 * Illustration d'un champion (bandeau, début de ligne, carte de duel).
 * Si l'image n'existe pas ou si le réseau manque, rien ne s'affiche : le fond nuit reste propre.
 */
export function Illustration({ dragon, championId, position = '50% 22%', className = '', inverse = false }: {
  dragon: DataDragon;
  championId: number | null | undefined;
  /** Cadrage CSS (`object-position`). 22 % garde les visages dans un bandeau large. */
  position?: string;
  className?: string;
  /** Retourne l'image, pour qu'un champion à droite regarde vers le centre. */
  inverse?: boolean;
}) {
  const cle = championId ? dragon.champion(championId)?.key : undefined;
  const url = cle ? dragon.imageUrls.centered(cle) : null;
  const [ratee, setRatee] = useState(false);
  useEffect(() => setRatee(false), [url]);
  if (!url || ratee) return null;
  return (
    <img
      className={`illus ${className}`}
      src={url}
      alt=""
      draggable={false}
      decoding="async"
      style={{ objectPosition: position, transform: inverse ? 'scaleX(-1)' : undefined }}
      onError={() => setRatee(true)}
    />
  );
}
