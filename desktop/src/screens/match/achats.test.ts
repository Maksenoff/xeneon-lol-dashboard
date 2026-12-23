import { describe, expect, it } from 'vitest';
import type { ItemInfo } from '@xeneon/core';
import { comparer, ecarter, priorites, trierAchats } from './achats';

const or = (total: number) => ({ base: total, total, sell: 0, purchasable: true });
const O: Record<number, ItemInfo> = {
  1056: { name: 'Anneau de Doran', gold: or(400), from: [], into: [] }, 1001: { name: 'Bottes', gold: or(300), from: [], into: [3020] },
  3020: { name: 'Chaussures de sorcier', gold: or(1100), from: [1001], into: [3175] }, 3802: { name: 'Chapitre perdu', gold: or(1200), from: [1052], into: [6655] },
  6655: { name: 'Écho de Luden', gold: or(2750), from: [3802], into: [] }, 2055: { name: 'Balise de contrôle', gold: or(75), from: [], into: [] },
};
const info = (id: number) => O[id];

describe('achats', () => {
  it('sépare départ, gros objets et composants, et ignore les balises', () => {
    const a = trierAchats({ skills: [], items: [{ t: 9000, itemId: 1056 }, { t: 200_000, itemId: 1001 }, { t: 210_000, itemId: 3802 }, { t: 211_000, itemId: 2055 }, { t: 400_000, itemId: 3020 }, { t: 660_000, itemId: 6655 }] }, info);
    expect(a.depart.map((x) => x.itemId)).toEqual([1056]);
    expect(a.gros.map((x) => x.itemId)).toEqual([3020, 6655]);
    expect(a.composants).toEqual([{ t: 200_000, ids: [1001, 3802] }]);
  });
  it('compare les gros objets dans l’ordre', () => {
    expect(comparer([{ t: 100, itemId: 1 }, { t: 500, itemId: 2 }], [{ t: 160, itemId: 3 }]).map((x) => x.ecart)).toEqual([60]);
  });
  it('priorité des compétences et niveau du maximum', () => {
    expect(priorites([1, 3, 2, 1, 1, 4, 1, 1, 3, 3, 4, 3, 3])).toEqual([{ slot: 1, max: 8 }, { slot: 3, max: 13 }, { slot: 2, max: null }]);
  });
  it('écarte sans recouvrement, sans sortir du cadre, et ne bouge rien quand il y a la place', () => {
    expect(ecarter([50, 200], [40, 40], 0, 300)).toEqual([50, 200]);
    const p = ecarter([100, 105, 110, 295], [40, 40, 40, 40], 0, 300);
    p.slice(1).forEach((x, i) => expect(x - p[i]!).toBeGreaterThanOrEqual(40 - 1e-9));
    expect(p.at(-1)).toBeLessThanOrEqual(280);
    const trop = ecarter([10, 20, 30], [50, 50, 50], 0, 90); // trop plein : serré, mais dans le cadre
    expect(trop[0]).toBeGreaterThanOrEqual(0);
    expect(trop[2]).toBeLessThanOrEqual(90);
  });
});
