import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, PointerEvent } from 'react';
import { CardSvg } from './CardSvg';
import { ROTATE_CURSOR } from './cursors';
import { GoalCardSvg } from './GoalCards';
import { Board, connectionPoints, evaluate } from '../logic/board';
import { exampleState } from '../logic/exampleBoard';
import { key, keyX, keyY, makeMove, moveCells } from '../logic/geometry';
import { GOALS, scorersFor } from '../logic/scorers';
import { describe, solve } from '../logic/solver';
import type { Move, OuterSpaceState, PlacedCard, Rot, ScorerId } from '../logic/types';
import { cardProblems } from '../logic/validate';
import type { Card } from '../logic/types';
import { ControlsPanel, KeyboardIcon, RotateIcon, TourIcon, UndoIcon } from './ControlsPanel';
import { createPortal } from 'react-dom';
import { DeckView, loadCustom } from './deck';
import { useScrollRow } from './scrollRow';
import { Tour } from './Tour';
import type { TourStep } from './Tour';

const CELL = 64; // px per quadrant
const MARGIN = 4; // empty cells around the galaxy: the scroll and drag extent
const ZOOM_MAX = 2;
const EDGE = 36; // px from the board edge where a dragged card scrolls the board

const ZoomIcon = ({ plus }: { plus?: boolean }) => (
  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
    <circle cx="10.5" cy="10.5" r="6.5" />
    <path d={`M15.5 15.5L21 21M7.5 10.5h6${plus ? 'M10.5 7.5v6' : ''}`} />
  </svg>
);
const RING = 16; // px band outside the pending card that rotates it

// Top-to-bottom order of the goal cards in the sidebar.
const GOAL_ORDER: ScorerId[] = ['blackHole', 'star', 'connection', 'nebula', 'meteoroid'];

const SOLVER_CONTROLS: [string, string][] = [
  ['Drag the card', 'Move the waiting card around the galaxy.'],
  ['Drag a corner dot or the edge band', 'Rotate the card; a see-through copy follows the pointer.'],
  ['Double-click / double-tap / R', 'Rotate a quarter turn (Shift+R turns the other way).'],
  ['Arrow keys', 'Move the card one quadrant.'],
  ['Enter', 'Place the card.'],
  ['Ctrl+Z / Ctrl+Y', 'Undo / redo a placed card or a hand change.'],
  ['Scroll wheel / pinch', 'Zoom the board in or out (also the magnifier buttons).'],
  ['Drag empty space / one finger', 'Pan the board. A card dragged to the edge scrolls the board too.'],
  ['Click a goal card', 'Turn that goal on or off. The Nebulas icon flips its colour.'],
  ['Hand', 'Click a card to make it the waiting card. + adds a card from the deck, × removes one.'],
];

const PlaceIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <rect x="5" y="11" width="14" height="10" rx="2" />
    <path d="M12 2v7M8.5 5.5L12 9l3.5-3.5" />
  </svg>
);
const BestIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden>
    <path d="M12 3l2.2 5.6L20 9.3l-4.5 3.8 1.4 5.9L12 15.8 7.1 19l1.4-5.9L4 9.3l5.8-.7z" />
  </svg>
);
const ResetIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
    <path d="M5 12a7 7 0 1 0 2.2-5.1" />
    <path d="M3 4v5h5" />
  </svg>
);

// Guided tour of the solver, in the order a new user meets things.
const SOLVER_TOUR: TourStep[] = [
  { target: 'board', title: 'The galaxy', text: 'Cards already played. Drag empty space (or one finger) to pan; scroll or pinch to zoom. The edges fade where there is more to see.' },
  { target: 'card', title: 'Waiting card', text: 'Drag it to try a spot; arrow keys move it one quadrant. Green outline means legal. Red means illegal: the clashing quadrants are striped and the reason shows at the bottom.' },
  { target: 'card', title: 'Rotate', text: 'Drag a corner dot or just outside the edge, double-click (double-tap on touch), or press R / Shift+R.' },
  { target: 'zoom', title: 'Zoom and rotate buttons', text: 'Magnifiers zoom the board in and out; the looping arrow turns the waiting card a quarter turn clockwise.' },
  { target: 'total', title: 'Total', text: 'Points the waiting card scores where it sits, for the goals in play.' },
  { target: 'goals', title: 'Goal cards', text: 'Each shows what it adds right now; the best one glows gold. Click to put a goal in or out of play (greyed out). Hover to fade everything that goal ignores.' },
  { target: 'hand', title: 'Hand', text: 'Click a card to make it the waiting card. + adds one from the deck, × removes one.' },
  { target: 'actions', title: 'Place and solve', text: 'Place card (or Enter) plays it. Find best move makes the best card in your hand the waiting card, at its highest-scoring legal spot. Undo and redo step through placed cards and hand changes.' },
  { target: 'moves', title: 'Best move per card', text: 'The best spot for each card in your hand. Hover a row to preview it on the board; click to keep it.' },
  { target: 'help', title: 'Keyboard shortcuts', text: 'Every control is listed here. Run this tour again with the ? button.' },
];

type Pose ={ cardId: number; rot: Rot; x: number; y: number };

