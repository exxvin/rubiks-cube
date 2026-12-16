import { describe, it, expect, beforeAll } from 'vitest';
import { CubeState } from '../../engine/CubeState';
import { MoveController } from '../../engine/MoveController';
import { invertAlgorithm, parseAlgorithm, type Move } from '../../engine/Notation';
import { SolutionPlayer } from '../SolutionPlayer';
import { initSolver, solveFacelets } from '../solverCore';

/** A cube scrambled with `scramble`, plus a solution made by undoing it. */
function setup(scramble: string, deps: ConstructorParameters<typeof SolutionPlayer>[1] = { delay: () => Promise.resolve() }) {
  const controller = new MoveController();
  const moves = parseAlgorithm(scramble);
  controller.applyInstant(moves);
  const player = new SolutionPlayer(controller, deps);
  const solution = invertAlgorithm(moves);
  return { controller, player, solution, start: controller.state.clone() };
}
const stateAfter = (start: CubeState, moves: Move[], n: number) => start.clone().applySequence(moves.slice(0, n));

describe('stepping', () => {
  it('forward then backward restores every intermediate state exactly, and finishes solved', () => {
    const { controller, player, solution, start } = setup("R U2 F' D L2 B R' U");
    player.load(solution);
    expect(player.view.cursor).toBe(0);
    expect(player.view.finished).toBe(false);

    for (let i = 1; i <= solution.length; i++) {
      expect(player.stepForward()).toBe(true);
      expect(player.view.cursor).toBe(i);
      expect(controller.state.equals(stateAfter(start, solution, i))).toBe(true);
    }
    expect(controller.state.isSolved()).toBe(true);
    expect(player.view.finished).toBe(true);
    expect(player.stepForward()).toBe(false); // nothing left

    for (let i = solution.length - 1; i >= 0; i--) {
      expect(player.stepBackward()).toBe(true);
      expect(player.view.cursor).toBe(i);
      expect(controller.state.equals(stateAfter(start, solution, i))).toBe(true);
    }
    expect(controller.state.equals(start)).toBe(true);
    expect(player.stepBackward()).toBe(false); // at the start
  });

  it('stepping back plays the inverse through the controller (animated) and keeps the history tidy', () => {
    const { controller, player, solution } = setup("R U F'");
    player.load(solution);
    player.stepForward();
    player.stepForward();
    expect(controller.moveHistory).toHaveLength(2);
    const pending = controller.pendingCount;
    player.stepBackward();
    expect(controller.moveHistory).toHaveLength(1);
    expect(controller.pendingCount).toBe(pending + 1);
  });

  it('works for a cube that is rotated and has slices turned', () => {
    const { controller, player, solution, start } = setup("x M' R U y E S2 F'");
    player.load(solution);
    expect(controller.state.isSolved()).toBe(false);
    while (player.stepForward());
    expect(controller.state.isSolved()).toBe(true);
    while (player.stepBackward());
    expect(controller.state.equals(start)).toBe(true);
  });

  it('an empty solution (already solved) is fine', () => {
    const { player } = setup('');
    player.load([]);
    expect(player.hasSolution).toBe(true);
    expect(player.view.finished).toBe(true);
    expect(player.stepForward()).toBe(false);
    expect(player.stepBackward()).toBe(false);
    player.playPause();
    expect(player.view.playing).toBe(false);
  });
});

describe('the solution is dropped when the cube changes under it', () => {
  it('a key press, scramble, reset or undo clears it', () => {
    const changes: Array<(c: MoveController) => void> = [
      (c) => c.enqueueMove({ base: 'R', amount: 1 }),
      (c) => c.applyInstant(parseAlgorithm('U')),
      (c) => c.resetImmediate(),
      (c) => void c.undo(),
    ];
    for (const change of changes) {
      const { controller, player, solution } = setup("R U F'");
      controller.enqueueMove({ base: 'D', amount: 1 }); // gives undo() something to undo
      player.load([{ base: 'D', amount: -1 }, ...solution]);
      change(controller);
      expect(player.hasSolution).toBe(false);
      expect(player.view.moves).toHaveLength(0);
    }
  });

  it("the player's own moves do not clear it", () => {
    const { player, solution } = setup("R U F'");
    player.load(solution);
    player.stepForward();
    player.stepBackward();
    expect(player.hasSolution).toBe(true);
  });

  it('stopAndClear drops queued animations and snaps; with snap:false it only forgets', () => {
    const { controller, player, solution } = setup("R U F' D");
    player.load(solution);
    player.stepForward();
    player.stepForward();
    const events: string[] = [];
    controller.subscribe((e) => events.push(e));
    expect(controller.pendingCount).toBe(2);
    player.stopAndClear();
    expect(controller.pendingCount).toBe(0);
    expect(events).toContain('snap');
    expect(player.hasSolution).toBe(false);

    player.load([]);
    events.length = 0;
    player.stopAndClear({ snap: false });
    expect(events).toEqual([]);
  });
});

