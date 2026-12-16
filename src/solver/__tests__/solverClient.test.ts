import { describe, it, expect, vi, afterEach } from 'vitest';
import { SolverClient, type WorkerLike } from '../SolverClient';
import { SolverError, type WorkerRequest, type WorkerResponse } from '../protocol';
import { parseAlgorithm } from '../../engine/Notation';

class FakeWorker implements WorkerLike {
  sent: WorkerRequest[] = [];
  terminated = false;
  private handlers: Record<string, Array<(e: unknown) => void>> = {};
  postMessage(m: unknown) { this.sent.push(m as WorkerRequest); }
  terminate() { this.terminated = true; }
  addEventListener(type: 'message' | 'error', fn: (e: unknown) => void) { (this.handlers[type] ??= []).push(fn); }
  reply(msg: WorkerResponse) { this.handlers.message?.forEach((h) => h({ data: msg })); }
  crash(message: string) { this.handlers.error?.forEach((h) => h({ message })); }
}

function make(options?: { timeoutMs?: number }) {
  const workers: FakeWorker[] = [];
  const client = new SolverClient(() => { const w = new FakeWorker(); workers.push(w); return w; }, options);
  return { client, workers, w: () => workers[workers.length - 1] };
}
const rejection = async (p: Promise<unknown>) => p.then(() => null, (e) => e as SolverError);

afterEach(() => vi.useRealTimers());

describe('SolverClient status', () => {
  it('starts as initializing and follows the worker', () => {
    const { client, w } = make();
    const seen: string[] = [];
    client.onStatus(() => seen.push(client.status));
    expect(client.status).toBe('initializing');
    w().reply({ type: 'status', status: 'initializing' });
    w().reply({ type: 'status', status: 'ready' });
    expect(client.status).toBe('ready');
    expect(seen).toEqual(['initializing', 'ready']);
  });

  it('reports a worker that fails to start', () => {
    const { client, w } = make();
    w().reply({ type: 'status', status: 'error', error: 'tables failed' });
    expect(client.status).toBe('error');
    expect(client.error).toBe('tables failed');
  });

  it('reports a worker that cannot even be created', () => {
    const client = new SolverClient(() => { throw new Error('no workers here'); });
    expect(client.status).toBe('error');
    expect(client.error).toBe('no workers here');
  });
});

describe('SolverClient.solve', () => {
  it('refuses until ready', async () => {
    const { client } = make();
    const err = await rejection(client.solve('x'));
    expect(err).toBeInstanceOf(SolverError);
    expect(err!.code).toBe('not-ready');
  });

  it('resolves with the moves from the matching response, even if replies arrive out of order', async () => {
    const { client, w } = make();
    w().reply({ type: 'status', status: 'ready' });
    const a = client.solve('A');
    const b = client.solve('B');
    expect(w().sent.map((m) => m.facelets)).toEqual(['A', 'B']);
    const [ida, idb] = w().sent.map((m) => m.id);
    expect(ida).not.toBe(idb);
    w().reply({ type: 'solution', id: idb, moves: parseAlgorithm('U'), elapsedMs: 1 });
    w().reply({ type: 'solution', id: ida, moves: parseAlgorithm('R R'), elapsedMs: 1 });
    expect((await a).length).toBe(2);
    expect((await b).length).toBe(1);
  });

  it('rejects with the structured error from the worker', async () => {
    const { client, w } = make();
    w().reply({ type: 'status', status: 'ready' });
    const p = client.solve('bad');
    w().reply({ type: 'error', id: w().sent[0].id, code: 'unsolvable', message: 'twisted corner' });
    const err = await rejection(p);
    expect(err).toMatchObject({ code: 'unsolvable', message: 'twisted corner' });
  });

  it('times out', async () => {
    vi.useFakeTimers();
    const { client, w } = make({ timeoutMs: 1000 });
    w().reply({ type: 'status', status: 'ready' });
    const p = rejection(client.solve('x'));
    await vi.advanceTimersByTimeAsync(1001);
    expect(await p).toMatchObject({ code: 'timeout' });
    // a late reply is ignored
    w().reply({ type: 'solution', id: w().sent[0].id, moves: [], elapsedMs: 5 });
  });

  it('a worker crash fails pending solves and flips to error', async () => {
    const { client, w } = make();
    w().reply({ type: 'status', status: 'ready' });
    const p = rejection(client.solve('x'));
    w().crash('boom');
    expect(await p).toMatchObject({ code: 'worker', message: 'boom' });
    expect(client.status).toBe('error');
    expect(await rejection(client.solve('y'))).toMatchObject({ code: 'not-ready' });
  });
});

describe('SolverClient restart / dispose', () => {
  it('restart terminates the old worker, starts a new one and ignores the old one', async () => {
    const { client, workers, w } = make();
    w().reply({ type: 'status', status: 'ready' });
    const pending = rejection(client.solve('x'));
    const old = w();
    client.restart();
    expect(old.terminated).toBe(true);
    expect(workers).toHaveLength(2);
    expect(client.status).toBe('initializing');
    expect(await pending).toMatchObject({ code: 'worker' });
    old.reply({ type: 'status', status: 'ready' }); // stale worker: ignored
    expect(client.status).toBe('initializing');
    w().reply({ type: 'status', status: 'ready' });
    expect(client.status).toBe('ready');
  });

  it('dispose terminates the worker and fails pending solves', async () => {
    const { client, w } = make();
    w().reply({ type: 'status', status: 'ready' });
    const pending = rejection(client.solve('x'));
    client.dispose();
    expect(w().terminated).toBe(true);
    expect(await pending).toMatchObject({ code: 'worker' });
  });
});
