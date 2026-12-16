import { describe, it, expect } from 'vitest';
import { CubeState } from '../../engine/CubeState';
import { parseAlgorithm } from '../../engine/Notation';
import { DEFAULT_KEYBINDS } from '../../input/keybinds';
import {
  SCHEMA_VERSION,
  STORAGE_KEY,
  defaultPersistedState,
  loadPersistedState,
  savePersistedState,
  type StorageLike,
} from '../persistence';

function memoryStorage(initial: Record<string, string> = {}): StorageLike {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
  };
}

describe('versioned localStorage persistence', () => {
  it('returns defaults when storage is empty or missing', () => {
    expect(loadPersistedState(null)).toEqual(defaultPersistedState());
    expect(loadPersistedState(memoryStorage())).toEqual(defaultPersistedState());
  });

  it('round-trips completed lessons, drill best streak, keybinds, cube state, and sidebar state', () => {
    const store = memoryStorage();
    const cube = new CubeState().applySequence(parseAlgorithm("R U R' U'"));
    const customBinds: Record<string, string> = { ...DEFAULT_KEYBINDS, KeyZ: 'R', KeyI: "z'" };
    delete customBinds.KeyQ;

    savePersistedState(
      {
        schemaVersion: SCHEMA_VERSION,
        completedLessonIds: ['t1-anatomy', 't3-2look-oll-edges'],
        drillBestStreak: 14,
        keybinds: customBinds,
        lastCubeFacelets: cube.toFaceletString(),
        sidebarCollapsed: true,
        activeLessonId: 't2-daisy',
        activeLessonStep: 3,
      },
      store,
    );

    const loaded = loadPersistedState(store);
    expect(loaded.schemaVersion).toBe(SCHEMA_VERSION);
    expect(loaded.completedLessonIds).toEqual(['t1-anatomy', 't3-2look-oll-edges']);
    expect(loaded.drillBestStreak).toBe(14);
    expect(loaded.keybinds.KeyZ).toBe('R');
    expect(loaded.lastCubeFacelets).toBe(cube.toFaceletString());
    expect(loaded.sidebarCollapsed).toBe(true);
    expect(loaded.activeLessonId).toBe('t2-daisy');
    expect(loaded.activeLessonStep).toBe(3);
  });

  it('migrates schemaVersion 1 without wiping progress and merges missing default keybinds', () => {
    const store = memoryStorage({
      [STORAGE_KEY]: JSON.stringify({
        schemaVersion: 1,
        completedLessonIds: ['t1-anatomy'],
        drillBestStreak: 7,
        keybinds: { KeyZ: 'R' },
        sidebarCollapsed: false,
      }),
    });
    const loaded = loadPersistedState(store);
    expect(loaded.schemaVersion).toBe(SCHEMA_VERSION);
    expect(loaded.completedLessonIds).toEqual(['t1-anatomy']);
    expect(loaded.drillBestStreak).toBe(7);
    expect(loaded.keybinds.KeyZ).toBe('R');
    // Unconflicting defaults are merged in; KeyI (default R) is skipped because R is already bound to KeyZ
    expect(loaded.keybinds.KeyJ).toBe('U');
    expect(loaded.keybinds.KeyI).toBeUndefined();
    expect(loaded.activeLessonId).toBeNull();
    expect(loaded.activeLessonStep).toBe(0);
  });

  it('falls back safely on corrupted JSON or mismatched schemaVersion', () => {
    const badJson = memoryStorage({ [STORAGE_KEY]: '{not valid json' });
    expect(loadPersistedState(badJson)).toEqual(defaultPersistedState());

    const oldVersion = memoryStorage({
      [STORAGE_KEY]: JSON.stringify({
        schemaVersion: 99,
        completedLessonIds: ['t1-anatomy'],
        drillBestStreak: 42,
      }),
    });
    expect(loadPersistedState(oldVersion)).toEqual(defaultPersistedState());
  });

  it('sanitizes invalid fields and illegal cube facelets', () => {
    const store = memoryStorage({
      [STORAGE_KEY]: JSON.stringify({
        schemaVersion: 1,
        completedLessonIds: ['t1-anatomy', 123, '', 't1-anatomy'],
        drillBestStreak: -5,
        keybinds: { KeyA: 'INVALID', KeyB: 'R2' },
        lastCubeFacelets: 'UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB'.replace('U', 'R'),
        sidebarCollapsed: 'yes',
      }),
    });

    const loaded = loadPersistedState(store);
    expect(loaded.completedLessonIds).toEqual(['t1-anatomy']);
    expect(loaded.drillBestStreak).toBe(0);
    expect(loaded.keybinds).toEqual(DEFAULT_KEYBINDS);
    expect(loaded.lastCubeFacelets).toBeNull();
    expect(loaded.sidebarCollapsed).toBe(false);
  });

  it('handles storage errors gracefully without throwing', () => {
    const throwing: StorageLike = {
      getItem() {
        throw new Error('SecurityError');
      },
      setItem() {
        throw new Error('QuotaExceededError');
      },
    };
    expect(loadPersistedState(throwing)).toEqual(defaultPersistedState());
    expect(() => savePersistedState(defaultPersistedState(), throwing)).not.toThrow();
  });
});
