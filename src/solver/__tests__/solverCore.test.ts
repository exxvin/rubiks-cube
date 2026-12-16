import { describe, it, expect, beforeAll } from 'vitest';
import { CubeState, SOLVED_FACELETS } from '../../engine/CubeState';
import { ALL_AMOUNTS, ALL_MOVE_BASES, algorithmToString, parseAlgorithm, type Move } from '../../engine/Notation';
import { initSolver, isSolverReady, solveFacelets, validateFacelets } from '../solverCore';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const randomAlg = (n: number, rng: () => number): Move[] =>
  Array.from({ length: n }, () => ({ base: ALL_MOVE_BASES[Math.floor(rng() * ALL_MOVE_BASES.length)], amount: ALL_AMOUNTS[Math.floor(rng() * 3)] }));

describe('before init', () => {
  it('refuses to solve until the tables are built', () => {
    expect(isSolverReady()).toBe(false);
    const r = solveFacelets(SOLVED_FACELETS);
    expect(r).toMatchObject({ ok: false, code: 'not-ready' });
  });
});

describe('validateFacelets', () => {
  it('accepts a reachable cube', () => {
    expect(validateFacelets(SOLVED_FACELETS)).toBeNull();
    expect(validateFacelets(new CubeState().applySequence(parseAlgorithm("R U F' M x")).toFaceletString())).toBeNull();
  });
  it('rejects malformed strings', () => {
    expect(validateFacelets(42)).toMatchObject({ code: 'invalid' });
    expect(validateFacelets('UUU')).toMatchObject({ code: 'invalid' });
    expect(validateFacelets('X'.repeat(54))).toMatchObject({ code: 'invalid' });
    expect(validateFacelets('U'.repeat(54))).toMatchObject({ code: 'invalid' }); // wrong colour counts
    const swappedCentres = [...SOLVED_FACELETS];
    [swappedCentres[4], swappedCentres[13]] = [swappedCentres[13], swappedCentres[4]];
    expect(validateFacelets(swappedCentres.join(''))).toMatchObject({ code: 'invalid' });
  });
  it('rejects cubes that cannot exist', () => {
    const edit = (changes: Record<number, string>) => {
      const a = [...SOLVED_FACELETS];
      for (const [i, c] of Object.entries(changes)) a[Number(i)] = c;
      return a.join('');
    };
    expect(validateFacelets(edit({ 8: 'R', 9: 'F', 20: 'U' }))).toMatchObject({ code: 'unsolvable' }); // twisted corner
    expect(validateFacelets(edit({ 5: 'R', 10: 'U' }))).toMatchObject({ code: 'unsolvable' }); // flipped edge
    expect(validateFacelets(edit({ 5: 'U', 10: 'F', 7: 'U', 19: 'R' }))).toMatchObject({ code: 'unsolvable' }); // swapped edges
  });
});

describe('solveFacelets (real cubejs)', () => {
  beforeAll(() => {
    initSolver();
    initSolver(); // idempotent
  }, 120_000);

  it('is ready after init', () => {
    expect(isSolverReady()).toBe(true);
  });

  it('gives an empty solution for a solved cube, including a rotated one', () => {
    expect(solveFacelets(SOLVED_FACELETS)).toEqual({ ok: true, moves: [] });
    const rotated = new CubeState().applySequence(parseAlgorithm("x y2 z'")).toFaceletString();
    expect(solveFacelets(rotated)).toEqual({ ok: true, moves: [] });
  });

  it('reports bad input as a structured error', () => {
    expect(solveFacelets('nope')).toMatchObject({ ok: false, code: 'invalid' });
    const twisted = [...SOLVED_FACELETS];
    [twisted[8], twisted[9], twisted[20]] = ['R', 'F', 'U'];
    expect(solveFacelets(twisted.join(''))).toMatchObject({ ok: false, code: 'unsolvable' });
  });

  it('solves scrambled cubes with outer-face moves only', () => {
    const rng = mulberry32(2026);
    for (let i = 0; i < 12; i++) {
      const start = new CubeState().applySequence(randomAlg(25, rng).filter((m) => 'UDLRFB'.includes(m.base)));
      const r = solveFacelets(start.toFaceletString());
      expect(r.ok, algorithmToString(randomAlg(0, rng))).toBe(true);
      if (!r.ok) continue;
      expect(r.moves.length).toBeGreaterThan(0);
      expect(r.moves.length).toBeLessThanOrEqual(25);
      for (const m of r.moves) expect('UDLRFB'.includes(m.base)).toBe(true);
      expect(start.clone().applySequence(r.moves).isSolved()).toBe(true);
    }
  }, 120_000);

  it('solves cubes that were rotated and had slices turned (the physical cube, not just its facelets)', () => {
    const rng = mulberry32(77);
    for (let i = 0; i < 15; i++) {
      const start = new CubeState().applySequence(randomAlg(30, rng)); // any move type, incl. M E S x y z and wide
      expect(start.validateLegality()).toBe(true);
      const r = solveFacelets(start.toFaceletString());
      expect(r.ok).toBe(true);
      if (!r.ok) continue;
      const end = start.clone().applySequence(r.moves);
      expect(end.isSolved()).toBe(true);
      expect(end.validateLegality()).toBe(true);
    }
  }, 120_000);

  it('does not mutate or rely on anything between calls', () => {
    const start = new CubeState().applySequence(parseAlgorithm("R U2 F' D L2 B"));
    const a = solveFacelets(start.toFaceletString());
    const b = solveFacelets(start.toFaceletString());
    expect(a).toEqual(b);
  });
});
