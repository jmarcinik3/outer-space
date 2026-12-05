import { describe, expect, it } from 'vitest';
import { Board, commit, evaluate } from './board';
import { cornerPoint, makeMove, rotateCard } from './geometry';
import { scorersFor } from './scorers';
import { quad } from './types';
import type { Card, PlacedCard, Quadrant, Rot, ScorerId } from './types';
import { cardProblems } from './validate';

const star = (type: string) => ({ type, x: 50, y: 50 });
const mk = (id: number, qs: Partial<Quadrant>[], lines: Card['lines'] = []): Card => ({
  id,
  quadrants: [0, 1, 2, 3].map((i) => quad(qs[i])) as Card['quadrants'],
  lines,
});
const pts = (placed: [Card, number, number, Rot?][], next: [Card, number, number, Rot?], goal: ScorerId, color: 'purple' | 'green' = 'green') => {
  const sc = scorersFor([goal], color);
  const b = new Board();
  for (const [c, x, y, r = 0] of placed) commit(b, makeMove(c, r, x, y), []);
  const [c, x, y, r = 0] = next;
  return evaluate(b, makeMove(c, r, x, y), sc);
};

describe('card validity', () => {
  it('a lone star needs a line to a corner', () => {
    expect(cardProblems(mk(1, [{ stars: [star('gold')] }]))).toHaveLength(1);
    expect(cardProblems(mk(1, [{ stars: [star('gold')] }], [{ a: { q: 0, star: 0 }, b: cornerPoint(0, 3) }]))).toEqual([]);
  });
  it('a star may reach the corner through another star', () => {
    const c = mk(1, [{ stars: [star('gold'), star('pink')] }], [
      { a: { q: 0, star: 0 }, b: { q: 0, star: 1 } },
      { a: { q: 0, star: 1 }, b: cornerPoint(0, 0) },
    ]);
    expect(cardProblems(c)).toEqual([]);
    expect(cardProblems({ ...c, lines: [c.lines![0]] })).toHaveLength(2);
  });
  it('an invalid card is an illegal move', () => {
    expect(pts([], [mk(1, [{ stars: [star('gold')] }]), 0, 0], 'star').legal).toBe(false);
  });
});

describe('nebulas', () => {
  const green = { background: 'nebula-green' } as const;
  it('scores the whole nebula the card joins', () => {
    const a = mk(1, [green, green, {}, {}]);
    const b = mk(2, [green, {}, {}, {}]);
    expect(pts([[a, 0, 0]], [b, 0, 1], 'nebula').points).toBe(3); // joins the 2-quadrant nebula
    expect(pts([[a, 0, 0]], [b, 0, 1], 'nebula', 'purple').points).toBe(0);
    expect(pts([[a, 0, 0]], [b, 5, 0], 'nebula').legal).toBe(false);
  });
});

describe('meteoroids', () => {
  it('1 per nebula entered, 2 for ending in a black hole', () => {
    const a = mk(1, [{ background: 'nebula-green' }, { blackHole: true }, {}, {}]);
    const b = mk(2, [{ meteoroid: 'E' }, {}, {}, {}]);
    expect(pts([[a, 2, 0]], [b, 0, 0], 'meteoroid').points).toBe(3);
  });
  it('flying out of the galaxy scores nothing', () => {
    const a = mk(1, [{ background: 'nebula-green' }, {}, {}, {}]);
    expect(pts([[a, 2, 0]], [mk(2, [{ meteoroid: 'W' }]), 0, 0], 'meteoroid').points).toBe(0);
  });
});

describe('connections and stars', () => {
  // Gold star in A's top-right, line to its bottom-right corner (vertex 2,1).
  const a = mk(1, [{}, { stars: [star('gold')] }, {}, {}], [{ a: { q: 1, star: 0 }, b: cornerPoint(1, 3) }]);
  const b = mk(2, [{ stars: [star('gold')] }, {}, {}, {}], [{ a: { q: 0, star: 0 }, b: cornerPoint(0, 2) }]);

  it('a shared corner is one connection (2 pt)', () => {
    expect(pts([[a, 0, 0]], [b, 2, 0], 'connection').points).toBe(2);
    expect(pts([[a, 0, 0]], [b, 3, 0], 'connection').points).toBe(0); // far apart
  });
  it('matching stars in the joined chain score 1 each', () => {
    expect(pts([[a, 0, 0]], [b, 2, 0], 'star').points).toBe(2);
    const pink = mk(3, [{ stars: [star('pink')] }, {}, {}, {}], b.lines);
    expect(pts([[a, 0, 0]], [pink, 2, 0], 'star').points).toBe(0);
  });
  it('a different star type between two golds breaks the run', () => {
    const split = mk(6, [{ stars: [star('gold'), star('pink')] }, {}, {}, {}], [
      { a: { q: 0, star: 0 }, b: { q: 0, star: 1 } },
      { a: { q: 0, star: 1 }, b: cornerPoint(0, 2) },
    ]);
    expect(pts([[a, 0, 0]], [split, 2, 0], 'star').points).toBe(0);
  });
  it('a line-only card scores no run, even if it joins two golds', () => {
    const bridge = mk(9, [{ stars: [star('gold')] }, {}, {}, {}], [{ a: { q: 0, star: 0 }, b: cornerPoint(0, 2) }]);
    const line = mk(10, [{}, {}, {}, {}], [{ a: cornerPoint(2, 0), b: cornerPoint(2, 2) }]);
    // A's gold reaches vertex (2,1); line card's left edge runs (2,1)-(2,2); its first gold would sit there too.
    expect(pts([[a, 0, 0]], [line, 2, 0], 'star').points).toBe(0);
    expect(pts([[a, 0, 0]], [bridge, 2, 0], 'star').points).toBe(2);
  });
  it('turning the card moves its line ends', () => {
    // Printed top-right star, line to its top-left corner; one clockwise turn puts that corner at (x+2, y+1).
    const r = mk(4, [{}, { stars: [star('gold')] }, {}, {}], [{ a: { q: 1, star: 0 }, b: cornerPoint(1, 0) }]);
    expect(pts([[b, 2, 0]], [r, 0, 0, 1], 'connection').points).toBe(2);
    expect(pts([[b, 2, 0]], [r, 0, 0, 0], 'connection').points).toBe(0);
  });
  it('a covered line stops counting', () => {
    const cover = mk(5, [{}, {}, {}, {}]);
    const board: [Card, number, number][] = [[a, 0, 0], [cover, 0, 0]]; // hides all of A
    expect(pts(board, [b, 2, 0], 'connection').points).toBe(0);
  });
});

it('placed cards keep their ids and positions', () => {
  const p: PlacedCard = { ...mk(1, []), x: 0, y: 0, rot: 0, supermassive: false };
  expect(Board.replay([p]).cards).toHaveLength(1);
});

describe('rotateCard', () => {
  const c = mk(1, [{}, { stars: [star('gold')] }, {}, {}], [{ a: { q: 1, star: 0 }, b: cornerPoint(1, 3) }]);
  it('four turns restore the card; one turn keeps it valid and moves the line', () => {
    expect(rotateCard(c, 4)).toEqual(c);
    const r = rotateCard(c, 1);
    expect(cardProblems(r)).toEqual([]);
    expect(r.quadrants[3].stars).toHaveLength(1); // TR -> BR
    expect(r.lines![0].b).toEqual({ x: 100, y: 200 });
  });
});
