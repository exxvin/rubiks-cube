import './style.css';
import { CubeScene } from './renderer/CubeScene';
import { TurnAnimator } from './renderer/TurnAnimator';
import { cubieId } from './renderer/CubieMesh';
import { MoveController } from './engine/MoveController';
import { algorithmToString, parseAlgorithm } from './engine/Notation';
import { DEFAULT_SCRAMBLE_LENGTH, generateScramble } from './engine/Scrambler';
import { NotationDrill, homesInLayer } from './lessons/DrillRunner';
import { keyLabelForMove, moveFromKeyEvent } from './input/keybinds';
import { TrainerPanel } from './ui/TrainerPanel';

const app = document.querySelector<HTMLDivElement>('#app')!;

function isTextTarget(t: EventTarget | null): boolean {
  if (!(t instanceof HTMLElement)) return false;
  return t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName);
}

try {
  const scene = new CubeScene(app);
  const controller = new MoveController();
  const animator = new TurnAnimator(scene.model, controller);
  scene.addFrameListener((dt) => animator.update(dt));
  const drill = new NotationDrill();

  /** Highlights the layer(s) the current drill target would turn (where those cubies are right now). */
  const refreshHighlight = () => {
    scene.model.resetAllStickers();
    const target = drill.target;
    if (!drill.active || !target) return;
    for (const home of homesInLayer(controller.state, target)) scene.model.setCubieStickers(cubieId(...home), 'highlighted');
  };
  controller.subscribe(() => {
    if (drill.active) refreshHighlight();
  });

  const startDrill = (level: Parameters<typeof drill.start>[0]) => {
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
      const scramble = generateScramble(DEFAULT_SCRAMBLE_LENGTH);
      controller.resetImmediate();
      controller.applyInstant(scramble);
      panel.setScramble(algorithmToString(scramble));
    },
    onReset() {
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

  window.addEventListener('keydown', (e) => {
    if (e.repeat || isTextTarget(e.target)) return;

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

    const move = moveFromKeyEvent(e);
    if (!move) return;
    e.preventDefault();
    controller.enqueueMove(move); // the cube always does what the key says

    const result = drill.submit(move);
    if (result) {
      if (result.correct) {
        panel.showFeedback('ok', 'Correct!');
      } else {
        const key = keyLabelForMove(result.expected);
        panel.showFeedback('bad', `${result.hint}${key ? ` Key: ${key}.` : ''}`);
      }
      panel.showTarget(drill.target);
      panel.showStats(drill.stats);
      refreshHighlight();
    }
  });

  if (import.meta.env.DEV) {
    // Console helpers for manual checks:  await __cube.stress("R U R' U'", 600)
    window.__cube = {
      scene,
      controller,
      animator,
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
      stress(text: string, times: number): Promise<Record<string, unknown>>;
    };
  }
}
