// Main-thread handle on the solver worker: tracks its status and turns solve requests into promises.

import type { Move } from '../engine/Notation';
import { SolverError, type SolverStatus, type WorkerRequest, type WorkerResponse } from './protocol';

/** The slice of the Worker API the client uses (so tests can pass a fake). */
export interface WorkerLike {
  postMessage(message: unknown): void;
  terminate(): void;
  addEventListener(type: 'message' | 'error', listener: (event: any) => void): void;
}

interface Pending {
  resolve(moves: Move[]): void;
  reject(error: SolverError): void;
  timer: ReturnType<typeof setTimeout>;
}

export class SolverClient {
  private readonly createWorker: () => WorkerLike;
  private readonly timeoutMs: number;
  private worker: WorkerLike | null = null;
  private nextId = 1;
  private readonly pending = new Map<number, Pending>();
  private readonly listeners = new Set<() => void>();

  status: SolverStatus = 'initializing';
  error: string | null = null;

  constructor(createWorker: () => WorkerLike, options: { timeoutMs?: number } = {}) {
    this.createWorker = createWorker;
    this.timeoutMs = options.timeoutMs ?? 60_000;
    this.start();
  }

  /** Called whenever the status changes. */
  onStatus(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Asks the worker for a solution.  Rejects with a SolverError. */
  solve(facelets: string): Promise<Move[]> {
    if (this.status !== 'ready' || !this.worker) {
      return Promise.reject(new SolverError('not-ready', this.status === 'error' ? `The solver failed to start: ${this.error ?? 'unknown error'}` : 'The solver is still starting up'));
    }
    const id = this.nextId++;
    return new Promise<Move[]>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new SolverError('timeout', 'The solver took too long'));
      }, this.timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      const request: WorkerRequest = { type: 'solve', id, facelets };
      this.worker!.postMessage(request);
    });
  }

  /** Throws the worker away and starts a fresh one (e.g. after an error). */
  restart(): void {
    this.shutdown(new SolverError('worker', 'The solver was restarted'));
    this.start();
  }

  dispose(): void {
    this.shutdown(new SolverError('worker', 'The solver was shut down'));
  }

  private start(): void {
    this.setStatus('initializing', null);
    let worker: WorkerLike;
    try {
      worker = this.createWorker();
    } catch (e) {
      this.setStatus('error', e instanceof Error ? e.message : String(e));
      return;
    }
    this.worker = worker;
    worker.addEventListener('message', (event: { data: WorkerResponse }) => {
      if (worker !== this.worker) return; // a worker we already threw away
      this.handle(event.data);
    });
    worker.addEventListener('error', (event: { message?: string }) => {
      if (worker !== this.worker) return;
      this.failAll(new SolverError('worker', event?.message || 'The solver worker crashed'));
      this.setStatus('error', event?.message || 'The solver worker crashed');
    });
  }

  private handle(msg: WorkerResponse): void {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'status') {
      this.setStatus(msg.status, msg.error ?? null);
      if (msg.status === 'error') this.failAll(new SolverError('worker', msg.error ?? 'The solver failed to start'));
      return;
    }
    const p = this.pending.get(msg.id);
    if (!p) return; // timed out or cancelled
    this.pending.delete(msg.id);
    clearTimeout(p.timer);
    if (msg.type === 'solution') p.resolve(msg.moves);
    else p.reject(new SolverError(msg.code, msg.message));
  }

  private failAll(error: SolverError): void {
    for (const p of this.pending.values()) {
      clearTimeout(p.timer);
      p.reject(error);
    }
    this.pending.clear();
  }

  private shutdown(reason: SolverError): void {
    this.failAll(reason);
    this.worker?.terminate();
    this.worker = null;
  }

  private setStatus(status: SolverStatus, error: string | null): void {
    this.status = status;
    this.error = error;
    for (const fn of [...this.listeners]) fn();
  }
}
