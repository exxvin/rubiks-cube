// The lesson schema and the Tier 1-2 curriculum.
//
// Every lesson lists its setup as EXPLICIT moves (never derived by inverting the solution), so the
// starting position is exactly the pre-condition the lesson teaches from.  Tier 2 lessons start with
// `x2`: the cube is turned so YELLOW is on top and white on the bottom (the usual beginner orientation);
// the rest of the setup is written in that orientation.

import { parseAlgorithm, type Move } from '../engine/Notation';
import type { MaskRule, PieceSelector } from './masks';

export type LessonType = 'concept' | 'guided' | 'drill';

export interface Lesson {
  id: string;
  tier: 1 | 2 | 3 | 4;
  type: LessonType;
  title: string;
  /** Shown before the first step. */
  description: string;
  /** Applied instantly (no animation) from a solved cube when the lesson loads. */
  setupMoves: Move[];
  /** The demonstrated / practised moves.  Empty for concept lessons. */
  solutionMoves: Move[];
  /**
   * guided / drill: one explanation per solution move (same order).
   * concept: one explanation per page.
   */
  stepExplanations: string[];
  stickerMaskRules: MaskRule[];
  /** Strategy hints, shown (one per mistake, then repeating the last) when hints are on. */
  hints: string[];
  prerequisites: string[];
}

/** The number of the last step: concept lessons have pages 0..n-1, the others 0..moves. */
export function maxStep(lesson: Lesson): number {
  return lesson.type === 'concept' ? lesson.stepExplanations.length - 1 : lesson.solutionMoves.length;
}

/** The explanation to show at a step (see maxStep for what a step is). */
export function explanationAt(lesson: Lesson, step: number): string {
  if (lesson.type === 'concept') return lesson.stepExplanations[Math.min(step, lesson.stepExplanations.length - 1)] ?? '';
  return step === 0 ? lesson.description : (lesson.stepExplanations[step - 1] ?? '');
}

// ---------- piece selectors (home cells of the ORIGINAL cube: white = +y) ----------

const ALL: PieceSelector = {};
const CENTERS: PieceSelector = { types: ['center'] };
const EDGES: PieceSelector = { types: ['edge'] };
const CORNERS: PieceSelector = { types: ['corner'] };
const WHITE_EDGES: PieceSelector = { types: ['edge'], y: 1 };
const WHITE_CORNERS: PieceSelector = { types: ['corner'], y: 1 };
const WHITE_LAYER: PieceSelector = { y: 1 };
const MIDDLE_EDGES: PieceSelector = { types: ['edge'], y: 0 };
const YELLOW_EDGES: PieceSelector = { types: ['edge'], y: -1 };
const YELLOW_CORNERS: PieceSelector = { types: ['corner'], y: -1 };
const YELLOW_LAYER: PieceSelector = { y: -1 };
const F2L_LAYERS: PieceSelector = { y: [0, 1] };

/** Dim everything, then bring the given pieces back to full colour. */
const focus = (...keep: PieceSelector[]): MaskRule[] => [
  { select: ALL, state: 'dimmed' },
  ...keep.map((select): MaskRule => ({ select, state: 'active' })),
];

const alg = parseAlgorithm;

// ---------- Tier 1: the cube and its notation ----------

const anatomy: Lesson = {
  id: 't1-anatomy',
  tier: 1,
  type: 'concept',
  title: 'Cube anatomy',
  description: 'Meet the pieces of the cube.',
  setupMoves: [],
  solutionMoves: [],
  stepExplanations: [
    'A 3x3x3 cube has 26 visible pieces: 6 centers, 12 edges and 8 corners. (The 27th, in the middle, is the hidden core that holds it together.) Use Next to meet each kind.',
    'CENTERS (6): one sticker each. A center never moves relative to the other centers, so it tells you what color its face is. White is opposite yellow, green opposite blue, red opposite orange.',
    'EDGES (12): two stickers each. An edge sits between two centers, so it belongs next to both of their colors. Edges only ever swap places with other edges.',
    'CORNERS (8): three stickers each. A corner sits where three faces meet and belongs next to all three of their colors. Corners only ever swap places with other corners.',
    'A turn moves a whole layer of 9 pieces: 4 corners, 4 edges and the center. Because centers hold the colors, solving the cube means putting every edge and corner back beside its own centers.',
  ],
  stickerMaskRules: [
    { select: ALL, state: 'dimmed', from: 1, to: 3 },
    { select: CENTERS, state: 'highlighted', from: 1, to: 1 },
    { select: EDGES, state: 'highlighted', from: 2, to: 2 },
    { select: CORNERS, state: 'highlighted', from: 3, to: 3 },
  ],
  hints: [],
  prerequisites: [],
};

