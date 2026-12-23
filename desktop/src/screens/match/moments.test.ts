import { describe, expect, it } from 'vitest';
import type { CompactTimeline, GameRow } from '@xeneon/core';
import { analyser } from './evenements';
import { completerClutch, ecartDuel, moments } from './moments';

const rows = Array.from({ length: 10 }, (_, i) => ({ puuid: `P${i + 1}`, riotIdName: `J${i + 1}`, championId: i + 1, championName: `C${i + 1}`, teamId: i < 5 ? 100 : 200, win: i < 5 })) as unknown as GameRow[];
const equipeDe = (p: number) => (p <= 5 ? 100 : 200);
/** Bleu mené jusqu'à 12 min, devant pour de bon à 13, puis l'écart grandit. */
const goldDiff = [0, -200, -400, -600, -900, -1200, -1500, -1800, -2000, -2000, -2000, -1200, -400, 300, 600, 900, 1200, 1500, 1800, 2100, 2400, 3900, 5400, 6000, 6300];
const base: CompactTimeline = {
  v: 3, durationMs: 24 * 60_000, goldDiff, csDiff: goldDiff.map(() => 0), duels: [], builds: {}, winner: 100, winnerMaxDeficit: 2000, comeback: false,
  laneGold: [{ blue: 1, red: 6, diff: goldDiff.map((_, m) => (m < 11 ? -300 : 500)) }],
  kills: [[600_000, 1, 6], [606_000, 1, 7], [612_000, 1, 8], [750_000, 2, 9], [1_200_000, 3, 6], [1_205_000, 3, 7], [1_210_000, 8, 4], [1_215_000, 2, 9]],
  objectives: [{ t: 700_000, kind: 'tower', teamId: 100 }, { t: 1_270_000, kind: 'baron', teamId: 100 }],
  keyPoints: [{ id: 'turning_point', t: 780_000, teamId: 100, gold: 2000 }],
};
const lire = (c: CompactTimeline) => { const a = analyser(c, rows, (r) => r.championName); return { a, m: moments(c, rows, a.marqueurs, a.clutch) }; };

describe('moments décisifs', () => {
  it('clutch : triple kill alors que l’équipe est menée, avec le duel et la suite', () => {
    const { a } = lire(base);
    const f = completerClutch(base, a.clutch!, a.marqueurs, equipeDe);
    expect(f).toMatchObject({ joueur: 1, n: 3, vrai: true, retard: 2000, dureeS: 12, duel: { adversaire: 6, avant: -300, apres: 500 } });
    expect(f.elimines.map((k) => k.victime)).toEqual([6, 7, 8]);
    expect(f.suite.map((s) => s.type)).toEqual(['tour']);
  });
  it('tournant, puis combat et Nashor réunis en une seule avance confirmée', () => {
    const { m } = lire(base);
    expect(m.map((x) => [x.sorte, x.titre])).toEqual([['tournant', 'Bleu passe devant'], ['avance', 'Combat gagné 3–1, puis Nashor']]);
    expect(m[0]).toMatchObject({ retard: 2000, heros: 2 });
    expect(m[1]!.elimines).toHaveLength(4);
  });
  it('le gain affiché ne contient jamais le bonus de classement', () => {
    const { a } = lire(base);
    const nashor = a.decisifs.find((d) => d.type === 'nashor')!;
    expect(nashor.gain).toBe(goldDiff[24]! - goldDiff[21]!);
    expect(nashor.poids).toBe(nashor.gain + 1500);
  });
  it('rien d’inventé : pas de duel sans données par minute, pas de moment sans meurtres ni objectifs', () => {
    expect(ecartDuel({ ...base, laneGold: undefined }, 1, 600_000)).toBeNull();
    expect(lire({ ...base, kills: undefined, objectives: [], keyPoints: [] }).m).toEqual([]);
  });
});
