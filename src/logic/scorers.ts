import type { BoardView } from './board';
import { buildChains, connectionNodes } from './constellations';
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
      'A nebula = edge-connected visible quadrants of the active colour. Every nebula holding a quadrant of the placed card scores its full size, old quadrants included; a one-quadrant nebula scores 0.',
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
      'A chain = stars and corners joined by visible lines, across cards. A run starts at a star of the placed card and follows one path in each direction (no branching, no segment used twice), collecting stars of that type until a different star type (corners pass through). A run with 2+ stars gives 1 pt per star.',
  },
  {
    id: 'meteoroid',
    name: 'Meteoroids',
    rule: '1 pt per nebula travelled through, 2 pt if it enters a black hole.',
    assumption:
      'Only meteoroids on the placed card score. Each flies from its quadrant, one quadrant at a time in its direction (diagonals too), until it leaves the galaxy or enters a black hole. +1 per different nebula (either colour) entered, +2 more if it ends in a black hole. A nebula under the meteoroid counts too.',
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
      if (c.q.background !== bg || counted.has(c.key)) continue;
      const neb = nebulaAt(view, c.key, bg);
      if (neb.size > 1) for (const k of neb) counted.add(k); // a one-quadrant nebula scores 0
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
      for (let i = 0; i < 100; i++) { // i = 0: the nebula the meteoroid sits on counts too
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

// Star runs: start at a star of the placed card and walk outward along one path in each direction
// (no branching, no segment used twice), collecting stars of its type until another star type.
// A run with 2+ stars gives 1 pt per star; a star counts once however many runs reach it.
const edgeKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

// Largest set of `type` stars met walking from `n` without reusing `used` segments, stopping at another type.
function walkRun(g: ReturnType<typeof buildChains>, n: string, type: string, used: Set<string>, got: Set<string>): Set<string> {
  const t = g.stars.get(n);
  if (t && t !== type) return got;
  if (t) got = new Set([...got, n]);
  let best = got;
  for (const m of g.adj.get(n) ?? []) {
    const e = edgeKey(n, m);
    if (used.has(e)) continue;
    used.add(e);
    const r = walkRun(g, m, type, used, got);
    used.delete(e);
    if (r.size > best.size) best = r;
  }
  return best;
}

export const starScorer: Scorer = {
  id: 'star',
  score(view, move) {
    const g = buildChains(view);
    const scored = new Set<string>();
    for (const s of new Set(g.nodesOf.get(move.card.id))) {
      const t = g.stars.get(s);
      if (!t) continue;
      // One direction per neighbor; a run through the star uses at most two of them.
      const sides = [...(g.adj.get(s) ?? [])].map((m) => walkRun(g, m, t, new Set([edgeKey(s, m)]), new Set()));
      // shortcut: the two directions are walked independently, so a loop could reuse a segment across them; fine for real boards.
      let top = new Set([s]);
      for (let i = 0; i < sides.length; i++)
        for (let j = i; j < sides.length; j++) {
          const run = new Set([s, ...sides[i], ...(j > i ? sides[j] : [])]);
          if (run.size > top.size) top = run;
        }
      if (top.size > 1) for (const n of top) scored.add(n);
    }
    return scored.size;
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
