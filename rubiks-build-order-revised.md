# Build Order: 3x3x3 Rubik's Cube Interactive Learning Web App

## 1. Overall Goal & Final Deliverable

Build a client-side Single-Page Application (SPA) in the browser that teaches 3x3x3 Rubik's Cube notation, solving procedures, and algorithms (from beginner methods to advanced CFOP) using an interactive, keyboard-controlled 3D cube model, a random-move scrambler, a structured lesson engine, and a step-by-step notation solver.

**Final Deliverable:** A static, browser-runnable Vite + Vanilla TypeScript web application (`dist/` bundle and `src/` codebase) requiring zero backend servers, featuring a Vitest-verified cubie-based puzzle engine, a Three.js 3D renderer with per-sticker masking, a centralized move/animation synchronization controller, progressive concept/guided/drill lessons, a Web Worker-backed Kociemba solver with step-by-step playback, and versioned `localStorage` persistence.

## 2. Locked-In Architectural Decisions & Constraints

Agents must adhere to these constraints without relitigating them:

* **Stack (Vite + Vanilla TypeScript + Plain HTML/CSS + Vitest):** Chosen to eliminate JS framework overhead, provide strict type safety for cube math, and enforce automated unit testing from Step 1.
* **3D Rendering (Vanilla Three.js):** Chosen to provide direct control over scene graph reparenting, discrete turn animations, and per-sticker material states without declarative wrapper friction.
* **Strict Three-Layer Separation:** `src/engine/` must contain zero Three.js or DOM imports; `src/renderer/` only visualizes committed move commands and never computes puzzle rules; `src/main.ts` wires UI events to the centralized move controller and renderer.
* **Authoritative State Principle:** `CubeState` is the single source of truth; the logical state must always be mathematically valid regardless of what the renderer is currently animating.
* **Canonical State Model (Cubie-Based + Facelet Interop):** Internal state tracks 8 corners (permutation + orientation `0..2`), 12 edges (permutation + orientation `0..1`), and 6 centers (to track reference-frame orientation across `x, y, z` cube rotations), with a serializer/deserializer to the 54-character `URFDLB` facelet string required by `cubejs`.
* **Lesson Initialization via Explicit Setup Moves:** Lessons must define explicit `setupMoves` rather than relying on `invertAlgorithm(solutionMoves)`, because last-layer algorithms (e.g., OLL/PLL) require valid pre-conditions that inverting from a solved state does not guarantee.
* **Input & Platform Scope (Desktop Keyboard-First + Mouse Orbit):** Mouse drag is reserved strictly for `OrbitControls` camera rotation; cube turns use keyboard shortcuts (with optional clickable UI buttons). Target modern desktop browsers supporting WebGL2 and Web Workers; mobile touch-twisting, user accounts, and backend servers are out of scope for v1.

## 3. Open Items (To Be Decided During Execution)

* **Exact Keybind Layout:** Standard speedcube mappings (`I/K` for `R/R'`, `J/F` for `U/U'`, `D/E` for `L/L'`, etc.) are planned, but the complete key-to-move mapping table for all outer faces, wide turns (`u, d, l, r, f, b`), slices (`M, E, S`), and rotations (`x, y, z`) must be finalized in Step 4.
* **Advanced Curriculum Volume:** The exact count of OLL/PLL/F2L cases included in Step 8 beyond the core Beginner Layer-by-Layer and 4-Look Last Layer sets is open.

## 4. Strict Execution Order

### Step 1: Project Scaffold, Directory Structure & Testing Infrastructure
* **Dependencies:** None (Start here).
* **Parallelism:** Sequential (must complete before all subsequent steps).
* **Objective:** Initialize the Vite Vanilla TypeScript workspace, install runtime and unit-testing dependencies, and create the decoupled directory skeleton.
* **Inputs:** Node.js environment, npm.
* **Outputs:**
  * Initialized Vite project (`package.json`, `tsconfig.json`, `index.html`).
  * Installed packages: `three`, `@types/three`, `cubejs` (plus local `.d.ts` declaration if `@types/cubejs` is unavailable), and `vitest` (configured via `npm test` / `npx vitest run`).
  * Empty module files matching exact structure:
    * `src/engine/CubeState.ts`, `src/engine/Notation.ts`, `src/engine/Scrambler.ts`, `src/engine/MoveController.ts`
    * `src/engine/__tests__/engine.test.ts`
    * `src/renderer/CubeScene.ts`, `src/renderer/CubieMesh.ts`, `src/renderer/TurnAnimator.ts`
    * `src/solver/solver.worker.ts`, `src/solver/SolutionPlayer.ts`
    * `src/lessons/curriculum.ts`, `src/lessons/DrillRunner.ts`
    * `src/main.ts`, `src/style.css`
