/**
 * Score de performance d'une partie — RELATIF au joueur lui-même (une bonne game « pour lui »).
 *
 * Pour chaque indicateur m (valeur x, moyenne personnelle μ sur ses autres parties) :
 *     r_m = borné( x / μ − 1 , −1 , +1 )
 * Le résultat vaut r = +1 (victoire) ou −1 (défaite).
 *     score = 50 + 50 × Σ(poids_m × r_m) / Σ(poids_m)         → 0..100, 50 = partie « moyenne »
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
  "Score 0–100 comparé à TES moyennes (50 = partie moyenne). Pour chaque indicateur : écart relatif à ta moyenne, borné à ±100 %. " +
  "Poids : KDA 25 %, part des dégâts 20 %, participation aux kills 15 %, CS/min 15 %, résultat 15 %, vision/min 10 %. " +
  'Moyennes calculées par rôle (≥ 8 parties) sinon globales. Indicateur absent = ignoré. Minimum 10 parties.';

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
    return { row, score: Math.round((50 + (50 * sum) / weights) * 10) / 10 };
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
