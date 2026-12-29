import { useState } from 'react';
import { DEFAULT_EASING, EASING_GROUPS, getEasing, isEasingName } from './easings';
import { Game } from './Game';
import { SCENARIOS } from './scenarios';

const DEFAULT_SCENARIO = 'new';
const EASING_STORAGE_KEY = 'easing';

function getScenarioFromUrl(): string {
  const key = new URLSearchParams(window.location.search).get('scenario');
  return key !== null && Object.hasOwn(SCENARIOS, key) ? key : DEFAULT_SCENARIO;
}

function getSavedEasing(): string {
  const name = window.localStorage.getItem(EASING_STORAGE_KEY);
  return isEasingName(name) ? name : DEFAULT_EASING;
}

export function App() {
  const [scenario, setScenario] = useState(getScenarioFromUrl);
  const [easingName, setEasingName] = useState(getSavedEasing);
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

  const chooseEasing = (name: string) => {
    window.localStorage.setItem(EASING_STORAGE_KEY, name);
    setEasingName(name);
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
        <label>
          Easing{' '}
          <select value={easingName} onChange={(event) => chooseEasing(event.target.value)}>
            {Object.entries(EASING_GROUPS).map(([group, easings]) => (
              <optgroup key={group} label={group}>
                {Object.keys(easings).map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <button type="button" onClick={() => start(scenario)}>
          Restart
        </button>
      </header>
      {/* A new key discards everything from the previous game */}
      <Game key={gameNumber} initialState={initialState} easing={getEasing(easingName)} />
    </>
  );
}
