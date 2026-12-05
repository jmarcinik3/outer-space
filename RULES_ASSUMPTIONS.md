# Outer Space: rules assumptions

Source: user brief plus secondary reviews. The official rulebook was not reachable.

## Implemented

- Cards are 2x2 quadrants (order TL, TR, BL, BR). Placement is quadrant-grid-aligned (open question 5).
- Legal placement: first card anywhere. Later cards must overlap an occupied cell or share an edge with one. Diagonal-only touch is illegal.
- Rotation allowed by default (`RulesConfig.allowRotation`, open question 4). 4 clockwise quarter turns; meteoroid and star-link directions rotate with the card.
- A black hole may only be covered by a black hole. Applied per quadrant, not per card.
- A supermassive cell can never be covered, even by a black hole. Adjacent placement is fine.
- Black-hole score: per black-hole quadrant of the placed card, by stack depth after placement: 1 = 1, 2 = 3, 3 = 5. Quadrants add up (open question 6).
- Depth 3 anywhere on the placed card: score first, then the whole card becomes a locked supermassive black hole (bhDepth 3). Converts once per move.
- `Move.supermassive` / `PlacedCard.supermassive` can force-mark a card, for manual entry or photo detection (e.g. four black holes).
- Full-card overlap (exactly covering one card) is allowed.
- A star may sit on a nebula but not on a black hole (`DEFAULT_CONFIG`: `starOnNebula: true`, `starOnBlackHole: false`; open question 3).
- All five scoring cards are implemented (`GOALS` in `src/logic/scorers.ts`); each card's tooltip shows the rule and the reading below:
  - Nebulas: 1 pt per quadrant in every nebula of the active colour that holds a quadrant of the placed card (full size, old quadrants included). A one-quadrant nebula scores 0. Nebula colour is switchable.
  - Connections: 2 pts per quadrant corner where a visible line end of the placed card meets a visible line end of another card (one per corner).
  - Stars: chains = stars and corners joined by visible lines, across cards. A run must include a star of the placed card. From that star it follows one path in each direction (no branching, no segment used twice), collecting stars of the same type until a different star type (corners pass through). A run with 2+ stars gives 1 pt per star; each star counts once (user-confirmed 2026-12-04).
  - Meteoroids: only the placed card's meteoroids. Each flies quadrant by quadrant (8 directions) until it leaves the galaxy or enters a black hole: +1 per different nebula entered (either colour), +2 more if it ends in a black hole. A nebula under the meteoroid (its own quadrant) counts too.
- Only goals in play count toward the total; the solver ranks every legal move (all rotations and spots of every hand card) by that total.
