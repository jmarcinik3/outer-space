import { Q_ORIGIN, resolveEndpoint, segmentQuadrant, segmentQuadrants, turnDir } from './geometry';
import { autoPlaceStars, crosses, dPS } from './layout';
import type { Card, Dir, Endpoint, Quadrant, Quadrants, Segment } from './types';

// Pure edit operations for the card editor. Each add is checked first: check* returns
// an error message, or null when the edit is valid.

export type PaletteItem =
  | { kind: 'star'; type: string }
  | { kind: 'meteor'; dir: Dir }
  | { kind: 'blackhole' }
  | { kind: 'nebula'; color: 'purple' | 'green' };

// An element already on the card (for moving it between quadrants).
export type EditEl =
  | { kind: 'star'; q: number; i: number }
  | { kind: 'meteor'; q: number }
  | { kind: 'blackhole'; q: number }
  | { kind: 'nebula'; q: number };

const STAR_CLEARANCE = 15; // a line closer than this to a star's center passes through it

const qpatch = (card: Card, qi: number, f: (q: Quadrant) => Quadrant): Card => ({
  ...card,
  quadrants: card.quadrants.map((q, i) => (i === qi ? f(q) : q)) as Quadrants,
});

export function checkAdd(card: Card, item: PaletteItem, qi: number): string | null {
  const q = card.quadrants[qi];
  if (item.kind === 'blackhole') return q.blackHole ? 'This quadrant is already a black hole.' : null; // overwrites the rest
  if (item.kind === 'nebula')
    return q.background === `nebula-${item.color}` ? 'This quadrant already has that nebula.' : null;
  if (q.blackHole) return `A black-hole quadrant cannot hold ${item.kind === 'star' ? 'stars' : 'a meteoroid'}.`;
  if (item.kind === 'star') {
    if (q.stars.length >= 2) return 'A quadrant holds at most 2 stars.';
    if (q.stars.some((s) => s.type === item.type)) return 'A quadrant cannot hold two of the same star.';
    if (q.meteoroid && q.stars.length >= 1) return 'Two stars with a meteoroid is impossible.';
  } else {
    if (q.meteoroid) return 'This quadrant already has a meteoroid (drag its handle to rotate, or erase it).';
    if (q.stars.length > 1) return 'Two stars with a meteoroid is impossible.';
  }
  return null;
}

// What a black hole would overwrite in this quadrant, e.g. "2 stars, a meteoroid" ('' if nothing).
export function overwrites(card: Card, item: PaletteItem, qi: number): string {
  if (item.kind !== 'blackhole') return '';
  const q = card.quadrants[qi];
  const parts: string[] = [];
  if (q.stars.length) parts.push(`${q.stars.length} star${q.stars.length > 1 ? 's' : ''}`);
  if (q.meteoroid) parts.push('a meteoroid');
  return parts.join(', ');
}

// x, y: position inside the quadrant (used for stars when auto-layout is off).
export function addItem(card: Card, item: PaletteItem, qi: number, x: number, y: number): Card {
  switch (item.kind) {
    case 'blackhole':
      return placeBlackHole(card, qi);
    case 'nebula':
      return qpatch(card, qi, (q) => ({ ...q, background: `nebula-${item.color}` }));
    case 'meteor':
      return refreshLines(rerouteQuadrant(qpatch(card, qi, (q) => ({ ...q, meteoroid: item.dir })), qi), qi);
    case 'star':
      return refreshLines(qpatch(card, qi, (q) => ({ ...q, stars: [...q.stars, { type: item.type, x, y }] as Quadrant['stars'] })), qi);
  }
}

// Black holes hold only a nebula, so stars, the meteoroid and every line in the quadrant go.
export function placeBlackHole(card: Card, qi: number): Card {
  let c = card;
  if (c.quadrants[qi].meteoroid) c = removeMeteor(c, qi);
  for (let k = c.quadrants[qi].stars.length - 1; k >= 0; k--) c = removeStar(c, qi, k);
  c = { ...c, lines: (c.lines ?? []).filter((l) => segmentQuadrant(l) !== qi) };
  return qpatch(c, qi, (q) => ({ ...q, blackHole: true }));
}

