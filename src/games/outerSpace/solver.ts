import { Board, candidateOrigins, evaluate } from './board';
import type { EvalResult } from './board';
import { keyX, keyY, orient } from './geometry';
import { scorersFor } from './scorers';
import type { Move, OuterSpaceState, Rot } from './types';
import type { RankedMove, SolveOpts } from './types';

const ROTS: Rot[] = [0, 1, 2, 3];

// Every placement of every hand card (all rotations if allowed). Skips
// rotations that produce an identical card.
function* allMoves(s: OuterSpaceState, board: Board): Generator<Move> {
  const origins = candidateOrigins(board);
  for (const card of s.hand) {
    const seen = new Set<string>();
    for (const rot of s.config.allowRotation ? ROTS : ROTS.slice(0, 1)) {
      const quadrants = orient(card.quadrants, rot);
      const sig = JSON.stringify(quadrants);
      if (seen.has(sig)) continue;
      seen.add(sig);
      for (const o of origins) yield { card, rot, x: keyX(o), y: keyY(o), quadrants };
    }
  }
}

export function legalMoves(s: OuterSpaceState): Move[] {
  const board = Board.replay(s.placed, s.config);
  return [...allMoves(s, board)].filter((m) => evaluate(board, m, []).legal);
}

export function describe(ev: EvalResult): string {
  if (!ev.legal) return `illegal: ${ev.reason}`;
  const parts = Object.entries(ev.breakdown).map(([k, v]) => `${k} +${v}`);
  return (
    `+${ev.points}` +
    (parts.length ? ` (${parts.join(', ')})` : '') +
    (ev.supermassive ? ', creates supermassive black hole' : '')
  );
}

export function explain(s: OuterSpaceState, m: Move): string {
  const board = Board.replay(s.placed, s.config);
  return describe(evaluate(board, m, scorersFor(s.activeScorers, s.nebulaColor)));
}

// v1: exhaustive, maximises points this turn.
export function solve(s: OuterSpaceState, opts: SolveOpts = {}): RankedMove<Move>[] {
  const board = Board.replay(s.placed, s.config);
  const scorers = scorersFor(s.activeScorers, s.nebulaColor);
  const ranked: RankedMove<Move>[] = [];
  for (const move of allMoves(s, board)) {
    const ev = evaluate(board, move, scorers);
    if (ev.legal) {
      ranked.push({
        move,
        score: ev.points,
        label: 'optimal',
        explanation: `card ${move.card.id}, rot ${move.rot}, at ${move.x},${move.y}: ${describe(ev)}`,
      });
    }
  }
  ranked.sort((a, b) => b.score - a.score);
  return ranked.slice(0, opts.top ?? 5);
}
