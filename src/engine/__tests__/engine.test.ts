import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import Cube from 'cubejs';
import { CubeState, SOLVED_FACELETS } from '../CubeState';
import {
  ALL_AMOUNTS,
  ALL_MOVE_BASES,
  NotationError,
  algorithmToString,
  expandToOuterMoves,
  invertAlgorithm,
  invertMove,
  parseAlgorithm,
  parseMove,
  validateAlgorithm,
  type Move,
} from '../Notation';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomAlg(len: number, rng: () => number, bases: readonly string[] = ALL_MOVE_BASES): Move[] {
  return Array.from({ length: len }, () => ({
    base: bases[Math.floor(rng() * bases.length)] as Move['base'],
    amount: ALL_AMOUNTS[Math.floor(rng() * 3)],
  }));
}

const OUTER = ['U', 'D', 'L', 'R', 'F', 'B'];
const scrambled = () => new CubeState().applySequence(randomAlg(40, mulberry32(7)));

describe('1. move + inverse returns identity', () => {
  for (const base of ALL_MOVE_BASES) {
    for (const amount of ALL_AMOUNTS) {
      const mv: Move = { base, amount };
      it(`${algorithmToString([mv])} then inverse`, () => {
        expect(new CubeState().applyMove(mv).applyMove(invertMove(mv)).isIdentity()).toBe(true);
        const s = scrambled();
        const t = s.clone().applyMove(mv).applyMove(invertMove(mv));
        expect(t.equals(s)).toBe(true);
      });
    }
  }
});

describe('2. quarter turns have order 4, half turns equal two quarters', () => {
  for (const base of ALL_MOVE_BASES) {
    it(`${base}: x4 = identity, ${base}2 = ${base} ${base}, ${base}' = ${base}^3`, () => {
      const q: Move = { base, amount: 1 };
      const s = scrambled();
      const four = s.clone().applySequence([q, q, q, q]);
      expect(four.equals(s)).toBe(true);
      const half = s.clone().applyMove({ base, amount: 2 });
      expect(half.equals(s.clone().applySequence([q, q]))).toBe(true);
      const prime = s.clone().applyMove({ base, amount: -1 });
      expect(prime.equals(s.clone().applySequence([q, q, q]))).toBe(true);
    });
  }
  it('R U R\' U\' has order 6', () => {
    const alg = parseAlgorithm("R U R' U'");
    const c = new CubeState();
    for (let i = 1; i <= 6; i++) {
      c.applySequence(alg);
      expect(c.isIdentity()).toBe(i === 6);
    }
  });
});

describe('3. sequence followed by invertAlgorithm returns identity', () => {
  it('holds for random sequences of every move type', () => {
    const rng = mulberry32(12345);
    for (let i = 0; i < 100; i++) {
      const alg = randomAlg(1 + Math.floor(rng() * 40), rng);
      const c = new CubeState().applySequence(alg).applySequence(invertAlgorithm(alg));
      expect(c.isIdentity()).toBe(true);
    }
  });
});

describe('4. facelet strings and legality', () => {
  it('solved state round-trips', () => {
    expect(new CubeState().toFaceletString()).toBe(SOLVED_FACELETS);
    expect(CubeState.fromFaceletString(SOLVED_FACELETS).isIdentity()).toBe(true);
  });

  it('round-trips scrambled states (outer moves keep centres fixed)', () => {
    const rng = mulberry32(99);
    for (let i = 0; i < 50; i++) {
      const s = new CubeState().applySequence(randomAlg(30, rng, OUTER));
      const back = CubeState.fromFaceletString(s.toFaceletString());
      expect(back.equals(s)).toBe(true);
      expect(back.validateLegality()).toBe(true);
    }
  });

  it('rotated / sliced states are reported in the normalised frame and stay legal', () => {
    const rng = mulberry32(2024);
    for (let i = 0; i < 50; i++) {
      const s = new CubeState().applySequence(randomAlg(30, rng));
      expect(s.validateLegality()).toBe(true);
      const str = s.toFaceletString();
      const back = CubeState.fromFaceletString(str);
      expect(back.toFaceletString()).toBe(str);
      expect(back.validateLegality()).toBe(true);
    }
  });

  it('rotations keep the cube solved but change the frame', () => {
    const c = new CubeState().applySequence(parseAlgorithm("x y z'"));
    expect(c.isSolved()).toBe(true);
    expect(c.isIdentity()).toBe(false);
    expect(c.toFaceletString()).toBe(SOLVED_FACELETS);
  });

  it('catches illegal states', () => {
    const edit = (changes: Record<number, string>) => {
      const a = [...SOLVED_FACELETS];
      for (const [i, ch] of Object.entries(changes)) a[Number(i)] = ch;
      return CubeState.fromFaceletString(a.join(''));
    };
    // twisted corner (URF rotated in place)
    expect(edit({ 8: 'R', 9: 'F', 20: 'U' }).validateLegality()).toBe(false);
    // flipped edge (UR)
    expect(edit({ 5: 'R', 10: 'U' }).validateLegality()).toBe(false);
    // two swapped edges (UR <-> UF): parity error
    expect(edit({ 5: 'U', 10: 'F', 7: 'U', 19: 'R' }).validateLegality()).toBe(false);
    // two swapped corners: parity error
    const swapped = new CubeState();
    [swapped.cp[0], swapped.cp[1]] = [swapped.cp[1], swapped.cp[0]];
    expect(swapped.validateLegality()).toBe(false);
    // duplicate piece
    const dup = new CubeState();
    dup.ep[1] = dup.ep[0];
    expect(dup.validateLegality()).toBe(false);
    // swapped centres
    const sc = new CubeState();
    [sc.centers[0], sc.centers[3]] = [sc.centers[3], sc.centers[0]];
    expect(sc.validateLegality()).toBe(false);
  });

  it('rejects malformed facelet strings', () => {
    expect(() => CubeState.fromFaceletString('UUU')).toThrow();
    expect(() => CubeState.fromFaceletString('X'.repeat(54))).toThrow();
    expect(() => CubeState.fromFaceletString('U'.repeat(54))).toThrow();
  });
});

