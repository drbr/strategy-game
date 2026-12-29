/** Like `Math.random`, but faster, and it always gives the same numbers for the same seed. */
export function createRandom(seed: number): () => number {
  let state = seed | 0;
  // This is the "mulberry32" algorithm
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
}
