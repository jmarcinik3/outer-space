import { quad, STAR_TYPES } from './types';
import type { Card, Dir, Endpoint, Quadrant, Segment, Star } from './types';

// The 64 real game cards, transcribed from photos. Star positions are left to autoPlaceStars.
// Quadrant spec: background (s space, p purple nebula, g green nebula), then items:
//   BH = black hole, M:<dir> = meteoroid heading, gold/lime/pink/teal = stars (in index order).
// Line spec: chains of nodes joined by '-'. Nodes: card-space corners tl tm tr ml c mr bl bm br,
//   a star as <quadrant><type> (0teal), a meteoroid detour as w<quadrant> (w3), or a pinned bend w1@x,y.
// conf = transcription confidence (%), shown on the check page.
export type Spec = { q: [string, string, string, string]; l: string[]; conf: number };

const RAW: Spec[] = [
  /* 1 */ { q: ['s teal', 'g BH', 's pink', 's gold gold'], l: ['tl-0teal', '2pink-bm', 'mr-3gold', '3gold#1-br'], conf: 85 },
  /* 2 */ { q: ['p M:S', 'g BH', 's teal', 's gold M:W'], l: ['ml-2teal-bm', '3gold-br'], conf: 85 },
  /* 3 */ { q: ['g gold', 's teal', 'p pink', 's BH'], l: ['0gold-tm-1teal-mr', '1teal-c-2pink-bm'], conf: 80 },
  /* 4 */ { q: ['s pink', 'p M:NE', 's M:E', 's gold lime'], l: ['tl-0pink-tm', '0pink-c-3gold-br', 'c-3lime-br'], conf: 75 },
  /* 5 */ { q: ['g BH', 's gold', 's lime', 's M:NE'], l: ['1gold-mr', 'ml-2lime-c-w3-br'], conf: 90 },
  /* 6 */ { q: ['p BH', 's lime gold', 's pink', 's gold'], l: ['tr-1lime-1gold-c-2pink-ml', '3gold-bm'], conf: 90 },
  /* 7 */ { q: ['s BH', 'p', 'g gold', 'p pink M:S'], l: ['bl-2gold-c-tr', 'c-3pink'], conf: 85 },
  /* 8 */ { q: ['p pink', 'g BH', 's lime M:SW', 's gold'], l: ['tm-0pink-ml-2lime-bm', 'mr-3gold-br'], conf: 75 },
  /* 9 */ { q: ['p teal', 'g pink', 'g BH', 'p lime'], l: ['0teal-c-1pink-mr-3lime-br', 'c-3lime'], conf: 75 },
  /* 10 */ { q: ['s lime', 'p lime', 's teal', 's M:SE'], l: ['ml-0lime-c-1lime-mr', 'ml-2teal-c-w3-br'], conf: 85 },
  /* 11 */ { q: ['s M:W', 'g gold', 'g lime', 's BH'], l: ['tr-1gold-c-2lime-bm'], conf: 85 },
  /* 12 */ { q: ['s teal', 'g M:SE', 'p pink', 's lime'], l: ['0teal-c-w1-tr', 'c-2pink-bm', 'c-3lime-br'], conf: 85 },
  /* 13 */ { q: ['s M:NE', 'g teal', 'p lime', 'g pink'], l: ['tl-w0-c', 'tm-1teal-c-2lime-bl', 'c-3pink'], conf: 85 },
  /* 14 */ { q: ['s teal', 's BH', 's lime', 'p pink'], l: ['tl-0teal-c-2lime-bl', '3pink-bm'], conf: 85 },
  /* 15 */ { q: ['s M:SW', 's pink', 'p gold pink', 's BH'], l: ['tr-1pink-c-2pink-2gold-ml'], conf: 80 },
  /* 16 */ { q: ['p pink', 's lime', 's teal gold', 'g BH'], l: ['0pink-ml-2gold', 'tm-w1@110,54-c-2teal', '1lime-c'], conf: 50 },
  /* 17 */ { q: ['g pink', 's pink', 'p M:SE', 's gold'], l: ['0pink-c-3gold-br', 'tr-1pink-mr-3gold-bm'], conf: 75 },
  /* 18 */ { q: ['p lime', 's M:SE', 'g pink', 'p gold'], l: ['0lime-tm', 'ml-2pink-c-3gold-br'], conf: 90 },
  /* 19 */ { q: ['s BH', 'g teal', 'p gold', 's M:NE'], l: ['mr-1teal-c-2gold-bl'], conf: 80 },
  /* 20 */ { q: ['g gold', 's lime', 's gold', 's M:NW'], l: ['tl-0gold-tm-1lime-c-2gold-ml-0gold'], conf: 75 },
  /* 21 */ { q: ['s teal', 's M:E', 'g', 'g BH'], l: ['tm-0teal-ml-bm', '0teal-c-w1-mr'], conf: 80 },
  /* 22 */ { q: ['s BH', 'p teal', 'p gold', 's M:SW'], l: ['tr-1teal-c-2gold-bl', 'mr-w3-bm'], conf: 90 },
  /* 23 */ { q: ['s BH', 'g M:S', 'p gold', 's teal'], l: ['ml-2gold-bm-3teal'], conf: 85 },
  /* 24 */ { q: ['s lime', 'p teal', 's gold', 'g M:NW'], l: ['0lime-c-1teal-mr', 'c-2gold'], conf: 85 },
  /* 25 */ { q: ['s M:NE', 's lime', 'p M:S', 'p BH'], l: ['tl-w0-c-1lime-tr'], conf: 80 },
  /* 26 */ { q: ['s lime', 'p M:SW', 'g', 's BH'], l: ['0lime-tm', 'ml-bm'], conf: 85 },
  /* 27 */ { q: ['p lime', 's gold', 'g teal', 's BH'], l: ['tl-0lime-tm', '0lime-c-2teal-bl', 'tr-1gold-mr'], conf: 85 },
  /* 28 */ { q: ['s teal', 'p BH', 's pink', 's M:NE'], l: ['0teal-tm', 'bl-2pink-c-w3-mr'], conf: 85 },
  /* 29 */ { q: ['s teal', 'g gold', 's lime', 'g M:N'], l: ['0teal-ml-2lime-c-1gold-tr'], conf: 85 },
  /* 30 */ { q: ['s teal', 'g pink', 's lime', 'g M:W'], l: ['tm-0teal-c-1pink-tm', 'c-2lime-bl'], conf: 90 },
  /* 31 */ { q: ['s teal', 'p', 'g pink', 's gold'], l: ['ml-0teal-c-3gold-mr', 'ml-2pink-bl'], conf: 85 },
  /* 32 */ { q: ['s teal', 's gold', 'g pink', 's lime'], l: ['0teal-tm', '1gold-tr', 'ml-2pink-c-3lime-br', '2pink-bm'], conf: 85 },
  /* 33 */ { q: ['p BH', 's teal', 's gold', 'g M:W'], l: ['mr-1teal-c-2gold-bl', '2gold-bm'], conf: 85 },
  /* 34 */ { q: ['g teal', 'p pink', 'p BH', 'g'], l: ['0teal-ml', 'tr-1pink-mr-bm'], conf: 85 },
  /* 35 */ { q: ['g M:SW', 's gold M:S', 's pink', 'g'], l: ['tm-1gold-c-2pink-ml', '2pink-bm'], conf: 70 },
  /* 36 */ { q: ['p pink', 'g lime', 's', 's teal'], l: ['tm-0pink-c-3teal-mr-1lime', 'c-bl'], conf: 80 },
  /* 37 */ { q: ['p pink', 'g M:E', 's lime', 's teal'], l: ['tm-0pink-c-3teal-br', '2lime-bm'], conf: 90 },
  /* 38 */ { q: ['p M:NE', 's lime', 'g gold', 's pink'], l: ['tm-1lime-tr', 'ml-2gold', '3pink-bm'], conf: 85 },
  /* 39 */ { q: ['s pink', 'g M:SE', 's BH', 's teal'], l: ['tl-0pink-c-3teal-br'], conf: 90 },
  /* 40 */ { q: ['s lime', 'p teal pink', 's BH', 's lime'], l: ['tl-0lime-ml', '0lime-c-1teal', 'c-1pink', '3lime-br'], conf: 85 },
  /* 41 */ { q: ['g teal', 's teal M:E', 's M:S', 'p lime'], l: ['tm-0teal-ml', '1teal-mr', '3lime-bm'], conf: 85 },
  /* 42 */ { q: ['g teal', 's', 'g pink', 's lime'], l: ['ml-0teal-c-3lime', 'ml-2pink-c-tr', '2pink-bm'], conf: 85 },
  /* 43 */ { q: ['g BH', 's teal', 's teal M:W', 's gold'], l: ['1teal-c-2teal-ml', 'c-3gold-mr'], conf: 85 },
  /* 44 */ { q: ['s gold', 'g M:SE', 's lime', 's pink'], l: ['tm-0gold-ml', 'tm-w1-mr-3pink', '2lime-bm'], conf: 85 },
  /* 45 */ { q: ['p gold M:W', 's BH', 's M:SW', 's pink'], l: ['0gold-c-3pink-mr', '3pink-bm'], conf: 65 },
  /* 46 */ { q: ['s gold', 'p teal', 's pink lime', 's BH'], l: ['0gold-ml', 'tm-1teal-c-2lime', 'ml-2pink'], conf: 60 },
  /* 47 */ { q: ['p M:E', 's gold', 's teal', 's teal'], l: ['tr-1gold-c-2teal-bl', 'c-3teal'], conf: 85 },
  /* 48 */ { q: ['s M:SW', 'g pink', 'p lime', 's BH'], l: ['tl-w0-c-1pink-mr', '2lime-bm'], conf: 80 },
  /* 49 */ { q: ['s gold', 's teal', 's pink', 'p pink'], l: ['ml-0gold-c-1teal', 'c-3pink-br', 'ml-2pink-bm'], conf: 85 },
  /* 50 */ { q: ['s gold', 's teal', 'g pink', 's lime'], l: ['tm-0gold-c-2pink-bl', 'tm-1teal-mr-3lime-bm', '2pink-bm'], conf: 85 },
  /* 51 */ { q: ['s lime', 'g M:W', 's BH', 's teal'], l: ['0lime-ml', 'mr-3teal-br'], conf: 90 },
  /* 52 */ { q: ['s lime', 's lime', 's gold M:N', 'g teal'], l: ['ml-0lime-tm-1lime-mr-3teal-bm-2gold'], conf: 85 },
  /* 53 */ { q: ['g gold', 's BH', 's gold', 's M:W'], l: ['tm-0gold-ml-2gold-bm-w3-mr'], conf: 85 },
  /* 54 */ { q: ['p pink', 's M:NW', 's pink', 's lime'], l: ['tl-0pink-c-2pink-ml', '3lime-mr'], conf: 90 },
  /* 55 */ { q: ['s M:S', 'g lime', 'g', 'p BH'], l: ['tm-1lime-mr', '1lime-c-bl'], conf: 90 },
  /* 56 */ { q: ['s lime', 'p BH', 'g teal', 's gold'], l: ['0lime-ml', '2teal-bm-3gold-mr'], conf: 90 },
  /* 57 */ { q: ['s pink', 'p lime', 'p gold', 's'], l: ['tm-0pink-ml', 'tr-1lime-c-2gold', 'c-br'], conf: 65 },
  /* 58 */ { q: ['s teal gold', 's pink M:W', 's lime', 's teal'], l: ['0teal-tm', '0gold-c-2lime-bl', 'c-3teal-br', '1pink-mr'], conf: 80 },
  /* 59 */ { q: ['p M:NE', 'g teal', 's pink', 's M:E'], l: ['tm-1teal-mr', '1teal-c-2pink-bl'], conf: 90 },
  /* 60 */ { q: ['s lime', 's gold', 'p pink', 'p teal'], l: ['tl-0lime-ml-2pink-c-1gold', '2pink-bm-3teal-mr'], conf: 85 },
  /* 61 */ { q: ['s lime', 'p BH', 's lime', 's M:SW'], l: ['tm-0lime-ml', 'bl-2lime-bm'], conf: 90 },
  /* 62 */ { q: ['s lime', 'g BH', 's pink', 's gold'], l: ['0lime-c-2pink-bm-3gold-mr', '3gold-br'], conf: 85 },
  /* 63 */ { q: ['s M:N', 'g pink', 'p gold', 'g'], l: ['tm-1pink-tr', '1pink-mr', '1pink-c-2gold-bl'], conf: 85 },
  /* 64 */ { q: ['p pink', 'g M:SE', 'p BH', 's teal'], l: ['0pink-c-3teal-br'], conf: 90 },
];

