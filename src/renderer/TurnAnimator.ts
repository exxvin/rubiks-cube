// Plays queued moves as 3D turns.  It never decides what a move does: the layer, axis and direction come
// from the engine's TurnSpec, and after every turn (and on every 'snap') meshes are set to exact poses.

import * as THREE from 'three';
import { getTurnSpec, type Axis } from '../engine/CubeState';
import type { AnimationToken, MoveController } from '../engine/MoveController';
import { cubieId, type CubeModel, type CubieMesh } from './CubieMesh';

export const BASE_TURN_MS = 150;
export const MIN_TURN_MS = 75;
const MAX_FRAME_MS = 100;

/** ~150ms per quarter turn (half turns 1.5x); with more than 2 moves waiting it speeds up, never below 75ms. */
export function turnDuration(quarterTurns: number, queueDepth: number): number {
  const base = Math.abs(quarterTurns) === 2 ? BASE_TURN_MS * 1.5 : BASE_TURN_MS;
  if (queueDepth <= 2) return base;
  return Math.max(MIN_TURN_MS, (base * 2) / queueDepth);
}

const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOutQuad = (t: number) => 1 - (1 - t) * (1 - t);
const easeInQuad = (t: number) => t * t;

function turnEase(t: number, chainedIn: boolean, chainedOut: boolean): number {
  if (chainedIn && chainedOut) return t;
  if (chainedIn) return easeOutQuad(t);
  if (chainedOut) return easeInQuad(t);
  return easeInOutCubic(t);
}

interface ActiveTurn {
  readonly token: AnimationToken;
  readonly pivot: THREE.Group;
  readonly cubies: CubieMesh[];
  readonly axis: Axis;
  readonly angle: number;
  readonly duration: number;
  readonly chainedIn: boolean;
  elapsed: number;
}

export class TurnAnimator {
  /** Playback speed multiplier (1 = normal).  Used by the dev stress helper. */
  timeScale = 1;

  private readonly model: CubeModel;
  private readonly controller: MoveController;
  private readonly unsubscribe: () => void;
  private active: ActiveTurn | null = null;
  private idleWaiters: Array<() => void> = [];
  private readonly idleFns = new Set<() => void>();

  constructor(model: CubeModel, controller: MoveController) {
    this.model = model;
    this.controller = controller;
    this.unsubscribe = controller.subscribe((event) => {
      if (event === 'snap') this.snapToState();
    });
    this.snapToState();
  }

  get isAnimating(): boolean {
    return this.active !== null || this.controller.pendingCount > 0;
  }

  /** Advance the animation; call once per frame. */
  update(deltaMs: number): void {
    const wasBusy = this.isAnimating;
    let budget = Math.min(deltaMs, MAX_FRAME_MS) * this.timeScale;
    let chained = false;
    for (; ;) {
      if (!this.active && !this.startNext(chained)) break;
      const a = this.active!;
      // If more keys were mashed while this turn was running, gently speed up to stay responsive.
      const depth = this.controller.pendingCount;
      const speedBoost = depth > 2 ? Math.min(2, 1 + (depth - 2) * 0.25) : 1;
      const effectiveBudget = budget * speedBoost;
      const remaining = a.duration - a.elapsed;
      if (effectiveBudget < remaining) {
        a.elapsed += effectiveBudget;
        const t = a.elapsed / a.duration;
        a.pivot.rotation[a.axis] = a.angle * turnEase(t, a.chainedIn, depth > 0);
        break;
      }
      budget -= remaining / speedBoost;
      this.finish(a);
      chained = true;
    }
    this.resolveIdleWaiters();
    if (wasBusy && !this.isAnimating) {
      for (const fn of [...this.idleFns]) fn();
    }
  }

  /** Cancels any turn in progress and puts every cubie exactly where the authoritative state says. */
  snapToState(): void {
    this.abort();
    for (const pose of this.controller.state.cubiePoses()) {
      const cubie = this.model.getCubie(cubieId(...pose.home));
      const scale = this.model.gridScale;
      cubie.position.set(pose.position[0] * scale, pose.position[1] * scale, pose.position[2] * scale);
      cubie.quaternion.setFromRotationMatrix(matrixFromRowMajor(pose.rotation));
    }
    this.resolveIdleWaiters();
  }

  /** Subscribes to idle transitions (when the last queued turn finishes). */
  onIdle(fn: () => void): () => void {
    this.idleFns.add(fn);
    return () => this.idleFns.delete(fn);
  }

