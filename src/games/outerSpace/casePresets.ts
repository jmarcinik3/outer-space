import { quad } from './types';
import type { Card, Dir, Quadrant, Star } from './types';

// One preset per star-layout case (see layout.ts). Star x/y are placeholders:
// the playground runs autoPlaceStars on these when loading them.
// Case 4 (two stars + meteoroid) is impossible, so it has no preset.
const s = (type: string): Star => ({ type, x: 50, y: 50 });
const one = (type: string, meteoroid?: Dir): Quadrant => quad({ stars: [s(type)], meteoroid });
const two = (a: string, b: string): Quadrant => quad({ stars: [s(a), s(b)] });
const met = (meteoroid: Dir): Quadrant => quad({ meteoroid });

export const CASE_PRESETS: { name: string; card: Card }[] = [
  {
    name: 'Case 1: one star, no meteoroid (star at center)',
    card: { id: 201, quadrants: [one('gold'), one('lime'), one('pink'), one('teal')] },
  },
  {
    name: 'Case 2a: one star + meteoroid N/E/S/W (star 1/3 behind it)',
    card: { id: 202, quadrants: [one('gold', 'N'), one('lime', 'E'), one('pink', 'S'), one('teal', 'W')] },
  },
  {
    name: 'Case 2b: one star + meteoroid NE/SE/SW/NW',
    card: { id: 203, quadrants: [one('gold', 'NE'), one('lime', 'SE'), one('pink', 'SW'), one('teal', 'NW')] },
  },
  {
    name: 'Case 3: two stars, no meteoroid (each 1/3 from center)',
    card: { id: 204, quadrants: [two('gold', 'lime'), two('pink', 'teal'), two('teal', 'gold'), two('lime', 'pink')] },
  },
  {
    name: 'Case 3b: two stars, axis follows the lines',
    card: {
      id: 205,
      quadrants: [two('gold', 'lime'), two('pink', 'teal'), quad(), quad()],
      lines: [
        { a: { q: 0, star: 0 }, b: { x: 100, y: 0 } },
        { a: { q: 0, star: 1 }, b: { x: 0, y: 100 } },
        { a: { q: 1, star: 0 }, b: { x: 200, y: 0 } },
        { a: { q: 1, star: 1 }, b: { x: 100, y: 100 } },
      ],
    },
  },
  {
    name: 'Case 5a: meteoroid only N/E/S/W (centered)',
    card: { id: 206, quadrants: [met('N'), met('E'), met('S'), met('W')] },
  },
  {
    name: 'Case 5b: meteoroid only NE/SE/SW/NW (centered)',
    card: { id: 207, quadrants: [met('NE'), met('SE'), met('SW'), met('NW')] },
  },
];
