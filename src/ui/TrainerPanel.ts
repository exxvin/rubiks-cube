// Thin DOM layer for the scramble and notation-trainer panels declared in index.html.
// No logic beyond showing values and forwarding clicks.

import { describeMove, type DrillLevel, type DrillStats } from '../lessons/DrillRunner';
import { moveToString, type Move } from '../engine/Notation';

export interface TrainerPanelHandlers {
  onScramble(): void;
  onReset(): void;
  onToggleDrill(level: DrillLevel): void;
  /** The level select changed; the owner restarts the drill if one is running. */
  onLevelChange(level: DrillLevel): void;
}

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing element #${id} in index.html`);
  return node as T;
}

export class TrainerPanel {
  private readonly scrambleText = el<HTMLElement>('scramble-text');
  private readonly level = el<HTMLSelectElement>('drill-level');
  private readonly toggle = el<HTMLButtonElement>('btn-drill-toggle');
  private readonly target = el<HTMLElement>('drill-target');
  private readonly desc = el<HTMLElement>('drill-desc');
  private readonly feedback = el<HTMLElement>('drill-feedback');

  constructor(handlers: TrainerPanelHandlers) {
    // Buttons and the select give focus back to the page so cube keys (and Space) keep working.
    const click = (id: string, fn: () => void) =>
      el<HTMLButtonElement>(id).addEventListener('click', (e) => {
        fn();
        (e.currentTarget as HTMLElement).blur();
      });
    click('btn-scramble', handlers.onScramble);
    click('btn-reset', handlers.onReset);
    click('btn-drill-toggle', () => handlers.onToggleDrill(this.selectedLevel()));
    this.level.addEventListener('change', () => {
      handlers.onLevelChange(this.selectedLevel());
      this.level.blur();
    });
  }

  selectedLevel(): DrillLevel {
    return this.level.value as DrillLevel;
  }

  setScramble(text: string): void {
    this.scrambleText.textContent = text;
  }

  setDrillActive(active: boolean): void {
    this.toggle.textContent = active ? 'Stop' : 'Start';
    if (!active) {
      this.showTarget(null);
      this.showFeedback('none', '');
    }
  }

  showTarget(move: Move | null): void {
    this.target.textContent = move ? moveToString(move) : '\u2013';
    this.desc.textContent = move ? describeMove(move) : '';
  }

  showFeedback(kind: 'ok' | 'bad' | 'none', text: string): void {
    this.feedback.textContent = text;
    this.feedback.className = kind === 'none' ? 'feedback' : `feedback ${kind}`;
  }

  showStats(s: DrillStats): void {
    el<HTMLElement>('stat-streak').textContent = String(s.streak);
    el<HTMLElement>('stat-best').textContent = String(s.bestStreak);
    el<HTMLElement>('stat-accuracy').textContent = s.attempts === 0 ? '\u2013' : `${Math.round(s.accuracy * 100)}%`;
    el<HTMLElement>('stat-attempts').textContent = String(s.attempts);
  }
}
