/** Statistiques agrégées par champion, avec filtre de rôle optionnel. */
import { csPerMin, damagePerMin, kdaRatio, minutes, type GameRow } from './rows.js';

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
  avgKills: number;
  avgDeaths: number;
  avgAssists: number;
  goldPerMin: number;
  visionPerMin: number;
  /** Fin de la partie la plus récente (ms epoch). */
  lastPlayed: number;
  /** Rôle le plus joué sur ce champion. */
  mainRole: string | null;
  pentaKills: number;
  /** Résultats des 5 dernières parties sur ce champion, la plus récente d'abord. */
  recent: boolean[];
}

const mean = (xs: number[]): number => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

function topRole(games: GameRow[]): string | null {
  const c = new Map<string, number>();
  for (const g of games) if (g.position) c.set(g.position, (c.get(g.position) ?? 0) + 1);
  return [...c.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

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
        avgKills: mean(games.map((g) => g.kills)),
        avgDeaths: mean(games.map((g) => g.deaths)),
        avgAssists: mean(games.map((g) => g.assists)),
        goldPerMin: mean(games.map((g) => g.gold / minutes(g))),
        visionPerMin: mean(games.map((g) => g.vision / minutes(g))),
        lastPlayed: Math.max(...games.map((g) => g.gameEnd)),
        mainRole: topRole(games),
        pentaKills: games.reduce((s, g) => s + g.pentaKills, 0),
        recent: [...games].sort((a, b) => b.gameStart - a.gameStart).slice(0, 5).map((g) => g.win),
      };
    })
    .sort((a, b) => b.games - a.games || b.winrate - a.winrate);
}

export { kdaRatio };
