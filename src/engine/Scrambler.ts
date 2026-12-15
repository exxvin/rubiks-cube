// Random-move scrambles.  These are practice scrambles made of random legal moves, not
// WCA-regulation random-state scrambles.  Outer-face moves only.

import { ALL_AMOUNTS, OUTER_MOVES, algorithmToString, type FaceMove, type Move } from './Notation';

export const DEFAULT_SCRAMBLE_LENGTH = 20;

const AXIS: Record<FaceMove, 0 | 1 | 2> = { L: 0, R: 0, U: 1, D: 1, F: 2, B: 2 };

/**
 * Generates `length` random outer-face moves with no wasted moves:
 *  - never the same face twice in a row (R R', R R),
 *  - never a face again right after its opposite sandwiched on the same axis (R L R').
 * Every scramble is reachable by definition, so the resulting state is always legal.
 */
export function generateScramble(length: number = DEFAULT_SCRAMBLE_LENGTH, rng: () => number = Math.random): Move[] {
  if (!Number.isInteger(length) || length < 0) throw new RangeError('Scramble length must be a non-negative integer');
  const out: Move[] = [];
  for (let i = 0; i < length; i++) {
    const last = out[i - 1]?.base as FaceMove | undefined;
    const prev = out[i - 2]?.base as FaceMove | undefined;
    const candidates = OUTER_MOVES.filter(
      (f) => f !== last && !(last && prev && AXIS[f] === AXIS[last] && f === prev),
    );
    const base = candidates[Math.floor(rng() * candidates.length)];
    const amount = ALL_AMOUNTS[Math.floor(rng() * ALL_AMOUNTS.length)];
    out.push({ base, amount });
  }
  return out;
}

export function scrambleToString(moves: readonly Move[]): string {
  return algorithmToString(moves);
}
