import type { Card, Dir, Endpoint, Move, Quadrant, Quadrants, Rot } from './types';

export const OFFSETS = [
  [0, 0],
  [1, 0],
  [0, 1],
  [1, 1],
] as const;

// Integer cell keys, not strings. Coordinates must fit in 16 signed bits.
export const key = (x: number, y: number): number => (x << 16) | (y & 0xffff);
export const keyX = (k: number): number => k >> 16;
export const keyY = (k: number): number => (k << 16) >> 16;

const DIRS: Dir[] = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
// n = clockwise eighth turns (45 degrees)
export const turnDir = (d: Dir, n: number): Dir => DIRS[(DIRS.indexOf(d) + n + 8) % 8];
// n = clockwise quarter turns
export const rotDir = (d: Dir, n: number): Dir => DIRS[(DIRS.indexOf(d) + 2 * n) % 8];

// One clockwise quarter turn of a quadrant's contents (position inside the quadrant: (x,y) -> (100-y, x)).
const rotQuadrant = (q: Quadrant): Quadrant => ({
  ...q,
  meteoroid: q.meteoroid && rotDir(q.meteoroid, 1),
  stars: q.stars.map((s) => ({ ...s, x: 100 - s.y, y: s.x })) as Quadrant['stars'],
});

// One clockwise turn: new TL = old BL, TR = old TL, BL = old BR, BR = old TR.
export function orient(qs: Quadrants, rot: Rot): Quadrants {
  let out = qs;
  for (let i = 0; i < rot; i++) {
    out = [rotQuadrant(out[2]), rotQuadrant(out[0]), rotQuadrant(out[3]), rotQuadrant(out[1])];
  }
  return out;
}

const ROT_Q = [1, 3, 0, 2]; // quadrant a printed quadrant lands in after one clockwise turn
const turnPt = ([x, y]: P): P => [200 - y, x];
const turnEnd = (e: Endpoint): Endpoint =>
  'star' in e ? { ...e, q: ROT_Q[e.q] as 0 | 1 | 2 | 3 }
  : 'wp' in e ? { ...e, q: ROT_Q[e.q] as 0 | 1 | 2 | 3, ...(e.at ? { at: turnPt(e.at) } : {}) }
  : { x: 200 - e.y, y: e.x };

// n clockwise quarter turns of the whole card: quadrants and constellation lines.
export function rotateCard(card: Card, n: number): Card {
  let c = card;
  for (let i = 0; i < n; i++)
    c = { ...c, quadrants: orient(c.quadrants, 1), lines: c.lines?.map((s) => ({ ...s, a: turnEnd(s.a), b: turnEnd(s.b) })) };
  return c;
}

export function makeMove(card: Card, rot: Rot, x: number, y: number, supermassive = false): Move {
  return { card, rot, x, y, quadrants: orient(card.quadrants, rot), supermassive };
}

export interface MoveCell {
  key: number;
  x: number;
  y: number;
  q: Quadrant;
}

export function moveCells(m: Move): MoveCell[] {
  return OFFSETS.map(([dx, dy], i) => ({
    key: key(m.x + dx, m.y + dy),
    x: m.x + dx,
    y: m.y + dy,
    q: m.quadrants[i],
  }));
}

export type P = [number, number];

// A star placed "one third" of a quadrant from the center (see layout.ts).
export const STAR_OFFSET = 100 / 3;

// Card space is 200x200; quadrant origins in card space.
export const Q_ORIGIN: P[] = [
  [0, 0],
  [100, 0],
  [0, 100],
  [100, 100],
];

// Meteoroid direction in degrees (the artwork is drawn direction east).
export const METEOROID_ANGLE: Record<Dir, number> = {
  E: 0, SE: 45, S: 90, SW: 135, W: 180, NW: 225, N: 270, NE: 315,
};

// Head-to-tail centerline of a quadrant's meteoroid in card space.
// Where a lone star sits when its quadrant has a meteoroid (and where a line detour meets):
// one third of a quadrant behind the meteoroid from the quadrant center. For N/E/S/W directions it
// also shifts one third sideways, toward the center of the card.
export function starBehindMeteor(qi: number, dir: Dir): P {
  const a = (METEOROID_ANGLE[dir] * Math.PI) / 180;
  let x = 50 - STAR_OFFSET * Math.cos(a);
  let y = 50 - STAR_OFFSET * Math.sin(a);
  if (dir === 'N' || dir === 'S') x += (qi & 1 ? -1 : 1) * STAR_OFFSET;
  if (dir === 'E' || dir === 'W') y += (qi >> 1 ? -1 : 1) * STAR_OFFSET;
  return [x, y];
}

