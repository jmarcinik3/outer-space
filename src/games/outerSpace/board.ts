import { DEFAULT_CONFIG, quad } from './types';
import type { Card, Cell, Move, PlacedCard, Quadrant, RulesConfig } from './types';
import { key, keyX, keyY, makeMove, moveCells, neighbors } from './geometry';
import type { MoveCell } from './geometry';
import type { Scorer } from './scorers';
import { cardProblems } from './validate';
import { buildChains, connectionNodes } from './constellations';

export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

// Read-only lookup of what is visible in a cell. Scorers use this, so they
// see the board as it would be after the move without the board being copied.
export interface BoardView {
  get(key: number): Cell | undefined;
  cards(): PlacedCard[]; // every card on the table, including the one being evaluated
}

export interface EvalResult {
  legal: boolean;
  reason?: string;
  points: number;
  breakdown: Record<string, number>;
  supermassive: boolean; // card becomes a supermassive black hole after scoring
}

export interface UndoRecord {
  prev: Array<[number, Cell | undefined]>;
  frontierAdded: number[];
  frontierRemoved: number[];
  bounds: Bounds | null;
  scorers: Scorer[];
  scorerStates: unknown[];
}

const SUPERMASSIVE_QUADRANT: Quadrant = quad({ blackHole: true });

export class Board {
  // Flat cache of what is visible per cell. Full stacks live only in `cards` (history).
  cells = new Map<number, Cell>();
  cards: PlacedCard[] = [];
  bounds: Bounds | null = null;
  frontier = new Set<number>(); // empty cells edge-adjacent to an occupied cell

  config: RulesConfig;

  constructor(config: RulesConfig = DEFAULT_CONFIG) {
    this.config = config;
  }

  static replay(placed: PlacedCard[], config: RulesConfig = DEFAULT_CONFIG): Board {
    const board = new Board(config);
    for (const p of placed) commit(board, makeMove(p, p.rot, p.x, p.y, p.supermassive), []);
    return board;
  }
}

class OverlayView implements BoardView {
  private board: Board;
  private overlay: Map<number, Cell>;
  private placed: PlacedCard;

  constructor(board: Board, overlay: Map<number, Cell>, move: Move) {
    this.board = board;
    this.overlay = overlay;
    this.placed = { ...move.card, x: move.x, y: move.y, rot: move.rot, supermassive: false };
  }

  cards(): PlacedCard[] {
    return [...this.board.cards, this.placed];
  }

  get(k: number): Cell | undefined {
    return this.overlay.get(k) ?? this.board.cells.get(k);
  }
}

function illegalReason(board: Board, cells: MoveCell[], card: Card): string | null {
  const cfg = board.config;
  const empty = board.cells.size === 0;
  let touches = empty; // first card may go anywhere
  for (const c of cells) {
    if (c.q.blackHole && c.q.meteoroid) return 'meteoroid on black hole not allowed';
    if (c.q.meteoroid && c.q.stars.length > 1) return 'two stars with a meteoroid is impossible';
    if (c.q.stars.length) {
      if (!cfg.starOnBlackHole && c.q.blackHole) return 'star on black hole not allowed';
      if (!cfg.starOnNebula && c.q.background !== 'space') return 'star on nebula not allowed';
    }
    const prev = board.cells.get(c.key);
    if (prev) {
      if (prev.locked) return 'cannot cover a supermassive black hole';
      if (prev.bhDepth > 0 && !c.q.blackHole) return 'only a black hole can cover a black hole';
      touches = true;
    } else if (board.frontier.has(c.key)) {
      touches = true;
    }
  }
  const bad = cardProblems(card)[0];
  if (bad) return `invalid card: ${bad}`;
  return touches ? null : 'must touch or overlap the galaxy';
}

const depthAfter = (board: Board, c: MoveCell): number =>
  c.q.blackHole ? (board.cells.get(c.key)?.bhDepth ?? 0) + 1 : 0;

