import { useState } from 'react';
import Playground from './Playground';
import SolverView from './SolverView';

export default function App() {
  const [view, setView] = useState<'solver' | 'cards'>('solver');
  return (
    <main>
      <h1>Outer Space</h1>
      <nav>
        <button onClick={() => setView('solver')}>Solver</button>{' '}
        <button onClick={() => setView('cards')}>Card playground</button>
      </nav>
      {view === 'cards' ? <Playground /> : <SolverView />}
    </main>
  );
}
