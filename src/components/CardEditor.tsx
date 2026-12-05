import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { DragEvent, PointerEvent, ReactNode } from 'react';
import { CardSvg } from './CardSvg';
import { ControlsPanel, KeyboardIcon, TourIcon } from './ControlsPanel';
import { ROTATE_CURSOR } from './cursors';
import { Tour } from './Tour';
import type { TourStep } from './Tour';
import { autoPlaceStars } from '../logic/layout';
import {
  addItem,
  checkAdd,
  planLine,
  eraseElement,
  removeLine,
  moveElement,
  overwrites,
  sameEndpoint as sameEp,
  setDirection,
} from '../logic/editing';
import type { EditEl, PaletteItem } from '../logic/editing';
import { METEOROID_ANGLE, Q_ORIGIN, resolveEndpoint, rotateCard, turnDir } from '../logic/geometry';
import type { P } from '../logic/geometry';
import { STAR_TYPES } from '../logic/types';
import type { Card, Dir, Endpoint, Segment } from '../logic/types';

const DIRS: Dir[] = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const DIR_AT = Object.fromEntries(DIRS.map((d) => [METEOROID_ANGLE[d], d])) as Record<number, Dir>;
// Meteoroids ring a square, each direction away from the (empty) center.
const GRID: (Dir | null)[] = ['NW', 'N', 'NE', 'W', null, 'E', 'SW', 'S', 'SE'];
const CORNERS: Endpoint[] = [0, 100, 200].flatMap((y) => [0, 100, 200].map((x) => ({ x, y })));
const SIZE = 320; // card size on wide screens; narrower screens shrink it to fit
const WIDE_SIZE = 440; // card size on very wide windows (palette grows too, see .palette in index.css)
const HANDLE_R = 46; // rotate handle distance from the quadrant center
const OK = 'rgba(60,200,110,0.28)';
const WARN = 'rgba(240,170,40,0.38)';
const BAD = 'rgba(230,70,70,0.32)';

type Drag = { mode: 'move'; el: EditEl; from: P; moved: boolean; dup: boolean } | { mode: 'rotate'; qi: number };


// Guided tour of every control, in the order a new user meets them.
const TOUR: TourStep[] = [
  { target: 'stars', title: 'Palette', text: 'Drag a star, nebula or black hole onto a quadrant. Or click it (or press its number, 1–7), then click a quadrant. Esc drops it.' },
  { target: 'meteors', title: 'Meteoroids', text: 'Drag a meteoroid onto a quadrant; each tile is one of the 8 directions it can fly.' },
  { target: 'supermassive', title: 'Supermassive black hole', text: 'Drag this tile (or press 8) onto the card to turn the whole card into a supermassive black hole. It replaces everything on the card.' },
  { target: 'card', title: 'Move and select', text: 'Drag anything on the card to another quadrant. Shift+drag duplicates it. Click it to select it, click again to deselect. Arrow keys move the selection between quadrants. Right-click a quadrant for a menu of items that fit there.' },
  { target: 'card', title: 'Erase', text: 'Drag an object or line off the card, or click the red × beside the selection, or press Delete.' },
  { target: 'card', title: 'Constellation lines', text: 'Corner dots appear as the pointer comes near. Drag from a corner to another corner or a star in the same quadrant to draw a line. Click a line to select it.' },
  { target: 'card', title: 'Rotate', text: 'Drag the white handle on a meteoroid (or scroll over it) to turn it. Drag just outside the card edge, or press R / Shift+R, to rotate the whole card.' },
  { target: 'tools', title: 'Random, rotate and clear', text: 'Make a random card, rotate the card a quarter turn, or clear the card to start from scratch.' },
  { target: 'help', title: 'Keyboard shortcuts', text: 'Every shortcut is listed here. Run this tour again with the ? button.' },
];

const CONTROLS: [string, string][] = [
  ['Drag from palette', 'Place an item in a quadrant (or click it, then click a quadrant)'],
  ['Right-click quadrant', 'Menu of items that fit there'],
  ['Click item or line', 'Select it (click again to deselect)'],
  ['× on the selection', 'Erase it'],
  ['Drag a line off the card', 'Erase it'],
  ['Delete / Backspace', 'Erase the selection'],
  ['Arrow keys', 'Move the selection to the next quadrant'],
  ['Drag item', 'Move it to another quadrant; drop off the card to erase'],
  ['Shift+drag item', 'Duplicate it into another quadrant'],
  ['1–8', 'Pick a palette item: 1–4 stars, 5–6 nebulas, 7 black hole, 8 supermassive black hole (Esc drops it)'],
  ['Drag big black hole tile', 'Make the card a supermassive black hole (replaces everything)'],
  ['Drag from a corner', 'Draw a line to a corner or star in the same quadrant'],
  ['Drag meteoroid handle', 'Turn the meteoroid'],
  ['Scroll on meteoroid', 'Turn it 45°'],
  ['Drag corner dot / outside card', 'Rotate the card'],
  ['R / Shift+R', 'Rotate the card clockwise / counter-clockwise'],
  ['Esc', 'Cancel line, drop palette item, clear selection'],
];

// Palette items other than meteoroids, in key order 1-7 (the order they appear in the palette).
const ITEMS: PaletteItem[] = [
  ...STAR_TYPES.map((type) => ({ kind: 'star', type }) as PaletteItem),
  { kind: 'nebula', color: 'purple' },
  { kind: 'nebula', color: 'green' },
  { kind: 'blackhole' },
];
const FAR: P = [-999, -999]; // cursor position when the pointer is off the editor
// Touch screens have no hover, so handles that fade in near the pointer stay visible there.
const TOUCH = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
// Below this width card, palette and deck sidebar do not fit side by side (card would drop under ~310px): stacked layout. Keep in sync with index.css (.pal-groups media query).
const NARROW = 900;
// From here up to NARROW (tablet, landscape phone): smaller card and palette side by side. Keep in sync with index.css.
const MID = 620;
const PAD = 30; // px around the card, so rotate dots and the rotate zone stay clear of the layout
const STATUS_ROOM = 132; // px kept under the card for the validity line, stats and hint (they may grow; the card does not jump)

