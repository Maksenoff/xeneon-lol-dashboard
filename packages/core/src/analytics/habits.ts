/**
 * Habitudes de jeu. Règle générale : sous un seuil d'échantillon, on renvoie `enough: false`
 * et l'interface affiche « pas assez de données » plutôt qu'un pourcentage trompeur.
 */
import { groupSessions } from './sessions.js';
import type { GameRow } from './rows.js';

/** Parties minimum pour afficher un pourcentage dans une catégorie. */
export const MIN_SAMPLE = 10;
/** Parties minimum pour afficher une case de la heatmap en winrate. */
export const MIN_CELL_SAMPLE = 3;
/** Fenêtre « forme récente ». */
export const RECENT_WINDOW = 20;

export interface Bucket {
  games: number;
  wins: number;
  winrate: number | null;
  enough: boolean;
}

function bucket(games: number, wins: number, min = MIN_SAMPLE): Bucket {
  return { games, wins, winrate: games > 0 ? wins / games : null, enough: games >= min };
}

const valid = (rows: readonly GameRow[]) => rows.filter((r) => !r.remake);

/** Jour (0 = lundi … 6 = dimanche, heure locale) × heure (0..23). */
export function heatmap(rows: readonly GameRow[]): Bucket[][] {
  const grid = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => ({ games: 0, wins: 0 })));
  for (const r of valid(rows)) {
    const d = new Date(r.gameStart);
    const cell = grid[(d.getDay() + 6) % 7]![d.getHours()]!;
    cell.games++;
    if (r.win) cell.wins++;
  }
  return grid.map((line) => line.map((c) => bucket(c.games, c.wins, MIN_CELL_SAMPLE)));
}

export interface SessionHabits {
  /** Winrate de la partie n°1, 2, 3, 4, 5+ d'une session. */
  byGameNumber: Bucket[];
  /** Winrate de la partie suivante après 0, 1, 2, 3+ défaites d'affilée dans la même session. */
  afterLosses: Bucket[];
}

export const SESSION_GAME_BUCKETS = 5;
export const LOSS_BUCKETS = 4;

export function sessionHabits(rows: readonly GameRow[]): SessionHabits {
  const num = Array.from({ length: SESSION_GAME_BUCKETS }, () => ({ games: 0, wins: 0 }));
  const loss = Array.from({ length: LOSS_BUCKETS }, () => ({ games: 0, wins: 0 }));
  for (const s of groupSessions(rows)) {
    let losses = 0;
    s.games.forEach((g, i) => {
      const n = num[Math.min(i, SESSION_GAME_BUCKETS - 1)]!;
      const l = loss[Math.min(losses, LOSS_BUCKETS - 1)]!;
      n.games++;
      l.games++;
      if (g.win) {
        n.wins++;
        l.wins++;
        losses = 0;
      } else losses++;
    });
  }
  return {
    byGameNumber: num.map((c) => bucket(c.games, c.wins)),
    afterLosses: loss.map((c) => bucket(c.games, c.wins)),
  };
}

export interface RoleShare {
  role: string;
  games: number;
  share: number;
}

export function roleDistribution(rows: readonly GameRow[]): RoleShare[] {
  const games = valid(rows).filter((r) => r.position);
  const count = new Map<string, number>();
  for (const g of games) count.set(g.position!, (count.get(g.position!) ?? 0) + 1);
  return [...count.entries()].map(([role, n]) => ({ role, games: n, share: n / games.length })).sort((a, b) => b.games - a.games);
}

export interface PoolDiversity {
  games: number;
  distinctChampions: number;
  /** Part des 3 champions les plus joués. */
  top3Share: number;
  /** Nombre « effectif » de champions : exp(entropie de Shannon). 1 = one-trick. */
  effectiveChampions: number;
  enough: boolean;
}

export function poolDiversity(rows: readonly GameRow[]): PoolDiversity {
  const games = valid(rows);
  const count = new Map<number, number>();
  for (const g of games) count.set(g.championId, (count.get(g.championId) ?? 0) + 1);
  const sorted = [...count.values()].sort((a, b) => b - a);
  const total = games.length;
  const entropy = total ? -sorted.reduce((s, n) => s + (n / total) * Math.log(n / total), 0) : 0;
  return {
    games: total,
    distinctChampions: sorted.length,
    top3Share: total ? sorted.slice(0, 3).reduce((a, b) => a + b, 0) / total : 0,
    effectiveChampions: total ? Math.exp(entropy) : 0,
    enough: total >= MIN_SAMPLE,
  };
}

