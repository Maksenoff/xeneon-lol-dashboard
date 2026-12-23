import { describe, expect, it } from 'vitest';
import { compactTimeline, COMEBACK_DEFICIT_GOLD } from '../src/analytics/timeline.js';
import { laneDuels } from '../src/analytics/duels.js';
import { matchToRows } from '../src/analytics/rows.js';
import type { MatchTimelineDto, MatchTimelineEvent } from '../src/riot/types.js';
import { matchDto, participant } from './factories.js';

const POS = ['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY'];
/** 10 joueurs : 1..5 équipe 100, 6..10 équipe 200 ; `winner` = équipe gagnante. */
function game(winner: 100 | 200) {
  const ps = Array.from({ length: 10 }, (_, i) => participant({ puuid: `P${i + 1}`, teamId: i < 5 ? 100 : 200, teamPosition: POS[i % 5], win: (i < 5 ? 100 : 200) === winner }));
  return matchDto('M1', ps, { gameDuration: 600 });
}

/** `blueLead(m)` : avance d'or de l'équipe bleue à la minute m ; le CS de bleu = 10×m, rouge = 8×m. */
function timeline(blueLead: (m: number) => number, events: Array<[number, MatchTimelineEvent]> = [], minutes = 10): MatchTimelineDto {
  const frames = Array.from({ length: minutes + 1 }, (_, m) => ({
    timestamp: m * 60_000,
    participantFrames: Object.fromEntries(
      Array.from({ length: 10 }, (_, i) => {
        const blue = i < 5;
        const gold = 1000 * m + (blue ? blueLead(m) / 5 : 0);
        return [String(i + 1), { totalGold: gold, minionsKilled: (blue ? 10 : 8) * m, jungleMinionsKilled: 0, level: m + 1 }];
      }),
    ),
    events: events.filter(([t]) => t >= m * 60_000 && t < (m + 1) * 60_000).map(([t, e]) => ({ ...e, timestamp: t })),
  }));
  return { metadata: { matchId: 'M1', participants: [] }, info: { frameInterval: 60_000, frames, participants: Array.from({ length: 10 }, (_, i) => ({ participantId: i + 1, puuid: `P${i + 1}` })) } };
}

