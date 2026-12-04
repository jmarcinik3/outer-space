import { expect, test } from 'vitest';
import { planLine } from './editing';
import { autoPlaceStars } from './layout';
import { quad } from './types';
import type { Card, Endpoint, Segment } from './types';
test('diamond', () => {
  const st = (type: string) => ({ type, x: 50, y: 50 });
  let c: Card = { id: 1, quadrants: [quad({ stars: [st('lime'), st('gold')] }), quad(), quad(), quad()] };
  const TL: Endpoint = { x: 0, y: 0 }, BR: Endpoint = { x: 100, y: 100 };
  const S = (star: number): Endpoint => ({ q: 0, star });
  for (const [a, b] of [[TL, S(0)], [S(0), BR], [TL, S(1)], [S(1), BR]] as [Endpoint, Endpoint][]) {
    const laid = autoPlaceStars(c);
    let r = planLine(laid, { a, b });
    if (typeof r === 'string') {
      const re = autoPlaceStars({ ...c, lines: [...(c.lines ?? []), { a, b }] });
      r = planLine({ ...re, lines: c.lines }, { a, b });
    }
    expect(typeof r).toBe('object');
    c = { ...c, lines: [...(c.lines ?? []), ...(r as Segment[])] };
  }
  expect(c.lines).toHaveLength(4);
});