describe('play / pause / speed', () => {
  it('plays every remaining move and stops, waiting for the animation each time', async () => {
    const waits: number[] = [];
    const { controller, player, solution, start } = setup("R U F' D L", {
      delay: () => Promise.resolve(),
      waitIdle: () => { waits.push(controller.moveHistory.length); return Promise.resolve(); },
    });
    player.load(solution);
    player.playPause();
    expect(player.view.playing).toBe(true);
    await player.whenPlaybackDone();
    expect(player.view.playing).toBe(false);
    expect(player.view.finished).toBe(true);
    expect(controller.state.isSolved()).toBe(true);
    expect(waits).toEqual([1, 2, 3, 4, 5]);
    expect(controller.state.equals(stateAfter(start, solution, 5))).toBe(true);
  });

  it('can be paused and resumed', async () => {
    const gates: Array<() => void> = [];
    const { player, solution } = setup("R U F' D L", { delay: () => new Promise<void>((r) => gates.push(r)) });
    player.load(solution);
    player.playPause();
    expect(player.view.cursor).toBe(1); // first move immediately, then it waits
    player.playPause(); // pause
    expect(player.view.playing).toBe(false);
    gates.splice(0).forEach((g) => g());
    await player.whenPlaybackDone();
    expect(player.view.cursor).toBe(1);

    player.playPause(); // resume
    expect(player.view.cursor).toBe(2);
    player.playPause();
    gates.splice(0).forEach((g) => g());
    await player.whenPlaybackDone();
  });

  it('the pause between moves shrinks with the speed', async () => {
    const delays: number[] = [];
    const { player, solution } = setup("R U F'", { baseIntervalMs: 800, delay: (ms) => { delays.push(ms); return Promise.resolve(); } });
    player.load(solution);
    player.setSpeed(4);
    expect(player.view.speed).toBe(4);
    player.playPause();
    await player.whenPlaybackDone();
    expect(delays).toEqual([200, 200, 200]);

    const again = setup("R U F'", { baseIntervalMs: 800, delay: (ms) => { delays.push(ms); return Promise.resolve(); } });
    delays.length = 0;
    again.player.load(again.solution);
    again.player.setSpeed(0.5);
    again.player.playPause();
    await again.player.whenPlaybackDone();
    expect(delays).toEqual([1600, 1600, 1600]);
    again.player.setSpeed(-1);
    again.player.setSpeed(0);
    expect(again.player.view.speed).toBe(0.5); // ignored
  });

  it('a change to the cube mid-playback stops it', async () => {
    const gates: Array<() => void> = [];
    const { controller, player, solution } = setup("R U F' D", { delay: () => new Promise<void>((r) => gates.push(r)) });
    player.load(solution);
    player.playPause();
    controller.enqueueMove({ base: 'B', amount: 1 });
    expect(player.view.playing).toBe(false);
    gates.splice(0).forEach((g) => g());
    await player.whenPlaybackDone();
    expect(player.hasSolution).toBe(false);
  });
});

describe('end to end with the real solver', () => {
  beforeAll(() => initSolver(), 120_000);

  it('solve from any scrambled, rotated or slice-turned cube, then step forward to solved and all the way back', () => {
    for (const scramble of [
      "F' D L2 B R U' F2 D' L B2 R2 U",
      "x2 R U2 F' y D' L2",
      "M E S R U R' U' x y z F2 B' M2",
      "r' u2 L D' f B2 E' S x'",
    ]) {
      const controller = new MoveController();
      controller.applyInstant(parseAlgorithm(scramble));
      const start = controller.state.clone();
      const r = solveFacelets(start.toFaceletString());
      expect(r.ok, scramble).toBe(true);
      if (!r.ok) continue;
      const player = new SolutionPlayer(controller);
      player.load(r.moves);

      let n = 0;
      while (player.stepForward()) {
        n++;
        expect(controller.state.equals(stateAfter(start, r.moves, n))).toBe(true);
      }
      expect(n).toBe(r.moves.length);
      expect(controller.state.isSolved(), scramble).toBe(true);
      while (player.stepBackward()) n--;
      expect(n).toBe(0);
      expect(controller.state.equals(start), scramble).toBe(true);
    }
  }, 120_000);
});
