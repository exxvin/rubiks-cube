import { describe, it, expect } from 'vitest';
import { CubeState } from '../CubeState';
import { algorithmToString, invertAlgorithm, parseAlgorithm, type FaceMove } from '../Notation';
import { DEFAULT_SCRAMBLE_LENGTH, generateScramble, scrambleToString } from '../Scrambler';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const AXIS: Record<FaceMove, number> = { L: 0, R: 0, U: 1, D: 1, F: 2, B: 2 };

describe('generateScramble', () => {
  it('defaults to 20 outer-face moves', () => {
    const s = generateScramble(undefined, mulberry32(1));
    expect(DEFAULT_SCRAMBLE_LENGTH).toBe(20);
    expect(s).toHaveLength(20);
    for (const m of s) expect('UDLRFB'.includes(m.base)).toBe(true);
  });

  it('never repeats a face and never does the same-axis sandwich (R L R)', () => {
    const rng = mulberry32(2024);
    for (let i = 0; i < 2000; i++) {
      const s = generateScramble(20, rng);
      for (let k = 1; k < s.length; k++) {
        const a = s[k - 1].base as FaceMove;
        const b = s[k].base as FaceMove;
        expect(b, `${scrambleToString(s)}`).not.toBe(a);
        if (k >= 2) {
          const z = s[k - 2].base as FaceMove;
          const sandwiched = AXIS[z] === AXIS[a] && AXIS[a] === AXIS[b];
          expect(sandwiched, `${scrambleToString(s)}`).toBe(false);
        }
      }
    }
  });

  it('always yields a legal state, and the inverse solves it', () => {
    const rng = mulberry32(99);
    for (let i = 0; i < 300; i++) {
      const s = generateScramble(20, rng);
      const c = new CubeState().applySequence(s);
      expect(c.validateLegality()).toBe(true);
      c.applySequence(invertAlgorithm(s));
      expect(c.isIdentity()).toBe(true);
    }
  });

  it('uses every face and all three amounts over many scrambles', () => {
    const rng = mulberry32(5);
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) for (const m of generateScramble(20, rng)) seen.add(m.base + m.amount);
    expect(seen.size).toBe(18);
  });

  it('is deterministic for a seeded rng, and respects other lengths', () => {
    expect(scrambleToString(generateScramble(20, mulberry32(7)))).toBe(scrambleToString(generateScramble(20, mulberry32(7))));
    expect(generateScramble(0)).toEqual([]);
    expect(generateScramble(1)).toHaveLength(1);
    expect(generateScramble(35, mulberry32(3))).toHaveLength(35);
    expect(() => generateScramble(-1)).toThrow();
    expect(() => generateScramble(2.5)).toThrow();
  });

  it('round-trips through the notation parser', () => {
    const s = generateScramble(20, mulberry32(11));
    expect(algorithmToString(parseAlgorithm(scrambleToString(s)))).toBe(scrambleToString(s));
  });
});
