import { describe, expect, it } from 'vitest';
import { courbe } from './mouvement';

describe('courbe', () => {
  const v = [0, 20, 40, 20, 20, 60, 10];
  const f = courbe(v);
  it('passe exactement par chaque valeur', () => v.forEach((y, i) => expect(f(i)).toBeCloseTo(y, 9)));
  it('ne dépasse jamais les deux valeurs voisines', () => {
    for (let x = 0; x < v.length - 1; x += 0.01) {
      const i = Math.min(v.length - 2, Math.floor(x));
      expect(f(x)).toBeGreaterThanOrEqual(Math.min(v[i]!, v[i + 1]!) - 1e-9);
      expect(f(x)).toBeLessThanOrEqual(Math.max(v[i]!, v[i + 1]!) + 1e-9);
    }
  });
  it('accepte zéro ou une seule valeur', () => {
    expect(courbe([])(0)).toBe(0);
    expect(courbe([7])(3)).toBe(7);
  });
});
