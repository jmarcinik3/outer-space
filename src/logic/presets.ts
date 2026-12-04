import { quad } from './types';
import type { Card, Star } from './types';

// Cards transcribed from the reference photos. Positions are eyeballed
// (star x/y in quadrant space 0..100, line points in card space 0..200).
const s = (type: string, x: number, y: number): Star => ({ type, x, y });

export const PRESETS: { name: string; card: Card }[] = [
  {
    name: 'Photo A: black hole, pink + gold, meteoroid NE',
    card: {
      id: 101,
      quadrants: [
        quad({ blackHole: true }),
        quad({ background: 'nebula-purple', stars: [s('pink', 36, 29), s('gold', 71, 67)] }),
        quad({ stars: [s('pink', 52, 48)] }),
        quad({ meteoroid: 'NE' }),
      ],
      lines: [
        { a: { x: 0, y: 200 }, b: { q: 2, star: 0 } },
        { a: { q: 2, star: 0 }, b: { x: 100, y: 100 } },
        { a: { x: 100, y: 100 }, b: { q: 1, star: 0 } },
        { a: { q: 1, star: 0 }, b: { q: 1, star: 1 } },
        { a: { q: 1, star: 1 }, b: { x: 200, y: 100 } },
      ],
    },
  },
  {
    name: 'Photo B: two meteoroids, star hub at center',
    card: {
      id: 102,
      quadrants: [
        quad({ background: 'nebula-purple', meteoroid: 'NW' }),
        quad({ stars: [s('gold', 39, 31), s('lime', 65, 73)] }),
        quad({ stars: [s('pink', 54, 53)] }),
        quad({ meteoroid: 'N' }),
      ],
      lines: [
        { a: { x: 200, y: 0 }, b: { q: 1, star: 0 } },
        { a: { x: 200, y: 0 }, b: { q: 1, star: 1 } },
        { a: { q: 1, star: 0 }, b: { x: 100, y: 100 } },
        { a: { q: 1, star: 1 }, b: { x: 100, y: 100 } },
        { a: { x: 100, y: 100 }, b: { q: 2, star: 0 } },
        { a: { q: 2, star: 0 }, b: { x: 0, y: 200 } },
        { a: { x: 0, y: 100 }, b: { q: 2, star: 0 } },
      ],
    },
  },
  {
    name: 'Photo C: black hole on green nebula, line to bottom edge',
    card: {
      id: 103,
      quadrants: [
        quad({ background: 'nebula-green', blackHole: true }),
        quad({ stars: [s('gold', 55, 28), s('teal', 24, 63)] }),
        quad({ stars: [s('lime', 43, 43)] }),
        quad({ background: 'nebula-purple', stars: [s('pink', 43, 52)] }),
      ],
      lines: [
        { a: { q: 1, star: 0 }, b: { x: 200, y: 100 } },
        { a: { x: 200, y: 100 }, b: { q: 3, star: 0 } },
        { a: { q: 1, star: 1 }, b: { x: 100, y: 100 } },
        // Photographed with a kink: it bends at the lime star.
        { a: { x: 100, y: 100 }, b: { q: 2, star: 0 } },
        { a: { q: 2, star: 0 }, b: { x: 100, y: 200 } },
      ],
    },
  },
];
