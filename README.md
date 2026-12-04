# Outer Space helper

Client-only helper for the card game Outer Space: a best-move solver and a card editor.
Vite + React + TypeScript, no backend.

**Live site:** https://jmarcinik3.github.io/outer-space/

## Features

Switch pages with the navigation bar (top on wide screens, bottom tab bar on phones).

**Galaxy** (best-move solver)
- Drag the waiting card around the galaxy; rotate it with the corner dots, the edge band, double-click / double-tap, R / Shift+R, or the rotate button.
- Green outline = legal. Illegal spots stripe the clashing quadrants red and show the reason at the bottom of the board.
- Zoom with the scroll wheel, pinch, or the magnifier buttons; pan by dragging empty space. Edges fade where there is more to see.
- Goal cards show what each adds right now; the best one glows gold. Click to put a goal in or out of play; hover to fade everything that goal ignores.
- Find best move tries every card in your hand and picks the highest-scoring legal spot.
- Hand: one scrolling row (swipe, or drag / scroll wheel with a mouse); pick the waiting card, add cards from the deck, remove cards. The last card can be placed too.

**Card Forge** (card editor)
- Build a card: drag stars, black holes, nebulas, meteoroids or a supermassive black hole onto quadrants; draw constellation lines between corners and stars.
- Random, rotate, clear and save buttons; saved cards go to the Custom deck (stored in the browser).
- A validity pill checks the card rules (every star must reach a corner, max 2 different stars per quadrant, ...).

Both pages have a guided tour (? button, opens on the first visit) and a keyboard-shortcuts panel.

## Development

```
npm install
npm run dev     # http://localhost:5173
npm test
npm run build   # static site in dist/ (relative paths, ready for GitHub Pages)
```

Every push to `main` runs the tests, then builds and deploys the site to GitHub Pages (`.github/workflows/deploy.yml`).

Layout: `src/logic/` (rules, scoring, solver, tests), `src/components/` (React views and card renderer), `src/assets/` (static SVG art, injected once as `<symbol>`s).

Rules readings the scorer assumes: see `RULES_ASSUMPTIONS.md`.
