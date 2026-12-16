// WCA notation: types, parser, inversion and wide/slice expansion.
// Pure TypeScript, no rendering or browser dependencies.

export type FaceMove = 'U' | 'D' | 'L' | 'R' | 'F' | 'B';
export type WideMove = 'u' | 'd' | 'l' | 'r' | 'f' | 'b';
export type SliceMove = 'M' | 'E' | 'S';
export type RotationMove = 'x' | 'y' | 'z';
export type MoveBase = FaceMove | WideMove | SliceMove | RotationMove;
export type MoveCategory = 'outer' | 'wide' | 'slice' | 'rotation';

/** 1 = clockwise quarter turn, 2 = half turn, -1 = counter-clockwise (prime). */
export type MoveAmount = 1 | 2 | -1;

export interface Move {
  readonly base: MoveBase;
  readonly amount: MoveAmount;
}

export const OUTER_MOVES: readonly FaceMove[] = ['U', 'D', 'L', 'R', 'F', 'B'];
export const WIDE_MOVES: readonly WideMove[] = ['u', 'd', 'l', 'r', 'f', 'b'];
export const SLICE_MOVES: readonly SliceMove[] = ['M', 'E', 'S'];
export const ROTATION_MOVES: readonly RotationMove[] = ['x', 'y', 'z'];
export const ALL_MOVE_BASES: readonly MoveBase[] = [
  ...OUTER_MOVES,
  ...WIDE_MOVES,
  ...SLICE_MOVES,
  ...ROTATION_MOVES,
];
export const ALL_AMOUNTS: readonly MoveAmount[] = [1, 2, -1];

export class NotationError extends Error {
  token: string;
  constructor(message: string, token: string) {
    super(message);
    this.name = 'NotationError';
    this.token = token;
  }
}

export function moveCategory(base: MoveBase): MoveCategory {
  if ((OUTER_MOVES as readonly string[]).includes(base)) return 'outer';
  if ((WIDE_MOVES as readonly string[]).includes(base)) return 'wide';
  if ((SLICE_MOVES as readonly string[]).includes(base)) return 'slice';
  return 'rotation';
}

const TOKEN_RE = /^([URFDLBurfdlbMESxyz]|[URFDLB]w)(2'|2|')?$/;

/** Parses one token such as `R`, `U'`, `F2`, `Rw` (normalised to `r`), `M'`, `x2`. `R2'` normalises to `R2`. */
export function parseMove(token: string): Move {
  const t = token.replace(/[’‘]/g, "'");
  const m = TOKEN_RE.exec(t);
  if (!m) throw new NotationError(`Invalid move token "${token}"`, token);
  let base = m[1];
  if (base.length === 2) base = base[0].toLowerCase(); // Rw -> r
  const suffix = m[2] ?? '';
  const amount: MoveAmount = suffix === "'" ? -1 : suffix === '' ? 1 : 2;
  return { base: base as MoveBase, amount };
}

/** Parses a whitespace-separated algorithm. Parentheses are ignored. Throws NotationError on bad tokens. */
export function parseAlgorithm(text: string): Move[] {
  const cleaned = text.replace(/[()]/g, ' ').trim();
  if (cleaned === '') return [];
  return cleaned.split(/\s+/).map(parseMove);
}

/** Non-throwing validation helper for UI input. */
export function validateAlgorithm(text: string): { valid: true; moves: Move[] } | { valid: false; error: string } {
  try {
    return { valid: true, moves: parseAlgorithm(text) };
  } catch (e) {
    return { valid: false, error: e instanceof Error ? e.message : String(e) };
  }
}

export function moveToString(move: Move): string {
  return move.base + (move.amount === 2 ? '2' : move.amount === -1 ? "'" : '');
}

export function algorithmToString(moves: readonly Move[]): string {
  return moves.map(moveToString).join(' ');
}

export function sameMove(a: Move, b: Move): boolean {
  return a.base === b.base && a.amount === b.amount;
}

export function invertMove(move: Move): Move {
  return { base: move.base, amount: move.amount === 2 ? 2 : ((-move.amount) as MoveAmount) };
}

export function invertAlgorithm(moves: readonly Move[]): Move[] {
  return moves.map(invertMove).reverse();
}

function scaleAmount(amount: MoveAmount, sign: 1 | -1): MoveAmount {
  return amount === 2 ? 2 : ((amount * sign) as MoveAmount);
}

/**
 * Each wide / slice move equals a combination of outer turns plus a whole-cube rotation
 * (all components share an axis, so they commute).  Sign is relative to the move's own direction.
 */
const EXPANSIONS: Partial<Record<MoveBase, ReadonlyArray<readonly [MoveBase, 1 | -1]>>> = {
  r: [['L', 1], ['x', 1]],
  l: [['R', 1], ['x', -1]],
  u: [['D', 1], ['y', 1]],
  d: [['U', 1], ['y', -1]],
  f: [['B', 1], ['z', 1]],
  b: [['F', 1], ['z', -1]],
  M: [['R', 1], ['L', -1], ['x', -1]],
  E: [['U', 1], ['D', -1], ['y', -1]],
  S: [['F', -1], ['B', 1], ['z', 1]],
};

/** Converts wide and slice moves into outer-face turns plus x/y/z rotations. Outer moves and rotations pass through. */
export function expandToOuterMoves(moves: readonly Move[]): Move[] {
  const out: Move[] = [];
  for (const mv of moves) {
    const parts = EXPANSIONS[mv.base];
    if (!parts) {
      out.push({ base: mv.base, amount: mv.amount });
      continue;
    }
    for (const [base, sign] of parts) out.push({ base, amount: scaleAmount(mv.amount, sign) });
  }
  return out;
}
