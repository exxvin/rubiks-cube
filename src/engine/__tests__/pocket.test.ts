import { describe, it, expect } from 'vitest';
import { CubeState } from '../CubeState';
import { ALL_AMOUNTS, OUTER_MOVES, invertAlgorithm, parseAlgorithm, type Move } from '../Notation';
import { generateScramble } from '../Scrambler';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('Pocket Cube state', () => {
  it('starts solved and checks only corner permutation and orientation', () => {
    const state = new CubeState();
    expect(state.isPocketSolved()).toBe(true);

    [state.ep[0], state.ep[1]] = [state.ep[1], state.ep[0]];
    expect(state.isPocketSolved()).toBe(true);
    expect(new CubeState().applySequence(parseAlgorithm('x y z')).isPocketSolved()).toBe(true);

    state.applyMove({ base: 'R', amount: 1 });
    expect(state.isPocketSolved()).toBe(false);
  });

  it('every face turn and amount followed by its inverse restores the corners', () => {
    for (const base of OUTER_MOVES) {
      for (const amount of ALL_AMOUNTS) {
        const move: Move = { base, amount };
        const state = new CubeState().applyMove(move);
        state.applySequence(invertAlgorithm([move]));
        expect(state.isPocketSolved(), `${base}${amount}`).toBe(true);
      }
    }
  });

  it('an 11-move scramble followed by its reverse restores the solved corners', () => {
    const scramble = generateScramble(11, mulberry32(2026));
    const state = new CubeState().applySequence(scramble);
    expect(scramble).toHaveLength(11);
    expect(state.isPocketSolved()).toBe(false);

    state.applySequence(invertAlgorithm(scramble));
    expect(state.isPocketSolved()).toBe(true);
  });
});
