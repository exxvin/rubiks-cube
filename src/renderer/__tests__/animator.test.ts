import { describe, it, expect } from 'vitest';
import { MoveController } from '../../engine/MoveController';
import { ALL_AMOUNTS, ALL_MOVE_BASES, parseAlgorithm, type Move } from '../../engine/Notation';
import { cubieId, CubeModel } from '../CubieMesh';
import { homesInLayer } from '../../lessons/DrillRunner';
import { BASE_TURN_MS, MIN_TURN_MS, TurnAnimator, turnDuration } from '../TurnAnimator';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function setup() {
  const model = new CubeModel();
  const controller = new MoveController();
  const animator = new TurnAnimator(model, controller);
  return { model, controller, animator };
}
/** Runs frames until nothing is animating (simulated 60fps). */
function runToIdle(animator: TurnAnimator, frameMs = 16) {
  let frames = 0;
  while (animator.isAnimating) {
    animator.update(frameMs);
    if (++frames > 1_000_000) throw new Error('animation never finished');
  }
  return frames;
}
const allIntegers = (model: CubeModel) =>
  model.cubies.every((c) => c.position.toArray().every((v) => Number.isInteger(v)));

describe('turnDuration', () => {
  it('is ~150ms normally and shrinks with queue depth, never below 75ms', () => {
    expect(turnDuration(1, 0)).toBe(BASE_TURN_MS);
    expect(turnDuration(-1, 2)).toBe(BASE_TURN_MS);
    expect(turnDuration(1, 3)).toBeLessThan(BASE_TURN_MS);
    expect(turnDuration(1, 3)).toBeGreaterThanOrEqual(MIN_TURN_MS);
    expect(turnDuration(1, 500)).toBe(MIN_TURN_MS);
    expect(turnDuration(2, 500)).toBe(MIN_TURN_MS);
    expect(turnDuration(2, 0)).toBeGreaterThan(BASE_TURN_MS);
  });
});