// After the quadrant's contents change, corner-to-corner lines are planned again: star detours
// are first merged back into straight lines, then each bends around the current meteoroid / stars.
export function refreshLines(card: Card, qi: number): Card {
  const lines = card.lines ?? [];
  const isDetour = (e: Endpoint): e is Extract<Endpoint, { wp: number }> => 'wp' in e && e.q === qi && !!e.at && e.wp >= EDGE_ID;
  const merged: Segment[] = [];
  const done = new Set<number>();
  for (const l of lines) {
    const w = [l.a, l.b].find(isDetour);
    if (!w) {
      merged.push(l);
      continue;
    }
    if (done.has(w.wp)) continue;
    const pair = lines.filter((m) => [m.a, m.b].some((e) => isDetour(e) && e.wp === w.wp));
    const ends = pair.map((m) => (isDetour(m.a) ? m.b : m.a));
    const diagonal =
      pair.length === 2 && 'x' in ends[0] && 'x' in ends[1] && Math.abs(ends[0].x - ends[1].x) === 100 && Math.abs(ends[0].y - ends[1].y) === 100;
    if (diagonal) {
      done.add(w.wp);
      merged.push({ a: ends[0], b: ends[1] });
    } else merged.push(l); // edge checkpoints stay
  }
  const laid = autoPlaceStars({ ...card, lines: merged });
  const out: Segment[] = [];
  merged.forEach((l, i) => {
    if (segmentQuadrant(l) !== qi || hasWp(l) || !('x' in l.a) || !('x' in l.b)) return void out.push(l);
    const parts = planLine({ ...laid, lines: [...out, ...merged.slice(i + 1)] }, l);
    out.push(...(typeof parts === 'string' ? [l] : parts));
  });
  return { ...card, lines: out };
}

export const sameEndpoint = (a: Endpoint, b: Endpoint): boolean => {
  if ('star' in a) return 'star' in b && a.q === b.q && a.star === b.star;
  if ('wp' in a) return 'wp' in b && a.q === b.q && a.wp === b.wp;
  return !('star' in b) && !('wp' in b) && a.x === b.x && a.y === b.y;
};

// `laid` must be the card with star positions resolved (auto-layout applied).
export function checkLine(laid: Card, seg: Segment): string | null {
  const qi = segmentQuadrant(seg);
  if (qi === null) return 'A line must stay inside one quadrant, joining only its stars and corners.';
  if (laid.quadrants[qi].blackHole) return 'A black-hole quadrant cannot hold constellation lines.';
  const a = resolveEndpoint(laid, seg.a);
  const b = resolveEndpoint(laid, seg.b);
  if (!a || !b) return 'That star no longer exists.';
  if (sameEndpoint(seg.a, seg.b)) return 'A line needs two different ends.';
  const lines = laid.lines ?? [];
  if (lines.some((l) => (sameEndpoint(l.a, seg.a) && sameEndpoint(l.b, seg.b)) || (sameEndpoint(l.a, seg.b) && sameEndpoint(l.b, seg.a))))
    return 'That line already exists.';
  const through = laid.quadrants[qi].stars.some((s, si) => {
    const me: Endpoint = { q: qi as 0 | 1 | 2 | 3, star: si };
    if (sameEndpoint(seg.a, me) || sameEndpoint(seg.b, me)) return false;
    return dPS([Q_ORIGIN[qi][0] + s.x, Q_ORIGIN[qi][1] + s.y], a.p, b.p) < STAR_CLEARANCE;
  });
  if (through) return 'The line would pass through a star.';
  for (const l of lines) {
    if (segmentQuadrant(l) !== qi) continue;
    if ([l.a, l.b].some((e) => sameEndpoint(e, seg.a) || sameEndpoint(e, seg.b))) continue; // meet at an end
    const c = resolveEndpoint(laid, l.a);
    const d = resolveEndpoint(laid, l.b);
    if (c && d && crosses(a.p, b.p, c.p, d.p)) return 'The line would cross another line.';
  }
  return null;
}

