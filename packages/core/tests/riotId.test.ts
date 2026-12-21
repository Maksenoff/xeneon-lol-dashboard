import { describe, expect, it } from 'vitest';
import { formatRiotId, parseRiotId } from '../src/domain/riotId.js';
import { PLATFORMS, PLATFORM_TO_REGION, isPlatform, regionOf } from '../src/domain/platforms.js';

describe('parseRiotId', () => {
  it('sépare nom et tag, avec espaces et accents', () => {
    expect(parseRiotId('  Maksenoff#EUW ')).toEqual({ ok: true, value: { gameName: 'Maksenoff', tagLine: 'EUW' } });
    expect(parseRiotId('Le Boulanger#é123')).toEqual({ ok: true, value: { gameName: 'Le Boulanger', tagLine: 'é123' } });
  });
  it('signale les formats invalides', () => {
    expect(parseRiotId('  ')).toEqual({ ok: false, error: 'empty' });
    expect(parseRiotId('Maksenoff')).toEqual({ ok: false, error: 'missing_tag' });
    expect(parseRiotId('#EUW')).toEqual({ ok: false, error: 'bad_name' });
    expect(parseRiotId('Maksenoff#')).toEqual({ ok: false, error: 'bad_tag' });
    expect(parseRiotId('Maksenoff#TROPLONG')).toEqual({ ok: false, error: 'bad_tag' });
    expect(parseRiotId('AAAAAAAAAAAAAAAAA#EUW')).toEqual({ ok: false, error: 'bad_name' });
  });
  it('formatRiotId est l’inverse', () => {
    expect(formatRiotId({ gameName: 'A B', tagLine: 'X1' })).toBe('A B#X1');
  });
});

describe('plateformes', () => {
  it('route chaque plateforme vers la bonne région', () => {
    expect(regionOf('euw1')).toBe('europe');
    expect(regionOf('eun1')).toBe('europe');
    expect(regionOf('na1')).toBe('americas');
    expect(regionOf('kr')).toBe('asia');
    expect(regionOf('oc1')).toBe('sea');
    expect(regionOf('vn2')).toBe('sea');
  });
  it('couvre les 16 plateformes du cahier des charges (+ me1)', () => {
    for (const p of ['euw1','eun1','tr1','ru','na1','br1','la1','la2','kr','jp1','oc1','ph2','sg2','th2','tw2','vn2']) expect(PLATFORMS).toContain(p);
    expect(PLATFORMS).toHaveLength(Object.keys(PLATFORM_TO_REGION).length);
  });
  it('isPlatform rejette ce qui n’est pas une plateforme (dont les propriétés d’Object)', () => {
    expect(isPlatform('euw1')).toBe(true);
    expect(isPlatform('europe')).toBe(false);
    expect(isPlatform('constructor')).toBe(false);
  });
});
