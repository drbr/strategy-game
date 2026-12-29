import { useState } from 'react';
import { Game } from './Game';
import { SCENARIOS } from './scenarios';

const DEFAULT_SCENARIO = 'new';

function getScenarioFromUrl(): string {
  const key = new URLSearchParams(window.location.search).get('scenario');
  return key !== null && Object.hasOwn(SCENARIOS, key) ? key : DEFAULT_SCENARIO;
}

export function App() {
  const [scenario, setScenario] = useState(getScenarioFromUrl);
  const [gameNumber, setGameNumber] = useState(0);
  const [initialState, setInitialState] = useState(() => SCENARIOS[scenario]!.createGame());

  const start = (key: string) => {
    const url = new URL(window.location.href);
    if (key === DEFAULT_SCENARIO) url.searchParams.delete('scenario');
    else url.searchParams.set('scenario', key);
    window.history.replaceState(null, '', url);

    setScenario(key);
    setInitialState(SCENARIOS[key]!.createGame());
    setGameNumber(gameNumber + 1);
  };

  return (
    <>
      <header>
        <label>
          Start from{' '}
          <select value={scenario} onChange={(event) => start(event.target.value)}>
            {Object.entries(SCENARIOS).map(([key, { name }]) => (
              <option key={key} value={key}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <button type="button" onClick={() => start(scenario)}>
          Restart
        </button>
      </header>
      {/* A new key discards everything from the previous game */}
      <Game key={gameNumber} initialState={initialState} />
    </>
  );
}
