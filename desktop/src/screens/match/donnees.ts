/** Calculs communs aux onglets du détail d'une partie (aucune requête, aucune règle de calcul nouvelle). */
import { badgesFor, type CompactTimeline, type GameRow, type MatchDto, type TeamDto } from '@xeneon/core';

export const nomJoueur = (r: GameRow | undefined): string => r?.riotIdName ?? r?.championName ?? '?';
export const idJoueur = (r: GameRow | undefined): string => (r?.riotIdName ? `${r.riotIdName}#${r.riotIdTag ?? ''}` : (r?.championName ?? '?'));
export const nombre = (n: number): string => n.toLocaleString('fr-FR');
export const roleCourt = (role: string | null): string => (role === 'BOTTOM' ? 'ADC' : role === 'UTILITY' ? 'support' : role === 'MIDDLE' ? 'mid' : role === 'JUNGLE' ? 'jungle' : role === 'TOP' ? 'top' : '');

/** Joueur mis en avant : toi s'il a joué la partie, sinon le joueur au meilleur score. */
export function perspective(rows: readonly GameRow[], monId: string, scores: ReadonlyMap<string, { score: number }>): GameRow {
  const moi = monId ? rows.find((r) => monId === `${r.riotIdName ?? ''}#${r.riotIdTag ?? ''}`.toLowerCase()) : undefined;
  if (moi) return moi;
  return [...rows].sort((a, b) => (scores.get(b.puuid)?.score ?? 0) - (scores.get(a.puuid)?.score ?? 0))[0]!;
}

export interface BilanEquipe {
  kills: number; deaths: number; assists: number; gold: number; damage: number;
  towers: number; dragons: number; barons: number; heralds: number; grubs: number; inhibitors: number;
  bans: Array<{ championId: number; pickTurn: number }>;
  win: boolean;
}

export function bilanEquipe(rows: readonly GameRow[], teams: readonly TeamDto[] | undefined, id: number): BilanEquipe {
  const r = rows.filter((x) => x.teamId === id);
  const t = teams?.find((x) => x.teamId === id);
  const o = t?.objectives;
  return {
    kills: r.reduce((s, x) => s + x.kills, 0), deaths: r.reduce((s, x) => s + x.deaths, 0), assists: r.reduce((s, x) => s + x.assists, 0),
    gold: r.reduce((s, x) => s + x.gold, 0), damage: r.reduce((s, x) => s + x.damage, 0),
    towers: o?.tower?.kills ?? 0, dragons: o?.dragon?.kills ?? 0, barons: o?.baron?.kills ?? 0, heralds: o?.riftHerald?.kills ?? 0,
    grubs: o?.horde?.kills ?? 0, inhibitors: o?.inhibitor?.kills ?? 0, bans: t?.bans ?? [], win: r[0]?.win ?? false,
  };
}

export const aObjectifs = (match: MatchDto): boolean => !!match.info.teams?.some((t) => t.objectives);

/** Badges factuels de la partie pour l'en-tête (remontada comprise si la timeline est là). */
export function badgesEntete(row: GameRow, compact: CompactTimeline | null): string[] {
  const out: string[] = [];
  if (compact?.comeback) out.push('Remontada');
  return out.concat(badgesFor(row).map((b) => ({ penta: 'Pentakill', quadra: 'Quadrakill', deathless: 'Sans mort', solo_kills: 'Solo kills', epic_steal: 'Objectif volé', comeback: 'Remontada' })[b]));
}

/** Minute (décimale) d'un instant de la partie, bornée à la durée réelle. */
export const minute = (ms: number, dureeMs: number): number => Math.min(ms, dureeMs) / 60_000;

/** Abscisses (en minutes) des valeurs par minute de la timeline : la dernière tombe à la FIN de la partie, pas sur une minute pleine. */
export function abscisses(n: number, dureeMs: number): number[] {
  const fin = dureeMs / 60_000;
  return Array.from({ length: n }, (_, i) => (i === n - 1 && n > 1 ? Math.min(Math.max(fin, i - 0.99), i) : i));
}
