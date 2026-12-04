import type { BoardView } from './board';
import { OFFSETS, key, segmentQuadrants } from './geometry';
import type { Endpoint, PlacedCard } from './types';

// Visible constellation lines of every card on the table, as one graph in board space.
// Nodes: stars, meteoroid detour points (both per card) and board vertices, where lines of
// different cards meet. A line is visible while the cell it lives in still shows its card.

// One clockwise quarter turn sends printed quadrant q to ROT_Q[q] (see orient).
const ROT_Q = [1, 3, 0, 2];
const turn = (q: number, rot: number): number => (rot ? turn(ROT_Q[q], rot - 1) : q);

export interface Chains {
  adj: Map<string, Set<string>>;
  stars: Map<string, string>; // star node -> star type
  cardsAt: Map<string, Set<number>>; // vertex node -> ids of cards with a line end there
  nodesOf: Map<number, string[]>; // card id -> its nodes
}

function nodeKey(c: PlacedCard, e: Endpoint): string | null {
  if ('star' in e) return c.quadrants[e.q].stars[e.star] ? `s${c.id}.${e.q}.${e.star}` : null;
  if ('wp' in e) return `w${c.id}.${e.q}.${e.wp}`;
  let { x, y } = e; // card-space corner: turn it with the card, then move it to board space
  for (let i = 0; i < c.rot; i++) [x, y] = [200 - y, x];
  return `v${c.x + x / 100},${c.y + y / 100}`;
}

export function buildChains(view: BoardView): Chains {
  const g: Chains = { adj: new Map(), stars: new Map(), cardsAt: new Map(), nodesOf: new Map() };
  const link = (a: string, b: string) => {
    for (const [p, q] of [[a, b], [b, a]]) {
      if (!g.adj.has(p)) g.adj.set(p, new Set());
      g.adj.get(p)!.add(q);
    }
  };
  for (const c of view.cards()) {
    const shown = (q: number): boolean => {
      const [dx, dy] = OFFSETS[turn(q, c.rot)];
      const cell = view.get(key(c.x + dx, c.y + dy));
      return !!cell && !cell.locked && cell.topCardId === c.id;
    };
    for (const l of c.lines ?? []) {
      if (!segmentQuadrants(l).some(shown)) continue;
      const a = nodeKey(c, l.a);
      const b = nodeKey(c, l.b);
      if (!a || !b) continue;
      link(a, b);
      for (const [n, e] of [[a, l.a], [b, l.b]] as const) {
        if (!g.nodesOf.has(c.id)) g.nodesOf.set(c.id, []);
        g.nodesOf.get(c.id)!.push(n);
        if ('star' in e) g.stars.set(n, c.quadrants[e.q].stars[e.star].type);
        else if (n[0] === 'v') {
          if (!g.cardsAt.has(n)) g.cardsAt.set(n, new Set());
          g.cardsAt.get(n)!.add(c.id);
        }
      }
    }
  }
  return g;
}

// Connected component of `start` (a chain of lines).
export function chainOf(g: Chains, start: string): Set<string> {
  const seen = new Set([start]);
  const todo = [start];
  while (todo.length) {
    for (const n of g.adj.get(todo.pop()!) ?? []) {
      if (!seen.has(n)) {
        seen.add(n);
        todo.push(n);
      }
    }
  }
  return seen;
}

// Board vertices where a line end of `cardId` meets a line end of another card (each scores a connection).
export function connectionNodes(g: Chains, cardId: number): string[] {
  return [...new Set(g.nodesOf.get(cardId))].filter((n) => [...(g.cardsAt.get(n) ?? [])].some((id) => id !== cardId));
}
