// Cubie-based cube state: 8 corners, 12 edges, 6 centers.
// Move tables are derived once at load time from 3D sticker geometry, so no permutation
// tables are hand-typed.  Facelet order follows the Kociemba / cubejs `URFDLB` convention.

import { ALL_MOVE_BASES, type Move, type MoveBase } from './Notation';

export class FaceletError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FaceletError';
  }
}

interface Pieces {
  cp: number[]; // cp[slot] = corner cubie in that slot (0..7)
  co: number[]; // twist 0..2
  ep: number[]; // ep[slot] = edge cubie in that slot (0..11)
  eo: number[]; // flip 0..1
  centers: number[]; // centers[position] = which centre piece sits there (face index, URFDLB)
}

const FACE_LETTERS = 'URFDLB';
const toColors = (s: string): number[] => [...s].map((ch) => FACE_LETTERS.indexOf(ch));

// Cubie colours, listed with the U/D (or F/B) colour first, clockwise.
const CORNER_COLOR = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'].map(toColors);
const EDGE_COLOR = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'].map(toColors);

// Facelet indices (U 0-8, R 9-17, F 18-26, D 27-35, L 36-44, B 45-53) of each slot, same order as above.
const CORNER_FACELETS = [
  [8, 9, 20], [6, 18, 38], [0, 36, 47], [2, 45, 11],
  [29, 26, 15], [27, 44, 24], [33, 53, 42], [35, 17, 51],
];
const EDGE_FACELETS = [
  [5, 10], [7, 19], [3, 37], [1, 46], [32, 16], [28, 25],
  [30, 43], [34, 52], [23, 12], [21, 41], [50, 39], [48, 14],
];

export const SOLVED_FACELETS = [...FACE_LETTERS].map((c) => c.repeat(9)).join('');

// ---------- geometry (used only to derive the move tables) ----------

type Vec = [number, number, number];

function faceletGeometry(idx: number): { pos: Vec; n: Vec } {
  const f = Math.floor(idx / 9);
  const k = idx % 9;
  const r = Math.floor(k / 3);
  const c = k % 3;
  switch (f) {
    case 0: return { pos: [c - 1, 1, r - 1], n: [0, 1, 0] };
    case 1: return { pos: [1, 1 - r, 1 - c], n: [1, 0, 0] };
    case 2: return { pos: [c - 1, 1 - r, 1], n: [0, 0, 1] };
    case 3: return { pos: [c - 1, -1, 1 - r], n: [0, -1, 0] };
    case 4: return { pos: [-1, 1 - r, c - 1], n: [-1, 0, 0] };
    default: return { pos: [1 - c, 1 - r, -1], n: [0, 0, -1] };
  }
}

const GEOM = Array.from({ length: 54 }, (_, i) => faceletGeometry(i));
const GEOM_INDEX = new Map<string, number>(GEOM.map((g, i) => [`${g.pos}|${g.n}`, i]));

// 90-degree rotations (the direction of R, U and F turns, and their inverses)
const rx = (v: Vec): Vec => [v[0], v[2], -v[1]];
const rxi = (v: Vec): Vec => [v[0], -v[2], v[1]];
const ry = (v: Vec): Vec => [-v[2], v[1], v[0]];
const ryi = (v: Vec): Vec => [v[2], v[1], -v[0]];
const rz = (v: Vec): Vec => [v[1], -v[0], v[2]];
const rzi = (v: Vec): Vec => [-v[1], v[0], v[2]];

interface Primitive {
  rot: (v: Vec) => Vec;
  inLayer: (p: Vec) => boolean;
}
const all = () => true;
const PRIMITIVES: Record<MoveBase, Primitive> = {
  R: { rot: rx, inLayer: (p) => p[0] === 1 },
  L: { rot: rxi, inLayer: (p) => p[0] === -1 },
  M: { rot: rxi, inLayer: (p) => p[0] === 0 },
  r: { rot: rx, inLayer: (p) => p[0] >= 0 },
  l: { rot: rxi, inLayer: (p) => p[0] <= 0 },
  x: { rot: rx, inLayer: all },
  U: { rot: ry, inLayer: (p) => p[1] === 1 },
  D: { rot: ryi, inLayer: (p) => p[1] === -1 },
  E: { rot: ryi, inLayer: (p) => p[1] === 0 },
  u: { rot: ry, inLayer: (p) => p[1] >= 0 },
  d: { rot: ryi, inLayer: (p) => p[1] <= 0 },
  y: { rot: ry, inLayer: all },
  F: { rot: rz, inLayer: (p) => p[2] === 1 },
  B: { rot: rzi, inLayer: (p) => p[2] === -1 },
  S: { rot: rz, inLayer: (p) => p[2] === 0 },
  f: { rot: rz, inLayer: (p) => p[2] >= 0 },
  b: { rot: rzi, inLayer: (p) => p[2] <= 0 },
  z: { rot: rz, inLayer: all },
};

