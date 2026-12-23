import { describe, expect, it } from 'vitest';
import { combats, multiKills, vue } from './evenements';

const k = (t: number, tueur: number, victime: number) => ({ t, tueur, victime });

describe('évènements du déroulé', () => {
  it('détecte un triple kill (chaque kill à moins de 10 s) et pas deux séries séparées', () => {
    expect(multiKills([k(1000, 1, 6), k(6000, 1, 7), k(14000, 1, 8)])).toEqual([{ t: 14000, joueur: 1, n: 3 }]);
    expect(multiKills([k(1000, 1, 6), k(6000, 1, 7), k(30000, 1, 8)])).toEqual([]);
  });
  it('plafonne à penta', () => {
    const ms = [1, 2, 3, 4, 5, 6].map((i) => k(i * 4000, 1, 5 + i));
    expect(multiKills(ms)[0]!.n).toBe(5);
  });
  it('regroupe un combat de 4 meurtres ou plus et repère l’ACE', () => {
    const equipeDe = (p: number) => (p <= 5 ? 100 : 200);
    const f = combats([k(0, 1, 6), k(3000, 2, 7), k(6000, 1, 8), k(9000, 3, 9), k(12000, 1, 10)], equipeDe);
    expect(f).toHaveLength(1);
    expect(f[0]).toMatchObject({ bleu: 5, rouge: 0, gagnant: 100, ace: 200, meilleur: 1, meilleurN: 3 });
    expect(combats([k(0, 1, 6), k(60000, 2, 7)], equipeDe)).toEqual([]);
  });
  it('lit l’écart du point de vue d’une équipe', () => {
    expect(vue(500, 100)).toBe(500);
    expect(vue(500, 200)).toBe(-500);
  });
});
