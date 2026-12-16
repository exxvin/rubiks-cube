import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

describe('index.html matches the ids used by the UI code', () => {
  const html = readFileSync('index.html', 'utf8');
  const code = [
    'src/ui/TrainerPanel.ts',
    'src/ui/LessonPanel.ts',
    'src/ui/SolverPanel.ts',
    'src/ui/KeybindPanel.ts',
    'src/ui/OnScreenKeybinds.ts',
  ]
    .map((p) => readFileSync(p, 'utf8'))
    .join('\n');
  const ids = [...code.matchAll(/\b(?:el|click)(?:<[^>]*>)?\(\s*'([a-z0-9-]+)'/g)].map((m) => m[1]);

  it('finds the ids', () => {
    expect(ids.length).toBeGreaterThan(35);
  });
  it('every id exists exactly once in index.html', () => {
    for (const id of new Set(ids)) {
      const n = [...html.matchAll(new RegExp(`\\bid="${id}"`, 'g'))].length;
      expect(n, `#${id}`).toBe(1);
    }
  });
  it('keeps the #app container used by main.ts and the module entry', () => {
    expect(html).toContain('id="app"');
    expect(html).toContain('/src/main.ts');
  });
});
