/**
 * Score de chaque joueur AU SEIN d'une partie, pour désigner le MVP (meilleur de l'équipe gagnante)
 * et l'ACE (meilleur de l'équipe perdante).
 *
 * Pour chaque indicateur (KDA plafonné à 10, part des dégâts de l'équipe, participation aux kills,
 * or par minute, vision par minute), on compare le joueur à la MOYENNE DES 10 JOUEURS de la partie :
 *     r = borné( x / moyenne − 1 , −1 , +1 )
 * Poids : KDA 30 %, dégâts 25 %, participation 20 %, or 15 %, vision 10 %. Un indicateur absent est ignoré.
 *     score = courbe en S de Σ(poids × r) / Σ(poids)  → 0..100, joueur moyen de la partie ≈ 61 (voir `scoreCurve`).
 * Les rôles n'étant pas équivalents (le support n'a pas les dégâts du carry), le score sert à départager
 * les joueurs d'une même équipe, pas à comparer deux rôles dans l'absolu.
 */
import { scoreCurve } from './performance.js';
import { kdaRatio, minutes, type GameRow } from './rows.js';

export const MATCH_SCORE_FORMULA =
  'Score 0–100 comparé aux 10 joueurs de la partie (joueur moyen ≈ 61). Poids : KDA 30 %, part des dégâts 25 %, participation aux kills 20 %, or/min 15 %, vision/min 10 %. MVP = meilleur score de l’équipe gagnante, ACE = meilleur de l’équipe perdante.';

const WEIGHTS = { kda: 0.3, damageShare: 0.25, killParticipation: 0.2, goldPerMin: 0.15, visionPerMin: 0.1 } as const;
type Metric = keyof typeof WEIGHTS;

function values(r: GameRow): Partial<Record<Metric, number>> {
  const v: Partial<Record<Metric, number>> = { kda: Math.min(kdaRatio(r), 10), goldPerMin: r.gold / minutes(r), visionPerMin: r.vision / minutes(r) };
  if (r.damageShare !== null) v.damageShare = r.damageShare;
  if (r.killParticipation !== null) v.killParticipation = r.killParticipation;
  return v;
}

const clamp = (x: number) => Math.max(-1, Math.min(1, x));

export interface PlayerMatchScore {
  puuid: string;
  score: number;
  badge: 'MVP' | 'ACE' | null;
}

export function matchScores(rows: readonly GameRow[]): PlayerMatchScore[] {
  const vs = rows.map(values);
  const mean: Partial<Record<Metric, number>> = {};
  for (const m of Object.keys(WEIGHTS) as Metric[]) {
    const xs = vs.map((v) => v[m]).filter((x): x is number => x !== undefined);
    if (xs.length) mean[m] = xs.reduce((a, b) => a + b, 0) / xs.length;
  }
  const scores = rows.map((row, i) => {
    let sum = 0;
    let weights = 0;
    for (const m of Object.keys(WEIGHTS) as Metric[]) {
      const x = vs[i]![m];
      const mu = mean[m];
      if (x === undefined || mu === undefined || mu <= 0) continue;
      sum += WEIGHTS[m] * clamp(x / mu - 1);
      weights += WEIGHTS[m];
    }
    return { puuid: row.puuid, score: weights ? scoreCurve(sum / weights) : 61, badge: null as 'MVP' | 'ACE' | null };
  });
  // Remakes : aucun badge.
  if (rows.some((r) => r.remake)) return scores;
  for (const win of [true, false]) {
    const team = scores.map((s, i) => ({ s, r: rows[i]! })).filter((x) => x.r.win === win);
    const best = team.sort((a, b) => b.s.score - a.s.score)[0];
    if (best) best.s.badge = win ? 'MVP' : 'ACE';
  }
  return scores;
}
