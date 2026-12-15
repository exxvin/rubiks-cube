// DOM layer for the lessons panel declared in index.html.  Shows what the LessonPlayer reports and
// forwards clicks; no lesson logic lives here.

import { moveToString } from '../engine/Notation';
import { TIER_NAMES, type Lesson } from '../lessons/curriculum';
import type { LessonView } from '../lessons/LessonPlayer';

export interface LessonPanelHandlers {
  onSelect(id: string): void;
  onExit(): void;
  onPrev(): void;
  onNext(): void;
  onPlayToggle(): void;
  onRepeat(): void;
  onPracticeToggle(): void;
  onHints(on: boolean): void;
}

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing element #${id} in index.html`);
  return node as T;
}

export class LessonPanel {
  private readonly list = el<HTMLElement>('lesson-list');
  private readonly player = el<HTMLElement>('lesson-player');
  private readonly title = el<HTMLElement>('lesson-title');
  private readonly prereq = el<HTMLElement>('lesson-prereq');
  private readonly tape = el<HTMLElement>('lesson-tape');
  private readonly explanation = el<HTMLElement>('lesson-explanation');
  private readonly feedback = el<HTMLElement>('lesson-feedback');
  private readonly progress = el<HTMLElement>('lesson-progress');
  private readonly prev = el<HTMLButtonElement>('btn-lesson-prev');
  private readonly next = el<HTMLButtonElement>('btn-lesson-next');
  private readonly play = el<HTMLButtonElement>('btn-lesson-play');
  private readonly repeat = el<HTMLButtonElement>('btn-lesson-repeat');
  private readonly practice = el<HTMLButtonElement>('btn-lesson-practice');
  private readonly hints = el<HTMLInputElement>('chk-lesson-hints');
  private readonly lessonButtons = new Map<string, HTMLButtonElement>();
  private tapeLessonId: string | null = null;
  private readonly lessons: readonly Lesson[];

  constructor(lessons: readonly Lesson[], handlers: LessonPanelHandlers) {
    this.lessons = lessons;
    const tiers = new Map<number, Lesson[]>();
    for (const l of lessons) tiers.set(l.tier, [...(tiers.get(l.tier) ?? []), l]);
    for (const [tier, items] of tiers) {
      const heading = document.createElement('h3');
      heading.textContent = TIER_NAMES[tier] ?? `Tier ${tier}`;
      this.list.appendChild(heading);
      for (const lesson of items) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'lesson-item';
        b.addEventListener('click', () => {
          handlers.onSelect(lesson.id);
          b.blur();
        });
        this.list.appendChild(b);
        this.lessonButtons.set(lesson.id, b);
      }
    }

    // Buttons give focus back to the page so cube keys (and Space) keep working.
    const click = (id: string, fn: () => void) =>
      el<HTMLButtonElement>(id).addEventListener('click', (e) => {
        fn();
        (e.currentTarget as HTMLElement).blur();
      });
    click('btn-lesson-exit', handlers.onExit);
    click('btn-lesson-prev', handlers.onPrev);
    click('btn-lesson-next', handlers.onNext);
    click('btn-lesson-play', handlers.onPlayToggle);
    click('btn-lesson-repeat', handlers.onRepeat);
    click('btn-lesson-practice', handlers.onPracticeToggle);
    this.hints.addEventListener('change', () => {
      handlers.onHints(this.hints.checked);
      this.hints.blur();
    });
    this.updateList(null, new Set());
  }

  render(view: LessonView, completed: ReadonlySet<string>): void {
    this.updateList(view.lesson?.id ?? null, completed);
    const lesson = view.lesson;
    this.player.hidden = !lesson;
    if (!lesson) return;

    const practising = view.mode === 'practice';
    const concept = lesson.type === 'concept';
    this.title.textContent = `${lesson.title}${view.completed ? '  \u2713' : ''}`;
    this.prereq.textContent = view.unmetPrerequisites.length
      ? `Recommended first: ${view.unmetPrerequisites.map((id) => this.titleOf(id)).join(', ')}`
      : '';

    this.buildTape(lesson);
    this.tape.hidden = concept;
    if (!concept) {
      const spans = this.tape.children;
      for (let i = 0; i < spans.length; i++) {
        let cls = 'tok';
        if (i < view.step) cls += ' done';
        if (!practising && i === view.step - 1) cls += ' current';
        if (practising && view.hintsEnabled && i === view.step) cls += ' next';
        if (!practising && i === view.step) cls += ' next';
        spans[i].className = cls;
      }
    }

    this.explanation.textContent = view.explanation;
    this.feedback.textContent = view.feedback.text;
    this.feedback.className = view.feedback.kind === 'none' ? 'feedback' : `feedback ${view.feedback.kind === 'info' ? '' : view.feedback.kind}`;

    this.prev.disabled = practising || view.step === 0;
    this.next.disabled = practising || view.step >= view.maxStep;
    this.play.disabled = practising || concept;
    this.play.textContent = view.playing ? 'Pause' : 'Auto-play';
    this.repeat.disabled = practising || concept;
    this.practice.disabled = concept;
    this.practice.textContent = practising ? 'Back to demo' : 'Your turn';
    this.hints.checked = view.hintsEnabled;
    this.hints.disabled = concept;

    this.progress.textContent = concept
      ? `Page ${view.step + 1} of ${view.maxStep + 1}`
      : practising
        ? `Your turn: ${view.step} of ${view.maxStep} moves${view.hintsEnabled && view.nextMove ? ` \u2013 next: ${moveToString(view.nextMove)}${view.nextKey ? ` (key ${view.nextKey})` : ''}` : ''}`
        : `Step ${view.step} of ${view.maxStep}${view.nextMove ? ` \u2013 next: ${moveToString(view.nextMove)}` : ''}`;
  }

  private titleOf(id: string): string {
    return this.lessons.find((l) => l.id === id)?.title ?? id;
  }

  private updateList(activeId: string | null, completed: ReadonlySet<string>): void {
    for (const [id, b] of this.lessonButtons) {
      const l = this.lessons.find((x) => x.id === id)!;
      b.textContent = `${completed.has(id) ? '\u2713 ' : ''}${l.title}`;
      b.classList.toggle('active', id === activeId);
      b.classList.toggle('done', completed.has(id));
    }
  }

  private buildTape(lesson: Lesson): void {
    if (this.tapeLessonId === lesson.id) return;
    this.tapeLessonId = lesson.id;
    this.tape.textContent = '';
    for (const m of lesson.solutionMoves) {
      const span = document.createElement('span');
      span.textContent = moveToString(m);
      this.tape.appendChild(span);
    }
  }
}
