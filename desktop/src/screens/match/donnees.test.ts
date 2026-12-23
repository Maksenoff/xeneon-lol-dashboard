import { describe, expect, it } from 'vitest';
import type { GameRow } from '@xeneon/core';
import { abscisses, bilanEquipe, idJoueur, minute, perspective, roleCourt } from './donnees';

const ligne = (over: Partial<GameRow>) => ({ puuid: 'p', teamId: 100, win: true, kills: 1, deaths: 1, assists: 1, gold: 100, damage: 10, riotIdName: 'A', riotIdTag: 'EUW', championName: 'X', ...over }) as GameRow;

describe('détail de partie : données', () => {
  it('la dernière valeur de la timeline tombe à la fin de la partie, jamais au-delà', () => {
    // partie de 36:58 → 36,97 min ; 38 valeurs (0..37) ; la dernière est à 36,97 et pas à 37
    const x = abscisses(38, (36 * 60 + 58) * 1000);
    expect(x[0]).toBe(0);
    expect(x[36]).toBe(36);
    expect(x[37]).toBeCloseTo(36.97, 2);
    expect(Math.max(...x)).toBeLessThan(37);
    expect(abscisses(1, 1000)).toEqual([0]);
  });
  it('minute bornée à la durée', () => {
    expect(minute(2_220_000, 2_218_000)).toBeCloseTo(36.97, 2);
    expect(minute(60_000, 2_000_000)).toBe(1);
  });
  it('perspective : toi, sinon le meilleur score', () => {
    const rows = [ligne({ puuid: 'a', riotIdName: 'Ami' }), ligne({ puuid: 'b', riotIdName: 'Moi' })];
    const scores = new Map([['a', { score: 80 }], ['b', { score: 40 }]]);
    expect(perspective(rows, 'moi#euw', scores).puuid).toBe('b');
    expect(perspective(rows, '', scores).puuid).toBe('a');
  });
  it('bilan par équipe : kills, objectifs, bannissements', () => {
    const rows = [ligne({ teamId: 100, kills: 5 }), ligne({ teamId: 100, kills: 4 }), ligne({ teamId: 200, kills: 3, win: false })];
    const b = bilanEquipe(rows, [{ teamId: 100, bans: [{ championId: 1, pickTurn: 1 }], objectives: { tower: { first: true, kills: 9 } } }], 100);
    expect(b).toMatchObject({ kills: 9, towers: 9, win: true });
    expect(b.bans).toHaveLength(1);
    expect(bilanEquipe(rows, undefined, 200)).toMatchObject({ kills: 3, win: false, towers: 0 });
  });
  it('libellés', () => {
    expect(idJoueur(ligne({}))).toBe('A#EUW');
    expect(roleCourt('BOTTOM')).toBe('ADC');
    expect(roleCourt(null)).toBe('');
  });
});
