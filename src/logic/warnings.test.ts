import { expect, test } from 'vitest';
import { GAME_CARDS, cardWarnings } from './gameCards';

test('no game card gets a warning', () => {
  expect(GAME_CARDS.filter((g) => cardWarnings(g.card).length).map((g) => [g.card.id, cardWarnings(g.card)])).toEqual([]);
});

test('warns on two black holes and no stars', () => {
  const c = structuredClone(GAME_CARDS[0].card);
  c.quadrants.forEach((q, i) => Object.assign(q, { stars: [], meteoroid: undefined, blackHole: i < 2 }));
  c.lines = [];
  expect(cardWarnings(c)).toEqual(expect.arrayContaining(['2+ black holes', 'no stars']));
});
