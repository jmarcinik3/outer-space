import type { ReactNode } from 'react';
import { Defs } from './games/outerSpace/CardSvg';
import type { ScorerId } from './games/outerSpace/types';

// Vector redraws of the five goal cards (300 x 300 viewBox), traced from photos.
const NAVY = '#25285a';
const MINT = '#dde8e6';
const CREAM = '#f6e7de';
const INK = '#1d1b3b';

// Six-pointed star outline (hexagram), point up.
const starPts = (cx: number, cy: number, r: number) =>
  Array.from({ length: 12 }, (_, i) => {
    const a = (i * Math.PI) / 6 - Math.PI / 2;
    const rr = i % 2 ? r * 0.577 : r;
    return `${cx + rr * Math.cos(a)},${cy + rr * Math.sin(a)}`;
  }).join(' ');

// Red "nPT" badge; (x, y) is its top-left corner.
const Pt = ({ x, y, n }: { x: number; y: number; n: number }) => (
  <g>
    <rect x={x} y={y} width={37} height={21} rx={8} fill="url(#pt-grad)" />
    <text x={x + 8} y={y + 17} fontSize={17} fontWeight={600} fill="#fff">{n}</text>
    <text x={x + 17} y={y + 11} fontSize={9.5} fontWeight={700} fill="#fff">PT</text>
  </g>
);

const Txt = ({ x, y, children, anchor }: { x: number; y: number; children: string; anchor?: 'middle' }) => (
  <text x={x} y={y} textAnchor={anchor} fontSize={16} letterSpacing={1.6} fill={INK}>
    {children}
  </text>
);

function Frame({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <rect width={300} height={300} rx={14} fill={MINT} />
      <path d="M0 14a14 14 0 0 1 14-14h272a14 14 0 0 1 14 14v135H0z" fill={NAVY} />
      <text x={150} y={140} textAnchor="middle" fontSize={16} fontWeight={700} letterSpacing={2.5} fill={CREAM}>
        SCORING CARD
      </text>
      <text x={150} y={176} textAnchor="middle" fontSize={24} fontWeight={700} letterSpacing={3} fill={INK}>
        {title}
      </text>
      <line x1={50} x2={250} y1={188} y2={188} stroke={INK} strokeWidth={1.5} />
      {children}
    </>
  );
}

// Stack of n flat tiles, each with a small black hole; cx = x centre of the stack.
const Stack = ({ cx, n }: { cx: number; n: number }) => (
  <g>
    {Array.from({ length: n }, (_, i) => {
      const cy = 235.5 - i * 15.7;
      return (
        <g key={i}>
          <path
            d={`M${cx - 22} ${cy}L${cx} ${cy - 13.5}L${cx + 22} ${cy}L${cx} ${cy + 13.5}Z`}
            fill={MINT}
            stroke={INK}
            strokeWidth={2.2}
            strokeLinejoin="round"
          />
          <use href="#os-bh" x={cx - 7} y={cy - 2.5} width={15} height={15} />
        </g>
      );
    })}
  </g>
);

