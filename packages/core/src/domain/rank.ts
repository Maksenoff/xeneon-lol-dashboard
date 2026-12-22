/**
 * Échelle de LP « absolue » pour comparer deux rangs, y compris à travers une promotion
 * ou une relégation : palier × 400 + division × 100 + LP.
 * Master, Grandmaster et Challenger partagent la même base (pas de divisions, LP continus).
 */

const TIERS = ['IRON', 'BRONZE', 'SILVER', 'GOLD', 'PLATINUM', 'EMERALD', 'DIAMOND'] as const;
const APEX_TIERS = ['MASTER', 'GRANDMASTER', 'CHALLENGER'] as const;
const DIVISIONS: Record<string, number> = { IV: 0, III: 1, II: 2, I: 3 };
const APEX_BASE = TIERS.length * 400;

export function absoluteLp(tier: string, division: string, lp: number): number | null {
  const t = tier.toUpperCase();
  if ((APEX_TIERS as readonly string[]).includes(t)) return APEX_BASE + lp;
  const tierIndex = (TIERS as readonly string[]).indexOf(t);
  const div = DIVISIONS[division.toUpperCase()];
  if (tierIndex < 0 || div === undefined) return null;
  return tierIndex * 400 + div * 100 + lp;
}

/**
 * Inverse d'absoluteLp, pour afficher un rang moyen. Au-delà de Diamant I, impossible de distinguer
 * Master / Grandmaster / Challenger (seuils variables) : on renvoie MASTER.
 */
export function rankFromAbsolute(abs: number): { tier: string; division: string; lp: number } {
  const value = Math.max(0, Math.round(abs));
  if (value >= APEX_BASE) return { tier: 'MASTER', division: 'I', lp: value - APEX_BASE };
  const tier = TIERS[Math.floor(value / 400)]!;
  const div = Math.floor((value % 400) / 100);
  return { tier, division: ['IV', 'III', 'II', 'I'][div]!, lp: value % 100 };
}

/** Chemin de l'emblème servi par le backend. */
export function emblemPath(tier: string): string {
  return `/api/assets/rank/${tier.toLowerCase()}.png`;
}

const TIER_FR: Record<string, string> = {
  IRON: 'Fer',
  BRONZE: 'Bronze',
  SILVER: 'Argent',
  GOLD: 'Or',
  PLATINUM: 'Platine',
  EMERALD: 'Émeraude',
  DIAMOND: 'Diamant',
  MASTER: 'Maître',
  GRANDMASTER: 'Grand Maître',
  CHALLENGER: 'Challenger',
};

/** Nom français du palier seul : « Émeraude », « Maître »… */
export function tierLabel(tier: string): string {
  return TIER_FR[tier.toUpperCase()] ?? tier;
}

/** « Émeraude II », ou « Maître » pour l'apex. */
export function rankLabel(tier: string, division: string): string {
  const t = tier.toUpperCase();
  const name = TIER_FR[t] ?? tier;
  return (APEX_TIERS as readonly string[]).includes(t) ? name : `${name} ${division}`;
}

export interface RankProgress {
  /** Avancement dans la division, 0..100 (toujours 100 pour l'apex, sans paliers de 100 LP). */
  pct: number;
  apex: boolean;
  /** Prochain rang (« Émeraude I », « Diamant IV », « Maître »), null à l'apex. */
  next: string | null;
  /** LP manquants avant le prochain rang, null à l'apex. */
  lpToNext: number | null;
}

/** Progression vers la division suivante. Au-delà de Diamant I : Maître (qui exige aussi un seuil de LP de la région). */
export function rankProgress(tier: string, division: string, lp: number): RankProgress {
  const t = tier.toUpperCase();
  if ((APEX_TIERS as readonly string[]).includes(t)) return { pct: 100, apex: true, next: null, lpToNext: null };
  const clamped = Math.max(0, Math.min(100, lp));
  const order = ['IV', 'III', 'II', 'I'];
  const i = order.indexOf(division.toUpperCase());
  let next: string;
  if (i >= 0 && i < order.length - 1) next = rankLabel(t, order[i + 1]!);
  else {
    const at = (TIERS as readonly string[]).indexOf(t);
    next = at >= 0 && at < TIERS.length - 1 ? rankLabel(TIERS[at + 1]!, 'IV') : tierLabel('MASTER');
  }
  return { pct: clamped, apex: false, next, lpToNext: 100 - clamped };
}