* **Completion Check:** `npm run dev` starts cleanly, `npx vitest run` executes without configuration errors, and all 14 source/test files exist in their designated folders.

### Step 2: Logical Cube Engine, Notation Parser & Automated Unit Tests
* **Dependencies:** Step 1.
* **Parallelism:** Can run in parallel with Step 3.
* **Objective:** Implement the pure TypeScript cubie-based state engine, WCA notation parser/normalizer, legality validator, and Vitest test suite with zero DOM or Three.js dependencies.
* **Inputs:** `src/engine/CubeState.ts`, `src/engine/Notation.ts`, `src/engine/__tests__/engine.test.ts`.
* **Outputs:**
  * `CubeState.ts`:
    * Represents 8 corners (permutation `0..7`, orientation `0..2`), 12 edges (permutation `0..11`, orientation `0..1`), and 6 centers (tracking frame orientation during `x, y, z` rotations).
    * Implements `applyMove(move: Move)`, `applySequence(moves: Move[])`, `isSolved()`, `validateLegality()` (verifies permutation parity, corner twist sum mod 3 === 0, edge flip sum mod 2 === 0), `clone()`, and `reset()`.
    * Implements `toFaceletString()` / `fromFaceletString()` (`URFDLB` 54-char format), normalizing center orientation so `cubejs` always receives an unrotated `U=White, F=Green` (or configured standard) reference frame.
  * `Notation.ts`:
    * Parses and validates WCA strings into typed `Move` objects supporting outer faces (`U, D, L, R, F, B`), modifiers (`'`, `2`), wide turns (`u, d, l, r, f, b`), slice moves (`M, E, S`), and cube rotations (`x, y, z`).
    * Implements `invertAlgorithm(moves: Move[]): Move[]` and `expandToOuterMoves(moves: Move[]): Move[]` (converting wide/slice moves into equivalent outer-face turns + frame rotations for solver/engine interoperability).
  * `engine.test.ts`: Automated Vitest unit tests verifying:
    1. Every move (outer, wide, slice, rotation) followed by its inverse returns `CubeState` to identity.
    2. Every 90° move applied 4 times returns `CubeState` to identity; `R2` equals `R` followed by `R`.
    3. Applying a sequence followed by `invertAlgorithm()` returns identity.
    4. `toFaceletString()` and `fromFaceletString()` round-trip preserves state and catches illegal states in `validateLegality()`.
* **Completion Check:** `npx vitest run` passes all engine unit tests with 100% green status, and `src/engine/` contains zero imports from `three` or DOM APIs.

### Step 3: 3D Cube Scene, 26-Cubie Construction & Sticker Addressing
* **Dependencies:** Step 1.
* **Parallelism:** Can run in parallel with Step 2.
* **Objective:** Render a lit, beveled 3x3x3 Rubik's Cube in Three.js with orbit camera controls, a distinct internal core, and individually addressable sticker materials.
* **Inputs:** `src/renderer/CubeScene.ts`, `src/renderer/CubieMesh.ts`.
* **Outputs:**
  * `CubeScene.ts`: Configures `WebGLRenderer`, `PerspectiveCamera`, `OrbitControls` (mouse drag to orbit, zoom enabled, pan disabled), one `AmbientLight` (~0.6 intensity), and two opposing `DirectionalLight`s.
  * `CubieMesh.ts`:
    * Distinguishes the 26 visible puzzle cubies (8 corners, 12 edges, 6 centers) at grid coordinates `x, y, z ∈ {-1, 0, 1}` from the invisible internal core at `(0, 0, 0)`.
    * Constructs each cubie with `RoundedBoxGeometry` for dark plastic bodies and individual sticker plane/bevel meshes mapped via a deterministic lookup: `cubieId → faceNormal → StickerMaterial`.
    * Exposes `setStickerState(cubieId, face, state: 'active' | 'dimmed' | 'highlighted')` (where `'dimmed'` transitions sticker color to `#26262a` and `'highlighted'` adds emissive emphasis) plus `resetAllStickers()`.
* **Completion Check:** Opening the app in a browser renders a centered 3x3x3 cube with standard WCA colors (White opposite Yellow, Red opposite Orange, Blue opposite Green), smooth mouse orbit, and no console errors.

