import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, PointerEvent as RPointerEvent, ReactNode } from 'react';
import { CardSvg } from './CardSvg';
import { useScrollRow } from './scrollRow';
import { autoPlaceStars } from '../logic/layout';
import { GAME_CARDS } from '../logic/gameCards';
import { consistentWith, displayCard } from '../logic/consistent';
import type { Card } from '../logic/types';

// Cards that ship with the game (transcribed from photos), plus the user's own saved in localStorage.
export const DEFAULT_CARDS: Card[] = GAME_CARDS.map((g) => autoPlaceStars(g.card));

const KEY = 'os-deck';
export const loadCustom = (): Card[] => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
};
export const storeCustom = (d: Card[]) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(d));
  } catch {
    /* storage blocked (private mode): the deck lasts this visit only */
  }
};

type Filter = 'all' | 'default' | 'custom';

type Q = Card['quadrants'][number];
const star = (t: string) => (q: Q) => q.stars.filter((s) => s.type === t).length;
// Filter menu rows: each counts something on a card. Last choice is "max or more".
const COUNTS: { key: string; label: string; short: string; max: number; count: (c: Card) => number }[] = [
  ...([
    ['bh', 'Black holes', 'Black', (q: Q) => (q.blackHole ? 1 : 0)],
    ['gold', 'Gold stars', 'Gold', star('gold')],
    ['lime', 'Lime stars', 'Lime', star('lime')],
    ['pink', 'Pink stars', 'Pink', star('pink')],
    ['teal', 'Teal stars', 'Teal', star('teal')],
    ['purple', 'Purple nebulas', 'Purple', (q: Q) => (q.background === 'nebula-purple' ? 1 : 0)],
    ['green', 'Green nebulas', 'Green', (q: Q) => (q.background === 'nebula-green' ? 1 : 0)],
    ['met', 'Meteoroids', 'Meteor', (q: Q) => (q.meteoroid ? 1 : 0)],
  ] as const).map(([key, label, short, per]) => ({ key, label, short, max: 3, count: (c: Card) => c.quadrants.reduce((n, q) => n + per(q), 0) })),
  { key: 'lines', label: 'Constellation lines', short: 'Lines', max: 6, count: (c: Card) => c.lines?.length ?? 0 },
];
const passes = (want: Record<string, number>, c: Card) =>
  COUNTS.every((f) => !(f.key in want) || (want[f.key] === f.max ? f.count(c) >= f.max : f.count(c) === want[f.key]));

// Filter icon from the shared card symbols (SharedDefs is rendered once in App).
function FilterIcon({ k, size, style }: { k: string; size: number; style?: CSSProperties }) {
  let art: ReactNode;
  if (k === 'bh') art = <use href="#os-bh" x="4" y="4" width="92" height="92" />;
  else if (k === 'met') art = <use href="#os-met" width="100" height="100" transform="rotate(45 50 50)" />;
  else if (k === 'purple' || k === 'green') art = <rect x="10" y="10" width="80" height="80" rx="18" fill={`url(#os-neb-${k})`} />;
  else if (k === 'lines')
    art = (
      <>
        <line x1="22" y1="78" x2="78" y2="22" stroke="#fff" strokeWidth="7" strokeLinecap="round" />
        <circle cx="22" cy="78" r="12" fill="#ffe28a" />
        <circle cx="78" cy="22" r="12" fill="#ffe28a" />
      </>
    );
  else art = <use href={`#os-star-${k}`} width="100" height="100" />;
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} style={{ flex: 'none', display: 'block', pointerEvents: 'none', ...style }} aria-hidden>
      {art}
    </svg>
  );
}

