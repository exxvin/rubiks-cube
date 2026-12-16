// DOM layer for the solver panel declared in index.html: readiness badge, Solve button, notation tape, playback controls.

import { SPEEDS, type SolutionView } from '../solver/SolutionPlayer';
import type { SolverStatus } from '../solver/protocol';
import { buildNotationTape, click, el, updateNotationTape } from './dom';

export interface SolverPanelHandlers {
  onSolve(): void;
  onRetry(): void;
  onStepBack(): void;
  onPlayPause(): void;
  onStepForward(): void;
  onClear(): void;
  onSpeed(speed: number): void;
}

export interface SolverPanelState {
  status: SolverStatus;
  error: string | null;
  solving: boolean;
  message: string;
  solution: SolutionView;
}

const BADGE_TEXT: Record<SolverStatus, string> = { initializing: 'starting\u2026', ready: 'ready', error: 'error' };

export class SolverPanel {
  private readonly badge = el<HTMLElement>('solver-badge');
  private readonly solve = el<HTMLButtonElement>('btn-solve');
  private readonly retry = el<HTMLButtonElement>('btn-solver-retry');
  private readonly message = el<HTMLElement>('solver-message');
  private readonly tape = el<HTMLElement>('solver-tape');
  private readonly progress = el<HTMLElement>('solver-progress');
  private readonly back = el<HTMLButtonElement>('btn-sol-back');
  private readonly play = el<HTMLButtonElement>('btn-sol-play');
  private readonly fwd = el<HTMLButtonElement>('btn-sol-fwd');
  private readonly clear = el<HTMLButtonElement>('btn-sol-clear');
  private readonly speed = el<HTMLSelectElement>('sol-speed');
  private builtFor: readonly unknown[] | null = null;

  constructor(handlers: SolverPanelHandlers) {
    for (const s of SPEEDS) {
      const o = document.createElement('option');
      o.value = String(s);
      o.textContent = `${s}\u00d7`;
      if (s === 1) o.selected = true;
      this.speed.appendChild(o);
    }
    click('btn-solve', handlers.onSolve);
    click('btn-solver-retry', handlers.onRetry);
    click('btn-sol-back', handlers.onStepBack);
    click('btn-sol-play', handlers.onPlayPause);
    click('btn-sol-fwd', handlers.onStepForward);
    click('btn-sol-clear', handlers.onClear);
    this.speed.addEventListener('change', () => {
      handlers.onSpeed(Number(this.speed.value));
      this.speed.blur();
    });
  }

  render(state: SolverPanelState): void {
    const { status, solving, solution } = state;
    this.badge.textContent = BADGE_TEXT[status];
    this.badge.className = `badge ${status}`;
    this.badge.title = state.error ?? '';
    this.retry.hidden = status !== 'error';

    this.solve.disabled = status !== 'ready' || solving;
    this.solve.classList.toggle('solving', solving);
    this.solve.textContent = solving ? 'Solving\u2026' : 'Solve';
    this.message.textContent = status === 'error' ? `The solver could not start: ${state.error ?? 'unknown error'}` : state.message;

    if (this.builtFor !== solution.moves) {
      this.builtFor = solution.moves;
      buildNotationTape(this.tape, solution.moves);
    }
    updateNotationTape(this.tape, solution.cursor, true);

    const has = solution.moves.length > 0;
    this.back.disabled = !has || solution.cursor === 0;
    this.fwd.disabled = !has || solution.cursor >= solution.moves.length;
    this.play.disabled = !has || solution.cursor >= solution.moves.length;
    this.play.textContent = solution.playing ? '\u23F8 Pause' : '\u25B6 Play';
    this.play.setAttribute('aria-pressed', String(solution.playing));
    this.clear.disabled = !has;
    this.speed.value = String(solution.speed);
    this.progress.textContent = has ? `${solution.cursor} of ${solution.moves.length} moves${solution.finished ? ' \u2013 solved!' : ''}` : '';
  }
}
