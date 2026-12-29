/// <reference types="node" />
import { parseArgs } from 'node:util';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { getInitialGameState } from '../GameActions';
import { FastGame, ONGOING, TIE } from './FastGame';
import { createPlayer } from './players';
import { createRandom } from './random';

/**
 * Plays computer players against each other, to see which one is better:
 *
 *   npm run arena -- mcts:ms=100 careful --games 100
 *
 * See `createPlayer` for the kinds of players. They take turns going first.
 */

type Job = { names: [string, string]; games: number[]; seed: number };
type GameResult = { score: number; moves: number; winner: number; ms: [number, number]; actions: [number, number] };

/** Games that are longer than this count as a tie */
const MAX_MOVES = 1000;

function playGame({ names, seed }: Job, gameNumber: number): GameResult {
  const random = createRandom(seed + gameNumber * 7919);
  const players = names.map(createPlayer);
  const game = FastGame.from(getInitialGameState());
  /** Which of the players goes first */
  const first = gameNumber % 2;
  const ms: [number, number] = [0, 0];
  const actions: [number, number] = [0, 0];
  let moves = 0;
  for (; game.outcome === ONGOING && moves < MAX_MOVES; moves++) {
    const index = (game.turn + first) % 2 === 0 ? 0 : 1;
    const start = performance.now();
    const action = players[index]!(game, random);
    ms[index] += performance.now() - start;
    actions[index]++;
    game.play(action);
  }
  const winner = game.outcome === ONGOING ? TIE : game.outcome;
  const score = winner === TIE ? 0.5 : (winner + first) % 2 === 0 ? 1 : 0;
  return { score, moves, winner, ms, actions };
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      games: { type: 'string', default: '40' },
      workers: { type: 'string', default: '4' },
      seed: { type: 'string', default: '1' },
    },
  });
  const [nameA, nameB] = positionals;
  if (!nameA || !nameB) throw new Error('Usage: npm run arena -- <player> <player> [--games 40]');
  // Fail now if there's a mistake in either of them
  [nameA, nameB].forEach(createPlayer);

  const gameCount = Number(values.games);
  const workerCount = Math.min(Number(values.workers), gameCount);
  const results = await Promise.all(
    Array.from({ length: workerCount }, (_, i) => {
      const games = Array.from({ length: gameCount }, (_, game) => game).filter(
        (game) => game % workerCount === i,
      );
      const job: Job = { names: [nameA, nameB], games, seed: Number(values.seed) };
      return new Promise<GameResult[]>((resolve, reject) => {
        const worker = new Worker(new URL(import.meta.url), { workerData: job });
        worker.once('message', resolve);
        worker.once('error', reject);
      });
    }),
  );
  report([nameA, nameB], results.flat());
}

function report(names: [string, string], results: GameResult[]) {
  const count = (matches: (result: GameResult) => boolean) => results.filter(matches).length;
  const sum = (get: (result: GameResult) => number) =>
    results.reduce((total, result) => total + get(result), 0);
  const n = results.length;
  const mean = sum(({ score }) => score) / n;

  // The 95% confidence interval (Wilson score), which is still reasonable for a few games
  const z = 1.96;
  const middle = (mean + z ** 2 / (2 * n)) / (1 + z ** 2 / n);
  const margin =
    (z * Math.sqrt((mean * (1 - mean)) / n + z ** 2 / (4 * n ** 2))) / (1 + z ** 2 / n);
  const percent = (value: number) => `${Math.round(100 * value)}%`;
  const msPerAction = (i: 0 | 1) => (sum(({ ms }) => ms[i]) / sum(({ actions }) => actions[i])).toFixed(1);

  console.log(
    [
      `${names[0]} vs ${names[1]}`,
      `  Score: ${percent(mean)} (95% sure it's ${percent(middle - margin)} to ${percent(middle + margin)})`,
      `  Won ${count(({ score }) => score === 1)}, lost ${count(({ score }) => score === 0)}, tied ${count(({ score }) => score === 0.5)}`,
      `  First to play won ${count(({ winner }) => winner === 0)}, second won ${count(({ winner }) => winner === 1)}`,
      `  ${Math.round(sum(({ moves }) => moves) / n)} actions per game, ${Math.max(...results.map(({ moves }) => moves))} in the longest`,
      `  Time per action: ${msPerAction(0)} ms vs ${msPerAction(1)} ms`,
    ].join('\n'),
  );
}

if (isMainThread) {
  await main();
} else {
  const job = workerData as Job;
  parentPort!.postMessage(job.games.map((game) => playGame(job, game)));
}
