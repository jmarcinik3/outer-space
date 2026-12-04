import type { BoardView } from './board';
import { buildChains, chainOf, connectionNodes } from './constellations';
import { key, neighbors } from './geometry';
import type { MoveCell } from './geometry';
import type { Dir, Move, ScorerId } from './types';

export interface Scorer {
  id: ScorerId;
  // Points for the move, read through `view` (the board after the move, before supermassive conversion).
  score(view: BoardView, move: Move, cells: MoveCell[]): number;
  // Scorer state outside the board must be undoable.
  getState?(): unknown;
  setState?(s: unknown): void;
  afterCommit?(move: Move): void;
}

// The five goal cards, in the order printed on the table, with how this engine reads each one.
export const GOALS: { id: ScorerId; name: string; rule: string; assumption: string }[] = [
  {
    id: 'nebula',
    name: 'Nebulas',
    rule: '1 pt per quadrant in all active nebulas added to or created.',
    assumption:
      'A nebula = edge-connected visible quadrants of the active colour. Every nebula holding a quadrant of the placed card scores its full size, old quadrants included.',
  },
  {
    id: 'blackHole',
    name: 'Black holes',
    rule: 'Stack of 1 / 2 / 3 black holes = 1 / 3 / 5 pt (3 also makes a supermassive black hole).',
    assumption: 'Each black-hole quadrant of the placed card scores by its stack depth after placement; they add up.',
  },
  {
    id: 'connection',
    name: 'Connections',
    rule: '2 pt per connection.',
    assumption:
      'A connection = a quadrant corner where a visible line end of the placed card meets a visible line end of another card. One per corner, however many lines meet there.',
  },
  {
    id: 'star',
    name: 'Stars',
    rule: '1 pt per matching star in all chains added to or created.',
    assumption:
      'A chain = stars and corners joined by visible lines, across cards. Every chain holding a line of the placed card scores: each star whose type occurs at least twice in that chain gives 1 pt.',
  },
  {
    id: 'meteoroid',
    name: 'Meteoroids',
    rule: '1 pt per nebula travelled through, 2 pt if it enters a black hole.',
    assumption:
      'Only meteoroids on the placed card score. Each flies from its quadrant, one quadrant at a time in its direction (diagonals too), until it leaves the galaxy or enters a black hole. +1 per different nebula (either colour) entered, +2 more if it ends in a black hole. Its own quadrant does not count.',
  },
];

// Stack depth after placement -> points.
export const BH_POINTS = [0, 1, 3, 5];

export const blackHoleScorer: Scorer = {
  id: 'blackHole',
  score(view, _move, cells) {
    let p = 0;
    for (const c of cells) {
      if (c.q.blackHole) p += BH_POINTS[Math.min(view.get(c.key)?.bhDepth ?? 0, 3)];
    }
    return p;
  },
};

const xy = (k: number): [number, number] => [k >> 16, (k << 16) >> 16];

// All cells of the nebula (same background) that `start` belongs to.
function nebulaAt(view: BoardView, start: number, bg: string): Set<number> {
  const seen = new Set([start]);
  const todo = [start];
  while (todo.length) {
    for (const n of neighbors(...xy(todo.pop()!))) {
      if (!seen.has(n) && view.get(n)?.top.background === bg) {
        seen.add(n);
        todo.push(n);
      }
    }
  }
  return seen;
}

const nebulaScorer = (color: 'purple' | 'green'): Scorer => ({
  id: 'nebula',
  score(view, _move, cells) {
    const bg = `nebula-${color}`;
    const counted = new Set<number>();
    for (const c of cells) {
      if (c.q.background === bg && !counted.has(c.key)) for (const k of nebulaAt(view, c.key, bg)) counted.add(k);
    }
    return counted.size;
  },
});

const STEP: Record<Dir, [number, number]> = {
  N: [0, -1], NE: [1, -1], E: [1, 0], SE: [1, 1], S: [0, 1], SW: [-1, 1], W: [-1, 0], NW: [-1, -1],
};

export const meteoroidScorer: Scorer = {
  id: 'meteoroid',
  score(view, _move, cells) {
    let p = 0;
    for (const c of cells) {
      if (!c.q.meteoroid) continue;
      const [dx, dy] = STEP[c.q.meteoroid];
      const seen = new Set<number>();
      for (let i = 1; i < 100; i++) {
        const k = key(c.x + dx * i, c.y + dy * i);
        const cell = view.get(k);
        if (!cell) break; // left the galaxy
        const bg = cell.top.background;
        if (bg !== 'space' && !seen.has(k)) {
          p += 1;
          for (const n of nebulaAt(view, k, bg)) seen.add(n);
        }
        if (cell.top.blackHole) {
          p += 2;
          break;
        }
      }
    }
    return p;
  },
};

export const connectionScorer: Scorer = {
  id: 'connection',
  score(view, move) {
    return 2 * connectionNodes(buildChains(view), move.card.id).length;
  },
};

export const starScorer: Scorer = {
  id: 'star',
  score(view, move) {
    const g = buildChains(view);
    const done = new Set<string>();
    let p = 0;
    for (const start of g.nodesOf.get(move.card.id) ?? []) {
      if (done.has(start)) continue;
      const chain = chainOf(g, start);
      for (const n of chain) done.add(n);
      const count = new Map<string, number>();
      for (const n of chain) {
        const t = g.stars.get(n);
        if (t) count.set(t, (count.get(t) ?? 0) + 1);
      }
      for (const v of count.values()) if (v > 1) p += v;
    }
    return p;
  },
};

// Scorers for the chosen goal cards, in card order.
export function scorersFor(ids: ScorerId[], nebulaColor: 'purple' | 'green'): Scorer[] {
  const all: Record<ScorerId, Scorer> = {
    nebula: nebulaScorer(nebulaColor),
    blackHole: blackHoleScorer,
    connection: connectionScorer,
    star: starScorer,
    meteoroid: meteoroidScorer,
  };
  return GOALS.filter((g) => ids.includes(g.id)).map((g) => all[g.id]);
}
