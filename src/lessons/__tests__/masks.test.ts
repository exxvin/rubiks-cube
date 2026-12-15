import { describe, it, expect } from 'vitest';
import { ALL_HOMES, computeCubieStates, homeKey, matchesSelector, parseHomeKey, pieceType, type MaskRule } from '../masks';
import { getLesson } from '../curriculum';

const count = (m: Map<string, string>, state: string) => [...m.values()].filter((s) => s === state).length;

describe('pieceType / selectors', () => {
  it('classifies the 26 pieces as 6 centres, 12 edges, 8 corners', () => {
    const types = ALL_HOMES.map(pieceType);
    expect(types.filter((t) => t === 'center')).toHaveLength(6);
    expect(types.filter((t) => t === 'edge')).toHaveLength(12);
    expect(types.filter((t) => t === 'corner')).toHaveLength(8);
  });
  it('matches by type and coordinates', () => {
    expect(ALL_HOMES.filter((h) => matchesSelector(h, { types: ['edge'], y: 1 }))).toHaveLength(4);
    expect(ALL_HOMES.filter((h) => matchesSelector(h, { types: ['corner'], y: -1 }))).toHaveLength(4);
    expect(ALL_HOMES.filter((h) => matchesSelector(h, { y: 1 }))).toHaveLength(9); // top layer: 4 corners + 4 edges + the centre
    expect(ALL_HOMES.filter((h) => matchesSelector(h, { x: [0, 1] }))).toHaveLength(17);
    expect(ALL_HOMES.filter((h) => matchesSelector(h, {}))).toHaveLength(26);
  });
  it('home keys round-trip', () => {
    expect(parseHomeKey(homeKey([1, -1, 0]))).toEqual([1, -1, 0]);
  });
});

describe('computeCubieStates', () => {
  const rules: MaskRule[] = [
    { select: {}, state: 'dimmed' },
    { select: { types: ['edge'], y: 1 }, state: 'active' },
    { select: { types: ['center'] }, state: 'highlighted', from: 2, to: 3 },
  ];

  it('applies rules in order', () => {
    const m = computeCubieStates(rules, 0);
    expect(count(m, 'active')).toBe(4);
    expect(count(m, 'dimmed')).toBe(22);
    expect(count(m, 'highlighted')).toBe(0);
  });

  it('honours from/to step ranges', () => {
    expect(count(computeCubieStates(rules, 1), 'highlighted')).toBe(0);
    expect(count(computeCubieStates(rules, 2), 'highlighted')).toBe(6);
    expect(count(computeCubieStates(rules, 3), 'highlighted')).toBe(6);
    expect(count(computeCubieStates(rules, 4), 'highlighted')).toBe(0);
  });

  it('highlights affected pieces only where the rules left them active', () => {
    const affected = [[1, 1, 0], [0, 0, 1]]; // an active white edge, and a dimmed centre
    const m = computeCubieStates(rules, 0, affected);
    expect(m.get('1,1,0')).toBe('highlighted');
    expect(m.get('0,0,1')).toBe('dimmed');
  });

  it('no rules: everything active', () => {
    expect(count(computeCubieStates([], 0), 'active')).toBe(26);
  });
});

describe('lesson masks', () => {
  it('anatomy highlights centres, then edges, then corners, dimming the rest', () => {
    const a = getLesson('t1-anatomy')!;
    const s = (n: number) => computeCubieStates(a.stickerMaskRules, n);
    expect([count(s(0), 'active'), count(s(0), 'dimmed')]).toEqual([26, 0]);
    expect([count(s(1), 'highlighted'), count(s(1), 'dimmed')]).toEqual([6, 20]);
    expect([count(s(2), 'highlighted'), count(s(2), 'dimmed')]).toEqual([12, 14]);
    expect([count(s(3), 'highlighted'), count(s(3), 'dimmed')]).toEqual([8, 18]);
    expect(count(s(4), 'active')).toBe(26);
  });
  it('daisy shows the 4 white edges and the centres, everything else dimmed', () => {
    const m = computeCubieStates(getLesson('t2-daisy')!.stickerMaskRules, 0);
    expect([count(m, 'active'), count(m, 'dimmed')]).toEqual([10, 16]);
  });
  it('first corners shows the white corners and white edges and the centres', () => {
    const m = computeCubieStates(getLesson('t2-first-corners')!.stickerMaskRules, 0);
    expect(count(m, 'active')).toBe(4 + 4 + 6);
  });
});