const CORNER: Record<string, [number, number]> = {
  tl: [0, 0], tm: [100, 0], tr: [200, 0], ml: [0, 100], c: [100, 100], mr: [200, 100], bl: [0, 200], bm: [100, 200], br: [200, 200],
};
const BG = { s: 'space', p: 'nebula-purple', g: 'nebula-green' } as const;

function parseQuad(spec: string): Quadrant {
  const [bg, ...items] = spec.split(' ');
  const stars: Star[] = [];
  const q = quad({ background: BG[bg as keyof typeof BG] });
  for (const it of items) {
    if (it === 'BH') q.blackHole = true;
    else if (it.startsWith('M:')) q.meteoroid = it.slice(2) as Dir;
    else stars.push({ type: it, x: 50, y: 50 });
  }
  q.stars = stars as Quadrant['stars'];
  return q;
}

function parseNode(t: string, qs: Quadrant[]): Endpoint {
  if (CORNER[t]) return { x: CORNER[t][0], y: CORNER[t][1] };
  if (t[0] === 'w') {
    const [qn, at] = t.slice(1).split('@');
    const q = Number(qn) as 0 | 1 | 2 | 3;
    return at ? { q, wp: 1, at: at.split(',').map(Number) as [number, number] } : { q, wp: 1 };
  }
  // <q><type>, optional #n picks the nth star of that type
  const q = Number(t[0]) as 0 | 1 | 2 | 3;
  const [type, nth] = t.slice(1).split('#');
  const idx = qs[q].stars.map((s, i) => (s.type === type ? i : -1)).filter((i) => i >= 0)[Number(nth ?? 0)];
  if (idx === undefined) throw new Error(`bad node ${t}`);
  return { q, star: idx };
}

