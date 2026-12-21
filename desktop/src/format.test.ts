import { describe, expect, it } from 'vitest';
import { formatDuration, formatKda, pct, timeAgo } from './format';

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
});
