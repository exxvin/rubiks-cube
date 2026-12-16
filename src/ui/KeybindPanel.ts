// DOM layer for the keybind legend & remapper drawer declared in index.html.

import {
  OUTER_MOVES,
  ROTATION_MOVES,
  SLICE_MOVES,
  WIDE_MOVES,
  moveToString,
  parseMove,
  type MoveBase,
} from '../engine/Notation';
import { codeLabel, findKeybindConflict, keyLabelForMove, rebindMove } from '../input/keybinds';

export interface KeybindPanelHandlers {
  getKeybinds(): Readonly<Record<string, string>>;
  onChange(next: Record<string, string>): void;
  onReset(): void;
}

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing element #${id} in index.html`);
  return node as T;
}

const RESERVED_CODES = new Set([
  'Space',
  'Backspace',
  'Escape',
  'ShiftLeft',
  'ShiftRight',
  'ControlLeft',
  'ControlRight',
  'AltLeft',
  'AltRight',
  'MetaLeft',
  'MetaRight',
  'Tab',
  'Enter',
]);

const GROUPS: ReadonlyArray<{ title: string; bases: readonly MoveBase[] }> = [
  { title: 'Outer faces', bases: OUTER_MOVES },
  { title: 'Slices & rotations', bases: [...SLICE_MOVES, ...ROTATION_MOVES] },
  { title: 'Wide turns', bases: WIDE_MOVES },
];

export class KeybindPanel {
  private readonly drawer = el<HTMLElement>('keybind-drawer');
  private readonly list = el<HTMLElement>('keybind-list');
  private readonly warning = el<HTMLElement>('keybind-warning');
  private readonly confirmBtn = el<HTMLButtonElement>('btn-keybinds-confirm');
  private readonly handlers: KeybindPanelHandlers;

  private listeningToken: string | null = null;
  private pendingConflict: { token: string; code: string; conflictToken: string } | null = null;

  constructor(handlers: KeybindPanelHandlers) {
    this.handlers = handlers;

    const click = (id: string, fn: () => void) =>
      el<HTMLButtonElement>(id).addEventListener('click', (e) => {
        fn();
        (e.currentTarget as HTMLElement).blur();
      });

    click('btn-keybinds-open', () => this.open());
    click('btn-keybinds-close', () => this.close());
    click('btn-keybinds-reset', () => {
      this.cancelListening();
      this.handlers.onReset();
      this.render();
    });
    click('btn-keybinds-confirm', () => {
      if (!this.pendingConflict) return;
      const { token, code } = this.pendingConflict;
      this.pendingConflict = null;
      this.listeningToken = null;
      this.handlers.onChange(rebindMove(this.handlers.getKeybinds(), token, code));
      this.clearWarning();
      this.render();
    });

    this.drawer.addEventListener('click', (e) => {
      if (e.target === this.drawer) this.close();
    });

    window.addEventListener('keydown', (e) => {
      if (this.drawer.hidden) return;
      if (e.code === 'Escape') {
        e.preventDefault();
        if (this.listeningToken || this.pendingConflict) {
          this.cancelListening();
          this.render();
        } else {
          this.close();
        }
        return;
      }
      if (!this.listeningToken) return;
      e.preventDefault();
      e.stopPropagation();

      if (RESERVED_CODES.has(e.code)) {
        this.showWarning(`${codeLabel(e.code)} is reserved for app controls. Pick another key.`);
        return;
      }

      const token = this.listeningToken;
      const binds = this.handlers.getKeybinds();
      const conflict = findKeybindConflict(e.code, token, binds);
      if (conflict) {
        this.pendingConflict = { token, code: e.code, conflictToken: conflict };
        this.listeningToken = null;
        this.showWarning(
          `Key "${codeLabel(e.code)}" is already bound to ${conflict}. Click "Replace" to reassign it to ${token} (this unbinds ${conflict}), or pick another key.`,
          true,
        );
        this.render();
        return;
      }

      this.listeningToken = null;
      this.pendingConflict = null;
      this.clearWarning();
      this.handlers.onChange(rebindMove(binds, token, e.code));
      this.render();
    });

    this.render();
  }

  get isOpen(): boolean {
    return !this.drawer.hidden;
  }

  get isListening(): boolean {
    return this.listeningToken !== null;
  }

  open(): void {
    this.drawer.hidden = false;
    this.cancelListening();
    this.render();
  }

  close(): void {
    this.cancelListening();
    this.drawer.hidden = true;
  }

  private cancelListening(): void {
    this.listeningToken = null;
    this.pendingConflict = null;
    this.clearWarning();
  }

  private showWarning(text: string, showConfirm = false): void {
    this.warning.textContent = text;
    this.warning.hidden = false;
    this.confirmBtn.hidden = !showConfirm;
  }

  private clearWarning(): void {
    this.warning.textContent = '';
    this.warning.hidden = true;
    this.confirmBtn.hidden = true;
  }

  render(): void {
    const binds = this.handlers.getKeybinds();
    this.list.innerHTML = '';

    for (const group of GROUPS) {
      const heading = document.createElement('h3');
      heading.textContent = group.title;
      this.list.appendChild(heading);

      const grid = document.createElement('div');
      grid.className = 'keybind-grid';

      for (const base of group.bases) {
        for (const amount of [1, -1] as const) {
          const token = moveToString({ base, amount });
          const row = document.createElement('div');
          row.className = 'keybind-row';

          const moveSpan = document.createElement('span');
          moveSpan.className = 'keybind-move';
          moveSpan.textContent = token;

          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'keybind-key secondary small';
          const isListening = this.listeningToken === token;
          if (isListening) {
            btn.textContent = 'Press key\u2026';
            btn.classList.add('listening');
          } else {
            const label = keyLabelForMove(parseMove(token), binds);
            btn.textContent = label ?? 'Unbound';
            if (!label) btn.classList.add('unbound');
          }

          btn.addEventListener('click', () => {
            this.pendingConflict = null;
            this.clearWarning();
            this.listeningToken = isListening ? null : token;
            this.render();
            btn.blur();
          });

          row.append(moveSpan, btn);
          grid.appendChild(row);
        }
      }

      this.list.appendChild(grid);
    }
  }
}
