import { useState } from 'react';
import { getInitialGameState } from '../GameActions';
import { Game } from './Game';
import { Instructions } from './Instructions';
import { DEFAULT_OPPONENT, OPPONENTS } from './opponents';
import { SCENARIOS } from './scenarios';

/** Null if the URL doesn't have a scenario, not even an unknown one */
function getScenarioParam(): string | null {
  return new URLSearchParams(window.location.search).get('scenario');
}

function getScenarioFromUrl(): string | null {
  const key = getScenarioParam();
  return key !== null && Object.hasOwn(SCENARIOS, key) ? key : null;
}

function createGame(scenario: string | null) {
  return scenario === null ? getInitialGameState() : SCENARIOS[scenario]!.createGame();
}

export function App() {
  /** Null for a normal new game */
  const [scenario, setScenario] = useState(getScenarioFromUrl);
  /** The menu is for trying things out, so it's hidden unless the URL has a scenario */
  const [hasMenu, setHasMenu] = useState(() => getScenarioParam() !== null);
  const [opponent, setOpponent] = useState(DEFAULT_OPPONENT);
  const [gameNumber, setGameNumber] = useState(0);
  const [initialState, setInitialState] = useState(() => createGame(scenario));

  const start = (key: string | null) => {
    setScenario(key);
    setInitialState(createGame(key));
    setGameNumber(gameNumber + 1);
  };

  const chooseScenario = (key: string | null) => {
    const url = new URL(window.location.href);
    if (key === null) url.searchParams.delete('scenario');
    else url.searchParams.set('scenario', key);
    window.history.replaceState(null, '', url);
    setHasMenu(key !== null);
    start(key);
  };

  return (
    <>
      <header>
        <label>
          Opponent{' '}
          <select value={opponent} onChange={(event) => setOpponent(event.target.value)}>
            {Object.entries(OPPONENTS).map(([key, { name }]) => (
              <option key={key} value={key}>
                {name}
              </option>
            ))}
          </select>
        </label>
        {hasMenu && (
          <label>
            Start from{' '}
            <select
              value={scenario ?? ''}
              onChange={(event) => chooseScenario(event.target.value || null)}
            >
              <option value="">New game</option>
              {Object.entries(SCENARIOS).map(([key, { name }]) => (
                <option key={key} value={key}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        )}
        <button type="button" onClick={() => start(scenario)}>
          {scenario === null ? 'New Game' : 'Restart'}
        </button>
      </header>
      {/* A new key discards everything from the previous game */}
      <Game
        key={gameNumber}
        initialState={initialState}
        chooseAction={OPPONENTS[opponent]!.chooseAction}
      />
      <Instructions />
    </>
  );
}