### Step 4: Centralized Move Controller, FIFO Animator & Keyboard Input
* **Dependencies:** Step 2, Step 3.
* **Parallelism:** Sequential (must complete before Steps 5, 6, and 7).
* **Objective:** Implement a single synchronization policy connecting logical `CubeState`, move history/undo, Three.js pivot animations, and keyboard inputs without state drift.
* **Inputs:** `src/engine/MoveController.ts`, `src/renderer/TurnAnimator.ts`, `src/main.ts`.
* **Outputs:**
  * `MoveController.ts`:
    * Owns the single authoritative `CubeState`, an ordered `moveHistory: Move[]` stack (supporting `undo()`), and a pending command queue.
    * Enforces synchronization policy: every dispatched move updates `CubeState` immediately, pushes to `moveHistory`, and enqueues a paired animation token for `TurnAnimator`.
    * Exposes `resetImmediate()`, `applyInstant(moves: Move[])` (for lesson setup/scrambles without animation), and `interruptAndClear()` so reset, scramble, and solver playback cleanly cancel pending animations and snap meshes to the authoritative `CubeState`.
  * `TurnAnimator.ts`:
    * Processes queued moves sequentially. Selects matching cubies by integer grid coordinates, attaches them to a temporary `THREE.Group` via `pivot.attach(cubie)`, tweens rotation over ~150ms (clamped to a minimum duration of 75ms when queue depth > 2 so turns remain visually readable), re-attaches cubies to the main scene, and snaps both `position` (`-1, 0, 1`) and `quaternion`/Euler angles to exact multiples of $\pi/2$.
    * Supports all move categories: outer (`U, D, L, R, F, B`), wide (`u, d, l, r, f, b`), slice (`M, E, S`), and rotations (`x, y, z`).
  * `main.ts`:
    * Binds `keydown` events (ignoring `e.repeat === true` and guarding against inputs focused in text fields) to `MoveController.enqueueMove()`, `Ctrl+Z` / `Backspace` to `undo()`, and `Space` to reset camera orientation.
* **Completion Check:** Running `R U R' U'` and `M E S x y z` sequences 600 times programmatically or rapidly typing moves leaves all 26 visible cubies aligned on exact integer coordinates with exact sticker orientations and `CubeState.isSolved() === true`.

### Step 5: Random-Move Scrambler & Interactive Notation Trainer
* **Dependencies:** Step 4.
* **Parallelism:** Can run in parallel with Step 6.
* **Objective:** Build an axis-aware random-move scrambler and an interactive notation/keybind drill mode.
* **Inputs:** `src/engine/Scrambler.ts`, `src/lessons/DrillRunner.ts`, `index.html`, `src/style.css`.
* **Outputs:**
  * `Scrambler.ts`: Generates 20-move practice scrambles (explicitly labeled as random-move scrambles) that avoid consecutive moves on the same face (`R R'`) and redundant consecutive moves on the same axis (`R L R'`), verified via Vitest to always yield `validateLegality() === true`.
  * `DrillRunner.ts` (Notation Mode) + UI: Prompts the user with a target WCA move token (e.g., `F'`, `R2`, `M`), highlights the target layer/face on the 3D cube, validates the learner's keypress against the expected move, provides immediate pass/fail hints on wrong moves, and tracks streak and accuracy.
  * "Scramble" UI button that invokes `MoveController.applyInstant(scramble)` and displays the applied scramble notation string.
* **Completion Check:** Clicking "Scramble" applies a legal 20-move random-move scramble cleanly, and the Notation Trainer advances prompts only upon pressing the matching keybind while providing corrective feedback on errors.