const hasWp = (l: Segment) => 'wp' in l.a || 'wp' in l.b;
const EDGE_ID = 1_000_000; // edge checkpoints get ids from their position, so repeats are detected
export const nextWp = (card: Card): number =>
  1 + Math.max(0, ...(card.lines ?? []).flatMap((l) => [l.a, l.b].flatMap((e) => ('wp' in e && e.wp < EDGE_ID ? [e.wp] : []))));

// A line along a quadrant edge (two adjacent corners) would sit on the card border and be hard
// to see, so it bends through a checkpoint one third of a quadrant toward the quadrant center.
export function routeAlongEdge(seg: Segment, qi: number): Segment[] {
  if (!('x' in seg.a) || !('x' in seg.b)) return [seg];
  const dx = Math.abs(seg.a.x - seg.b.x);
  const dy = Math.abs(seg.a.y - seg.b.y);
  if (!((dx === 100 && dy === 0) || (dx === 0 && dy === 100))) return [seg];
  const [mx, my] = [(seg.a.x + seg.b.x) / 2, (seg.a.y + seg.b.y) / 2];
  const [cx, cy] = [Q_ORIGIN[qi][0] + 50, Q_ORIGIN[qi][1] + 50];
  const at: [number, number] = [mx + (cx - mx) * (2 / 3), my + (cy - my) * (2 / 3)];
  const mid: Endpoint = { q: qi as 0 | 1 | 2 | 3, wp: EDGE_ID + Math.round(at[0]) * 1000 + Math.round(at[1]), at };
  return [
    { a: seg.a, b: mid },
    { a: mid, b: seg.b },
  ];
}

const STAR_DETOUR = 24; // how far a line bent around a star passes from its center

// A straight line that would run through a star (one it does not end on) bends around it instead,
// through a checkpoint STAR_DETOUR beside the star, on the side the line already leans toward.
export function routeAroundStar(laid: Card, seg: Segment, qi: number): Segment[] {
  // Only corner-to-corner diagonals: a line ending on a star is better served by re-laying the stars.
  if (!('x' in seg.a) || !('x' in seg.b)) return [seg];
  const a = resolveEndpoint(laid, seg.a);
  const b = resolveEndpoint(laid, seg.b);
  if (!a || !b) return [seg];
  for (const [si, s] of laid.quadrants[qi].stars.entries()) {
    const me: Endpoint = { q: qi as 0 | 1 | 2 | 3, star: si };
    if (sameEndpoint(seg.a, me) || sameEndpoint(seg.b, me)) continue;
    const p: [number, number] = [Q_ORIGIN[qi][0] + s.x, Q_ORIGIN[qi][1] + s.y];
    if (dPS(p, a.p, b.p) >= STAR_CLEARANCE) continue;
    const [dx, dy] = [b.p[0] - a.p[0], b.p[1] - a.p[1]];
    const len = Math.hypot(dx, dy);
    let [nx, ny] = [-dy / len, dx / len]; // unit normal of the line
    const side = (p[0] - a.p[0]) * nx + (p[1] - a.p[1]) * ny; // star's offset from the line along the normal
    if (side > 0) [nx, ny] = [-nx, -ny]; // bend away from the star's side
    const at: [number, number] = [p[0] + nx * STAR_DETOUR, p[1] + ny * STAR_DETOUR];
    const mid: Endpoint = { q: qi as 0 | 1 | 2 | 3, wp: EDGE_ID + Math.round(at[0]) * 1000 + Math.round(at[1]), at };
    return [
      { a: seg.a, b: mid },
      { a: mid, b: seg.b },
    ];
  }
  return [seg];
}

