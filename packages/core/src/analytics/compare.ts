/**
 * Comparaison de deux joueurs : synthèse chiffrée de chacun, champions en commun et parties communes
 * (duo = même équipe, face-à-face = équipes adverses).
 */
import { championStats } from './champions.js';
import { csPerMin, damagePerMin, visionPerMin, type GameRow } from './rows.js';
import { roleDistribution, recentForm, MIN_SAMPLE, type RoleShare } from './habits.js';

export interface PlayerSummary {
  games: number;
  winrate: number | null;
  kda: number | null;
  csPerMin: number | null;
  visionPerMin: number | null;
  damagePerMin: number | null;
  killParticipation: number | null;
  roles: RoleShare[];
  /** Winrate sur les 20 dernières parties, null si trop peu de parties. */
  recentWinrate: number | null;
  /** Sous ce seuil, les moyennes sont fournies mais l'interface doit prévenir. */
  enough: boolean;
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

export function summarize(rows: readonly GameRow[]): PlayerSummary {
  const g = rows.filter((r) => !r.remake);
  const k = g.reduce((s, r) => s + r.kills + r.assists, 0);
  const d = g.reduce((s, r) => s + r.deaths, 0);
  return {
    games: g.length,
    winrate: g.length ? g.filter((r) => r.win).length / g.length : null,
    kda: g.length ? k / Math.max(1, d) : null,
    csPerMin: mean(g.map(csPerMin)),
    visionPerMin: mean(g.map(visionPerMin)),
    damagePerMin: mean(g.map(damagePerMin)),
    killParticipation: mean(g.map((r) => r.killParticipation).filter((x): x is number => x !== null)),
    roles: roleDistribution(g),
    recentWinrate: recentForm(g).recent.enough ? recentForm(g).recent.winrate : null,
    enough: g.length >= MIN_SAMPLE,
  };
}

export interface CommonChampion {
  championId: number;
  championName: string;
  a: { games: number; winrate: number; kda: number };
  b: { games: number; winrate: number; kda: number };
}

/** Champions joués par les deux joueurs, les plus joués (somme des parties) d'abord. */
export function commonChampions(a: readonly GameRow[], b: readonly GameRow[]): CommonChampion[] {
  const sb = new Map(championStats(b).map((c) => [c.championId, c]));
  return championStats(a)
    .filter((c) => sb.has(c.championId))
    .map((c) => {
      const o = sb.get(c.championId)!;
      return {
        championId: c.championId,
        championName: c.championName,
        a: { games: c.games, winrate: c.winrate, kda: c.kda },
        b: { games: o.games, winrate: o.winrate, kda: o.kda },
      };
    })
    .sort((x, y) => y.a.games + y.b.games - (x.a.games + x.b.games));
}

/** Une partie jouée par les deux joueurs, telle que renvoyée par le stockage local. */
export interface CommonMatchRow {
  matchId: string;
  gameEnd: number;
  queueId: number;
  sameTeam: boolean;
  aWin: boolean;
  bWin: boolean;
  aChampionId: number;
  bChampionId: number;
}

export interface CommonMatchesSummary {
  total: number;
  /** Même équipe : « duo ». */
  duo: { games: number; wins: number };
  /** Équipes adverses : A contre B. */
  versus: { games: number; aWins: number; bWins: number };
}

export function summarizeCommonMatches(rows: readonly CommonMatchRow[]): CommonMatchesSummary {
  const duo = rows.filter((r) => r.sameTeam);
  const versus = rows.filter((r) => !r.sameTeam);
  return {
    total: rows.length,
    duo: { games: duo.length, wins: duo.filter((r) => r.aWin).length },
    versus: { games: versus.length, aWins: versus.filter((r) => r.aWin).length, bWins: versus.filter((r) => r.bWin).length },
  };
}
