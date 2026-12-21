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