// Where a line detour bends behind a meteoroid (quadrant with no star). Starts at the star point,
// but that point can sit on a quadrant diagonal (e.g. direction S in the top-right quadrant, or any
// diagonal direction), which would leave a corner-to-corner line visibly straight, so it then moves
// sideways (perpendicular to the direction) to whichever side stays inside the quadrant.
export function bendBehindMeteor(qi: number, dir: Dir): P {
  const [x, y] = starBehindMeteor(qi, dir);
  const a = (METEOROID_ANGLE[dir] * Math.PI) / 180;
  const off = STAR_OFFSET / 2;
  const ok = ([px, py]: P) =>
    px >= 12 && px <= 88 && py >= 12 && py <= 88 && Math.abs(px - py) / Math.SQRT2 >= 8 && Math.abs(px + py - 100) / Math.SQRT2 >= 8;
  const cands: P[] = [
    [x, y],
    [x + off * Math.sin(a), y - off * Math.cos(a)],
    [x - off * Math.sin(a), y + off * Math.cos(a)],
  ];
  return cands.find(ok) ?? cands[0];
}

export function meteoroidSegment(qi: number, dir: Dir): [P, P] {
  const a = (METEOROID_ANGLE[dir] * Math.PI) / 180;
  const [ox, oy] = Q_ORIGIN[qi];
  const [ux, uy] = [Math.cos(a), Math.sin(a)];
  return [
    [ox + 50 + 22 * ux, oy + 50 + 22 * uy],
    [ox + 50 - 46 * ux, oy + 50 - 46 * uy],
  ];
}

// Card-space point of a line endpoint; `star` marks star ends (lines leave a gap there).
export function resolveEndpoint(card: Card, e: Endpoint): { p: P; star: boolean } | null {
  if ('star' in e) {
    const s = card.quadrants[e.q].stars[e.star];
    return s ? { p: [Q_ORIGIN[e.q][0] + s.x, Q_ORIGIN[e.q][1] + s.y], star: true } : null;
  }
  if ('wp' in e) {
    if (e.at) return { p: e.at, star: false };
    const m = card.quadrants[e.q].meteoroid;
    if (!m) return null;
    const [x, y] = bendBehindMeteor(e.q, m);
    return { p: [Q_ORIGIN[e.q][0] + x, Q_ORIGIN[e.q][1] + y], star: false };
  }
  return { p: [e.x, e.y], star: false };
}

// Corner `c` of quadrant `qi` (0 TL, 1 TR, 2 BL, 3 BR) in card space.
export const cornerPoint = (qi: number, c: number): { x: number; y: number } => ({
  x: Q_ORIGIN[qi][0] + (c & 1) * 100,
  y: Q_ORIGIN[qi][1] + (c >> 1) * 100,
});

const belongsTo = (e: Endpoint, qi: number): boolean => {
  if ('star' in e || 'wp' in e) return e.q === qi;
  const dx = e.x - Q_ORIGIN[qi][0];
  const dy = e.y - Q_ORIGIN[qi][1];
  return (dx === 0 || dx === 100) && (dy === 0 || dy === 100);
};

// Rule: a constellation line lives inside one quadrant and joins only that
// quadrant's corners and stars. Returns that quadrant, or null if the line breaks the rule.
// A line along a shared quadrant edge belongs to both neighbors, so this returns every candidate.
export const segmentQuadrants = (s: { a: Endpoint; b: Endpoint }): number[] =>
  [0, 1, 2, 3].filter((qi) => belongsTo(s.a, qi) && belongsTo(s.b, qi));

export const segmentQuadrant = (s: { a: Endpoint; b: Endpoint }): number | null => segmentQuadrants(s)[0] ?? null;

export const neighbors = (x: number, y: number): number[] => [
  key(x, y - 1),
  key(x + 1, y),
  key(x, y + 1),
  key(x - 1, y),
];
