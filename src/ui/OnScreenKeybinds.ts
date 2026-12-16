// Compact on-screen keybind legend & clickable move bar overlaid on the 3D viewport.

import { OUTER_MOVES, moveToString, parseMove, type Move } from '../engine/Notation';
import { keyLabelForMove } from '../input/keybinds';

export interface OnScreenKeybindsHandlers {
  getKeybinds(): Readonly<Record<string, string>>;
  onMove(move: Move): void;
}

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing element #${id} in index.html`);
  return node as T;
}

export class OnScreenKeybinds {
  private readonly root = el<HTMLElement>('onscreen-keybinds');
  private readonly grid = el<HTMLElement>('onscreen-keybinds-grid');
  private readonly toggleBtn = el<HTMLButtonElement>('btn-onscreen-keys');
  private readonly handlers: OnScreenKeybindsHandlers;

  constructor(handlers: OnScreenKeybindsHandlers) {
    this.handlers = handlers;
    this.toggleBtn.addEventListener('click', () => {
      this.setVisible(Boolean(this.root.hidden));
      this.toggleBtn.blur();
    });
    this.render();
  }

  setVisible(visible: boolean): void {
    this.root.hidden = !visible;
    this.toggleBtn.setAttribute('aria-pressed', String(visible));
    this.toggleBtn.textContent = visible ? 'Hide keys' : 'Show keys';
  }

  render(): void {
    const binds = this.handlers.getKeybinds();
    this.grid.innerHTML = '';

    for (const base of OUTER_MOVES) {
      for (const amount of [1, -1] as const) {
        const token = moveToString({ base, amount });
        const move = parseMove(token);
        const key = keyLabelForMove(move, binds);

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'osk-chip';
        btn.title = key ? `Press ${key} for ${token} (Shift + ${key} for ${base}2)` : `Click for ${token}`;

        const moveEl = document.createElement('span');
        moveEl.className = 'osk-move';
        moveEl.textContent = token;

        const keyEl = document.createElement('kbd');
        keyEl.className = 'osk-key';
        keyEl.textContent = key ?? '\u2013';

        btn.append(moveEl, keyEl);
        btn.addEventListener('click', (e) => {
          const clickedMove: Move = e.shiftKey ? { base, amount: 2 } : move;
          this.handlers.onMove(clickedMove);
          btn.blur();
        });
        this.grid.appendChild(btn);
      }
    }
  }
}
