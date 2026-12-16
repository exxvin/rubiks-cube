// Tier 3 (last layer in four looks) and Tier 4 (core CFOP): every claim in the lesson text is checked on the real cube.
// All cubes are read in the yellow-top frame (letters = positions after centre normalisation).

import { describe, it, expect } from 'vitest';
import { LESSONS, getLesson, type Lesson } from '../curriculum';
import { SOLVED, at, canon, crossShape, crossSolved, dCornersSolved, dLayerSolved, f, midSolved } from './cubeChecks';

const L = (id: string): Lesson => getLesson(id)!;
const ADVANCED = LESSONS.filter((l) => l.tier >= 3);
const end = (l: Lesson) => at(l, l.solutionMoves.length);

const topAllYellow = (s: string) => [...s.slice(0, 9)].every((c) => c === 'U');
const cornersUp = (s: string) => [0, 2, 6, 8].filter((i) => s[i] === 'U').length;
const edgesUp = (s: string) => [1, 3, 5, 7].filter((i) => s[i] === 'U').length;
const f2lIntact = (s: string) => dLayerSolved(s) && midSolved(s).every(Boolean);
const cpOf = (l: Lesson, n = 0) => canon(at(l, n)).cp.slice(0, 4);
const epOf = (l: Lesson, n = 0) => canon(at(l, n)).ep.slice(0, 4);

describe('Tier 3 and 4: overview', () => {
  it('adds Tier 3 and Tier 4 lessons in the requested areas', () => {
    const ids = ADVANCED.map((l) => l.id);
    for (const id of ['t3-oll-edges', 't3-oll-sune', 't3-oll-antisune', 't3-oll-chain', 't3-pll-adjacent', 't3-pll-diagonal', 't3-pll-edges', 't3-drill-tperm']) expect(ids).toContain(id);
    expect(LESSONS.filter((l) => l.tier === 4 && l.id.startsWith('t4-f2l'))).toHaveLength(3);
    expect(LESSONS.filter((l) => l.tier === 4 && l.id.startsWith('t4-oll'))).toHaveLength(3);
    expect(LESSONS.filter((l) => l.tier === 4 && l.id.startsWith('t4-pll'))).toHaveLength(3);
  });

  it('all start with yellow on top, and the lesson text matches the moves', () => {
    for (const l of ADVANCED) {
      const raw = at(l).toFaceletString({ normalize: false });
      expect(raw[4], l.id).toBe('D');
      expect(raw[31], l.id).toBe('U');
      l.stepExplanations.forEach((e, i) => expect(e.startsWith(`${l.solutionMoves[i].base}`), `${l.id} step ${i}`).toBe(true));
    }
  });

  it('every lesson finishes with the cube solved from a position that is not solved', () => {
    for (const l of ADVANCED) {
      expect(at(l).isSolved(), `${l.id} start`).toBe(false);
      expect(f(end(l)), l.id).toBe(SOLVED);
    }
  });

  it('prerequisites form one chain through the curriculum', () => {
    for (let i = 1; i < ADVANCED.length; i++) expect(ADVANCED[i].prerequisites.length).toBeGreaterThan(0);
    expect(L('t3-oll-edges').prerequisites).toEqual(['t2-corner-orient']);
    expect(L('t4-f2l-connected').prerequisites).toEqual(['t3-pll-edges']);
  });
});

