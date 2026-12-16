// The actual solving, free of any worker plumbing so it can be tested directly.
// Input is the 54-character URFDLB facelet string from CubeState.toFaceletString() (centre-normalised).

import Cube from 'cubejs';
import { CubeState } from '../engine/CubeState';
import { parseAlgorithm, type Move } from '../engine/Notation';
import type { SolveErrorCode } from './protocol';

export type SolveResult = { ok: true; moves: Move[] } | { ok: false; code: SolveErrorCode; message: string };

let initialised = false;

/** Builds cubejs's lookup tables (takes a few seconds).  Safe to call more than once. */
export function initSolver(): void {
  if (initialised) return;
  Cube.initSolver();
  initialised = true;
}

export function isSolverReady(): boolean {
  return initialised;
}

const CENTRES: ReadonlyArray<readonly [number, string]> = [[4, 'U'], [13, 'R'], [22, 'F'], [31, 'D'], [40, 'L'], [49, 'B']];

const fail = (code: SolveErrorCode, message: string): SolveResult => ({ ok: false, code, message });

/** Checks the string is a well-formed, reachable cube in the standard frame.  Returns an error message or null. */
export function validateFacelets(facelets: unknown): { code: SolveErrorCode; message: string } | null {
  if (typeof facelets !== 'string') return { code: 'invalid', message: 'Facelets must be a string' };
  if (facelets.length !== 54) return { code: 'invalid', message: `Expected 54 facelets, got ${facelets.length}` };
  if (!/^[URFDLB]{54}$/.test(facelets)) return { code: 'invalid', message: 'Facelets may only contain U R F D L B' };
  for (const letter of 'URFDLB') {
    const n = [...facelets].filter((c) => c === letter).length;
    if (n !== 9) return { code: 'invalid', message: `Expected 9 ${letter} facelets, found ${n}` };
  }
  for (const [i, letter] of CENTRES) {
    if (facelets[i] !== letter) return { code: 'invalid', message: `Centre ${i} must be ${letter} (the string must be in the standard frame)` };
  }
  let state: CubeState;
  try {
    state = CubeState.fromFaceletString(facelets);
  } catch (e) {
    return { code: 'invalid', message: e instanceof Error ? e.message : String(e) };
  }
  const errors = state.legalityErrors();
  if (errors.length) return { code: 'unsolvable', message: errors.join('; ') };
  return null;
}

/** Solves a cube.  Returns outer-face moves (U D L R F B with ' and 2); an already-solved cube gives no moves. */
export function solveFacelets(facelets: unknown): SolveResult {
  if (!initialised) return fail('not-ready', 'The solver is still starting up');
  const problem = validateFacelets(facelets);
  if (problem) return { ok: false, ...problem };
  const start = CubeState.fromFaceletString(facelets as string);
  if (start.isSolved()) return { ok: true, moves: [] }; // cubejs would return a pointless long sequence here

  let text: unknown;
  try {
    text = Cube.fromString(facelets as string).solve();
  } catch (e) {
    return fail('internal', e instanceof Error ? e.message : String(e));
  }
  if (typeof text !== 'string' || text.trim() === '') return fail('internal', 'The solver found no solution');

  let moves: Move[];
  try {
    moves = parseAlgorithm(text);
  } catch (e) {
    return fail('internal', `Unreadable solution: ${e instanceof Error ? e.message : String(e)}`);
  }
  // Safety net: never hand back a sequence that does not actually solve this cube.
  if (!start.clone().applySequence(moves).isSolved()) return fail('internal', 'The solver returned a sequence that does not solve the cube');
  return { ok: true, moves };
}