const itemOf = (c: Card, el: EditEl): PaletteItem => {
  const q = c.quadrants[el.q];
  if (el.kind === 'star') return { kind: 'star', type: q.stars[el.i].type };
  if (el.kind === 'meteor') return { kind: 'meteor', dir: q.meteoroid! };
  if (el.kind === 'blackhole') return { kind: 'blackhole' };
  return { kind: 'nebula', color: q.background === 'nebula-green' ? 'green' : 'purple' };
};
const exists = (c: Card, el: EditEl | null): el is EditEl => {
  if (!el) return false;
  const q = c.quadrants[el.q];
  if (el.kind === 'star') return !!q.stars[el.i];
  if (el.kind === 'meteor') return !!q.meteoroid;
  if (el.kind === 'blackhole') return !!q.blackHole;
  return q.background !== 'space';
};
// Quadrant reached by an arrow key, or null at the card edge (quadrants: 0 TL, 1 TR, 2 BL, 3 BR).
const STEP: Record<string, (q: number) => number | null> = {
  ArrowLeft: (q) => (q & 1 ? q - 1 : null),
  ArrowRight: (q) => (q & 1 ? null : q + 1),
  ArrowUp: (q) => (q >= 2 ? q - 2 : null),
  ArrowDown: (q) => (q < 2 ? q + 2 : null),
};

const quadAt = (p: P) => (p[0] >= 100 ? 1 : 0) + (p[1] >= 100 ? 2 : 0);
const offCard = (p: P) => p[0] < 0 || p[0] > 200 || p[1] < 0 || p[1] > 200;
const sameItem = (a: PaletteItem | null, b: PaletteItem) => !!a && JSON.stringify(a) === JSON.stringify(b);

function PaletteIcon({ item }: { item: PaletteItem }) {
  return (
    <svg viewBox="0 0 100 100" width="34" height="34" aria-hidden>
      {item.kind === 'star' && <use href={`#os-star-${item.type}`} />}
      {item.kind === 'meteor' && (
        <g transform={`rotate(${METEOROID_ANGLE[item.dir]} 50 50)`}>
          <use href="#os-met" width="100" height="100" />
        </g>
      )}
      {item.kind === 'blackhole' && <use href="#os-bh" width="100" height="100" />}
      {item.kind === 'nebula' && <rect x="8" y="8" width="84" height="84" rx="22" fill={`url(#os-neb-${item.color})`} />}
    </svg>
  );
}

// Selection / hover ring around an element on the card.
function Outline({ el, card, color, dash }: { el: EditEl; card: Card; color: string; dash?: string }) {
  const [ox, oy] = Q_ORIGIN[el.q];
  const common = { fill: 'none', stroke: color, strokeWidth: 1.6, strokeDasharray: dash, pointerEvents: 'none' as const };
  if (el.kind === 'nebula') return <rect x={ox + 3} y={oy + 3} width="94" height="94" rx="20" {...common} />;
  if (el.kind === 'star') {
    const s = card.quadrants[el.q].stars[el.i];
    return s ? <circle cx={ox + s.x} cy={oy + s.y} r="16" {...common} /> : null;
  }
  return <circle cx={ox + 50} cy={oy + 50} r={el.kind === 'blackhole' ? 40 : HANDLE_R} {...common} />;
}

const KeyBadge = ({ item }: { item: PaletteItem }) => {
  const n = ITEMS.findIndex((it) => sameItem(it, item)) + 1;
  return n ? <span className="key-badge">{n}</span> : null;
};

function label(item: PaletteItem): string {
  if (item.kind === 'star') return `${item.type} star`;
  if (item.kind === 'meteor') return `meteoroid direction ${item.dir}`;
  if (item.kind === 'blackhole') return 'black hole (overwrites stars and meteoroids)';
  return `${item.color} nebula`;
}

