import type { Card, ScorerId } from './types';
import { METEOROID_ANGLE as ANGLE, Q_ORIGIN, resolveEndpoint as resolve } from './geometry';
import type { P } from './geometry';

// Original stand-in art, not copies of the published artwork.
// Card space is 200x200; each quadrant is a 100x100 cell.

const STAR_RADIUS = 16; // constellation lines stop this far short of a star

// [light core, body] per star type. Shape differs per type too (see symbols).
const STAR_COLOR: Record<string, [string, string]> = {
  gold: ['#fff3c4', '#ffa51f'],
  lime: ['#f4ffb0', '#b8e62e'],
  pink: ['#ffd0e8', '#ff3d6a'],
  teal: ['#e0fffb', '#3fdcc9'],
};

function burst(n: number, R: number, r: number): string {
  const pts: string[] = [];
  for (let i = 0; i < n * 2; i++) {
    const ang = (Math.PI * i) / n - Math.PI / 2;
    const rad = i % 2 ? r : R;
    pts.push(`${(50 + rad * Math.cos(ang)).toFixed(1)},${(50 + rad * Math.sin(ang)).toFixed(1)}`);
  }
  return pts.join(' ');
}

function shorten(from: P, to: P, by: number): P {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const d = Math.hypot(dx, dy);
  return d <= by * 2 ? from : [from[0] + (dx / d) * by, from[1] + (dy / d) * by];
}

export function Defs() {
  return (
    <defs>
      <clipPath id="os-clip">
        <rect width="200" height="200" rx="14" />
      </clipPath>
      <linearGradient id="os-bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#262060" />
        <stop offset="1" stopColor="#15133f" />
      </linearGradient>
      <filter id="os-blur" x="-20%" y="-20%" width="140%" height="140%">
        <feGaussianBlur stdDeviation="4.5" />
      </filter>
      <filter id="os-glow" x="-60%" y="-60%" width="220%" height="220%">
        <feGaussianBlur stdDeviation="2" result="b" />
        <feMerge>
          <feMergeNode in="b" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
      <linearGradient id="os-neb-green" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#3be394" />
        <stop offset="1" stopColor="#17a98f" />
      </linearGradient>
      <linearGradient id="os-neb-purple" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#c04aa8" />
        <stop offset="0.5" stopColor="#7a58d6" />
        <stop offset="1" stopColor="#4d49c4" />
      </linearGradient>
      <linearGradient id="os-bh-stroke" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#dcd4f4" />
        <stop offset="1" stopColor="#8573c8" />
      </linearGradient>
      <linearGradient id="os-smbh-stroke" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#ffb347" />
        <stop offset="0.5" stopColor="#ff5a6e" />
        <stop offset="1" stopColor="#6f7cff" />
      </linearGradient>
      <linearGradient id="os-met-tail" gradientUnits="userSpaceOnUse" x1="80" y1="0" x2="4" y2="0">
        <stop offset="0" stopColor="#ff5a2a" />
        <stop offset="0.55" stopColor="#ff3a52" />
        <stop offset="1" stopColor="#9a5ad8" stopOpacity="0.5" />
      </linearGradient>
      <radialGradient id="os-met-head" cx="0.4" cy="0.38" r="0.65">
        <stop offset="0" stopColor="#ffd98a" />
        <stop offset="0.55" stopColor="#ffa236" />
        <stop offset="1" stopColor="#ff6a1f" />
      </radialGradient>
      {Object.entries(STAR_COLOR).map(([t, [core, body]]) => (
        <radialGradient key={t} id={`os-g-${t}`}>
          <stop offset="0" stopColor={core} />
          <stop offset="1" stopColor={body} />
        </radialGradient>
      ))}

      <symbol id="os-bh" viewBox="0 0 100 100">
        {[0, 1, 2, 3, 4].map((i) => (
          <ellipse
            key={i}
            cx="50"
            cy="50"
            rx={40 - i * 6}
            ry={28 - i * 4}
            transform={`rotate(${i * 28 - 20} 50 50)`}
            fill="none"
            stroke="url(#os-bh-stroke)"
            strokeWidth={5.5 - i * 0.7}
            strokeLinecap="round"
            strokeDasharray={`${74 - i * 9} 18`}
            opacity={0.95 - i * 0.1}
          />
        ))}
        <circle cx="50" cy="50" r="8" fill="#0a0820" />
      </symbol>

      <symbol id="os-smbh" viewBox="0 0 200 200">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <ellipse
            key={i}
            cx="100"
            cy="100"
            rx={88 - i * 12}
            ry={68 - i * 9}
            transform={`rotate(${i * 24 - 30} 100 100)`}
            fill="none"
            stroke="url(#os-smbh-stroke)"
            strokeWidth={9 - i}
            strokeLinecap="round"
            strokeDasharray={`${200 - i * 20} 36`}
            opacity={0.95 - i * 0.08}
          />
        ))}
        <circle cx="100" cy="100" r="22" fill="#03030f" />
      </symbol>

      {/* meteor direction east: glowing head, jagged flame tail (traced from the goal-card photo) */}
      <symbol id="os-met" viewBox="0 0 100 100">
        <circle cx="80" cy="50" r="11" fill="#ff5a2a" opacity="0.45" filter="url(#os-blur)" />
        <path d="M79.2 42.5L38.4 45.7L51.7 47.8L4 50.3L45.6 52.1L23.2 53.7L62.4 55.1L53.6 56.4L79.2 57.5Z" fill="url(#os-met-tail)" />
        <path d="M71.2 47.6L71.2 52.9L51.2 50.8Z" fill="#ff8a5a" opacity="0.7" />
        <circle cx="80" cy="50" r="7.5" fill="url(#os-met-head)" stroke="#ff7a2a" strokeWidth="0.8" />
      </symbol>

      {/* Four star shapes, each with its own color. */}
      <symbol id="os-star-gold" viewBox="0 0 100 100">
        <polygon
          points={burst(5, 46, 22)}
          fill="url(#os-g-gold)"
          stroke="#ffa51f"
          strokeWidth="6"
          strokeLinejoin="round"
        />
      </symbol>
      <symbol id="os-star-lime" viewBox="0 0 100 100">
        <path
          d="M50 4 Q50 50 96 50 Q50 50 50 96 Q50 50 4 50 Q50 50 50 4 Z"
          fill="url(#os-g-lime)"
          stroke="#b8e62e"
          strokeWidth="4"
          strokeLinejoin="round"
        />
      </symbol>
      <symbol id="os-star-pink" viewBox="0 0 100 100">
        <polygon
          points={burst(14, 46, 24)}
          fill="url(#os-g-pink)"
          stroke="#ff3d6a"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <circle cx="50" cy="50" r="10" fill="#ffe0e8" opacity="0.9" />
      </symbol>
      <symbol id="os-star-teal" viewBox="0 0 100 100">
        <polygon
          points={burst(8, 46, 11)}
          fill="url(#os-g-teal)"
          stroke="#3fdcc9"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <circle cx="50" cy="50" r="6" fill="#e0fffb" />
      </symbol>
    </defs>
  );
}