const notationFaces: Lesson = {
  id: 't1-notation-faces',
  tier: 1,
  type: 'guided',
  title: 'Notation: face turns',
  description: 'Each letter names a face: R, L, U, D, F, B. A letter on its own means a clockwise quarter turn of that face, as if you looked straight at it.',
  setupMoves: [],
  solutionMoves: alg('R U F L D B'),
  stepExplanations: [
    'R: Right face, clockwise.',
    'U: Up (top) face, clockwise.',
    'F: Front face, clockwise.',
    'L: Left face, clockwise (as seen from the left, so the front goes down).',
    'D: Down (bottom) face, clockwise (as seen from below, so the front goes right).',
    'B: Back face, clockwise (as seen from behind).',
  ],
  stickerMaskRules: [],
  hints: ['Press the key for each face in order: R U F L D B.', 'Backspace undoes a turn if you slip.'],
  prerequisites: ['t1-anatomy'],
};

const notationModifiers: Lesson = {
  id: 't1-notation-modifiers',
  tier: 1,
  type: 'guided',
  title: 'Notation: primes and doubles',
  description: "A mark after the letter changes the turn: an apostrophe (R') is counter-clockwise, a 2 (R2) is a half turn.",
  setupMoves: [],
  solutionMoves: alg("R U' F2 L' D B2 R'"),
  stepExplanations: [
    'R: no mark means a clockwise quarter turn.',
    "U': the apostrophe (say 'prime') means counter-clockwise.",
    'F2: the 2 means a half turn. Direction does not matter, so it is typed with Shift.',
    "L': counter-clockwise on the left face.",
    'D: clockwise on the bottom face.',
    'B2: a half turn of the back face.',
    "R': counter-clockwise on the right face. It undoes the very first move.",
  ],
  stickerMaskRules: [],
  hints: ["An apostrophe is a counter-clockwise turn. For a 2, hold Shift and press the face's key."],
  prerequisites: ['t1-notation-faces'],
};

const notationSlices: Lesson = {
  id: 't1-notation-slices',
  tier: 1,
  type: 'guided',
  title: 'Notation: slices and rotations',
  description: 'M, E and S turn the middle slices. x, y and z turn the whole cube, which changes your view but nothing else.',
  setupMoves: [],
  solutionMoves: alg('M E S x y z'),
  stepExplanations: [
    'M: the Middle slice between L and R. It turns in the same direction as L.',
    'E: the Equator slice between U and D. It turns in the same direction as D.',
    'S: the Standing slice between F and B. It turns in the same direction as F.',
    'x: rotate the whole cube like an R turn.',
    'y: rotate the whole cube like a U turn.',
    'z: rotate the whole cube like an F turn.',
  ],
  stickerMaskRules: [],
  hints: ['Keys: 5 = M, 7 = E, 9 = S, T = x, ; = y, P = z.', 'x, y and z rotate the cube without changing the puzzle.'],
  prerequisites: ['t1-notation-modifiers'],
};

// ---------- Tier 2: beginner layer-by-layer (yellow on top, white on the bottom) ----------

const daisy: Lesson = {
  id: 't2-daisy',
  tier: 2,
  type: 'guided',
  title: 'Daisy',
  description:
    'Yellow is on top. Build a "daisy": the four white edges around the yellow center, each with its white sticker facing up. Here two white edges sit on the bottom facing down and two sit in the middle layer.',
  setupMoves: alg('x2 F2 R2 B2 L2 B R2 F L2'),
  solutionMoves: alg("L2 F' R2 B'"),
  stepExplanations: [
    'L2: the white-orange edge is on the bottom layer, white facing down, under the left side. A half turn of that face flips it up to the top with white facing up: the first petal.',
    "F': the white-blue edge is in the middle layer, front-right. Turning the front face counter-clockwise swings it up into the top layer, white facing up: the second petal.",
    'R2: the white-red edge is on the bottom, white facing down, under the right side. A half turn lifts it to the top with white up: the third petal.',
    "B': the last white edge (white-green) is in the middle layer at the back-left. Turning the back face counter-clockwise swings it up to the top: the daisy is complete.",
  ],
  stickerMaskRules: focus(WHITE_EDGES, CENTERS),
  hints: [
    'An edge on the bottom with white facing down: turn its face twice (a 2 move) to flip it to the top.',
    'An edge in the middle layer: turn the face that is on the side of the white sticker, one quarter turn, to swing it to the top.',
  ],
  prerequisites: ['t1-notation-modifiers'],
};