function quarterTurnFacelets(base: MoveBase): string {
  const { rot, inLayer } = PRIMITIVES[base];
  const out = [...SOLVED_FACELETS];
  for (let i = 0; i < 54; i++) {
    const { pos, n } = GEOM[i];
    if (!inLayer(pos)) continue;
    const j = GEOM_INDEX.get(`${rot(pos)}|${rot(n)}`);
    if (j === undefined) throw new Error('geometry error');
    out[j] = SOLVED_FACELETS[i];
  }
  return out.join('');
}

// ---------- facelets <-> pieces ----------

function parseFacelets(s: string): Pieces {
  if (s.length !== 54) throw new FaceletError(`Facelet string must be 54 characters, got ${s.length}`);
  const col: number[] = [];
  for (const ch of s) {
    const v = FACE_LETTERS.indexOf(ch);
    if (v < 0) throw new FaceletError(`Invalid facelet character "${ch}"`);
    col.push(v);
  }
  const cp: number[] = [];
  const co: number[] = [];
  const ep: number[] = [];
  const eo: number[] = [];
  for (let j = 0; j < 8; j++) {
    const c = CORNER_FACELETS[j].map((i) => col[i]);
    let o = 0;
    while (o < 3 && c[o] !== 0 && c[o] !== 3) o++;
    if (o === 3) throw new FaceletError(`Corner slot ${j} has no U/D colour`);
    const c1 = c[(o + 1) % 3];
    const c2 = c[(o + 2) % 3];
    const id = CORNER_COLOR.findIndex((cc) => cc[0] === c[o] && cc[1] === c1 && cc[2] === c2);
    if (id < 0) throw new FaceletError(`Corner slot ${j} has an impossible colour combination`);
    cp.push(id);
    co.push(o);
  }
  for (let j = 0; j < 12; j++) {
    const [a, b] = EDGE_FACELETS[j].map((i) => col[i]);
    let id = EDGE_COLOR.findIndex((ec) => ec[0] === a && ec[1] === b);
    let o = 0;
    if (id < 0) {
      id = EDGE_COLOR.findIndex((ec) => ec[0] === b && ec[1] === a);
      o = 1;
    }
    if (id < 0) throw new FaceletError(`Edge slot ${j} has an impossible colour combination`);
    ep.push(id);
    eo.push(o);
  }
  const centers = [0, 1, 2, 3, 4, 5].map((f) => col[9 * f + 4]);
  return { cp, co, ep, eo, centers };
}

function compose(a: Pieces, m: Pieces): Pieces {
  // "apply a, then m": the piece arriving in slot i comes from slot m[i]
  return {
    cp: m.cp.map((from) => a.cp[from]),
    co: m.cp.map((from, i) => (a.co[from] + m.co[i]) % 3),
    ep: m.ep.map((from) => a.ep[from]),
    eo: m.ep.map((from, i) => (a.eo[from] + m.eo[i]) % 2),
    centers: m.centers.map((from) => a.centers[from]),
  };
}

const solvedPieces = (): Pieces => parseFacelets(SOLVED_FACELETS);

const TABLES = new Map<string, Pieces>();
for (const base of ALL_MOVE_BASES) {
  const q = parseFacelets(quarterTurnFacelets(base));
  const q2 = compose(q, q);
  TABLES.set(`${base}1`, q);
  TABLES.set(`${base}2`, q2);
  TABLES.set(`${base}-1`, compose(q2, q));
}

// The 24 centre arrangements reachable by whole-cube rotations.
const ROTATION_CENTER_KEYS: Set<string> = (() => {
  const gens = [TABLES.get('x1')!.centers, TABLES.get('y1')!.centers];
  const seen = new Set<string>();
  const stack = [[0, 1, 2, 3, 4, 5]];
  while (stack.length) {
    const cur = stack.pop()!;
    const key = cur.join('');
    if (seen.has(key)) continue;
    seen.add(key);
    for (const g of gens) stack.push(g.map((from) => cur[from]));
  }
  return seen;
})();

const isPermutation = (p: number[], n: number): boolean =>
  p.length === n && new Set(p).size === n && p.every((v) => Number.isInteger(v) && v >= 0 && v < n);

function parity(p: number[]): number {
  let inv = 0;
  for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) if (p[i] > p[j]) inv++;
  return inv & 1;
}

const sameArray = (a: number[], b: number[]) => a.length === b.length && a.every((v, i) => v === b[i]);

// ---------- CubeState ----------

export class CubeState {
  cp: number[];
  co: number[];
  ep: number[];
  eo: number[];
  centers: number[];

