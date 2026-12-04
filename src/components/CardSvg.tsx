import type { Card, ScorerId } from '../logic/types';
import { METEOROID_ANGLE as ANGLE, Q_ORIGIN, resolveEndpoint as resolve } from '../logic/geometry';
import type { P } from '../logic/geometry';

// Original stand-in art, not copies of the published artwork.
// Card space is 200x200; each quadrant is a 100x100 cell.

const STAR_RADIUS = 16; // constellation lines stop this far short of a star

function shorten(from: P, to: P, by: number): P {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const d = Math.hypot(dx, dy);
  return d <= by * 2 ? from : [from[0] + (dx / d) * by, from[1] + (dy / d) * by];
}

// Static art lives in src/assets/*.svg. Each file becomes a <symbol> (id from the file name, see symbolId); its own
// <defs> (gradients, filters) are hoisted beside it. card-defs.svg holds only shared defs (clip, background, blur, glow, nebulas).
const FILES = import.meta.glob<string>('../assets/*.svg', { query: '?raw', import: 'default', eager: true });
const symbolId = (name: string) =>
  name === 'card-defs' ? undefined : `os-${({ bh: 'bh', smbh: 'smbh', meteor: 'met' } as Record<string, string>)[name] ?? name}`;
const SYMBOLS = Object.entries(FILES)
  .map(([path, raw]) => {
    const id = symbolId(path.replace(/^.*\/|\.svg$/g, ''));
    const defs = raw.match(/<defs>([\s\S]*?)<\/defs>/)?.[1] ?? '';
    if (!id) return defs;
    const viewBox = raw.match(/viewBox="([^"]+)"/)![1];
    const body = raw.replace(/<defs>[\s\S]*?<\/defs>/, '').replace(/^\s*<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
    return `${defs}<symbol id="${id}" viewBox="${viewBox}">${body}</symbol>`;
  })
  .join('');

export function Defs() {
  return <defs dangerouslySetInnerHTML={{ __html: SYMBOLS }} />;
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
