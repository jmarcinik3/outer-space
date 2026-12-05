import { rotateCard } from './geometry';
import type { Card, Quadrant } from './types';

// Does quadrant `c` hold everything drawn in `d`? Empty space and lines are not elements.
const covers = (d: Quadrant, c: Quadrant) => {
  if (d.blackHole && !c.blackHole) return false;
  if (d.background !== 'space' && d.background !== c.background) return false;
  if (d.meteoroid && d.meteoroid !== c.meteoroid) return false;
  const left = c.stars.map((s) => s.type);
  return d.stars.every((s) => {
    const i = left.indexOf(s.type);
    if (i < 0) return false;
    left.splice(i, 1);
    return true;
  });
};

// Quarter turns of `card` in which each quadrant holds all of drawn's elements there.
export const matchTurns = (drawn: Card, card: Card) =>
  [0, 1, 2, 3].filter((n) => {
    const q = rotateCard(card, n).quadrants;
    return drawn.quadrants.every((d, i) => covers(d, q[i]));
  });
export const consistentWith = (drawn: Card, card: Card) => matchTurns(drawn, card).length > 0;

// How nice a turned card looks in the deck, lower first: black holes at the bottom, meteoroids pointing
// up or right, stars toward the top-left. (Line layout was also asked for but every turn keeps it the same.)
const looks = (c: Card) => {
  let bhTop = 0, metOff = 0, starFar = 0;
  c.quadrants.forEach((q, i) => {
    if (q.blackHole && i < 2) bhTop++;
    if (q.meteoroid && !['N', 'NE', 'E'].includes(q.meteoroid)) metOff++;
    starFar += q.stars.length * ((i >> 1) + (i & 1));
  });
  return [bhTop, metOff, starFar];
};

// The turn to show `card` in: among the turns matching `drawn` (all turns if none given or none match), the best-looking.
export function displayCard(card: Card, drawn?: Card): Card {
  const m = drawn ? matchTurns(drawn, card) : [];
  const turns = (m.length ? m : [0, 1, 2, 3]).map((n) => rotateCard(card, n));
  const score = turns.map(looks);
  let best = 0;
  score.forEach((k, i) => {
    const b = score[best];
    if (k.reduce((d, v, j) => d || v - b[j], 0) < 0) best = i;
  });
  return turns[best];
}