describe('TurnAnimator', () => {
  it('starts snapped to the solved state', () => {
    const { animator, model } = setup();
    expect(animator.verify().ok).toBe(true);
    expect(model.children).toHaveLength(27); // 26 cubies + core
  });

  it('renders eight scaled corner cubies and animates face turns in 2x2 mode', () => {
    const { animator, controller, model } = setup();
    model.setPuzzleSize('2x2');
    animator.snapToState();

    const visible = model.cubies.filter((c) => c.visible);
    expect(visible).toHaveLength(8);
    expect(visible.every((c) => c.stickers.size === 3)).toBe(true);
    expect(visible.every((c) => c.position.toArray().every((v) => Math.abs(v) === 0.5))).toBe(true);
    expect(animator.verify().ok).toBe(true);

    controller.enqueueMoves(parseAlgorithm("R U2 F' D L2 B"));
    runToIdle(animator);
    expect(animator.verify().ok).toBe(true);
    expect(controller.state.isPocketSolved()).toBe(false);

    model.setPuzzleSize('3x3');
    animator.snapToState();
    expect(model.cubies.every((c) => c.visible)).toBe(true);
    expect(animator.verify().ok).toBe(true);
  });

  it('every move type, every amount: meshes end exactly where the state says', () => {
    for (const base of ALL_MOVE_BASES) {
      for (const amount of ALL_AMOUNTS) {
        const { animator, controller, model } = setup();
        controller.enqueueMove({ base, amount });
        animator.update(16);
        expect(animator.isAnimating, `${base}${amount} should take several frames`).toBe(true);
        runToIdle(animator);
        const v = animator.verify();
        expect(v.ok, `${base}${amount}`).toBe(true);
        expect(allIntegers(model)).toBe(true);
        expect(model.children).toHaveLength(27);
      }
    }
  });

  it('mid-turn the layer is partly rotated', () => {
    const { animator, controller, model } = setup();
    controller.enqueueMove(parseAlgorithm('R')[0]);
    animator.update(BASE_TURN_MS / 2);
    const moved = model.cubies.filter((c) => c.parent !== model);
    expect(moved).toHaveLength(9);
    animator.update(1000);
    expect(model.cubies.every((c) => c.parent === model)).toBe(true);
  });

  it('random mixed sequences with real-time frames stay aligned with the state', () => {
    const rng = mulberry32(4242);
    const { animator, controller, model } = setup();
    for (let round = 0; round < 6; round++) {
      const alg: Move[] = Array.from({ length: 40 }, () => ({
        base: ALL_MOVE_BASES[Math.floor(rng() * ALL_MOVE_BASES.length)],
        amount: ALL_AMOUNTS[Math.floor(rng() * 3)],
      }));
      controller.enqueueMoves(alg);
      runToIdle(animator, 8 + Math.floor(rng() * 40));
      expect(animator.verify().ok).toBe(true);
      expect(allIntegers(model)).toBe(true);
      expect(controller.state.validateLegality()).toBe(true);
    }
  });

  it('typing faster than the animation (deep queue) still ends aligned', () => {
    const { animator, controller } = setup();
    for (let i = 0; i < 30; i++) {
      controller.enqueueMove(parseAlgorithm(i % 2 ? "R'" : 'U')[0]);
      animator.update(5); // keystroke every 5ms of animation time
    }
    runToIdle(animator);
    expect(animator.verify().ok).toBe(true);
  });

  it('undo animates back to the right state', () => {
    const { animator, controller } = setup();
    controller.enqueueMoves(parseAlgorithm("R U F' M"));
    animator.update(40);
    controller.undo();
    controller.undo();
    runToIdle(animator);
    expect(animator.verify().ok).toBe(true);
    controller.undo();
    controller.undo();
    runToIdle(animator);
    expect(controller.state.isIdentity()).toBe(true);
    expect(animator.verify().ok).toBe(true);
  });

  it('applyInstant, resetImmediate and interruptAndClear cancel animation and snap to the state', () => {
    const { animator, controller, model } = setup();

    controller.enqueueMoves(parseAlgorithm("R U R' U'"));
    animator.update(60); // mid-turn
    controller.applyInstant(parseAlgorithm("F2 L' D M"));
    expect(animator.isAnimating).toBe(false);
    expect(animator.verify().ok).toBe(true);
    expect(model.children).toHaveLength(27);

    controller.enqueueMoves(parseAlgorithm('B U2 r'));
    animator.update(60);
    controller.interruptAndClear();
    expect(animator.isAnimating).toBe(false);
    expect(animator.verify().ok).toBe(true);

    controller.enqueueMoves(parseAlgorithm('x y z'));
    animator.update(30);
    controller.resetImmediate();
    expect(animator.verify().ok).toBe(true);
    expect(controller.state.isIdentity()).toBe(true);
    expect(allIntegers(model)).toBe(true);
  });

  it('whenIdle resolves after the queue drains', async () => {
    const { animator, controller } = setup();
    controller.enqueueMoves(parseAlgorithm('R U'));
    let done = false;
    const p = animator.whenIdle().then(() => (done = true));
    animator.update(10);
    expect(done).toBe(false);
    runToIdle(animator);
    await p;
    expect(done).toBe(true);
  });

  it("completion check: (R U R' U') x600 and (M E S x y z) x600 leave 26 cubies exactly aligned and solved", () => {
    for (const text of ["R U R' U'", 'M E S x y z']) {
      const { animator, controller, model } = setup();
      const alg = parseAlgorithm(text);
      for (let i = 0; i < 600; i++) controller.enqueueMoves(alg);
      animator.timeScale = 50;
      runToIdle(animator);
      expect(controller.state.isSolved(), text).toBe(true);
      expect(controller.state.isIdentity(), text).toBe(true);
      const v = animator.verify();
      expect(v.ok, text).toBe(true);
      expect(v.maxPositionError).toBe(0);
      expect(allIntegers(model)).toBe(true);
      // every cubie is back on its home cell, orientation identity (up to float noise)
      for (const c of model.cubies) {
        expect(c.position.toArray()).toEqual([...c.home]);
        expect(Math.abs(c.quaternion.w)).toBeCloseTo(1, 12);
      }
    }
  });

  it('view-clock highlight sync: no stale highlight mid-animation, exact layer on idle', () => {
    const { animator, controller, model } = setup();
    const target = parseAlgorithm('R')[0];
    const repaint = () => {
      model.resetAllStickers();
      for (const home of homesInLayer(controller.state, target)) {
        model.setCubieStickers(cubieId(...home), 'highlighted');
      }
    };
    animator.onIdle(repaint);
    controller.subscribe((e) => {
      if (e === 'snap') repaint();
      else if (e === 'enqueue') model.clearHighlights();
    });

    repaint();
    controller.enqueueMoves(parseAlgorithm("R U R'"));

    const hasHighlighted = () =>
      model.cubies.some((c) => [...c.stickers.values()].some((s) => s.state === 'highlighted'));

    expect(hasHighlighted()).toBe(false);
    animator.update(80);
    expect(hasHighlighted()).toBe(false);
    animator.update(130);
    expect(hasHighlighted()).toBe(false);

    runToIdle(animator);
    const highlighted = model.cubies.filter((c) => [...c.stickers.values()].some((s) => s.state === 'highlighted'));
    expect(highlighted).toHaveLength(9);
    for (const c of highlighted) {
      expect(Math.round(c.position.x)).toBe(1);
    }
  });
});
