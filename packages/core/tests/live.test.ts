import { describe, expect, it } from 'vitest';
import { estimateRoles, recentStats, roleOrder, SMITE_SPELL_ID } from '../src/analytics/liveStats.js';
import { candidateTags, computeTags, isNegativeTag, NEGATIVE_TAG_IDS, TAG_CATALOG, type TagInput } from '../src/domain/tags.js';
import { row } from './factories.js';

describe('recentStats', () => {
  it('résume les 20 dernières parties : winrate, série, champion, rôle', () => {
    // Plus récentes d'abord : V V V puis D…
    const rows = Array.from({ length: 12 }, (_, i) => row({ gameStart: 1000 - i, win: i < 3 || i % 2 === 0, championId: i < 6 ? 67 : 1, position: 'BOTTOM' }));
    const r = recentStats(rows, 67)!;
    expect(r.games).toBe(12);
    expect(r.streak).toEqual({ result: 'W', count: 3 });
    expect(r.onChampion?.games).toBe(6);
    expect(r.mainRole).toBe('BOTTOM');
    expect(r.avgKillParticipation).toBeCloseTo(0.6);
  });
  it('ignore les remakes, null sans partie', () => {
    expect(recentStats([row({ remake: true })], 1)).toBeNull();
    expect(recentStats([], 1)).toBeNull();
  });
});

describe('estimateRoles', () => {
  it('Châtiment = jungle, rôle connu sinon, sans doublon', () => {
    const roles = estimateRoles([
      { championId: 1, teamId: 100, spell1Id: 4, spell2Id: SMITE_SPELL_ID },
      { championId: 2, teamId: 100, knownRole: 'JUNGLE' }, // jungle déjà pris par le smite
      { championId: 3, teamId: 100, knownRole: 'MIDDLE' },
      { championId: 4, teamId: 200, knownRole: 'JUNGLE' },
    ]);
    expect(roles).toEqual(['JUNGLE', null, 'MIDDLE', 'JUNGLE']);
  });
  it('trie par rôle puis par ordre d’origine', () => {
    expect(roleOrder('TOP', 3)).toBeLessThan(roleOrder('JUNGLE', 0));
    expect(roleOrder(null, 0)).toBeGreaterThan(roleOrder('UTILITY', 9));
  });
});

describe('repères neutres / négatifs', () => {
  it('les repères « weak » forment l’ensemble négatif', () => {
    expect(NEGATIVE_TAG_IDS).toEqual(expect.arrayContaining(['bad_smite', 'death_prone', 'loss_streak', 'struggling', 'off_role']));
    expect(NEGATIVE_TAG_IDS).not.toContain('otp');
    for (const id of NEGATIVE_TAG_IDS) expect(isNegativeTag(TAG_CATALOG.find((d) => d.id === id)!)).toBe(true);
  });
  it('computeTags peut exclure les négatifs sans prendre leur place', () => {
    const input: TagInput = {
      isPlayer: true, championName: 'Vayne', rank: null, masteryLoaded: true, masteryPoints: 500_000, position: 'BOTTOM',
      recent: { games: 20, winrate: 0.3, streak: { result: 'L', count: 4 }, onChampion: { games: 14, winrate: 0.3, kda: 2 }, mainRole: 'BOTTOM', avgDeaths: 9 },
    };
    expect(candidateTags(input).some(isNegativeTag)).toBe(true);
    const all = computeTags(input).map((t) => t.id);
    expect(all).toContain('loss_streak');
    const neutral = computeTags(input, { includeNegative: false });
    expect(neutral.some(isNegativeTag)).toBe(false);
    expect(neutral.map((t) => t.id)).toContain('otp');
  });
});
