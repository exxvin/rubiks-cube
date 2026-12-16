import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import {
  CORE_ID,
  CubeModel,
  DIMMED_COLOR,
  FACE_COLORS,
  FACE_NAMES,
  FACE_NORMALS,
  cubieId,
  stickerFacesAt,
} from '../CubieMesh';

const model = new CubeModel();

describe('CubeModel construction', () => {
  it('has 26 unique cubies and none at the core cell', () => {
    expect(model.cubies).toHaveLength(26);
    expect(new Set(model.cubies.map((c) => c.cubieId)).size).toBe(26);
    expect(model.cubies.some((c) => c.cubieId === CORE_ID)).toBe(false);
    expect(() => model.getCubie(CORE_ID)).toThrow();
  });

  it('has an internal core at the origin that is not a cubie and has no stickers', () => {
    expect(model.core.name).toBe('core');
    expect(model.core.position.toArray()).toEqual([0, 0, 0]);
    expect(model.cubies.map((c) => c.children).flat()).not.toContain(model.core);
  });

  it('has 8 corners (3 stickers), 12 edges (2), 6 centres (1): 54 stickers', () => {
    const counts: Record<number, number> = { 1: 0, 2: 0, 3: 0 };
    let total = 0;
    for (const c of model.cubies) {
      counts[c.stickers.size]++;
      total += c.stickers.size;
    }
    expect(counts).toEqual({ 1: 6, 2: 12, 3: 8 });
    expect(total).toBe(54);
  });

  it('places every cubie on its integer grid cell with stickers on the right faces', () => {
    for (const c of model.cubies) {
      const [x, y, z] = c.home;
      expect(c.position.toArray()).toEqual([x, y, z]);
      expect(c.cubieId).toBe(cubieId(x, y, z));
      expect([...c.stickers.keys()].sort()).toEqual(stickerFacesAt(x, y, z).sort());
    }
  });
});

describe('stickers', () => {
  it('face outward along their face normal', () => {
    for (const c of model.cubies) {
      for (const [face, s] of c.stickers) {
        const dir = new THREE.Vector3(0, 0, 1).applyQuaternion(s.mesh.quaternion);
        const n = FACE_NORMALS[face];
        expect(dir.distanceTo(new THREE.Vector3(...n))).toBeLessThan(1e-6);
        // and sit just outside the body, on that side
        expect(new THREE.Vector3(...n).dot(s.mesh.position)).toBeGreaterThan(0.49);
      }
    }
  });

  it('use the WCA scheme with opposite pairs white/yellow, red/orange, blue/green', () => {
    expect(FACE_COLORS).toEqual({ U: 0xffffff, D: 0xffd500, F: 0x009b48, B: 0x0046ad, R: 0xb71234, L: 0xff5800 });
    for (const c of model.cubies) {
      for (const [face, s] of c.stickers) expect(s.material.color.getHex()).toBe(FACE_COLORS[face]);
    }
    expect(new Set(Object.values(FACE_COLORS)).size).toBe(6);
  });

  it('each sticker has its own material', () => {
    const mats = new Set<THREE.Material>();
    for (const c of model.cubies) for (const s of c.stickers.values()) mats.add(s.material);
    expect(mats.size).toBe(54);
  });
});

describe('setStickerState / resetAllStickers', () => {
  it('dims, highlights and resets individual stickers without touching others', () => {
    const id = cubieId(1, 1, 1); // URF corner
    model.setStickerState(id, 'U', 'dimmed');
    model.setStickerState(id, 'R', 'highlighted');
    const c = model.getCubie(id);
    expect(c.stickers.get('U')!.material.color.getHex()).toBe(DIMMED_COLOR);
    expect(DIMMED_COLOR).toBe(0x737985);
    const r = c.stickers.get('R')!.material;
    expect(r.color.getHex()).toBe(FACE_COLORS.R);
    expect(r.emissive.getHex()).toBe(FACE_COLORS.R);
    expect(r.emissiveIntensity).toBeGreaterThan(0);
    expect(c.stickers.get('F')!.material.color.getHex()).toBe(FACE_COLORS.F);

    model.clearHighlights();
    expect(c.stickers.get('U')!.material.color.getHex()).toBe(DIMMED_COLOR);
    expect(r.emissiveIntensity).toBe(0);
    expect(c.stickers.get('R')!.state).toBe('active');
    expect(c.stickers.get('U')!.state).toBe('dimmed');

    model.resetAllStickers();
    for (const cb of model.cubies) {
      for (const [face, s] of cb.stickers) {
        expect(s.material.color.getHex()).toBe(FACE_COLORS[face]);
        expect(s.material.emissiveIntensity).toBe(0);
      }
    }
  });

  it('throws for a sticker that does not exist', () => {
    expect(() => model.setStickerState(cubieId(0, 1, 0), 'R', 'dimmed')).toThrow();
  });

  it('lists the six faces', () => {
    expect([...FACE_NAMES].sort()).toEqual(['B', 'D', 'F', 'L', 'R', 'U']);
  });
});
