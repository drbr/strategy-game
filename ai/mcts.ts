import { FastGame, ONGOING, Outcome, TIE } from './FastGame';

/**
 * Chooses actions with Monte Carlo tree search. It knows only the rules, with no strategy built in.
 *
 * The tree starts from the current game, and every node is an action that leads to a new position.
 * Each simulation:
 * 1. Selects a path down the tree, preferring actions that have done well or haven't been tried much
 * 2. Expands the tree with all of the actions from the position that it got to
 * 3. Plays random moves from there until the game is over (a "rollout")
 * 4. Adds the result to every node on the path
 *
 * It also keeps track of positions that are certain to be won or lost, so that it never overlooks a
 * win or loss which it has already found.
 */

export type SearchOptions = {
  /** Stop after this much time, in milliseconds */
  ms?: number;
  /** Stop after this many simulations */
  simulations?: number;
  /** Higher means trying more of the actions, and lower means focusing on the best ones so far */
  exploration?: number;
  /** Rollouts that take more moves than this count as a tie */
  maxRolloutMoves?: number;
  random?: () => number;
};

export type SearchResult = {
  action: number;
  simulations: number;
  /** The estimated chance of winning from 0 to 1, where a tie counts as half */
  value: number;
};

const DEFAULT_EXPLORATION = 2;
const DEFAULT_MAX_ROLLOUT_MOVES = 200;

/** Once there are this many nodes, it continues without adding more. They use about 20 MB. */
const MAX_NODES = 1_000_000;
/** Checking the time is slow, compared to a simulation */
const SIMULATIONS_PER_TIME_CHECK = 16;

/** The tree. Each node is an index into these arrays, and its children are all in a row. */
class Tree {
  readonly actions = new Uint16Array(MAX_NODES);
  readonly visits = new Int32Array(MAX_NODES);
  /** The total reward, for the player whose action led to the node */
  readonly rewards = new Float32Array(MAX_NODES);
  readonly firstChildren = new Int32Array(MAX_NODES);
  readonly childCounts = new Uint8Array(MAX_NODES);
  /** How the game is certain to end, if both players play their best. ONGOING if not known. */
  readonly outcomes = new Int8Array(MAX_NODES);
  size = 0;

  add(action: number, outcome: Outcome): void {
    const node = this.size++;
    this.actions[node] = action;
    this.visits[node] = 0;
    this.rewards[node] = 0;
    this.firstChildren[node] = 0;
    this.childCounts[node] = 0;
    this.outcomes[node] = outcome;
  }
}

/** Reused for every search, because it's slow to create */
let sharedTree: Tree | null = null;

const ROOT = 0;

function getReward(outcome: Outcome, player: number): number {
  return outcome === player ? 1 : outcome === TIE ? 0.5 : 0;
}

