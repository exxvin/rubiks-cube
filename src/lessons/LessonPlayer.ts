// Runs a lesson on the MoveController: demonstration stepping, auto-play, and the "Your Turn" practice mode.
// Pure logic: it knows nothing about the DOM or 3D.  The view layer gives it a way to wait for animations.

import { CubeState } from '../engine/CubeState';
import type { MoveController } from '../engine/MoveController';
import { sameMove, type Move } from '../engine/Notation';
import { DEFAULT_KEYBINDS, keyLabelForMove } from '../input/keybinds';
import { explanationAt, maxStep, type Lesson } from './curriculum';
import { hintFor, homesInLayer } from './DrillRunner';
import { computeCubieStates, type CubieVisualState } from './masks';

export type LessonMode = 'demo' | 'practice';
export interface LessonFeedback {
  kind: 'ok' | 'bad' | 'info' | 'none';
  text: string;
}

export interface LessonView {
  lesson: Lesson | null;
  mode: LessonMode;
  /** concept: page index.  guided/drill demo: moves shown so far.  practice: correct moves so far. */
  step: number;
  maxStep: number;
  playing: boolean;
  hintsEnabled: boolean;
  completed: boolean;
  explanation: string;
  feedback: LessonFeedback;
  /** Demo: the move "Next" will play.  Practice: the expected move, only while hints are on. */
  nextMove: Move | null;
  /** The key for nextMove, if it has one. */
  nextKey: string | null;
  unmetPrerequisites: string[];
  /** True in demo mode when the user manually turned the cube away from the current step. */
  outOfSync: boolean;
}

export interface LessonPlayerDeps {
  /** Resolves when the cube has finished animating (default: immediately). */
  waitIdle?: () => Promise<void>;
  /** Pause between auto-played moves (default: real timers). */
  delay?: (ms: number) => Promise<void>;
  pauseMs?: number;
  getKeybinds?: () => Readonly<Record<string, string>>;
}

const NO_FEEDBACK: LessonFeedback = { kind: 'none', text: '' };

export class LessonPlayer {
  private readonly controller: MoveController;
  private readonly waitIdle: () => Promise<void>;
  private readonly delay: (ms: number) => Promise<void>;
  private readonly pauseMs: number;
  private readonly getKeybinds: () => Readonly<Record<string, string>>;

  private lesson: Lesson | null = null;
  private mode: LessonMode = 'demo';
  private demoStep = 0;
  private hints = true;
  private feedback: LessonFeedback = NO_FEEDBACK;
  private mistakes = 0;
  private playing = false;
  private runToken = 0;
  private autoplayDone: Promise<void> = Promise.resolve();
  private busy = false; // true while this class itself is changing the controller
  private readonly completed = new Set<string>();
  private readonly expected = new Map<number, CubeState>();
  private readonly listeners = new Set<(view: LessonView) => void>();
  private readonly completionListeners = new Set<(id: string) => void>();

  constructor(controller: MoveController, deps: LessonPlayerDeps = {}) {
    this.controller = controller;
    this.waitIdle = deps.waitIdle ?? (() => Promise.resolve());
    this.delay = deps.delay ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
    this.pauseMs = deps.pauseMs ?? 350;
    this.getKeybinds = deps.getKeybinds ?? (() => DEFAULT_KEYBINDS);
    // In practice mode progress comes from history; in demo mode manual turns may put the cube out of sync.
    controller.subscribe(() => {
      if (!this.busy && this.lesson) this.emit();
    });
  }

  // ---------- reading ----------

  get completedIds(): ReadonlySet<string> {
    return this.completed;
  }

