import './style.css';
import { CubeScene, isWebGLAvailable } from './renderer/CubeScene';
import { TurnAnimator } from './renderer/TurnAnimator';
import { cubieId, type PuzzleSize } from './renderer/CubieMesh';
import { CubeState } from './engine/CubeState';
import { MoveController } from './engine/MoveController';
import { algorithmToString, moveToString, OUTER_MOVES, parseAlgorithm, type Move } from './engine/Notation';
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
import { SCHEMA_VERSION, loadPersistedState, savePersistedState, type PersistedState } from './storage/persistence';

const app = document.querySelector<HTMLDivElement>('#app')!;

function isTextTarget(t: EventTarget | null): boolean {
  if (!(t instanceof HTMLElement)) return false;
  return t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName);
}

function isInteractiveControl(t: EventTarget | null): boolean {
  if (!(t instanceof HTMLElement)) return false;
  return Boolean(t.closest('button, a, summary, input[type="checkbox"], [role="tab"]'));
}

if (!isWebGLAvailable()) {
  app.innerHTML = '<p class="fatal">This app needs a browser with WebGL enabled.</p>';
} else {
  try {
    const persisted: PersistedState = loadPersistedState();
    let keybinds: Record<string, string> = { ...persisted.keybinds };

    const layout = document.getElementById('layout')!;
    const sidebar = document.getElementById('sidebar') as HTMLElement;
    const sidebarToggle = document.getElementById('btn-sidebar-toggle') as HTMLButtonElement;
    let puzzleSize: PuzzleSize = '3x3';
    let activeTab: 'learn' | 'practice' | 'solve' = 'learn';
    const applySidebarState = (collapsed: boolean) => {
      layout.classList.toggle('collapsed', collapsed);
      sidebar.inert = collapsed;
      sidebarToggle.setAttribute('aria-expanded', String(!collapsed));
      sidebarToggle.textContent = collapsed ? 'Show panel' : 'Hide panel';
    };
    applySidebarState(persisted.sidebarCollapsed);

    // Sidebar mode tabs (Learn / Practice / Solve)
    const tabButtons = [...document.querySelectorAll<HTMLButtonElement>('.tab-btn[data-tab]')];
    const tabPanes = [...document.querySelectorAll<HTMLElement>('[data-pane]')];
    const setActiveTab = (tab: 'learn' | 'practice' | 'solve') => {
      if (puzzleSize === '2x2' && tab !== 'practice') return;
      activeTab = tab;
      for (const btn of tabButtons) btn.setAttribute('aria-selected', String(btn.dataset.tab === tab));
      for (const pane of tabPanes) pane.hidden = pane.dataset.pane !== tab;
    };
    for (const btn of tabButtons) {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.tab as 'learn' | 'practice' | 'solve' | undefined;
        if (tab) setActiveTab(tab);
      });
    }

    const hud = document.getElementById('viewport-hud')!;
    const scene = new CubeScene(app, {
      onContextLostChange(lost) {
        if (lost) {
          hud.hidden = false;
          hud.textContent = '3D graphics context lost — waiting for restore\u2026';
        } else {
          updateHud();
        }
      },
    });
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
    scene.setShouldAnimate(() => animator.isAnimating);
    scene.addFrameListener((dt) => animator.update(dt));

    const drill = new NotationDrill();
    drill.setBestStreak(persisted.drillBestStreak);
    const lessons = new LessonPlayer(controller, {
      waitIdle: () => animator.whenIdle(),
      getKeybinds: () => keybinds,
    });
    lessons.markCompleted(persisted.completedLessonIds);

    const persistNow = () => {
      const v = lessons.view;
      savePersistedState({
        schemaVersion: SCHEMA_VERSION,
        completedLessonIds: [...lessons.completedIds],
        drillBestStreak: drill.stats.bestStreak,
        keybinds,
        lastCubeFacelets:
          v.lesson || puzzleSize === '2x2' || controller.state.isSolved() ? null : controller.state.toFaceletString(),
        sidebarCollapsed: layout.classList.contains('collapsed'),
        activeLessonId: v.lesson?.id ?? null,
        activeLessonStep: v.lesson ? v.step : 0,
      });
    };
    let persistTimer = 0;
    const persistSoon = () => {
      window.clearTimeout(persistTimer);
      persistTimer = window.setTimeout(persistNow, 400);
    };
    window.addEventListener('pagehide', persistNow);

    sidebarToggle.addEventListener('click', () => {
      applySidebarState(!layout.classList.contains('collapsed'));
      persistSoon();
    });

    const cameraResetBtn = document.getElementById('btn-camera-reset') as HTMLButtonElement;
    cameraResetBtn.addEventListener('click', () => scene.resetCamera());

    // Undo toast for destructive actions (Scramble / Reset)
    const undoToast = document.getElementById('undo-toast')!;
    const undoToastText = document.getElementById('undo-toast-text')!;
    const undoToastBtn = document.getElementById('btn-undo-toast') as HTMLButtonElement;
    let undoSnapshot: CubeState | null = null;
    let undoToastTimer = 0;
    const showUndoToast = (label: string, snapshot: CubeState) => {
      undoSnapshot = snapshot;
      undoToastText.textContent = label;
      undoToast.hidden = false;
      window.clearTimeout(undoToastTimer);
      undoToastTimer = window.setTimeout(() => {
        undoToast.hidden = true;
        undoSnapshot = null;
      }, 6000);
    };
    undoToastBtn.addEventListener('click', () => {
      if (!undoSnapshot) return;
      controller.setStateImmediate(undoSnapshot);
      undoSnapshot = null;
      undoToast.hidden = true;
      window.clearTimeout(undoToastTimer);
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

    /** Repaints stickers only when the 3D view matches the authoritative state. */
    const repaint = () => {
      if (lessons.view.lesson) applyLessonStates();
      else refreshHighlight();
      scene.requestRender();
    };

    const updateHud = () => {
      const v = lessons.view;
      if (v.lesson) {
        if (v.lesson.type === 'concept') {
          hud.hidden = false;
          hud.textContent = `${v.lesson.title} \u00b7 Page ${v.step + 1} of ${v.maxStep + 1}`;
          return;
        }
        if (v.nextMove && (v.mode === 'demo' || v.hintsEnabled)) {
          hud.hidden = false;
          hud.textContent = `Next: ${moveToString(v.nextMove)}${v.nextKey ? ` (key ${v.nextKey})` : ''}`;
          return;
        }
      }
      if (drill.active && drill.target) {
        hud.hidden = false;
        hud.textContent = `Drill: ${moveToString(drill.target)}`;
        return;
      }
      hud.hidden = true;
      hud.textContent = '';
    };

    animator.onIdle(repaint);
    controller.subscribe((event) => {
      if (event === 'snap') repaint();
      else if (event === 'enqueue') {
        scene.model.clearHighlights();
        scene.requestRender();
      }
      if (event === 'history' || event === 'snap') persistSoon();
    });

    const startDrill = (level: Parameters<typeof drill.start>[0]) => {
      lessons.exit();
      setActiveTab('practice');
      drill.start(level);
      panel.setDrillActive(true);
      panel.showTarget(drill.target);
      panel.showFeedback('none', '');
      panel.showStats(drill.stats);
      updateHud();
      if (!animator.isAnimating) repaint();
    };
    const stopDrill = () => {
      drill.stop();
      panel.setDrillActive(false);
      panel.showStats(drill.stats);
      updateHud();
      if (!animator.isAnimating) repaint();
    };

    const panel = new TrainerPanel({
      onScramble() {
        const prev = controller.state.clone();
        lessons.exit();
        const scramble = generateScramble(puzzleSize === '2x2' ? 11 : DEFAULT_SCRAMBLE_LENGTH);
        controller.resetImmediate();
        controller.applyInstant(scramble);
        panel.setScramble(algorithmToString(scramble));
        showUndoToast('Cube scrambled.', prev);
      },
      onReset() {
        const prev = controller.state.clone();
        lessons.exit();
        controller.resetImmediate();
        panel.setScramble('none yet');
        if (!(puzzleSize === '2x2' ? prev.isPocketSolved() : prev.isSolved())) showUndoToast('Cube reset.', prev);
      },
      onToggleDrill(level) {
        if (drill.active) stopDrill();
        else startDrill(level);
      },
      onLevelChange(level) {
        if (drill.active) startDrill(level);
      },
    });

    const puzzleSizeSelect = document.getElementById('puzzle-size') as HTMLSelectElement;
    const brand = document.querySelector<HTMLElement>('.brand')!;
    const scrambleDescription = document.getElementById('scramble-description')!;
    const learnTab = document.getElementById('tab-learn') as HTMLButtonElement;
    const solveTab = document.getElementById('tab-solve') as HTMLButtonElement;
    const drillLevel = document.getElementById('drill-level') as HTMLSelectElement;
    const drillSizeNote = document.getElementById('drill-size-note')!;
    const nonFaceDrillOptions = [...drillLevel.querySelectorAll<HTMLOptionElement>('option:not([value="basic"])')];
    puzzleSizeSelect.addEventListener('change', () => {
      const nextSize: PuzzleSize = puzzleSizeSelect.value === '2x2' ? '2x2' : '3x3';
      if (nextSize === puzzleSize) return;

      lessons.exit();
      if (drill.active) stopDrill();
      solution.stopAndClear({ snap: false });
      puzzleSize = nextSize;
      learnTab.disabled = nextSize === '2x2';
      solveTab.disabled = nextSize === '2x2';
      for (const option of nonFaceDrillOptions) option.disabled = nextSize === '2x2';
      drillSizeNote.hidden = nextSize !== '2x2';
      if (nextSize === '2x2') drillLevel.value = 'basic';
      learnTab.title = nextSize === '2x2' ? 'Lessons are available in 3x3 mode' : '';
      solveTab.title = nextSize === '2x2' ? 'The solver is available in 3x3 mode' : '';
      if (nextSize === '2x2' && activeTab !== 'practice') setActiveTab('practice');

      controller.interruptAndClear();
      scene.model.setPuzzleSize(nextSize);
      animator.snapToState();
      brand.textContent = nextSize === '2x2' ? '2x2 Pocket Cube' : "3x3 Rubik's Cube";
      scrambleDescription.textContent =
        nextSize === '2x2'
          ? 'Random-move scramble (11 moves, applied to a solved cube)'
          : 'Random-move scramble (20 moves, applied to a solved cube)';
      panel.setScramble('none yet');
      scene.requestRender();
    });

    const solverPanel = new SolverPanel({
      async onSolve() {
        if (solver.status !== 'ready' || solving) return;
        lessons.exit();
        if (drill.active) stopDrill();
        setActiveTab('solve');
        solution.stopAndClear({ snap: false });
        const snapshot = controller.state.clone();
        solving = true;
        solverMessage = 'Solving\u2026';
        renderSolver();
        try {
          const moves = await solver.solve(snapshot.toFaceletString());
          if (puzzleSize !== '3x3') {
            solverMessage = 'The solver is available in 3x3 mode.';
          } else if (!controller.state.equals(snapshot)) {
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
    solution.subscribe((view) => {
      animator.timeScale = view.playing ? view.speed : 1;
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
        setActiveTab('learn');
        lessons.load(lesson);
      },
      onExit: () => lessons.exit(),
      onPrev: () => lessons.previous(),
      onNext: () => lessons.next(),
      onPlayToggle: () => (lessons.view.playing ? lessons.pause() : lessons.play()),
      onReplayStep: () => lessons.replayStep(),
      onRepeat: () => lessons.repeat(),
      onPracticeToggle: () => (lessons.view.mode === 'practice' ? lessons.stopPractice() : lessons.startPractice()),
      onHints: (on) => lessons.setHints(on),
      onSeek: (step) => lessons.seekTo(step),
      onResumeSync: () => lessons.resumeSync(),
    });
    lessons.subscribe((view) => {
      lessonPanel.render(view, lessons.completedIds);
      updateHud();
      if (!animator.isAnimating) {
        applyLessonStates();
        scene.requestRender();
      }
      persistSoon();
    });
    lessons.subscribeCompleted(() => persistSoon());

    // Restore active lesson & step if saved
    if (persisted.activeLessonId) {
      const savedLesson = getLesson(persisted.activeLessonId);
      if (savedLesson) {
        lessons.load(savedLesson);
        if (persisted.activeLessonStep > 0) lessons.seekTo(persisted.activeLessonStep);
      }
    }

    lessonPanel.render(lessons.view, lessons.completedIds);
    panel.showStats(drill.stats);
    updateHud();

    const dispatchUserMove = (move: Move) => {
      if (puzzleSize === '2x2' && !OUTER_MOVES.some((base) => base === move.base)) return;
      if (controller.pendingCount >= 10) return; // cap interactive queue depth
      const practiceResult = lessons.submitPracticeMove(move);
      if (practiceResult !== 'ignored') return; // lesson practice handled it (wrong moves don't turn)

      controller.enqueueMove(move); // the cube always does what the input says

      const result = drill.submit(move);
      if (result) {
        if (result.correct) {
          panel.showFeedback('ok', 'Correct!');
          persistSoon();
        } else {
          const key = keyLabelForMove(result.expected, keybinds);
          panel.showFeedback('bad', `${result.hint}${key ? ` Key: ${key}.` : ''}`);
        }
        panel.showTarget(drill.target);
        panel.showStats(drill.stats);
        updateHud();
        if (!animator.isAnimating) repaint();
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
        persistSoon();
        lessonPanel.render(lessons.view, lessons.completedIds);
        onScreenKeybinds.render();
        updateHud();
      },
      onReset() {
        keybinds = { ...DEFAULT_KEYBINDS };
        persistSoon();
        lessonPanel.render(lessons.view, lessons.completedIds);
        onScreenKeybinds.render();
        updateHud();
      },
    });

    window.addEventListener('keydown', (e) => {
      if (e.repeat || isTextTarget(e.target) || keybindPanel.isOpen) return;

      const ctrl = e.ctrlKey || e.metaKey;
      if ((ctrl && e.code === 'KeyZ' && !e.shiftKey) || (e.code === 'Backspace' && !ctrl && !e.altKey)) {
        e.preventDefault();
        if (lessons.view.lesson && lessons.view.mode === 'demo') lessons.previous();
        else controller.undo();
        return;
      }
      if (e.code === 'Space' && !ctrl && !e.altKey) {
        if (isInteractiveControl(e.target)) return;
        e.preventDefault();
        scene.resetCamera();
        return;
      }
      if (lessons.view.lesson && !ctrl && !e.altKey) {
        if (e.code === 'ArrowLeft') {
          e.preventDefault();
          lessons.previous();
          return;
        }
        if (e.code === 'ArrowRight' || (e.code === 'Enter' && !isInteractiveControl(e.target))) {
          e.preventDefault();
          lessons.next();
          return;
        }
        if (e.code === 'Escape') {
          e.preventDefault();
          lessons.exit();
          return;
        }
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
    app.innerHTML = '<p class="fatal">Failed to initialize the 3D cube view.</p>';
  }
}

declare global {
  interface Window {
    __cube?: {
      scene: CubeScene;
      controller: MoveController;
      animator: TurnAnimator;
      solver: SolverClient;
      solution: SolutionPlayer;
      stress(text: string, times: number): Promise<{
        moves: number;
        isSolved: boolean;
        isIdentity: boolean;
        ok: boolean;
        maxPositionError: number;
        maxRotationError: number;
      }>;
    };
  }
}
