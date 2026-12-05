import { GAME_CARDS } from './gameCards';
import { autoPlaceStars } from './layout';
import { DEFAULT_CONFIG, quad } from './types';
import type { Card, OuterSpaceState, Quadrant, Segment } from './types';

const real = (id: number): Card => autoPlaceStars(GAME_CARDS.find((g) => g.card.id === id)!.card);

// Starting card: each quadrant a centered star with both diagonals (star to all 4 quadrant corners).
const O: [number, number][] = [[0, 0], [100, 0], [0, 100], [100, 100]]; // TL, TR, BL, BR
const q = (type: string, bg: Quadrant['background']): Quadrant => quad({ background: bg, stars: [{ type, x: 50, y: 50 }] });
export const START_CARD: Card = {
  id: 0,
  quadrants: [q('gold', 'nebula-green'), q('teal', 'nebula-purple'), q('lime', 'nebula-purple'), q('pink', 'nebula-green')],
  lines: O.flatMap(([ox, oy], i): Segment[] =>
    O.map(([dx, dy]) => ({ a: { q: i as 0 | 1 | 2 | 3, star: 0 }, b: { x: ox + dx, y: oy + dy } }))
  ),
};

export function exampleState(): OuterSpaceState {
  return {
    placed: [{ ...START_CARD, x: 0, y: 0, rot: 0, supermassive: false }],
    hand: [real(1), real(2), real(3)],
    activeScorers: ['nebula', 'blackHole', 'connection', 'star', 'meteoroid'],
    nebulaColor: 'green',
    config: DEFAULT_CONFIG,
  };
}
