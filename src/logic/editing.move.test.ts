import { describe, expect, it, onTestFinished } from 'vitest';
import { addItem, checkAdd, eraseElement, moveElement, planLine, removeLine, removeMeteor, rotateMeteor, routeAroundMeteor } from './editing';
import { LAYOUT, Q_ORIGIN, resolveEndpoint } from './geometry';
import type { Dir, Segment } from './types';
import { autoPlaceStars } from './layout';
import { quad } from './types';
import type { Card, Quadrants, Star } from './types';

const star = (): Star => ({ type: 'gold', x: 50, y: 50 });
const cardOf = (...qs: ReturnType<typeof quad>[]): Card => ({
  id: 1,
  quadrants: [...qs, quad(), quad(), quad()].slice(0, 4) as Quadrants,
});
const diag = { a: { x: 0, y: 0 }, b: { x: 100, y: 100 } };

describe('black hole and nebula', () => {
  it('a black hole overwrites stars, meteoroid and their lines but keeps the nebula', () => {
    const c: Card = {
      ...cardOf(quad({ background: 'nebula-purple', stars: [star()] })),
      lines: [{ a: { q: 0, star: 0 }, b: { x: 0, y: 0 } }],
    };
    expect(checkAdd(c, { kind: 'blackhole' }, 0)).toBeNull();
    const r = addItem(c, { kind: 'blackhole' }, 0, 0, 0);
    expect(r.quadrants[0]).toMatchObject({ blackHole: true, background: 'nebula-purple', stars: [] });
    expect(r.lines).toEqual([]);
    expect(checkAdd(r, { kind: 'blackhole' }, 0)).toMatch(/already/);
  });

  it('a black hole also removes a meteoroid', () => {
    const r = addItem(cardOf(quad({ meteoroid: 'E' })), { kind: 'blackhole' }, 0, 0, 0);
    expect(r.quadrants[0].meteoroid).toBeUndefined();
  });

  it('sets nebula color and rejects the same one twice', () => {
    const r = addItem(cardOf(quad()), { kind: 'nebula', color: 'green' }, 0, 0, 0);
    expect(r.quadrants[0].background).toBe('nebula-green');
    expect(checkAdd(r, { kind: 'nebula', color: 'green' }, 0)).toMatch(/already/);
    expect(checkAdd(r, { kind: 'nebula', color: 'purple' }, 0)).toBeNull();
  });
});

describe('lines around a meteoroid', () => {
  it('splits a line crossing the meteoroid at the star position, one third behind it', () => {
    LAYOUT.bendMode = 'behind';
    onTestFinished(() => { LAYOUT.bendMode = 'equal-min'; }); // this test covers the star-point bend, not the equal-arm default
    const c = autoPlaceStars(cardOf(quad({ meteoroid: 'E' })));
    const parts = routeAroundMeteor(c, diag, 1);
    expect(parts).toHaveLength(2);
    expect(parts[0].b).toEqual({ q: 0, wp: 1 });
    expect(parts[1].a).toEqual({ q: 0, wp: 1 });
    const p = resolveEndpoint({ ...c, lines: parts }, parts[0].b)!.p;
    expect(p[0]).toBeCloseTo(50 - 100 / 3); // behind an east-direction meteoroid
    // the star point (1/3 toward the card center) sits on the other diagonal, so the bend moves 1/6 back
    expect(p[1]).toBeCloseTo(50 + 100 / 6);
  });

  it('bends every line behind the meteoroid for all 8 directions, at the star when there is one', () => {
    for (const dir of ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const) {
      const c = autoPlaceStars(cardOf(quad({ meteoroid: dir })));
      expect(routeAroundMeteor(c, { a: { x: 0, y: 0 }, b: { x: 100, y: 100 } }, 1)).toHaveLength(2);
      expect(routeAroundMeteor(c, { a: { x: 100, y: 0 }, b: { x: 0, y: 100 } }, 1)).toHaveLength(2);
    }
    const s = autoPlaceStars(cardOf(quad({ meteoroid: 'E', stars: [star()] })));
    expect(routeAroundMeteor(s, { a: { x: 100, y: 0 }, b: { x: 0, y: 100 } }, 1)[0].b).toEqual({ q: 0, star: 0 });
  });

  it('adding a meteoroid re-routes an existing line, and removing it merges the line back', () => {
    const c: Card = { ...cardOf(quad()), lines: [diag] };
    const withMeteor = addItem(c, { kind: 'meteor', dir: 'E' }, 0, 0, 0);
    expect(withMeteor.lines).toHaveLength(2);
    const back = removeMeteor(withMeteor, 0);
    expect(back.lines).toEqual([diag]);
  });

  it('turning the meteoroid keeps the detour, and erasing one half erases both', () => {
    const c: Card = { ...cardOf(quad()), lines: [diag] };
    const m = addItem(c, { kind: 'meteor', dir: 'E' }, 0, 0, 0);
    expect(rotateMeteor(m, 0).quadrants[0].meteoroid).toBe('SE');
    expect(removeLine(m, 0).lines).toEqual([]);
  });
});

