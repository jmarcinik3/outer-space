import { cornerPoint } from './geometry';
import { autoPlaceStars } from './layout';
import { DEFAULT_CONFIG, quad } from './types';
import type { Card, OuterSpaceState, Segment } from './types';

const star = (type: string) => ({ type, x: 50, y: 50 });

// links: [quadrant, star index, corner of that quadrant (0 TL, 1 TR, 2 BL, 3 BR)]. Every star needs one.
const card = (id: number, q: Parameters<typeof quad>[0][], links: [number, number, number][] = []): Card => {
  const lines: Segment[] = links.map(([qi, si, c]) => ({ a: { q: qi as 0 | 1 | 2 | 3, star: si }, b: cornerPoint(qi, c) }));
  return autoPlaceStars({ id, quadrants: q.map((o) => quad(o)) as Card['quadrants'], lines });
};

// Example position: three cards on the table, three in hand.
export function exampleState(): OuterSpaceState {
  const c1 = card(1, [{ blackHole: true }, { stars: [star('gold')] }, { background: 'nebula-purple', meteoroid: 'NE' }, { blackHole: true }], [[1, 0, 3]]);
  const c2 = card(2, [{ background: 'nebula-green', stars: [star('gold')] }, { meteoroid: 'E' }, { blackHole: true }, { stars: [star('teal'), star('pink')] }], [[0, 0, 2], [3, 0, 0], [3, 1, 3]]);
  const c3 = card(3, [{ background: 'nebula-green', stars: [star('lime')] }, { stars: [star('lime')] }, { blackHole: true }, { background: 'nebula-green', blackHole: true }], [[0, 0, 1], [1, 0, 0]]);
  return {
    placed: [
      { ...c1, x: 0, y: 0, rot: 0, supermassive: false },
      { ...c2, x: 2, y: 0, rot: 0, supermassive: false },
      { ...c3, x: 1, y: 2, rot: 0, supermassive: false },
    ],
    hand: [
      card(10, [{ blackHole: true }, { stars: [star('teal')] }, { meteoroid: 'S' }, { blackHole: true }], [[1, 0, 3]]),
      card(11, [{ stars: [star('gold')] }, { background: 'nebula-purple', meteoroid: 'NW' }, { stars: [star('lime'), star('pink')] }, { background: 'nebula-green' }], [[0, 0, 1], [2, 0, 0], [2, 1, 3]]),
      card(12, [{ meteoroid: 'N' }, { blackHole: true }, { blackHole: true }, { stars: [star('gold')] }], [[3, 0, 0]]),
    ],
    activeScorers: ['nebula', 'blackHole', 'connection', 'star', 'meteoroid'],
    nebulaColor: 'green',
    config: DEFAULT_CONFIG,
  };
}
