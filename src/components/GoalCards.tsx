import { Defs } from './CardSvg';
import type { ScorerId } from '../logic/types';

// Vector redraws of the five goal cards (300 x 300 viewBox), traced from photos: static files src/assets/goal-*.svg.
const FILE: Record<ScorerId, string> = { nebula: 'nebula', blackHole: 'blackhole', connection: 'connection', star: 'star', meteoroid: 'meteoroid' };

// Every gradient, filter and symbol the card art uses, rendered once in App: repeated ids in each <svg> broke on phones
// (the browser resolves url(#id) to the first copy, and once that copy is hidden, moved or redrawn, fills vanish).
export function SharedDefs() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden>
      <Defs />
    </svg>
  );
}

export function GoalCardSvg({ id, color, size = 150, onFlip }: { id: ScorerId; color: 'purple' | 'green'; size?: number; onFlip?: () => void }) {
  return (
    <svg viewBox="0 0 300 300" width={size} height={size}>
      <use href={`#os-goal-${FILE[id]}${id === 'nebula' ? `-${color}` : ''}`} width={300} height={300} />
      {/* turn-over icon (drawn in the file): click to flip the card */}
      {id === 'nebula' && (
        <rect x={206} y={32} width={72} height={70} fill="transparent" style={{ cursor: onFlip ? 'pointer' : undefined }} onClick={(e) => { e.stopPropagation(); onFlip?.(); }}>
          <title>Turn the card over</title>
        </rect>
      )}
    </svg>
  );
}