### Step 6: Beginner Learning Curriculum & Pedagogical Lesson Engine
* **Dependencies:** Step 4, Step 5.
* **Parallelism:** Can run in parallel with Step 7 (once Step 4 is complete, Step 6 only depends on Step 4's `MoveController` and Step 3's `CubieMesh` masking; it can run alongside Step 5 and Step 7).
* **Objective:** Build the multi-type lesson framework (`Concept`, `Guided`, `Algorithm Drill`) with explicit `setupMoves`, move-by-move explanations, piece highlighting, and the Tier 1–2 curriculum.
* **Inputs:** `src/lessons/curriculum.ts`, `src/lessons/DrillRunner.ts`, `src/renderer/CubieMesh.ts`, `index.html`, `src/style.css`.
* **Outputs:**
  * `Lesson` schema in `curriculum.ts`:
    * Supports three lesson types: `'concept'` (explains cube mechanics/notation), `'guided'` (step-by-step solving procedures with move-by-move commentary), and `'drill'` (algorithm execution with optional no-hint practice mode).
    * Fields: `{ id, tier, type, title, description, setupMoves, solutionMoves, stepExplanations, stickerMaskRules, hints, prerequisites }`.
  * Initial Curriculum Content:
    * **Tier 1:** Cube Anatomy (centers, edges, corners) & Basic Notation (`R, U, F, L, D, B`, `'`, `2`, slices/rotations).
    * **Tier 2:** Beginner Layer-by-Layer (Daisy, White Cross, First Layer Corners, Middle Layer Edges, Yellow Cross, Yellow Edge Alignment, Yellow Corner Positioning, Yellow Corner Orientation).
  * Interactive Lesson Player UI:
    * Loads a lesson by calling `MoveController.resetImmediate()`, applying `lesson.setupMoves` instantaneously, and applying `lesson.stickerMaskRules` to dim non-target stickers.
    * Provides step-by-step demonstration controls (Previous Move, Next Move, Auto-Play, Repeat Sequence) with synchronized notation highlighting, affected-piece highlighting, and move-by-move explanations, plus an interactive "Your Turn" validation mode (with hints on/off toggle).
* **Completion Check:** Selecting any Tier 1 or Tier 2 lesson sets the cube to the exact `setupMoves` state, dims irrelevant stickers, steps through demonstrations with synchronized explanations, and marks the lesson complete when the user executes `solutionMoves`.

### Step 7: Web Worker Solver & Step-by-Step Solution Player
* **Dependencies:** Step 4.
* **Parallelism:** Can run in parallel with Step 5 and Step 6.
* **Objective:** Integrate `cubejs` inside a managed Web Worker with explicit readiness/error handling, notation normalization, and a step-by-step solution playback UI.
* **Inputs:** `src/solver/solver.worker.ts`, `src/solver/SolutionPlayer.ts`, `index.html`, `src/style.css`.
* **Outputs:**
  * `solver.worker.ts`: Initializes `cubejs` lookup tables off the main thread, emits lifecycle status messages (`'initializing' | 'ready' | 'error'`), validates incoming 54-char facelet strings, computes the solution, and posts back a typed `Move[]` array (or structured error message if unsolvable/invalid).
  * `SolutionPlayer.ts` + Vitest tests:
    * Manages solution cursor index (`0..N`), supporting `stepForward()` (dispatches `moves[i]` to `MoveController`), `stepBackward()` (dispatches inverse of `moves[i-1]`), `playPause()` auto-stepping with adjustable speed, and `stopAndClear()`.
    * Unit-tested in Vitest to confirm forward/backward stepping through a solver solution restores exact intermediate states and finishes at `isSolved() === true`.
  * UI Notation Tape: Displays solver readiness badge, "Solve" button (disabled until worker status is `'ready'`), full solution token list with active-step highlight, and playback controls.
* **Completion Check:** From any scrambled or rotated cube state, clicking "Solve" computes a valid solution without freezing 3D rendering, displays the step-by-step notation tape, and stepping forward/backward through all moves returns both `CubeState` and the 3D cube to the solved state.

### Step 8: Advanced Curriculum, Versioned Persistence & UI Polish
* **Dependencies:** Step 5, Step 6, Step 7.
* **Parallelism:** Final sequential step.
* **Objective:** Expand the curriculum to 4-Look Last Layer and CFOP, add versioned `localStorage` persistence, implement keybind customization, and verify the production build.
* **Inputs:** `src/lessons/curriculum.ts`, `src/main.ts`, `index.html`, `src/style.css`.
* **Outputs:**
  * **Tier 3 & Tier 4 Curriculum:** Adds 4-Look Last Layer (2-Look OLL + 2-Look PLL) and core CFOP (F2L, OLL, PLL) lessons using explicit `setupMoves` and sticker masks.
  * **Versioned `localStorage` Persistence (`schemaVersion: 1`):** Saves and restores completed lesson IDs, notation drill personal bests, custom keybind mappings, and optional last cube state with safe migration/fallback if schema version changes.
  * **Keybind Legend & Remapper Drawer:** On-screen reference and interactive key-rebinding UI with duplicate-key conflict warnings.
  * **Responsive Desktop Layout:** CSS Grid/Flexbox layout pairing the full-height Three.js viewport with a collapsible lesson/solver sidebar.
* **Completion Check:** Lesson completions and custom keybinds survive a hard browser reload, `npx vitest run` passes all unit and playback tests, `npm run build` compiles with zero TypeScript errors, and `npm run preview` serves the working production bundle.