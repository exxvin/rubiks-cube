import { describe, it, expect } from 'vitest';
import { MoveController } from '../../engine/MoveController';
import { parseMove, parseAlgorithm } from '../../engine/Notation';
import { LESSONS, getLesson, maxStep, type Lesson } from '../curriculum';
import { LessonPlayer } from '../LessonPlayer';
import { at } from './cubeChecks';

const L = (id: string): Lesson => getLesson(id)!;
const DAISY = L('t2-daisy');

function make() {
  const controller = new MoveController();
  const player = new LessonPlayer(controller, { waitIdle: () => Promise.resolve(), delay: () => Promise.resolve(), pauseMs: 0 });
  return { controller, player };
}
const count = (m: Map<string, string>, s: string) => [...m.values()].filter((x) => x === s).length;
/** Types a move the way main.ts does: the cube turns, then the lesson checks it. */
const press = (c: MoveController, p: LessonPlayer, token: string) => {
  const move = parseMove(token);
  c.enqueueMove(move);
  return p.handleUserMove(move);
};

describe('loading', () => {
  it('puts the cube in exactly the setup state, with no history, and shows the intro', () => {
    const { controller, player } = make();
    controller.enqueueMoves(parseAlgorithm('R U R'));
    player.load(DAISY);
    expect(controller.state.equals(at(DAISY, 0))).toBe(true);
    expect(controller.moveHistory).toHaveLength(0);
    expect(controller.pendingCount).toBe(0);
    const v = player.view;
    expect(v.lesson).toBe(DAISY);
    expect(v.step).toBe(0);
    expect(v.explanation).toBe(DAISY.description);
    expect(v.mode).toBe('demo');
    expect(v.nextMove).toEqual(DAISY.solutionMoves[0]);
  });

  it('dims everything except the lesson pieces', () => {
    const { player } = make();
    player.load(DAISY);
    const m = player.getCubieStates();
    expect([count(m, 'active'), count(m, 'dimmed'), count(m, 'highlighted')]).toEqual([10, 16, 0]);
  });

  it('hints are on for guided lessons and off for drills', () => {
    const { player } = make();
    player.load(DAISY);
    expect(player.view.hintsEnabled).toBe(true);
    player.load(L('t2-drill-sune'));
    expect(player.view.hintsEnabled).toBe(false);
  });

  it('reports unmet prerequisites until they are completed', () => {
    const { player } = make();
    player.load(DAISY);
    expect(player.view.unmetPrerequisites).toEqual(['t1-notation-modifiers']);
    player.markCompleted(['t1-notation-modifiers']);
    expect(player.view.unmetPrerequisites).toEqual([]);
  });

  it('exit leaves the cube alone', () => {
    const { controller, player } = make();
    player.load(DAISY);
    player.next();
    const before = controller.state.clone();
    player.exit();
    expect(player.view.lesson).toBeNull();
    expect(controller.state.equals(before)).toBe(true);
    expect(player.getCubieStates().size).toBe(0);
  });
});

