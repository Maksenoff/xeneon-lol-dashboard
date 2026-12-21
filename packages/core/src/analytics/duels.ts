/**
 * Duels par lane (Top vs Top, etc.) à partir des 10 lignes d'une partie.
 * Chaque duel compare les statistiques finales des deux joueurs du même rôle.
 */
import { POSITION_ORDER } from '../domain/positions.js';
import { csPerMin, damagePerMin, kdaRatio, visionPerMin, type GameRow } from './rows.js';

export type DuelStatId = 'kda' | 'damage' | 'kp' | 'csPerMin' | 'gold' | 'vision';

export interface DuelStat {
  id: DuelStatId;
  a: number | null;
  b: number | null;
}

export interface Duel {
  position: string;
  a: GameRow;
  b: GameRow;
  stats: DuelStat[];
}

/** `blueTeam` à gauche, l'autre équipe à droite. Les rôles absents d'un côté sont ignorés. */
export function laneDuels(rows: readonly GameRow[], leftTeam = 100): Duel[] {
  const duels: Duel[] = [];
  for (const position of POSITION_ORDER) {
    const a = rows.find((r) => r.position === position && r.teamId === leftTeam);
    const b = rows.find((r) => r.position === position && r.teamId !== leftTeam);
    if (!a || !b) continue;
    const stats: DuelStat[] = [
      { id: 'kda', a: kdaRatio(a), b: kdaRatio(b) },
      { id: 'damage', a: damagePerMin(a), b: damagePerMin(b) },
      { id: 'kp', a: a.killParticipation, b: b.killParticipation },
      { id: 'csPerMin', a: csPerMin(a), b: csPerMin(b) },
      { id: 'gold', a: a.gold, b: b.gold },
      { id: 'vision', a: visionPerMin(a), b: visionPerMin(b) },
    ];
    duels.push({ position, a, b, stats });
  }
  return duels;
}
