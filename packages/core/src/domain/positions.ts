/** Rôles d'une équipe (ordre d'affichage) et reconstitution des rôles que Riot n'a pas su déterminer. */

export const POSITION_ORDER = ['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY'] as const;
export type Position = (typeof POSITION_ORDER)[number];

/** Riot renvoie parfois « Invalid » (ou vide) quand il n'a pas su déterminer le rôle. */
export function validPosition(position: string | null | undefined): string | null {
  return position && (POSITION_ORDER as readonly string[]).includes(position) ? position : null;
}

/**
 * Complète les rôles manquants par élimination, équipe par équipe : les joueurs sans rôle
 * reçoivent, dans l'ordre, les rôles restés libres (ex. Vladimir « Invalid » → BOTTOM si
 * c'est le seul rôle libre). Rien n'est fait si le nombre ne correspond pas.
 */
export function fillMissingPositions(players: Array<{ teamId: number; position: string | null }>): void {
  for (const teamId of new Set(players.map((p) => p.teamId))) {
    const team = players.filter((p) => p.teamId === teamId);
    const taken = new Set(team.map((p) => p.position).filter(Boolean));
    const free = POSITION_ORDER.filter((r) => !taken.has(r));
    const missing = team.filter((p) => !p.position);
    if (missing.length && missing.length === free.length) missing.forEach((p, i) => (p.position = free[i]!));
  }
}
