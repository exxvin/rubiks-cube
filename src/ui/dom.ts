// Shared DOM helpers for UI panels.

import { moveToString, type Move } from '../engine/Notation';

export function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing element #${id} in index.html`);
  return node as T;
}

export function click(id: string, fn: (e: MouseEvent) => void): HTMLButtonElement {
  const btn = el<HTMLButtonElement>(id);
  btn.addEventListener('click', fn);
  return btn;
}

export function buildNotationTape(
  container: HTMLElement,
  moves: readonly Move[],
  onClickStep?: (stepIndex: number) => void,
): void {
  container.innerHTML = '';
  for (let i = 0; i < moves.length; i++) {
    const token = moveToString(moves[i]);
    if (onClickStep) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tok tok-btn';
      btn.textContent = token;
      btn.title = `Jump to step ${i + 1}`;
      btn.addEventListener('click', () => onClickStep(i + 1));
      container.appendChild(btn);
    } else {
      const span = document.createElement('span');
      span.className = 'tok';
      span.textContent = token;
      container.appendChild(span);
    }
  }
}

export function updateNotationTape(container: HTMLElement, cursor: number, hasNextHighlight = true): void {
  const items = container.children;
  for (let i = 0; i < items.length; i++) {
    const isBtn = items[i].tagName === 'BUTTON';
    let cls = isBtn ? 'tok tok-btn' : 'tok';
    if (i < cursor) cls += ' done';
    if (i === cursor - 1) cls += ' current';
    if (hasNextHighlight && i === cursor) cls += ' next';
    items[i].className = cls;
  }
}
