// Helpers that read a cube in the "yellow on top" frame used by the Tier 2 lessons.
// All checks use the centre-normalised facelet string, so letters mean POSITIONS:
// 'U' = whatever colour the top centre is (yellow), 'D' = the bottom centre's colour (white), etc.

import { CubeState } from '../../engine/CubeState';
import type { Lesson } from '../curriculum';

export const SOLVED = 'UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB';

/** The cube after the setup and the first n solution moves. */
export function at(lesson: Lesson, n = 0): CubeState {
  return new CubeState().applySequence(lesson.setupMoves).applySequence(lesson.solutionMoves.slice(0, n));
}

export const f = (s: CubeState): string => s.toFaceletString();
/** Same pieces, described in the standard frame (cp[i] === i means "in its own slot"). */
export const canon = (s: CubeState): CubeState => CubeState.fromFaceletString(s.toFaceletString());

const same = (str: string, idx: number[]) => idx.every((i) => str[i] === SOLVED[i]);

export const CROSS = [28, 30, 32, 34, 25, 16, 52, 43];
export const D_CORNERS = [[29, 26, 15], [27, 44, 24], [33, 53, 42], [35, 17, 51]]; // DFR DLF DBL DRB
export const D_LAYER = [27, 28, 29, 30, 31, 32, 33, 34, 35, 24, 25, 26, 15, 16, 17, 51, 52, 53, 42, 43, 44];
export const MID_SLOTS = [[23, 12], [21, 41], [50, 39], [48, 14]]; // FR FL BL BR
const TOP_EDGES = [1, 3, 5, 7];
const TOP_EDGES_WITH_SIDES = [1, 3, 5, 7, 19, 10, 46, 37];

export const crossSolved = (s: string) => same(s, CROSS);
export const dCornersSolved = (s: string) => D_CORNERS.map((c) => same(s, c));
export const dLayerSolved = (s: string) => same(s, D_LAYER);
export const midSolved = (s: string) => MID_SLOTS.map((m) => same(s, m));
export const topEdgesAligned = (s: string) => same(s, TOP_EDGES_WITH_SIDES);
export const whiteEdgesUp = (s: string) => TOP_EDGES.filter((i) => s[i] === 'D').length;
export const yellowEdgesUp = (s: string) => TOP_EDGES.filter((i) => s[i] === 'U').length;

/** dot / L / line / cross, from which top edges show the top colour. */
export function crossShape(s: string): 'dot' | 'L' | 'line' | 'cross' | 'other' {
  const up = { B: s[1] === 'U', L: s[3] === 'U', R: s[5] === 'U', F: s[7] === 'U' };
  const n = Object.values(up).filter(Boolean).length;
  if (n === 0) return 'dot';
  if (n === 4) return 'cross';
  if (n === 2) return (up.L && up.R) || (up.F && up.B) ? 'line' : 'L';
  return 'other';
}
