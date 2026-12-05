import { useLayoutEffect, useRef, useState } from 'react';
import { SharedDefs } from './components/GoalCards';
import Playground from './components/Playground';
import SolverView from './components/SolverView';
import type { Card } from './logic/types';

type View = 'solver' | 'cards';

const SolverIcon = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
    <circle cx="12" cy="12" r="8" />
    <circle cx="12" cy="12" r="3" />
    <path d="M12 1v4M12 19v4M1 12h4M19 12h4" />
  </svg>
);
const CardsIcon = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden>
    <rect x="7" y="3" width="13" height="16" rx="2" />
    <path d="M4 7v12a2 2 0 0 0 2 2h10" />
  </svg>
);

const TABS: [View, string, () => React.JSX.Element][] = [
  ['solver', 'Galaxy', SolverIcon],
  ['cards', 'Card Forge', CardsIcon],
];

export default function App() {
  const [view, setView] = useState<View>('solver');
  const [tryCard, setTryCard] = useState<Card | null>(null); // Forge card sent to the Solver hand
  const navEl = useRef<HTMLElement>(null);
  // Span of the active tab inside the nav; the green bar and the green copy of the labels slide to it.
  const [span, setSpan] = useState({ left: 0, width: 0, total: 0 });
  useLayoutEffect(() => {
    const measure = () => {
      const nav = navEl.current!;
      const b = nav.querySelector<HTMLElement>('[aria-current="page"]')!;
      setSpan({ left: b.offsetLeft, width: b.offsetWidth, total: nav.clientWidth });
    };
    measure();
    requestAnimationFrame(() => navEl.current?.classList.add('ready')); // slide only after the first placement, not in from 0 on load
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [view]);
  const tab = (label: string, Icon: () => React.JSX.Element) => (
    <>
      <Icon />
      <span>{label}</span>
    </>
  );
  return (
    <>
      {/* Top bar on wide screens; on phones the tabs drop to a fixed bar at the bottom (see .app-nav in index.css). */}
      <header className="app-bar">
        <h1>Outer Space</h1>
        <nav ref={navEl} className="app-nav" aria-label="Main">
          {TABS.map(([id, label, Icon]) => (
            <button key={id} type="button" className="tab" aria-current={view === id ? 'page' : undefined} onClick={() => {
              setView(id);
              setTryCard(null);
              window.scrollTo(0, 0); // new tab starts at the top; the scroll also repaints away leftovers of the old tab on phones
            }}>
              {tab(label, Icon)}
            </button>
          ))}
          {/* Green copy of the labels, clipped to the bar's span: only what sits over the bar turns green, mid-slide too. */}
          <div className="app-nav-glow" aria-hidden style={{ clipPath: `inset(0 ${span.total - span.left - span.width}px 0 ${span.left}px)` }}>
            {TABS.map(([id, label, Icon]) => (
              <span key={id} className="tab">
                {tab(label, Icon)}
              </span>
            ))}
          </div>
          <div className="app-nav-bar" style={{ left: span.left, width: span.width }} />
        </nav>
      </header>
      <SharedDefs />
      <main>
        {view === 'cards' ? (
          <Playground
            onTry={(c) => {
              setTryCard(c);
              setView('solver');
              window.scrollTo(0, 0);
            }}
          />
        ) : (
          <SolverView incoming={tryCard} />
        )}
      </main>
    </>
  );
}
