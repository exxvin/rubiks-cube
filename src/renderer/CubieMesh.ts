// The 26 visible cubies (+ an internal core) and per-sticker material addressing.
// Sticker addressing is by cubie identity: cubieId (its home grid cell) -> face (the sticker's home
// face) -> material.  Identity does not change when a cubie is turned, only its transform does.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export type FaceName = 'U' | 'D' | 'L' | 'R' | 'F' | 'B';
export type StickerState = 'active' | 'dimmed' | 'highlighted';
export type PuzzleSize = '2x2' | '3x3';

export const FACE_NAMES: readonly FaceName[] = ['U', 'R', 'F', 'D', 'L', 'B'];

export const FACE_NORMALS: Record<FaceName, readonly [number, number, number]> = {
  U: [0, 1, 0],
  D: [0, -1, 0],
  R: [1, 0, 0],
  L: [-1, 0, 0],
  F: [0, 0, 1],
  B: [0, 0, -1],
};

/** WCA colour scheme: white/yellow, red/orange, green/blue are opposite pairs (white top, green front). */
export const FACE_COLORS: Record<FaceName, number> = {
  U: 0xffffff, // white
  D: 0xffd500, // yellow
  F: 0x009b48, // green
  B: 0x0046ad, // blue
  R: 0xb71234, // red
  L: 0xff5800, // orange
};

export const DIMMED_COLOR = 0x737985;
export const HIGHLIGHT_EMISSIVE_INTENSITY = 1.0;

/** Rotation that turns a plane facing +Z to face each direction. */
const FACE_EULER: Record<FaceName, readonly [number, number, number]> = {
  F: [0, 0, 0],
  B: [0, Math.PI, 0],
  R: [0, Math.PI / 2, 0],
  L: [0, -Math.PI / 2, 0],
  U: [-Math.PI / 2, 0, 0],
  D: [Math.PI / 2, 0, 0],
};

const BODY_SIZE = 0.98;
const BODY_RADIUS = 0.07;
const STICKER_SIZE = 0.82;
const STICKER_RADIUS = 0.12;
const STICKER_OFFSET = BODY_SIZE / 2 + 0.002;

/** Id of the grid cell (x, y, z in -1..1): 0..26.  The cell (0,0,0) is the core, not a cubie. */
export function cubieId(x: number, y: number, z: number): number {
  return (x + 1) * 9 + (y + 1) * 3 + (z + 1);
}
export const CORE_ID = cubieId(0, 0, 0);

/** The faces of a cubie at grid cell (x, y, z) that carry a sticker. */
export function stickerFacesAt(x: number, y: number, z: number): FaceName[] {
  const faces: FaceName[] = [];
  if (y === 1) faces.push('U');
  if (x === 1) faces.push('R');
  if (z === 1) faces.push('F');
  if (y === -1) faces.push('D');
  if (x === -1) faces.push('L');
  if (z === -1) faces.push('B');
  return faces;
}

export interface Sticker {
  readonly face: FaceName;
  readonly mesh: THREE.Mesh;
  readonly material: THREE.MeshStandardMaterial;
  readonly baseColor: number;
  state: StickerState;
}

interface SharedAssets {
  bodyGeometry: THREE.BufferGeometry;
  bodyMaterial: THREE.Material;
  stickerGeometry: THREE.BufferGeometry;
}

function roundedSquareGeometry(size: number, radius: number): THREE.ShapeGeometry {
  const h = size / 2;
  const r = radius;
  const s = new THREE.Shape();
  s.moveTo(-h + r, -h);
  s.lineTo(h - r, -h);
  s.quadraticCurveTo(h, -h, h, -h + r);
  s.lineTo(h, h - r);
  s.quadraticCurveTo(h, h, h - r, h);
  s.lineTo(-h + r, h);
  s.quadraticCurveTo(-h, h, -h, h - r);
  s.lineTo(-h, -h + r);
  s.quadraticCurveTo(-h, -h, -h + r, -h);
  return new THREE.ShapeGeometry(s, 6);
}

export class CubieMesh extends THREE.Group {
  /** Home-cell id (named cubieId because Object3D already owns `id`). */
  readonly cubieId: number;
  /** Home grid cell; the live position changes while turning but this never does. */
  readonly home: readonly [number, number, number];
  readonly stickers = new Map<FaceName, Sticker>();

