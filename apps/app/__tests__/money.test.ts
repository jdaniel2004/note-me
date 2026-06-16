import { splitEvenly, formatCents } from '@noteme/shared';

describe('@noteme/shared money (consumed by the app)', () => {
  it('splits without losing a cent', () => {
    const shares = splitEvenly(100, 3);
    expect(shares).toEqual([34, 33, 33]);
    expect(shares.reduce((a, b) => a + b, 0)).toBe(100);
  });

  it('formats euros', () => {
    expect(formatCents(950)).toContain('9');
  });
});
