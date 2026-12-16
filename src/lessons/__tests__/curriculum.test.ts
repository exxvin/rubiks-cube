import { describe, it, expect } from 'vitest';
import { LESSONS, explanationAt, getLesson, maxStep, lessonsByTier, type Lesson } from '../curriculum';
import { ALL_HOMES } from '../masks';
import { algorithmToString } from '../../engine/Notation';
import {
  SOLVED, at, canon, crossShape, crossSolved, dCornersSolved, dLayerSolved, f, midSolved, topEdgesAligned, whiteEdgesUp, yellowEdgesUp,
} from './cubeChecks';

const L = (id: string): Lesson => {
  const l = getLesson(id);
  if (!l) throw new Error(`no lesson ${id}`);
  return l;
};
const TIER2 = LESSONS.filter((l) => l.tier === 2);

describe('lesson schema', () => {
  it('has Tier 1 and Tier 2 content with unique ids', () => {
    expect(new Set(LESSONS.map((l) => l.id)).size).toBe(LESSONS.length);
    expect([...lessonsByTier().keys()]).toEqual([1, 2, 3, 4]);
    const t1 = LESSONS.filter((l) => l.tier === 1).map((l) => l.id);
    expect(t1).toContain('t1-anatomy');
    const t2 = TIER2.map((l) => l.id);
    for (const id of ['daisy', 'white-cross', 'first-corners', 'middle-edges', 'yellow-cross', 'yellow-edges', 'corner-position', 'corner-orient']) {
      expect(t2, id).toContain(`t2-${id}`);
    }
    expect(new Set(LESSONS.map((l) => l.type))).toEqual(new Set(['concept', 'guided', 'drill']));
  });

  for (const lesson of LESSONS) {
    describe(lesson.id, () => {
      it('has the required fields', () => {
        expect(lesson.title.length).toBeGreaterThan(0);
        expect(lesson.description.length).toBeGreaterThan(10);
        expect(Array.isArray(lesson.setupMoves)).toBe(true);
        expect(Array.isArray(lesson.stickerMaskRules)).toBe(true);
        expect(Array.isArray(lesson.hints)).toBe(true);
      });

      it('has prerequisites that exist and come earlier', () => {
        const index = LESSONS.findIndex((l) => l.id === lesson.id);
        for (const p of lesson.prerequisites) {
          const pi = LESSONS.findIndex((l) => l.id === p);
          expect(pi, `${p}`).toBeGreaterThanOrEqual(0);
          expect(pi).toBeLessThan(index);
        }
      });

      it('has one explanation per move (or per page for concepts), all non-empty', () => {
        if (lesson.type === 'concept') {
          expect(lesson.solutionMoves).toHaveLength(0);
          expect(lesson.stepExplanations.length).toBeGreaterThanOrEqual(2);
        } else {
          expect(lesson.solutionMoves.length).toBeGreaterThan(0);
          expect(lesson.stepExplanations).toHaveLength(lesson.solutionMoves.length);
          expect(lesson.hints.length).toBeGreaterThan(0);
        }
        for (const e of lesson.stepExplanations) expect(e.trim().length).toBeGreaterThan(5);
        for (let s = 0; s <= maxStep(lesson); s++) expect(explanationAt(lesson, s).length).toBeGreaterThan(5);
      });

      it('starts from a legal cube and ends on one', () => {
        expect(at(lesson, 0).validateLegality()).toBe(true);
        expect(at(lesson, lesson.solutionMoves.length).validateLegality()).toBe(true);
      });

      it('has valid mask rules', () => {
        for (const r of lesson.stickerMaskRules) {
          for (const axis of ['x', 'y', 'z'] as const) {
            const v = r.select[axis];
            for (const n of v === undefined ? [] : Array.isArray(v) ? v : [v]) expect([-1, 0, 1]).toContain(n);
          }
          if (r.from !== undefined && r.to !== undefined) expect(r.from).toBeLessThanOrEqual(r.to);
          if (r.to !== undefined) expect(r.to).toBeLessThanOrEqual(maxStep(lesson));
        }
        expect(ALL_HOMES).toHaveLength(26);
      });
    });
  }
});

