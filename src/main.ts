import './style.css';
import { CubeScene } from './renderer/CubeScene';
import { TurnAnimator } from './renderer/TurnAnimator';
import { cubieId } from './renderer/CubieMesh';
import { CubeState } from './engine/CubeState';
import { MoveController } from './engine/MoveController';
import { algorithmToString, parseAlgorithm, type Move } from './engine/Notation';
import { DEFAULT_SCRAMBLE_LENGTH, generateScramble } from './engine/Scrambler';
import { NotationDrill, homesInLayer } from './lessons/DrillRunner';
import { DEFAULT_KEYBINDS, keyLabelForMove, moveFromKeyEvent } from './input/keybinds';
import { TrainerPanel } from './ui/TrainerPanel';
import { LessonPanel } from './ui/LessonPanel';
import { LESSONS, getLesson } from './lessons/curriculum';
import { LessonPlayer } from './lessons/LessonPlayer';
import { parseHomeKey } from './lessons/masks';
import { SolverClient } from './solver/SolverClient';
import { SolutionPlayer } from './solver/SolutionPlayer';
import { SolverPanel } from './ui/SolverPanel';
import { KeybindPanel } from './ui/KeybindPanel';
import { OnScreenKeybinds } from './ui/OnScreenKeybinds';
import { loadPersistedState, savePersistedState, type PersistedState } from './storage/persistence';

const app = document.querySelector<HTMLDivElement>('#app')!;

function isTextTarget(t: EventTarget | null): boolean {
  if (!(t instanceof HTMLElement)) return false;
  return t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName);
}

