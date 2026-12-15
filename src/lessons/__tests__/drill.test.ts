import { describe, it, expect } from 'vitest';
import { CubeState } from '../../engine/CubeState';
import { moveToString, parseAlgorithm, parseMove, type Move } from '../../engine/Notation';
import { CubeModel, cubieId } from '../../renderer/CubieMesh';
import { NotationDrill, describeMove, drillPool, hintFor, homesInLayer } from '../DrillRunner';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const mv = (t: string): Move => parseMove(t);

describe('drillPool', () => {
  it('has the expected sizes and tokens', () => {
    expect(drillPool('basic')).toHaveLength(18);
    expect(drillPool('advanced')).toHaveLength(36);
    expect(drillPool('all')).toHaveLength(54);
    const tokens = drillPool('all').map(moveToString);
    expect(new Set(tokens).size).toBe(54);
    for (const t of ["F'", 'R2', 'M', 'x2', "r'"]) expect(tokens).toContain(t);
    expect(drillPool('basic').map(moveToString)).not.toContain('M');
  });
});

describe('NotationDrill', () => {
  it('is inactive until started and ignores submissions', () => {
    const d = new NotationDrill(mulberry32(1));
    expect(d.active).toBe(false);
    expect(d.target).toBeNull();
    expect(d.submit(mv('R'))).toBeNull();
  });

  it('advances only on the matching move, tracks streak, best and accuracy', () => {
    const d = new NotationDrill(mulberry32(2));
    d.start('basic');
    expect(d.active).toBe(true);

    const first = d.target!;
    const wrong: Move = { base: first.base === 'U' ? 'D' : 'U', amount: 1 };
    const r1 = d.submit(wrong)!;
    expect(r1.correct).toBe(false);
    expect(r1.hint.length).toBeGreaterThan(0);
    expect(moveToString(d.target!)).toBe(moveToString(first)); // stays until answered
    expect(d.stats).toMatchObject({ attempts: 1, correct: 0, streak: 0, accuracy: 0 });

    for (let i = 0; i < 5; i++) {
      const t = d.target!;
      const r = d.submit({ ...t })!;
      expect(r.correct).toBe(true);
      expect(r.hint).toBe('');
      expect(moveToString(d.target!)).not.toBe(moveToString(t)); // never the same prompt twice in a row
    }
    expect(d.stats.streak).toBe(5);
    expect(d.stats.bestStreak).toBe(5);
    expect(d.stats.accuracy).toBeCloseTo(5 / 6);

    d.submit(wrong);
    expect(d.stats.streak).toBe(0);
    expect(d.stats.bestStreak).toBe(5);
  });

  it('a wrong amount on the right face is wrong too (R vs R\' vs R2)', () => {
    const d = new NotationDrill(() => 0);
    d.start('basic');
    const t = d.target!;
    const other: Move = { base: t.base, amount: t.amount === 2 ? 1 : 2 };
    expect(d.submit(other)!.correct).toBe(false);
  });

  it('keeps the best streak across sessions, resets the rest, and stop() deactivates', () => {
    const d = new NotationDrill(mulberry32(3));
    d.start('basic');
    for (let i = 0; i < 3; i++) d.submit({ ...d.target! });
    d.stop();
    expect(d.active).toBe(false);
    d.start('advanced');
    expect(d.stats).toMatchObject({ attempts: 0, correct: 0, streak: 0, bestStreak: 3 });
    d.setBestStreak(10);
    expect(d.stats.bestStreak).toBe(10);
  });

  it('only prompts moves from the chosen level', () => {
    const d = new NotationDrill(mulberry32(4));
    d.start('basic');
    for (let i = 0; i < 100; i++) {
      expect('UDLRFB'.includes(d.target!.base)).toBe(true);
      d.submit({ ...d.target! });
    }
  });
});

describe('hints', () => {
  it('explains half turns, direction and wrong faces', () => {
    expect(hintFor(mv('R2'), mv('R'))).toMatch(/Shift/);
    expect(hintFor(mv('R'), mv('R2'))).toMatch(/half turn/);
    expect(hintFor(mv('R'), mv("R'"))).toMatch(/counter-clockwise/);
    expect(hintFor(mv("R'"), mv('R'))).toMatch(/apostrophe/);
    expect(hintFor(mv('R'), mv('L'))).toMatch(/opposite/);
    const h = hintFor(mv('U'), mv('R'));
    expect(h).toMatch(/top face/);
    expect(h).toMatch(/right face/);
    expect(hintFor(mv('M'), mv('R'))).toMatch(/middle slice/);
  });
  it('describes moves', () => {
    expect(describeMove(mv("R'"))).toBe('the right face, counter-clockwise');
    expect(describeMove(mv('F2'))).toBe('the front face, a half turn');
    expect(describeMove(mv('M'))).toMatch(/^the middle slice.*clockwise$/);
  });
});

describe('homesInLayer / target highlighting', () => {
  it('counts cubies per layer type', () => {
    const s = new CubeState();
    expect(homesInLayer(s, mv('R'))).toHaveLength(9);
    expect(homesInLayer(s, mv("U'"))).toHaveLength(9);
    expect(homesInLayer(s, mv('M'))).toHaveLength(8);
    expect(homesInLayer(s, mv('r'))).toHaveLength(17);
    expect(homesInLayer(s, mv('x'))).toHaveLength(26);
  });

  it('follows the physical layer after the cube is turned', () => {
    const solvedR = new Set(homesInLayer(new CubeState(), mv('R')).map(String));
    const afterR = new CubeState().applySequence(parseAlgorithm('R2 R'));
    expect(new Set(homesInLayer(afterR, mv('R')).map(String))).toEqual(solvedR); // same cubies, just rotated
    const afterU = new CubeState().applySequence(parseAlgorithm('U'));
    expect(new Set(homesInLayer(afterU, mv('R')).map(String))).not.toEqual(solvedR);
    expect(homesInLayer(afterU, mv('R'))).toHaveLength(9);
  });

  it('highlights exactly the stickers of the target layer on the 3D model', () => {
    const model = new CubeModel();
    for (const h of homesInLayer(new CubeState(), mv('R'))) model.setCubieStickers(cubieId(...h), 'highlighted');
    let lit = 0;
    for (const c of model.cubies) for (const s of c.stickers.values()) if (s.material.emissiveIntensity > 0) lit++;
    expect(lit).toBe(21); // 4 corners x3 + 4 edges x2 + 1 centre
    model.resetAllStickers();
    for (const c of model.cubies) for (const s of c.stickers.values()) expect(s.material.emissiveIntensity).toBe(0);
  });
});
