import { describe, it, expect } from 'vitest';
import { ALL_MOVE_BASES, parseMove } from '../../engine/Notation';
import { keyLabelForMove } from '../keybinds';

describe('keyLabelForMove', () => {
  it('labels quarter turns, half turns and symbols', () => {
    expect(keyLabelForMove(parseMove('R'))).toBe('I');
    expect(keyLabelForMove(parseMove("R'"))).toBe('K');
    expect(keyLabelForMove(parseMove('R2'))).toBe('Shift + I');
    expect(keyLabelForMove(parseMove('u'))).toBe(',');
    expect(keyLabelForMove(parseMove("y'"))).toBe('A');
    expect(keyLabelForMove(parseMove('y'))).toBe(';');
    expect(keyLabelForMove(parseMove('M'))).toBe('5');
  });
  it('every move has a label', () => {
    for (const base of ALL_MOVE_BASES) for (const t of [base, `${base}'`, `${base}2`]) expect(keyLabelForMove(parseMove(t))).not.toBeNull();
  });
});