try {
  const persisted: PersistedState = loadPersistedState();
  let keybinds: Record<string, string> = { ...persisted.keybinds };

  const layout = document.getElementById('layout')!;
  const sidebarToggle = document.getElementById('btn-sidebar-toggle') as HTMLButtonElement;
  const applySidebarState = (collapsed: boolean) => {
    layout.classList.toggle('collapsed', collapsed);
    sidebarToggle.setAttribute('aria-expanded', String(!collapsed));
    sidebarToggle.textContent = collapsed ? 'Show panel' : 'Hide panel';
  };
  applySidebarState(persisted.sidebarCollapsed);

  const scene = new CubeScene(app);
  const controller = new MoveController();
  if (persisted.lastCubeFacelets) {
    try {
      const restored = CubeState.fromFaceletString(persisted.lastCubeFacelets);
      if (restored.validateLegality()) controller.setStateImmediate(restored);
    } catch {
      // ignore invalid saved cube state
    }
  }
  const animator = new TurnAnimator(scene.model, controller);
  scene.addFrameListener((dt) => animator.update(dt));
  const drill = new NotationDrill();
  drill.setBestStreak(persisted.drillBestStreak);
  const lessons = new LessonPlayer(controller, {
    waitIdle: () => animator.whenIdle(),
    getKeybinds: () => keybinds,
  });
  lessons.markCompleted(persisted.completedLessonIds);

  const persistNow = () => {
    savePersistedState({
      schemaVersion: 1,
      completedLessonIds: [...lessons.completedIds],
      drillBestStreak: drill.stats.bestStreak,
      keybinds,
      lastCubeFacelets: lessons.view.lesson || controller.state.isSolved() ? null : controller.state.toFaceletString(),
      sidebarCollapsed: layout.classList.contains('collapsed'),
    });
  };

  sidebarToggle.addEventListener('click', () => {
    applySidebarState(!layout.classList.contains('collapsed'));
    sidebarToggle.blur();
    persistNow();
  });

  const cameraResetBtn = document.getElementById('btn-camera-reset') as HTMLButtonElement;
  cameraResetBtn.addEventListener('click', () => {
    scene.resetCamera();
    cameraResetBtn.blur();
  });

  // The solver builds its tables in a Web Worker so the 3D view never freezes.
  const solver = new SolverClient(() => new Worker(new URL('./solver/solver.worker.ts', import.meta.url), { type: 'module' }));
  const solution = new SolutionPlayer(controller, { waitIdle: () => animator.whenIdle() });
  let solving = false;
  let solverMessage = '';
  const renderSolver = () =>
    solverPanel.render({ status: solver.status, error: solver.error, solving, message: solverMessage, solution: solution.view });

  /** Shows the lesson's mask and the layer being turned (pieces keep their state wherever they travel). */
  const applyLessonStates = () => {
    if (!lessons.view.lesson) {
      if (!drill.active) scene.model.resetAllStickers();
      return;
    }
    for (const [key, state] of lessons.getCubieStates()) scene.model.setCubieStickers(cubieId(...parseHomeKey(key)), state);
  };

  /** Highlights the layer(s) the current drill target would turn (where those cubies are right now). */
  const refreshHighlight = () => {
    scene.model.resetAllStickers();
    const target = drill.target;
    if (!drill.active || !target) return;
    for (const home of homesInLayer(controller.state, target)) scene.model.setCubieStickers(cubieId(...home), 'highlighted');
  };
  controller.subscribe(() => {
    if (drill.active) refreshHighlight();
    persistNow();
  });

  const startDrill = (level: Parameters<typeof drill.start>[0]) => {
    lessons.exit();
    drill.start(level);
    panel.setDrillActive(true);
    panel.showTarget(drill.target);
    panel.showFeedback('none', '');
    panel.showStats(drill.stats);
    refreshHighlight();
  };
  const stopDrill = () => {
    drill.stop();
    panel.setDrillActive(false);
    panel.showStats(drill.stats);
    refreshHighlight();
  };

  const panel = new TrainerPanel({
    onScramble() {
      lessons.exit();
      const scramble = generateScramble(DEFAULT_SCRAMBLE_LENGTH);
      controller.resetImmediate();
      controller.applyInstant(scramble);
      panel.setScramble(algorithmToString(scramble));
    },
    onReset() {
      lessons.exit();
      controller.resetImmediate();
      panel.setScramble('none yet');
    },
    onToggleDrill(level) {
      if (drill.active) stopDrill();
      else startDrill(level);
    },
    onLevelChange(level) {
      if (drill.active) startDrill(level);
    },
  });

  const solverPanel = new SolverPanel({
    async onSolve() {
      if (solver.status !== 'ready' || solving) return;
      lessons.exit();
      if (drill.active) stopDrill();
      solution.stopAndClear({ snap: false });
      const snapshot = controller.state.clone();
      solving = true;
      solverMessage = 'Solving\u2026';
      renderSolver();
      try {
        const moves = await solver.solve(snapshot.toFaceletString());
        if (!controller.state.equals(snapshot)) {
          solverMessage = 'The cube changed while solving. Press Solve again.';
        } else {
          solution.load(moves);
          solverMessage = moves.length === 0 ? 'The cube is already solved.' : `Solution found: ${moves.length} moves.`;
        }
      } catch (err) {
        solverMessage = err instanceof Error ? err.message : String(err);
      } finally {
        solving = false;
        renderSolver();
      }
    },
    onRetry() {
      solverMessage = '';
      solver.restart();
    },
    onStepBack: () => solution.stepBackward(),
    onPlayPause: () => solution.playPause(),
    onStepForward: () => solution.stepForward(),
    onClear() {
      solverMessage = '';
      solution.stopAndClear();
    },
    onSpeed: (speed) => solution.setSpeed(speed),
  });
  solver.onStatus(renderSolver);
  let hadSolution = false;
  solution.subscribe(() => {
    // the solution was dropped because the cube changed: its message no longer applies
    if (hadSolution && !solution.hasSolution) solverMessage = '';
    hadSolution = solution.hasSolution;
    renderSolver();
  });
  renderSolver();

  const lessonPanel = new LessonPanel(LESSONS, {
    onSelect(id) {
      const lesson = getLesson(id);
      if (!lesson) return;
      if (drill.active) stopDrill();
      lessons.load(lesson);
    },
    onExit: () => lessons.exit(),
    onPrev: () => lessons.previous(),
    onNext: () => lessons.next(),
    onPlayToggle: () => (lessons.view.playing ? lessons.pause() : lessons.play()),
    onRepeat: () => lessons.repeat(),
    onPracticeToggle: () => (lessons.view.mode === 'practice' ? lessons.stopPractice() : lessons.startPractice()),
    onHints: (on) => lessons.setHints(on),
  });
  lessons.subscribe((view) => {
    lessonPanel.render(view, lessons.completedIds);
    applyLessonStates();
  });
  lessons.subscribeCompleted(() => persistNow());
  lessonPanel.render(lessons.view, lessons.completedIds);
  panel.showStats(drill.stats);

  const dispatchUserMove = (move: Move) => {
    controller.enqueueMove(move); // the cube always does what the input says
    if (lessons.handleUserMove(move) !== 'ignored') return; // lesson practice handled it

    const result = drill.submit(move);
    if (result) {
      if (result.correct) {
        panel.showFeedback('ok', 'Correct!');
        persistNow();
      } else {
        const key = keyLabelForMove(result.expected, keybinds);
        panel.showFeedback('bad', `${result.hint}${key ? ` Key: ${key}.` : ''}`);
      }
      panel.showTarget(drill.target);
      panel.showStats(drill.stats);
      refreshHighlight();
    }
  };

  const onScreenKeybinds = new OnScreenKeybinds({
    getKeybinds: () => keybinds,
    onMove: dispatchUserMove,
  });

  const keybindPanel = new KeybindPanel({
    getKeybinds: () => keybinds,
    onChange(next) {
      keybinds = next;
      persistNow();
      lessonPanel.render(lessons.view, lessons.completedIds);
      onScreenKeybinds.render();
    },
    onReset() {
      keybinds = { ...DEFAULT_KEYBINDS };
      persistNow();
      lessonPanel.render(lessons.view, lessons.completedIds);
      onScreenKeybinds.render();
    },
  });

  window.addEventListener('keydown', (e) => {
    if (e.repeat || isTextTarget(e.target) || keybindPanel.isOpen) return;

    const ctrl = e.ctrlKey || e.metaKey;
    if ((ctrl && e.code === 'KeyZ' && !e.shiftKey) || (e.code === 'Backspace' && !ctrl && !e.altKey)) {
      e.preventDefault();
      controller.undo();
      return;
    }
    if (e.code === 'Space' && !ctrl && !e.altKey) {
      e.preventDefault();
      scene.resetCamera();
      return;
    }
    if (ctrl || e.altKey) return; // leave browser shortcuts (reload, copy, ...) alone

    const move = moveFromKeyEvent(e, keybinds);
    if (!move) return;
    e.preventDefault();
    dispatchUserMove(move);
  });

  if (import.meta.env.DEV) {
    // Console helpers for manual checks:  await __cube.stress("R U R' U'", 600)
    window.__cube = {
      scene,
      controller,
      animator,
      solver,
      solution,
      async stress(text: string, times: number) {
        const alg = parseAlgorithm(text);
        animator.timeScale = 50;
        for (let i = 0; i < times; i++) controller.enqueueMoves(alg);
        await animator.whenIdle();
        animator.timeScale = 1;
        const report = {
          moves: alg.length * times,
          isSolved: controller.state.isSolved(),
          isIdentity: controller.state.isIdentity(),
          ...animator.verify(),
        };
        console.log('stress result', report);
        return report;
      },
    };
  }
} catch (err) {
  console.error(err);
  app.innerHTML = '<p class="fatal">This app needs a browser with WebGL2 enabled.</p>';
}

declare global {
  interface Window {
    __cube?: {
      scene: CubeScene;
      controller: MoveController;
      animator: TurnAnimator;
      solver: SolverClient;
      solution: SolutionPlayer;
      stress(text: string, times: number): Promise<Record<string, unknown>>;
    };
  }
}