const whiteCross: Lesson = {
  id: 't2-white-cross',
  tier: 2,
  type: 'guided',
  title: 'White cross',
  description:
    'Turn the daisy into a white cross on the bottom. Match each petal\'s side color with its center, then turn that face twice. Here the petals are one slot off.',
  setupMoves: alg('x2 L2 B2 R2 F2 U'),
  solutionMoves: alg("U' F2 R2 B2 L2"),
  stepExplanations: [
    "U': turn the top layer until the petals' side colors sit above matching centers. The petals keep their order, so one turn lines all four up at once.",
    'F2: the white-blue petal sits above the blue center. A half turn of the front face sends it down to the bottom, white facing down.',
    'R2: the white-red petal sits above the red center. A half turn of the right face sends it down.',
    'B2: the white-green petal sits above the green center. A half turn of the back face sends it down.',
    'L2: the white-orange petal sits above the orange center. A half turn of the left face finishes the white cross.',
  ],
  stickerMaskRules: focus(WHITE_EDGES, CENTERS),
  hints: [
    "Rotate the top (U) until a petal's side color matches the center below it.",
    'Then turn that face twice (a 2 move): the white edge drops down with white facing down.',
  ],
  prerequisites: ['t2-daisy'],
};

const trigger = (round: number, last: boolean): string[] =>
  round === 1
    ? [
        'R (round 1): turn the right face clockwise. The yellow corner in the slot swings out and up.',
        'U (round 1): turn the top layer clockwise to bring the white corner back above the slot.',
        "R' (round 1): turn the right face back; the white corner drops down toward the slot.",
        "U' (round 1): turn the top back. One round (R U R' U') is done. Keep repeating until the white sticker faces down.",
      ]
    : [
        `R (round ${round}): right face clockwise.`,
        `U (round ${round}): top layer clockwise.`,
        `R' (round ${round}): right face back.`,
        last
          ? "U' (round 3): top layer back. The white corner is now in its slot with the white sticker facing down: the first layer is complete."
          : `U' (round ${round}): top layer back. Check the white corner again.`,
      ];

const firstCorners: Lesson = {
  id: 't2-first-corners',
  tier: 2,
  type: 'guided',
  title: 'First layer corners',
  description:
    'Finish the white layer. The white-blue-red corner sits right above its slot at the front-right with its white sticker facing up, and a yellow corner is in the slot. Repeat R U R\' U\' until the white corner drops in. From this position it takes three rounds.',
  setupMoves: alg("x2 R U R' U' R U R' U' R U R' U'"),
  solutionMoves: alg("R U R' U' R U R' U' R U R' U'"),
  stepExplanations: [...trigger(1, false), ...trigger(2, false), ...trigger(3, true)],
  stickerMaskRules: focus(WHITE_CORNERS, WHITE_EDGES, CENTERS),
  hints: [
    'Place the white corner above the slot it belongs in (front-right), then repeat R U R\' U\'.',
    'Stop when the white sticker faces down and the corner matches the centers beside it.',
  ],
  prerequisites: ['t2-white-cross'],
};

const insertRight: string[] = [
  'U: turn the top layer clockwise. (Start: the edge is above the front center, its front color matches that center, and it belongs on the RIGHT.)',
  'R: turn the right face clockwise, opening the front-right slot.',
  "U': turn the top layer back.",
  "R': turn the right face back.",
  "U': turn the top layer counter-clockwise to swing the edge in front of the slot.",
  "F': turn the front face counter-clockwise.",
  'U: turn the top layer clockwise.',
  'F: turn the front face back. The edge has slid into the front-right slot.',
];

const insertLeft: string[] = [
  "U': turn the top layer counter-clockwise. (Start: the edge is above the front center, its front color matches that center, and it belongs on the LEFT.)",
  "L': turn the left face counter-clockwise, opening the front-left slot.",
  'U: turn the top layer clockwise.',
  'L: turn the left face back.',
  'U: turn the top layer clockwise to swing the edge in front of the slot.',
  'F: turn the front face clockwise.',
  "U': turn the top layer back.",
  "F': turn the front face back. The edge has slid into the front-left slot.",
];