  /** Resolves when nothing is animating and nothing is queued. */
  whenIdle(): Promise<void> {
    if (!this.isAnimating) return Promise.resolve();
    return new Promise((resolve) => this.idleWaiters.push(resolve));
  }

  /** Compares every cubie with the authoritative state.  Only meaningful while idle. */
  verify(): { ok: boolean; maxPositionError: number; maxRotationError: number } {
    if (this.isAnimating) return { ok: false, maxPositionError: Infinity, maxRotationError: Infinity };
    let maxPositionError = 0;
    let maxRotationError = 0;
    const m = new THREE.Matrix4();
    for (const pose of this.controller.state.cubiePoses()) {
      const cubie = this.model.getCubie(cubieId(...pose.home));
      for (let i = 0; i < 3; i++) {
        maxPositionError = Math.max(maxPositionError, Math.abs(cubie.position.getComponent(i) - pose.position[i] * this.model.gridScale));
      }
      m.makeRotationFromQuaternion(cubie.quaternion);
      const isCenter = pose.home.filter((v) => v !== 0).length === 1;
      if (isCenter) {
        // The state does not track a centre spinning about its own axis (invisible); compare its sticker normal.
        const n = new THREE.Vector3(...pose.home).applyMatrix4(m);
        for (let r = 0; r < 3; r++) {
          const want = pose.rotation[3 * r] * pose.home[0] + pose.rotation[3 * r + 1] * pose.home[1] + pose.rotation[3 * r + 2] * pose.home[2];
          maxRotationError = Math.max(maxRotationError, Math.abs(n.getComponent(r) - want));
        }
        continue;
      }
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3; c++) {
          maxRotationError = Math.max(maxRotationError, Math.abs(m.elements[c * 4 + r] - pose.rotation[3 * r + c]));
        }
      }
    }
    return { ok: maxPositionError < 1e-6 && maxRotationError < 1e-6, maxPositionError, maxRotationError };
  }

  dispose(): void {
    this.unsubscribe();
    this.abort();
  }

  private startNext(chainedIn = false): boolean {
    const depth = this.controller.pendingCount;
    const token = this.controller.takeNextToken();
    if (!token) return false;
    const spec = getTurnSpec(token.move);
    const cubies = this.model.cubies.filter((c) =>
      spec.layers.includes(Math.round(c.position[spec.axis] / this.model.gridScale)),
    );
    const pivot = new THREE.Group();
    this.model.add(pivot);
    for (const c of cubies) pivot.attach(c);
    this.active = {
      token,
      pivot,
      cubies,
      axis: spec.axis,
      angle: (spec.quarterTurns * Math.PI) / 2,
      duration: turnDuration(spec.quarterTurns, depth),
      chainedIn,
      elapsed: 0,
    };
    return true;
  }

  private finish(a: ActiveTurn): void {
    a.pivot.rotation[a.axis] = a.angle;
    a.pivot.updateMatrixWorld(true);
    for (const c of a.cubies) {
      this.model.attach(c);
      snapTransform(c, this.model.gridScale);
    }
    this.model.remove(a.pivot);
    this.active = null;
  }

  private abort(): void {
    const a = this.active;
    if (!a) return;
    for (const c of a.cubies) this.model.attach(c);
    this.model.remove(a.pivot);
    this.active = null;
  }

  private resolveIdleWaiters(): void {
    if (this.isAnimating || this.idleWaiters.length === 0) return;
    const waiters = this.idleWaiters;
    this.idleWaiters = [];
    for (const w of waiters) w();
  }
}

function matrixFromRowMajor(r: readonly number[]): THREE.Matrix4 {
  return new THREE.Matrix4().set(r[0], r[1], r[2], 0, r[3], r[4], r[5], 0, r[6], r[7], r[8], 0, 0, 0, 0, 1);
}

/** Position to exact integers, orientation to an exact multiple of 90 degrees. */
function snapTransform(c: CubieMesh, gridScale: number): void {
  c.position.set(
    Math.round(c.position.x / gridScale) * gridScale + 0,
    Math.round(c.position.y / gridScale) * gridScale + 0,
    Math.round(c.position.z / gridScale) * gridScale + 0,
  );
  const m = new THREE.Matrix4().makeRotationFromQuaternion(c.quaternion);
  for (const i of [0, 1, 2, 4, 5, 6, 8, 9, 10]) m.elements[i] = Math.round(m.elements[i]) + 0;
  c.quaternion.setFromRotationMatrix(m);
}