// Turns a drawn line into the segments to store (bent along an edge, around a meteoroid, or
// around a star), or returns the reason it is not allowed. Each stored segment is validated.
export function planLine(laid: Card, seg: Segment): Segment[] | string {
  const qs = segmentQuadrants(seg);
  if (!qs.length) return checkLine(laid, seg) ?? 'A line must stay inside one quadrant.';
  let firstError = '';
  for (const qi of qs) {
    const edge = routeAlongEdge(seg, qi);
    let parts = edge.length === 2 ? edge : routeAroundMeteor(laid, seg, nextWp(laid), qi);
    if (parts.length === 1) parts = routeAroundStar(laid, seg, qi);
    const lines = laid.lines ?? [];
    const err =
      checkLine(laid, parts[0]) ?? (parts[1] ? checkLine({ ...laid, lines: [...lines, parts[0]] }, parts[1]) : null);
    if (!err) return parts;
    firstError ||= err;
  }
  return firstError;
}

// A line in a meteoroid quadrant is split in two, meeting where a star would sit
// (behind the meteoroid): at the quadrant's star if it has one, otherwise a waypoint.
export function routeAroundMeteor(laid: Card, seg: Segment, wpId: number, qi: number | null = segmentQuadrant(seg)): Segment[] {
  const q = qi === null ? null : laid.quadrants[qi];
  if (qi === null || !q?.meteoroid) return [seg];
  const mid: Endpoint = q.stars.length ? { q: qi as 0 | 1 | 2 | 3, star: 0 } : { q: qi as 0 | 1 | 2 | 3, wp: wpId };
  if (sameEndpoint(seg.a, mid) || sameEndpoint(seg.b, mid)) return [seg];
  const a = resolveEndpoint(laid, seg.a);
  const b = resolveEndpoint(laid, seg.b);
  if (!a || !b) return [seg]; // every line in a meteoroid quadrant bends behind it, whatever the direction
  return [
    { a: seg.a, b: mid },
    { a: mid, b: seg.b },
  ];
}

// Re-route this quadrant's lines around its meteoroid (after one is added or turned).
export function rerouteQuadrant(card: Card, qi: number): Card {
  const laid = autoPlaceStars(card);
  const base = card.lines ?? [];
  const out: Segment[] = [];
  let id = nextWp(card);
  base.forEach((l, idx) => {
    if (segmentQuadrant(l) !== qi || hasWp(l)) return void out.push(l);
    const rest = base.slice(idx + 1);
    const parts = routeAroundMeteor({ ...laid, lines: [...out, ...rest] }, l, id);
    const ok =
      parts.length === 2 &&
      !checkLine({ ...laid, lines: [...out, ...rest] }, parts[0]) &&
      !checkLine({ ...laid, lines: [...out, parts[0], ...rest] }, parts[1]);
    if (ok) {
      out.push(...parts);
      id++;
    } else out.push(l);
  });
  return { ...card, lines: out };
}

// Joins detour halves back into single lines (the meteoroid they went around is gone).
function mergeWaypoints(card: Card, qi: number): Card {
  const lines = card.lines ?? [];
  const isWp = (e: Endpoint) => 'wp' in e && e.q === qi && !e.at; // meteoroid detours only, not edge checkpoints
  const ids = new Set(lines.flatMap((l) => [l.a, l.b].flatMap((e) => (isWp(e) && 'wp' in e ? [e.wp] : []))));
  if (!ids.size) return card;
  const out = lines.filter((l) => !isWp(l.a) && !isWp(l.b));
  for (const id of ids) {
    const pair = lines.filter((l) => [l.a, l.b].some((e) => isWp(e) && 'wp' in e && e.wp === id));
    if (pair.length === 2) {
      const [x, y] = pair.map((l) => (isWp(l.a) ? l.b : l.a));
      out.push({ a: x, b: y });
    }
  }
  return { ...card, lines: out };
}

