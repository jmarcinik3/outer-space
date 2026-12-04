import { expect, test } from 'vitest';
import { Board } from './board';
import { exampleState } from './exampleBoard';
import { solve } from './solver';
test('example board replays and has moves', () => {
  const s = exampleState();
  expect(() => Board.replay(s.placed, s.config)).not.toThrow();
  const r = solve(s, { top: 3 });
  expect(r.length).toBeGreaterThan(0);
  console.log(r.map((x) => x.explanation).join('\n'));
});
