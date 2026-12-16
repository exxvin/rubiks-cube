// Runs the real worker file in Node (with a stand-in for the worker global scope) against the real cubejs.
import { describe, it, expect, beforeAll } from 'vitest';
import { CubeState, SOLVED_FACELETS } from '../../engine/CubeState';
import { parseAlgorithm } from '../../engine/Notation';
import type { WorkerRequest, WorkerResponse } from '../protocol';

const g = globalThis as unknown as {
  self?: unknown;
  postMessage?: (m: unknown) => void;
  onmessage?: ((e: { data: unknown }) => void) | null;
};
const posted: WorkerResponse[] = [];

beforeAll(async () => {
  g.self = globalThis;
  g.postMessage = (m) => void posted.push(m as WorkerResponse);
  await import('../solver.worker');
}, 120_000);

const send = (req: unknown) => g.onmessage!({ data: req });
const lastFor = (id: number) => posted.find((m) => 'id' in m && m.id === id);

describe('solver.worker', () => {
  it('reports initializing, then ready, in that order, before any request', () => {
    const statuses = posted.filter((m) => m.type === 'status').map((m) => (m as { status: string }).status);
    expect(statuses).toEqual(['initializing', 'ready']);
  });

  it('answers a solve request with moves that solve the cube', () => {
    const start = new CubeState().applySequence(parseAlgorithm("R U2 F' D L2 B x M"));
    send({ type: 'solve', id: 1, facelets: start.toFaceletString() } satisfies WorkerRequest);
    const r = lastFor(1)!;
    expect(r.type).toBe('solution');
    if (r.type !== 'solution') return;
    expect(r.elapsedMs).toBeGreaterThanOrEqual(0);
    expect(start.clone().applySequence(r.moves).isSolved()).toBe(true);
  });

  it('answers an invalid request with a structured error, matched by id', () => {
    send({ type: 'solve', id: 2, facelets: 'bad' });
    expect(lastFor(2)).toMatchObject({ type: 'error', code: 'invalid' });
    const twisted = [...SOLVED_FACELETS];
    [twisted[8], twisted[9], twisted[20]] = ['R', 'F', 'U'];
    send({ type: 'solve', id: 3, facelets: twisted.join('') });
    expect(lastFor(3)).toMatchObject({ type: 'error', code: 'unsolvable' });
  });

  it('ignores messages it does not understand', () => {
    const before = posted.length;
    send(null);
    send({ type: 'other' });
    send({ type: 'solve', facelets: SOLVED_FACELETS }); // no id
    expect(posted.length).toBe(before);
  });
});
