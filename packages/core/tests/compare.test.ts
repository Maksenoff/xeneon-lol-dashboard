import { describe, expect, it } from 'vitest';
import { commonChampions, summarize, summarizeCommonMatches, type CommonMatchRow } from '../src/analytics/compare.js';
import { row } from './factories.js';

describe('summarize', () => {
  it('moyennes et winrate, remakes exclus', () => {
    const rows = [row({ win: true, kills: 10, deaths: 0, assists: 0 }), row({ win: false, kills: 0, deaths: 5, assists: 0 }), row({ remake: true })];
    const s = summarize(rows);
    expect(s.games).toBe(2);
    expect(s.winrate).toBe(0.5);
    expect(s.kda).toBeCloseTo(10 / 5);
    expect(s.enough).toBe(false);
  });
  it('joueur sans partie : aucune valeur inventée', () => {
    const s = summarize([]);
    expect(s).toMatchObject({ games: 0, winrate: null, kda: null, csPerMin: null, recentWinrate: null });
  });
});

describe('commonChampions', () => {
  it('ne garde que les champions joués par les deux', () => {
    const a = [row({ championId: 1, championName: 'A' }), row({ championId: 1, championName: 'A' }), row({ championId: 2, championName: 'B' })];
    const b = [row({ championId: 1, championName: 'A', win: false }), row({ championId: 3, championName: 'C' })];
    const c = commonChampions(a, b);
    expect(c).toHaveLength(1);
    expect(c[0]).toMatchObject({ championId: 1, a: { games: 2 }, b: { games: 1, winrate: 0 } });
  });
});

describe('summarizeCommonMatches', () => {
  const m = (sameTeam: boolean, aWin: boolean, bWin: boolean): CommonMatchRow => ({ matchId: 'x', gameEnd: 0, queueId: 420, sameTeam, aWin, bWin, aChampionId: 1, bChampionId: 2 });
  it('sépare duo et face-à-face', () => {
    const s = summarizeCommonMatches([m(true, true, true), m(true, false, false), m(false, true, false), m(false, false, true), m(false, true, false)]);
    expect(s).toEqual({ total: 5, duo: { games: 2, wins: 1 }, versus: { games: 3, aWins: 2, bWins: 1 } });
  });
});