// No tool modes: palette drags place, card drags move (off the card erases), corners draw lines,
// meteoroid handles rotate, the band outside the card turns it.
export function CardEditor({
  card,
  laidOut,
  shown,
  setCard,
  supermassive,
  onSupermassive,
  smRot = 0,
  onTurn,
  extra,
  deck,
  hl = null,
  tools,
}: {
  card: Card; // stored card
  laidOut: Card; // stored card with star positions resolved (used for hit areas and line checks)
  shown: Card; // what is drawn (line visibility depends on hover)
  setCard: (c: Card) => void;
  supermassive: boolean;
  onSupermassive?: () => void; // replace the whole card with a supermassive black hole
  smRot?: number;
  onTurn?: (n: number) => void; // whole card turned n quarter turns clockwise
  extra?: ReactNode; // controls the page wants placed under the card
  deck?: (sidebar: boolean) => ReactNode; // wide: right sidebar (grid); narrow: under everything (row)
  hl?: number | null; // quadrant to outline (hovered problem)
  tools?: (turn: (n: 1 | 3) => void) => ReactNode; // buttons the page wants in the tool row; `turn` rotates with the spin
}) {
  const overlay = useRef<SVGSVGElement>(null);
  const cardBox = useRef<HTMLDivElement>(null);
  // Narrow (phone): card fills the width.
  const fit = () =>
    window.innerWidth < NARROW
      ? Math.min(window.innerWidth - 32 - 2 * 14, 560) // 14px per side keeps the corner rotate dots on screen; capped so tablet-width windows keep the card on screen
      : Math.max(200, Math.min(window.innerWidth >= 1100 ? WIDE_SIZE : SIZE, window.innerWidth - 2 * PAD - 40));
  const [size, setSize] = useState(fit);
  const band = (14 * 200) / size; // rotate band outside the card: 14px at any card size, so it stays off nearby buttons
  // Too narrow for columns: tools, card, palette groups, deck stack.
  const isNarrow = () => window.innerWidth < NARROW;
  const [narrow, setNarrow] = useState(isNarrow);
  const isMid = () => window.innerWidth >= MID && window.innerWidth < NARROW;
  const [mid, setMid] = useState(isMid);
  const phone = narrow && !mid;
  useEffect(() => {
    const onResize = () => {
      if (isNarrow() && !isMid()) setSize(fit()); // wide and mid: sized from the card column below
      setNarrow(isNarrow());
      setMid(isMid());
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  // Wide: card as big as its column allows and short enough to fit on screen; deck sidebar as tall as the screen allows.
  const colRef = useRef<HTMLDivElement>(null);
  const [deckMax, setDeckMax] = useState(400);
  useLayoutEffect(() => {
    const col = colRef.current;
    if (phone || !col) return;
    const measure = () => {
      // mid: card fits beside the palette and within the screen height (landscape phone)
      if (mid) return setSize(Math.max(180, Math.floor(Math.min(col.clientWidth - 2 * PAD, window.innerHeight - 24))));
      const top = col.getBoundingClientRect().top + window.scrollY;
      const room = window.innerHeight - top - STATUS_ROOM;
      setSize(Math.max(260, Math.floor(Math.min(col.clientWidth - 2 * PAD, room))));
      setDeckMax(Math.max(240, window.innerHeight - top - 16));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(col);
    window.addEventListener('resize', measure); // a height-only resize does not change the column
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [phone, mid]);
  const [armed, setArmed] = useState<PaletteItem | null>(null); // click-to-place fallback for touch
  const [dragItem, setDragItem] = useState<PaletteItem | null>(null); // HTML5 drag from the palette
  const [drag, setDrag] = useState<Drag | null>(null); // pointer drag of something already on the card
  const [over, setOver] = useState<number | null>(null);
  const [start, setStartRaw] = useState<Endpoint | null>(null);
  const [hoverEp, setHoverEp] = useState<Endpoint | null>(null);
  const [cursor, setCursor] = useState<P>(FAR);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const drawFrom = useRef<Endpoint | null>(null); // set synchronously so a fast press-release still completes
  const setStart = setStartRaw;
  // Whole-card rotation from a corner handle, as in the solver: snaps per 90°, ghost follows the cursor.
  const turning = useRef<{ cx: number; cy: number; a0: number; card0: Card; n: number } | null>(null);
  const [turnDeg, setTurnDeg] = useState<number | null>(null);
  const [ghost, setGhost] = useState<Card | null>(null); // card as it was when the turn began
  const [selRaw, setSel] = useState<EditEl | null>(null);
  const [hovRaw, setHov] = useState<EditEl | null>(null);
  const sel = exists(card, selRaw) ? selRaw : null;
  // Line selection keeps the segment object, so it lapses on its own once the lines change.
  const [lineSelRaw, setLineSel] = useState<Segment | null>(null);
  const [lineHovRaw, setLineHov] = useState<Segment | null>(null);
  const [lineDrag, setLineDrag] = useState<{ i: number; from: P } | null>(null); // line being dragged (off the card erases it)
  const lineIdx = (l: Segment | null) => (l ? (card.lines ?? []).indexOf(l) : -1);
  const lineSel = lineIdx(lineSelRaw) >= 0 ? lineSelRaw : null;
  const lineHov = lineIdx(lineHovRaw) >= 0 ? lineHovRaw : null;
  // A hovered or selected line wins: no object outline at the same time.
  const hov = !lineHov && !lineSel && exists(card, hovRaw) ? hovRaw : null;
  // A detour's two halves act as one line.
  const lineGroup = (l: Segment): Segment[] => {
    const wp = [l.a, l.b].find((e) => 'wp' in e);
    return wp && 'wp' in wp
      ? (card.lines ?? []).filter((m) => [m.a, m.b].some((e) => 'wp' in e && e.q === wp.q && e.wp === wp.wp))
      : [l];
  };
  const [menu, setMenu] = useState<{ qi: number; p: P } | null>(null);
  const [help, setHelp] = useState(false);
  // The tour opens once on a first visit; storage can be blocked, so guard it.
  const [tour, setTour] = useState(() => {
    try {
      return !localStorage.getItem('os-tour-seen');
    } catch {
      return false;
    }
  });
  const endTour = () => {
    setTour(false);
    try {
      localStorage.setItem('os-tour-seen', '1');
    } catch {
      /* ignore */
    }
  };
  const [smPick, setSmPick] = useState<'drag' | 'armed' | null>(null); // supermassive tile being placed

  // Quarter turn (n = 1 clockwise, 3 counter-clockwise) with a quick spin from the old orientation.
  const turn = (n: 1 | 3) => {
    setCard(rotateCard(card, n));
    onTurn?.(n);
    cardBox.current?.animate([{ transform: `rotate(${n === 3 ? 90 : -90}deg)` }, { transform: 'rotate(0deg)' }], { duration: 160, easing: 'ease-out' });
  };

  // Re-subscribed every render so handlers always see the current card and options.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === 'r' || e.key === 'R') turn(e.shiftKey ? 3 : 1);
      else if (e.key === 'Escape') {
        setHelp(false);
        setStartRaw(null);
        drawFrom.current = null;
        setArmed(null);
        setSmPick(null);
        setSel(null);
        setLineSel(null);
        setMenu(null);
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && lineSel) {
        setCard(removeLine(card, lineIdx(lineSel)));
        setLineSel(null);
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && sel) {
        setCard(eraseElement(card, sel));
        setSel(null);
      } else if (sel && STEP[e.key]) {
        e.preventDefault();
        const to = STEP[e.key](sel.q);
        if (to === null) return;
        const r = moveElement(card, sel, to);
        if (typeof r === 'string') return setMsg({ ok: false, text: r });
        setCard(r);
        setSel(sel.kind === 'star' ? { ...sel, q: to, i: r.quadrants[to].stars.length - 1 } : { ...sel, q: to });
      } else if (e.key >= '1' && e.key <= '7') {
        setArmed(ITEMS[Number(e.key) - 1]);
        setSmPick(null);
      } else if (e.key === '8') {
        setArmed(null);
        setSmPick('armed');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  // Native wheel listener: React's is passive, so it cannot stop the page from scrolling.
  useEffect(() => {
    const svg = overlay.current;
    if (!svg) return;
    const onWheel = (e: WheelEvent) => {
      const p = pos(e);
      const qi = quadAt(p);
      const m = card.quadrants[qi].meteoroid;
      if (offCard(p) || !m || Math.hypot(p[0] - Q_ORIGIN[qi][0] - 50, p[1] - Q_ORIGIN[qi][1] - 50) > 30) return;
      e.preventDefault();
      setCard(setDirection(card, qi, turnDir(m, e.deltaY > 0 ? 1 : -1)));
    };
    svg.addEventListener('wheel', onWheel, { passive: false });
    return () => svg.removeEventListener('wheel', onWheel);
  });

  function pos(e: { clientX: number; clientY: number }): P {
    const r = overlay.current!.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * 200, ((e.clientY - r.top) / r.height) * 200];
  }
  const point = (ep: Endpoint): P | null => resolveEndpoint(laidOut, ep)?.p ?? null;
  // Corner or star near p (pointer capture suppresses hover events, so hit-test by distance).
  const endpointAt = (p: P): Endpoint | null => {
    for (const c of CORNERS) if (Math.hypot(p[0] - (c as { x: number }).x, p[1] - (c as { y: number }).y) <= 9) return c;
    for (const [qi, q] of laidOut.quadrants.entries())
      for (const [si, s] of q.stars.entries())
        if (Math.hypot(p[0] - Q_ORIGIN[qi][0] - s.x, p[1] - Q_ORIGIN[qi][1] - s.y) <= 16)
          return { q: qi as 0 | 1 | 2 | 3, star: si };
    return null;
  };
  const ok = (text: string) => setMsg({ ok: true, text });
  const bad = (text: string) => setMsg({ ok: false, text });

  const preview = dragItem ?? armed;
  const interactive = !dragItem && !armed && !smPick;

  const tryAdd = (item: PaletteItem, qi: number, p: P) => {
    const err = checkAdd(card, item, qi);
    if (err) return bad(err);
    const lost = overwrites(card, item, qi);
    const clamp = (v: number) => Math.max(15, Math.min(85, v));
    setCard(addItem(card, item, qi, clamp(p[0] - Q_ORIGIN[qi][0]), clamp(p[1] - Q_ORIGIN[qi][1])));
    setMsg(lost ? { ok: false, text: `Overwrote ${lost}.` } : null);
  };

  // Stars were laid out before this line existed: if it fails, re-lay them around it and retry.
  const plan = (seg: Segment) => {
    const parts = planLine(laidOut, seg);
    if (typeof parts !== 'string') return parts;
    const relaid = autoPlaceStars({ ...card, lines: [...(card.lines ?? []), seg] });
    const again = planLine({ ...relaid, lines: card.lines }, seg);
    return typeof again === 'string' ? parts : again;
  };

  const pickEnd = (ep: Endpoint, from: Endpoint | null = start) => {
    const start = from;
    if (!start) {
      setStart(ep);
      return ok('Now click the other end (a corner or a star in the same quadrant). Esc cancels.');
    }
    setStart(null);
    setMsg(null);
    if (sameEp(start, ep)) return;
    const parts = plan({ a: start, b: ep });
    if (typeof parts === 'string') return bad(parts);
    setCard({ ...card, lines: [...(card.lines ?? []), ...parts] });
  };

  const paletteProps = (item: PaletteItem) => ({
    draggable: true,
    title: label(item),
    className: sameItem(armed, item) ? 'armed' : '',
    onDragStart: (e: DragEvent) => {
      e.dataTransfer.setData('text/plain', 'os-item'); // Firefox needs data to start a drag
      setDragItem(item);
    },
    onDragEnd: () => {
      setDragItem(null);
      setOver(null);
    },
    onClick: () => {
      setArmed(sameItem(armed, item) ? null : item);
      setSmPick(null); // one palette pick at a time
    },
  });

  // Pointer drags of things already on the card (HTML5 drag does not work on SVG shapes).
  const startMove = (el: EditEl) =>
    interactive && !start
      ? (e: PointerEvent) => {
          overlay.current!.setPointerCapture(e.pointerId);
          setDrag({ mode: 'move', el, from: pos(e), moved: false, dup: e.shiftKey });
        }
      : undefined;
  const startRotate = (qi: number) => (e: PointerEvent) => {
    overlay.current!.setPointerCapture(e.pointerId);
    setDrag({ mode: 'rotate', qi });
  };
  const startTurn = (e: PointerEvent) => {
    e.stopPropagation();
    overlay.current!.setPointerCapture(e.pointerId);
    const r = overlay.current!.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    turning.current = { cx, cy, a0: Math.atan2(e.clientY - cy, e.clientX - cx), card0: card, n: 0 };
    setTurnDeg(0);
    setGhost(shown);
  };
  const onMove = (e: PointerEvent) => {
    const t = turning.current;
    if (t) {
      const deg = ((Math.atan2(e.clientY - t.cy, e.clientX - t.cx) - t.a0) * 180) / Math.PI;
      setTurnDeg(deg);
      const n = ((Math.round(deg / 90) % 4) + 4) % 4;
      if (n !== t.n) {
        const k = (n - t.n + 4) % 4;
        onTurn?.(k);
        t.n = n;
        setCard(n ? rotateCard(t.card0, n) : t.card0);
        // same quick spin as a button turn, so the snap previews the new orientation
        cardBox.current?.animate([{ transform: `rotate(${k === 3 ? 90 : k === 1 ? -90 : -180}deg)` }, { transform: 'rotate(0deg)' }], { duration: 160, easing: 'ease-out' });
      }
      return;
    }
    const p = pos(e);
    setCursor(p);
    if (start) setHoverEp(endpointAt(p));
    if (drag?.mode === 'move' && !drag.moved && Math.hypot(p[0] - drag.from[0], p[1] - drag.from[1]) > 4)
      setDrag({ ...drag, moved: true });
    if (drag?.mode === 'rotate') {
      // Free rotation like a design tool, snapped to the 8 directions meteoroids can have.
      const [ox, oy] = Q_ORIGIN[drag.qi];
      const deg = (Math.atan2(p[1] - (oy + 50), p[0] - (ox + 50)) * 180) / Math.PI;
      const dir = DIR_AT[(((Math.round(deg / 45) * 45) % 360) + 360) % 360];
      if (dir !== card.quadrants[drag.qi].meteoroid) setCard(setDirection(card, drag.qi, dir));
    }
  };
  const onUp = (e: PointerEvent) => {
    if (lineDrag !== null) {
      if (offCard(pos(e))) setCard(removeLine(card, lineDrag.i));
      setLineDrag(null);
      return;
    }
    if (turning.current) {
      turning.current = null;
      setTurnDeg(null);
      return;
    }
    const from = drawFrom.current;
    if (from) {
      drawFrom.current = null;
      const end = endpointAt(pos(e));
      if (end && !sameEp(end, from)) pickEnd(end, from);
      else if (!end) {
        setStart(null);
        setMsg(null);
      } // released on its own corner: click mode, click the other end
    }
    if (drag?.mode === 'move' && !drag.moved) {
      // Clicking the selected object again deselects it.
      setSel(sel && JSON.stringify(sel) === JSON.stringify(drag.el) ? null : drag.el);
      setLineSel(null);
    }
    if (drag?.mode === 'move' && drag.moved) {
      const p = pos(e);
      setMsg(null);
      if (offCard(p)) {
        setCard(eraseElement(card, drag.el));
      } else if (drag.dup) {
        if (quadAt(p) !== drag.el.q || drag.el.kind === 'star') tryAdd(itemOf(card, drag.el), quadAt(p), p);
      } else {
        const r = moveElement(card, drag.el, quadAt(p));
        if (typeof r === 'string') bad(r);
        else if (r !== card) setCard(r);
      }
    }
    setDrag(null);
  };

  // Dots show only while the pointer is close (CSS .fade animates the change).
  const nearCursor = (p: P) => TOUCH || Math.hypot(cursor[0] - p[0], cursor[1] - p[1]) < 32;
  const startPt = start ? point(start) : null;
  const rubberEnd: P = start && hoverEp ? (point(hoverEp) ?? cursor) : cursor;
  const rubberErr = start && hoverEp && !sameEp(start, hoverEp) ? (() => { const r = plan({ a: start, b: hoverEp }); return typeof r === 'string' ? r : null; })() : null;
  const moving = drag?.mode === 'move' && drag.moved ? drag : null;
  const erasing = (moving || lineDrag !== null) && offCard(cursor);

  const cardEl = (
      <div ref={cardBox} data-tour="card" style={{ position: 'relative', width: size, height: size }}>
        <CardSvg card={shown} size={size} supermassive={supermassive} smRot={smRot} />
        {turnDeg !== null && ghost && (
          <div style={{ position: 'absolute', inset: 0, transform: `rotate(${turnDeg}deg)`, opacity: 0.5, pointerEvents: 'none' }}>
            <CardSvg card={ghost} size={size} supermassive={supermassive} smRot={smRot} />
          </div>
        )}
        <svg
          ref={overlay}
          viewBox="0 0 200 200"
          width={size}
          height={size}
          style={{ position: 'absolute', inset: 0, touchAction: 'none', overflow: 'visible' }}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerDownCapture={() => setMenu(null)}
          onContextMenu={(e) => {
            e.preventDefault();
            const p = pos(e);
            if (!offCard(p)) setMenu({ qi: quadAt(p), p });
          }}
          onPointerLeave={() => {
            setHov(null);
            setCursor(FAR);
          }}
        >
          {!start && (
            <path
              d={`M${-band} ${-band}H${200 + band}V${200 + band}H${-band}ZM0 0V200H200V0Z`}
              fillRule="evenodd"
              fill="transparent"
              style={{ cursor: ROTATE_CURSOR }}
              onPointerDown={startTurn}
            />
          )}
          {hl !== null && (
            <rect x={Q_ORIGIN[hl][0] + 1.5} y={Q_ORIGIN[hl][1] + 1.5} width={97} height={97} rx={4} fill="none" stroke="#ffe066" strokeWidth={3} pointerEvents="none" />
          )}
          {Q_ORIGIN.map(([ox, oy], qi) => {
            let fill = 'transparent';
            if (smPick && over !== null) {
              fill = WARN; // replaces everything on the card
            } else if (preview && over === qi) {
              fill = checkAdd(card, preview, qi) ? BAD : overwrites(card, preview, qi) ? WARN : OK;
            } else if (moving && !erasing && quadAt(cursor) === qi && qi !== moving.el.q) {
              fill = typeof moveElement(card, moving.el, qi) === 'string' ? BAD : OK;
            }
            return (
              <rect
                key={qi}
                x={ox}
                y={oy}
                width="100"
                height="100"
                fill={fill}
                onDragOver={(e) => {
                  if (!dragItem && smPick !== 'drag') return;
                  e.preventDefault();
                  setOver(qi);
                }}
                onDragLeave={() => setOver(null)}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragItem) tryAdd(dragItem, qi, pos(e));
                  if (smPick === 'drag') onSupermassive?.();
                  setSmPick(null);
                  setDragItem(null);
                  setOver(null);
                }}
                onMouseEnter={() => (armed || smPick) && setOver(qi)}
                onMouseLeave={() => setOver(null)}
                onClick={(e) => {
                  if (armed) tryAdd(armed, qi, pos(e));
                  else if (smPick) {
                    onSupermassive?.();
                    setSmPick(null);
                  } else if (start) {
                    setStart(null);
                    setMsg(null);
                  } else if (card.quadrants[qi].background === 'space') {
                    setSel(null);
                    setLineSel(null);
                  }
                }}
                onPointerEnter={() => card.quadrants[qi].background !== 'space' && setHov({ kind: 'nebula', q: qi })}
                onPointerDown={card.quadrants[qi].background !== 'space' ? startMove({ kind: 'nebula', q: qi }) : undefined}
              />
            );
          })}

          {/* constellation lines: wide invisible hit strokes, click to select (or erase in the erase tool) */}
          {interactive && !start &&
            (laidOut.lines ?? []).map((l, i) => {
              const a = point(l.a);
              const b = point(l.b);
              const stored = (card.lines ?? [])[i];
              if (!a || !b || !stored) return null;
              return (
                <line
                  key={`l${i}`}
                  x1={a[0]}
                  y1={a[1]}
                  x2={b[0]}
                  y2={b[1]}
                  stroke="transparent"
                  strokeWidth="9"
                  style={{ cursor: 'pointer' }}
                  onPointerEnter={() => {
                    setLineHov(stored);
                    setSel(null);
                  }}
                  onPointerLeave={() => setLineHov(null)}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setLineSel(stored);
                    setSel(null);
                    // Dragging it off the card erases it (see onUp).
                    overlay.current?.setPointerCapture(e.pointerId);
                    setLineDrag({ i, from: pos(e) });
                  }}
                />
              );
            })}
          {[lineHov && lineHov !== lineSel ? ([lineHov, '#fff', 4.5] as const) : null, lineSel ? ([lineSel, '#5aff9a', 2.6] as const) : null].map(
            (o) =>
              o &&
              lineGroup(o[0]).map((m, j) => {
                const a = point(m.a);
                const b = point(m.b);
                return a && b ? (
                  <line key={`${o[1]}${j}`} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={o[1]} strokeWidth={o[2]} strokeLinecap="round" pointerEvents="none" />
                ) : null;
              }),
          )}

          {interactive &&
            laidOut.quadrants.map((q, qi) =>
              q.blackHole ? (
                <circle
                  key={`b${qi}`}
                  cx={Q_ORIGIN[qi][0] + 50}
                  cy={Q_ORIGIN[qi][1] + 50}
                  r="38"
                  fill="transparent"
                  style={{ cursor: 'grab' }}
                  onPointerEnter={() => setHov({ kind: 'blackhole', q: qi })}
                  onPointerDown={startMove({ kind: 'blackhole', q: qi })}
                />
              ) : null,
            )}

          {interactive &&
            laidOut.quadrants.map((q, qi) =>
              q.meteoroid ? (
                <circle
                  key={`m${qi}`}
                  cx={Q_ORIGIN[qi][0] + 50}
                  cy={Q_ORIGIN[qi][1] + 50}
                  r="26"
                  fill="transparent"
                  style={{ cursor: 'grab' }}
                  onPointerEnter={() => setHov({ kind: 'meteor', q: qi })}
                  onPointerDown={startMove({ kind: 'meteor', q: qi })}
                />
              ) : null,
            )}

          {interactive &&
            laidOut.quadrants.flatMap((q, qi) =>
              q.stars.map((s, si) => {
                const ep: Endpoint = { q: qi as 0 | 1 | 2 | 3, star: si };
                return (
                  <circle
                    key={`s${qi}-${si}`}
                    cx={Q_ORIGIN[qi][0] + s.x}
                    cy={Q_ORIGIN[qi][1] + s.y}
                    r="16"
                    fill="transparent"
                    style={{ cursor: start ? 'pointer' : 'grab' }}
                    onPointerDown={startMove({ kind: 'star', q: qi, i: si })}
                    onMouseEnter={() => {
                      setHoverEp(ep);
                      setHov({ kind: 'star', q: qi, i: si });
                    }}
                    onMouseLeave={() => setHoverEp(null)}
                    onClick={() => start && pickEnd(ep)}
                  />
                );
              }),
            )}

          {[hov && !moving && !sel ? ([hov, 'rgba(255,255,255,0.7)', '3 2'] as const) : null, sel ? ([sel, '#5aff9a', undefined] as const) : null].map(
            (o) => o && <Outline key={o[1]} el={o[0]} card={laidOut} color={o[1]} dash={o[2]} />,
          )}
          {/* small × beside the selection: click to erase it (touch has no Delete key) */}
          {interactive && !moving && (sel || lineSel) && (() => {
            let at: P | null = null;
            if (sel) {
              const [ox, oy] = Q_ORIGIN[sel.q];
              const st = sel.kind === 'star' ? laidOut.quadrants[sel.q].stars[sel.i] : null;
              at = st ? [ox + st.x + 11, oy + st.y - 11] : [ox + 90, oy + 10];
            } else if (lineSel) {
              const g = lineGroup(lineSel)[0];
              const a = point(g.a);
              const b = point(g.b);
              if (a && b) at = [(a[0] + b[0]) / 2 + 8, (a[1] + b[1]) / 2 - 8];
            }
            if (!at) return null;
            const erase = (e: PointerEvent) => {
              e.stopPropagation();
              if (sel) setCard(eraseElement(card, sel));
              else if (lineSel) setCard(removeLine(card, lineIdx(lineSel)));
              setSel(null);
              setLineSel(null);
              setMsg(null);
            };
            return (
              <g data-tour="delete" style={{ cursor: 'pointer' }} onPointerDown={erase} aria-label="Erase selection">
                <title>Erase</title>
                <circle cx={at[0]} cy={at[1]} r="7" fill="#c8324a" stroke="#fff" strokeWidth="1.2" />
                <path d={`M${at[0] - 2.8} ${at[1] - 2.8}l5.6 5.6M${at[0] + 2.8} ${at[1] - 2.8}l-5.6 5.6`} stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
              </g>
            );
          })()}

          {interactive &&
            laidOut.quadrants.map((q, qi) => {
              if (!q.meteoroid) return null;
              const [cx, cy] = [Q_ORIGIN[qi][0] + 50, Q_ORIGIN[qi][1] + 50];
              const a = (METEOROID_ANGLE[q.meteoroid] * Math.PI) / 180;
              // Mouse: handle only while the meteoroid (or its ring) is hovered, selected or being turned. Touch: always.
              const show =
                TOUCH ||
                (drag?.mode === 'rotate' && drag.qi === qi) ||
                (sel?.kind === 'meteor' && sel.q === qi) ||
                (hov?.kind === 'meteor' && hov.q === qi) ||
                Math.hypot(cursor[0] - cx, cursor[1] - cy) < HANDLE_R + 8;
              return (
                <g key={`r${qi}`} className="fade" opacity={show ? 1 : 0} pointerEvents={show ? undefined : 'none'}>
                  <circle cx={cx} cy={cy} r={HANDLE_R} fill="none" stroke="#fff" strokeOpacity="0.3" strokeDasharray="3 3" pointerEvents="none" />
                  <circle
                    cx={cx + HANDLE_R * Math.cos(a)}
                    cy={cy + HANDLE_R * Math.sin(a)}
                    r="6"
                    fill="#fff"
                    stroke="#222"
                    style={{ cursor: ROTATE_CURSOR }}
                    onPointerDown={startRotate(qi)}
                  >
                    <title>Drag to rotate the meteoroid</title>
                  </circle>
                </g>
              );
            })}

          {interactive &&
            CORNERS.map((ep) => {
              const p = point(ep)!;
              const active = start && sameEp(start, ep);
              const near = start || nearCursor(p) ? 1 : 0;
              return (
                <circle
                  key={`${p[0]},${p[1]}`}
                  cx={p[0]}
                  cy={p[1]}
                  opacity={near}
                  className="fade"
                  r="5"
                  fill={active ? '#fff' : 'rgba(255,255,255,0.3)'}
                  stroke="#fff"
                  strokeOpacity="0.8"
                  strokeWidth="1"
                  style={{ cursor: 'crosshair' }}
                  onPointerDown={(e) => {
                    if (start) return pickEnd(ep);
                    overlay.current!.setPointerCapture(e.pointerId);
                    drawFrom.current = ep;
                    setStart(ep);
                  }}
                >
                  <title>Drag or click from a corner to draw a line</title>
                </circle>
              );
            })}

          {/* rotate handles sit just outside the card corners so they never cover line corners */}
          {!start && !moving &&
            [[-band / 2, -band / 2], [200 + band / 2, -band / 2], [-band / 2, 200 + band / 2], [200 + band / 2, 200 + band / 2]].map(([hx, hy]) => (
              <circle
                key={`t${hx}${hy}`}
                cx={hx}
                cy={hy}
                r="5.5"
                opacity={turnDeg !== null || nearCursor([hx, hy]) ? 1 : 0}
                className="fade"
                fill="#fff"
                stroke="#222"
                strokeWidth="1.3"
                style={{ cursor: ROTATE_CURSOR }}
                onPointerDown={startTurn}
              >
                <title>Drag to rotate the card (R / Shift+R also rotate)</title>
              </circle>
            ))}

          {startPt && (
            <line
              x1={startPt[0]}
              y1={startPt[1]}
              x2={rubberEnd[0]}
              y2={rubberEnd[1]}
              stroke={rubberErr ? '#ff5a5a' : '#5aff9a'}
              strokeWidth="2"
              strokeDasharray="4 3"
              pointerEvents="none"
            />
          )}

          {/* translucent copy of what is being dragged follows the pointer; red ring when it would be erased */}
          {moving && (
            <g transform={`translate(${cursor[0] - 17} ${cursor[1] - 17})`} opacity="0.55" pointerEvents="none">
              <PaletteIcon item={itemOf(card, moving.el)} />
            </g>
          )}
          {/* meteoroid being rotated: translucent copy points straight at the pointer (the real one snaps to 8 directions) */}
          {drag?.mode === 'rotate' && cursor !== FAR && (
            <g
              transform={`translate(${Q_ORIGIN[drag.qi][0]} ${Q_ORIGIN[drag.qi][1]}) rotate(${(Math.atan2(cursor[1] - (Q_ORIGIN[drag.qi][1] + 50), cursor[0] - (Q_ORIGIN[drag.qi][0] + 50)) * 180) / Math.PI} 50 50)`}
              opacity="0.5"
              pointerEvents="none"
            >
              <use href="#os-met" width="100" height="100" />
            </g>
          )}
          {lineDrag &&
            cursor !== FAR &&
            lineGroup((card.lines ?? [])[lineDrag.i] ?? { a: { x: 0, y: 0 }, b: { x: 0, y: 0 } }).map((m, j) => {
              const a = point(m.a);
              const b = point(m.b);
              const [dx, dy] = [cursor[0] - lineDrag.from[0], cursor[1] - lineDrag.from[1]];
              return a && b ? (
                <line key={`ld${j}`} x1={a[0] + dx} y1={a[1] + dy} x2={b[0] + dx} y2={b[1] + dy} stroke="#fff" strokeOpacity="0.5" strokeWidth="2.6" strokeLinecap="round" pointerEvents="none" />
              ) : null;
            })}
          {erasing && <circle cx={cursor[0]} cy={cursor[1]} r="18" fill="none" stroke="rgba(255,70,70,0.8)" strokeWidth="2.5" pointerEvents="none" />}
        </svg>
        {menu && (
          <div
            className="palette"
            style={{
              position: 'absolute', left: (menu.p[0] / 200) * size, top: (menu.p[1] / 200) * size, zIndex: 5,
              flexDirection: 'column', background: '#1b1d2e', border: '1px solid #556', padding: 4,
            }}
          >
            {[...ITEMS, ...(['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as Dir[]).map((dir) => ({ kind: 'meteor', dir }) as PaletteItem)]
              .filter((it) => !checkAdd(card, it, menu.qi))
              .map((it) => (
                <button
                  key={label(it)}
                  type="button"
                  style={{ display: 'flex', alignItems: 'center', gap: 6, textAlign: 'left' }}
                  onClick={() => {
                    tryAdd(it, menu.qi, menu.p);
                    setMenu(null);
                  }}
                >
                  <PaletteIcon item={it} />
                  {label(it)}
                </button>
              ))}
          </div>
        )}
      </div>
  );
  const helpBtn = (
    <button
      type="button"
      data-tour="help"
      className={help ? 'armed' : ''}
      title="Controls"
      aria-label="Controls"
      aria-expanded={help}
      onClick={() => setHelp(!help)}
    >
      <KeyboardIcon />
    </button>
  );
  const helpEl = help && <ControlsPanel items={CONTROLS} onClose={() => setHelp(false)} />;
  // One tool row; Controls and Tour sit at its right end.
  const modesEl = () => (
      <div className="palette" role="toolbar" aria-label="Tools" style={{ flexWrap: 'wrap' }}>
        {tools && <span data-tour="tools" style={{ display: 'inline-flex', flexWrap: 'wrap', gap: 6 }}>{tools(turn)}</span>}
        <span style={{ display: 'inline-flex', gap: 6, marginLeft: 'auto' }}>
          {helpBtn}
          <button type="button" title="Tour of the controls" aria-label="Tour of the controls" onClick={() => setTour(true)}>
            <TourIcon />
          </button>
        </span>
        {tour && <Tour steps={TOUR} onClose={endTour} />}
      </div>
  );
  const statusEl = (
      <p className={msg?.ok ? 'ok' : msg ? 'error' : ''} role="status">
        {rubberErr ??
          (erasing ? 'Release to erase.' : null) ??
          msg?.text}
      </p>
  );
  const tiles = (kind: PaletteItem['kind']) =>
    ITEMS.filter((item) => item.kind === kind).map((item) => (
      <div key={label(item)} {...paletteProps(item)}>
        <KeyBadge item={item} />
        <PaletteIcon item={item} />
      </div>
    ));
  // Labeled groups in one panel (see .pal-groups in index.css).
  const paletteEl = (
    <div className="pal-groups">
      <div data-tour="stars" className="pal-items">
        <section>
          <h4>{phone ? 'Stars / Nebulas' : 'Stars'}</h4>
          <div className="palette">{tiles('star')}</div>
        </section>
        <section>
          <h4>Nebulas</h4>
          <div className="palette">{tiles('nebula')}</div>
        </section>
      </div>
      <div className="pal-items">
      <section>
        <h4>{phone ? 'Black holes / Meteoroids' : 'Black holes'}</h4>
        <div className="palette" style={{ alignItems: 'flex-start' }}>
          {tiles('blackhole')}
          <div
          draggable
          data-tour="supermassive"
          title="Supermassive black hole (replaces everything on the card)"
          className={smPick === 'armed' ? 'armed' : ''}
          onDragStart={(e) => {
            e.dataTransfer.setData('text/plain', 'os-item');
            setSmPick('drag');
          }}
          onDragEnd={() => {
            setSmPick(null);
            setOver(null);
          }}
          onClick={() => {
            setSmPick(smPick === 'armed' ? null : 'armed');
            setArmed(null); // one palette pick at a time
          }}
        >
          <span className="key-badge">8</span>
          {/* 2x2 palette cells: two 42px cells plus the 6px gap, minus padding and border */}
          <svg viewBox="0 0 200 200" width="82" height="82" aria-hidden>
            <rect width="200" height="200" rx="14" fill="#070a2a" />
            <use href="#os-smbh" width="200" height="200" />
          </svg>
          </div>
        </div>
      </section>
      <section>
        <h4>Meteoroids</h4>
      <div className="palette" data-tour="meteors" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, auto)', justifyContent: 'start' }}>
        {GRID.map((dir, n) => {
          if (!dir) return <span key={n} />;
          const item: PaletteItem = { kind: 'meteor', dir };
          return (
            <div key={dir} {...paletteProps(item)}>
              <PaletteIcon item={item} />
            </div>
          );
        })}
      </div>
      </section>
      </div>
    </div>
  );

  const cardCol = (
    <div style={{ width: size + 2 * PAD }}>
      <div style={{ padding: PAD }}>{cardEl}</div>
      <div style={{ marginTop: 14 - PAD, padding: `0 ${PAD}px` }}>{extra}</div>
    </div>
  );
  const statusUnder = <div style={{ padding: `0 ${PAD}px`, maxWidth: size, margin: '0 auto' }}>{statusEl}</div>;
  // Narrow screens (phone): tool row, card, instructions, palette groups, deck.
  if (narrow)
    return (
      <div>
        {/* oxlint-disable-next-line react/refs -- turn() reads cardBox only on click */}
        {modesEl()}
        {helpEl}
        {/* centered; the column is wider than the page by the handle padding and overflows evenly */}
        {mid ? (
          // two columns: card (shrinks to the space left) and palette
          <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
            <div ref={colRef} style={{ flex: '1 1 0', minWidth: 0 }}>
              <div style={{ display: 'flex', justifyContent: 'center', marginTop: -PAD + 6 }}>{cardCol}</div>
              {statusUnder}
            </div>
            {paletteEl}
          </div>
        ) : (
          <>
            <div style={{ display: 'flex', justifyContent: 'center' }}>{cardCol}</div>
            {statusUnder}
            {paletteEl}
          </>
        )}
        <div style={{ marginTop: 12 }}>{deck?.(false)}</div>
      </div>
    );
  // Wide: tool row over card column (card, validity), palette, deck sidebar (see .forge in index.css).
  return (
    <div className="forge">
      {helpEl}
      {/* oxlint-disable-next-line react/refs -- turn() reads cardBox only on click */}
      <div className="forge-tools">{modesEl()}</div>
      <div ref={colRef} className="forge-card">
        {/* pull up by the handle padding so the card sits close under the tool row */}
        <div style={{ width: size + 2 * PAD, margin: `${-PAD + 6}px auto 0` }}>
          <div style={{ padding: PAD }}>{cardEl}</div>
        </div>
        <div style={{ marginTop: 14 - PAD }}>{extra}</div>
        {statusUnder}
      </div>
      <div className="forge-pal">{paletteEl}</div>
      <div className="forge-deck" style={{ maxHeight: deckMax }}>{deck?.(true)}</div>
    </div>
  );
}
