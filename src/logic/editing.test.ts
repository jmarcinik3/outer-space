import { describe, expect, it } from 'vitest';
import { addItem, checkAdd, checkLine, removeStar, rotateMeteor } from './editing';
import { autoPlaceStars } from './layout';
import { quad } from './types';
import type { Card, Quadrants, Star } from './types';

const star = (type = 'gold'): Star => ({ type, x: 50, y: 50 });
const cardOf = (...qs: ReturnType<typeof quad>[]): Card => ({
  id: 1,
  quadrants: [...qs, quad(), quad(), quad()].slice(0, 4) as Quadrants,
});
const gold = { kind: 'star', type: 'gold' } as const;
const met = { kind: 'meteor', dir: 'NE' } as const;

describe('checkAdd', () => {
  it('rejects anything but a nebula in a black-hole quadrant', () => {
    const c = cardOf(quad({ blackHole: true }));
    expect(checkAdd(c, gold, 0)).toMatch(/black-hole/);
    expect(checkAdd(c, met, 0)).toMatch(/black-hole/);
  });
  it('allows 2 stars max, and not with a meteoroid', () => {
    expect(checkAdd(cardOf(quad({ stars: [star('lime')] })), gold, 0)).toBeNull();
    expect(checkAdd(cardOf(quad({ stars: [star()] })), gold, 0)).toBeNull(); // two of the same star is allowed
    expect(checkAdd(cardOf(quad({ stars: [star(), star()] })), gold, 0)).toMatch(/at most 2/);
    expect(checkAdd(cardOf(quad({ meteoroid: 'N', stars: [star('lime')] })), gold, 0)).toMatch(/impossible/);
    expect(checkAdd(cardOf(quad({ stars: [star(), star()] })), met, 0)).toMatch(/impossible/);
  });
  it('allows one meteoroid per quadrant', () => {
    expect(checkAdd(cardOf(quad()), met, 0)).toBeNull();
    expect(checkAdd(cardOf(quad({ meteoroid: 'S' })), met, 0)).toMatch(/already/);
  });
  it('adds and rotates', () => {
    const c = addItem(cardOf(quad()), met, 0, 0, 0);
    expect(c.quadrants[0].meteoroid).toBe('NE');
    expect(rotateMeteor(c, 0).quadrants[0].meteoroid).toBe('E');
    const w = addItem(cardOf(quad({ meteoroid: 'NW' })), met, 1, 0, 0);
    expect(rotateMeteor(rotateMeteor(w, 1), 1).quadrants[1].meteoroid).toBe('SE');
  });
});

describe('checkLine', () => {
  const laid = (c: Card) => autoPlaceStars(c);
  const two = cardOf(quad({ stars: [star(), star('lime')] }));

  it('stays inside one quadrant, on stars and corners', () => {
    const c = laid(two);
    expect(checkLine(c, { a: { q: 0, star: 0 }, b: { x: 0, y: 0 } })).toBeNull();
    expect(checkLine(c, { a: { q: 0, star: 0 }, b: { x: 200, y: 200 } })).toMatch(/one quadrant/);
    expect(checkLine(c, { a: { q: 0, star: 0 }, b: { x: 50, y: 0 } })).toMatch(/one quadrant/);
  });
  it('rejects a repeated end, a duplicate, and a missing star', () => {
    const c = laid({ ...two, lines: [{ a: { q: 0, star: 0 }, b: { x: 0, y: 0 } }] });
    expect(checkLine(c, { a: { x: 0, y: 0 }, b: { x: 0, y: 0 } })).toMatch(/different/);
    expect(checkLine(c, { a: { x: 0, y: 0 }, b: { q: 0, star: 0 } })).toMatch(/already/);
    expect(checkLine(c, { a: { q: 0, star: 5 }, b: { x: 0, y: 0 } })).toMatch(/no longer/);
  });
  it('rejects any line in a black-hole quadrant', () => {
    const c = laid(cardOf(quad({ blackHole: true })));
    expect(checkLine(c, { a: { x: 0, y: 0 }, b: { x: 100, y: 100 } })).toMatch(/black-hole/);
  });
  it('rejects a line through a star', () => {
    // one star at the center of the quadrant: corner to opposite corner passes through it
    const c = laid(cardOf(quad({ stars: [star()] })));
    expect(checkLine(c, { a: { x: 0, y: 0 }, b: { x: 100, y: 100 } })).toMatch(/through a star/);
    expect(checkLine(c, { a: { x: 0, y: 0 }, b: { x: 100, y: 0 } })).toBeNull();
  });
  it('rejects crossing lines but allows lines that meet at a corner', () => {
    const c = laid(cardOf(quad()));
    const base = { ...c, lines: [{ a: { x: 0, y: 0 }, b: { x: 100, y: 100 } }] };
    expect(checkLine(base, { a: { x: 100, y: 0 }, b: { x: 0, y: 100 } })).toMatch(/cross/);
    expect(checkLine(base, { a: { x: 100, y: 100 }, b: { x: 100, y: 0 } })).toBeNull();
  });
});

describe('removeStar', () => {
  it('drops its lines and shifts later star indices', () => {
    const c: Card = {
      ...cardOf(quad({ stars: [star(), star('lime')] })),
      lines: [
        { a: { q: 0, star: 0 }, b: { x: 0, y: 0 } },
        { a: { q: 0, star: 1 }, b: { x: 100, y: 0 } },
      ],
    };
    const r = removeStar(c, 0, 0);
    expect(r.quadrants[0].stars).toHaveLength(1);
    expect(r.lines).toEqual([{ a: { q: 0, star: 0 }, b: { x: 100, y: 0 } }]);
  });
});