export const build = (s: Spec, id: number): Card => {
  const quadrants = s.q.map(parseQuad) as Card['quadrants'];
  const lines: Segment[] = s.l.flatMap((chain) => {
    const nodes = chain.split('-').map((t) => parseNode(t, quadrants));
    return nodes.slice(1).map((b, i) => ({ a: nodes[i], b }));
  });
  return { id, quadrants, lines };
};

// Sort key: black holes, then total stars, constellation lines, nebulas, meteoroids (fewest first). Ids keep transcription order.
const sortKey = (c: Card) => {
  const sum = (f: (q: Card['quadrants'][number]) => number) => c.quadrants.reduce((n, q) => n + f(q), 0);
  return [sum((q) => (q.blackHole ? 1 : 0)), sum((q) => q.stars.length), c.lines?.length ?? 0, sum((q) => (q.background?.startsWith('nebula') ? 1 : 0)), sum((q) => (q.meteoroid ? 1 : 0))];
};
export const GAME_CARDS: { card: Card; conf: number }[] = RAW.map((s, i) => ({ card: build(s, i + 1), conf: s.conf })).sort((a, b) => {
  const [ka, kb] = [sortKey(a.card), sortKey(b.card)];
  return ka.reduce((d, v, i) => d || v - kb[i], 0);
});

