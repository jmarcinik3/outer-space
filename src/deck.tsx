import { useState } from 'react';
import { CardSvg } from './games/outerSpace/CardSvg';
import { autoPlaceStars } from './games/outerSpace/layout';
import { PRESETS } from './games/outerSpace/presets';
import type { Card } from './games/outerSpace/types';

// Cards that ship with the game (transcribed from photos), plus the user's own saved in localStorage.
export const DEFAULT_CARDS: Card[] = PRESETS.map((p) => p.card);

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

// Deck browser with an All / Game / Custom filter. Click a card to pick it; custom cards get a × when onRemove is given.
export function DeckView({ custom, onPick, onRemove, pickTitle, initial = 'all' }: { custom: Card[]; onPick: (c: Card) => void; onRemove?: (c: Card) => void; pickTitle: string; initial?: Filter }) {
  const [filter, setFilter] = useState<Filter>(initial);
  const shown = [
    ...(filter === 'custom' ? [] : DEFAULT_CARDS.map((card) => ({ card, mine: false }))),
    ...(filter === 'default' ? [] : custom.map((card) => ({ card, mine: true }))),
  ];
  const tab = (f: Filter, label: string, n: number) => (
    <button
      type="button"
      aria-pressed={filter === f}
      onClick={() => setFilter(f)}
      style={{
        margin: 0, padding: '2px 10px', fontSize: 12, borderRadius: 999, cursor: 'pointer',
        border: '1px solid #556', background: filter === f ? '#5aff9a' : 'transparent', color: filter === f ? '#0b0d1a' : 'inherit',
      }}
    >
      {label} ({n})
    </button>
  );
  return (
    <div>
      <div role="group" aria-label="Deck filter" style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
        <b style={{ fontSize: 13, color: '#aab', marginRight: 4 }}>Deck</b>
        {tab('all', 'All', DEFAULT_CARDS.length + custom.length)}
        {tab('default', 'Game', DEFAULT_CARDS.length)}
        {tab('custom', 'Custom', custom.length)}
      </div>
      {shown.length === 0 ? (
        <p style={{ fontSize: 13, color: '#aab', margin: '6px 0 0' }}>No saved cards yet. Use the save button in the card playground.</p>
      ) : (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
          {shown.map(({ card, mine }) => (
            <div key={`${mine ? 'm' : 'g'}${card.id}`} style={{ position: 'relative' }}>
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
                <CardSvg card={autoPlaceStars(card)} size={64} />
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
      )}
    </div>
  );
}