/** Finds a good action for the player whose turn it is. Throws if the game is over. */
export function search(game: FastGame, options: SearchOptions): SearchResult {
  const {
    ms = Infinity,
    simulations: maxSimulations = Infinity,
    exploration = DEFAULT_EXPLORATION,
    maxRolloutMoves = DEFAULT_MAX_ROLLOUT_MOVES,
    random = Math.random,
  } = options;
  if (ms === Infinity && maxSimulations === Infinity) throw new Error('The search needs a limit');
  if (game.outcome !== ONGOING) throw new Error('The game is over');

  const tree = (sharedTree ??= new Tree());
  tree.size = 0;
  tree.add(0, ONGOING);
  const { actions, visits, rewards, firstChildren, childCounts, outcomes } = tree;

  const current = new FastGame();
  const next = new FastGame();
  /** The nodes that this simulation has gone through, and the player who acts at each one */
  const path: number[] = [];
  const players: number[] = [];

  const expand = (node: number): void => {
    const nextActions = current.getActions();
    if (tree.size + nextActions.length > MAX_NODES) return;
    const first = tree.size;
    for (const action of nextActions) {
      next.copyFrom(current);
      next.play(action);
      tree.add(action, next.outcome);
    }
    firstChildren[node] = first;
    childCounts[node] = nextActions.length;
    updateOutcome(node, current.turn);
    // Nothing goes past a position that's certain, so the memory can be used again
    if (node !== ROOT && outcomes[node] !== ONGOING) {
      childCounts[node] = 0;
      tree.size = first;
    }
  };

  /** Works out whether the node is certain to be won, lost or tied, based on its children. */
  const updateOutcome = (node: number, player: number): void => {
    const first = firstChildren[node]!;
    const end = first + childCounts[node]!;
    let best: Outcome = 1 - player;
    let isCertain = true;
    for (let child = first; child < end; child++) {
      const outcome = outcomes[child]!;
      if (outcome === player) {
        outcomes[node] = player;
        return;
      }
      if (outcome === ONGOING) isCertain = false;
      else if (outcome === TIE) best = TIE;
    }
    if (isCertain) outcomes[node] = best;
  };

  const select = (node: number, player: number): number => {
    const first = firstChildren[node]!;
    const count = childCounts[node]!;
    // Actions that haven't been tried are assumed to be as good as this position is overall
    const parentVisits = visits[node]!;
    const parentValue =
      node === ROOT || parentVisits === 0 ? 0.5 : getValueForPlayer(node, player);
    const scale = (exploration * Math.sqrt(parentVisits + 1)) / count;

    let bestChild = first;
    let bestScore = -Infinity;
    // Starting anywhere makes it random which one is chosen when they're the same
    const start = Math.floor(random() * count);
    for (let i = 0; i < count; i++) {
      const child = first + ((start + i) % count);
      if (outcomes[child] === 1 - player) continue;
      const childVisits = visits[child]!;
      const value = childVisits === 0 ? parentValue : rewards[child]! / childVisits;
      const score = value + scale / (1 + childVisits);
      if (score > bestScore) {
        bestScore = score;
        bestChild = child;
      }
    }
    return bestChild;
  };

  /** `node` must be the last one on the path. */
  const getValueForPlayer = (node: number, player: number): number => {
    const value = rewards[node]! / visits[node]!;
    // The same player can act twice in a row, when they have to choose what to graduate
    return players[path.length - 2] === player ? value : 1 - value;
  };

  const rollout = (): Outcome => {
    for (let i = 0; i < maxRolloutMoves && current.outcome === ONGOING; i++) {
      current.play(current.getRandomAction(random));
    }
    return current.outcome === ONGOING ? TIE : current.outcome;
  };

  const simulate = (): void => {
    current.copyFrom(game);
    path.length = 0;
    players.length = 0;
    let node = ROOT;
    let outcome: Outcome;

    for (;;) {
      path.push(node);
      players.push(current.turn);
      // A new node gets one rollout before it's expanded, since most of them are never revisited
      const isNew = visits[node] === 0 && node !== ROOT;
      if (outcomes[node] === ONGOING && childCounts[node] === 0 && !isNew) expand(node);

      if (outcomes[node] !== ONGOING) {
        outcome = outcomes[node]!;
        break;
      }
      if (childCounts[node] === 0) {
        outcome = rollout();
        break;
      }
      node = select(node, current.turn);
      current.play(actions[node]!);
    }

    visits[ROOT]!++;
    for (let i = path.length - 1; i > 0; i--) {
      visits[path[i]!]!++;
      rewards[path[i]!]! += getReward(outcome, players[i - 1]!);
    }
    for (let i = path.length - 1; i > 0 && outcomes[path[i]!] !== ONGOING; i--) {
      updateOutcome(path[i - 1]!, players[i - 1]!);
    }
  };

  const endTime = performance.now() + ms;
  let simulations = 0;
  current.copyFrom(game);
  expand(ROOT);
  // With only one action, or a certain result, there's nothing left to think about
  while (childCounts[ROOT]! > 1 && outcomes[ROOT] === ONGOING && simulations < maxSimulations) {
    simulate();
    simulations++;
    if (simulations % SIMULATIONS_PER_TIME_CHECK === 0 && performance.now() >= endTime) break;
  }

  // The most visited action is a safer choice than the one with the best average, which might have
  // been lucky a few times. A certain loss is only for when there's nothing else.
  let best = firstChildren[ROOT]!;
  let bestScore = -Infinity;
  for (let i = 0; i < childCounts[ROOT]!; i++) {
    const child = firstChildren[ROOT]! + i;
    const outcome = outcomes[child]!;
    const score =
      outcome === game.turn
        ? Infinity
        : outcome === 1 - game.turn
          ? visits[child]! - 1e9
          : outcome === TIE && outcomes[ROOT] === TIE
            ? visits[child]! + 1e9
            : visits[child]!;
    if (score > bestScore) {
      bestScore = score;
      best = child;
    }
  }
  const value =
    outcomes[best] !== ONGOING
      ? getReward(outcomes[best]!, game.turn)
      : visits[best] === 0
        ? 0.5
        : rewards[best]! / visits[best]!;
  return { action: actions[best]!, simulations, value };
}
