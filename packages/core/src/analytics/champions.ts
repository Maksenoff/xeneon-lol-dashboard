/** Statistiques agrégées par champion, avec filtre de rôle optionnel. */
import { csPerMin, damagePerMin, kdaRatio, type GameRow } from './rows.js';

export interface ChampionStats {
  championId: number;
  championName: string;
  games: number;
  wins: number;
  winrate: number;
  /** (K + A) / max(1, D) sur l'ensemble des parties. */
  kda: number;
  csPerMin: number;
  damagePerMin: number;
  /** Moyenne sur les parties où elle est connue, sinon null. */
  killParticipation: number | null;
}

const mean = (xs: number[]): number => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

export function championStats(rows: readonly GameRow[], role?: string): ChampionStats[] {
  const by = new Map<number, GameRow[]>();
  for (const r of rows) {
    if (r.remake || (role && r.position !== role)) continue;
    const list = by.get(r.championId);
    if (list) list.push(r);
    else by.set(r.championId, [r]);
  }
  return [...by.values()]
    .map((games) => {
      const wins = games.filter((g) => g.win).length;
      const k = games.reduce((s, g) => s + g.kills + g.assists, 0);
      const d = games.reduce((s, g) => s + g.deaths, 0);
      const kp = games.map((g) => g.killParticipation).filter((x): x is number => x !== null);
      return {
        championId: games[0]!.championId,
        championName: games[0]!.championName,
        games: games.length,
        wins,
        winrate: wins / games.length,
        kda: k / Math.max(1, d),
        csPerMin: mean(games.map(csPerMin)),
        damagePerMin: mean(games.map(damagePerMin)),
        killParticipation: kp.length ? mean(kp) : null,
      };
    })
    .sort((a, b) => b.games - a.games || b.winrate - a.winrate);
}

export { kdaRatio };
