import type { Card, Endpoint } from './types';

const QNAME = ['top-left', 'top-right', 'bottom-left', 'bottom-right'];

const nodeKey = (e: Endpoint): string =>
  'star' in e ? `s${e.q}.${e.star}` : 'wp' in e ? `w${e.q}.${e.wp}` : `c${e.x},${e.y}`;

// Card rule: a star may not sit alone. Following lines (through other stars and meteoroid
// detour points) it must reach a quadrant corner. Returns one message per offending star.
export function cardProblems(card: Card): string[] {
  const adj = new Map<string, string[]>();
  const link = (a: string, b: string) => {
    adj.set(a, [...(adj.get(a) ?? []), b]);
    adj.set(b, [...(adj.get(b) ?? []), a]);
  };
  for (const l of card.lines ?? []) link(nodeKey(l.a), nodeKey(l.b));

  const out: string[] = [];
  card.quadrants.forEach((q, qi) => {
    if (q.stars.length === 2 && q.stars[0].type === q.stars[1].type) out.push(`${QNAME[qi]} quadrant has two of the same star`);
  });
  card.quadrants.forEach((q, qi) =>
    q.stars.forEach((_, si) => {
      const start = `s${qi}.${si}`;
      const seen = new Set([start]);
      const todo = [start];
      let corner = false;
      while (todo.length && !corner) {
        for (const n of adj.get(todo.pop()!) ?? []) {
          if (n[0] === 'c') corner = true;
          if (!seen.has(n)) {
            seen.add(n);
            todo.push(n);
          }
        }
      }
      if (!corner) out.push(`${QNAME[qi]} star ${si + 1} is not connected to a corner`);
    }),
  );
  return out;
}