  get view(): LessonView {
    const lesson = this.lesson;
    if (!lesson) {
      return {
        lesson: null, mode: 'demo', step: 0, maxStep: 0, playing: false, hintsEnabled: this.hints, completed: false,
        explanation: '', feedback: NO_FEEDBACK, nextMove: null, nextKey: null, unmetPrerequisites: [], outOfSync: false,
      };
    }
    const step = this.currentStep();
    let nextMove: Move | null = null;
    if (lesson.type !== 'concept' && step < lesson.solutionMoves.length) {
      if (this.mode === 'demo' || this.hints) nextMove = lesson.solutionMoves[step];
    }
    return {
      lesson,
      mode: this.mode,
      step,
      maxStep: maxStep(lesson),
      playing: this.playing,
      hintsEnabled: this.hints,
      completed: this.completed.has(lesson.id),
      explanation: this.mode === 'practice' ? this.practiceText(lesson, step) : explanationAt(lesson, step),
      feedback: this.feedback,
      nextMove,
      nextKey: nextMove ? keyLabelForMove(nextMove, this.getKeybinds()) : null,
      unmetPrerequisites: lesson.prerequisites.filter((id) => !this.completed.has(id)),
      outOfSync: this.mode === 'demo' && lesson.type !== 'concept' && !this.inSync(step),
    };
  }

  /** What each piece should look like now: the lesson's mask plus the layer being turned. */
  getCubieStates(): Map<string, CubieVisualState> {
    const lesson = this.lesson;
    if (!lesson) return new Map();
    const step = this.currentStep();
    let affected: Array<readonly number[]> = [];
    if (lesson.type !== 'concept') {
      if (this.mode === 'demo' && step > 0) {
        affected = homesInLayer(this.expectedState(step - 1), lesson.solutionMoves[step - 1]);
      } else if (this.mode === 'practice' && this.hints && step < lesson.solutionMoves.length) {
        affected = homesInLayer(this.controller.state, lesson.solutionMoves[step]);
      }
    }
    return computeCubieStates(lesson.stickerMaskRules, step, affected);
  }

