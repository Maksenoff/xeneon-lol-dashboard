/**
 * Courbe de LP reconstituée. Riot ne fournit AUCUN historique de LP : on part du rang ACTUEL (exact) et on
 * remonte la liste des parties classées de la file en retirant à chaque partie un gain estimé
 * (+g pour une victoire, −g pour une défaite). Le résultat est une ESTIMATION, d'autant moins précise
 * qu'on remonte loin : l'interface la présente comme telle, et superpose les relevés réels quand il y en a.
 */
import { absoluteLp } from '../domain/rank.js';
import type { GameRow } from './rows.js';

/** Gain/perte de LP moyen par partie classée supposé quand on ne peut pas le calibrer. */
export const DEFAULT_LP_PER_GAME = 20;
export const RANKED_QUEUES = { RANKED_SOLO_5x5: 420, RANKED_FLEX_SR: 440 } as const;

export interface LpPointEst {
  /** Fin de la partie (ms). */
  t: number;
  /** LP absolus APRÈS la partie. */
  value: number;
  win: boolean;
  matchId: string;
  championId: number;
}

/** Parties classées de la file, de la plus ancienne à la plus récente (remakes exclus). */
export function rankedGames(rows: readonly GameRow[], queueType: keyof typeof RANKED_QUEUES): GameRow[] {
  return rows.filter((r) => r.queueId === RANKED_QUEUES[queueType] && !r.remake).sort((a, b) => a.gameEnd - b.gameEnd);
}

export function reconstructLp(
  games: readonly GameRow[],
  current: { tier: string; division: string; lp: number },
  gain = DEFAULT_LP_PER_GAME,
): LpPointEst[] {
  const end = absoluteLp(current.tier, current.division, current.lp);
  if (end === null) return [];
  const out: LpPointEst[] = [];
  let after = end;
  for (let i = games.length - 1; i >= 0; i--) {
    const g = games[i]!;
    out.push({ t: g.gameEnd, value: after, win: g.win, matchId: g.matchId, championId: g.championId });
    after -= g.win ? gain : -gain;
  }
  return out.reverse();
}

export interface LpSummary {
  games: number;
  wins: number;
  /** Variation nette estimée sur la période. */
  net: number;
  peak: number;
  trough: number;
  longestWinStreak: number;
  longestLossStreak: number;
}

export function summarizeLp(points: readonly LpPointEst[]): LpSummary | null {
  if (points.length === 0) return null;
  let win = 0;
  let loss = 0;
  let bw = 0;
  let bl = 0;
  for (const p of points) {
    win = p.win ? win + 1 : 0;
    loss = p.win ? 0 : loss + 1;
    bw = Math.max(bw, win);
    bl = Math.max(bl, loss);
  }
  const values = points.map((p) => p.value);
  return {
    games: points.length,
    wins: points.filter((p) => p.win).length,
    net: points[points.length - 1]!.value - points[0]!.value,
    peak: Math.max(...values),
    trough: Math.min(...values),
    longestWinStreak: bw,
    longestLossStreak: bl,
  };
}
