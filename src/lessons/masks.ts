// Which pieces a lesson shows, dims or highlights.  Pieces are identified by their HOME cell in the
// original solved cube (white top = +y, green front = +z, red right = +x), so a rule keeps pointing at
// the same piece wherever it travels.  Pure logic: no rendering.

import type { Vec3 } from '../engine/CubeState';

export type CubieVisualState = 'active' | 'dimmed' | 'highlighted';
export type PieceType = 'center' | 'edge' | 'corner';

export interface PieceSelector {
  /** Piece kinds to match (default: all). */
  types?: PieceType[];
  /** Home-cell coordinate(s) to match along an axis (default: any). */
  x?: number | number[];
  y?: number | number[];
  z?: number | number[];
}

export interface MaskRule {
  select: PieceSelector;
  state: CubieVisualState;
  /** Apply only from this step on (inclusive).  Default: always. */
  from?: number;
  /** ... and only up to this step (inclusive).  Default: always. */
  to?: number;
}

export const homeKey = (h: readonly number[]): string => h.join(',');
export const parseHomeKey = (key: string): Vec3 => key.split(',').map(Number) as Vec3;

/** The 26 home cells (everything except the hidden core). */
export const ALL_HOMES: readonly Vec3[] = (() => {
  const out: Vec3[] = [];
  for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) if (x || y || z) out.push([x, y, z]);
  return out;
})();

export function pieceType(h: readonly number[]): PieceType {
  const n = h.filter((v) => v !== 0).length;
  return n === 1 ? 'center' : n === 2 ? 'edge' : 'corner';
}

const inSet = (v: number, want: number | number[] | undefined) =>
  want === undefined || (Array.isArray(want) ? want.includes(v) : want === v);

export function matchesSelector(h: readonly number[], sel: PieceSelector): boolean {
  if (sel.types && !sel.types.includes(pieceType(h))) return false;
  return inSet(h[0], sel.x) && inSet(h[1], sel.y) && inSet(h[2], sel.z);
}

/**
 * State of every piece at `step`: start all active, apply the rules in order, then make the
 * `affected` pieces (the ones about to move / just moved) glow, but only where the rules left them active.
 */
export function computeCubieStates(
  rules: readonly MaskRule[],
  step: number,
  affected: Iterable<readonly number[]> = [],
): Map<string, CubieVisualState> {
  const states = new Map<string, CubieVisualState>(ALL_HOMES.map((h) => [homeKey(h), 'active']));
  for (const rule of rules) {
    if (rule.from !== undefined && step < rule.from) continue;
    if (rule.to !== undefined && step > rule.to) continue;
    for (const h of ALL_HOMES) if (matchesSelector(h, rule.select)) states.set(homeKey(h), rule.state);
  }
  for (const h of affected) {
    const key = homeKey(h);
    if (states.get(key) === 'active') states.set(key, 'highlighted');
  }
  return states;
}
