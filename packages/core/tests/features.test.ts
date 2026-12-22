import { describe, expect, it } from 'vitest';
import { bandHeatmap, bestWorstSlots, hourHistogram, weekdayBuckets } from '../src/analytics/habits.js';
import { championStats } from '../src/analytics/champions.js';
import { computePlayerTags, MIN_TAG_GAMES } from '../src/analytics/playerTags.js';
import { rankedGames, reconstructLp, summarizeLp } from '../src/analytics/lpReconstruct.js';
import { syncRankedSeason } from '../src/sync/ranked.js';
import { RiotClient } from '../src/riot/client.js';
import { RateLimiterRegistry } from '../src/riot/rateLimiter.js';
import type { MatchStore } from '../src/sync/history.js';
import { matchDto, participant, row } from './factories.js';
import { MemoryStorage, res, routerTransport } from './helpers.js';

const many = (n: number, over: (i: number) => Parameters<typeof row>[0] = () => ({})) => Array.from({ length: n }, (_, i) => row({ gameStart: 1e12 - i * 3600_000, gameEnd: 1e12 - i * 3600_000 + 1800_000, ...over(i) }));

describe('créneaux horaires', () => {
  it('range les parties par jour et tranche (heure locale Europe/Paris)', () => {
    // Samedi 2024-01-06 21:30 Paris → soir ; Lundi 2024-01-01 03:00 Paris → nuit
    const sat = Date.UTC(2024, 0, 6, 20, 30);
    const mon = Date.UTC(2024, 0, 1, 2, 0);
    const grid = bandHeatmap([row({ gameStart: sat, win: true }), row({ gameStart: sat + 1000, win: false }), row({ gameStart: mon })]);
    expect(grid[5]![3]).toMatchObject({ games: 2, wins: 1 });
    expect(grid[0]![0]).toMatchObject({ games: 1 });
  });
  it('meilleur et pire créneau seulement avec assez de parties', () => {
    const sat = Date.UTC(2024, 0, 6, 20, 30);
    const mon = Date.UTC(2024, 0, 1, 12, 0); // lundi 13 h = après-midi
    const rows = [
      ...Array.from({ length: 6 }, (_, i) => row({ gameStart: sat + i, win: i < 5 })),
      ...Array.from({ length: 6 }, (_, i) => row({ gameStart: mon + i, win: i < 1 })),
    ];
    const { best, worst } = bestWorstSlots(bandHeatmap(rows));
    expect(best).toMatchObject({ day: 5, band: 3 });
    expect(worst).toMatchObject({ day: 0, band: 2 });
    expect(bestWorstSlots(bandHeatmap([row()])).best).toBeNull();
  });
  it('histogrammes par jour et par heure', () => {
    const t = Date.UTC(2024, 0, 6, 20, 30);
    expect(hourHistogram([row({ gameStart: t })])[21]).toBe(1);
    expect(weekdayBuckets([row({ gameStart: t })])[5]!.games).toBe(1);
  });
});

describe('champions enrichis', () => {
  it('moyennes, dernier jeu, rôle principal, pentakills et 5 derniers résultats', () => {
    const rows = [
      row({ championId: 1, kills: 10, deaths: 0, assists: 0, pentaKills: 1, win: true, gameStart: 100, gameEnd: 200, position: 'MIDDLE' }),
      row({ championId: 1, kills: 0, deaths: 4, assists: 2, win: false, gameStart: 300, gameEnd: 400, position: 'MIDDLE' }),
    ];
    const c = championStats(rows)[0]!;
    expect(c).toMatchObject({ avgKills: 5, avgDeaths: 2, avgAssists: 1, lastPlayed: 400, mainRole: 'MIDDLE', pentaKills: 1 });
    expect(c.recent).toEqual([false, true]);
  });
});

