import { useMemo, useState } from 'react';
import { CardEditor } from './CardEditor';
import { DeckView, loadCustom, storeCustom } from './deck';
import { cornerPoint } from './games/outerSpace/geometry';
import { RotateIcon } from './ControlsPanel';
import { autoPlaceStars } from './games/outerSpace/layout';
import { PRESETS } from './games/outerSpace/presets';
import { STAR_TYPES, quad } from './games/outerSpace/types';
import { cardProblems } from './games/outerSpace/validate';
import type { Card, Dir, Endpoint, Quadrant, Quadrants, Segment, Star } from './games/outerSpace/types';

const BGS: Quadrant['background'][] = ['space', 'nebula-purple', 'nebula-green'];
const DIRS: Dir[] = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];



const isEmpty = (c: Card) =>
  !c.lines?.length && c.quadrants.every((q) => q.background === 'space' && !q.blackHole && !q.meteoroid && !q.stars.length);
const blank = (): Card => ({ id: 1, quadrants: [quad(), quad(), quad(), quad()], lines: [] });
const pick = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)];

function randomCard(): Card {
  const quadrants = [0, 1, 2, 3].map(() => {
    const q = quad({ background: pick(BGS) });
    const r = Math.random();
    if (r < 0.25) {
      q.blackHole = true; // black hole quadrants hold nothing else (nebula background is fine)
    } else {
      if (r < 0.45) q.meteoroid = pick(DIRS);
      const stars: Star[] = [];
      if (Math.random() < 0.45) stars.push({ type: pick(STAR_TYPES), x: 30 + Math.random() * 40, y: 30 + Math.random() * 40 });
      if (stars.length && !q.meteoroid && Math.random() < 0.3) stars[0] = { ...stars[0], x: 35, y: 30 }, stars.push({ type: pick(STAR_TYPES.filter((t) => t !== stars[0].type)), x: 68, y: 70 });
      q.stars = stars as Quadrant['stars'];
    }
    return q;
  }) as Quadrants;

  // Every line stays inside one quadrant: star to star, and star to one of that quadrant's corners.
  const lines: Segment[] = [];
  quadrants.forEach((q, qi) => {
    if (!q.stars.length) return;
    const star = (i: number): Endpoint => ({ q: qi as 0 | 1 | 2 | 3, star: i });
    if (q.stars.length > 1) lines.push({ a: star(0), b: star(1) });
    lines.push({ a: star(q.stars.length - 1), b: cornerPoint(qi, Math.floor(Math.random() * 4)) });
  });
  return { id: Math.floor(Math.random() * 1000), quadrants, lines };
}

export default function Playground() {
  const [card, setCard] = useState<Card>(() => PRESETS[0].card);
  const [supermassive, setSupermassive] = useState(false);
  const [smRot, setSmRot] = useState(0);
  // Star layout uses the full card, so stars do not jump while lines appear and disappear on hover.
  const laidOut = useMemo(() => autoPlaceStars(card), [card]);
  const shown = laidOut;
  const problems = cardProblems(card);
  const [deck, setDeckRaw] = useState<Card[]>(loadCustom);
  const setDeck = (d: Card[]) => {
    setDeckRaw(d);
    storeCustom(d);
  };
  const load = (c: Card) => {
    setCard(c);
    setSupermassive(false);
  };
  const canSave = !problems.length && !supermassive && !isEmpty(card);

  const tools = (turn: (n: 1 | 3) => void) => (
    <>
          <button type="button" title="Random card" aria-label="Random card" onClick={() => {
            setCard(randomCard());
            setSupermassive(false);
          }}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden>
              <rect x="3" y="3" width="18" height="18" rx="4" />
              {[[8, 8], [16, 8], [12, 12], [8, 16], [16, 16]].map(([x, y]) => (
                <circle key={`${x}${y}`} cx={x} cy={y} r="1.4" fill="currentColor" stroke="none" />
              ))}
            </svg>
            <span className="lbl">Random</span>
          </button>
          <button type="button" title="Rotate card (R)" aria-label="Rotate card" onClick={() => turn(1)}>
            <RotateIcon />
            <span className="lbl">Rotate</span>
          </button>
          <button type="button" title="Clear the card" aria-label="Clear the card" onClick={() => {
            setCard(blank());
            setSupermassive(false);
          }}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6" />
            </svg>
            <span className="lbl">Clear</span>
          </button>
          <button type="button" title={canSave ? 'Save card to deck' : 'Only a valid, non-empty card can be saved'} aria-label="Save card to deck" disabled={!canSave} onClick={() => setDeck([...deck, { ...card, id: Date.now() }])}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <rect x="4" y="3" width="12" height="16" rx="2" />
              <path d="M8 21h10a2 2 0 0 0 2-2V7M10 8v6M7 11h6" />
            </svg>
            <span className="lbl">Save</span>
          </button>
    </>
  );
  // Validity pill and layout toggle sit centered under the card.
  const extra = (
    <div style={{ textAlign: 'center' }}>
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <span className={`pill ${problems.length ? 'error' : 'ok'}`} title={problems.join('; ')}>
          {problems.length ? '✗ Invalid card' : '✓ Valid card'}
        </span>
      </div>
      {problems.length > 0 && <p className="error" style={{ fontSize: 13, margin: '6px 0 0' }}>{problems.join('; ')}.</p>}
      <div style={{ marginTop: 12, textAlign: 'left' }}>
        <DeckView custom={deck} onPick={load} onRemove={(c) => setDeck(deck.filter((d) => d.id !== c.id))} pickTitle="Load into the editor" />
      </div>
    </div>
  );

  return (
    <div className="playground">
      <div className="preview">
        <CardEditor
          card={card}
          laidOut={laidOut}
          shown={shown}
          setCard={(c) => {
            setCard(c);
            if (!isEmpty(c)) setSupermassive(false); // adding anything turns it back into a normal card (turning a blank card does not)
          }}
          supermassive={supermassive}
          smRot={smRot}
          onTurn={(n) => setSmRot((r) => (r + n) % 4)}
          onSupermassive={() => {
            setCard(blank());
            setSupermassive(true);
          }}
          extra={extra}
          tools={tools}
        />
      </div>
    </div>
  );
}
