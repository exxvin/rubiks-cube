// DOM layer for the lessons panel declared in index.html.  Shows what the LessonPlayer reports and
// forwards clicks; no lesson logic lives here.

import { moveToString } from '../engine/Notation';
import { TIER_NAMES, type Lesson } from '../lessons/curriculum';
import type { LessonView } from '../lessons/LessonPlayer';
import { buildNotationTape, click, el, updateNotationTape } from './dom';

export interface LessonPanelHandlers {
  onSelect(id: string): void;
  onExit(): void;
  onPrev(): void;
  onNext(): void;
  onPlayToggle(): void;
  onReplayStep(): void;
  onRepeat(): void;
  onPracticeToggle(): void;
  onHints(on: boolean): void;
  onSeek(step: number): void;
  onResumeSync(): void;
}

export class LessonPanel {
  private readonly list = el<HTMLElement>('lesson-list');
  private readonly player = el<HTMLElement>('lesson-player');
  private readonly title = el<HTMLElement>('lesson-title');
  private readonly prereq = el<HTMLElement>('lesson-prereq');
  private readonly syncBanner = el<HTMLElement>('lesson-sync-banner');
  private readonly tape = el<HTMLElement>('lesson-tape');
  private readonly explanation = el<HTMLElement>('lesson-explanation');
  private readonly feedback = el<HTMLElement>('lesson-feedback');
  private readonly progress = el<HTMLElement>('lesson-progress');
  private readonly prev = el<HTMLButtonElement>('btn-lesson-prev');
  private readonly next = el<HTMLButtonElement>('btn-lesson-next');
  private readonly play = el<HTMLButtonElement>('btn-lesson-play');
  private readonly replayStep = el<HTMLButtonElement>('btn-lesson-replay-step');
  private readonly repeat = el<HTMLButtonElement>('btn-lesson-repeat');
  private readonly practice = el<HTMLButtonElement>('btn-lesson-practice');
  private readonly nextLessonBtn = el<HTMLButtonElement>('btn-lesson-next-lesson');
  private readonly hints = el<HTMLInputElement>('chk-lesson-hints');
  private readonly lessonButtons = new Map<string, HTMLButtonElement>();
  private readonly tierProgress = new Map<number, { el: HTMLElement; ids: string[] }>();
  private tapeLessonId: string | null = null;
  private tapeMode: 'demo' | 'practice' | null = null;
  private nextLessonId: string | null = null;
  private readonly lessons: readonly Lesson[];
  private readonly handlers: LessonPanelHandlers;

  constructor(lessons: readonly Lesson[], handlers: LessonPanelHandlers) {
    this.lessons = lessons;
    this.handlers = handlers;

    const tiers = new Map<number, Lesson[]>();
    for (const l of lessons) tiers.set(l.tier, [...(tiers.get(l.tier) ?? []), l]);
    for (const [tier, items] of tiers) {
      const heading = document.createElement('h3');
      heading.className = 'tier-heading';
      const titleSpan = document.createElement('span');
      titleSpan.textContent = TIER_NAMES[tier] ?? `Tier ${tier}`;
      const progSpan = document.createElement('span');
      progSpan.className = 'tier-progress';
      heading.append(titleSpan, progSpan);
      this.list.appendChild(heading);
      this.tierProgress.set(tier, { el: progSpan, ids: items.map((l) => l.id) });

      for (const lesson of items) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'lesson-item';
        b.textContent = lesson.title;
        b.addEventListener('click', () => handlers.onSelect(lesson.id));
        this.list.appendChild(b);
        this.lessonButtons.set(lesson.id, b);
      }
    }

    click('btn-lesson-exit', handlers.onExit);
    click('btn-lesson-prev', handlers.onPrev);
    click('btn-lesson-next', handlers.onNext);
    click('btn-lesson-play', handlers.onPlayToggle);
    click('btn-lesson-replay-step', handlers.onReplayStep);
    click('btn-lesson-repeat', handlers.onRepeat);
    click('btn-lesson-practice', handlers.onPracticeToggle);
    click('btn-lesson-resume', handlers.onResumeSync);
    click('btn-lesson-next-lesson', () => {
      if (this.nextLessonId) handlers.onSelect(this.nextLessonId);
    });
    this.hints.addEventListener('change', () => handlers.onHints(this.hints.checked));
    this.updateList(null, new Set());
  }

  render(view: LessonView, completed: ReadonlySet<string>): void {
    this.updateList(view.lesson?.id ?? null, completed);
    const lesson = view.lesson;
    this.list.hidden = Boolean(lesson);
    this.player.hidden = !lesson;
    if (!lesson) return;

    const practising = view.mode === 'practice';
    const concept = lesson.type === 'concept';
    this.title.textContent = `${lesson.title}${view.completed ? '  \u2713' : ''}`;
    if (view.unmetPrerequisites.length) {
      this.prereq.hidden = false;
      this.prereq.textContent = `Recommended first: ${view.unmetPrerequisites.map((id) => this.titleOf(id)).join(', ')}`;
    } else {
      this.prereq.hidden = true;
      this.prereq.textContent = '';
    }
    this.syncBanner.hidden = !view.outOfSync;

    this.buildTape(lesson, view.mode);
    this.tape.hidden = concept;
    if (!concept) {
      updateNotationTape(this.tape, view.step, !practising || view.hintsEnabled);
      if (practising) {
        // In practice mode, don't mark the previous token as active demo 'current'
        const prev = this.tape.children[view.step - 1];
        if (prev) prev.classList.remove('current');
      }
    }

    this.explanation.textContent = view.explanation;
    this.feedback.textContent = view.feedback.text;
    this.feedback.className = view.feedback.kind === 'none' ? 'feedback' : `feedback ${view.feedback.kind}`;

    this.prev.disabled = practising || view.step === 0;
    this.next.disabled = practising || view.step >= view.maxStep;
    this.play.disabled = practising || concept;
    this.play.textContent = view.playing ? '\u23F8 Pause' : '\u25B6 Play';
    this.play.setAttribute('aria-pressed', String(view.playing));
    this.replayStep.disabled = practising || concept || view.step === 0;
    this.repeat.disabled = practising || concept;
    this.practice.disabled = concept;
    this.practice.textContent = practising ? 'Back to demo' : 'Your turn';
    this.practice.setAttribute('aria-pressed', String(practising));
    this.hints.checked = view.hintsEnabled;
    this.hints.disabled = concept;

    const idx = this.lessons.findIndex((l) => l.id === lesson.id);
    const nextLesson = idx >= 0 && idx + 1 < this.lessons.length ? this.lessons[idx + 1] : null;
    this.nextLessonId = nextLesson?.id ?? null;
    this.nextLessonBtn.hidden = !(view.completed && nextLesson);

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
      b.classList.toggle('active', id === activeId);
      b.classList.toggle('done', completed.has(id));
    }
    for (const { el: progEl, ids } of this.tierProgress.values()) {
      const done = ids.filter((id) => completed.has(id)).length;
      progEl.textContent = `${done} of ${ids.length}`;
    }
  }

  private buildTape(lesson: Lesson, mode: 'demo' | 'practice'): void {
    if (this.tapeLessonId === lesson.id && this.tapeMode === mode) return;
    this.tapeLessonId = lesson.id;
    this.tapeMode = mode;
    buildNotationTape(
      this.tape,
      lesson.solutionMoves,
      mode === 'demo' ? (step) => this.handlers.onSeek(step) : undefined,
    );
  }
}
