// Messages between the main thread and the solver worker.

import type { Move } from '../engine/Notation';

export type SolverStatus = 'initializing' | 'ready' | 'error';

export type SolveErrorCode =
  | 'invalid' // not a well-formed 54-character facelet string
  | 'unsolvable' // well formed, but not a reachable cube
  | 'not-ready' // asked before the lookup tables were built
  | 'internal' // the solver failed or returned something wrong
  | 'timeout'
  | 'worker'; // the worker itself crashed

export type WorkerRequest = { type: 'solve'; id: number; facelets: string };

export type WorkerResponse =
  | { type: 'status'; status: SolverStatus; error?: string }
  | { type: 'solution'; id: number; moves: Move[]; elapsedMs: number }
  | { type: 'error'; id: number; code: SolveErrorCode; message: string };

export class SolverError extends Error {
  readonly code: SolveErrorCode;
  constructor(code: SolveErrorCode, message: string) {
    super(message);
    this.name = 'SolverError';
    this.code = code;
  }
}
