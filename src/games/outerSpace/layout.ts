import { Q_ORIGIN, STAR_OFFSET, meteoroidSegment, resolveEndpoint, starBehindMeteor } from './geometry';
import type { P } from './geometry';
import type { Card, Endpoint, Quadrants } from './types';

// Star placement rules per quadrant (quadrant space 0..100, center 50,50):
//   1. one star, no meteoroid : star at the center
//   2. one star, one meteoroid: meteoroid stays centered; star is 1/3 of a quadrant
//                               (33.3) from the center, behind the meteoroid (opposite its direction).
//                               For N/E/S/W directions it also moves 1/3 sideways toward the card
//                               center (see starBehindMeteor)
//   3. two stars, no meteoroid: pair centered on the quadrant center, each star 1/3 away from it
//                               along one of 4 axes; the axis (and which star is where) is
//                               picked so constellation lines stay clear of stars and each other
//   4. two stars + meteoroid  : impossible card (rejected elsewhere); treated like case 3
//   5. meteoroid only         : meteoroid centered (nothing to place)
export { STAR_OFFSET };

// Tie-break order for case 3: star 1 top-left, star 2 bottom-right first (as on the photographed cards).
const PAIR_ORDER = [1, 5, 3, 7, 0, 4, 2, 6]; // k * 45 degrees; star 1 sits opposite that direction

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
const epKey = (e: Endpoint) =>
  'star' in e ? `s${e.q}.${e.star}` : 'wp' in e ? `w${e.q}.${e.wp}` : `p${e.x},${e.y}`;
const unit = (deg: number): P => [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];

// Lower is better: lines passing over other stars, over a meteoroid, or crossing each other.
function linePenalty(card: Card): number {
  const lines = (card.lines ?? []).flatMap((l) => {
    const a = resolveEndpoint(card, l.a);
    const b = resolveEndpoint(card, l.b);
    return a && b ? [{ ka: epKey(l.a), kb: epKey(l.b), a: a.p, b: b.p }] : [];
  });
  const mets = card.quadrants.flatMap((q, qi) => (q.meteoroid ? [meteoroidSegment(qi, q.meteoroid)] : []));
  let pen = 0;
  card.quadrants.forEach((q, qi) =>
    q.stars.forEach((s, si) => {
      const p: P = [Q_ORIGIN[qi][0] + s.x, Q_ORIGIN[qi][1] + s.y];
      const me = `s${qi}.${si}`;
      for (const l of lines) if (l.ka !== me && l.kb !== me) pen += Math.max(0, 16 - dPS(p, l.a, l.b)) * 5;
    }),
  );
  lines.forEach((l, i) => {
    pen += 0.01 * Math.hypot(l.a[0] - l.b[0], l.a[1] - l.b[1]); // tie-break: stars sit toward their lines
    for (const m of mets) pen += Math.max(0, 12 - segDist(l.a, l.b, m[0], m[1])) * 5;
    for (let j = i + 1; j < lines.length; j++) {
      const o = lines[j];
      const shares = [l.ka, l.kb].some((k) => k === o.ka || k === o.kb);
      if (!shares && crosses(l.a, l.b, o.a, o.b)) pen += 30;
    }
  });
  return pen;
}

export function autoPlaceStars(card: Card): Card {
  const quadrants = card.quadrants.map((q) => ({ ...q, stars: q.stars.map((s) => ({ ...s })) })) as Quadrants;
  const work: Card = { ...card, quadrants };
  const pairs: number[] = [];

  const setPair = (qi: number, k: number) => {
    const [s0, s1] = quadrants[qi].stars;
    const [ux, uy] = unit(k * 45);
    if (s0 && s1) {
      s0.x = 50 - STAR_OFFSET * ux;
      s0.y = 50 - STAR_OFFSET * uy;
      s1.x = 50 + STAR_OFFSET * ux;
      s1.y = 50 + STAR_OFFSET * uy;
    }
  };

  quadrants.forEach((q, qi) => {
    const [s0, s1] = q.stars;
    if (!s0) return;
    if (s1) {
      pairs.push(qi);
      setPair(qi, PAIR_ORDER[0]);
    } else if (q.meteoroid) {
      [s0.x, s0.y] = starBehindMeteor(qi, q.meteoroid);
    } else {
      s0.x = s0.y = 50;
    }
  });

  for (let pass = 0; pass < 2; pass++) {
    for (const qi of pairs) {
      let best = Infinity;
      let bestK = PAIR_ORDER[0];
      for (const k of PAIR_ORDER) {
        setPair(qi, k);
        const pen = linePenalty(work);
        if (pen < best) {
          best = pen;
          bestK = k;
        }
      }
      setPair(qi, bestK);
    }
  }
  return work;
}
