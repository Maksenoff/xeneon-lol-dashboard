/**
 * Score de performance d'une partie — RELATIF au joueur lui-même (une bonne game « pour lui »).
 *
 * Pour chaque indicateur m (valeur x, moyenne personnelle μ sur ses autres parties) :
 *     r_m = borné( x / μ − 1 , −1 , +1 )
 * Le résultat vaut r = +1 (victoire) ou −1 (défaite). Avec s = Σ(poids_m × r_m) / Σ(poids_m) ∈ [−1, +1] :
 *     score = 100 / (1 + e^(−4,5 × (s + 0,1)))
 * Cette courbe en S garde le 0–100 lisible : une partie moyenne vaut ≈ 61, une victoire moyenne ≈ 75,
 * une défaite moyenne ≈ 44 ; il faut dominer ses propres moyennes ET gagner pour dépasser 90.
 *
 * Poids : KDA 25 %, dégâts (part de l'équipe) 20 %, participation aux kills 15 %,
 *         CS/min 15 %, résultat 15 %, vision/min 10 %.
 * Un indicateur absent (ex. participation sur certains modes) est ignoré et les poids sont renormalisés.
 * Le KDA est plafonné à 10 pour ne pas être écrasé par une partie sans mort.
 * La moyenne personnelle est calculée par rôle quand le joueur a au moins `MIN_ROLE_GAMES` parties à ce rôle,
 * sinon sur toutes ses parties (la vision d'un support n'est pas celle d'un mid).
 * Aucun score sous `MIN_BASELINE_GAMES` parties : « pas assez de données ».
 */
import { csPerMin, kdaRatio, visionPerMin, type GameRow } from './rows.js';

export const MIN_BASELINE_GAMES = 10;
export const MIN_ROLE_GAMES = 8;
export const KDA_CAP = 10;

export const WEIGHTS = { kda: 0.25, damageShare: 0.2, killParticipation: 0.15, csPerMin: 0.15, result: 0.15, visionPerMin: 0.1 } as const;
type Metric = keyof typeof WEIGHTS;

/** Texte affiché en infobulle dans l'interface. */
export const SCORE_FORMULA =
  "Score 0–100 comparé à TES moyennes : une partie moyenne vaut ≈ 61, une victoire moyenne ≈ 75, une défaite moyenne ≈ 44. " +
  "Poids : KDA 25 %, part des dégâts 20 %, participation aux kills 15 %, CS/min 15 %, résultat 15 %, vision/min 10 %. " +
  'Moyennes calculées par rôle (≥ 8 parties) sinon globales. Indicateur absent = ignoré. Minimum 10 parties.';

/** Courbe en S commune aux scores : s ∈ [−1, +1] → 0..100 (s = 0 ≈ 61). */
export function scoreCurve(s: number): number {
  return Math.round((100 / (1 + Math.exp(-4.5 * (s + 0.1)))) * 10) / 10;
}

export type ScoreTier = 'legend' | 'excellent' | 'great' | 'good' | 'average' | 'poor' | 'bad';

/** Paliers de couleur, du meilleur au pire. `min` = score minimum du palier. */
export const SCORE_TIERS: ReadonlyArray<{ id: ScoreTier; min: number; label: string }> = [
  { id: 'legend', min: 90, label: 'Légendaire' },
  { id: 'excellent', min: 80, label: 'Excellent' },
  { id: 'great', min: 70, label: 'Très bon' },
  { id: 'good', min: 60, label: 'Bon' },
  { id: 'average', min: 45, label: 'Correct' },
  { id: 'poor', min: 30, label: 'Faible' },
  { id: 'bad', min: 0, label: 'Très faible' },
];

export function scoreTier(score: number): ScoreTier {
  return (SCORE_TIERS.find((t) => score >= t.min) ?? SCORE_TIERS[SCORE_TIERS.length - 1]!).id;
}

type Values = Partial<Record<Exclude<Metric, 'result'>, number>>;

function values(r: GameRow): Values {
  const v: Values = { kda: Math.min(kdaRatio(r), KDA_CAP), csPerMin: csPerMin(r), visionPerMin: visionPerMin(r) };
  if (r.damageShare !== null) v.damageShare = r.damageShare;
  if (r.killParticipation !== null) v.killParticipation = r.killParticipation;
  return v;
}

function baselines(rows: readonly GameRow[]): Values {
  const out: Values = {};
  const vs = rows.map(values);
  for (const m of ['kda', 'csPerMin', 'visionPerMin', 'damageShare', 'killParticipation'] as const) {
    const xs = vs.map((v) => v[m]).filter((x): x is number => x !== undefined);
    if (xs.length) out[m] = xs.reduce((a, b) => a + b, 0) / xs.length;
  }
  return out;
}

const clamp = (x: number) => Math.max(-1, Math.min(1, x));

export interface ScoredGame {
  row: GameRow;
  score: number;
}

/** Score de chaque partie jouée (hors remakes), ou `null` si le joueur a trop peu de parties. */
export function scoreGames(rows: readonly GameRow[]): ScoredGame[] | null {
  const games = rows.filter((r) => !r.remake);
  if (games.length < MIN_BASELINE_GAMES) return null;
  const global = baselines(games);
  const byRole = new Map<string, Values>();
  for (const role of new Set(games.map((g) => g.position).filter((p): p is string => !!p))) {
    const sel = games.filter((g) => g.position === role);
    if (sel.length >= MIN_ROLE_GAMES) byRole.set(role, baselines(sel));
  }

  return games.map((row) => {
    const base = (row.position && byRole.get(row.position)) || global;
    const v = values(row);
    let sum = 0;
    let weights = 0;
    for (const m of Object.keys(v) as Array<keyof Values>) {
      const mu = base[m];
      if (mu === undefined || mu <= 0) continue;
      sum += WEIGHTS[m] * clamp(v[m]! / mu - 1);
      weights += WEIGHTS[m];
    }
    sum += WEIGHTS.result * (row.win ? 1 : -1);
    weights += WEIGHTS.result;
    return { row, score: scoreCurve(sum / weights) };
  });
}

export type BadgeId = 'penta' | 'quadra' | 'deathless' | 'solo_kills' | 'epic_steal' | 'comeback';

export const BADGE_LABELS: Record<BadgeId, string> = {
  penta: 'Pentakill',
  quadra: 'Quadrakill',
  deathless: 'Sans mort',
  solo_kills: 'Solo kills',
  epic_steal: 'Objectif volé',
  comeback: 'Remontada',
};

/** Badges factuels d'une partie. `comeback` vient de la timeline (voir `isComeback`), absent si elle n'est pas chargée. */
export function badgesFor(r: GameRow, opts: { comeback?: boolean } = {}): BadgeId[] {
  if (r.remake) return [];
  const out: BadgeId[] = [];
  if (r.pentaKills > 0) out.push('penta');
  else if (r.quadraKills > 0) out.push('quadra');
  if (r.deaths === 0 && r.kills + r.assists > 0 && r.durationS >= 15 * 60) out.push('deathless');
  if ((r.soloKills ?? 0) >= 3) out.push('solo_kills');
  if ((r.epicSteals ?? 0) >= 1) out.push('epic_steal');
  if (opts.comeback) out.push('comeback');
  return out;
}