describe('moveElement', () => {
  it('moves a meteoroid with its detour to another quadrant', () => {
    const c: Card = { ...cardOf(quad()), lines: [diag] };
    const m = addItem(c, { kind: 'meteor', dir: 'NE' }, 0, 0, 0);
    const r = moveElement(m, { kind: 'meteor', q: 0 }, 1) as Card;
    expect(r.quadrants[0].meteoroid).toBeUndefined();
    expect(r.quadrants[1].meteoroid).toBe('NE');
    expect(r.lines).toEqual([diag]); // source line merged back
  });

  it('rejects an invalid move and leaves the card to the caller', () => {
    const c = cardOf(quad({ meteoroid: 'E' }), quad({ blackHole: true }));
    expect(moveElement(c, { kind: 'meteor', q: 0 }, 1)).toMatch(/black-hole/);
    const two = cardOf(quad({ stars: [star()] }), quad({ stars: [star(), star()] }));
    expect(moveElement(two, { kind: 'star', q: 0, i: 0 }, 1)).toMatch(/at most 2/);
  });

  it('moves a black hole onto other things, overwriting them, and a nebula between quadrants', () => {
    const c = cardOf(quad({ blackHole: true }), quad({ stars: [star()] }));
    const r = moveElement(c, { kind: 'blackhole', q: 0 }, 1) as Card;
    expect(r.quadrants[0].blackHole).toBeUndefined();
    expect(r.quadrants[1]).toMatchObject({ blackHole: true, stars: [] });
    const n = moveElement(cardOf(quad({ background: 'nebula-green' })), { kind: 'nebula', q: 0 }, 2) as Card;
    expect(n.quadrants[0].background).toBe('space');
    expect(n.quadrants[2].background).toBe('nebula-green');
  });
});

describe('meteoroid detours bend visibly', () => {
  const DIRS: Dir[] = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  it('every quadrant, direction and diagonal gets two segments meeting off the straight line', () => {
    for (const qi of [0, 1, 2, 3])
      for (const dir of DIRS) {
        const qs = [quad(), quad(), quad(), quad()] as Quadrants;
        qs[qi] = quad({ meteoroid: dir });
        const c = autoPlaceStars({ id: 1, quadrants: qs });
        const [ox, oy] = Q_ORIGIN[qi];
        for (const seg of [
          { a: { x: ox, y: oy }, b: { x: ox + 100, y: oy + 100 } },
          { a: { x: ox + 100, y: oy }, b: { x: ox, y: oy + 100 } },
        ] as Segment[]) {
          const parts = planLine(c, seg);
          expect(typeof parts, `q${qi} ${dir}: ${String(parts)}`).not.toBe('string');
          expect(parts, `q${qi} ${dir}`).toHaveLength(2);
          const [a, m, b] = [seg.a, (parts as Segment[])[0].b, seg.b].map((e) => resolveEndpoint(c, e)!.p);
          const cross = Math.abs((b[0] - a[0]) * (m[1] - a[1]) - (b[1] - a[1]) * (m[0] - a[0])) / Math.hypot(b[0] - a[0], b[1] - a[1]);
          expect(cross, `q${qi} ${dir} bend distance`).toBeGreaterThan(7);
        }
      }
  });
});

describe('lines around a star', () => {
  it('a diagonal that would run through a star bends around it', () => {
    const c: Card = cardOf(quad({ stars: [{ type: 'gold', x: 45, y: 50 }] }));
    for (const seg of [diag, { a: { x: 100, y: 0 }, b: { x: 0, y: 100 } }] as Segment[]) {
      const parts = planLine(c, seg);
      expect(parts).toHaveLength(2);
      const m = resolveEndpoint(c, (parts as Segment[])[0].b)!.p;
      expect(Math.hypot(m[0] - 45, m[1] - 50)).toBeGreaterThan(20);
    }
  });
});

describe('lines follow new objects', () => {
  it('a diagonal bends around a star added on it, and straightens when the star goes', () => {
    const c: Card = { ...cardOf(quad()), lines: [diag] };
    const withStar = addItem(c, { kind: 'star', type: 'gold' }, 0, 50, 50);
    expect(withStar.lines).toHaveLength(2);
    expect(eraseElement(withStar, { kind: 'star', q: 0, i: 0 }).lines).toEqual([diag]);
  });
  it('a black hole clears the lines in its quadrant', () => {
    const c: Card = { ...cardOf(quad()), lines: [diag] };
    expect(addItem(c, { kind: 'blackhole' }, 0, 0, 0).lines).toEqual([]);
  });
});