describe('compactTimeline', () => {
  it('écarts d’or et de CS par minute (point de vue équipe bleue)', () => {
    const c = compactTimeline(game(100), timeline((m) => 200 * m));
    expect(c.goldDiff).toHaveLength(11);
    expect(c.goldDiff[5]).toBe(1000);
    expect(c.csDiff[5]).toBe(5 * (50 - 40)); // 5 joueurs × (10m − 8m)
    expect(c.winner).toBe(100);
  });

  it('duels de lane à 10 et 15 minutes (15 absent si la partie est plus courte)', () => {
    const c = compactTimeline(game(100), timeline((m) => 500 * m));
    const top = c.duels.find((d) => d.position === 'TOP')!;
    expect(top).toMatchObject({ blue: 1, red: 6, goldDiff10: 1000, csDiff10: 20, goldDiff15: null, csDiff15: null });
    expect(c.duels).toHaveLength(5);
  });

  it('écart d’or de chaque duel de lane, minute par minute', () => {
    const c = compactTimeline(game(100), timeline((m) => 500 * m));
    expect(c.v).toBe(3);
    expect(c.laneGold).toHaveLength(5);
    expect(c.laneGold![0]).toMatchObject({ blue: 1, red: 6 });
    expect(c.laneGold![0]!.diff).toHaveLength(c.goldDiff.length);
    expect(c.laneGold![0]!.diff[10]).toBe(1000);
    // La somme des cinq duels redonne l'écart d'équipe.
    expect(c.goldDiff.map((_, i) => c.laneGold!.reduce((s, l) => s + l.diff[i]!, 0))).toEqual(c.goldDiff);
  });

  it('objectifs : attribués à l’équipe qui les prend (bâtiment → équipe adverse du propriétaire)', () => {
    const c = compactTimeline(
      game(100),
      timeline(() => 0, [
        [120_000, { type: 'ELITE_MONSTER_KILL', timestamp: 0, monsterType: 'DRAGON', monsterSubType: 'FIRE_DRAGON', killerTeamId: 100 }],
        [240_000, { type: 'BUILDING_KILL', timestamp: 0, buildingType: 'TOWER_BUILDING', teamId: 100, laneType: 'MID_LANE' }],
        [300_000, { type: 'ELITE_MONSTER_KILL', timestamp: 0, monsterType: 'BARON_NASHOR', killerTeamId: 200 }],
        [330_000, { type: 'BUILDING_KILL', timestamp: 0, buildingType: 'INHIBITOR_BUILDING', teamId: 100 }],
      ]),
    );
    expect(c.objectives.map((o) => [o.kind, o.teamId])).toEqual([['dragon', 100], ['tower', 200], ['baron', 200], ['inhibitor', 200]]);
    expect(c.keyPoints.map((k) => k.id)).toEqual(expect.arrayContaining(['baron', 'first_inhibitor']));
  });

  it('âme du dragon : 4e dragon d’une équipe', () => {
    const dr = (t: number) => [t, { type: 'ELITE_MONSTER_KILL', timestamp: 0, monsterType: 'DRAGON', killerTeamId: 100 }] as [number, MatchTimelineEvent];
    const c = compactTimeline(game(100), timeline(() => 0, [dr(60_000), dr(120_000), dr(180_000), dr(240_000)]));
    expect(c.keyPoints.filter((k) => k.id === 'soul')).toEqual([{ id: 'soul', t: 240_000, teamId: 100 }]);
  });

  it('premier sang, achats (avec annulation) et ordre des compétences', () => {
    const c = compactTimeline(
      game(100),
      timeline(() => 0, [
        [90_000, { type: 'CHAMPION_KILL', timestamp: 0, killerId: 3, victimId: 8 }],
        [10_000, { type: 'ITEM_PURCHASED', timestamp: 0, participantId: 1, itemId: 1055 }],
        [20_000, { type: 'ITEM_PURCHASED', timestamp: 0, participantId: 1, itemId: 2003 }],
        [25_000, { type: 'ITEM_UNDO', timestamp: 0, participantId: 1, beforeId: 2003, afterId: 0 }],
        [30_000, { type: 'SKILL_LEVEL_UP', timestamp: 0, participantId: 1, skillSlot: 1, levelUpType: 'NORMAL' }],
        [70_000, { type: 'SKILL_LEVEL_UP', timestamp: 0, participantId: 1, skillSlot: 2, levelUpType: 'NORMAL' }],
        [80_000, { type: 'SKILL_LEVEL_UP', timestamp: 0, participantId: 1, skillSlot: 1, levelUpType: 'EVOLVE' }],
      ]),
    );
    expect(c.keyPoints.find((k) => k.id === 'first_blood')).toMatchObject({ t: 90_000, killer: 3, victim: 8, teamId: 100 });
    expect(c.builds['1']!.items).toEqual([{ t: 10_000, itemId: 1055 }]);
    expect(c.builds['1']!.skills).toEqual([1, 2]);
  });

  it('plus gros écart d’or', () => {
    const c = compactTimeline(game(100), timeline((m) => (m === 6 ? -4000 : 100)));
    expect(c.keyPoints.find((k) => k.id === 'max_lead')).toEqual({ id: 'max_lead', t: 360_000, teamId: 200, gold: 4000 });
  });

  it('remontada : l’équipe gagnante a été menée d’au moins 3000 or, puis a pris l’avantage pour de bon', () => {
    // Bleu gagne ; mené de 3500 à la minute 4, devant dès la minute 8.
    const lead = (m: number) => [0, -1000, -2500, -3200, -3500, -2000, -500, -100, 400, 1200, 2000][m]!;
    const c = compactTimeline(game(100), timeline(lead));
    expect(c.winnerMaxDeficit).toBe(3500);
    expect(c.winnerMaxDeficit).toBeGreaterThanOrEqual(COMEBACK_DEFICIT_GOLD);
    expect(c.comeback).toBe(true);
    expect(c.keyPoints.find((k) => k.id === 'turning_point')).toMatchObject({ t: 8 * 60_000, teamId: 100 });
  });

  it('pas de basculement si le vainqueur a mené toute la partie ; pas de remontada pour un petit retard', () => {
    const a = compactTimeline(game(100), timeline((m) => 300 * m));
    expect(a.keyPoints.some((k) => k.id === 'turning_point')).toBe(false);
    expect(a.comeback).toBe(false);
    // Rouge gagne en étant mené de 1000 seulement : basculement mais pas de remontada.
    const b = compactTimeline(game(200), timeline((m) => (m < 4 ? 1000 : -1000)));
    expect(b.winner).toBe(200);
    expect(b.comeback).toBe(false);
    expect(b.keyPoints.find((k) => k.id === 'turning_point')?.t).toBe(4 * 60_000);
  });
});

describe('laneDuels', () => {
  it('apparie les joueurs du même rôle des deux équipes', () => {
    const rows = matchToRows(game(100));
    const duels = laneDuels(rows);
    expect(duels.map((d) => d.position)).toEqual(POS);
    expect(duels[0]!.a.teamId).toBe(100);
    expect(duels[0]!.b.teamId).toBe(200);
    expect(duels[0]!.stats.map((s) => s.id)).toEqual(['kda', 'damage', 'kp', 'csPerMin', 'gold', 'vision']);
  });
  it('ignore un rôle manquant d’un côté', () => {
    const rows = matchToRows(game(100)).filter((r) => !(r.teamId === 200 && r.position === 'JUNGLE'));
    expect(laneDuels(rows).map((d) => d.position)).not.toContain('JUNGLE');
  });
});