const middleEdges: Lesson = {
  id: 't2-middle-edges',
  tier: 2,
  type: 'guided',
  title: 'Middle layer edges',
  description:
    'With the white layer done, put the four middle-layer edges (the ones with no yellow) in place. Here a blue-red edge is waiting at the top front and goes right; after it, a blue-orange edge arrives at the top front and goes left.',
  setupMoves: alg("x2 F U F' U' L' U' L U F' U' F U R U R' U'"),
  solutionMoves: alg("U R U' R' U' F' U F U' L' U L U F U' F'"),
  stepExplanations: [...insertRight, ...insertLeft],
  stickerMaskRules: focus(WHITE_LAYER, MIDDLE_EDGES, CENTERS),
  hints: [
    'Find a top-layer edge with no yellow. Turn the top until its front color matches the front center.',
    "It belongs on the right: U R U' R' U' F' U F. It belongs on the left: U' L' U L U F U' F'.",
  ],
  prerequisites: ['t2-first-corners'],
};

const crossRound = (n: number, note: string): string[] => [
  `F (round ${n}): start the sequence by turning the front face clockwise.`,
  `R (round ${n}): turn the right face clockwise.`,
  `U (round ${n}): turn the top layer clockwise.`,
  `R' (round ${n}): turn the right face back.`,
  `U' (round ${n}): turn the top layer back.`,
  `F' (round ${n}): turn the front face back. ${note}`,
];

const yellowCross: Lesson = {
  id: 't2-yellow-cross',
  tier: 2,
  type: 'guided',
  title: 'Yellow cross',
  description:
    'Make a yellow cross on top. Look at the yellow edges facing up: a dot (none), an L (two next to each other), a line (two opposite), or a cross (all four). The same sequence F R U R\' U\' F\' moves you along: dot, L, line, cross.',
  setupMoves: alg("x2 F U R U' R' F' F U R U' R' F' U2 F U R U' R' F'"),
  solutionMoves: alg("F R U R' U' F' U2 F R U R' U' F' F R U R' U' F'"),
  stepExplanations: [
    ...crossRound(1, 'The dot has become an L-shape.'),
    'U2: turn the top a half turn so the L sits at the back-left (its corner on the back-left). That is the position the sequence needs for an L.',
    ...crossRound(2, 'The L has become a line.'),
    ...crossRound(3, 'The line has become a cross. (The F\' and the next F cancel, so round 3 really starts at R.)'),
  ],
  stickerMaskRules: focus(YELLOW_EDGES, CENTERS),
  hints: [
    'Dot: run the sequence once, anywhere. L-shape: turn the top so its two yellow edges are at the back and the left. Line: turn the top so it runs left to right.',
    "Then do F R U R' U' F'. Repeat until all four yellow edges face up.",
  ],
  prerequisites: ['t2-middle-edges'],
};

const yellowEdges: Lesson = {
  id: 't2-yellow-edges',
  tier: 2,
  type: 'guided',
  title: 'Yellow edge alignment',
  description:
    'Make each yellow edge\'s side color match the center below it. Here the right and back edges are already correct and the front and left edges need to swap. Hold the correct pair at the back and right, then run the sequence.',
  setupMoves: alg("x2 U' R U2 R' U' R U' R'"),
  solutionMoves: alg("R U R' U R U2 R' U"),
  stepExplanations: [
    "R: turn the right face clockwise. (The sequence is Sune followed by U: it swaps the front and left edges while leaving the right and back edges alone.)",
    "U: turn the top layer clockwise.",
    "R': turn the right face back.",
    'U: turn the top layer clockwise again.',
    'R: turn the right face clockwise.',
    'U2: a half turn of the top layer.',
    "R': turn the right face back.",
    'U: a final top turn. The front and left edges have swapped and all four yellow edges now match their centers.',
  ],
  stickerMaskRules: focus(YELLOW_EDGES, CENTERS),
  hints: [
    'Turn the top until at least two yellow edges match their centers. If they are adjacent, put them at the back and right.',
    "Run R U R' U R U2 R' U. Check again and repeat if needed.",
  ],
  prerequisites: ['t2-yellow-cross'],
};

const cornerPosition: Lesson = {
  id: 't2-corner-position',
  tier: 2,
  type: 'guided',
  title: 'Yellow corner positioning',
  description:
    'Get the four yellow corners into the right places (their twist does not matter yet). One corner is already where it belongs: hold it at the front-right, and the sequence cycles the other three.',
  setupMoves: alg("x2 L' U R U' L U R' U'"),
  solutionMoves: alg("U R U' L' U R' U' L"),
  stepExplanations: [
    'U: turn the top layer clockwise. (The corner that is already correct stays at the front-right in the end; the other three cycle.)',
    "R: turn the right face clockwise.",
    "U': turn the top layer back.",
    "L': turn the left face counter-clockwise.",
    'U: turn the top layer clockwise.',
    "R': turn the right face back.",
    "U': turn the top layer back.",
    'L: turn the left face back. The three corners have cycled, and now all four sit between their own centers.',
  ],
  stickerMaskRules: focus(YELLOW_CORNERS, CENTERS),
  hints: [
    'A corner is in the right place when its three colors match the three centers around it, even if it is twisted.',
    "Hold a correct corner at the front-right and run U R U' L' U R' U' L. If none is correct, run it once anywhere, then look again.",
  ],
  prerequisites: ['t2-yellow-edges'],
};

