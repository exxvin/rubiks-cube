import { describe, it, expect } from 'vitest';
import { MoveController } from '../../engine/MoveController';
import { parseMove } from '../../engine/Notation';
import { getLesson } from '../curriculum';
import { LessonPlayer } from '../LessonPlayer';

describe('LessonPlayer with remapped keys', () => {
  it('shows the learner\'s own key for the next move and in mistake hints', () => {
    const controller = new MoveController();
    const player = new LessonPlayer(controller, { keyLabel: (m) => `custom-${m.base}${m.amount}` });
    player.load(getLesson('t2-daisy')!);
    player.startPractice();
    expect(player.view.nextKey).toBe('custom-L2');
    const wrong = parseMove('U');
    controller.enqueueMove(wrong);
    player.handleUserMove(wrong);
    expect(player.view.feedback.text).toContain('Key: custom-L2.');
  });

  it('defaults to the standard layout', () => {
    const player = new LessonPlayer(new MoveController());
    player.load(getLesson('t2-daisy')!);
    player.startPractice();
    expect(player.view.nextKey).toBe('Shift + D');
  });
});