export const DURATION_BUCKETS = [
  { id: 'short', label: 'Courte', maxMin: 25 },
  { id: 'medium', label: 'Moyenne', maxMin: 35 },
  { id: 'long', label: 'Longue', maxMin: Infinity },
] as const;

/** Parties « courtes » < 25 min, « moyennes » 25–35 min, « longues » ≥ 35 min. */
export function durationBuckets(rows: readonly GameRow[]): Array<Bucket & { id: string; label: string }> {
  return DURATION_BUCKETS.map((b, i) => {
    const min = i === 0 ? 0 : DURATION_BUCKETS[i - 1]!.maxMin;
    const sel = valid(rows).filter((r) => r.durationS / 60 >= min && r.durationS / 60 < b.maxMin);
    return { id: b.id, label: b.label, ...bucket(sel.length, sel.filter((r) => r.win).length) };
  });
}

export interface RecentForm {
  recent: Bucket;
  overall: Bucket;
  /** recent - overall, en points de winrate (0.05 = +5 pts), null si l'échantillon est insuffisant. */
  delta: number | null;
}

export function recentForm(rows: readonly GameRow[]): RecentForm {
  const games = valid(rows).sort((a, b) => b.gameStart - a.gameStart);
  const recent = games.slice(0, RECENT_WINDOW);
  const r = bucket(recent.length, recent.filter((g) => g.win).length, RECENT_WINDOW / 2);
  const o = bucket(games.length, games.filter((g) => g.win).length, RECENT_WINDOW * 2);
  return { recent: r, overall: o, delta: r.enough && o.enough && r.winrate !== null && o.winrate !== null ? r.winrate - o.winrate : null };
}

// ───────── Créneaux horaires lisibles ─────────

/** Tranches de la journée (heure locale). */
export const TIME_BANDS = [
  { id: 'night', label: 'Nuit', hours: '0 h – 6 h', from: 0, to: 6 },
  { id: 'morning', label: 'Matin', hours: '6 h – 12 h', from: 6, to: 12 },
  { id: 'afternoon', label: 'Après-midi', hours: '12 h – 18 h', from: 12, to: 18 },
  { id: 'evening', label: 'Soir', hours: '18 h – 24 h', from: 18, to: 24 },
] as const;
export const DAY_LABELS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'] as const;
/** Parties minimum pour désigner un meilleur / pire créneau. */
export const MIN_SLOT_SAMPLE = 5;

/** Grille jour (lundi = 0) × tranche : nombre de parties et winrate. */
export function bandHeatmap(rows: readonly GameRow[]): Bucket[][] {
  const grid = Array.from({ length: 7 }, () => TIME_BANDS.map(() => ({ games: 0, wins: 0 })));
  for (const r of valid(rows)) {
    const d = new Date(r.gameStart);
    const band = TIME_BANDS.findIndex((b) => d.getHours() >= b.from && d.getHours() < b.to);
    const cell = grid[(d.getDay() + 6) % 7]![band]!;
    cell.games++;
    if (r.win) cell.wins++;
  }
  return grid.map((line) => line.map((c) => bucket(c.games, c.wins, MIN_SLOT_SAMPLE)));
}

export interface Slot {
  day: number;
  band: number;
  bucket: Bucket;
}

/** Meilleur et pire créneau parmi ceux qui ont assez de parties (null si aucun). */
export function bestWorstSlots(grid: Bucket[][]): { best: Slot | null; worst: Slot | null } {
  const slots: Slot[] = [];
  grid.forEach((line, day) => line.forEach((b, band) => b.enough && b.winrate !== null && slots.push({ day, band, bucket: b })));
  if (slots.length < 2) return { best: null, worst: null };
  const sorted = [...slots].sort((a, b) => b.bucket.winrate! - a.bucket.winrate! || b.bucket.games - a.bucket.games);
  return { best: sorted[0]!, worst: sorted[sorted.length - 1]! };
}

/** Nombre de parties par jour de la semaine (lundi = 0), avec winrate. */
export function weekdayBuckets(rows: readonly GameRow[]): Bucket[] {
  const days = Array.from({ length: 7 }, () => ({ games: 0, wins: 0 }));
  for (const r of valid(rows)) {
    const d = days[(new Date(r.gameStart).getDay() + 6) % 7]!;
    d.games++;
    if (r.win) d.wins++;
  }
  return days.map((d) => bucket(d.games, d.wins, MIN_CELL_SAMPLE * 2));
}

/** Parties par heure (0..23). */
export function hourHistogram(rows: readonly GameRow[]): number[] {
  const h = Array.from({ length: 24 }, () => 0);
  for (const r of valid(rows)) h[new Date(r.gameStart).getHours()]!++;
  return h;
}