describe('demonstration', () => {
  it('Next plays one move at a time with its explanation; Previous animates it back', () => {
    const { controller, player } = make();
    player.load(DAISY);
    for (let n = 1; n <= 4; n++) {
      player.next();
      expect(player.view.step).toBe(n);
      expect(player.view.explanation).toBe(DAISY.stepExplanations[n - 1]);
      expect(controller.state.equals(at(DAISY, n))).toBe(true);
      expect(controller.moveHistory).toHaveLength(n);
    }
    expect(player.view.nextMove).toBeNull();
    player.next(); // past the end: nothing happens
    expect(player.view.step).toBe(4);

    const pendingBefore = controller.pendingCount;
    player.previous();
    expect(player.view.step).toBe(3);
    expect(controller.state.equals(at(DAISY, 3))).toBe(true);
    expect(controller.moveHistory).toHaveLength(3); // undone through the controller, so it animates
    expect(controller.pendingCount).toBe(pendingBefore + 1);
    player.previous(); player.previous(); player.previous(); player.previous();
    expect(player.view.step).toBe(0);
    expect(controller.state.equals(at(DAISY, 0))).toBe(true);
  });

  it('highlights the layer of the move just played, only on pieces the lesson shows', () => {
    const { player } = make();
    player.load(DAISY);
    player.next(); // L2: the white-orange edge on the left is a shown piece
    const m = player.getCubieStates();
    expect(count(m, 'highlighted')).toBeGreaterThan(0);
    expect(count(m, 'dimmed')).toBeLessThan(16 + 1);
    // every highlighted piece is one the lesson shows (white edge or centre)
    for (const [key, state] of m) {
      if (state !== 'highlighted') continue;
      const [x, y, z] = key.split(',').map(Number);
      const nonzero = [x, y, z].filter((v) => v !== 0).length;
      expect(nonzero === 1 || (nonzero === 2 && y === 1)).toBe(true);
    }
  });

  it('jumps back on track if the learner moved the cube in between', () => {
    const { controller, player } = make();
    player.load(DAISY);
    player.next();
    controller.enqueueMoves(parseAlgorithm("U R' D2")); // free play
    player.next();
    expect(player.view.step).toBe(2);
    expect(controller.state.equals(at(DAISY, 2))).toBe(true);
    controller.enqueueMove(parseMove('F'));
    player.previous();
    expect(controller.state.equals(at(DAISY, 1))).toBe(true);
  });
});

describe('auto-play', () => {
  it('plays every move and stops', async () => {
    const { controller, player } = make();
    player.load(DAISY);
    player.play();
    expect(player.view.playing).toBe(true);
    await player.whenAutoplayDone();
    expect(player.view.playing).toBe(false);
    expect(player.view.step).toBe(4);
    expect(controller.state.equals(at(DAISY, 4))).toBe(true);
  });

  it('can be paused, and resumes where it stopped', async () => {
    const gates: Array<() => void> = [];
    const controller = new MoveController();
    const player = new LessonPlayer(controller, { waitIdle: () => Promise.resolve(), delay: () => new Promise<void>((r) => gates.push(r)) });
    player.load(DAISY);
    player.play();
    expect(player.view.step).toBe(1); // first move plays immediately, then it waits
    player.pause();
    expect(player.view.playing).toBe(false);
    gates.forEach((g) => g());
    await player.whenAutoplayDone();
    expect(player.view.step).toBe(1);

    player.play();
    gates.splice(0).forEach((g) => g());
    expect(player.view.step).toBe(2);
    player.pause();
    gates.splice(0).forEach((g) => g());
  });

  it('Repeat restarts from the setup and plays again', async () => {
    const { controller, player } = make();
    player.load(DAISY);
    player.play();
    await player.whenAutoplayDone();
    expect(player.view.step).toBe(4);
    player.repeat();
    expect(player.view.step).toBeLessThanOrEqual(1);
    await player.whenAutoplayDone();
    expect(player.view.step).toBe(4);
    expect(controller.state.equals(at(DAISY, 4))).toBe(true);
    player.play(); // at the end, Auto-play starts over
    await player.whenAutoplayDone();
    expect(player.view.step).toBe(4);
  });

  it('is cancelled by loading another lesson', async () => {
    const gates: Array<() => void> = [];
    const controller = new MoveController();
    const player = new LessonPlayer(controller, { waitIdle: () => Promise.resolve(), delay: () => new Promise<void>((r) => gates.push(r)) });
    player.load(DAISY);
    player.play();
    player.load(L('t1-notation-faces'));
    gates.forEach((g) => g());
    await player.whenAutoplayDone();
    expect(player.view.lesson?.id).toBe('t1-notation-faces');
    expect(player.view.step).toBe(0);
  });
});

