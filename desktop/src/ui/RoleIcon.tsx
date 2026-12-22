import { labels } from '../i18n/fr';

const LANES: Record<string, string> = {
  TOP: 'M5.5 18.5V5.5h13',
  JUNGLE: 'M12 6.5l5.5 5.5-5.5 5.5-5.5-5.5z',
  MIDDLE: 'M5.5 18.5l13-13',
  BOTTOM: 'M5.5 18.5h13v-13',
  UTILITY: 'M12 7v10M7 12h10',
};

/** Rôle : mini-carte de la faille avec la lane mise en avant. */
export function RoleIcon({ role, size = 20 }: { role: string | null | undefined; size?: number }) {
  if (!role || !LANES[role]) return null;
  const name = labels.roles[role] ?? role;
  return (
    <svg className="role-icon" width={size} height={size} viewBox="0 0 24 24" fill="none" role="img" aria-label={name}>
      <title>{name}</title>
      <rect x="2.5" y="2.5" width="19" height="19" rx="5" fill="rgb(255 255 255 / 0.06)" stroke="currentColor" strokeOpacity="0.4" strokeWidth="1.3" />
      <path d="M5.5 18.5V5.5h13M5.5 18.5h13v-13M5.5 18.5l13-13" stroke="currentColor" strokeOpacity="0.3" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" />
      <path d={LANES[role]} style={{ stroke: '#7fd8ff', fill: role === 'JUNGLE' ? 'rgb(127 216 255 / 0.35)' : 'none', filter: 'drop-shadow(0 0 2px rgb(102 205 255 / 0.9))' }} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
