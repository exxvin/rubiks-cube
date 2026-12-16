// The single authority for cube state.  Every move goes through here:
//   1. CubeState is updated immediately (so it is always mathematically valid),
//   2. the move is pushed to history,
//   3. a paired animation token is queued for whoever draws the cube.
// The controller knows nothing about rendering; the renderer pulls tokens and listens for 'snap'.

import { CubeState } from './CubeState';
import { invertMove, type Move } from './Notation';

export interface AnimationToken {
  readonly seq: number;
  readonly move: Move;
}

/**
 * 'enqueue': a new animation token is waiting.
 * 'snap':    pending animations were dropped; the view must jump to the authoritative state now.
 * 'history': the move history changed.
 */
export type ControllerEvent = 'enqueue' | 'snap' | 'history';
export type ControllerListener = (event: ControllerEvent) => void;

export class MoveController {
  /** The authoritative state.  Read it freely; change it only through this controller. */
  readonly state = new CubeState();

  private history: Move[] = [];
  private pending: AnimationToken[] = [];
  private nextSeq = 0;
  private readonly listeners = new Set<ControllerListener>();

  subscribe(listener: ControllerListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  get moveHistory(): readonly Move[] {
    return this.history;
  }

  get pendingCount(): number {
    return this.pending.length;
  }

  /** Applies the move to the state now and queues its animation. */
  enqueueMove(move: Move): void {
    this.state.applyMove(move);
    this.history.push(move);
    this.pending.push({ seq: this.nextSeq++, move });
    this.emit('history');
    this.emit('enqueue');
  }

  enqueueMoves(moves: readonly Move[]): void {
    for (const m of moves) this.enqueueMove(m);
  }

  /** Reverts the most recent move (state now, inverse animation queued).  Returns false if there is nothing to undo. */
  undo(): boolean {
    const last = this.history.pop();
    if (!last) return false;
    const inverse = invertMove(last);
    this.state.applyMove(inverse);
    this.pending.push({ seq: this.nextSeq++, move: inverse });
    this.emit('history');
    this.emit('enqueue');
    return true;
  }

  /** Used by the animator: the next queued animation, in the order the moves were made. */
  takeNextToken(): AnimationToken | undefined {
    return this.pending.shift();
  }

  /** Back to a solved cube with no history; the view snaps. */
  resetImmediate(): void {
    this.state.reset();
    this.history = [];
    this.pending = [];
    this.emit('snap');
    this.emit('history');
  }

  /** Replaces the authoritative state immediately without animation (e.g. restoring persisted state). */
  setStateImmediate(next: CubeState): void {
    this.state.copyFrom(next);
    this.history = [];
    this.pending = [];
    this.emit('snap');
    this.emit('history');
  }

  /**
   * Applies moves without animation (lesson setup, scrambles).  Cancels pending animations; the view snaps.
   * Not added to history unless `record` is set.
   */
  applyInstant(moves: readonly Move[], options: { record?: boolean } = {}): void {
    this.state.applySequence(moves);
    this.pending = [];
    if (options.record) this.history.push(...moves);
    this.emit('snap');
    if (options.record) this.emit('history');
  }

  /** Drops queued animations and makes the view jump to the current state.  The state itself is untouched. */
  interruptAndClear(): void {
    this.pending = [];
    this.emit('snap');
  }

  private emit(event: ControllerEvent): void {
    for (const l of [...this.listeners]) l(event);
  }
}