const pipBtn: CSSProperties = { margin: 0, padding: 0, border: '1px solid #445', borderRadius: 6, background: 'transparent', color: 'inherit', font: 'inherit', cursor: 'pointer' };
// One filter row: ∅ then the icon repeated max times. Tap the nth for "exactly n" (last = n or more), tap the current value to clear.
// Press and drag along the row: the filter follows the pointer live and stays where it is released.
function Pips({ f, v, set, size }: { f: (typeof COUNTS)[number]; v: number | undefined; set: (v: number | undefined) => void; size: number }) {
  const row = useRef<HTMLDivElement>(null);
  const drag = useRef<{ start: number | undefined; n: number; moved: boolean } | null>(null);
  const at = (e: RPointerEvent) => {
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-n]');
    return el && row.current?.contains(el) ? Number(el.dataset.n) : null;
  };
  return (
    <div
      ref={row}
      style={{ display: 'flex', alignItems: 'center', gap: 2, touchAction: 'none', userSelect: 'none' }}
      onPointerDown={(e) => {
        const n = at(e);
        if (n === null) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { start: v, n, moved: false };
        set(n);
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        const n = d && at(e);
        if (d && n !== null && n !== d.n) {
          d.n = n;
          d.moved = true;
          set(n);
        }
      }}
      onPointerUp={() => {
        const d = drag.current;
        if (d && !d.moved && d.start === d.n) set(undefined); // plain tap on the current value clears
        drag.current = null;
      }}
      onPointerCancel={() => (drag.current = null)}
    >
      {/* onClick only for keyboard (detail 0); pointer input is handled above */}
      <button
        type="button"
        data-n={0}
        title={`No ${f.label.toLowerCase()}`}
        aria-pressed={v === 0}
        onClick={(e) => e.detail === 0 && set(v === 0 ? undefined : 0)}
        style={{ ...pipBtn, width: size, height: size, borderRadius: '50%', fontSize: 13, background: v === 0 ? '#5aff9a' : 'transparent', color: v === 0 ? '#0b0d1a' : '#778' }}
      >
        ∅
      </button>
      {Array.from({ length: f.max }, (_, i) => i + 1).map((n) => (
        <button key={n} type="button" data-n={n} title={n === f.max ? `${n} or more ${f.label.toLowerCase()}` : `Exactly ${n} ${f.label.toLowerCase()}`} aria-pressed={v === n} onClick={(e) => e.detail === 0 && set(v === n ? undefined : n)} style={{ ...pipBtn, border: 0, padding: 1 }}>
          <FilterIcon k={f.key} size={size} style={{ opacity: v === undefined ? 0.4 : v >= n ? 1 : 0.12, transition: 'opacity .15s' }} />
        </button>
      ))}
      {v === f.max && <b style={{ color: '#5aff9a', fontSize: 13 }}>+</b>}
    </div>
  );
}