const twistRound = (n: number, of: number): string[] => [
  `R' (round ${n}/${of}): turn the right face counter-clockwise.`,
  `D' (round ${n}/${of}): turn the bottom face counter-clockwise.`,
  `R (round ${n}/${of}): turn the right face back.`,
  `D (round ${n}/${of}): turn the bottom face back.`,
];

const cornerOrient: Lesson = {
  id: 't2-corner-orient',
  tier: 2,
  type: 'guided',
  title: 'Yellow corner orientation',
  description:
    "Twist the yellow corners so yellow faces up. Hold a twisted corner at the front-right and repeat R' D' R D until its yellow faces up. Don't worry that the bottom looks scrambled; it comes back. Then turn only the top to bring the next corner round. Here the first corner needs 2 rounds, and the second (twisted the other way) needs 4.",
  setupMoves: alg("x2 U D' R' D R D' R' D R D' R' D R D' R' D R U' D' R' D R D' R' D R"),
  solutionMoves: alg("R' D' R D R' D' R D U R' D' R D R' D' R D R' D' R D R' D' R D U'"),
  stepExplanations: [
    ...twistRound(1, 2),
    ...twistRound(2, 2),
    "U: turn ONLY the top layer to bring the next twisted corner to the front-right. Keep the bottom as it is.",
    ...twistRound(1, 4),
    ...twistRound(2, 4),
    ...twistRound(3, 4),
    ...twistRound(4, 4),
    "U': turn the top back to its starting position. All the yellow corners now face up and the cube is solved.",
  ],
  stickerMaskRules: focus(YELLOW_CORNERS, CENTERS),
  hints: [
    "Only repeat R' D' R D on the corner at the front-right, until its yellow sticker faces up.",
    'Then turn just the U face to bring the next corner to the front-right. Never turn the whole cube here.',
  ],
  prerequisites: ['t2-corner-position'],
};

const suneDrill: Lesson = {
  id: 't2-drill-sune',
  tier: 2,
  type: 'drill',
  title: 'Drill: Sune',
  description:
    "Sune is a short sequence you will meet again later: R U R' U R U2 R'. Practise it until your fingers know it. From this position it solves the cube. (Hints start off in drills.)",
  setupMoves: alg("x2 R U2 R' U' R U' R'"),
  solutionMoves: alg("R U R' U R U2 R'"),
  stepExplanations: [
    'R: right face clockwise.',
    "U: top clockwise.",
    "R': right face counter-clockwise.",
    'U: top clockwise.',
    'R: right face clockwise.',
    'U2: top half turn (hold Shift).',
    "R': right face counter-clockwise.",
  ],
  stickerMaskRules: [],
  hints: ["The sequence is R U R' U R U2 R'.", 'Right-hand moves are I (R) and K (R\'). U is J, and U2 is Shift + J.'],
  prerequisites: ['t2-corner-orient'],
};

// ---------- Tier 3: 4-Look Last Layer (2-Look OLL + 2-Look PLL) ----------

const fourLookOverview: Lesson = {
  id: 't3-4lll-overview',
  tier: 3,
  type: 'concept',
  title: '4-Look Last Layer overview',
  description: 'Solve the entire yellow last layer in 4 predictable steps.',
  setupMoves: alg('x2'),
  solutionMoves: [],
  stepExplanations: [
    '4-Look Last Layer (4LLL) bridges the beginner method and full CFOP. Instead of orienting and permuting one piece at a time, you finish the last layer in 4 looks: 2 for OLL (orient) and 2 for PLL (permute).',
    'LOOK 1 — OLL Edges: orient the four yellow edges to form the yellow cross using F R U R\' U\' F\' (line) or f R U R\' U\' f\' (L-shape).',
    'LOOK 2 — OLL Corners: orient all four yellow corners at once so the entire top face is yellow. There are only 7 cases (Sune, Antisune, H, Pi, U, T, L).',
    'LOOK 3 — PLL Corners: permute the yellow corners into their correct positions relative to each other (2 cases: adjacent swap or diagonal swap).',
    'LOOK 4 — PLL Edges: cycle the last-layer edges into place (4 cases: Ua, Ub, H, Z) to finish the cube!',
  ],
  stickerMaskRules: [
    ...focus(CENTERS, YELLOW_LAYER),
    { select: YELLOW_EDGES, state: 'highlighted', from: 1, to: 1 },
    { select: YELLOW_CORNERS, state: 'highlighted', from: 2, to: 3 },
    { select: YELLOW_EDGES, state: 'highlighted', from: 4, to: 4 },
  ],
  hints: [],
  prerequisites: ['t2-drill-sune'],
};

