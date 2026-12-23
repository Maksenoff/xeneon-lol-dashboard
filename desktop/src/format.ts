import { labels } from './i18n/fr';

export const pct = (x: number): number => Math.round(x * 100);

export function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

/** « 4,2 » (virgule française). */
export function formatKda(kills: number, deaths: number, assists: number): string {
  return ((kills + assists) / Math.max(1, deaths)).toFixed(1).replace('.', ',');
}

export function timeAgo(ts: number, now = Date.now()): string {
  const min = Math.floor((now - ts) / 60_000);
  if (min < 1) return labels.time.now;
  if (min < 60) return labels.time.min(min);
  const h = Math.floor(min / 60);
  if (h < 24) return labels.time.hour(h);
  return labels.time.day(Math.floor(h / 24));
}

export const oneDecimal = (x: number): string => x.toFixed(1).replace('.', ',');

/** Points de maîtrise lisibles (arrondi vers le bas) : 251 562 → « 251 K », 1 532 699 → « 1,5 M ». */
export function formatPts(n: number): string {
  const trim = (x: number) => (Math.floor(x * 10) / 10).toFixed(1).replace('.', ',').replace(/,0$/, '');
  if (n >= 1_000_000) return `${trim(n / 1_000_000)} M`;
  if (n >= 10_000) return `${Math.floor(n / 1000)} K`;
  if (n >= 1_000) return `${trim(n / 1000)} K`;
  return String(n);
}

const cle = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

/** Clé de jour locale (pour regrouper les parties). */
export const cleJour = (ts: number): string => cle(new Date(ts));

/** « Aujourd'hui », « Hier », sinon « Dimanche 20 décembre ». */
export function libelleJour(ts: number, maintenant = Date.now()): string {
  const d = new Date(ts);
  const n = new Date(maintenant);
  if (cle(d) === cle(n)) return 'Aujourd’hui';
  const hier = new Date(n);
  hier.setDate(n.getDate() - 1);
  if (cle(d) === cle(hier)) return 'Hier';
  const texte = d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', ...(d.getFullYear() !== n.getFullYear() ? { year: 'numeric' as const } : {}) });
  return texte.charAt(0).toUpperCase() + texte.slice(1);
}