const Tile = ({ p, ghost, style, focus }: { p: PlacedCard; ghost?: boolean; style: CSSProperties; focus?: ScorerId }) => (
  <div
    style={{
      position: 'absolute',
      width: CELL * 2,
      height: CELL * 2,
      transform: `rotate(${p.rot * 90}deg)`,
      opacity: ghost ? 0.85 : 1,
      ...style,
    }}
  >
    <CardSvg card={p} size={CELL * 2} supermassive={p.supermassive} focus={focus} />
  </div>
);

export default function SolverView({ incoming }: { incoming?: Card | null }) {
  const [state, setState] = useState<OuterSpaceState>(() => {
    const s = exampleState();
    if (!incoming) return s;
    const id = Math.max(0, ...s.placed.map((p) => p.id), ...s.hand.map((h) => h.id)) + 1;
    return { ...s, hand: [{ ...incoming, id }, ...s.hand] }; // first in hand, so it is the waiting card
  });
  // Undo history: placing and hand edits only (goal toggles are not undone).
  type Snap = Pick<OuterSpaceState, 'placed' | 'hand'>;
  const [past, setPast] = useState<Snap[]>([]);
  const [future, setFuture] = useState<Snap[]>([]);
  const snap = (): Snap => ({ placed: state.placed, hand: state.hand });
  const commit = (next: OuterSpaceState) => {
    setPast([...past, snap()]);
    setFuture([]);
    setState(next);
  };
  const undo = () => {
    const p = past.at(-1);
    if (!p) return;
    setPast(past.slice(0, -1));
    setFuture([snap(), ...future]);
    setState({ ...state, ...p });
  };
  const redo = () => {
    const f = future[0];
    if (!f) return;
    setFuture(future.slice(1));
    setPast([...past, snap()]);
    setState({ ...state, ...f });
  };
  const [pose, setPose] = useState<Pose>({ cardId: state.hand[0]?.id ?? -1, rot: 0, x: 0, y: 1 });
  const dragging = useRef(false);
  const [hoverGoal, setHoverGoal] = useState<ScorerId>();
  // Phones: goal cards go in a row of five above the board instead of a tall column.
  const isNarrow = () => window.innerWidth < 620;
  const [narrow, setNarrow] = useState(isNarrow);
  useEffect(() => {
    const onResize = () => setNarrow(isNarrow());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const rowSize = Math.floor((Math.min(window.innerWidth, 620) - 32 - 4 * 8) / 5); // five cards + gaps across the screen
  const [help, setHelp] = useState(false);
  // The tour opens once on a first visit; storage can be blocked, so guard it.
  const [tour, setTour] = useState(() => {
    try {
      return !localStorage.getItem('os-solver-tour-seen');
    } catch {
      return false;
    }
  });
  const endTour = () => {
    setTour(false);
    try {
      localStorage.setItem('os-solver-tour-seen', '1');
    } catch {
      /* ignore */
    }
  };
  const [deckOpen, setDeckOpen] = useState(false);
  const turning = useRef<{ cx: number; cy: number; a0: number; rot0: number } | null>(null);
  const [tip, setTip] = useState<{ left: number; top: number; text: string } | null>(null);
  const boardEl = useRef<HTMLDivElement>(null);
  const viewEl = useRef<HTMLDivElement>(null); // fixed-size scroll window around the board
  const [zoom, setZoom] = useState(1);
  // Board point to keep under (cx, cy) after a zoom re-render.
  const anchor = useRef<{ px: number; py: number; cx: number; cy: number } | null>(null);
  const pans = useRef(new Map<number, { x: number; y: number }>()); // pointers panning / pinching the board
  const lastPtr = useRef<{ clientX: number; clientY: number } | null>(null);
  const autoScroll = useRef<number | undefined>(undefined);
  // Which edges of the board window can still scroll: those get a fade instead of a scrollbar.
  const [fades, setFades] = useState('');
  const updateFades = () => {
    const v = viewEl.current;
    if (!v) return;
    const f =
      (v.scrollTop > 1 ? 't' : '') +
      (v.scrollTop < v.scrollHeight - v.clientHeight - 1 ? 'b' : '') +
      (v.scrollLeft > 1 ? 'l' : '') +
      (v.scrollLeft < v.scrollWidth - v.clientWidth - 1 ? 'r' : '');
    setFades((old) => (old === f ? old : f));
  };
  useEffect(updateFades);
  const handRow = useScrollRow();
  const [turnDeg, setTurnDeg] = useState<number | null>(null); // exact cursor angle while rotating

  const board = useMemo(() => Board.replay(state.placed, state.config), [state]);
  const scorers = useMemo(() => scorersFor(state.activeScorers, state.nebulaColor), [state]);
  const setGoals = (activeScorers: ScorerId[], nebulaColor = state.nebulaColor) => {
    setState({ ...state, activeScorers, nebulaColor });
  };
  const toggleGoal = (id: ScorerId) =>
    setGoals(state.activeScorers.includes(id) ? state.activeScorers.filter((g) => g !== id) : [...state.activeScorers, id]);
  // Empty hand (last card placed): no waiting card; the last placed card stands in so the scoring code still runs.
  const empty = !state.hand.length;
  const card = state.hand.find((c) => c.id === pose.cardId) ?? state.hand[0] ?? state.placed[state.placed.length - 1];

  const bounds = board.bounds ?? { minX: 0, minY: 0, maxX: 1, maxY: 1 };
  // Fixed window around the galaxy (a card must touch it to be legal), so dragging never resizes the board.
  const minX = bounds.minX - MARGIN;
  const minY = bounds.minY - MARGIN;
  const maxX = bounds.maxX + MARGIN;
  const maxY = bounds.maxY + MARGIN;
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  const at = (x: number, y: number) => ({ left: (x - minX) * CELL, top: (y - minY) * CELL });

  const moveFor = (rot: Rot) => makeMove(card, rot, pose.x, pose.y);
  const evaluated = evaluate(board, moveFor(pose.rot), scorers);
  const result = empty ? { ...evaluated, legal: false } : evaluated;
  // Every goal scored, so goals not in play can still show (greyed) what they would add.
  const allScorers = useMemo(() => scorersFor(GOALS.map((g) => g.id), state.nebulaColor), [state.nebulaColor]);
  const all = evaluate(board, moveFor(pose.rot), allScorers);

  const lastTap = useRef(0); // time of the last touch on the waiting card, for double-tap
  const touchTurned = useRef(false);
  const spinEl = useRef<HTMLDivElement>(null); // the waiting card, spun on quarter turns
  const rotate = (d: number) => {
    setPose((p) => ({ ...p, rot: ((p.rot + d + 4) % 4) as Rot }));
    spinEl.current?.animate([{ transform: `rotate(${-d * 90}deg)` }, { transform: 'rotate(0deg)' }], { duration: 160, easing: 'ease-out' });
  };

  const drag = (e: { clientX: number; clientY: number }) => {
    const r = boardEl.current!.getBoundingClientRect();
    const u = CELL * zoom; // screen px per quadrant
    const t = turning.current;
    if (t) {
      const a = Math.atan2(e.clientY - t.cy, e.clientX - t.cx);
      setTurnDeg(t.rot0 * 90 + (((a - t.a0) * 180) / Math.PI));
      const rot = (((t.rot0 + Math.round(((a - t.a0) * 2) / Math.PI)) % 4) + 4) % 4;
      if (rot !== pose.rot) {
        const k = (rot - pose.rot + 4) % 4;
        setPose((p) => ({ ...p, rot: rot as Rot }));
        // same quick spin as a button turn, so the snap previews the new orientation
        spinEl.current?.animate([{ transform: `rotate(${k === 3 ? 90 : k === 1 ? -90 : -180}deg)` }, { transform: 'rotate(0deg)' }], { duration: 160, easing: 'ease-out' });
      }
      return;
    }
    if (!dragging.current) {
      const cx = Math.floor((e.clientX - r.left) / u) + minX;
      const cy = Math.floor((e.clientY - r.top) / u) + minY;
      const over = cx >= pose.x && cx <= pose.x + 1 && cy >= pose.y && cy <= pose.y + 1;
      const cell = over ? undefined : board.cells.get(key(cx, cy));
      setTip(
        cell?.top.blackHole
          ? {
              left: (e.clientX - r.left) / zoom + 12,
              top: (e.clientY - r.top) / zoom + 12,
              text: `Black hole, depth ${cell.bhDepth}${cell.locked ? ' (supermassive)' : ''}`,
            }
          : null,
      );
      return;
    }
    lastPtr.current = e;
    const x = clamp(Math.round((e.clientX - r.left) / u - 1) + minX, minX, maxX - 1);
    const y = clamp(Math.round((e.clientY - r.top) / u - 1) + minY, minY, maxY - 1);
    setPose((p) => (p.x === x && p.y === y ? p : { ...p, x, y }));
  };

  const startTurn = (e: PointerEvent<Element>) => {
    e.stopPropagation();
    // Capture on the board so moves keep arriving there while the pointer is off the card.
    boardEl.current!.setPointerCapture(e.pointerId);
    const b = boardEl.current!.getBoundingClientRect();
    const cx = b.left + (pose.x - minX + 1) * CELL * zoom;
    const cy = b.top + (pose.y - minY + 1) * CELL * zoom;
    turning.current = { cx, cy, a0: Math.atan2(e.clientY - cy, e.clientX - cx), rot0: pose.rot };
  };

  // Furthest zoom out: the whole board plus one card (2 cells) of empty space on every side fits the window.
  const zoomMin = () => {
    const v = viewEl.current;
    if (!v) return 1;
    const fit = Math.min(v.clientWidth / ((maxX - minX + 5) * CELL), v.clientHeight / ((maxY - minY + 5) * CELL));
    return Math.min(fit, 1);
  };
  const [floor, setFloor] = useState(0); // zoomMin() kept in state for the Zoom out button (refs are not read during render)
  useEffect(() => {
    const f = () => setFloor(zoomMin());
    f();
    window.addEventListener('resize', f);
    return () => window.removeEventListener('resize', f);
  }, [maxX - minX, maxY - minY]); // eslint-disable-line react-hooks/exhaustive-deps
  // Zoom about a screen point (wheel, pinch centre, or the board centre for the buttons).
  const zoomAt = (z: number, cx: number, cy: number) => {
    const nz = clamp(z, zoomMin(), ZOOM_MAX);
    if (nz === zoom) return;
    const r = boardEl.current!.getBoundingClientRect();
    anchor.current = { px: (cx - r.left) / zoom, py: (cy - r.top) / zoom, cx, cy };
    setZoom(nz);
  };
  const zoomBy = (k: number) => {
    const v = viewEl.current!.getBoundingClientRect();
    zoomAt(zoom * k, v.left + v.width / 2, v.top + v.height / 2);
  };
  useLayoutEffect(() => {
    const a = anchor.current;
    if (!a) return;
    anchor.current = null;
    const r = boardEl.current!.getBoundingClientRect();
    viewEl.current!.scrollLeft += r.left + a.px * zoom - a.cx;
    viewEl.current!.scrollTop += r.top + a.py * zoom - a.cy;
  }, [zoom]);
  // The galaxy growing left/up shifts the board: scroll by the same amount so nothing jumps.
  const prevMin = useRef({ minX, minY });
  useLayoutEffect(() => {
    const v = viewEl.current!;
    v.scrollLeft += (prevMin.current.minX - minX) * CELL * zoom;
    v.scrollTop += (prevMin.current.minY - minY) * CELL * zoom;
    prevMin.current = { minX, minY };
  }, [minX, minY, zoom]);
  // Start centred on the galaxy.
  useLayoutEffect(() => {
    const v = viewEl.current!;
    v.scrollLeft = (v.scrollWidth - v.clientWidth) / 2;
    v.scrollTop = (v.scrollHeight - v.clientHeight) / 2;
  }, []);
  // Wheel zooms; registered by hand because React's wheel listener is passive (no preventDefault).
  const zoomRef = useRef(zoomAt);
  const zoomNow = useRef(zoom);
  useEffect(() => {
    zoomRef.current = zoomAt;
    zoomNow.current = zoom;
  });
  useEffect(() => {
    const v = viewEl.current!;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      zoomRef.current(zoomNow.current * Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY);
    };
    v.addEventListener('wheel', onWheel, { passive: false });
    return () => v.removeEventListener('wheel', onWheel);
  }, []);
  // Empty board: one pointer pans, two pinch-zoom. Card drags and rotations are left to their own handlers.
  const panDown = (e: PointerEvent<HTMLDivElement>) => {
    if (dragging.current || turning.current) return;
    try {
      viewEl.current!.setPointerCapture(e.pointerId);
    } catch {
      /* pointer already gone: panning still works while it stays over the board */
    }
    pans.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const panMove = (e: PointerEvent<HTMLDivElement>) => {
    const p = pans.current;
    const prev = p.get(e.pointerId);
    if (!prev) return;
    if (p.size === 1) {
      viewEl.current!.scrollLeft -= e.clientX - prev.x;
      viewEl.current!.scrollTop -= e.clientY - prev.y;
    } else if (p.size === 2) {
      const [o] = [...p].filter(([id]) => id !== e.pointerId).map(([, q]) => q);
      const d0 = Math.hypot(prev.x - o.x, prev.y - o.y);
      const d1 = Math.hypot(e.clientX - o.x, e.clientY - o.y);
      if (d0 > 0) zoomAt(zoom * (d1 / d0), (e.clientX + o.x) / 2, (e.clientY + o.y) / 2);
    }
    p.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const panUp = (e: PointerEvent<HTMLDivElement>) => {
    pans.current.delete(e.pointerId);
  };
  // While a card is dragged near the board edge, keep scrolling and moving the card with it.
  const dragRef = useRef(drag);
  useEffect(() => {
    dragRef.current = drag;
  });
  const startAutoScroll = () => {
    clearInterval(autoScroll.current);
    autoScroll.current = window.setInterval(() => {
      const p = lastPtr.current;
      const v = viewEl.current;
      if (!p || !v || !dragging.current) return;
      const r = v.getBoundingClientRect();
      const dx = p.clientX < r.left + EDGE ? -12 : p.clientX > r.right - EDGE ? 12 : 0;
      const dy = p.clientY < r.top + EDGE ? -12 : p.clientY > r.bottom - EDGE ? 12 : 0;
      if (!dx && !dy) return;
      v.scrollLeft += dx;
      v.scrollTop += dy;
      dragRef.current(p);
    }, 30);
  };
  const endDrag = () => {
    dragging.current = false;
    turning.current = null;
    lastPtr.current = null;
    clearInterval(autoScroll.current);
    setTurnDeg(null);
  };
  useEffect(() => () => clearInterval(autoScroll.current), []);

  const show = (m: Move) => setPose({ cardId: m.card.id, rot: m.rot, x: m.x, y: m.y });
  // Best spot for each hand card on its own, highest score first.
  const perCard = useMemo(
    () =>
      state.hand
        .map((c) => ({ c, best: solve({ ...state, hand: [c] }, { top: 1 })[0] }))
        .sort((a, b) => (b.best?.score ?? -1) - (a.best?.score ?? -1)),
    [state],
  );
  const held = useRef<Pose | null>(null); // pose to restore when a hovered row is left
  const findBest = () => {
    const top = solve(state, { top: 1 });
    if (top[0]) show(top[0].move);
  };

  const place = () => {
    if (!result.legal) return;
    const hand = state.hand.filter((c) => c.id !== card.id);
    const placed: PlacedCard = { ...card, x: pose.x, y: pose.y, rot: pose.rot, supermassive: result.supermassive };
    commit({ ...state, placed: [...state.placed, placed], hand });
    setPose({ cardId: hand[0]?.id ?? -1, rot: 0, x: pose.x, y: pose.y });
  };

  // R rotates, arrows move the card inside the board window, Enter places it. Re-bound each render for fresh state.
  useEffect(() => {
    const STEP: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest?.('input, textarea, select, button')) return;
      if ((e.ctrlKey || e.metaKey) && /^[zy]$/i.test(e.key)) {
        e.preventDefault();
        if (e.key.toLowerCase() === 'y' || e.shiftKey) redo();
        else undo();
        return;
      }
      if (e.key === 'r' || e.key === 'R') rotate(e.shiftKey ? -1 : 1);
      else if (e.key === 'Enter') place();
      else if (STEP[e.key]) {
        e.preventDefault();
        const [dx, dy] = STEP[e.key];
        setPose((p) => ({ ...p, x: clamp(p.x + dx, minX, maxX - 1), y: clamp(p.y + dy, minY, maxY - 1) }));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const reset = () => {
    const s = { ...exampleState(), activeScorers: state.activeScorers, nebulaColor: state.nebulaColor };
    setState(s);
    setPast([]);
    setFuture([]);
    setPose({ cardId: s.hand[0].id, rot: 0, x: 0, y: 1 });
  };

  const ghost: PlacedCard = { ...card, x: pose.x, y: pose.y, rot: pose.rot, supermassive: false };


  const activeGoals = GOALS.filter((g) => state.activeScorers.includes(g.id));
  const total = activeGoals.reduce((n, g) => n + (result.breakdown[g.id] ?? 0), 0);
  const totalEl = (
    <span style={{ fontSize: 34, lineHeight: 1, fontWeight: 700, color: result.legal ? '#5aff9a' : '#ff5a5a' }}>{empty ? '—' : result.legal ? `+${total}` : '✗'}</span>
  );
  const ordered = GOAL_ORDER.map((id) => GOALS.find((g) => g.id === id)!);
  // The goal adding the most right now gets a gold glow.
  const bestGoal = result.legal ? ordered.reduce((m, g) => ((all.breakdown[g.id] ?? 0) > (all.breakdown[m.id] ?? 0) ? g : m)) : undefined;
  // In play: full colour, green ring and a check badge. Not used: grey, dim, dashed ring.
  const goalCard = (g: (typeof GOALS)[number], size: number, wrap: CSSProperties = {}, glow = false) => {
    const on = state.activeScorers.includes(g.id);
    const small = size < 70;
    return (
      <div
        key={g.id}
        className="goal-card"
        data-goal={g.id}
        style={{
          width: size, textAlign: 'center', position: 'relative', transition: 'transform .15s',
          ...(hoverGoal === g.id ? { transform: 'scale(1.25)', zIndex: 10 } : {}),
          ...wrap,
        }}
      >
        <div
          title={`${g.name}: ${g.rule} ${g.assumption}`}
          onClick={() => toggleGoal(g.id)}
          style={{
            width: size,
            height: size,
            cursor: 'pointer',
            borderRadius: small ? 8 : 14,
            opacity: on ? 1 : 0.4,
            // box-shadow, not a drop-shadow filter: phone browsers left a green filter sliver on screen after the tab closed
            boxShadow: glow ? '0 0 10px #ffd84a' : on ? '0 0 6px #5aff9a88' : undefined,
            filter: on ? undefined : 'grayscale(1)',
            outline: on ? '2px solid #5aff9a' : '2px dashed #667',
            transition: 'opacity .15s, filter .15s, box-shadow .15s, width .15s, height .15s',
          }}
        >
          <GoalCardSvg
            id={g.id}
            color={state.nebulaColor}
            size={size}
            onFlip={g.id === 'nebula' ? () => setGoals(state.activeScorers, state.nebulaColor === 'green' ? 'purple' : 'green') : undefined}
          />
        </div>
        {result.legal && (
          <span
            style={{
              position: 'absolute', left: small ? 2 : 6, bottom: small ? 2 : 6, padding: small ? '0 4px' : '1px 8px', borderRadius: 999,
              background: '#0b0d1aee', color: on ? '#5aff9a' : '#889', opacity: on ? 1 : 0.6, fontSize: small ? 11 : 15, fontWeight: 700,
              pointerEvents: 'none',
            }}
          >
            +{all.breakdown[g.id] ?? 0}
          </span>
        )}
        {on && (
          <span
            aria-label="in play"
            style={{
              position: 'absolute', top: -6, right: -6, width: 18, height: 18, borderRadius: '50%', background: '#5aff9a',
              color: '#0b0d1a', fontSize: 12, fontWeight: 700, lineHeight: '18px', pointerEvents: 'none',
            }}
          >
            ✓
          </span>
        )}
      </div>
    );
  };
  // Hover picks the goal card nearest the pointer, so the highlight holds while crossing the gaps.
  const nearestGoal = (e: PointerEvent<HTMLDivElement>) => {
    let best: [number, ScorerId | undefined] = [Infinity, undefined];
    for (const el of e.currentTarget.querySelectorAll<HTMLElement>('[data-goal]')) {
      const r = el.getBoundingClientRect();
      const d = Math.hypot(Math.max(r.left - e.clientX, 0, e.clientX - r.right), Math.max(r.top - e.clientY, 0, e.clientY - r.bottom));
      if (d < best[0]) best = [d, el.dataset.goal as ScorerId];
    }
    if (best[1] !== hoverGoal) setHoverGoal(best[1]);
  };
  const goals = (size: number, cols: number, list = ordered, glow = true) => (
    <div data-tour="goals" onPointerMove={nearestGoal} onPointerLeave={() => setHoverGoal(undefined)} style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, ${size}px)`, gap: size < 70 ? 8 : 10, alignItems: 'start' }}>
      {list.map((g) => goalCard(g, size, {}, glow && g === bestGoal))}
    </div>
  );
  const boardEl_ = (
    // Fixed-size window: adding cards never resizes it; the board scrolls and zooms inside.
    <div data-tour="board" style={{ position: 'relative', width: 0, minWidth: '100%' }}>
    <div
      ref={viewEl}
      className="no-scrollbar solver-board"
      onScroll={updateFades}
      style={{
        width: '100%', overflow: 'auto', touchAction: 'none',
        background: '#070816', border: '1px solid #445', borderRadius: 8, boxSizing: 'border-box',
      }}
      onPointerDown={panDown}
      onPointerMove={panMove}
      onPointerUp={panUp}
      onPointerCancel={panUp}
    >
      {/* centres the board when it is smaller than the window */}
      <div style={{ display: 'grid', placeItems: 'center', minWidth: '100%', minHeight: '100%', width: 'fit-content' }}>
      <div style={{ width: (maxX - minX + 1) * CELL * zoom, height: (maxY - minY + 1) * CELL * zoom, position: 'relative' }}>
        <div
          ref={boardEl}
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            width: (maxX - minX + 1) * CELL,
            height: (maxY - minY + 1) * CELL,
            zoom, // CSS zoom re-lays out and redraws the SVGs at the new size (transform: scale only stretched the bitmap)
            background: '#0b0d1a',
            outline: '1px dashed #334',
          }}
          onPointerMove={drag}
          onPointerLeave={() => setTip(null)}
          onPointerUp={endDrag}
        >
          {state.placed.map((p, i) => (
            <Tile key={i} p={p} style={at(p.x, p.y)} focus={hoverGoal} />
          ))}
          {!empty && <div
            data-tour="card"
            style={{
              position: 'absolute',
              ...at(pose.x, pose.y),
              width: CELL * 2,
              height: CELL * 2,
              outline: `3px solid ${result.legal ? '#5aff9a' : '#ff5a5a'}`,
              cursor: 'grab',
              zIndex: 2,
            }}
            onPointerDown={(e) => {
              // Double-tap rotates on touch (mobile browsers do not reliably fire dblclick under touch-action: none).
              if (e.pointerType === 'touch') {
                if (e.timeStamp - lastTap.current < 300) {
                  rotate(1);
                  lastTap.current = 0;
                  touchTurned.current = true;
                } else lastTap.current = e.timeStamp;
              }
              e.currentTarget.setPointerCapture(e.pointerId);
              dragging.current = true;
              lastPtr.current = e;
              startAutoScroll();
            }}
            onDoubleClick={() => {
              if (touchTurned.current) touchTurned.current = false; // the double-tap already turned it
              else rotate(1);
            }}
          >
            <div ref={spinEl} style={{ position: 'absolute', inset: 0 }}>
              <Tile p={ghost} ghost style={{ left: 0, top: 0 }} focus={hoverGoal} />
            </div>
            {turnDeg !== null && (
              <div
                style={{
                  position: 'absolute', left: 0, top: 0, width: CELL * 2, height: CELL * 2,
                  transform: `rotate(${turnDeg}deg)`, opacity: 0.5, pointerEvents: 'none', zIndex: 3,
                }}
              >
                <CardSvg card={ghost} size={CELL * 2} />
              </div>
            )}
            {/* band just outside the card edge: press and drag there to rotate, as in the card playground */}
            <svg
              width={CELL * 2 + 2 * RING}
              height={CELL * 2 + 2 * RING}
              style={{ position: 'absolute', left: -RING, top: -RING, overflow: 'visible' }}
            >
              <path
                d={`M0 0H${CELL * 2 + 2 * RING}V${CELL * 2 + 2 * RING}H0ZM${RING} ${RING}V${CELL * 2 + RING}H${CELL * 2 + RING}V${RING}Z`}
                fillRule="evenodd"
                fill="transparent"
                style={{ cursor: ROTATE_CURSOR }}
                onPointerDown={startTurn}
              />
            </svg>
            {[[0, 0], [1, 0], [0, 1], [1, 1]].map(([hx, hy]) => (
              <div
                key={`${hx}${hy}`}
                title="Drag to rotate"
                style={{
                  position: 'absolute',
                  left: hx * CELL * 2 - 9,
                  top: hy * CELL * 2 - 9,
                  width: 18,
                  height: 18,
                  borderRadius: '50%',
                  background: '#fff',
                  border: '2px solid #222',
                  cursor: ROTATE_CURSOR,
                }}
                onPointerDown={startTurn}
              />
            ))}
          </div>}
          {!result.legal && !empty &&
            moveCells(moveFor(pose.rot))
              .filter((c) => board.cells.get(c.key)?.top.blackHole && !c.q.blackHole)
              .map((c) => (
                <div
                  key={c.key}
                  title={describe(result)}
                  style={{
                    position: 'absolute', ...at(keyX(c.key), keyY(c.key)), width: CELL, height: CELL, zIndex: 4, pointerEvents: 'none',
                    background: 'repeating-linear-gradient(45deg, #ff5a5a55 0 6px, #ff5a5a22 6px 12px)', boxShadow: 'inset 0 0 0 2px #ff5a5a',
                  }}
                />
              ))}
          {hoverGoal === 'connection' && result.legal && (
            <svg width="100%" height="100%" style={{ position: 'absolute', left: 0, top: 0, zIndex: 4, pointerEvents: 'none', overflow: 'visible' }}>
              <defs>
                <linearGradient id="solver-con-ring" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0" stopColor="#ff5a3c" />
                  <stop offset="1" stopColor="#e8326e" />
                </linearGradient>
              </defs>
              {connectionPoints(board, moveFor(pose.rot)).map(([x, y]) => (
                <circle key={`${x},${y}`} cx={(x - minX) * CELL} cy={(y - minY) * CELL} r={10} fill="none" stroke="url(#solver-con-ring)" strokeWidth={3} />
              ))}
            </svg>
          )}
          {tip && (
            <div
              style={{
                position: 'absolute', left: tip.left, top: tip.top, zIndex: 5, pointerEvents: 'none',
                background: '#000d', color: '#fff', padding: '3px 8px', borderRadius: 4, fontSize: 13, whiteSpace: 'nowrap',
              }}
            >
              {tip.text}
            </div>
          )}
        </div>
      </div>
      </div>
    </div>
      {!result.legal && !empty && (
        <div
          role="status"
          style={{
            position: 'absolute', left: '50%', bottom: 12, transform: 'translateX(-50%)', zIndex: 8, padding: '4px 12px', borderRadius: 999,
            background: '#3a0f1a', border: '1px solid #ff5a5a', color: '#ffd0d6', fontSize: 13, whiteSpace: 'nowrap', pointerEvents: 'none',
          }}
        >
          ✗ {describe(result)}
        </div>
      )}
      {(['t', 'b', 'l', 'r'] as const).map((e) => {
        const side = { t: 'top', b: 'bottom', l: 'left', r: 'right' }[e];
        const vert = e === 't' || e === 'b';
        return (
          <div
            key={e}
            style={{
              position: 'absolute', [side]: 0, ...(vert ? { left: 0, right: 0, height: 64 } : { top: 0, bottom: 0, width: 64 }),
              background: `linear-gradient(to ${{ t: 'bottom', b: 'top', l: 'right', r: 'left' }[e]}, #070816, #070816d0 30%, #07081600)`,
              opacity: fades.includes(e) ? 1 : 0, transition: 'opacity .2s', pointerEvents: 'none', borderRadius: 8, zIndex: 7,
            }}
          />
        );
      })}
    </div>
  );
  const toolbar = (
    <div data-tour="actions" className="actbar">
      <button className="primary" title="Place card (Enter)" aria-label="Place card" onClick={place} disabled={!result.legal}>
        <PlaceIcon />
        <span className="lbl">Place card</span>
      </button>
      <button title="Find best move" aria-label="Find best move" onClick={findBest} disabled={empty}>
        <BestIcon />
        <span className="lbl">Find best move</span>
      </button>
      <span style={{ display: 'flex' }}>
        <button title="Undo (Ctrl+Z)" aria-label="Undo" onClick={undo} disabled={!past.length}>
          <UndoIcon />
        </button>
        <button title="Redo (Ctrl+Y)" aria-label="Redo" onClick={redo} disabled={!future.length}>
          <UndoIcon redo />
        </button>
      </span>
      <button title="New game" aria-label="New game" onClick={reset}>
        <ResetIcon />
        <span className="lbl">New game</span>
      </button>
    </div>
  );
  // New ids stay unique across table and hand, so one deck card can be added more than once.
  const addToHand = (c: Card) => {
    const id = Math.max(0, ...state.placed.map((p) => p.id), ...state.hand.map((h) => h.id)) + 1;
    commit({ ...state, hand: [...state.hand, { ...c, id }] });
    setPose({ ...pose, cardId: id });
  };
  const removeFromHand = (id: number) => {
    const hand = state.hand.filter((h) => h.id !== id);
    commit({ ...state, hand });
    if (pose.cardId === id) setPose({ ...pose, cardId: hand[0].id });
  };
  const handEl = (
    <div data-tour="hand" className="hand-bar" style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 10, padding: '8px 12px', background: '#0c0b26', border: '1px solid #445', borderRadius: 10, boxSizing: 'border-box' }}>
        <b style={{ fontSize: 13, color: '#aab' }}>Hand</b>
        {/* one row that scrolls sideways; an edge fades where more cards hide (padding keeps the lifted card and × badge inside the clip) */}
        <div
          {...handRow}
          style={{ ...handRow.style, padding: '14px 8px 4px' }} // lifted card (6px) + × badge (6px above it) + room
        >
          {state.hand.map((c) => {
            const bad = cardProblems(c);
            return (
              <div
                key={c.id}
                title={bad.join('; ')}
                onClick={() => setPose({ ...pose, cardId: c.id })}
                style={{
                  position: 'relative',
                  flex: 'none',
                  cursor: 'pointer',
                  borderRadius: 6,
                  transform: c.id === card.id ? 'translateY(-6px)' : undefined,
                  transition: 'transform .15s',
                  outline: c.id === card.id ? '2px solid #5aff9a' : bad.length ? '2px solid #ff5a5a' : 'none',
                }}
              >
                <CardSvg card={c} size={80} focus={hoverGoal} />
                {state.hand.length > 1 && (
                  <button
                    type="button"
                    aria-label="Remove from hand"
                    title="Remove from hand"
                    onClick={(e) => {
                      e.stopPropagation();
                      removeFromHand(c.id);
                    }}
                    style={{
                      position: 'absolute', top: -6, right: -6, margin: 0, padding: 0, width: 18, height: 18, borderRadius: '50%',
                      border: '1px solid #fff', background: '#c8324a', color: '#fff', fontSize: 12, lineHeight: '14px', cursor: 'pointer',
                    }}
                  >
                    ×
                  </button>
                )}
              </div>
            );
          })}
          <button
            type="button"
            title="Add a card from the deck"
            aria-label="Add a card from the deck"
            aria-expanded={deckOpen}
            onClick={() => setDeckOpen(!deckOpen)}
            style={{ margin: 0, flex: 'none', width: 80, height: 80, borderRadius: 6, border: '1px dashed #667', background: 'transparent', color: '#aab', fontSize: 28, cursor: 'pointer' }}
          >
            +
          </button>
        </div>
        {toolbar}
    </div>
  );
  // Deck popup: a grid of deck cards over the page; stays open so several cards can be added. Esc, ×, or the backdrop closes it.
  const deckEl = deckOpen && createPortal(
    <div
      onClick={() => setDeckOpen(false)}
      onKeyDown={(e) => e.key === 'Escape' && setDeckOpen(false)}
      style={{ position: 'fixed', inset: 0, zIndex: 50, background: '#000a', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 8 }}
    >
      <div
        role="dialog"
        aria-label="Add a card from the deck"
        onClick={(e) => e.stopPropagation()}
        style={{ position: 'relative', width: 'min(640px, 100%)', maxHeight: 'calc(100dvh - 16px)', overflowY: 'auto', borderRadius: 10, boxShadow: '0 6px 24px #000a' }}
      >
        <button
          type="button"
          autoFocus
          aria-label="Close deck"
          onClick={() => setDeckOpen(false)}
          style={{ position: 'absolute', top: 6, right: 8, zIndex: 1, margin: 0, padding: '2px 8px' }}
        >
          ×
        </button>
        <DeckView custom={loadCustom()} onPick={addToHand} pickTitle="Add to hand" initial="all" grid />
      </div>
    </div>,
    document.body,
  );

  const toolsEl = (
    <div className="palette board-tools" style={{ position: 'absolute', top: 8, right: 8, zIndex: 9, flexDirection: 'column', flexWrap: 'nowrap', alignItems: 'center' }}>
      <span data-tour="zoom" style={{ display: 'inline-flex', flexDirection: 'column', gap: 'inherit' }}>
      <button type="button" title="Zoom in" aria-label="Zoom in" disabled={zoom >= ZOOM_MAX} onClick={() => zoomBy(1.25)}>
        <ZoomIcon plus />
        <span className="lbl">Zoom in</span>
      </button>
      <button type="button" title="Zoom out" aria-label="Zoom out" disabled={zoom <= floor + 1e-6} onClick={() => zoomBy(0.8)}>
        <ZoomIcon />
        <span className="lbl">Zoom out</span>
      </button>
      <button type="button" title="Rotate card (R)" aria-label="Rotate card" onClick={() => rotate(1)}>
        <RotateIcon />
        <span className="lbl">Rotate</span>
      </button>
      </span>
      <button type="button" data-tour="help" className={help ? 'armed' : ''} title="Controls" aria-label="Controls" aria-expanded={help} onClick={() => setHelp(!help)}>
        <KeyboardIcon />
        <span className="lbl">Controls</span>
      </button>
      <button type="button" title="Tour of the galaxy" aria-label="Tour of the galaxy" onClick={() => setTour(true)}>
        <TourIcon />
        <span className="lbl">Tour</span>
      </button>
      {tour && <Tour steps={SOLVER_TOUR} onClose={endTour} />}
    </div>
  );
  const totalBox = (
    <div data-tour="total" className="solver-total">
      <span>Total</span>
      {totalEl}
    </div>
  );
  const movesEl = (
    <div data-tour="moves" className="solver-moves">
      <b style={{ fontSize: 13, color: '#aab' }}>Best move per card</b>
      {perCard.map(({ c, best }) => {
        const on = best && pose.cardId === c.id && pose.rot === best.move.rot && pose.x === best.move.x && pose.y === best.move.y;
        const parts = best ? Object.entries(evaluate(board, best.move, scorers).breakdown).filter(([, v]) => v) : [];
        return (
          <button
            key={c.id}
            type="button"
            className={on ? 'on' : undefined}
            disabled={!best}
            onMouseEnter={() => {
              if (!best) return;
              held.current = pose;
              show(best.move);
            }}
            onMouseLeave={() => {
              if (held.current) setPose(held.current);
              held.current = null;
            }}
            onClick={() => {
              held.current = null;
              if (best) show(best.move);
            }}
          >
            <CardSvg card={c} size={48} />
            <span>
              {best ? parts.map(([id, v]) => `${GOALS.find((g) => g.id === id)?.name ?? id} +${v}`).join(' · ') || 'No points' : 'No legal spot'}
            </span>
            <b>{best ? `+${best.score}` : '—'}</b>
          </button>
        );
      })}
    </div>
  );
  return (
    <div className="solver">
      {help && <ControlsPanel items={SOLVER_CONTROLS} onClose={() => setHelp(false)} />}
      <div className="solver-goals">
        {totalBox}
        {narrow ? goals(rowSize, 5) : goals(110, 1)}
      </div>
      <div className="solver-center">
        <div style={{ position: 'relative' }}>
          {boardEl_}
          {toolsEl}
        </div>
        {handEl}
        {deckEl}
      </div>
      {movesEl}
    </div>
  );
}