describe('Your turn (practice)', () => {
  it('starts from the setup, accepts the correct moves in order and completes the lesson', () => {
    const { controller, player } = make();
    const done: string[] = [];
    player.subscribeCompleted((id) => done.push(id));
    player.load(DAISY);
    player.next(); // wander off in the demo first
    player.startPractice();
    expect(player.view.mode).toBe('practice');
    expect(controller.state.equals(at(DAISY, 0))).toBe(true);
    expect(controller.moveHistory).toHaveLength(0);

    expect(press(controller, player, 'L2')).toBe('correct');
    expect(player.view.step).toBe(1);
    expect(player.view.feedback.kind).toBe('ok');
    expect(press(controller, player, "F'")).toBe('correct');
    expect(press(controller, player, 'R2')).toBe('correct');
    expect(player.view.completed).toBe(false);
    expect(press(controller, player, "B'")).toBe('correct');

    expect(player.view.completed).toBe(true);
    expect(player.view.feedback.text).toMatch(/complete/i);
    expect(player.completedIds.has(DAISY.id)).toBe(true);
    expect(done).toEqual([DAISY.id]);
    expect(controller.state.equals(at(DAISY, 4))).toBe(true);
  });

  it('takes a wrong move back, explains it, and stays on track', () => {
    const { controller, player } = make();
    player.load(DAISY);
    player.startPractice();
    expect(press(controller, player, 'L')).toBe('wrong'); // L2 expected: half turn needed
    expect(controller.moveHistory).toHaveLength(0);
    expect(controller.state.equals(at(DAISY, 0))).toBe(true);
    const fb = player.view.feedback;
    expect(fb.kind).toBe('bad');
    expect(fb.text).toMatch(/Shift/);
    expect(fb.text).toMatch(/Key: Shift \+ D/);
    expect(press(controller, player, 'L2')).toBe('correct');
    expect(player.view.step).toBe(1);
  });

  it('with hints off, a mistake is taken back without giving the answer away', () => {
    const { controller, player } = make();
    player.load(DAISY);
    player.startPractice();
    player.setHints(false);
    expect(player.view.nextMove).toBeNull();
    expect(press(controller, player, 'U')).toBe('wrong');
    expect(player.view.feedback.text).toMatch(/Not quite/);
    expect(player.view.feedback.text).not.toMatch(/L2/);
    expect(player.getCubieStates().size).toBe(26);
    expect(count(player.getCubieStates(), 'highlighted')).toBe(0); // no layer glow without hints
  });

  it('with hints on, shows the next move, its key and its layer', () => {
    const { player, controller } = make();
    player.load(DAISY);
    player.startPractice();
    const v = player.view;
    expect(v.nextMove).toEqual(DAISY.solutionMoves[0]);
    expect(v.nextKey).toBe('Shift + D');
    expect(count(player.getCubieStates(), 'highlighted')).toBeGreaterThan(0);
    press(controller, player, 'L2');
    expect(player.view.nextMove).toEqual(DAISY.solutionMoves[1]);
  });

  it('strategy hints advance with repeated mistakes', () => {
    const { controller, player } = make();
    player.load(DAISY);
    player.startPractice();
    press(controller, player, 'U');
    expect(player.view.feedback.text).toContain(DAISY.hints[0]);
    press(controller, player, 'U');
    expect(player.view.feedback.text).toContain(DAISY.hints[1]);
  });

  it('Backspace-style undo lowers the progress', () => {
    const { controller, player } = make();
    player.load(DAISY);
    player.startPractice();
    press(controller, player, 'L2');
    press(controller, player, "F'");
    expect(player.view.step).toBe(2);
    controller.undo();
    expect(player.view.step).toBe(1);
    expect(press(controller, player, "F'")).toBe('correct');
  });

  it('extra moves after the end are wrong; Back to demo resets to the start', () => {
    const { controller, player } = make();
    player.load(DAISY);
    player.startPractice();
    for (const t of ['L2', "F'", 'R2', "B'"]) press(controller, player, t);
    expect(press(controller, player, 'U')).toBe('wrong');
    expect(controller.state.equals(at(DAISY, 4))).toBe(true);
    player.stopPractice();
    expect(player.view.mode).toBe('demo');
    expect(player.view.step).toBe(0);
    expect(controller.state.equals(at(DAISY, 0))).toBe(true);
  });

  it('handleUserMove is ignored outside practice', () => {
    const { controller, player } = make();
    expect(press(controller, player, 'R')).toBe('ignored');
    player.load(DAISY);
    expect(press(controller, player, 'R')).toBe('ignored');
  });
});