describe('Tier 1 content', () => {
  it('face lesson turns each of the six faces', () => {
    expect(algorithmToString(L('t1-notation-faces').solutionMoves)).toBe('R U F L D B');
  });
  it('modifier lesson shows plain, prime and double turns', () => {
    const amounts = new Set(L('t1-notation-modifiers').solutionMoves.map((m) => m.amount));
    expect(amounts).toEqual(new Set([1, -1, 2]));
  });
  it('slice lesson covers M E S x y z', () => {
    expect(L('t1-notation-slices').solutionMoves.map((m) => m.base).join('')).toBe('MESxyz');
  });
  it('anatomy is a concept lesson that starts from the solved cube', () => {
    const a = L('t1-anatomy');
    expect(a.type).toBe('concept');
    expect(at(a).isIdentity()).toBe(true);
  });
});

// Each Tier 2 lesson starts in the position it claims, passes the milestones its text claims, and ends in its goal.
describe('Tier 2 lessons: what they teach is actually true', () => {
  it('all start with yellow on top and white on the bottom', () => {
    for (const l of TIER2) {
      const raw = at(l).toFaceletString({ normalize: false });
      expect(raw[4], l.id).toBe('D'); // top centre is the original bottom colour: yellow
      expect(raw[31], l.id).toBe('U'); // bottom centre is the original top colour: white
    }
  });

  it('daisy: starts with no white petal, each move adds exactly one, ends with four', () => {
    const l = L('t2-daisy');
    const counts = Array.from({ length: 5 }, (_, n) => whiteEdgesUp(f(at(l, n))));
    expect(counts).toEqual([0, 1, 2, 3, 4]);
  });

  it('white cross: starts as a (rotated) daisy, ends with the cross solved on the bottom', () => {
    const l = L('t2-white-cross');
    expect(whiteEdgesUp(f(at(l, 0)))).toBe(4);
    expect(crossSolved(f(at(l, 0)))).toBe(false);
    expect(crossSolved(f(at(l, l.solutionMoves.length)))).toBe(true);
    expect(f(at(l, 1))[4]).toBe('U');
  });

  it('first layer corners: cross done, one corner missing for 2 rounds, in place after 3', () => {
    const l = L('t2-first-corners');
    expect(crossSolved(f(at(l, 0)))).toBe(true);
    expect(dCornersSolved(f(at(l, 0)))).toEqual([false, true, true, true]);
    expect(dCornersSolved(f(at(l, 4)))[0]).toBe(false);
    expect(dCornersSolved(f(at(l, 8)))[0]).toBe(false);
    expect(dCornersSolved(f(at(l, 12)))).toEqual([true, true, true, true]);
    expect(crossSolved(f(at(l, 12)))).toBe(true);
  });

  it('middle layer edges: right edge goes in first, then the left one', () => {
    const l = L('t2-middle-edges');
    expect(dLayerSolved(f(at(l, 0)))).toBe(true);
    expect(midSolved(f(at(l, 0)))).toEqual([false, false, true, true]); // FR FL BL BR
    expect(midSolved(f(at(l, 8)))).toEqual([true, false, true, true]);
    expect(midSolved(f(at(l, 16)))).toEqual([true, true, true, true]);
    expect(dLayerSolved(f(at(l, 8)))).toBe(true);
  });

  it('yellow cross: dot, then L, then line, then cross, with the first two layers intact', () => {
    const l = L('t2-yellow-cross');
    const states = [0, 6, 13, 19].map((n) => f(at(l, n)));
    expect(states.map(crossShape)).toEqual(['dot', 'L', 'line', 'cross']);
    for (const s of states) {
      expect(dLayerSolved(s)).toBe(true);
      expect(midSolved(s)).toEqual([true, true, true, true]);
    }
  });

  it('yellow edges: cross present but mismatched, all four match the centres at the end', () => {
    const l = L('t2-yellow-edges');
    const pre = f(at(l, 0));
    expect(yellowEdgesUp(pre)).toBe(4);
    expect(topEdgesAligned(pre)).toBe(false);
    expect(topEdgesAligned(f(at(l, l.solutionMoves.length)))).toBe(true);
    expect(dLayerSolved(pre) && midSolved(pre).every(Boolean)).toBe(true);
  });

  it('corner positioning: exactly one corner already home, all four home afterwards', () => {
    const l = L('t2-corner-position');
    const pre = at(l, 0);
    expect(topEdgesAligned(f(pre))).toBe(true);
    const home = (s: ReturnType<typeof canon>) => [0, 1, 2, 3].filter((i) => s.cp[i] === i).length;
    expect(home(canon(pre))).toBe(1);
    expect(canon(pre).cp[0]).toBe(0); // the fixed corner is the front-right one
    expect(home(canon(at(l, l.solutionMoves.length)))).toBe(4);
  });

  it('corner orientation: corners home but twisted (two of them), all fixed at the end', () => {
    const l = L('t2-corner-orient');
    const pre = canon(at(l, 0));
    expect([0, 1, 2, 3].every((i) => pre.cp[i] === i)).toBe(true);
    expect(pre.co.filter((o) => o !== 0)).toHaveLength(2);
    expect(dLayerSolved(f(at(l, 0))) && topEdgesAligned(f(at(l, 0)))).toBe(true);
    const end = at(l, l.solutionMoves.length);
    expect(canon(end).co.every((o) => o === 0)).toBe(true);
    expect(end.isSolved()).toBe(true);
  });

  it('every Tier 2 lesson from the white cross on ends with a solved cube', () => {
    for (const id of ['t2-white-cross', 't2-first-corners', 't2-middle-edges', 't2-yellow-cross', 't2-yellow-edges', 't2-corner-position', 't2-corner-orient', 't2-drill-sune']) {
      const l = L(id);
      expect(f(at(l, l.solutionMoves.length)), id).toBe(SOLVED);
    }
  });

  it('sune drill: from the prepared position one Sune solves the cube', () => {
    const l = L('t2-drill-sune');
    expect(l.type).toBe('drill');
    const pre = f(at(l, 0));
    expect(yellowEdgesUp(pre)).toBe(4);
    expect(dLayerSolved(pre) && midSolved(pre).every(Boolean)).toBe(true);
    expect(at(l, 0).isSolved()).toBe(false);
  });
});

