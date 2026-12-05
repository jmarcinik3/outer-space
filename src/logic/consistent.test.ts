import { describe, expect, it } from 'vitest';
import { consistentWith, displayCard } from './consistent';
import { rotateCard } from './geometry';
import { quad } from './types';
import type { Card, Quadrants } from './types';

const card = (...q: Parameters<typeof quad>[0][]): Card => ({ id: 1, quadrants: [0, 1, 2, 3].map((i) => quad(q[i] ?? {})) as Quadrants });
const gold = { type: 'gold', x: 50, y: 50 };

describe('consistentWith', () => {
  it('a blank drawn card matches anything', () => expect(consistentWith(card(), card({ blackHole: true }))).toBe(true));
  it('needs every drawn element, in some rotation', () => {
    const drawn = card({ stars: [gold] }, { meteoroid: 'E' });
    expect(consistentWith(drawn, card({ stars: [gold, gold] }, { meteoroid: 'E', background: 'nebula-green' }))).toBe(true);
    expect(consistentWith(drawn, card({ stars: [gold] }, { meteoroid: 'W' }))).toBe(false);
    // the same card turned a quarter clockwise still matches
    expect(consistentWith(drawn, rotateCard(drawn, 1))).toBe(true);
  });

  it('shows black holes at the bottom, then meteoroids up or right', () => {
    const bh = displayCard(card({ blackHole: true }));
    expect(bh.quadrants.findIndex((q) => q.blackHole)).toBeGreaterThan(1);
    const m = displayCard(card({ meteoroid: 'S' }));
    expect(['N', 'NE', 'E']).toContain(m.quadrants.find((q) => q.meteoroid)!.meteoroid);
  });
  it('keeps the turn that matches the drawn card', () => {
    const drawn = card({ stars: [gold] });
    expect(displayCard(card({}, {}, {}, { stars: [gold] }), drawn).quadrants[0].stars).toHaveLength(1);
  });
});