const ollEdgesWide: Lesson = {
  id: 't3-2look-oll-edges',
  tier: 3,
  type: 'guided',
  title: '2-Look OLL: L-shape cross',
  description:
    'With two adjacent yellow edges forming an L-shape in the back-left, one wide-F trigger (f R U R\' U\' f\') solves the yellow cross in one look.',
  setupMoves: alg("x2 f U R U' R' f'"),
  solutionMoves: alg("f R U R' U' f'"),
  stepExplanations: [
    'f: turn the front two layers clockwise together.',
    'R: right face clockwise.',
    'U: top face clockwise.',
    "R': right face counter-clockwise.",
    "U': top face counter-clockwise.",
    "f': turn the front two layers back counter-clockwise. Yellow cross complete!",
  ],
  stickerMaskRules: focus(CENTERS, F2L_LAYERS, YELLOW_EDGES),
  hints: ["Hold the L-shape in the back-left and run f (R U R' U') f'.", "Wide f is key 1, f' is key 2."],
  prerequisites: ['t3-4lll-overview'],
};

const ollAntisune: Lesson = {
  id: 't3-2look-oll-antisune',
  tier: 3,
  type: 'drill',
  title: '2-Look OLL: Antisune',
  description:
    'Antisune is the mirror/inverse of Sune: R U2 R\' U\' R U\' R\'. Spot the single yellow corner in the front-right with yellow facing right.',
  setupMoves: alg("x2 R U R' U R U2 R'"),
  solutionMoves: alg("R U2 R' U' R U' R'"),
  stepExplanations: [
    'R: right face clockwise.',
    'U2: top half turn.',
    "R': right face counter-clockwise.",
    "U': top face counter-clockwise.",
    'R: right face clockwise.',
    "U': top face counter-clockwise.",
    "R': right face counter-clockwise.",
  ],
  stickerMaskRules: focus(CENTERS, F2L_LAYERS, YELLOW_LAYER),
  hints: ["Antisune is R U2 R' U' R U' R'.", 'Start with R (I), then U2 (Shift + J).'],
  prerequisites: ['t3-2look-oll-edges'],
};

const ollT: Lesson = {
  id: 't3-2look-oll-t',
  tier: 3,
  type: 'drill',
  title: '2-Look OLL: T-OLL (Chameleon)',
  description:
    'Two yellow corners are oriented on the right and two face outward on the left (one front, one back). Solve with r U R\' U\' r\' F R F\'.',
  setupMoves: alg("x2 F R' F' r U R U' r'"),
  solutionMoves: alg("r U R' U' r' F R F'"),
  stepExplanations: [
    'r: wide right two layers clockwise.',
    'U: top face clockwise.',
    "R': right face counter-clockwise.",
    "U': top face counter-clockwise.",
    "r': wide right two layers counter-clockwise.",
    'F: front face clockwise.',
    'R: right face clockwise.',
    "F': front face counter-clockwise.",
  ],
  stickerMaskRules: focus(CENTERS, F2L_LAYERS, YELLOW_LAYER),
  hints: ["Combine a wide sexy move (r U R' U') with a sledgehammer finish (r' F R F').", "Wide r is U, r' is M."],
  prerequisites: ['t3-2look-oll-antisune'],
};

const pllCornersAa: Lesson = {
  id: 't3-2look-pll-corners',
  tier: 3,
  type: 'guided',
  title: '2-Look PLL: Aa-Perm (Corners)',
  description:
    'All yellow stickers are on top. With matching corner headlights on the back, cycle the remaining three corners with R\' F R\' B2 R F\' R\' B2 R2.',
  setupMoves: alg("x2 R2 B2 R F R' B2 R F' R"),
  solutionMoves: alg("R' F R' B2 R F' R' B2 R2"),
  stepExplanations: [
    "R': right face counter-clockwise.",
    'F: front face clockwise.',
    "R': right face counter-clockwise.",
    'B2: back face half turn.',
    'R: right face clockwise.',
    "F': front face counter-clockwise.",
    "R': right face counter-clockwise.",
    'B2: back face half turn.',
    'R2: right face half turn. All corners are now permuted!',
  ],
  stickerMaskRules: focus(CENTERS, F2L_LAYERS, YELLOW_CORNERS),
  hints: ["Sequence: R' F R' B2 R F' R' B2 R2.", 'Remember Shift + O for B2 and Shift + I for R2.'],
  prerequisites: ['t3-2look-oll-t'],
};

