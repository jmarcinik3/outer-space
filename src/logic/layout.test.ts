import { describe, expect, it } from 'vitest';
import { Board, evaluate } from './board';
import { CASE_PRESETS } from './casePresets';
import { LAYOUT, makeMove, segmentQuadrant } from './geometry';
import { STAR_OFFSET, autoPlaceStars } from './layout';
import { PRESETS } from './presets';
import { quad } from './types';
import type { Card, Dir, Quadrant, Quadrants, Star } from './types';

const star = (type = 'gold'): Star => ({ type, x: 0, y: 0 });
const cardOf = (q: Quadrant): Card => ({ id: 1, quadrants: [q, quad(), quad(), quad()] as Quadrants });
const first = (q: Quadrant) => autoPlaceStars(cardOf(q)).quadrants[0].stars;

describe('star layout cases', () => {
  it('1. one star, no meteoroid: center', () => {
    expect(first(quad({ stars: [star()] }))[0]).toMatchObject({ x: 50, y: 50 });
  });

  it('2. N/E/S/W meteoroid: 1/3 behind it and 1/3 sideways toward the card center', () => {
    // top-left quadrant, east direction: behind = left, card center is down-right
    const s = first(quad({ meteoroid: 'E', stars: [star()] }))[0]!;
    expect(s.x).toBeCloseTo(50 - STAR_OFFSET);
    expect(s.y).toBeCloseTo(50 + STAR_OFFSET);
    // bottom-right quadrant, north direction: behind = down, card center is up-left
    const c = cardOf(quad());
    c.quadrants[3] = quad({ meteoroid: 'N', stars: [star()] });
    const b = autoPlaceStars(c).quadrants[3].stars[0]!;
    expect(b.x).toBeCloseTo(50 - STAR_OFFSET);
    expect(b.y).toBeCloseTo(50 + STAR_OFFSET);
  });

  it('2. diagonal meteoroid: only 1/3 behind it', () => {
    const d = first(quad({ meteoroid: 'SE', stars: [star()] }))[0]!;
    expect(Math.hypot(d.x - 50, d.y - 50)).toBeCloseTo(STAR_OFFSET);
    expect(d.x).toBeLessThan(50); // behind a SE direction = up-left
    expect(d.y).toBeLessThan(50);
  });

  it('2. position depends on the direction', () => {
    const at = (dir: Dir) => first(quad({ meteoroid: dir, stars: [star()] }))[0];
    expect(at('E')).not.toEqual(at('N'));
  });

  it('3. two stars: centered on the quadrant, each LAYOUT.pairOffset from the center, opposite sides', () => {
    const [a, b] = first(quad({ stars: [star(), star('lime')] })) as [Star, Star];
    expect((a.x + b.x) / 2).toBeCloseTo(50);
    expect((a.y + b.y) / 2).toBeCloseTo(50);
    expect(Math.hypot(a.x - 50, a.y - 50)).toBeCloseTo(LAYOUT.pairOffset);
    expect(Math.hypot(b.x - 50, b.y - 50)).toBeCloseTo(LAYOUT.pairOffset);
  });

  it('3. the axis follows the lines', () => {
    const card: Card = {
      id: 1,
      quadrants: [quad({ stars: [star(), star()] }), quad(), quad(), quad()],
      // star 1 runs to the bottom-left corner of the quadrant, star 2 to the top-right
      lines: [
        { a: { q: 0, star: 0 }, b: { x: 0, y: 100 } },
        { a: { q: 0, star: 1 }, b: { x: 100, y: 0 } },
      ],
    };
    const [a, b] = autoPlaceStars(card).quadrants[0].stars as [Star, Star];
    expect(a.x).toBeLessThan(b.x); // star 1 on the left, star 2 on the right: lines do not cross
    expect(a.y).toBeGreaterThan(b.y);
  });

  it('4. two stars + meteoroid is rejected as a move', () => {
    const bad = cardOf(quad({ meteoroid: 'N', stars: [star(), star()] }));
    const ev = evaluate(new Board(), makeMove(bad, 0, 0, 0), []);
    expect(ev.legal).toBe(false);
    expect(ev.reason).toMatch(/impossible/);
  });

  it('5. meteoroid only: nothing to place', () => {
    expect(first(quad({ meteoroid: 'N' }))).toHaveLength(0);
  });

  it('lines must stay inside one quadrant and join only its stars/corners', () => {
    for (const { card } of [...PRESETS, ...CASE_PRESETS]) {
      for (const l of card.lines ?? []) expect(segmentQuadrant(l)).not.toBeNull();
    }
    // star in TR to a corner of TL: crosses quadrants
    expect(segmentQuadrant({ a: { q: 1, star: 0 }, b: { x: 0, y: 0 } })).toBeNull();
    // midpoint of a quadrant edge is not a corner
    expect(segmentQuadrant({ a: { q: 0, star: 0 }, b: { x: 50, y: 0 } })).toBeNull();
    // the shared center is a corner of every quadrant
    expect(segmentQuadrant({ a: { q: 2, star: 0 }, b: { x: 100, y: 100 } })).toBe(2);
  });

  it('all presets keep stars inside the quadrant and are valid cards', () => {
    for (const { card } of [...PRESETS, ...CASE_PRESETS]) {
      for (const q of autoPlaceStars(card).quadrants) {
        for (const s of q.stars) {
          expect(s.x).toBeGreaterThanOrEqual(15);
          expect(s.x).toBeLessThanOrEqual(85);
          expect(s.y).toBeGreaterThanOrEqual(15);
          expect(s.y).toBeLessThanOrEqual(85);
        }
      }
    }
    for (const { card } of PRESETS) expect(evaluate(new Board(), makeMove(card, 0, 0, 0), []).legal).toBe(true);
  });
});
