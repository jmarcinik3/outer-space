# Subagents
Default subagents to model="haiku" for data gathering, model="sonnet" for analysis and judgment calls. Reserve model="opus" for complex multi-step reasoning.

# Outer Space helper
Client-only helper for the card game Outer Space: best-move solver + card editor. Vite + React 19 + TypeScript (strict). No backend, no router, no state library. Target: GitHub Pages (`vite.config.ts` has `base: './'`).

## Commands
- Gates (keep green): `npx tsc -b`, `npx vitest run`, `npx oxlint src` (4 known warnings: `src/components/Playground.tsx:33` no-unused-expressions, 3x react only-export-components in `src/components/deck.tsx`).
- Dev: `npm run dev`, http://localhost:5173. If the port is taken by another session's server, reuse it rather than starting a second one.
- Vite sometimes serves a stale module after a big rewrite (blank page, "does not provide an export named 'default'"): touch the file.

## Map (read a file only when you need it)
- `src/App.tsx`: renders `SharedDefs` once; two tabs (switching scrolls to top), Galaxy (SolverView) and Card Forge (Playground).
- `src/components/SolverView.tsx`: board in a fixed-size scroll window (zoom 2 down to "board + one card of margin fits", via wheel/pinch/buttons, drag empty space pans, dragged card auto-scrolls at the edge; extent `MARGIN` cells), hand (one scrolling row with edge fades; mouse drag/wheel scroll), goal cards (hover fades unrelated elements, Connections shows rings), placement.
- `src/components/Playground.tsx`: card editor page. Tool row (Random/Rotate/Clear/Save/Undo/Redo/Try in Solver; undo history merges edits <500ms apart, Ctrl+Z/Ctrl+Y), problem list (hover outlines the quadrant via CardEditor `hl`) or validity pill, stats line, deck. Try in Solver: App passes the card to `SolverView incoming`, first in hand.
- Forge layout: wide = `.forge` CSS grid in `src/index.css`, tool row across the top, then card column (card sized to fit width and screen height, `STATUS_ROOM`), palette (`.pal-groups`: Stars, Nebula, Black holes, Meteoroids), deck sidebar (`.forge-deck`, DeckView `grid`, scrolls). Mid (620-899px, `MID`..`NARROW` in CardEditor): tools, then card (sized to the space left and the screen height) beside the palette, then deck row. Phone (<620px, mirrored in index.css) stacks tools, full-width card, palette (paired rows), deck row. CardEditor takes the deck as `deck(sidebar)`.
- `src/components/deck.tsx`: `DEFAULT_CARDS` (presets), `loadCustom`/`storeCustom` (`os-deck`), `DeckView` (All/Game/Custom filter). Used by Playground (load) and Solver hand (+ adds).
- `src/components/ControlsPanel.tsx`: `KeyboardIcon`, `TourIcon`, floating `ControlsPanel` (Playground `CONTROLS`, Solver `SOLVER_CONTROLS`).
- Solver layout (CSS grid in `src/index.css`, `.solver*` classes): goals sidebar left (total on top), board center (fills screen height, zoom tools overlaid top-right), hand bar with actions (Place, Find best, Undo/Redo, New game) below, "Best move per card" panel right (hover previews, click keeps). Stacks at <900px and <620px.
- Solver score: total above the goals sidebar, "+N" badge per goal card (goals not in play greyed, scored via `all` = every scorer). Sidebar order `GOAL_ORDER`.
- `src/components/CardEditor.tsx` (largest file, ~1000 lines): palette, drag/drop, line drawing, selection + × delete, meteoroid rotate handle, card rotation, `CONTROLS` list, `TOUR` steps. Grep before reading.
- `src/components/Tour.tsx`: spotlight tour, targets `[data-tour=...]`, portaled to body.
- `src/components/GoalCards.tsx`: goal cards (`<use>` of `src/assets/goal-*.svg`, 300x300) + `SharedDefs` (one hidden svg in App). `src/assets/*.svg`: static art; `Defs` in `src/components/CardSvg.tsx` injects each file as `<symbol id="os-<name>">` (bh, smbh, met, star-*, goal-*, icon-*), `card-defs.svg` = shared gradients/filters.
- Game logic in `src/logic/` (`CardSvg.tsx` is in `src/components/`): `types.ts` (Card, Move, RankedMove), `geometry.ts` (Q_ORIGIN, orient, rotateCard, cornerPoint, METEOROID_ANGLE), `board.ts` (evaluate, illegalReason), `scorers.ts`, `constellations.ts`, `validate.ts` (cardProblems), `solver.ts`, `layout.ts` (autoPlaceStars), `editing.ts` (addItem, moveElement, eraseElement, removeLine, setDirection), `presets.ts`, `casePresets.ts`. Tests sit beside the code (`*.test.ts`, 68 tests); `npm test` also runs in the deploy workflow.

## Geometry
Card 200x200 user units, quadrant 100x100, order TL, TR, BL, BR. `orient()` turns quadrants clockwise; a card point turns (x,y) to (200-y, x). `rotateCard(card, n)` turns quadrants and lines together.

## Card rules (never break)
- Black-hole quadrant holds only a nebula background.
- Meteoroids have 8 directions.
- Max 2 stars per quadrant (two of the same type is allowed).
- Lines stay inside one quadrant, joining only its stars and corners.
- Every star must reach a corner (`cardProblems`); an invalid card is an illegal move.

## Scoring readings
See `RULES_ASSUMPTIONS.md`. Nebula, black-hole depth [0,1,3,5], connections 2 per shared line end, stars per chain, meteoroid flight.

## UI conventions
- `.palette` class styles tiles and toolbar buttons (42px; zoom 1.3 at >=1100px wide, card 440px instead of 320px).
- Card art ids must stay unique per page: never put `<defs>`/ids inside a per-card `<svg>`; add art as a file in `src/assets/` instead.
- Quarter turns (button, key, drag snap) play a 160ms spin via `element.animate`.
- Touch detection: `TOUCH` (`pointer: coarse`) in CardEditor; handles always show on touch, fade in near the pointer otherwise.
- Floating UI (tour, controls panel) uses `createPortal` to `document.body` so `.palette` zoom does not leak in.
- localStorage keys (wrap in try/catch): `os-tour-seen`, `os-solver-tour-seen` (first-visit tours), `os-deck` (saved playground cards, Card[]).

## Working style
Terse replies. Check UI changes in the browser before saying they work. Add a skipped/risk line only when it is relevant and useful, not on every reply.