describe('concept lessons', () => {
  it('step through pages and complete on the last one; no practice or auto-play', () => {
    const { controller, player } = make();
    const a = L('t1-anatomy');
    player.load(a);
    expect(player.view.maxStep).toBe(a.stepExplanations.length - 1);
    expect(player.view.explanation).toBe(a.stepExplanations[0]);
    player.startPractice();
    expect(player.view.mode).toBe('demo');
    player.play();
    expect(player.view.playing).toBe(false);
    for (let i = 1; i < a.stepExplanations.length; i++) {
      expect(player.view.completed).toBe(false);
      player.next();
      expect(player.view.explanation).toBe(a.stepExplanations[i]);
    }
    expect(player.view.completed).toBe(true);
    player.previous();
    expect(player.view.step).toBe(a.stepExplanations.length - 2);
    expect(controller.state.isIdentity()).toBe(true);
  });
});

describe('every lesson can be completed end to end', () => {
  for (const lesson of LESSONS) {
    it(lesson.id, () => {
      const { controller, player } = make();
      player.load(lesson);
      if (lesson.type === 'concept') {
        for (let i = 0; i < maxStep(lesson); i++) player.next();
      } else {
        // watch the demo first
        for (let i = 0; i < lesson.solutionMoves.length; i++) player.next();
        expect(controller.state.equals(at(lesson, lesson.solutionMoves.length))).toBe(true);
        expect(player.view.completed).toBe(false);
        // then do it yourself
        player.startPractice();
        for (const m of lesson.solutionMoves) {
          controller.enqueueMove(m);
          expect(player.handleUserMove(m)).toBe('correct');
        }
        expect(controller.state.equals(at(lesson, lesson.solutionMoves.length))).toBe(true);
      }
      expect(player.view.completed).toBe(true);
    });
  }
});

describe('LessonPlayer QoL improvements', () => {
  it('submitPracticeMove rejects wrong moves without enqueueing and uses remapped keybinds in hints', () => {
    const controller = new MoveController();
    const keybinds: Record<string, string> = { KeyZ: 'L', KeyX: "L'" };
    const player = new LessonPlayer(controller, { getKeybinds: () => keybinds });
    const daisy = getLesson('t2-daisy')!;
    player.load(daisy);
    player.startPractice();

    const wrong = parseMove('U');
    expect(player.submitPracticeMove(wrong)).toBe('wrong');
    expect(controller.pendingCount).toBe(0);
    expect(controller.moveHistory).toHaveLength(0);
    expect(player.view.feedback.kind).toBe('bad');
    expect(player.view.feedback.text).toContain('Key: Shift + Z.');

    const right = daisy.solutionMoves[0];
    expect(player.submitPracticeMove(right)).toBe('correct');
    expect(controller.moveHistory).toHaveLength(1);
  });

  it('seekTo, replayStep, outOfSync, and resumeSync work in demo mode', () => {
    const { controller, player } = make();
    const daisy = getLesson('t2-daisy')!;
    player.load(daisy);
    player.seekTo(2);
    expect(player.view.step).toBe(2);
    expect(controller.state.equals(at(daisy, 2))).toBe(true);
    expect(player.view.outOfSync).toBe(false);

    player.replayStep();
    expect(player.view.step).toBe(2);
    expect(controller.state.equals(at(daisy, 2))).toBe(true);

    controller.enqueueMove(parseMove('U'));
    expect(player.view.outOfSync).toBe(true);

    player.resumeSync();
    expect(player.view.outOfSync).toBe(false);
    expect(controller.state.equals(at(daisy, 2))).toBe(true);
  });
});
