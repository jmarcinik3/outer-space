// Pure data types for Outer Space. No DOM/React so the engine can run in a Web Worker.

// Meteoroid direction (the way the head points). Diagonals exist on real cards.
export type Dir = 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SW' | 'W' | 'NW';
export type Rot = 0 | 1 | 2 | 3; // clockwise quarter turns
export type StarType = string; // one of STAR_TYPES

export interface Star {
  type: StarType;
  x: number; // position inside its quadrant, 0..100 (star positions vary per card)
  y: number;
}

export interface Quadrant {
  background: 'space' | 'nebula-purple' | 'nebula-green';
  blackHole?: boolean;
  meteoroid?: Dir;
  stars: [] | [Star] | [Star, Star];
}

// Order: TL, TR, BL, BR.
export type Quadrants = [Quadrant, Quadrant, Quadrant, Quadrant];

export const STAR_TYPES = ['gold', 'lime', 'pink', 'teal'] as const;

// A constellation line end: a star (quadrant + index in its stars array), or a quadrant
// corner as a card-space point (x and y in {0, 100, 200}: card corners, edge midpoints, center).
// A line must stay inside ONE quadrant: both ends are that quadrant's stars or corners
// (see segmentQuadrant). A constellation crossing quadrants is several such lines meeting at a corner.
// A third kind, a waypoint { q, wp: id }, is the detour point a line takes around a meteoroid:
// where a star would sit (1/3 of a quadrant behind the meteoroid). Both halves of a detour share the id.
export type Endpoint =
  | { q: 0 | 1 | 2 | 3; star: number }
  | { q: 0 | 1 | 2 | 3; wp: number; at?: [number, number] } // `at` (card space) pins an edge checkpoint
  | { x: number; y: number };

export interface Segment {
  a: Endpoint;
  b: Endpoint;
}

export interface Card {
  id: number;
  quadrants: Quadrants;
  lines?: Segment[]; // constellation lines (diagonals allowed, may exit through card edges)
}

// quadrants are as printed; `rot` says how the card was laid.
export interface PlacedCard extends Card {
  x: number; // quadrant-grid coordinate of the top-left quadrant
  y: number;
  rot: Rot;
  supermassive: boolean;
}

export interface Move {
  card: Card;
  rot: Rot;
  x: number;
  y: number;
  quadrants: Quadrants; // already oriented by rot
  supermassive?: boolean; // force-mark (manual entry / photo detection)
}

export interface Cell {
  top: Quadrant;
  topCardId: number;
  bhDepth: number;
  locked: boolean;
}

// The five goal (scoring) cards. 'star' = Stars card (matching stars in chains), 'connection' = Connections card.
export type ScorerId = 'nebula' | 'blackHole' | 'connection' | 'star' | 'meteoroid';

export interface RulesConfig {
  allowRotation: boolean;
  // A black-hole quadrant may only share its quadrant with a nebula background:
  // no stars (this flag) and never a meteoroid (always enforced).
  starOnBlackHole: boolean;
  starOnNebula: boolean;
}

export const DEFAULT_CONFIG: RulesConfig = {
  allowRotation: true,
  starOnBlackHole: false,
  starOnNebula: true,
};

export interface OuterSpaceState {
  placed: PlacedCard[]; // placement history, oldest first
  hand: Card[];
  activeScorers: ScorerId[];
  nebulaColor: 'purple' | 'green';
  config: RulesConfig;
}

export const quad = (o: Partial<Quadrant> = {}): Quadrant => ({
  background: 'space',
  stars: [],
  ...o,
});

// One ranked candidate move from the solver.
export interface RankedMove<M> {
  move: M;
  score: number;
  // "optimal" = exhaustive search with every active scorer implemented.
  label: 'optimal' | 'best estimate';
  explanation: string;
}

export interface SolveOpts {
  top?: number;
}
