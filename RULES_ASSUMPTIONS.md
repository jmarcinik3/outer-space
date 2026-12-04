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
- Star/nebula/black-hole quadrant combinations are all allowed; `starOnBlackHole` and `starOnNebula` config flags can forbid them (open question 3).
- Solver label is "optimal" only when every active scorer is implemented. Otherwise "best estimate".

## Not implemented yet

- Nebula, meteoroid and constellation scorers (build steps 5 and 6).
- The fifth scoring card: not identified in any source found.
- Star types, constellation links, and "connection vertex" / "matching star in chain" mechanics (open questions 1, 2, 7). Reviews conflict on connection points: 1 pt per vertex vs 2 pts per connection.
- Hand size (3 per the brief), end-game trigger, tie-breaks, and setup are outside the single-turn solver.
- History replay throws on an illegal placement sequence. The UI shows the error.