export function GoalCardSvg({ id, color, size = 150, onFlip }: { id: ScorerId; color: 'purple' | 'green'; size?: number; onFlip?: () => void }) {
  const neb = color === 'green' ? ['#4fae6c', '#1b8068'] : ['#a58bf0', '#5b3fc0'];
  let body: ReactNode;
  switch (id) {
    case 'nebula':
      body = (
        <Frame title="NEBULAS">
          <defs>
            <radialGradient id={`ng-${color}`} cx="0.6" cy="0.35" r="0.8">
              <stop offset="0" stopColor={neb[0]} />
              <stop offset="1" stopColor={neb[1]} />
            </radialGradient>
          </defs>
          <text x={55} y={61} textAnchor="middle" fontSize={15} letterSpacing={2} fill={CREAM}>ACTIVE</text>
          <text x={55} y={77} textAnchor="middle" fontSize={15} letterSpacing={2} fill={CREAM}>NEBULA</text>
          <rect x={110} y={26} width={80} height={80} rx={15} fill={`url(#ng-${color})`} stroke="#9a8fd0" strokeWidth={3.5} />
          {/* turn-over icon: click to flip the card */}
          <g onClick={(e) => { e.stopPropagation(); onFlip?.(); }} style={{ cursor: onFlip ? 'pointer' : undefined }}>
            <title>Turn the card over</title>
            <rect x={206} y={32} width={72} height={70} fill="transparent" />
            {/* traced from the photo in its own pixel space, then scaled onto the card */}
            <g transform="translate(241.5 63.5) scale(0.083) translate(-450 -375)" fill="none" strokeLinecap="round" strokeLinejoin="round">
              <rect x={233} y={158} width={434} height={434} rx={55} transform="rotate(18 450 375)" fill="#e2e1da" />
              {([['#25285a', 85], ['#f3e4dc', 40]] as const).map(([c, w]) => (
                <g key={c} stroke={c} strokeWidth={w}>
                  <path d="M158 318C110 285 85 215 175 192C260 172 390 195 452 238" />
                  <path d="M765 400C835 440 830 510 740 528C660 545 560 515 465 458M545 412L462 456L482 540" />
                </g>
              ))}
            </g>
          </g>
          <Pt x={44} y={209} n={1} />
          <Txt x={89} y={225}>PER QUADRANT</Txt>
          <Txt x={150} y={248} anchor="middle">IN ALL ACTIVE NEBULAS</Txt>
          <Txt x={150} y={271} anchor="middle">ADDED TO OR CREATED</Txt>
        </Frame>
      );
      break;
    case 'blackHole':
      body = (
        <Frame title="BLACK HOLES">
          <use href="#os-bh" x={92} y={-4} width={128} height={128} />
          <Stack cx={46} n={1} />
          <Stack cx={119} n={2} />
          <Stack cx={192} n={3} />
          <line x1={82} x2={82} y1={207} y2={253} stroke={INK} strokeWidth={2} strokeLinecap="round" />
          <line x1={155} x2={155} y1={207} y2={253} stroke={INK} strokeWidth={2} strokeLinecap="round" />
          <Pt x={25} y={258} n={1} />
          <Pt x={98} y={258} n={3} />
          <Pt x={172} y={258} n={5} />
          <text x={222} y={275} textAnchor="middle" fontSize={18} fontWeight={700} fill={INK}>+</text>
          <rect x={236} y={232} width={48} height={50} rx={4} fill="#0b0c2c" />
          <use href="#os-smbh" x={236} y={233} width={48} height={48} />
        </Frame>
      );
      break;
    case 'connection':
      body = (
        <Frame title="CONNECTIONS">
          {/* two cards side by side; their lines meet at the shared edge */}
          <g fill="none" stroke="#b6addf" strokeWidth={2.8}>
            <rect x={75.7} y={23.3} width={77} height={80.2} rx={7} />
            <rect x={152.7} y={23.3} width={77.1} height={80.2} rx={7} />
          </g>
          <g stroke="#efe9df" strokeWidth={2.6} strokeLinecap="round" fill="none">
            <path d="M78.5 26.2L152.7 103.5M115.6 64.9L152.7 23.3L227 102M189.9 62.7L152.7 103.5" />
          </g>
          <defs>
            <linearGradient id="con-ring" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#ff5a3c" />
              <stop offset="1" stopColor="#e8326e" />
            </linearGradient>
          </defs>
          <circle cx={152.7} cy={23.3} r={9.6} fill="none" stroke="url(#con-ring)" strokeWidth={2.4} />
          <circle cx={152.7} cy={103.5} r={9.6} fill="none" stroke="url(#con-ring)" strokeWidth={2.4} />
          <Pt x={109} y={221} n={2} />
          <Txt x={153} y={236}>PER</Txt>
          <Txt x={150} y={260} anchor="middle">CONNECTION</Txt>
        </Frame>
      );
      break;
    case 'star':
      body = (
        <Frame title="STARS">
          <g stroke="#f1ecf6" strokeWidth={2.6} strokeLinecap="round">
            <line x1={101} x2={132} y1={53.5} y2={53.5} />
            <line x1={177} x2={207} y1={53.5} y2={53.5} />
          </g>
          {[78.6, 154.5, 229.5].map((x) => (
            <g key={x}>
              <polygon points={starPts(x, 53.5, 21)} fill={NAVY} stroke="#c3b5ee" strokeWidth={2.5} strokeLinejoin="round" />
              <text x={x - 2} y={97} textAnchor="middle" fontSize={15} fontWeight={600} fill="#ff4a3a">+1</text>
            </g>
          ))}
          <Pt x={53} y={209} n={1} />
          <Txt x={97} y={225}>PER MATCHING</Txt>
          <Txt x={150} y={248} anchor="middle">STAR IN ALL CHAINS</Txt>
          <Txt x={150} y={271} anchor="middle">ADDED TO OR CREATED</Txt>
        </Frame>
      );
      break;
    case 'meteoroid':
      body = (
        <Frame title="METEOROIDS">
          {/* mirrored so the meteor flies west, as on the card */}
          <g transform="translate(313.8 0) scale(-1 1)">
            <use href="#os-met" x={71.9} y={-20} width={170} height={170} />
          </g>
          <Pt x={62} y={200} n={1} />
          <Txt x={106} y={216}>PER NEBULA</Txt>
          <Txt x={150} y={239} anchor="middle">TRAVELLED THROUGH,</Txt>
          <Pt x={58} y={248} n={2} />
          <Txt x={106} y={263}>IF IT ENTERS</Txt>
          <Txt x={150} y={286} anchor="middle">A BLACK HOLE</Txt>
        </Frame>
      );
  }
  return (
    <svg viewBox="0 0 300 300" width={size} height={size} fontFamily="system-ui, sans-serif">
      <Defs />
      <defs>
        <linearGradient id="pt-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ee4a3c" />
          <stop offset="1" stopColor="#d6286e" />
        </linearGradient>
      </defs>
      {body}
    </svg>
  );
}
