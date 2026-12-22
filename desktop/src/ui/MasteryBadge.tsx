import { Tooltip } from './Tooltip';

/** Palette par niveau de maîtrise : les niveaux 10+ sont « prismatiques ». */
function palette(level: number): { a: string; b: string; glow: string } {
  if (level >= 10) return { a: '#ffd36e', b: '#ff7ad9', glow: 'rgb(255 160 220 / 0.55)' };
  if (level >= 8) return { a: '#ffe08a', b: '#e7a23c', glow: 'rgb(242 200 121 / 0.5)' };
  if (level === 7) return { a: '#8be9ff', b: '#4f9dff', glow: 'rgb(102 205 255 / 0.5)' };
  if (level === 6) return { a: '#d3a6ff', b: '#8c5cff', glow: 'rgb(160 110 255 / 0.5)' };
  if (level === 5) return { a: '#ff9d8f', b: '#e0524a', glow: 'rgb(255 111 100 / 0.45)' };
  return { a: '#b9c4dc', b: '#6f7da1', glow: 'rgb(150 165 200 / 0.3)' };
}

/** Écusson de maîtrise (niveau au centre). Survol : points exacts. */
export function MasteryBadge({ level, points, size = 34 }: { level: number; points?: number; size?: number }) {
  const c = palette(level);
  const id = `mb${level}`;
  const svg = (
    <svg width={size} height={size} viewBox="0 0 40 40" role="img" aria-label={`Maîtrise ${level}`} style={{ filter: `drop-shadow(0 2px 8px ${c.glow})` }}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={c.a} />
          <stop offset="1" stopColor={c.b} />
        </linearGradient>
      </defs>
      <path d="M20 2.5l5.2 3.7 6.3-.3 1.9 6 5.1 3.6-2 6 2 6-5.1 3.6-1.9 6-6.3-.3L20 37.5l-5.2-3.7-6.3.3-1.9-6L1.5 24.5l2-6-2-6 5.1-3.6 1.9-6 6.3.3L20 2.5z" fill={`url(#${id})`} />
      <path d="M20 7.5l3.9 2.8 4.7-.2 1.4 4.5 3.8 2.7-1.5 4.5 1.5 4.5-3.8 2.7-1.4 4.5-4.7-.2L20 32.5l-3.9-2.8-4.7.2-1.4-4.5-3.8-2.7 1.5-4.5-1.5-4.5 3.8-2.7 1.4-4.5 4.7.2L20 7.5z" fill="rgb(8 12 24 / 0.78)" />
      <text x="20" y="25.4" textAnchor="middle" fontFamily="var(--font-display)" fontWeight="800" fontSize={level >= 100 ? 11 : level >= 10 ? 14 : 17} fill={`url(#${id})`}>{level}</text>
    </svg>
  );
  return points === undefined ? svg : <Tooltip content={`Niveau de maîtrise ${level} · ${points.toLocaleString('fr-FR')} points`} focusable={false}>{svg}</Tooltip>;
}