describe('tags de performance', () => {
  it('pas de tag sans assez de parties', () => {
    expect(computePlayerTags(many(MIN_TAG_GAMES - 1))).toEqual([]);
  });
  it('bon farm / vision faible / série, avec les niveaux attendus', () => {
    const rows = many(20, () => ({ position: 'BOTTOM', cs: 30 * 10, durationS: 1800, vision: 5, win: true }));
    const tags = computePlayerTags(rows);
    const byId = Object.fromEntries(tags.map((t) => [t.id, t]));
    expect(byId.farm!.level).toBe('elite'); // 10 CS/min vs 7,2
    expect(byId.vision!.level).toBe('awful'); // 0,17 vs 0,85
    expect(byId.streak!.label).toBe('20 V d’affilée');
    expect(byId.form!.level).toBe('elite');
    expect(tags[0]!.level).toBe('elite'); // l'élite d'abord
  });
  it('« meurt souvent » compare au repère, plus bas = mieux', () => {
    const bad = computePlayerTags(many(12, () => ({ deaths: 10 })));
    expect(bad.find((t) => t.id === 'survival')!.level).toBe('awful');
    const good = computePlayerTags(many(12, () => ({ deaths: 2 })));
    expect(['good', 'elite']).toContain(good.find((t) => t.id === 'survival')!.level);
  });
  it('faits marquants : pentakill, duelliste, vols d’objectifs', () => {
    const rows = many(12, (i) => ({ pentaKills: i === 0 ? 1 : 0, soloKills: 3, epicSteals: i < 4 ? 1 : 0 }));
    const ids = computePlayerTags(rows).map((t) => t.id);
    expect(ids).toEqual(expect.arrayContaining(['penta', 'duelist', 'steals']));
  });
});

describe('courbe de LP reconstituée', () => {
  const cur = { tier: 'EMERALD', division: 'I', lp: 18 };
  it('remonte depuis le rang actuel avec le gain estimé', () => {
    const games = [row({ win: true, gameEnd: 1 }), row({ win: false, gameEnd: 2 }), row({ win: true, gameEnd: 3 })];
    const pts = reconstructLp(games, cur, 20);
    const end = pts.at(-1)!.value;
    expect(pts.map((p) => p.t)).toEqual([1, 2, 3]);
    expect(pts[1]!.value).toBe(end - 20); // avant la dernière victoire
    expect(pts[0]!.value).toBe(end - 20 + 20); // la 2e partie était une défaite : on la « défait »
  });
  it('résumé : net, pic, séries', () => {
    const games = [true, true, true, false, true].map((win, i) => row({ win, gameEnd: i + 1 }));
    const s = summarizeLp(reconstructLp(games, cur, 20))!;
    expect(s).toMatchObject({ games: 5, wins: 4, longestWinStreak: 3, longestLossStreak: 1 });
    expect(s.peak).toBeGreaterThanOrEqual(s.trough);
    expect(summarizeLp([])).toBeNull();
  });
  it('ne garde que la file demandée, sans remakes', () => {
    const rows = [row({ queueId: 420 }), row({ queueId: 440 }), row({ queueId: 420, remake: true })];
    expect(rankedGames(rows, 'RANKED_SOLO_5x5')).toHaveLength(1);
  });
});

describe('syncRankedSeason', () => {
  it('pagine par 100 et ne télécharge que les parties inconnues', async () => {
    const page1 = Array.from({ length: 100 }, (_, i) => `M${i}`);
    const page2 = ['M100', 'M101'];
    const t = routerTransport((req) => {
      if (req.target !== 'riot') return undefined;
      if (req.path.endsWith('/ids')) return res(req.query?.start === '0' ? page1 : page2);
      return res(matchDto(decodeURIComponent(req.path.split('/').pop()!), [participant({ puuid: 'P' })]));
    });
    const saved: string[] = [];
    const store: MatchStore = { knownMatchIds: async (ids) => ids.filter((i) => i !== 'M100' && i !== 'M101'), saveMatch: async (_p, m) => void saved.push(m.metadata.matchId) };
    const client = new RiotClient({ transport: t, storage: new MemoryStorage(), limiters: new RateLimiterRegistry() });
    const p = await syncRankedSeason({ client, store, platform: 'euw1', region: 'europe', puuid: 'P', queue: 420, startTime: 1000 });
    expect(saved.sort()).toEqual(['M100', 'M101']);
    expect(p).toEqual({ done: 102, total: 102, failed: 0 });
    const first = t.fn.mock.calls[0]![0] as { query: Record<string, string> };
    expect(first.query).toMatchObject({ queue: '420', startTime: '1000', start: '0', count: '100' });
  });
});