// Read-only. Never mutates or copies the board.
export function evaluate(board: Board, move: Move, scorers: Scorer[]): EvalResult {
  const cells = moveCells(move);
  const reason = illegalReason(board, cells, move.card);
  if (reason) return { legal: false, reason, points: 0, breakdown: {}, supermassive: false };

  const overlay = new Map<number, Cell>();
  let supermassive = !!move.supermassive;
  for (const c of cells) {
    const bhDepth = depthAfter(board, c);
    if (bhDepth >= 3) supermassive = true;
    overlay.set(c.key, { top: c.q, topCardId: move.card.id, bhDepth, locked: false });
  }

  // Scoring sees the pre-conversion board: supermassive conversion happens AFTER scoring.
  const view = new OverlayView(board, overlay, move);
  const breakdown: Record<string, number> = {};
  let points = 0;
  for (const s of scorers) {
    const p = s.score(view, move, cells);
    if (p) breakdown[s.id] = p;
    points += p;
  }
  return { legal: true, points, breakdown, supermassive };
}

// Board points (quadrant units) of the connections `move` would score, for highlighting.
export function connectionPoints(board: Board, move: Move): [number, number][] {
  const overlay = new Map<number, Cell>();
  for (const c of moveCells(move)) overlay.set(c.key, { top: c.q, topCardId: move.card.id, bhDepth: depthAfter(board, c), locked: false });
  const g = buildChains(new OverlayView(board, overlay, move));
  return connectionNodes(g, move.card.id).map((n) => n.slice(1).split(',').map(Number) as [number, number]);
}

export function commit(
  board: Board,
  move: Move,
  scorers: Scorer[],
): EvalResult & { undo: UndoRecord } {
  const ev = evaluate(board, move, scorers);
  if (!ev.legal) throw new Error(`illegal move: ${ev.reason}`);

  const cells = moveCells(move);
  const undo: UndoRecord = {
    prev: cells.map((c) => [c.key, board.cells.get(c.key)]),
    frontierAdded: [],
    frontierRemoved: [],
    bounds: board.bounds && { ...board.bounds },
    scorers,
    scorerStates: scorers.map((s) => s.getState?.()),
  };

  for (const c of cells) {
    board.cells.set(c.key, {
      top: c.q,
      topCardId: move.card.id,
      bhDepth: depthAfter(board, c),
      locked: false,
    });
  }

  for (const c of cells) if (board.frontier.delete(c.key)) undo.frontierRemoved.push(c.key);
  for (const c of cells) {
    for (const n of neighbors(c.x, c.y)) {
      if (!board.cells.has(n) && !board.frontier.has(n)) {
        board.frontier.add(n);
        undo.frontierAdded.push(n);
      }
    }
    const b = board.bounds ?? { minX: c.x, minY: c.y, maxX: c.x, maxY: c.y };
    board.bounds = {
      minX: Math.min(b.minX, c.x),
      minY: Math.min(b.minY, c.y),
      maxX: Math.max(b.maxX, c.x),
      maxY: Math.max(b.maxY, c.y),
    };
  }

  board.cards.push({ ...move.card, x: move.x, y: move.y, rot: move.rot, supermassive: ev.supermassive });
  if (ev.supermassive) {
    // Whole card becomes a locked black hole; its stars/nebulas stop counting.
    for (const c of cells) {
      board.cells.set(c.key, {
        top: SUPERMASSIVE_QUADRANT,
        topCardId: move.card.id,
        bhDepth: 3,
        locked: true,
      });
    }
  }

  for (const s of scorers) s.afterCommit?.(move);
  return { ...ev, undo };
}

export function undo(board: Board, rec: UndoRecord): void {
  for (let i = rec.prev.length - 1; i >= 0; i--) {
    const [k, cell] = rec.prev[i];
    if (cell) board.cells.set(k, cell);
    else board.cells.delete(k);
  }
  for (const k of rec.frontierAdded) board.frontier.delete(k);
  for (const k of rec.frontierRemoved) board.frontier.add(k);
  board.bounds = rec.bounds;
  board.cards.pop();
  rec.scorers.forEach((s, i) => s.setState?.(rec.scorerStates[i]));
}

// Origins (top-left cell keys) worth testing: any card touching an occupied or frontier cell.
export function candidateOrigins(board: Board): number[] {
  if (board.cells.size === 0) return [key(0, 0)];
  const out = new Set<number>();
  const add = (k: number) => {
    const x = keyX(k);
    const y = keyY(k);
    out.add(key(x, y));
    out.add(key(x - 1, y));
    out.add(key(x, y - 1));
    out.add(key(x - 1, y - 1));
  };
  for (const k of board.cells.keys()) add(k);
  for (const k of board.frontier) add(k);
  return [...out];
}
