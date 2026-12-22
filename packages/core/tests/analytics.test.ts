import { describe, expect, it } from 'vitest';
import { matchToRows } from '../src/analytics/rows.js';
import { groupSessions } from '../src/analytics/sessions.js';
import { championStats } from '../src/analytics/champions.js';
import { durationBuckets, heatmap, MIN_SAMPLE, poolDiversity, recentForm, roleDistribution, sessionHabits } from '../src/analytics/habits.js';
import { badgesFor, MIN_BASELINE_GAMES, scoreCurve, scoreGames, scoreTier } from '../src/analytics/performance.js';
import { lpCurve, snapshotChanged } from '../src/analytics/lpCurve.js';
import { matchDto, participant, row } from './factories.js';

const MIN = 60_000;
/** Partie à l'instant t (ms) pour construire des séquences contrôlées. */
const at = (t: number, win: boolean, over = {}) => row({ gameStart: t, gameEnd: t + 30 * MIN, win, ...over });

describe('matchToRows', () => {
  it('produit 10 lignes avec part de dégâts, objets, rôle et remake', () => {
    const ps = [
      participant({ puuid: 'A', teamId: 100, totalDamageDealtToChampions: 30000, item0: 3031, item6: 3340, challenges: { killParticipation: 0.7 } }),
      participant({ puuid: 'B', teamId: 100, totalDamageDealtToChampions: 10000, teamPosition: 'Invalid', individualPosition: 'MIDDLE' }),
      participant({ puuid: 'C', teamId: 200, totalDamageDealtToChampions: 5000, gameEndedInEarlySurrender: true }),
    ];
    const rows = matchToRows(matchDto('M1', ps));
    expect(rows).toHaveLength(3);
    expect(rows[0]!.damageShare).toBeCloseTo(0.75);
    expect(rows[0]!.killParticipation).toBe(0.7);
    expect(rows[0]!.items).toEqual([3031, 0, 0, 0, 0, 0, 3340]);
    expect(rows[1]!.position).toBe('MIDDLE'); // repli sur individualPosition
    expect(rows[1]!.killParticipation).toBeNull();
    expect(rows[2]!.remake).toBe(true);
    expect(rows[2]!.gameEnd).toBe(1_700_001_800_000);
  });
});

describe('groupSessions', () => {
  it('coupe quand l’écart dépasse 1 h et ignore les remakes', () => {
    const rows = [at(0, true), at(40 * MIN + 30 * MIN, false), at(10 * 3600_000, true), at(5 * 3600_000, true, { remake: true })];
    const s = groupSessions(rows);
    expect(s.map((x) => x.games.length)).toEqual([2, 1]);
  });
});

describe('championStats', () => {
  it('agrège par champion, filtre par rôle, ignore les remakes', () => {
    const rows = [
      row({ championId: 1, championName: 'A', win: true, kills: 4, deaths: 0, assists: 4 }),
      row({ championId: 1, championName: 'A', win: false, kills: 0, deaths: 2, assists: 0 }),
      row({ championId: 1, championName: 'A', remake: true }),
      row({ championId: 2, championName: 'B', position: 'TOP' }),
    ];
    const all = championStats(rows);
    expect(all[0]).toMatchObject({ championId: 1, games: 2, wins: 1, winrate: 0.5 });
    expect(all[0]!.kda).toBeCloseTo(8 / 2);
    expect(championStats(rows, 'TOP').map((c) => c.championName)).toEqual(['B']);
  });
});

describe('habitudes', () => {
  it('heatmap : jour × heure en heure locale (Europe/Paris), seuil par case', () => {
    // Lundi 2024-01-01 21:30 Paris = 20:30 UTC
    const t = Date.UTC(2024, 0, 1, 20, 30);
    const grid = heatmap([at(t, true), at(t + 1000, false), at(t + 2000, true)]);
    const cell = grid[0]![21]!;
    expect(cell).toMatchObject({ games: 3, wins: 2, enough: true });
    expect(grid[0]![22]!.games).toBe(0);
    expect(grid[1]![21]!.winrate).toBeNull();
  });

  it('winrate selon le numéro de partie et après N défaites d’affilée (dans la session)', () => {
    // Session 1 : D D V ; session 2 : V
    const rows = [at(0, false), at(40 * MIN, false), at(80 * MIN, true), at(20 * 3600_000, true)];
    const h = sessionHabits(rows);
    expect(h.byGameNumber.map((b) => b.games)).toEqual([2, 1, 1, 0, 0]);
    expect(h.byGameNumber[0]!.wins).toBe(1);
    // avant la 3e partie : 2 défaites d'affilée → victoire ; avant la 2e : 1 défaite → défaite
    expect(h.afterLosses.map((b) => [b.games, b.wins])).toEqual([[2, 1], [1, 0], [1, 1], [0, 0]]);
    expect(h.afterLosses[0]!.enough).toBe(false);
  });

  it('refuse d’afficher un pourcentage sous le seuil d’échantillon', () => {
    const rows = Array.from({ length: MIN_SAMPLE - 1 }, (_, i) => at(i * 10 * 3600_000, true));
    expect(durationBuckets(rows)[1]).toMatchObject({ games: MIN_SAMPLE - 1, enough: false });
    expect(poolDiversity(rows).enough).toBe(false);
    expect(recentForm(rows).delta).toBeNull();
  });

  it('répartition des rôles et diversité du pool', () => {
    const rows = [
      ...Array.from({ length: 6 }, () => row({ championId: 1, position: 'BOTTOM' })),
      ...Array.from({ length: 4 }, (_, i) => row({ championId: 10 + i, position: 'MIDDLE' })),
    ];
    expect(roleDistribution(rows)).toEqual([
      { role: 'BOTTOM', games: 6, share: 0.6 },
      { role: 'MIDDLE', games: 4, share: 0.4 },
    ]);
    const d = poolDiversity(rows);
    expect(d.distinctChampions).toBe(5);
    expect(d.top3Share).toBeCloseTo(0.8);
    expect(d.effectiveChampions).toBeGreaterThan(1);
    expect(poolDiversity(Array.from({ length: 10 }, () => row({ championId: 1 }))).effectiveChampions).toBeCloseTo(1);
  });

  it('classe les durées : courte < 25, moyenne 25–35, longue ≥ 35 min', () => {
    const rows = [row({ durationS: 20 * 60 }), row({ durationS: 25 * 60 }), row({ durationS: 34 * 60 }), row({ durationS: 35 * 60 }), row({ durationS: 50 * 60 })];
    expect(durationBuckets(rows).map((b) => b.games)).toEqual([1, 2, 2]);
  });

  it('forme récente vs moyenne globale', () => {
    const old = Array.from({ length: 40 }, (_, i) => at(i * 10 * 3600_000, i % 2 === 0)); // 50 %
    const recent = Array.from({ length: 20 }, (_, i) => at(1e12 + i * 10 * 3600_000, i < 16)); // 80 %
    const f = recentForm([...old, ...recent]);
    expect(f.recent.winrate).toBeCloseTo(0.8);
    expect(f.delta).toBeGreaterThan(0.1);
  });
});