const starCount = (c: Card) => c.quadrants.reduce((n, q) => n + q.stars.length, 0);
const MAX_LINES = Math.max(...GAME_CARDS.map((g) => g.card.lines?.length ?? 0));
const MAX_STARS = Math.max(...GAME_CARDS.map((g) => starCount(g.card)));

// Legal but unlike any game card: one message per reason (empty when the card looks like a game card).
export function cardWarnings(c: Card): string[] {
  const out: string[] = [];
  const count = (f: (q: Quadrant) => number) => c.quadrants.reduce((n, q) => n + f(q), 0);
  const stars = STAR_TYPES.map((t) => count((q) => q.stars.filter((s) => s.type === t).length));
  if (count((q) => (q.blackHole ? 1 : 0)) >= 2) out.push('2+ black holes');
  for (const color of ['purple', 'green']) if (count((q) => (q.background === `nebula-${color}` ? 1 : 0)) >= 3) out.push(`3+ ${color} nebulas`);
  STAR_TYPES.forEach((t, i) => stars[i] >= 3 && out.push(`3+ ${t} stars`));
  if (stars.filter((n) => n === 2).length >= 2) out.push('two pairs of same-color stars');
  if (starCount(c) === 0) out.push('no stars');
  if (count((q) => (q.meteoroid ? 1 : 0)) >= 3) out.push('3+ meteoroids');
  if ((c.lines?.length ?? 0) > MAX_LINES) out.push(`more than ${MAX_LINES} constellation lines`);
  if (starCount(c) > MAX_STARS) out.push(`more than ${MAX_STARS} stars`);
  return out;
}
