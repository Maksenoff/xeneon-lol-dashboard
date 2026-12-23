import type { TypeEvt } from './evenements';

const DRAGON: Record<string, { fond: string; glyphe: React.ReactNode }> = {
  FIRE_DRAGON: { fond: '#5a1c0a', glyphe: <path d="M16 6c1 4 5 6 5 11a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-4-2-6 1-10z" fill="#ffb35a" /> },
  WATER_DRAGON: { fond: '#0b3a66', glyphe: <path d="M16 6.5S9.5 14 9.5 18.5a6.5 6.5 0 0 0 13 0C22.5 14 16 6.5 16 6.5z" fill="#8fd6ff" /> },
  EARTH_DRAGON: { fond: '#4a3516', glyphe: <path d="M6.5 23l6-10 3.5 5.5 3-4.5 6.5 9z" fill="#d6b074" /> },
  AIR_DRAGON: { fond: '#1d4b57', glyphe: <path d="M8 12h10a3 3 0 1 0-3-3M8 17h13a3 3 0 1 1-3 3M8 22h6" fill="none" stroke="#d8f7ff" strokeWidth="2" strokeLinecap="round" /> },
  HEXTECH_DRAGON: { fond: '#16224f', glyphe: <><path d="M16 5.5l8 4.5v9l-8 4.5-8-4.5v-9z" fill="none" stroke="#7aa8ff" strokeWidth="1.8" /><path d="M17 9l-5 8h4l-1 6 6-9h-4z" fill="#cfe0ff" /></> },
  CHEMTECH_DRAGON: { fond: '#123d1c', glyphe: <path d="M13 7h6v5l4 9a2 2 0 0 1-2 3H11a2 2 0 0 1-2-3l4-9z" fill="#8dff9c" /> },
  ELDER_DRAGON: { fond: '#3b1b4d', glyphe: <path d="M7.5 22l-1-11 5 4 4.5-7 4.5 7 5-4-1 11z" fill="#f3d27a" /> },
};

const AUTRES: Record<string, { fond: string; glyphe: React.ReactNode }> = {
  sang: { fond: '#4a0f16', glyphe: <path d="M16 6.5S9.5 14 9.5 18.5a6.5 6.5 0 0 0 13 0C22.5 14 16 6.5 16 6.5z" fill="#ff5d6c" /> },
  combat: { fond: '#2a2412', glyphe: <path d="M9 9l14 14M23 9L9 23M9 9l3 1M23 9l-3 1M9 23l3-1M23 23l-3-1" stroke="#f3dfae" strokeWidth="2.2" strokeLinecap="round" fill="none" /> },
  nashor: { fond: '#2a0f4d', glyphe: <><path d="M7.5 8c2.5 6 5 8 8.5 8s6-2 8.5-8c-.5 8-3 12.5-8.5 12.5S8 16 7.5 8z" fill="#c69bff" /><circle cx="16" cy="17.5" r="2.4" fill="#fff" /></> },
  heraut: { fond: '#1f2b52', glyphe: <><ellipse cx="16" cy="16" rx="9" ry="5.5" fill="none" stroke="#bfd2ff" strokeWidth="1.8" /><circle cx="16" cy="16" r="3" fill="#7ea0ff" /></> },
  larves: { fond: '#2c1a46', glyphe: <><circle cx="9.5" cy="11" r="3" fill="#c9a6ff" /><circle cx="16" cy="16" r="3.4" fill="#c9a6ff" /><circle cx="22.5" cy="21" r="3.8" fill="#c9a6ff" /></> },
  inhibiteur: { fond: '#123a3a', glyphe: <path d="M16 5.5l7 8.5-7 12.5-7-12.5z" fill="#7ff0ea" /> },
  tour: { fond: '#2b2b2b', glyphe: <path d="M10 25V13H8V8h4v2h2.5V8h3v2H20V8h4v5h-2v12z" fill="#d9d2c0" /> },
  bascule: { fond: '#3a2a08', glyphe: <path d="M16 6c1 4 5 6 5 11a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-4-2-6 1-10z" fill="#ffd56a" /> },
};

/** Médaillon d'un évènement : forme et couleur propres à chaque objectif (et à chaque type de dragon), anneau à la couleur de l'équipe. */
export function IconeEvt({ type, detail, equipe, n, taille = 30 }: { type: TypeEvt; detail?: string; equipe: number; n?: number; taille?: number }) {
  const ame = type === 'ame';
  const def = type === 'dragon' || ame ? (DRAGON[detail ?? ''] ?? DRAGON.FIRE_DRAGON!) : type === 'multi' ? { fond: '#3a2f14', glyphe: null } : AUTRES[type]!;
  const anneau = equipe === 100 ? '#62bdf0' : equipe === 200 ? '#ff7d86' : '#c8aa6e';
  return (
    <svg width={taille} height={taille} viewBox="0 0 32 32" aria-hidden className="evt__icone">
      <circle cx="16" cy="16" r="14.2" fill={def.fond} stroke={ame ? '#f3d27a' : anneau} strokeWidth={ame ? 2.6 : 2} />
      {ame && <circle cx="16" cy="16" r="11.3" fill="none" stroke={anneau} strokeWidth="1" />}
      {type === 'multi' ? <text x="16" y="20.5" textAnchor="middle" fontSize="12.5" fontWeight="800" fill="#fff1c4">{n}×</text> : def.glyphe}
    </svg>
  );
}
