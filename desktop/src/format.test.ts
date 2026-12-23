import { describe, expect, it } from 'vitest';
import { cleJour, formatDuration, formatKda, formatPts, libelleJour, pct, timeAgo } from './format';

describe('format', () => {
  it('durée, KDA et pourcentage', () => {
    expect(formatDuration(1865)).toBe('31:05');
    expect(formatKda(5, 0, 5)).toBe('10,0'); // pas de division par zéro
    expect(formatKda(5, 2, 6)).toBe('5,5');
    expect(pct(0.5149)).toBe(51);
  });
  it('« il y a… »', () => {
    const now = 10_000_000_000;
    expect(timeAgo(now - 20_000, now)).toBe('à l’instant');
    expect(timeAgo(now - 5 * 60_000, now)).toBe('il y a 5 min');
    expect(timeAgo(now - 3 * 3600_000, now)).toBe('il y a 3 h');
    expect(timeAgo(now - 49 * 3600_000, now)).toBe('il y a 2 j');
  });
  it('points de maîtrise : K et M', () => {
    expect(formatPts(251_562)).toBe('251 K');
    expect(formatPts(1_532_699)).toBe('1,5 M');
    expect(formatPts(2_000_000)).toBe('2 M');
    expect(formatPts(1_970_889)).toBe('1,9 M');
    expect(formatPts(4_800)).toBe('4,8 K');
    expect(formatPts(850)).toBe('850');
  });
  it('libellés de jour', () => {
    const now = new Date(2026, 11, 23, 15, 0).getTime();
    expect(libelleJour(new Date(2026, 11, 23, 1).getTime(), now)).toBe('Aujourd’hui');
    expect(libelleJour(new Date(2026, 11, 22, 23).getTime(), now)).toBe('Hier');
    expect(libelleJour(new Date(2026, 11, 20, 12).getTime(), now)).toBe('Dimanche 20 décembre');
    expect(libelleJour(new Date(2025, 0, 5, 12).getTime(), now)).toContain('2025');
    expect(cleJour(new Date(2026, 11, 20, 1).getTime())).toBe(cleJour(new Date(2026, 11, 20, 23).getTime()));
  });
});