describe('Tier 3: 2-look OLL', () => {
  it('edges: dot, then an L at the front and right, then the cross; the first two layers stay solved', () => {
    const l = L('t3-oll-edges');
    const s = [0, 6, 12].map((n) => f(at(l, n)));
    expect(s.map(crossShape)).toEqual(['dot', 'L', 'cross']);
    expect(s[1][5] === 'U' && s[1][7] === 'U').toBe(true); // yellow edges at right and front
    for (const x of s) expect(f2lIntact(x)).toBe(true);
    expect(l.solutionMoves.some((m) => m.base === 'f')).toBe(true);
  });

  it('Sune: one corner up at the front-left, front-right corner shows yellow on the front; ends all yellow', () => {
    const l = L('t3-oll-sune');
    const pre = f(at(l, 0));
    expect(f2lIntact(pre) && edgesUp(pre) === 4).toBe(true);
    expect(cornersUp(pre)).toBe(1);
    expect(pre[6]).toBe('U'); // front-left corner faces up
    expect(pre[20]).toBe('U'); // front-right corner's yellow is on the front
    expect(topAllYellow(f(end(l)))).toBe(true);
  });

  it('Antisune: one corner up at the back-right; after a half turn the front-right corner shows yellow on the right', () => {
    const l = L('t3-oll-antisune');
    const pre = at(l, 0);
    expect(f2lIntact(f(pre)) && edgesUp(f(pre)) === 4).toBe(true);
    expect(cornersUp(f(pre))).toBe(1);
    expect(f(pre)[2]).toBe('U');
    const turned = f(pre.clone().applyMove({ base: 'U', amount: 2 }));
    expect(turned[6]).toBe('U');
    expect(turned[9]).toBe('U');
    expect(topAllYellow(f(end(l)))).toBe(true);
  });

  it('no corner up: yellow on back, back, left, right; one Sune leaves a lone corner, a U puts it front-left, a second Sune finishes', () => {
    const l = L('t3-oll-chain');
    const pre = f(at(l, 0));
    expect(cornersUp(pre)).toBe(0);
    expect([47, 45, 38, 9].every((i) => pre[i] === 'U')).toBe(true);
    expect(f2lIntact(pre) && edgesUp(pre) === 4).toBe(true);
    const mid = f(at(l, 7));
    expect(cornersUp(mid)).toBe(1);
    expect(mid[8]).toBe('U'); // lone corner at the front-right
    expect(f(at(l, 8))[6]).toBe('U'); // after the U it is at the front-left
    expect(topAllYellow(f(at(l, 15)))).toBe(true);
    expect(f2lIntact(mid)).toBe(true);
  });
});

describe('Tier 3: 2-look PLL', () => {
  const lastLayerSetup = (l: Lesson) => {
    const s = f(at(l, 0));
    expect(topAllYellow(s), l.id).toBe(true);
    expect(f2lIntact(s), l.id).toBe(true);
  };

  it('adjacent corners (T-perm): headlights on the left, right corners and left/right edges swapped', () => {
    for (const id of ['t3-pll-adjacent', 't3-drill-tperm']) {
      const l = L(id);
      lastLayerSetup(l);
      expect(cpOf(l)).toEqual([3, 1, 2, 0]); // front-right and back-right swapped; left pair (headlights) home
      expect(epOf(l)).toEqual([2, 1, 0, 3]); // right and left edges swapped
      expect(l.solutionMoves).toHaveLength(14);
      expect(f(end(l))).toBe(SOLVED);
    }
  });

  it('diagonal corners (Y-perm): front-right and back-left swapped, no headlights', () => {
    const l = L('t3-pll-diagonal');
    lastLayerSetup(l);
    expect(cpOf(l)).toEqual([2, 1, 0, 3]);
    expect(epOf(l)).toEqual([0, 1, 3, 2]);
    // headlights check: no two corners on the same side are both home
    const home = cpOf(l).map((c, i) => c === i);
    const sides = [[0, 1], [1, 2], [2, 3], [3, 0]]; // front, left, back, right pairs of top corner slots
    expect(sides.some(([a, b]) => home[a] && home[b])).toBe(false);
  });

  it('edges (Ua-perm): corners home, back edge home, the other three edges cycle', () => {
    const l = L('t3-pll-edges');
    lastLayerSetup(l);
    expect(cpOf(l)).toEqual([0, 1, 2, 3]);
    expect(epOf(l)).toEqual([2, 0, 1, 3]);
  });

  it('the T-perm lesson comes with headlights on the left in the text and really has them', () => {
    const l = L('t3-pll-adjacent');
    const home = cpOf(l).map((c, i) => c === i);
    expect(home[1] && home[2]).toBe(true); // front-left and back-left: the left side
  });

  it('the drill lesson is a drill', () => {
    expect(L('t3-drill-tperm').type).toBe('drill');
  });
});