  constructor() {
    const s = solvedPieces();
    this.cp = s.cp;
    this.co = s.co;
    this.ep = s.ep;
    this.eo = s.eo;
    this.centers = s.centers;
  }

  private assign(p: Pieces): void {
    this.cp = p.cp;
    this.co = p.co;
    this.ep = p.ep;
    this.eo = p.eo;
    this.centers = p.centers;
  }

  applyMove(move: Move): this {
    const table = TABLES.get(`${move.base}${move.amount}`);
    if (!table) throw new Error(`Unknown move ${move.base}${move.amount}`);
    this.assign(compose(this, table));
    return this;
  }

  applySequence(moves: readonly Move[]): this {
    for (const m of moves) this.applyMove(m);
    return this;
  }

  clone(): CubeState {
    const c = new CubeState();
    c.cp = [...this.cp];
    c.co = [...this.co];
    c.ep = [...this.ep];
    c.eo = [...this.eo];
    c.centers = [...this.centers];
    return c;
  }

  reset(): this {
    this.assign(solvedPieces());
    return this;
  }

  equals(other: CubeState): boolean {
    return (
      sameArray(this.cp, other.cp) &&
      sameArray(this.co, other.co) &&
      sameArray(this.ep, other.ep) &&
      sameArray(this.eo, other.eo) &&
      sameArray(this.centers, other.centers)
    );
  }

  /** Exactly the starting state, including the whole-cube orientation. */
  isIdentity(): boolean {
    return this.equals(new CubeState());
  }

  /** Every face is a single colour, in any whole-cube orientation. */
  isSolved(): boolean {
    return isPermutation(this.centers, 6) && this.toFaceletString() === SOLVED_FACELETS;
  }

  /**
   * 54-character URFDLB facelet string.  By default colours are relabelled by where each centre
   * currently sits, so a cube that has been rotated (x/y/z) or had slices turned is reported in the
   * standard reference frame that `cubejs` expects.  Pass `{ normalize: false }` for the raw colours.
   */
  toFaceletString(options: { normalize?: boolean } = {}): string {
    const out: number[] = new Array(54);
    for (let j = 0; j < 8; j++) {
      for (let k = 0; k < 3; k++) {
        out[CORNER_FACELETS[j][k]] = CORNER_COLOR[this.cp[j]][(k - this.co[j] + 3) % 3];
      }
    }
    for (let j = 0; j < 12; j++) {
      for (let k = 0; k < 2; k++) {
        out[EDGE_FACELETS[j][k]] = EDGE_COLOR[this.ep[j]][(k + this.eo[j]) % 2];
      }
    }
    for (let f = 0; f < 6; f++) out[9 * f + 4] = this.centers[f];

    const normalize = options.normalize ?? true;
    if (normalize && isPermutation(this.centers, 6)) {
      const where: number[] = [];
      this.centers.forEach((color, pos) => (where[color] = pos));
      return out.map((c) => FACE_LETTERS[where[c]]).join('');
    }
    return out.map((c) => FACE_LETTERS[c]).join('');
  }

  /** Parses a facelet string.  Throws FaceletError if pieces cannot be identified; use validateLegality() for reachability. */
  static fromFaceletString(s: string): CubeState {
    const p = parseFacelets(s);
    const c = new CubeState();
    c.assign(p);
    return c;
  }

  /** Human-readable reasons the state is not a reachable cube (empty if it is legal). */
  legalityErrors(): string[] {
    const errs: string[] = [];
    if (!isPermutation(this.centers, 6) || !ROTATION_CENTER_KEYS.has(this.centers.join(''))) {
      errs.push('Centres are not a valid whole-cube orientation');
    }
    if (!isPermutation(this.cp, 8)) errs.push('Corner permutation is invalid (missing or duplicate corner)');
    if (!isPermutation(this.ep, 12)) errs.push('Edge permutation is invalid (missing or duplicate edge)');
    if (errs.length) return errs;

    // Check twist, flip and parity in the centre-normalised frame, so rotations and slice turns are accepted.
    let n: CubeState;
    try {
      n = CubeState.fromFaceletString(this.toFaceletString());
    } catch {
      return ['Pieces cannot be identified in a standard frame'];
    }
    if (!isPermutation(n.cp, 8) || !isPermutation(n.ep, 12)) return ['Piece permutation is invalid'];
    if (n.co.reduce((a, b) => a + b, 0) % 3 !== 0) errs.push('Corner twist sum is not divisible by 3');
    if (n.eo.reduce((a, b) => a + b, 0) % 2 !== 0) errs.push('Edge flip sum is odd');
    if (parity(n.cp) !== parity(n.ep)) errs.push('Corner and edge permutation parity differ');
    return errs;
  }

  validateLegality(): boolean {
    return this.legalityErrors().length === 0;
  }
}
