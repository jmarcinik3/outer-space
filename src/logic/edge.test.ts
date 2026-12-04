import { expect, test } from 'vitest';
import { planLine } from './editing';
import { resolveEndpoint } from './geometry';
import { quad } from './types';
import type { Card } from './types';

const card: Card = { id: 1, quadrants: [quad(), quad(), quad(), quad()] };

test('edge line bends through checkpoint 1/3 toward quadrant center', () => {
  const r = planLine(card, { a: { x: 0, y: 0 }, b: { x: 100, y: 0 } });
  expect(Array.isArray(r) && r.length).toBe(2);
  if (Array.isArray(r)) {
    const p = resolveEndpoint(card, r[0].b)!.p;
    expect(p[0]).toBeCloseTo(50);
    expect(p[1]).toBeCloseTo(100 / 3);
  }
});