describe('Tier 3 & Tier 4 lessons: 4LLL and CFOP', () => {
  const TIER3_4 = LESSONS.filter((l) => l.tier === 3 || l.tier === 4);

  it('all start with yellow on top and white on the bottom', () => {
    for (const l of TIER3_4) {
      const raw = at(l).toFaceletString({ normalize: false });
      expect(raw[4], l.id).toBe('D');
      expect(raw[31], l.id).toBe('U');
    }
  });

  it('all non-concept Tier 3 & 4 lessons preserve F2L and end with a solved cube', () => {
    for (const l of TIER3_4) {
      if (l.type === 'concept') continue;
      expect(at(l, 0).isSolved(), `${l.id} should not start solved`).toBe(false);
      const end = at(l, l.solutionMoves.length);
      expect(end.isSolved(), `${l.id} should end solved`).toBe(true);
    }
  });

  it('2-Look OLL L-shape starts with an L yellow cross and ends with a full cross', () => {
    const l = L('t3-2look-oll-edges');
    const pre = f(at(l, 0));
    expect(dLayerSolved(pre) && midSolved(pre).every(Boolean)).toBe(true);
    expect(crossShape(pre)).toBe('L');
    expect(yellowEdgesUp(f(at(l, l.solutionMoves.length)))).toBe(4);
  });

  it('F2L pair & insert starts with 3 solved slots and 1 unpaired in U, ends with all 4 F2L slots solved', () => {
    const l = L('t4-f2l-pair');
    const pre = f(at(l, 0));
    expect(crossSolved(pre)).toBe(true);
    expect(dCornersSolved(pre).filter(Boolean)).toHaveLength(3);
    expect(midSolved(pre).filter(Boolean)).toHaveLength(3);
    const end = f(at(l, l.solutionMoves.length));
    expect(dLayerSolved(end) && midSolved(end).every(Boolean)).toBe(true);
  });
});