  subscribe(fn: (view: LessonView) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Called with a lesson id when it becomes completed (for saving progress later). */
  subscribeCompleted(fn: (id: string) => void): () => void {
    this.completionListeners.add(fn);
    return () => this.completionListeners.delete(fn);
  }

  markCompleted(ids: Iterable<string>): void {
    for (const id of ids) this.completed.add(id);
    this.emit();
  }

  /** Resolves when any running auto-play has finished or been stopped. */
  whenAutoplayDone(): Promise<void> {
    return this.autoplayDone;
  }

  // ---------- lesson lifecycle ----------

  load(lesson: Lesson): void {
    this.stopPlaying();
    this.lesson = lesson;
    this.mode = 'demo';
    this.demoStep = 0;
    this.hints = lesson.type !== 'drill'; // drills start without hints
    this.feedback = NO_FEEDBACK;
    this.mistakes = 0;
    this.expected.clear();
    this.syncTo(0);
    this.emit();
  }

  /** Leave the lesson; the cube stays as it is. */
  exit(): void {
    this.stopPlaying();
    this.lesson = null;
    this.mode = 'demo';
    this.feedback = NO_FEEDBACK;
    this.emit();
  }

  // ---------- demonstration ----------

  next(): void {
    const lesson = this.lesson;
    if (!lesson || this.mode !== 'demo') return;
    const max = maxStep(lesson);
    if (this.demoStep >= max) return;
    if (lesson.type !== 'concept') {
      if (!this.inSync(this.demoStep)) this.syncTo(this.demoStep); // the learner moved the cube: jump back first
      this.controller.enqueueMove(lesson.solutionMoves[this.demoStep]);
    }
    this.demoStep++;
    this.feedback = NO_FEEDBACK;
    if (lesson.type === 'concept' && this.demoStep === max) this.complete(lesson);
    this.emit();
  }

  previous(): void {
    const lesson = this.lesson;
    if (!lesson || this.mode !== 'demo' || this.demoStep === 0) return;
    if (lesson.type !== 'concept') {
      if (this.inSync(this.demoStep) && this.controller.moveHistory.length === this.demoStep) this.controller.undo();
      else this.syncTo(this.demoStep - 1);
    }
    this.demoStep--;
    this.feedback = NO_FEEDBACK;
    this.emit();
  }

  /** Auto-play from the current step (from the start if already at the end). */
  play(): void {
    const lesson = this.lesson;
    if (!lesson || this.mode !== 'demo' || lesson.type === 'concept' || this.playing) return;
    if (this.demoStep >= maxStep(lesson)) {
      this.restart();
      return;
    }
    this.startPlaying();
  }

  pause(): void {
    if (!this.playing) return;
    this.stopPlaying();
    this.emit();
  }

  /** Back to the starting position, then auto-play the sequence again. */
  repeat(): void {
    const lesson = this.lesson;
    if (!lesson || this.mode !== 'demo' || lesson.type === 'concept') return;
    this.stopPlaying();
    this.restart();
  }

  /** Jumps to a specific step in demo mode. */
  seekTo(step: number): void {
    const lesson = this.lesson;
    if (!lesson || this.mode !== 'demo') return;
    this.stopPlaying();
    const clamped = Math.max(0, Math.min(maxStep(lesson), step));
    this.demoStep = clamped;
    this.feedback = NO_FEEDBACK;
    if (lesson.type !== 'concept') this.syncTo(clamped);
    else if (clamped === maxStep(lesson)) this.complete(lesson);
    this.emit();
  }

  /** Replays the most recently demonstrated move. */
  replayStep(): void {
    const lesson = this.lesson;
    if (!lesson || this.mode !== 'demo' || lesson.type === 'concept' || this.demoStep === 0) return;
    this.stopPlaying();
    this.previous();
    this.next();
  }

  /** Re-aligns the cube to the current demo step after manual turns. */
  resumeSync(): void {
    const lesson = this.lesson;
    if (!lesson || this.mode !== 'demo' || lesson.type === 'concept') return;
    this.syncTo(this.demoStep);
    this.feedback = NO_FEEDBACK;
    this.emit();
  }

  // ---------- practice ("Your turn") ----------

  startPractice(): void {
    const lesson = this.lesson;
    if (!lesson || lesson.type === 'concept' || lesson.solutionMoves.length === 0) return;
    this.stopPlaying();
    this.mode = 'practice';
    this.mistakes = 0;
    this.syncTo(0, false);
    this.feedback = { kind: 'info', text: `Your turn: perform the ${lesson.solutionMoves.length} moves in order.` };
    this.emit();
  }

  stopPractice(): void {
    if (!this.lesson || this.mode !== 'practice') return;
    this.mode = 'demo';
    this.demoStep = 0;
    this.feedback = NO_FEEDBACK;
    this.syncTo(0);
    this.emit();
  }

  setHints(on: boolean): void {
    this.hints = on;
    this.emit();
  }

  /**
   * Checks a practice move BEFORE enqueueing it on the controller.
   * Correct moves are enqueued; wrong moves are rejected without turning the cube.
   */
  submitPracticeMove(move: Move): 'correct' | 'wrong' | 'ignored' {
    const lesson = this.lesson;
    if (!lesson || this.mode !== 'practice') return 'ignored';
    const idx = this.controller.moveHistory.length;
    const expected = lesson.solutionMoves[idx];
    if (expected && sameMove(expected, move)) {
      this.busy = true;
      this.controller.enqueueMove(move);
      this.busy = false;
      this.recordCorrectMove(lesson, idx);
      return 'correct';
    }
    this.recordWrongMove(lesson, idx, move);
    return 'wrong';
  }

  /**
   * Call right after a key press has been enqueued on the controller.  Correct moves stay; a wrong move
   * is shown and then taken back so the cube stays on the lesson's path.
   */
  handleUserMove(move: Move): 'correct' | 'wrong' | 'ignored' {
    const lesson = this.lesson;
    if (!lesson || this.mode !== 'practice') return 'ignored';
    const idx = this.controller.moveHistory.length - 1; // the move just made
    const expected = lesson.solutionMoves[idx];

    if (expected && sameMove(expected, move)) {
      this.recordCorrectMove(lesson, idx);
      return 'correct';
    }

    // wrong: take it back
    this.busy = true;
    this.controller.undo();
    this.busy = false;
    this.recordWrongMove(lesson, idx, move);
    return 'wrong';
  }

  private recordCorrectMove(lesson: Lesson, idx: number): void {
    if (idx + 1 === lesson.solutionMoves.length) {
      if (this.controller.state.equals(this.expectedState(lesson.solutionMoves.length))) {
        this.feedback = { kind: 'ok', text: 'Lesson complete!' };
        this.complete(lesson);
      }
    } else {
      this.feedback = { kind: 'ok', text: `Correct! ${idx + 1} of ${lesson.solutionMoves.length}.` };
    }
    this.emit();
  }

  private recordWrongMove(lesson: Lesson, idx: number, move: Move): void {
    const target = lesson.solutionMoves[idx] ?? null;
    if (!this.hints || !target) {
      this.feedback = { kind: 'bad', text: 'Not quite. Try again.' };
    } else {
      const key = keyLabelForMove(target, this.getKeybinds());
      const strategy = lesson.hints.length ? lesson.hints[Math.min(this.mistakes, lesson.hints.length - 1)] : '';
      this.feedback = {
        kind: 'bad',
        text: `${hintFor(target, move)}${key ? ` Key: ${key}.` : ''}${strategy ? ` ${strategy}` : ''}`,
      };
    }
    this.mistakes++;
    this.emit();
  }

  // ---------- internals ----------

  private currentStep(): number {
    if (this.mode === 'practice' && this.lesson) return Math.min(this.controller.moveHistory.length, this.lesson.solutionMoves.length);
    return this.demoStep;
  }

  private practiceText(lesson: Lesson, step: number): string {
    if (step === 0) return 'Your turn. Do the moves in order; a wrong move is taken back.';
    return `${lesson.stepExplanations[step - 1] ?? ''}`;
  }

  /** The cube state after the setup and the first `n` solution moves. */
  private expectedState(n: number): CubeState {
    let s = this.expected.get(n);
    if (!s) {
      const lesson = this.lesson!;
      s = new CubeState().applySequence(lesson.setupMoves).applySequence(lesson.solutionMoves.slice(0, n));
      this.expected.set(n, s);
    }
    return s;
  }

  private inSync(n: number): boolean {
    return this.controller.state.equals(this.expectedState(n));
  }

  /** Puts the cube exactly at setup + first `n` moves, instantly.  `record`: keep those moves in history (so Previous can animate). */
  private syncTo(n: number, record = true): void {
    const lesson = this.lesson;
    if (!lesson) return;
    this.busy = true;
    this.controller.resetImmediate();
    this.controller.applyInstant(lesson.setupMoves);
    if (n > 0) this.controller.applyInstant(lesson.solutionMoves.slice(0, n), { record });
    this.busy = false;
  }

  private restart(): void {
    this.demoStep = 0;
    this.feedback = NO_FEEDBACK;
    this.syncTo(0);
    this.startPlaying();
  }

  private startPlaying(): void {
    this.playing = true;
    const token = ++this.runToken;
    this.autoplayDone = this.runAutoplay(token);
    this.emit();
  }

  private stopPlaying(): void {
    this.playing = false;
    this.runToken++;
  }

  private async runAutoplay(token: number): Promise<void> {
    const lesson = this.lesson;
    if (!lesson) return;
    const max = maxStep(lesson);
    while (token === this.runToken && this.mode === 'demo' && this.demoStep < max) {
      this.next();
      await this.waitIdle();
      if (token !== this.runToken) return;
      await this.delay(this.pauseMs);
    }
    if (token === this.runToken) {
      this.playing = false;
      this.emit();
    }
  }

  private complete(lesson: Lesson): void {
    if (this.completed.has(lesson.id)) return;
    this.completed.add(lesson.id);
    for (const fn of [...this.completionListeners]) fn(lesson.id);
  }

  private emit(): void {
    const v = this.view;
    for (const fn of [...this.listeners]) fn(v);
  }
}
