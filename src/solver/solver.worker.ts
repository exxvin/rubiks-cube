// Web Worker entry: builds the solver tables off the main thread, reports its status, and answers solve requests.

import { initSolver, solveFacelets } from './solverCore';
import type { WorkerRequest, WorkerResponse } from './protocol';

interface WorkerScope {
  postMessage(message: unknown): void;
  onmessage: ((event: { data: unknown }) => void) | null;
}
const scope = self as unknown as WorkerScope;
const post = (message: WorkerResponse) => scope.postMessage(message);

post({ type: 'status', status: 'initializing' });
try {
  initSolver();
  post({ type: 'status', status: 'ready' });
} catch (e) {
  post({ type: 'status', status: 'error', error: e instanceof Error ? e.message : String(e) });
}

scope.onmessage = (event) => {
  const req = event.data as WorkerRequest | null;
  if (!req || req.type !== 'solve' || typeof req.id !== 'number') return;
  const started = Date.now();
  try {
    const result = solveFacelets(req.facelets);
    if (result.ok) post({ type: 'solution', id: req.id, moves: result.moves, elapsedMs: Date.now() - started });
    else post({ type: 'error', id: req.id, code: result.code, message: result.message });
  } catch (e) {
    post({ type: 'error', id: req.id, code: 'internal', message: e instanceof Error ? e.message : String(e) });
  }
};
