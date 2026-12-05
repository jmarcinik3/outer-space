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
  const d = LAYOUT.meteorOffset;
  let x = 50 - d * Math.cos(a);
  let y = 50 - d * Math.sin(a);
  if (LAYOUT.meteorSide && (dir === 'N' || dir === 'S')) x += (qi & 1 ? -1 : 1) * d;
  if (LAYOUT.meteorSide && (dir === 'E' || dir === 'W')) y += (qi >> 1 ? -1 : 1) * d;
  return [x, y];
}

// Tunable placement knobs; the defaults are the shipped layout.
// shortcut: global mutable config so the check page can try variants without threading options
// through every render call; replace with fixed values once the user picks a layout.
export const LAYOUT = {
  pairOffset: 25, // two-star quadrant: each star's distance from the quadrant center
  pairAxes: 'diagonal' as 'all' | 'diagonal' | 'straight', // which axes a star pair may lie on
  meteorOffset: STAR_OFFSET, // lone star (and line bend) distance behind a meteoroid
  meteorSide: true, // N/E/S/W meteoroid: also shift the star sideways toward the card center
  bendNudge: true, // move a line bend off the quadrant diagonals so the bend stays visible
  // Line bend in a meteoroid quadrant: 'behind' = star point behind the meteoroid (bendBehindMeteor);
  // 'equal-min' / 'equal-fixed' = on the perpendicular bisector of the two far ends, so both arms are
  // equally long, at the smallest offset that clears the meteoroid by bendClear, or at bendDepth.
  bendMode: 'equal-min' as 'behind' | 'equal-min' | 'equal-fixed',
  bendClear: 12, // any other meteoroid/line pairing
  bendClearPar: 12, // diagonal meteoroid, line parallel to it
  bendClearPerp: 20, // diagonal meteoroid, line perpendicular to it
  bendClearCard: 20, // N/E/S/W meteoroid, diagonal line
  // Line along a quadrant edge: the bend leaves the edge by this much (both arms stay equal).
  bendClearEdgeNone: 50, // no meteoroid in the quadrant: bend at the quadrant center
  bendClearEdgePar: 20, // N/E/S/W meteoroid, line parallel to it
  bendClearEdgePerp: 20, // N/E/S/W meteoroid, line perpendicular to it
  bendClearEdgeDiag: 20, // diagonal meteoroid (always 45 degrees to an edge line)
  bendDepth: 30,
};
export const LAYOUT_DEFAULT = { ...LAYOUT };

// Where a line detour bends behind a meteoroid (quadrant with no star). Starts at the star point,
// but that point can sit on a quadrant diagonal (e.g. direction S in the top-right quadrant, or any
// diagonal direction), which would leave a corner-to-corner line visibly straight, so it then moves
// sideways (perpendicular to the direction) to whichever side stays inside the quadrant.
export function bendBehindMeteor(qi: number, dir: Dir): P {
  const [x, y] = starBehindMeteor(qi, dir);
  if (!LAYOUT.bendNudge) return [x, y];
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

export const dPS = (p: P, a: P, b: P): number => {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
};
const cross = (o: P, a: P, b: P) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
export const crosses = (a: P, b: P, c: P, d: P) =>
  cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0;
export const segDist = (a: P, b: P, c: P, d: P) =>
  crosses(a, b, c, d) ? 0 : Math.min(dPS(a, c, d), dPS(b, c, d), dPS(c, a, b), dPS(d, a, b));

// Equal-arm bend for an unpinned waypoint (see LAYOUT.bendMode). Null when the waypoint does not
// join exactly two non-waypoint ends, or no point fits; the caller then uses bendBehindMeteor.
// `dir` undefined: a waypoint in a quadrant with no meteoroid (only test cards have one).
function equalArmBend(card: Card, e: Extract<Endpoint, { wp: number }>, dir: Dir | undefined): P | null {
  const same = (o: Endpoint) => 'wp' in o && !o.at && o.q === e.q && o.wp === e.wp;
  const ends = (card.lines ?? []).flatMap((l) => (same(l.a) ? [l.b] : same(l.b) ? [l.a] : []));
  if (ends.length !== 2 || ends.some((o) => 'wp' in o)) return null;
  const [A, B] = ends.map((o) => resolveEndpoint(card, o)?.p);
  if (!A || !B) return null;
  const len = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1;
  const n: P = [-(B[1] - A[1]) / len, (B[0] - A[0]) / len];
  const mid: P = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2];
  const [ox, oy] = Q_ORIGIN[e.q];
  const at = (t: number): P => [mid[0] + t * n[0], mid[1] + t * n[1]];
  const inside = ([x, y]: P) => x >= ox + 6 && x <= ox + 94 && y >= oy + 6 && y <= oy + 94;
  const lAng = ((Math.atan2(B[1] - A[1], B[0] - A[0]) * 180) / Math.PI + 360) % 180;
  const near = (a: number, b: number) => Math.abs(a - b) < 10;
  const mAng = dir ? METEOROID_ANGLE[dir] : 0;
  const rel = Math.abs((((lAng - mAng) % 180) + 180) % 180 - 90); // 90 = parallel, 0 = perpendicular
  if (near(lAng % 90, 0) || near(lAng % 90, 90)) {
    // Edge line: step off the edge into the quadrant by a fixed amount.
    const d =
      !dir ? LAYOUT.bendClearEdgeNone
      : mAng % 90 === 45 ? LAYOUT.bendClearEdgeDiag
      : near(rel, 90) ? LAYOUT.bendClearEdgePar
      : LAYOUT.bendClearEdgePerp;
    return d ? ([at(d), at(-d)].find(inside) ?? null) : mid;
  }
  if (!dir) return mid;
  const [m0, m1] = meteoroidSegment(e.q, dir);
  const clear = (p: P) => Math.min(segDist(A, p, m0, m1), segDist(p, B, m0, m1));
  // Clearance by case: angle between the straight line A-B and the meteoroid, folded into 0..90.
  const need =
    mAng % 90 === 45 && near(rel, 90) ? LAYOUT.bendClearPar
    : mAng % 90 === 45 && near(rel, 0) ? LAYOUT.bendClearPerp
    : mAng % 90 === 0 && near(lAng % 90, 45) ? LAYOUT.bendClearCard
    : LAYOUT.bendClear;
  if (LAYOUT.bendMode === 'equal-fixed') {
    const c = [at(LAYOUT.bendDepth), at(-LAYOUT.bendDepth)].filter(inside).sort((p, q) => clear(q) - clear(p));
    return c[0] ?? null;
  }
  let best: P | null = null; // if nothing reaches the clearance: the equal-arm point with the most clearance
  for (let t = 0; t <= 70; t++)
    for (const p of [at(t), at(-t)]) {
      if (!inside(p)) continue;
      if (clear(p) >= need) return p;
      if (!best || clear(p) > clear(best)) best = p;
    }
  return best;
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
    const eq = LAYOUT.bendMode !== 'behind' && equalArmBend(card, e, m);
    if (eq) return { p: eq, star: false };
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