  constructor(x: number, y: number, z: number, assets: SharedAssets) {
    super();
    this.cubieId = cubieId(x, y, z);
    this.home = [x, y, z];
    this.name = `cubie-${this.cubieId}`;
    this.position.set(x, y, z);

    const body = new THREE.Mesh(assets.bodyGeometry, assets.bodyMaterial);
    body.name = 'body';
    this.add(body);

    for (const face of stickerFacesAt(x, y, z)) {
      const baseColor = FACE_COLORS[face];
      const material = new THREE.MeshStandardMaterial({
        color: baseColor,
        roughness: 0.35,
        metalness: 0,
        emissive: 0x000000,
        emissiveIntensity: 0,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      });
      const mesh = new THREE.Mesh(assets.stickerGeometry, material);
      mesh.name = `sticker-${face}`;
      const n = FACE_NORMALS[face];
      mesh.position.set(n[0] * STICKER_OFFSET, n[1] * STICKER_OFFSET, n[2] * STICKER_OFFSET);
      mesh.rotation.set(...FACE_EULER[face]);
      this.add(mesh);
      this.stickers.set(face, { face, mesh, material, baseColor, state: 'active' });
    }
  }

  setStickerState(face: FaceName, state: StickerState): void {
    const s = this.stickers.get(face);
    if (!s) throw new Error(`Cubie ${this.cubieId} has no ${face} sticker`);
    s.state = state;
    switch (state) {
      case 'active':
        s.material.color.setHex(s.baseColor);
        s.material.emissive.setHex(0x000000);
        s.material.emissiveIntensity = 0;
        break;
      case 'dimmed':
        s.material.color.setHex(DIMMED_COLOR);
        s.material.emissive.setHex(0x000000);
        s.material.emissiveIntensity = 0;
        break;
      case 'highlighted':
        s.material.color.setHex(s.baseColor);
        s.material.emissive.setHex(s.baseColor);
        s.material.emissiveIntensity = HIGHLIGHT_EMISSIVE_INTENSITY;
        break;
    }
  }
}

/** The whole puzzle: 26 cubies plus a dark internal core that is not a cubie and never has stickers. */
export class CubeModel extends THREE.Group {
  readonly cubies: readonly CubieMesh[];
  readonly core: THREE.Mesh;
  puzzleSize: PuzzleSize = '3x3';
  gridScale = 1;
  private readonly byId = new Map<number, CubieMesh>();
  private readonly assets: SharedAssets;

  constructor() {
    super();
    this.name = 'cube-model';
    this.assets = {
      bodyGeometry: new RoundedBoxGeometry(BODY_SIZE, BODY_SIZE, BODY_SIZE, 3, BODY_RADIUS),
      bodyMaterial: new THREE.MeshStandardMaterial({ color: 0x101013, roughness: 0.6, metalness: 0 }),
      stickerGeometry: roundedSquareGeometry(STICKER_SIZE, STICKER_RADIUS),
    };

    this.core = new THREE.Mesh(
      new THREE.BoxGeometry(2.9, 2.9, 2.9),
      new THREE.MeshStandardMaterial({ color: 0x08080a, roughness: 1, metalness: 0 }),
    );
    this.core.name = 'core';
    this.add(this.core);

    const list: CubieMesh[] = [];
    for (let x = -1; x <= 1; x++) {
      for (let y = -1; y <= 1; y++) {
        for (let z = -1; z <= 1; z++) {
          if (x === 0 && y === 0 && z === 0) continue;
          const c = new CubieMesh(x, y, z, this.assets);
          list.push(c);
          this.byId.set(c.cubieId, c);
          this.add(c);
        }
      }
    }
    this.cubies = list;
  }

  setPuzzleSize(size: PuzzleSize): void {
    this.puzzleSize = size;
    this.gridScale = size === '2x2' ? 0.5 : 1;
    this.core.scale.setScalar(size === '2x2' ? 0.25 : 1);
    for (const cubie of this.cubies) {
      cubie.visible = size === '3x3' || cubie.stickers.size === 3;
    }
  }

  getCubie(id: number): CubieMesh {
    const c = this.byId.get(id);
    if (!c) throw new Error(`No cubie with id ${id}`);
    return c;
  }

  setStickerState(id: number, face: FaceName, state: StickerState): void {
    this.getCubie(id).setStickerState(face, state);
  }

  /** Sets every sticker of one cubie to the same state. */
  setCubieStickers(id: number, state: StickerState): void {
    const c = this.getCubie(id);
    for (const face of c.stickers.keys()) c.setStickerState(face, state);
  }

  resetAllStickers(): void {
    for (const c of this.cubies) for (const face of c.stickers.keys()) c.setStickerState(face, 'active');
  }

  /** Clears temporary highlights without disturbing dimmed lesson masks. */
  clearHighlights(): void {
    for (const c of this.cubies) {
      for (const [face, sticker] of c.stickers) {
        if (sticker.state === 'highlighted') c.setStickerState(face, 'active');
      }
    }
  }

  dispose(): void {
    this.assets.bodyGeometry.dispose();
    this.assets.bodyMaterial.dispose();
    this.assets.stickerGeometry.dispose();
    for (const c of this.cubies) for (const s of c.stickers.values()) s.material.dispose();
    this.core.geometry.dispose();
    (this.core.material as THREE.Material).dispose();
  }
}