// Deck browser with an All / Game / Custom filter, plus a Matches chip when a drawn card is given. Click a card to pick it; custom cards get a × when onRemove is given.
export function DeckView({ custom, onPick, onRemove, pickTitle, initial = 'all', drawn, grid }: { custom: Card[]; onPick: (c: Card) => void; onRemove?: (c: Card) => void; pickTitle: string; initial?: Filter; drawn?: Card; grid?: boolean }) {
  const [filter, setFilter] = useState<Filter>(initial);
  const [match, setMatch] = useState(false);
  const [menu, setMenu] = useState(false);
  const [two, setTwo] = useState(false); // tablet / landscape phone: rows in two columns
  const [mid, setMid] = useState(false); // below 900px: menu centered on the deck panel (header row is centered in it)
  const [up, setUp] = useState<number | null>(null); // menu opens above the button (deck near the screen bottom): px from the header's bottom to the button's top
  const menuRef = useRef<HTMLDivElement>(null);
  // Overlay menu: closes on Escape or a press outside the deck header.
  useEffect(() => {
    if (!menu) return;
    const down = (e: PointerEvent) => { if (!menuRef.current?.contains(e.target as Node)) setMenu(false); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(false); };
    document.addEventListener('pointerdown', down);
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('pointerdown', down); document.removeEventListener('keydown', key); };
  }, [menu]);
  const [want, setWant] = useState<Record<string, number>>({}); // filter row key -> wanted count; missing = any
  const row = useScrollRow();
  const all = [
    ...(filter === 'custom' ? [] : DEFAULT_CARDS.map((card) => ({ card, mine: false }))),
    ...(filter === 'default' ? [] : custom.map((card) => ({ card, mine: true }))),
  ].filter(({ card }) => passes(want, card));
  const nWant = Object.keys(want).length;
  const on = match && drawn;
  // Each card shown in its best-looking turn; with Matches on, a turn that lines up with the drawn card.
  const shown = (on ? all.filter(({ card }) => consistentWith(drawn, card)) : all).map((e) => ({ ...e, card: displayCard(e.card, on ? drawn : undefined) }));
  const chip = (on: boolean, onClick: () => void, label: string, n: number, title?: string) => (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      title={title}
      style={{
        margin: 0, padding: '2px 10px', fontSize: 12, lineHeight: '16px', borderRadius: 999, cursor: 'pointer',
        border: '1px solid #556', background: on ? '#5aff9a' : 'transparent', color: on ? '#0b0d1a' : 'inherit',
      }}
    >
      {label} ({n})
    </button>
  );
  const tab = (f: Filter, label: string, n: number) => chip(filter === f, () => setFilter(f), label, n);
  // Same panel as the Galaxy hand: one sideways-scrolling row of 80px cards, or a grid (grid prop).
  return (
    <div style={{ width: 0, minWidth: '100%', padding: '8px 12px', background: '#0c0b26', border: '1px solid #445', borderRadius: 10, boxSizing: 'border-box' }}>
      <div ref={menuRef} role="group" aria-label="Deck filter" style={{ position: 'relative', display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
        <b style={{ flexBasis: '100%', fontSize: 13, color: '#aab' }}>Deck</b>
        {tab('all', 'All', DEFAULT_CARDS.length + custom.length)}
        {tab('default', 'Game', DEFAULT_CARDS.length)}
        {tab('custom', 'Custom', custom.length)}
        {drawn && chip(match, () => setMatch(!match), 'Matches', all.filter(({ card }) => consistentWith(drawn, card)).length, 'Only cards holding everything on the drawn card (any rotation)')}
        <button
          type="button"
          aria-expanded={menu}
          onClick={(e) => {
            // open upward when there is less room below (above the fixed phone tab bar) than the menu needs, and more above
            const b = e.currentTarget.getBoundingClientRect();
            const nav = document.querySelector('.app-nav');
            const floor = nav && getComputedStyle(nav).position === 'fixed' ? nav.getBoundingClientRect().top : window.innerHeight;
            const head = e.currentTarget.offsetParent?.getBoundingClientRect(); // header row may wrap, so anchor to the button itself
            setUp(floor - b.bottom < 400 && b.top > floor - b.bottom ? (head ? head.bottom - b.top : 0) : null);
            setTwo(window.innerWidth >= 620 && window.innerWidth < 900);
            setMid(window.innerWidth < 900);
            setMenu(!menu);
          }}
          style={{ margin: 0, padding: '2px 10px', fontSize: 12, lineHeight: '16px', borderRadius: 999, cursor: 'pointer', border: '1px solid #556', background: nWant ? '#b9a4ff' : 'transparent', color: nWant ? '#0b0d1a' : 'inherit' }}
        >
          Filter{nWant ? ` (${nWant})` : ''} {menu ? '▴' : '▾'}
        </button>
        {menu && (
          <div
            role="group"
            aria-label="Filter by count"
            // bring the whole menu into view (below: above the fixed phone tab bar)
            ref={(el) => el?.scrollIntoView({ block: 'nearest' })}
            style={{ scrollMarginBottom: 'calc(90px + env(safe-area-inset-bottom))', scrollMarginTop: 8, display: 'grid', gridTemplateColumns: two ? 'repeat(2, minmax(0, 1fr))' : 'repeat(auto-fill, minmax(min(300px, 100%), 1fr))', gap: '6px 16px', position: 'absolute', ...(up !== null ? { bottom: up + 6 } : { top: 'calc(100% + 6px)' }), ...(mid ? { left: '50%', transform: 'translateX(-50%)' } : { right: 0 }), width: mid ? '100%' /* header row: a bit narrower than the panel (its padding) */ : 'max(100%, min(372px, 100vw - 32px))', boxSizing: 'border-box', zIndex: 30, /* wide enough for the longest pip row (lines), grows leftward from the deck's right edge */ padding: 8, background: '#0c0b26', border: '1px solid #556', borderRadius: 8, boxShadow: '0 8px 24px rgba(0,0,0,.6)' }}>
            {/* invisible tail: page gets room to scroll the menu's last rows above the tab bar */}
            {up === null && <div aria-hidden style={{ position: 'absolute', top: '100%', left: 0, width: 1, height: 'calc(90px + env(safe-area-inset-bottom))', pointerEvents: 'none' }} />}
            {COUNTS.map((f) => (
              <div key={f.key} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
                <span title={f.label} style={{ width: 52, flex: 'none', fontSize: 12, color: '#aab' }}>{f.short}</span>
                <Pips f={f} v={want[f.key]} size={f.key === 'lines' ? 28 : 32} set={(n) => setWant((w) => { const next = { ...w, [f.key]: n }; if (n === undefined) delete next[f.key]; return next as Record<string, number>; })} />
              </div>
            ))}
            <button type="button" disabled={!nWant} onClick={() => setWant({})} style={{ justifySelf: 'start', margin: 0, padding: '2px 10px', fontSize: 12, borderRadius: 999, cursor: nWant ? 'pointer' : 'default', opacity: nWant ? 1 : 0.4, border: '1px solid #556', background: 'transparent', color: 'inherit' }}>
              Clear filters
            </button>
          </div>
        )}
      </div>
      {shown.length === 0 && (
        <p style={{ fontSize: 13, color: '#aab', margin: '6px 0 0' }}>{nWant ? 'No card fits these filters.' : match ? 'No card holds everything on the drawn card.' : 'No saved cards yet. Use the save button in the Card Forge.'}</p>
      )}
      {/* padding keeps the × badge (6px above a card) inside the clip */}
      <div {...row} style={grid ? { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, 80px)', justifyContent: 'center', gap: 10, padding: shown.length ? '10px 10px 10px' : 0 } : { ...row.style, padding: shown.length ? '10px 8px 4px' : 0 }}>
          {shown.map(({ card, mine }) => (
            <div key={`${mine ? 'm' : 'g'}${card.id}`} className={grid ? 'deck-zoom' : undefined} style={{ position: 'relative', flex: 'none' }}>
              <div
                role="button"
                tabIndex={0}
                title={pickTitle}
                style={{ cursor: 'pointer', borderRadius: 6, outline: mine ? '1px dashed #b9a4ff' : undefined }}
                onClick={() => onPick(card)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') onPick(card);
                }}
              >
                <CardSvg card={autoPlaceStars(card)} size={80} />
              </div>
              {mine && onRemove && (
                <button
                  type="button"
                  aria-label="Remove from deck"
                  title="Remove from deck"
                  onClick={() => onRemove(card)}
                  style={{
                    position: 'absolute', top: -6, right: -6, margin: 0, padding: 0, width: 18, height: 18, borderRadius: '50%',
                    border: '1px solid #fff', background: '#c8324a', color: '#fff', fontSize: 12, lineHeight: '14px', cursor: 'pointer',
                  }}
                >
                  ×
                </button>
              )}
            </div>
          ))}
      </div>
    </div>
  );
}
