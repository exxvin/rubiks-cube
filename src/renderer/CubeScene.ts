// WebGL renderer, camera, orbit controls and lights.  Visualisation only: no puzzle rules here.

import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CubeModel } from './CubieMesh';

const DEFAULT_CAMERA_POSITION = new THREE.Vector3(4.8, 4.2, 6.0);

export class CubeScene {
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly renderer: THREE.WebGLRenderer;
  readonly controls: OrbitControls;
  readonly model = new CubeModel();

  private readonly container: HTMLElement;
  private readonly resizeObserver: ResizeObserver;
  private readonly frameListeners = new Set<(deltaMs: number) => void>();
  private lastTime = 0;

  constructor(container: HTMLElement) {
    this.container = container;

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.domElement.style.display = 'block';
    container.appendChild(this.renderer.domElement);

    this.camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
    this.camera.position.copy(DEFAULT_CAMERA_POSITION);
    this.camera.lookAt(0, 0, 0);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enablePan = false; // mouse drag orbits, wheel zooms
    this.controls.enableZoom = true;
    this.controls.enableDamping = true;
    this.controls.minDistance = 6;
    this.controls.maxDistance = 16;
    this.controls.target.set(0, 0, 0);

    this.scene.background = new THREE.Color(0x15161a);
    this.scene.add(new THREE.AmbientLight(0xffffff, 0.6));
    const key = new THREE.DirectionalLight(0xffffff, 3);
    key.position.set(4, 8, 5);
    const fill = new THREE.DirectionalLight(0xffffff, 2.5);
    fill.position.set(-4, -6, -5);
    this.scene.add(key, fill);

    this.scene.add(this.model);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();

    this.renderer.setAnimationLoop((time) => this.frame(time));
  }

  /** Called every frame before render (used by the turn animator in Step 4). Returns an unsubscribe function. */
  addFrameListener(fn: (deltaMs: number) => void): () => void {
    this.frameListeners.add(fn);
    return () => this.frameListeners.delete(fn);
  }

  resetCamera(): void {
    this.camera.position.copy(DEFAULT_CAMERA_POSITION);
    this.controls.target.set(0, 0, 0);
    this.controls.update();
  }

  dispose(): void {
    this.renderer.setAnimationLoop(null);
    this.resizeObserver.disconnect();
    this.controls.dispose();
    this.model.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  private resize(): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private frame(time: number): void {
    const delta = this.lastTime === 0 ? 0 : time - this.lastTime;
    this.lastTime = time;
    for (const fn of this.frameListeners) fn(delta);
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }
}
