import { describe, it, expect } from 'vitest';
import { ALL_AMOUNTS, ALL_MOVE_BASES, moveToString, parseMove } from '../../engine/Notation';
import { DEFAULT_KEYBINDS, findKeybindConflict, moveFromKeyEvent, rebindMove } from '../keybinds';

describe('default keybinds', () => {
  it('bind every move base in both directions exactly once', () => {
    const tokens = Object.values(DEFAULT_KEYBINDS);
    expect(new Set(tokens).size).toBe(tokens.length);
    expect(tokens).toHaveLength(ALL_MOVE_BASES.length * 2);
    for (const base of ALL_MOVE_BASES) {
      for (const amount of [1, -1] as const) expect(tokens).toContain(moveToString({ base, amount }));
    }
    expect(ALL_AMOUNTS).toContain(2);
  });
  it('every bound token parses', () => {
    for (const t of Object.values(DEFAULT_KEYBINDS)) expect(() => parseMove(t)).not.toThrow();
  });
  it('uses the standard speedcube positions', () => {
    const t = (code: string) => moveToString(moveFromKeyEvent({ code, shiftKey: false })!);
    expect([t('KeyI'), t('KeyK'), t('KeyJ'), t('KeyF'), t('KeyD'), t('KeyE'), t('KeyH'), t('KeyG')]).toEqual(["R", "R'", 'U', "U'", 'L', "L'", 'F', "F'"]);
  });
  it('Shift makes a half turn; unbound keys give null', () => {
    expect(moveToString(moveFromKeyEvent({ code: 'KeyI', shiftKey: true })!)).toBe('R2');
    expect(moveToString(moveFromKeyEvent({ code: 'KeyT', shiftKey: true })!)).toBe('x2');
    expect(moveFromKeyEvent({ code: 'KeyZ', shiftKey: false })).toBeNull();
    expect(moveFromKeyEvent({ code: 'Space', shiftKey: false })).toBeNull();
  });
});

describe('keybind conflict detection and rebinding', () => {
  it('detects when a key is already bound to a different move', () => {
    expect(findKeybindConflict('KeyI', 'U', DEFAULT_KEYBINDS)).toBe('R');
    expect(findKeybindConflict('KeyI', 'R', DEFAULT_KEYBINDS)).toBeNull();
    expect(findKeybindConflict('KeyZ', 'R', DEFAULT_KEYBINDS)).toBeNull();
  });

  it('rebinds a move cleanly without leaving duplicate keys or duplicate moves', () => {
    const next = rebindMove(DEFAULT_KEYBINDS, 'R', 'KeyZ');
    expect(next.KeyZ).toBe('R');
    expect(next.KeyI).toBeUndefined();

    // Rebinding onto an already-used key unbinds the previous owner
    const swapped = rebindMove(DEFAULT_KEYBINDS, 'R', 'KeyJ');
    expect(swapped.KeyJ).toBe('R');
    expect(swapped.KeyI).toBeUndefined();
    expect(Object.values(swapped)).not.toContain('U');
  });
});