describe('score de performance', () => {
  const base = Array.from({ length: 12 }, (_, i) => row({ win: i % 2 === 0 }));

  it('pas de score sous 10 parties', () => {
    expect(scoreGames(base.slice(0, MIN_BASELINE_GAMES - 1))).toBeNull();
  });

  it('est relatif au joueur : sa meilleure partie > sa partie moyenne > sa pire', () => {
    const best = row({ win: true, kills: 15, deaths: 1, assists: 10, cs: 300, damageShare: 0.4, killParticipation: 0.8, vision: 40 });
    const worst = row({ win: false, kills: 0, deaths: 10, assists: 1, cs: 120, damageShare: 0.1, killParticipation: 0.2, vision: 5 });
    const scored = scoreGames([...base, best, worst])!;
    const s = (r: typeof best) => scored.find((x) => x.row === r)!.score;
    expect(s(best)).toBeGreaterThan(90);
    expect(s(worst)).toBeLessThan(15);
    const avg = scored.filter((x) => base.includes(x.row)).map((x) => x.score);
    for (const v of avg) expect(v).toBeGreaterThan(35), expect(v).toBeLessThan(85);
    for (const x of scored) expect(x.score).toBeGreaterThanOrEqual(0), expect(x.score).toBeLessThanOrEqual(100);
  });

  it('ignore un indicateur absent et renormalise', () => {
    const rows = Array.from({ length: 12 }, () => row({ killParticipation: null, damageShare: null }));
    const scored = scoreGames(rows)!;
    expect(scored[0]!.score).toBeCloseTo(scoreCurve(0.15 / 0.65), 1); // victoire, tout le reste = moyenne
  });

  it('courbe plus juste : partie moyenne ≈ 61, victoire moyenne ≈ 75, défaite moyenne ≈ 44', () => {
    expect(Math.abs(scoreCurve(0) - 61)).toBeLessThan(1);
    expect(Math.abs(scoreCurve(0.15) - 75)).toBeLessThan(1);
    expect(Math.abs(scoreCurve(-0.15) - 44)).toBeLessThan(1);
    expect(scoreCurve(1)).toBeLessThanOrEqual(100);
    expect(scoreCurve(-1)).toBeGreaterThanOrEqual(0);
    expect(scoreCurve(0.5)).toBeGreaterThanOrEqual(90);
  });

  it('paliers de couleur', () => {
    expect([95, 90, 85, 75, 65, 50, 35, 10].map(scoreTier)).toEqual(['legend', 'legend', 'excellent', 'great', 'good', 'average', 'poor', 'bad']);
  });

  it('les badges sont factuels', () => {
    expect(badgesFor(row({ pentaKills: 1, quadraKills: 1 }))).toEqual(['penta']);
    expect(badgesFor(row({ quadraKills: 1 }))).toEqual(['quadra']);
    expect(badgesFor(row({ deaths: 0 }))).toContain('deathless');
    expect(badgesFor(row({ deaths: 0, durationS: 600 }))).not.toContain('deathless');
    expect(badgesFor(row({ soloKills: 3, epicSteals: 1 }))).toEqual(['solo_kills', 'epic_steal']);
    expect(badgesFor(row(), { comeback: true })).toContain('comeback');
    expect(badgesFor(row({ remake: true, pentaKills: 1 }))).toEqual([]);
  });
});

describe('courbe de LP', () => {
  const s = (takenAt: number, tier: string, division: string, lp: number, q = 'RANKED_SOLO_5x5') => ({ queueType: q, tier, division, lp, wins: 0, losses: 0, takenAt });
  it('trie, filtre la file et traverse une promotion', () => {
    const c = lpCurve([s(3, 'EMERALD', 'I', 5), s(1, 'EMERALD', 'II', 90), s(2, 'GOLD', 'I', 0, 'RANKED_FLEX_SR')], 'RANKED_SOLO_5x5');
    expect(c.map((p) => p.t)).toEqual([1, 3]);
    expect(c[1]!.value - c[0]!.value).toBe(15);
  });
  it('détecte un changement de rang', () => {
    const a = s(1, 'GOLD', 'II', 10);
    expect(snapshotChanged(undefined, a)).toBe(true);
    expect(snapshotChanged(a, { ...a, takenAt: 2 })).toBe(false);
    expect(snapshotChanged(a, { ...a, lp: 11 })).toBe(true);
  });
});
