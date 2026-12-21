/**
 * Partie en cours : statistiques « récentes » d'un joueur à partir de ses parties déjà stockées,
 * au format attendu par les repères (`TagInput.recent`), et estimation du rôle (Spectator-V5 ne le donne pas).
 */
import { POSITION_ORDER } from '../domain/positions.js';
import { computeStreaks } from '../domain/streaks.js';
import type { TagInput } from '../domain/tags.js';
import { kdaRatio, type GameRow } from './rows.js';

/** Nombre de parties récentes prises en compte. */
export const RECENT_GAMES = 20;
/** Sort d'invocateur Châtiment (Smite) : seul le jungler le porte. */
export const SMITE_SPELL_ID = 11;

export function recentStats(rows: readonly GameRow[], championId: number): NonNullable<TagInput['recent']> | null {
  const games = rows.filter((r) => !r.remake).sort((a, b) => b.gameStart - a.gameStart).slice(0, RECENT_GAMES);
  if (games.length === 0) return null;
  const wins = games.filter((g) => g.win).length;
  const onChamp = games.filter((g) => g.championId === championId);
  const roleCount = new Map<string, number>();
  for (const g of games) if (g.position) roleCount.set(g.position, (roleCount.get(g.position) ?? 0) + 1);
  const mainRole = [...roleCount.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
  const jungle = games.filter((g) => g.position === 'JUNGLE');
  const streak = computeStreaks(games.map((g) => (g.win ? 'W' : 'L')).reverse()).current;
  return {
    games: games.length,
    winrate: wins / games.length,
    streak: streak ? { result: streak.result, count: streak.count } : null,
    onChampion: onChamp.length
      ? {
          games: onChamp.length,
          winrate: onChamp.filter((g) => g.win).length / onChamp.length,
          kda: onChamp.reduce((s, g) => s + kdaRatio(g), 0) / onChamp.length,
        }
      : null,
    mainRole,
    avgDeaths: games.reduce((s, g) => s + g.deaths, 0) / games.length,
    avgSoloKills: mean(games.map((g) => g.soloKills).filter((x): x is number => x !== null)),
    avgKillParticipation: mean(games.map((g) => g.killParticipation).filter((x): x is number => x !== null)),
    // « Objectifs perdus au vol » n'est pas disponible dans nos lignes : seuls les vols réussis comptent.
    jungle: jungle.length ? { games: jungle.length, steals: jungle.reduce((s, g) => s + (g.epicSteals ?? 0), 0), stolenFrom: 0 } : null,
  };
}

export interface RoleHint {
  championId: number;
  teamId: number;
  spell1Id?: number;
  spell2Id?: number;
  /** Rôle le plus joué par ce joueur sur ce champion (ou globalement), si connu. */
  knownRole?: string | null;
}

/**
 * Estime le rôle de chaque joueur, équipe par équipe : Châtiment → jungle ; sinon rôle connu (parties
 * déjà chargées) tant qu'il n'est pas déjà pris. Les autres restent `null`. Retourne un rôle par entrée.
 */
export function estimateRoles(players: readonly RoleHint[]): Array<string | null> {
  const roles: Array<string | null> = players.map(() => null);
  for (const team of new Set(players.map((p) => p.teamId))) {
    const idx = players.map((p, i) => (p.teamId === team ? i : -1)).filter((i) => i >= 0);
    const taken = new Set<string>();
    for (const i of idx) {
      const p = players[i]!;
      if (p.spell1Id === SMITE_SPELL_ID || p.spell2Id === SMITE_SPELL_ID) {
        roles[i] = 'JUNGLE';
        taken.add('JUNGLE');
      }
    }
    for (const i of idx) {
      const known = players[i]!.knownRole;
      if (!roles[i] && known && (POSITION_ORDER as readonly string[]).includes(known) && !taken.has(known)) {
        roles[i] = known;
        taken.add(known);
      }
    }
  }
  return roles;
}

/** Ordre d'affichage par rôle (rôle inconnu en dernier, ordre d'origine conservé). */
export function roleOrder(role: string | null, index: number): number {
  const i = role ? (POSITION_ORDER as readonly string[]).indexOf(role) : -1;
  return (i < 0 ? 100 : i) * 100 + index;
}