const pllEdgesUa: Lesson = {
  id: 't3-2look-pll-edges',
  tier: 3,
  type: 'drill',
  title: '2-Look PLL: Ua-Perm (Edges)',
  description:
    'Corners are solved and one full bar sits in the back. Cycle the front three edges counter-clockwise with Ua-Perm: R U\' R U R U R U\' R\' U\' R2.',
  setupMoves: alg("x2 R2 U R U R' U' R' U' R' U R'"),
  solutionMoves: alg("R U' R U R U R U' R' U' R2"),
  stepExplanations: [
    'R: right face clockwise.',
    "U': top face counter-clockwise.",
    'R: right face clockwise.',
    'U: top face clockwise.',
    'R: right face clockwise.',
    'U: top face clockwise.',
    'R: right face clockwise.',
    "U': top face counter-clockwise.",
    "R': right face counter-clockwise.",
    "U': top face counter-clockwise.",
    'R2: right face half turn. Cube solved!',
  ],
  stickerMaskRules: focus(CENTERS, F2L_LAYERS, YELLOW_LAYER),
  hints: ["Ua-Perm: R U' R U R U R U' R' U' R2.", 'All moves are on the R and U faces.'],
  prerequisites: ['t3-2look-pll-corners'],
};

// ---------- Tier 4: CFOP ----------

const cfopOverview: Lesson = {
  id: 't4-cfop-overview',
  tier: 4,
  type: 'concept',
  title: 'CFOP method overview',
  description: 'Cross, F2L, OLL, PLL — the standard speedcubing method.',
  setupMoves: alg('x2'),
  solutionMoves: [],
  stepExplanations: [
    'CFOP stands for Cross, F2L (First Two Layers), OLL (Orientation of the Last Layer), and PLL (Permutation of the Last Layer).',
    '1. CROSS: Solve the four white cross edges directly on the bottom face (without the daisy), ideally in 8 moves or fewer.',
    '2. F2L: Instead of solving white corners and middle edges separately, pair each corner with its matching edge in the top layer and insert both together into one of the four slots.',
    '3. OLL: Orient the entire yellow face in 1 look (57 algorithms) instead of 2.',
    '4. PLL: Permute all remaining last-layer pieces in 1 look (21 algorithms) to solve the cube!',
  ],
  stickerMaskRules: [
    ...focus(CENTERS),
    { select: WHITE_EDGES, state: 'highlighted', from: 1, to: 1 },
    { select: F2L_LAYERS, state: 'highlighted', from: 2, to: 2 },
    { select: YELLOW_LAYER, state: 'highlighted', from: 3, to: 4 },
  ],
  hints: [],
  prerequisites: ['t3-2look-pll-edges'],
};

const f2lBasicPair: Lesson = {
  id: 't4-f2l-pair',
  tier: 4,
  type: 'guided',
  title: 'F2L: Pair & insert',
  description:
    'The front-right white corner and its matching middle-layer edge are both in the top layer with opposite colors on top. Pair and insert them in 4 moves: U R U\' R\'.',
  setupMoves: alg("x2 R U R' U'"),
  solutionMoves: alg("U R U' R'"),
  stepExplanations: [
    'U: move the corner over the back-right so lifting the slot pairs it with the edge.',
    'R: bring the slot up — the corner and edge snap together into a solved F2L pair!',
    "U': tuck the joined pair back into the front-right slot.",
    "R': close the right face down. Both the corner and middle edge are solved together!",
  ],
  stickerMaskRules: focus(CENTERS, F2L_LAYERS),
  hints: ["Use U R U' R' to pair the corner and edge and drop them into the front-right slot."],
  prerequisites: ['t4-cfop-overview'],
};