describe('agreement with cubejs on face turns', () => {
  const algs = ['R', "R'", 'U2', 'F', 'D', "L'", 'B2', "F' D L2 B R U' F2 D' L B2 R2 U"];
  for (const alg of algs) {
    it(alg, () => {
      const ours = new CubeState().applySequence(parseAlgorithm(alg)).toFaceletString();
      const ref = new Cube();
      ref.move(alg);
      expect(ours).toBe(ref.asString());
    });
  }
});

describe('wide, slice and rotation moves', () => {
  it('each expands to outer turns + rotations with an identical resulting state', () => {
    const rng = mulberry32(5);
    for (const base of ALL_MOVE_BASES) {
      for (const amount of ALL_AMOUNTS) {
        const mv: Move = { base, amount };
        const s = new CubeState().applySequence(randomAlg(25, rng));
        const direct = s.clone().applyMove(mv);
        const viaOuter = s.clone().applySequence(expandToOuterMoves([mv]));
        expect(viaOuter.equals(direct)).toBe(true);
      }
    }
  });

  it('expansion only contains outer moves and rotations', () => {
    const out = expandToOuterMoves(parseAlgorithm("r l' u2 d f b M E' S2"));
    for (const m of out) expect('UDLRFBxyz'.includes(m.base)).toBe(true);
  });

  it('x = R M\' L\', y = U E\' D\', z = F S B\'', () => {
    const eq = (a: string, b: string) =>
      expect(new CubeState().applySequence(parseAlgorithm(a)).equals(new CubeState().applySequence(parseAlgorithm(b)))).toBe(true);
    eq('x', "R M' L'");
    eq('y', "U E' D'");
    eq('z', "F S B'");
  });

  it('Step 4 stress sequences return to exact identity after 600 repeats', () => {
    for (const text of ["M E S x y z", "R U R' U'"]) {
      const alg = parseAlgorithm(text);
      const c = new CubeState();
      for (let i = 0; i < 600; i++) c.applySequence(alg);
      expect(c.isIdentity(), text).toBe(true);
      expect(c.isSolved(), text).toBe(true);
    }
  });
});

describe('notation parser', () => {
  it('parses all move kinds and modifiers', () => {
    expect(algorithmToString(parseAlgorithm("R U2 F' u d' l2 B' M E' S x y' z2"))).toBe("R U2 F' u d' l2 B' M E' S x y' z2");
  });
  it('normalises Rw, R2\' and curly primes', () => {
    expect(algorithmToString(parseAlgorithm("Rw Uw' R2' F’"))).toBe("r u' R2 F'");
  });
  it('ignores parentheses and extra whitespace; empty string is empty algorithm', () => {
    expect(algorithmToString(parseAlgorithm("(R U R' U')  (R U R' U')"))).toBe("R U R' U' R U R' U'");
    expect(parseAlgorithm('   ')).toEqual([]);
  });
  it('rejects invalid tokens', () => {
    for (const bad of ['Q', 'R3', "R''", "R'2", 'RR', 'X', '2R']) {
      expect(() => parseMove(bad), bad).toThrow(NotationError);
    }
    expect(validateAlgorithm("R U Q").valid).toBe(false);
    expect(validateAlgorithm("R U R'").valid).toBe(true);
  });
  it('invertAlgorithm reverses and inverts', () => {
    expect(algorithmToString(invertAlgorithm(parseAlgorithm("R U2 F' M")))).toBe("M' F U2 R'");
  });
});

describe('engine purity', () => {
  it('src/engine has no three or browser-API references', () => {
    const files = readdirSync('src/engine').filter((f) => f.endsWith('.ts'));
    expect(files.length).toBeGreaterThan(0);
    for (const f of files) {
      const text = readFileSync(`src/engine/${f}`, 'utf8');
      expect(text, f).not.toMatch(/from\s+['"]three/);
      expect(text, f).not.toMatch(/\b(document|window|HTMLElement|requestAnimationFrame)\b/);
    }
  });
});