// Removes a star and any line ending on it; later stars in the quadrant shift down one index.
export function removeStar(card: Card, qi: number, k: number): Card {
  const fix = (e: Endpoint): Endpoint | null =>
    'star' in e && e.q === qi ? (e.star === k ? null : e.star > k ? { ...e, star: e.star - 1 } : e) : e;
  const lines = (card.lines ?? []).flatMap((l) => {
    const a = fix(l.a);
    const b = fix(l.b);
    return a && b ? [{ a, b }] : [];
  });
  return qpatch({ ...card, lines }, qi, (q) => ({ ...q, stars: q.stars.filter((_, j) => j !== k) as Quadrant['stars'] }));
}

export const removeMeteor = (card: Card, qi: number): Card =>
  qpatch(mergeWaypoints(card, qi), qi, (q) => ({ ...q, meteoroid: undefined }));

export const removeBlackHole = (card: Card, qi: number): Card => qpatch(card, qi, (q) => ({ ...q, blackHole: undefined }));

export const clearNebula = (card: Card, qi: number): Card => qpatch(card, qi, (q) => ({ ...q, background: 'space' }));

export function setDirection(card: Card, qi: number, dir: Dir): Card {
  if (card.quadrants[qi].meteoroid === dir) return card;
  return rerouteQuadrant(qpatch(card, qi, (q) => ({ ...q, meteoroid: dir })), qi);
}

// One 45-degree clockwise step.
export const rotateMeteor = (card: Card, qi: number): Card => {
  const m = card.quadrants[qi].meteoroid;
  return m ? setDirection(card, qi, turnDir(m, 1)) : card;
};

// Erasing a detour half removes both halves.
export function removeLine(card: Card, i: number): Card {
  const lines = card.lines ?? [];
  const wp = [lines[i]?.a, lines[i]?.b].find((e) => e && 'wp' in e);
  const drop = (l: Segment, j: number) =>
    j === i || (!!wp && 'wp' in wp && [l.a, l.b].some((e) => 'wp' in e && e.q === wp.q && e.wp === wp.wp));
  return { ...card, lines: lines.filter((l, j) => !drop(l, j)) };
}

// Dragging an element off the card erases it.
export function eraseElement(card: Card, el: EditEl): Card {
  if (el.kind === 'star') return refreshLines(removeStar(card, el.q, el.i), el.q);
  if (el.kind === 'meteor') return refreshLines(removeMeteor(card, el.q), el.q);
  if (el.kind === 'blackhole') return removeBlackHole(card, el.q);
  return clearNebula(card, el.q);
}

// Moves an element to another quadrant. Returns the new card, or an error message.
export function moveElement(card: Card, el: EditEl, to: number): Card | string {
  if (el.q === to) return card;
  const src = card.quadrants[el.q];
  let base: Card;
  let item: PaletteItem;
  let x = 50;
  let y = 50;
  if (el.kind === 'star') {
    const s = src.stars[el.i];
    if (!s) return 'That star no longer exists.';
    item = { kind: 'star', type: s.type };
    [x, y] = [s.x, s.y];
    base = removeStar(card, el.q, el.i);
  } else if (el.kind === 'meteor') {
    if (!src.meteoroid) return 'That meteoroid no longer exists.';
    item = { kind: 'meteor', dir: src.meteoroid };
    base = removeMeteor(card, el.q);
  } else if (el.kind === 'blackhole') {
    item = { kind: 'blackhole' };
    base = removeBlackHole(card, el.q);
  } else {
    if (src.background === 'space') return 'There is no nebula to move.';
    item = { kind: 'nebula', color: src.background === 'nebula-green' ? 'green' : 'purple' };
    base = clearNebula(card, el.q);
  }
  if (el.kind === 'star' || el.kind === 'meteor') base = refreshLines(base, el.q);
  return checkAdd(base, item, to) ?? addItem(base, item, to, x, y);
}