describe('Tier 4: F2L', () => {
  const slotsOtherThanFrontRightDone = (s: string) => dCornersSolved(s).slice(1).every(Boolean) && midSolved(s).slice(1).every(Boolean);

  for (const id of ['t4-f2l-connected', 't4-f2l-split', 't4-f2l-stuck']) {
    it(`${id}: cross and three other slots done; this slot's corner and edge are out`, () => {
      const l = L(id);
      const s = f(at(l, 0));
      expect(crossSolved(s)).toBe(true);
      expect(slotsOtherThanFrontRightDone(s)).toBe(true);
      expect(dCornersSolved(s)[0]).toBe(false);
      expect(midSolved(s)[0]).toBe(false);
      const after = f(end(l));
      expect(dCornersSolved(after)[0] && midSolved(after)[0]).toBe(true);
      expect(l.stickerMaskRules.filter((r) => r.state === 'highlighted')).toHaveLength(2);
    });
  }

  it('connected: corner at the top front-right (white faces front) with its edge beside it at the top right', () => {
    const c = canon(at(L('t4-f2l-connected')));
    expect(c.cp[0]).toBe(4); // DFR corner sits in the top front-right slot
    expect(c.ep[0]).toBe(8); // FR edge sits at the top right
    const raw = f(at(L('t4-f2l-connected')));
    expect(raw[20]).toBe('D'); // white (the bottom colour) on the front side of the corner
    expect(raw[8]).not.toBe('D');
  });

  it('separated: corner at the top front-right with white facing up, edge alone at the top back', () => {
    const l = L('t4-f2l-split');
    const c = canon(at(l));
    expect(c.cp[0]).toBe(4);
    expect(c.ep[3]).toBe(8);
    expect(f(at(l))[8]).toBe('D'); // white up
  });

  it('stuck: corner in its slot but twisted with white facing front, edge at the top right', () => {
    const l = L('t4-f2l-stuck');
    const c = canon(at(l));
    expect(c.cp[4]).toBe(4); // right slot...
    expect(c.co[4]).not.toBe(0); // ...but twisted
    expect(c.ep[0]).toBe(8);
    expect(f(at(l))[26]).toBe('D'); // F9: the corner's front sticker is white
  });
});

describe('Tier 4: OLL', () => {
  const pre = (id: string) => f(at(L(id), 0));
  it('each case has the stated yellow stickers up, with the first two layers solved, and ends all yellow', () => {
    const cases: Array<[string, number, number]> = [
      ['t4-oll-two-two', 2, 2],
      ['t4-oll-cross-no-corners', 0, 4],
      ['t4-oll-flipped-edges', 4, 2],
    ];
    for (const [id, corners, edges] of cases) {
      const s = pre(id);
      expect([cornersUp(s), edgesUp(s)], id).toEqual([corners, edges]);
      expect(f2lIntact(s), id).toBe(true);
      expect(topAllYellow(s), id).toBe(false);
      expect(topAllYellow(f(end(L(id)))), id).toBe(true);
    }
  });
  it('the flipped-edges case uses the lowercase r', () => {
    expect(L('t4-oll-flipped-edges').solutionMoves.some((m) => m.base === 'r')).toBe(true);
  });
});

describe('Tier 4: PLL', () => {
  it('Aa: front-left corner home, other three corners cycle, edges home', () => {
    const l = L('t4-pll-aa');
    expect(f(at(l))).not.toBe(SOLVED);
    expect(topAllYellow(f(at(l)))).toBe(true);
    expect(cpOf(l)).toEqual([2, 1, 3, 0]);
    expect(epOf(l)).toEqual([0, 1, 2, 3]);
  });
  it('H: corners home, edges in two swapped pairs (left-right and front-back); uses the M slice', () => {
    const l = L('t4-pll-h');
    expect(cpOf(l)).toEqual([0, 1, 2, 3]);
    expect(epOf(l)).toEqual([2, 3, 0, 1]);
    expect(l.solutionMoves.every((m) => 'MU'.includes(m.base))).toBe(true);
  });
  it('Ub: corners home, back edge home, the other edges cycle the opposite way to Ua', () => {
    const l = L('t4-pll-ub');
    expect(cpOf(l)).toEqual([0, 1, 2, 3]);
    expect(epOf(l)).toEqual([1, 2, 0, 3]);
    expect(epOf(L('t3-pll-edges'))).not.toEqual(epOf(l));
  });
  it('all PLL cases start with the top face already yellow and the first two layers solved', () => {
    for (const id of ['t4-pll-aa', 't4-pll-h', 't4-pll-ub']) {
      const s = f(at(L(id)));
      expect(topAllYellow(s) && f2lIntact(s), id).toBe(true);
    }
  });
});
