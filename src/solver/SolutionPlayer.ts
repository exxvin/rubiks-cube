// Steps through a solver solution on the MoveController, forwards and backwards.
// Pure logic: it knows nothing about the DOM or 3D; the view gives it a way to wait for animations.

import { CubeState } from '../engine/CubeState';
import type { MoveController } from '../engine/MoveController';
import { invertMove, type Move } from '../engine/Notation';

export const SPEEDS = [0.5, 1, 2, 4] as const;

export interface SolutionView {
  moves: readonly Move[];
  /** Number of solution moves currently applied (0..moves.length). */
  cursor: number;
  playing: boolean;
  speed: number;
  finished: boolean;
}

export interface SolutionPlayerDeps {
  /** Resolves when the cube has finished animating (default: immediately). */
  waitIdle?: () => Promise<void>;
  /** Pause between auto-played moves (default: real timers). */
  delay?: (ms: number) => Promise<void>;
  /** Pause between moves at speed 1 (default 500 ms). */
  baseIntervalMs?: number;
}

const sameMove = (a: Move, b: Move) => a.base === b.base && a.amount === b.amount;

export class SolutionPlayer {
  private readonly controller: MoveController;
  private readonly waitIdle: () => Promise<void>;
  private readonly delay: (ms: number) => Promise<void>;
  private readonly baseIntervalMs: number;

  private moves: Move[] = [];
  private cursor = 0;
  private start: CubeState | null = null;
  private speed = 1;
  private playing = false;
  private runToken = 0;
  private playbackDone: Promise<void> = Promise.resolve();
  private busy = false; // true while this class itself is changing the controller
  private readonly listeners = new Set<(view: SolutionView) => void>();

  constructor(controller: MoveController, deps: SolutionPlayerDeps = {}) {
    this.controller = controller;
    this.waitIdle = deps.waitIdle ?? (() => Promise.resolve());
    this.delay = deps.delay ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
    this.baseIntervalMs = deps.baseIntervalMs ?? 500;
    // If anything else changes the cube (a key press, scramble, reset, lesson...), the solution no longer applies.
    controller.subscribe(() => {
      if (!this.busy && this.start) this.stopAndClear({ snap: false });
    });
  }

  get view(): SolutionView {
    return {
      moves: this.moves,
      cursor: this.cursor,
      playing: this.playing,
      speed: this.speed,
      finished: this.start !== null && this.cursor === this.moves.length,
    };
  }

  get hasSolution(): boolean {
    return this.start !== null;
  }

  subscribe(fn: (view: SolutionView) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Resolves when any running playback has finished or been stopped. */
  whenPlaybackDone(): Promise<void> {
    return this.playbackDone;
  }

  /** Takes a solution for the cube as it is right now (an empty list means it was already solved). */
  load(moves: readonly Move[]): void {
    this.stopPlaying();
    this.moves = [...moves];
    this.cursor = 0;
    this.start = this.controller.state.clone();
    this.emit();
  }

  /** Plays the next solution move.  Returns false if there is none or the cube no longer matches. */
  stepForward(): boolean {
    if (!this.start || this.cursor >= this.moves.length) return false;
    if (!this.inSync()) {
      this.stopAndClear({ snap: false });
      return false;
    }
    this.busy = true;
    try {
      this.controller.enqueueMove(this.moves[this.cursor]);
    } finally {
      this.busy = false;
    }
    this.cursor++;
    this.emit();
    return true;
  }

  /** Takes the last played solution move back (plays its inverse). */
  stepBackward(): boolean {
    if (!this.start || this.cursor === 0) return false;
    if (!this.inSync()) {
      this.stopAndClear({ snap: false });
      return false;
    }
    const played = this.moves[this.cursor - 1];
    const history = this.controller.moveHistory;
    this.busy = true;
    try {
      const last = history[history.length - 1];
      if (last && sameMove(last, played)) this.controller.undo(); // plays the inverse and keeps history tidy
      else this.controller.enqueueMove(invertMove(played));
    } finally {
      this.busy = false;
    }
    this.cursor--;
    this.emit();
    return true;
  }

  playPause(): void {
    if (this.playing) {
      this.stopPlaying();
      this.emit();
      return;
    }
    if (!this.start || this.cursor >= this.moves.length) return;
    this.playing = true;
    const token = ++this.runToken;
    this.playbackDone = this.run(token);
    this.emit();
  }

  setSpeed(speed: number): void {
    if (!(speed > 0)) return;
    this.speed = speed;
    this.emit();
  }

  /** Stops playback and forgets the solution.  `snap` (default) also drops queued animations and jumps the view to the current state. */
  stopAndClear(options: { snap?: boolean } = {}): void {
    this.stopPlaying();
    this.moves = [];
    this.cursor = 0;
    this.start = null;
    if (options.snap ?? true) {
      this.busy = true;
      try {
        this.controller.interruptAndClear();
      } finally {
        this.busy = false;
      }
    }
    this.emit();
  }

  // ---------- internals ----------

  private expectedState(n: number): CubeState {
    return this.start!.clone().applySequence(this.moves.slice(0, n));
  }

  private inSync(): boolean {
    return this.controller.state.equals(this.expectedState(this.cursor));
  }

  private stopPlaying(): void {
    this.playing = false;
    this.runToken++;
  }

  private async run(token: number): Promise<void> {
    while (token === this.runToken && this.cursor < this.moves.length) {
      if (!this.stepForward()) break;
      await this.waitIdle();
      if (token !== this.runToken) return;
      await this.delay(this.baseIntervalMs / this.speed);
    }
    if (token === this.runToken) {
      this.playing = false;
      this.emit();
    }
  }

  private emit(): void {
    const v = this.view;
    for (const fn of [...this.listeners]) fn(v);
  }
}
