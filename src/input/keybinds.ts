// Default keyboard layout.  Keys are KeyboardEvent.code values (physical QWERTY positions), so the
// layout works regardless of the user's keyboard language.  Hold Shift for a half turn (R2, U2, ...).

import { moveToString, parseMove, type Move } from '../engine/Notation';

export const DEFAULT_KEYBINDS: Readonly<Record<string, string>> = {
  // outer faces (speedcube layout)
  KeyI: 'R', KeyK: "R'",
  KeyD: 'L', KeyE: "L'",
  KeyJ: 'U', KeyF: "U'",
  KeyS: 'D', KeyL: "D'",
  KeyH: 'F', KeyG: "F'",
  KeyW: 'B', KeyO: "B'",
  // wide turns
  KeyU: 'r', KeyM: "r'",
  KeyV: 'l', KeyR: "l'",
  Comma: 'u', KeyC: "u'",
  Period: 'd', KeyX: "d'",
  Digit1: 'f', Digit2: "f'",
  Digit3: 'b', Digit4: "b'",
  // slices
  Digit5: 'M', Digit6: "M'",
  Digit7: 'E', Digit8: "E'",
  Digit9: 'S', Digit0: "S'",
  // whole-cube rotations
  KeyT: 'x', KeyN: "x'",
  Semicolon: 'y', KeyA: "y'",
  KeyP: 'z', KeyQ: "z'",
};

/** The move for a key press, or null if the key is not bound.  Shift turns a quarter turn into a half turn. */
export function moveFromKeyEvent(
  e: { code: string; shiftKey: boolean },
  binds: Readonly<Record<string, string>> = DEFAULT_KEYBINDS,
): Move | null {
  const token = binds[e.code];
  if (!token) return null;
  const move = parseMove(token);
  return e.shiftKey ? { base: move.base, amount: 2 } : move;
}

export function codeLabel(code: string): string {
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  return (
    {
      Comma: ',',
      Period: '.',
      Semicolon: ';',
      Slash: '/',
      Backslash: '\\',
      BracketLeft: '[',
      BracketRight: ']',
      Minus: '-',
      Equal: '=',
      Quote: "'",
    }[code] ?? code
  );
}

/** Returns the move token already bound to `code` (excluding `targetToken`), or null if free. */
export function findKeybindConflict(
  code: string,
  targetToken: string,
  binds: Readonly<Record<string, string>>,
): string | null {
  const existing = binds[code];
  return existing && existing !== targetToken ? existing : null;
}

/** Returns a new keybind map where `targetToken` is bound to `newCode`, removing any old key for `targetToken` and any conflicting binding on `newCode`. */
export function rebindMove(
  binds: Readonly<Record<string, string>>,
  targetToken: string,
  newCode: string,
): Record<string, string> {
  const next: Record<string, string> = {};
  for (const [code, token] of Object.entries(binds)) {
    if (token !== targetToken && code !== newCode) next[code] = token;
  }
  next[newCode] = targetToken;
  return next;
}

/** Human-readable key for a move, e.g. "I" for R, "Shift + I" for R2.  Null if the move has no key. */
export function keyLabelForMove(move: Move, binds: Readonly<Record<string, string>> = DEFAULT_KEYBINDS): string | null {
  const quarter = moveToString({ base: move.base, amount: move.amount === 2 ? 1 : move.amount });
  const code = Object.keys(binds).find((c) => binds[c] === quarter);
  if (!code) return null;
  return move.amount === 2 ? `Shift + ${codeLabel(code)}` : codeLabel(code);
}
