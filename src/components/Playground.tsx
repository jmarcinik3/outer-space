import { useEffect, useMemo, useRef, useState } from 'react';
import { CardEditor } from './CardEditor';
import { DeckView, loadCustom, storeCustom } from './deck';
import { cornerPoint } from '../logic/geometry';
import { RotateIcon, UndoIcon } from './ControlsPanel';
import { autoPlaceStars } from '../logic/layout';
import { DEFAULT_CARDS } from './deck';
import { STAR_TYPES, quad } from '../logic/types';
import { QNAME, cardProblems } from '../logic/validate';
import { cardWarnings } from '../logic/gameCards';
import type { Card, Dir, Endpoint, Quadrant, Quadrants, Segment, Star } from '../logic/types';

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

// Counts shown under the card (a detour's two halves count as one line).
function stats(c: Card) {
  const wps = new Set((c.lines ?? []).flatMap((l) => [l.a, l.b]).flatMap((e) => ('wp' in e ? [`${e.q}.${e.wp}`] : [])));
  return {
    stars: STAR_TYPES.map((t) => [t, c.quadrants.reduce((n, q) => n + q.stars.filter((s) => s.type === t).length, 0)] as const),
    lines: (c.lines?.length ?? 0) - wps.size,
    meteoroids: c.quadrants.filter((q) => q.meteoroid).length,
    blackHoles: c.quadrants.filter((q) => q.blackHole).length,
  };
}
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

type Snap = { card: Card; supermassive: boolean; smRot: number };

export default function Playground({ onTry }: { onTry?: (c: Card) => void }) {
  const [card, setCardRaw] = useState<Card>(() => DEFAULT_CARDS[0]);
  const [supermassive, setSmRaw] = useState(false);
  const [smRot, setSmRotRaw] = useState(0);
  // Undo history. Edits less than 500ms apart (a drag, a turn's card + rotation) make one step.
  const [past, setPast] = useState<Snap[]>([]);
  const [future, setFuture] = useState<Snap[]>([]);
  const lastEdit = useRef(0);
  const now: Snap = { card, supermassive, smRot };
  const record = () => {
    // oxlint-disable-next-line react/purity -- record() runs only from event handlers, never during render
    const t = performance.now();
    if (t - lastEdit.current > 500) setPast((p) => [...p.slice(-99), now]);
    lastEdit.current = t;
    setFuture([]);
  };
  const setCard = (c: Card) => {
    record();
    setCardRaw(c);
  };
  const setSupermassive = (b: boolean) => {
    record();
    setSmRaw(b);
  };
  const apply = (s: Snap) => {
    setCardRaw(s.card);
    setSmRaw(s.supermassive);
    setSmRotRaw(s.smRot);
    lastEdit.current = 0;
  };
  const undo = () => {
    const p = past.at(-1);
    if (!p) return;
    setPast(past.slice(0, -1));
    setFuture([now, ...future]);
    apply(p);
  };
  const redo = () => {
    const f = future[0];
    if (!f) return;
    setFuture(future.slice(1));
    setPast([...past, now]);
    apply(f);
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || !(e.ctrlKey || e.metaKey) || !/^[zy]$/i.test(e.key)) return;
      e.preventDefault();
      if (e.key.toLowerCase() === 'y' || e.shiftKey) redo();
      else undo();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // Star layout uses the full card, so stars do not jump while lines appear and disappear on hover.
  const laidOut = useMemo(() => autoPlaceStars(card), [card]);
  const shown = laidOut;
  const problems = cardProblems(card);
  const warnings = problems.length ? [] : cardWarnings(card); // legal, but unlike any game card
  const [hl, setHl] = useState<number | null>(null); // quadrant of the hovered problem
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
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden><use href="#os-icon-random" /></svg>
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
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden><use href="#os-icon-clear" /></svg>
            <span className="lbl">Clear</span>
          </button>
          <button type="button" title={canSave ? 'Save card to deck' : 'Only a valid, non-empty card can be saved'} aria-label="Save card to deck" disabled={!canSave} onClick={() => setDeck([...deck, { ...card, id: Date.now() }])}>
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden><use href="#os-icon-save" /></svg>
            <span className="lbl">Save</span>
          </button>
          <button type="button" title="Undo (Ctrl+Z)" aria-label="Undo" disabled={!past.length} onClick={undo}>
            <UndoIcon />
          </button>
          <button type="button" title="Redo (Ctrl+Y)" aria-label="Redo" disabled={!future.length} onClick={redo}>
            <UndoIcon redo />
          </button>
          {onTry && (
            <button type="button" title={canSave ? 'Add this card to the Solver hand' : 'Only a valid, non-empty card can be tried'} aria-label="Try in Solver" disabled={!canSave} onClick={() => onTry(card)}>
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
                <circle cx="12" cy="12" r="8" />
                <circle cx="12" cy="12" r="3" />
                <path d="M12 1v4M12 19v4M1 12h4M19 12h4" />
              </svg>
              <span className="lbl">Try in Solver</span>
            </button>
          )}
    </>
  );
  // Validity under the card: a pill when fine, else a list of problems (hover one to outline its quadrant).
  const st = stats(card);
  const extra = (
    <div style={{ textAlign: 'center' }}>
      {problems.length ? (
        <div className="problems" role="alert">
          <b>✗ {plural(problems.length, 'problem')}</b>
          <ul>
            {problems.map((p) => (
              <li key={p} onMouseEnter={() => setHl(QNAME.findIndex((n) => p.startsWith(n)))} onMouseLeave={() => setHl(null)}>
                {p[0].toUpperCase() + p.slice(1)}
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <span className={`pill ${warnings.length ? 'warn' : 'ok'}`} title={warnings.join('; ')}>
          {warnings.length ? `⚠ Unlike game cards: ${warnings.join(', ')}` : '✓ Valid card'}
        </span>
      )}
      {!supermassive && (
        <div className="card-stats">
          {st.stars.map(([t, n]) => (
            <span key={t} title={`${t} stars`}>
              <i className={`dot-${t}`} />
              {n}
            </span>
          ))}
          <span>{plural(st.lines, 'line')}</span>
          <span>{plural(st.meteoroids, 'meteoroid')}</span>
          <span>{plural(st.blackHoles, 'black hole')}</span>
        </div>
      )}
    </div>
  );
  const deckEl = (sidebar: boolean) => <DeckView custom={deck} onPick={load} onRemove={(c) => setDeck(deck.filter((d) => d.id !== c.id))} pickTitle="Load into the editor" drawn={card} grid={sidebar} />;

  return (
    <div className="playground">
      <div className="preview">
        <CardEditor
          card={card}
          laidOut={laidOut}
          shown={shown}
          setCard={(c) => {
            setCard(c);
            if (!isEmpty(c)) setSmRaw(false); // adding anything turns it back into a normal card (turning a blank card does not)
          }}
          supermassive={supermassive}
          smRot={smRot}
          onTurn={(n) => {
            record();
            setSmRotRaw((r) => (r + n) % 4);
          }}
          onSupermassive={() => {
            setCard(blank());
            setSupermassive(true);
          }}
          extra={extra}
          deck={deckEl}
          hl={hl}
          tools={tools}
        />
      </div>
    </div>
  );
}