export function CardSvg({
  card,
  size = 240,
  supermassive = false,
  smRot = 0,
  focus,
}: {
  card: Card;
  size?: number;
  supermassive?: boolean;
  smRot?: number; // quarter turns of the supermassive artwork (the card's own rotation)
  focus?: ScorerId; // hovered goal: elements that goal does not score fade out
}) {
  const op = (...ids: ScorerId[]) => (focus && !ids.includes(focus) ? 0.12 : 1);
  const lines = (card.lines ?? []).flatMap((s, i) => {
    const a = resolve(card, s.a);
    const b = resolve(card, s.b);
    if (!a || !b) return [];
    return [
      {
        i,
        a: a.star ? shorten(a.p, b.p, STAR_RADIUS) : a.p,
        b: b.star ? shorten(b.p, a.p, STAR_RADIUS) : b.p,
      },
    ];
  });

  return (
    <svg viewBox="0 0 200 200" width={size} height={size} role="img" aria-label={`Card ${card.id}`}>
      <Defs />
      <g clipPath="url(#os-clip)">
        <rect width="200" height="200" fill="url(#os-bg)" />

        <g filter="url(#os-blur)" opacity={op('nebula')}>
          {card.quadrants.map((q, qi) =>
            q.background === 'space' ? null : (
              <rect
                key={qi}
                x={Q_ORIGIN[qi][0] + 3}
                y={Q_ORIGIN[qi][1] + 3}
                width="94"
                height="94"
                rx="24"
                opacity="0.92"
                fill={`url(#os-neb-${q.background === 'nebula-green' ? 'green' : 'purple'})`}
              />
            ),
          )}
        </g>

        <path d="M100 0V200M0 100H200" stroke="#ffffff" strokeOpacity="0.1" strokeWidth="1" />

        {card.quadrants.map((q, qi) => {
          const [ox, oy] = Q_ORIGIN[qi];
          return (
            <g key={qi}>
              {q.blackHole && <use href="#os-bh" x={ox + 8} y={oy + 8} width="84" height="84" opacity={op('blackHole')} />}
              {q.meteoroid && (
                <use
                  href="#os-met"
                  x={ox}
                  y={oy}
                  width="100"
                  height="100"
                  transform={`rotate(${ANGLE[q.meteoroid]} ${ox + 50} ${oy + 50})`}
                  opacity={op('meteoroid')}
                />
              )}
            </g>
          );
        })}

        {lines.map(({ i, a, b }) => (
          // connections score line ends, stars score chains: both goals keep the lines
          <line
            key={i}
            x1={a[0]}
            y1={a[1]}
            x2={b[0]}
            y2={b[1]}
            stroke="#f4f0e2"
            strokeOpacity="0.95"
            strokeWidth="1.7"
            strokeLinecap="round"
            opacity={op('connection', 'star')}
          />
        ))}

        {card.quadrants.map((q, qi) => {
          const [ox, oy] = Q_ORIGIN[qi];
          return q.stars.map((s, si) => (
            <use
              key={`${qi}-${si}`}
              href={`#os-star-${s.type}`}
              x={ox + s.x - 15}
              y={oy + s.y - 15}
              width="30"
              height="30"
              filter="url(#os-glow)"
              opacity={op('star', 'connection')}
            />
          ));
        })}

        {supermassive && (
          <g opacity={op('blackHole')}>
            <rect width="200" height="200" fill="#070a2a" />
            <use href="#os-smbh" width="200" height="200" transform={`rotate(${smRot * 90} 100 100)`} />
          </g>
        )}
      </g>
      <rect
        width="200"
        height="200"
        rx="14"
        fill="none"
        stroke="#ffffff"
        strokeOpacity="0.15"
        strokeWidth="1.5"
      />
    </svg>
  );
}
