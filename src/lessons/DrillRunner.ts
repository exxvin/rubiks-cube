// Notation Mode: prompts a WCA move token, checks the learner's key press against it, gives corrective
// hints and tracks streak / accuracy.  Pure logic: no DOM, no rendering.

import { getTurnSpec, type CubeState, type Vec3 } from '../engine/CubeState';
import {
  ALL_AMOUNTS,
  OUTER_MOVES,
  ROTATION_MOVES,
  SLICE_MOVES,
  WIDE_MOVES,
  moveToString,
  type Move,
  type MoveBase,
} from '../engine/Notation';

export type DrillLevel = 'basic' | 'advanced' | 'all';

/** basic = the six faces; advanced = + slices and rotations; all = + wide turns.  Each with ', 2 and plain. */
export function drillPool(level: DrillLevel): Move[] {
  const bases: MoveBase[] = [...OUTER_MOVES];
  if (level !== 'basic') bases.push(...SLICE_MOVES, ...ROTATION_MOVES);
  if (level === 'all') bases.push(...WIDE_MOVES);
  return bases.flatMap((base) => ALL_AMOUNTS.map((amount) => ({ base, amount })));
}

const BASE_DESCRIPTION: Record<MoveBase, string> = {
  U: 'the top face', D: 'the bottom face', L: 'the left face', R: 'the right face', F: 'the front face', B: 'the back face',
  u: 'the top two layers', d: 'the bottom two layers', l: 'the left two layers',
  r: 'the right two layers', f: 'the front two layers', b: 'the back two layers',
  M: 'the middle slice between L and R (turns like L)',
  E: 'the middle slice between U and D (turns like D)',
  S: 'the slice between F and B (turns like F)',
  x: 'the whole cube (turns like R)', y: 'the whole cube (turns like U)', z: 'the whole cube (turns like F)',
};

const OPPOSITE: Partial<Record<MoveBase, MoveBase>> = { U: 'D', D: 'U', L: 'R', R: 'L', F: 'B', B: 'F' };

function directionText(amount: Move['amount']): string {
  return amount === 1 ? 'clockwise' : amount === -1 ? 'counter-clockwise' : 'a half turn';
}

/** e.g. "the right face, counter-clockwise" */
export function describeMove(move: Move): string {
  return `${BASE_DESCRIPTION[move.base]}, ${directionText(move.amount)}`;
}

/** What went wrong when `pressed` was typed for `expected`. */
export function hintFor(expected: Move, pressed: Move): string {
  const exp = moveToString(expected);
  const got = moveToString(pressed);
  if (expected.base === pressed.base) {
    if (expected.amount === 2) return `${exp} is a half turn: hold Shift while you press the key.`;
    if (pressed.amount === 2) return `That was a half turn (${got}). ${exp} is a single quarter turn.`;
    if (expected.amount === 1) return `That was ${got}, counter-clockwise. ${exp} has no apostrophe, so turn it clockwise.`;
    return `That was ${got}, clockwise. The apostrophe in ${exp} means counter-clockwise.`;
  }
  if (OPPOSITE[expected.base] === pressed.base) {
    return `${got} turns ${BASE_DESCRIPTION[pressed.base]}, the opposite of ${BASE_DESCRIPTION[expected.base]}. The target is ${exp}.`;
  }
  return `You turned ${BASE_DESCRIPTION[pressed.base]} (${got}). The target ${exp} turns ${BASE_DESCRIPTION[expected.base]}.`;
}

/** Home cells of the cubies that are currently inside the layer(s) the move would turn. */
export function homesInLayer(state: CubeState, move: Move): Vec3[] {
  const spec = getTurnSpec(move);
  const ai = { x: 0, y: 1, z: 2 }[spec.axis];
  return state
    .cubiePoses()
    .filter((p) => spec.layers.includes(p.position[ai]))
    .map((p) => p.home);
}

export interface DrillStats {
  attempts: number;
  correct: number;
  streak: number;
  bestStreak: number;
  /** correct / attempts, 0 when there are no attempts. */
  accuracy: number;
}

export interface DrillResult {
  correct: boolean;
  expected: Move;
  pressed: Move;
  /** Empty when correct. */
  hint: string;
}

export class NotationDrill {
  private readonly rng: () => number;
  private pool: Move[] = [];
  private current: Move | null = null;
  private attempts = 0;
  private correct = 0;
  private streak = 0;
  private best = 0;

  constructor(rng: () => number = Math.random) {
    this.rng = rng;
  }

  get active(): boolean {
    return this.current !== null;
  }

  /** The move the learner has to type now, or null when the drill is not running. */
  get target(): Move | null {
    return this.current;
  }

  get stats(): DrillStats {
    return {
      attempts: this.attempts,
      correct: this.correct,
      streak: this.streak,
      bestStreak: this.best,
      accuracy: this.attempts === 0 ? 0 : this.correct / this.attempts,
    };
  }

  /** Lets saved personal bests be restored later. */
  setBestStreak(n: number): void {
    this.best = Math.max(this.best, Math.max(0, Math.floor(n)));
  }

  /** Starts (or restarts) a session; the best streak is kept, the session counters reset. */
  start(level: DrillLevel): void {
    this.pool = drillPool(level);
    this.attempts = 0;
    this.correct = 0;
    this.streak = 0;
    this.current = null;
    this.current = this.pickNext();
  }

  stop(): void {
    this.current = null;
  }

  /** Checks a pressed move against the target.  Returns null if the drill is not running. */
  submit(pressed: Move): DrillResult | null {
    const expected = this.current;
    if (!expected) return null;
    this.attempts++;
    if (expected.base === pressed.base && expected.amount === pressed.amount) {
      this.correct++;
      this.streak++;
      this.best = Math.max(this.best, this.streak);
      this.current = this.pickNext();
      return { correct: true, expected, pressed, hint: '' };
    }
    this.streak = 0;
    return { correct: false, expected, pressed, hint: hintFor(expected, pressed) };
  }

  private pickNext(): Move {
    const prev = this.current ? moveToString(this.current) : null;
    const choices = this.pool.filter((m) => moveToString(m) !== prev);
    return choices[Math.floor(this.rng() * choices.length)];
  }
}
