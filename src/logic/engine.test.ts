import { describe, expect, it } from 'vitest';
import { Board, candidateOrigins, commit, evaluate, undo } from './board';
import { key, makeMove, orient } from './geometry';
import { blackHoleScorer, scorersFor } from './scorers';
import { solve } from './solver';
import { DEFAULT_CONFIG, quad } from './types';
import type { Card, OuterSpaceState, Quadrants } from './types';

const mk = (id: number, bh: number[] = []): Card => ({
  id,
  quadrants: [0, 1, 2, 3].map((i) => quad({ blackHole: bh.includes(i) })) as Quadrants,
});
const S = [blackHoleScorer];
const place = (b: Board, c: Card, x: number, y: number) => commit(b, makeMove(c, 0, x, y), S);
const check = (b: Board, c: Card, x: number, y: number) => evaluate(b, makeMove(c, 0, x, y), S);
const snap = (b: Board) =>
  JSON.stringify({
    cells: [...b.cells].sort((a, c) => a[0] - c[0]),
    frontier: [...b.frontier].sort((a, c) => a - c),
    bounds: b.bounds,
    n: b.cards.length,
  });

describe('black holes', () => {
  it('first card goes anywhere, depth 1 = 1 pt', () => {
    expect(place(new Board(), mk(1, [0]), 5, 7).points).toBe(1);
  });

  it('depth 1/2/3 = 1/3/5, then supermassive locks the card', () => {
    const b = new Board();
    expect(place(b, mk(1, [0]), 0, 0).points).toBe(1);
    expect(place(b, mk(2, [0]), 0, 0).points).toBe(3);
    const c = place(b, mk(3, [0]), 0, 0);
    expect(c.points).toBe(5);
    expect(c.supermassive).toBe(true);
    for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      expect(b.cells.get(key(x, y))).toMatchObject({ locked: true, bhDepth: 3 });
    }
    expect(check(b, mk(4), 1, 0).legal).toBe(false); // covers locked cell
    expect(check(b, mk(5, [0]), 0, 0).legal).toBe(false); // even a black hole
    expect(check(b, mk(6), 2, 0).legal).toBe(true); // adjacent is fine
  });

  it('two quadrants hitting depth 3 in one move both score 5, converts once', () => {
    const b = new Board();
    place(b, mk(1, [0, 1]), 0, 0);
    expect(place(b, mk(2, [0, 1]), 0, 0).points).toBe(6);
    const c = place(b, mk(3, [0, 1]), 0, 0);
    expect(c.points).toBe(10);
    expect(b.cards.filter((p) => p.supermassive)).toHaveLength(1);
  });

  it('only a black hole can cover a black hole', () => {
    const b = new Board();
    place(b, mk(1, [0]), 0, 0);
    expect(check(b, mk(2), 0, 0).legal).toBe(false);
    expect(check(b, mk(2), 1, 0).legal).toBe(true); // lands on plain TR
    expect(check(b, mk(3, [0]), 1, 0).points).toBe(1);
  });
});

describe('rotation', () => {
  it('turns meteoroids and star positions with the card', () => {
    const qs = mk(1).quadrants;
    qs[0] = quad({ meteoroid: 'NE' });
    qs[1] = quad({ stars: [{ type: 'gold', x: 30, y: 20 }] });
    const r = orient(qs, 1);
    expect(r[1].meteoroid).toBe('SE'); // old TL moves to TR, direction turns 90 degrees
    expect(r[3].stars[0]).toMatchObject({ x: 80, y: 30 }); // old TR star moves to BR
    expect(orient(orient(qs, 2), 2)).toEqual(qs);
  });
});

describe('placement', () => {
  it('needs edge adjacency or overlap', () => {
    const b = new Board();
    place(b, mk(1), 0, 0);
    expect(check(b, mk(2), 2, 0).legal).toBe(true); // edge
    expect(check(b, mk(2), 1, 1).legal).toBe(true); // overlap
    expect(check(b, mk(2), 3, 0).legal).toBe(false); // gap
    expect(check(b, mk(2), 2, 2).legal).toBe(false); // diagonal only
  });

  it('candidateOrigins covers every legal origin in a padded scan', () => {
    const b = new Board();
    place(b, mk(1, [0]), 0, 0);
    place(b, mk(2), 1, 1);
    const origins = new Set(candidateOrigins(b));
    for (let x = -4; x <= 6; x++) {
      for (let y = -4; y <= 6; y++) {
        if (check(b, mk(9), x, y).legal) expect(origins.has(key(x, y))).toBe(true);
      }
    }
  });
});

describe('undo', () => {
  it('restores cells, frontier, bounds and history', () => {
    const b = new Board();
    place(b, mk(1, [0]), 0, 0);
    const s0 = snap(b);
    const r1 = place(b, mk(2, [0]), 0, 0);
    const s1 = snap(b);
    const r2 = place(b, mk(3, [0]), 0, 0); // supermassive
    const r3 = place(b, mk(4), 2, 0);
    undo(b, r3.undo);
    undo(b, r2.undo);
    expect(snap(b)).toBe(s1);
    undo(b, r1.undo);
    expect(snap(b)).toBe(s0);
  });
});

describe('solver', () => {
  const state = (active: OuterSpaceState['activeScorers']): OuterSpaceState => ({
    placed: [{ ...mk(1, [0]), x: 0, y: 0, rot: 0, supermassive: false }],
    hand: [mk(10, [0]), mk(11)],
    activeScorers: active,
    nebulaColor: 'purple',
    config: DEFAULT_CONFIG,
  });

  it('picks the black hole stack and labels it', () => {
    const r = solve(state(['blackHole']));
    expect(r[0].score).toBe(3);
    expect(r[0].label).toBe('optimal');
  });
});

describe('nebulas', () => {
  const neb = (id: number, qs: number[]): Card => ({
    id,
    quadrants: [0, 1, 2, 3].map((i) => quad({ background: qs.includes(i) ? 'nebula-green' : 'space' })) as Quadrants,
  });
  const N = scorersFor(['nebula'], 'green');
  it('a one-quadrant nebula scores 0, two joined quadrants score 2', () => {
    expect(evaluate(new Board(), makeMove(neb(1, [0]), 0, 0, 0), N).points).toBe(0);
    expect(evaluate(new Board(), makeMove(neb(1, [0, 1]), 0, 0, 0), N).points).toBe(2);
  });
});

describe('meteoroids', () => {
  it('the nebula under the meteoroid counts', () => {
    const c: Card = { id: 1, quadrants: [quad({ meteoroid: 'N', background: 'nebula-purple' }), quad(), quad(), quad()] as Quadrants };
    expect(evaluate(new Board(), makeMove(c, 0, 0, 0), scorersFor(['meteoroid'], 'green')).points).toBe(1);
  });
});
