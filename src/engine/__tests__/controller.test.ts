import { describe, it, expect } from 'vitest';
import { CubeState, getTurnSpec, rotateVec, type CubiePose } from '../CubeState';
import { MoveController, type ControllerEvent } from '../MoveController';
import { ALL_AMOUNTS, ALL_MOVE_BASES, algorithmToString, parseAlgorithm, type Move } from '../Notation';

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
  Array.from({ length: n }, () => ({
    base: ALL_MOVE_BASES[Math.floor(rng() * ALL_MOVE_BASES.length)],
    amount: ALL_AMOUNTS[Math.floor(rng() * 3)],
  }));

describe('MoveController', () => {
  it('updates state immediately, records history, and queues a paired token per move in FIFO order', () => {
    const c = new MoveController();
    const events: ControllerEvent[] = [];
    c.subscribe((e) => events.push(e));
    const alg = parseAlgorithm("R U R' F2 M x");
    c.enqueueMoves(alg);

    expect(c.state.equals(new CubeState().applySequence(alg))).toBe(true);
    expect(algorithmToString(c.moveHistory)).toBe("R U R' F2 M x");
    expect(c.pendingCount).toBe(6);
    expect(events.filter((e) => e === 'enqueue')).toHaveLength(6);

    const taken = [];
    for (let t = c.takeNextToken(); t; t = c.takeNextToken()) taken.push(t);
    expect(algorithmToString(taken.map((t) => t.move))).toBe("R U R' F2 M x");
    expect(taken.map((t) => t.seq)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(c.pendingCount).toBe(0);
  });

  it('undo reverts state and history and queues the inverse animation', () => {
    const c = new MoveController();
    expect(c.undo()).toBe(false);
    c.enqueueMoves(parseAlgorithm("R U F'"));
    expect(c.undo()).toBe(true);
    expect(algorithmToString(c.moveHistory)).toBe('R U');
    expect(c.state.equals(new CubeState().applySequence(parseAlgorithm('R U')))).toBe(true);
    // 3 original tokens + 1 inverse token
    const moves = [];
    for (let t = c.takeNextToken(); t; t = c.takeNextToken()) moves.push(t.move);
    expect(algorithmToString(moves)).toBe("R U F' F");
    c.undo();
    c.undo();
    expect(c.state.isIdentity()).toBe(true);
    expect(c.undo()).toBe(false);
  });

  it('resetImmediate clears state, history and pending, and emits snap', () => {
    const c = new MoveController();
    c.enqueueMoves(parseAlgorithm('R U R'));
    const events: ControllerEvent[] = [];
    c.subscribe((e) => events.push(e));
    c.resetImmediate();
    expect(c.state.isIdentity()).toBe(true);
    expect(c.moveHistory).toHaveLength(0);
    expect(c.pendingCount).toBe(0);
    expect(events).toContain('snap');
  });

  it('applyInstant changes the state without history by default, cancels pending, emits snap', () => {
    const c = new MoveController();
    c.enqueueMoves(parseAlgorithm('R U'));
    const events: ControllerEvent[] = [];
    c.subscribe((e) => events.push(e));
    const setup = parseAlgorithm("F D2 L'");
    c.applyInstant(setup);
    expect(c.pendingCount).toBe(0);
    expect(events).toEqual(['snap']);
    expect(algorithmToString(c.moveHistory)).toBe('R U');
    expect(c.state.equals(new CubeState().applySequence(parseAlgorithm("R U F D2 L'")))).toBe(true);

    c.applyInstant(parseAlgorithm('B'), { record: true });
    expect(algorithmToString(c.moveHistory)).toBe('R U B');
  });

  it('interruptAndClear drops pending animations, keeps the state, emits snap', () => {
    const c = new MoveController();
    c.enqueueMoves(parseAlgorithm('R U R'));
    const before = c.state.clone();
    const events: ControllerEvent[] = [];
    c.subscribe((e) => events.push(e));
    c.interruptAndClear();
    expect(c.pendingCount).toBe(0);
    expect(c.state.equals(before)).toBe(true);
    expect(c.moveHistory).toHaveLength(3);
    expect(events).toEqual(['snap']);
  });
});

describe('getTurnSpec', () => {
  const spec = (t: string) => getTurnSpec(parseAlgorithm(t)[0]);
  it('describes layers, axis and direction', () => {
    expect(spec('R')).toEqual({ axis: 'x', layers: [1], quarterTurns: -1 });
    expect(spec("R'")).toEqual({ axis: 'x', layers: [1], quarterTurns: 1 });
    expect(spec('R2').quarterTurns).toBe(-2);
    expect(spec('L')).toEqual({ axis: 'x', layers: [-1], quarterTurns: 1 });
    expect(spec('M').layers).toEqual([0]);
    expect(spec('r').layers).toEqual([0, 1]);
    expect(spec('x').layers).toEqual([-1, 0, 1]);
    expect(spec('U').axis).toBe('y');
    expect(spec('F').axis).toBe('z');
    expect(spec('S')).toEqual({ axis: 'z', layers: [0], quarterTurns: -1 });
  });
});

describe('CubeState.cubiePoses', () => {
  const det3 = (m: readonly number[]) =>
    m[0] * (m[4] * m[8] - m[5] * m[7]) - m[1] * (m[3] * m[8] - m[5] * m[6]) + m[2] * (m[3] * m[7] - m[4] * m[6]);
  const mulVec = (m: readonly number[], v: readonly number[]) => [0, 1, 2].map((r) => m[3 * r] * v[0] + m[3 * r + 1] * v[1] + m[3 * r + 2] * v[2]);
  const mulMat = (a: readonly number[], b: readonly number[]) =>
    [0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => a[3 * r] * b[c] + a[3 * r + 1] * b[3 + c] + a[3 * r + 2] * b[6 + c]));
  const IDENTITY = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const turnMatrix = (move: Move) => {
    const s = getTurnSpec(move);
    const cols = ([[1, 0, 0], [0, 1, 0], [0, 0, 1]] as const).map((e) => rotateVec([...e], s.axis, s.quarterTurns));
    return [0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => cols[c][r]));
  };
  const near = (a: readonly number[], b: readonly number[]) => a.every((v, i) => Math.abs(v - b[i]) < 1e-9);

  it('solved cube: every cubie at home with identity rotation', () => {
    const poses = new CubeState().cubiePoses();
    expect(poses).toHaveLength(26);
    for (const p of poses) {
      expect(p.position).toEqual(p.home);
      expect([...p.rotation]).toEqual(IDENTITY);
    }
  });

  it('every state gives 26 distinct cells and proper integer rotations', () => {
    const rng = mulberry32(31);
    for (let i = 0; i < 40; i++) {
      const poses = new CubeState().applySequence(randomAlg(30, rng)).cubiePoses();
      expect(new Set(poses.map((p) => p.position.join())).size).toBe(26);
      expect(new Set(poses.map((p) => p.home.join())).size).toBe(26);
      for (const p of poses) {
        expect(p.rotation.every((v) => Number.isInteger(v))).toBe(true);
        expect(det3(p.rotation)).toBe(1);
        // orthonormal: each row has exactly one +-1
        for (let r = 0; r < 3; r++) expect(p.rotation.slice(3 * r, 3 * r + 3).reduce((a, b) => a + Math.abs(b), 0)).toBe(1);
      }
    }
  });

  it('a single move turns exactly the cubies in its layers, by exactly its TurnSpec rotation', () => {
    const rng = mulberry32(77);
    for (const base of ALL_MOVE_BASES) {
      for (const amount of ALL_AMOUNTS) {
        const move: Move = { base, amount };
        const s = new CubeState().applySequence(randomAlg(25, rng));
        const before = s.cubiePoses();
        const after = s.clone().applyMove(move).cubiePoses();
        const spec = getTurnSpec(move);
        const ai = { x: 0, y: 1, z: 2 }[spec.axis];
        const R = turnMatrix(move);
        const byHome = new Map<string, CubiePose>(after.map((p) => [p.home.join(), p]));
        for (const b of before) {
          const a = byHome.get(b.home.join())!;
          if (spec.layers.includes(b.position[ai])) {
            expect(a.position, `${base}${amount}`).toEqual(rotateVec(b.position, spec.axis, spec.quarterTurns));
            if (!isCenterPose(b)) expect(near(a.rotation, mulMat(R, b.rotation)), `${base}${amount} rot`).toBe(true);
            else expect(near(mulVec(a.rotation, centerNormal(b)), mulVec(R, mulVec(b.rotation, centerNormal(b))))).toBe(true);
          } else {
            expect(a.position).toEqual(b.position);
            expect([...a.rotation]).toEqual([...b.rotation]);
          }
        }
      }
    }
  });

  // A centre has one sticker; only the image of its home normal is meaningful.
  const isCenterPose = (p: CubiePose) => p.home.filter((v) => v !== 0).length === 1;
  const centerNormal = (p: CubiePose): number[] => [...p.home];
});