const oll33Key: Lesson = {
  id: 't4-oll-33',
  tier: 4,
  type: 'drill',
  title: '1-Look OLL 33: T-Key',
  description:
    'A fast 1-Look OLL combining Sexy Move + Sledgehammer: (R U R\' U\') (R\' F R F\'). Solves the entire top face in one look.',
  setupMoves: alg("x2 F R' F' R U R U' R'"),
  solutionMoves: alg("R U R' U' R' F R F'"),
  stepExplanations: [
    'R: right face clockwise.',
    'U: top face clockwise.',
    "R': right face counter-clockwise.",
    "U': top face counter-clockwise (end of Sexy Move).",
    "R': right face counter-clockwise (start of Sledgehammer).",
    'F: front face clockwise.',
    'R: right face clockwise.',
    "F': front face counter-clockwise. Top face oriented!",
  ],
  stickerMaskRules: focus(CENTERS, F2L_LAYERS, YELLOW_LAYER),
  hints: ["Execute (R U R' U') then (R' F R F').", 'Notice the double R\' in the middle: K twice!'],
  prerequisites: ['t4-f2l-pair'],
};

const pllTPerm: Lesson = {
  id: 't4-pll-tperm',
  tier: 4,
  type: 'drill',
  title: '1-Look PLL: T-Perm',
  description:
    'One of the most iconic 1-Look PLLs. Swaps the two right corners and the left/right edges in a single 14-move algorithm.',
  setupMoves: alg("x2 R U R' U' R' F R2 U' R' U' R U R' F'"),
  solutionMoves: alg("R U R' U' R' F R2 U' R' U' R U R' F'"),
  stepExplanations: [
    'R: right face clockwise.',
    'U: top face clockwise.',
    "R': right face counter-clockwise.",
    "U': top face counter-clockwise.",
    "R': right face counter-clockwise.",
    'F: front face clockwise.',
    'R2: right face half turn.',
    "U': top face counter-clockwise.",
    "R': right face counter-clockwise.",
    "U': top face counter-clockwise.",
    'R: right face clockwise.',
    'U: top face clockwise.',
    "R': right face counter-clockwise.",
    "F': front face counter-clockwise. Cube solved!",
  ],
  stickerMaskRules: focus(CENTERS, F2L_LAYERS, YELLOW_LAYER),
  hints: ["T-Perm: R U R' U' R' F R2 U' R' U' R U R' F'.", 'Starts with Sexy Move, then R\' F R2 U\' R\' U\' R U R\' F\'.'],
  prerequisites: ['t4-oll-33'],
};

const pllJbPerm: Lesson = {
  id: 't4-pll-jbperm',
  tier: 4,
  type: 'drill',
  title: '1-Look PLL: Jb-Perm',
  description:
    'A fast 1-Look PLL that swaps the two right-side corners and the front/right edges, leaving a solved 1x1x3 block on the left.',
  setupMoves: alg("x2 R U R' F' R U R' U' R' F R2 U' R' U'"),
  solutionMoves: alg("R U R' F' R U R' U' R' F R2 U' R' U'"),
  stepExplanations: [
    'R: right face clockwise.',
    'U: top face clockwise.',
    "R': right face counter-clockwise.",
    "F': front face counter-clockwise.",
    'R: right face clockwise.',
    'U: top face clockwise.',
    "R': right face counter-clockwise.",
    "U': top face counter-clockwise.",
    "R': right face counter-clockwise.",
    'F: front face clockwise.',
    'R2: right face half turn.',
    "U': top face counter-clockwise.",
    "R': right face counter-clockwise.",
    "U': top face counter-clockwise. Cube solved!",
  ],
  stickerMaskRules: focus(CENTERS, F2L_LAYERS, YELLOW_LAYER),
  hints: ["Jb-Perm: R U R' F' R U R' U' R' F R2 U' R' U'."],
  prerequisites: ['t4-pll-tperm'],
};

export const LESSONS: readonly Lesson[] = [
  anatomy,
  notationFaces,
  notationModifiers,
  notationSlices,
  daisy,
  whiteCross,
  firstCorners,
  middleEdges,
  yellowCross,
  yellowEdges,
  cornerPosition,
  cornerOrient,
  suneDrill,
  fourLookOverview,
  ollEdgesWide,
  ollAntisune,
  ollT,
  pllCornersAa,
  pllEdgesUa,
  cfopOverview,
  f2lBasicPair,
  oll33Key,
  pllTPerm,
  pllJbPerm,
];

export function getLesson(id: string): Lesson | undefined {
  return LESSONS.find((l) => l.id === id);
}

export function lessonsByTier(): Map<number, Lesson[]> {
  const byTier = new Map<number, Lesson[]>();
  for (const l of LESSONS) byTier.set(l.tier, [...(byTier.get(l.tier) ?? []), l]);
  return byTier;
}

export const TIER_NAMES: Record<number, string> = {
  1: 'Tier 1: The cube and its notation',
  2: 'Tier 2: Beginner method',
  3: 'Tier 3: Last layer in 4 looks',
  4: 'Tier 4: CFOP',
};
