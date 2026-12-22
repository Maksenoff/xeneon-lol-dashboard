import { describe, expect, it } from 'vitest';
import { CODE_REGION, degrade, laneDepuisParties, riotIdComplet, suggestions, tagFantome, teinte, valide } from './accueilLogique';
import type { GameRow } from '@xeneon/core';

const partie = (position: string | null, remake = false) => ({ position, remake }) as unknown as GameRow;
const joueur = (puuid: string, gameName: string, tagLine = 'EUW') => ({ puuid, gameName, tagLine });

describe('accueil : tag par défaut', () => {
  it('ajoute le code de la région quand le tag manque', () => {
    expect(riotIdComplet('Maksenoff', 'euw1')).toBe('Maksenoff#EUW');
    expect(riotIdComplet('  Maksenoff# ', 'eun1')).toBe('Maksenoff#EUNE');
    expect(riotIdComplet('Maksenoff#1234', 'euw1')).toBe('Maksenoff#1234');
  });
  it('le texte grisé n’apparaît que sans « # » et avec une saisie', () => {
    expect(tagFantome('Nom', 'na1')).toBe('#NA');
    expect(tagFantome('Nom#', 'na1')).toBe('');
    expect(tagFantome('', 'na1')).toBe('');
  });
  it('chaque plateforme a un code', () => {
    expect(Object.values(CODE_REGION).every((c) => /^[A-Z]{2,4}$/.test(c))).toBe(true);
  });
  it('garde les messages de validation existants', () => {
    expect(valide('Maksenoff', 'euw1').ok).toBe(true);
    expect(valide('', 'euw1')).toMatchObject({ ok: false, error: 'bad_name' });
    expect(valide('Maksenoff#TROPLONG', 'euw1')).toMatchObject({ ok: false, error: 'bad_tag' });
  });
});

describe('accueil : suggestions', () => {
  it('préfixe insensible à la casse, favoris d’abord, sans doublon, limité', () => {
    const fav = [joueur('1', 'Rival'), joueur('2', 'Ayame', '4432')];
    const rec = [joueur('1', 'Rival'), joueur('3', 'Ravi')];
    expect(suggestions('ra', fav, rec).map((p) => p.puuid)).toEqual(['3']);
    expect(suggestions('RI', fav, rec).map((p) => p.puuid)).toEqual(['1']);
    expect(suggestions('ayame#44', fav, rec).map((p) => p.puuid)).toEqual(['2']);
    expect(suggestions('', fav, rec)).toEqual([]);
    expect(suggestions('r', [joueur('a', 'R1'), joueur('b', 'R2'), joueur('c', 'R3')], [joueur('d', 'R4'), joueur('e', 'R5')])).toHaveLength(4);
  });
});

describe('accueil : lane éclairée', () => {
  it('rôle dominant des parties stockées, support sur la lane du bas', () => {
    expect(laneDepuisParties([partie('MIDDLE'), partie('MIDDLE'), partie('TOP')])).toBe(2);
    expect(laneDepuisParties([partie('UTILITY'), partie('UTILITY'), partie('TOP')])).toBe(3);
    expect(laneDepuisParties([partie('JUNGLE')])).toBe(1);
  });
  it('rien d’inventé sans données', () => {
    expect(laneDepuisParties([])).toBeNull();
    expect(laneDepuisParties([partie(null)])).toBeNull();
    expect(laneDepuisParties([partie('TOP', true)])).toBeNull();
  });
});

describe('accueil : détails', () => {
  it('dégradé stable, teinte par palier avec repli neutre', () => {
    expect(degrade('Nox')).toBe(degrade('nox'));
    expect(degrade('Nox')).not.toBe(degrade('Zephyr'));
    expect(teinte('EMERALD')).toBe('#39d58b');
    expect(teinte(undefined)).toBe('#b3bcc2');
  });
});
