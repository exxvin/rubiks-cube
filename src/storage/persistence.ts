// Versioned localStorage persistence (schemaVersion: 1) with safe validation and fallback.
// Pure TypeScript: accepts an optional StorageLike interface so it can be unit-tested without a browser.

import { CubeState } from '../engine/CubeState';
import { parseMove } from '../engine/Notation';
import { DEFAULT_KEYBINDS } from '../input/keybinds';

export const STORAGE_KEY = 'rubiks-cube-app';
export const SCHEMA_VERSION = 1 as const;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface PersistedState {
  schemaVersion: typeof SCHEMA_VERSION;
  completedLessonIds: string[];
  drillBestStreak: number;
  keybinds: Record<string, string>;
  lastCubeFacelets: string | null;
  sidebarCollapsed: boolean;
}

export function defaultPersistedState(): PersistedState {
  return {
    schemaVersion: SCHEMA_VERSION,
    completedLessonIds: [],
    drillBestStreak: 0,
    keybinds: { ...DEFAULT_KEYBINDS },
    lastCubeFacelets: null,
    sidebarCollapsed: false,
  };
}

function getDefaultStorage(): StorageLike | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

function sanitizeKeybinds(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ...DEFAULT_KEYBINDS };
  const out: Record<string, string> = {};
  const seenTokens = new Set<string>();
  for (const [code, token] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof code !== 'string' || !code || typeof token !== 'string') continue;
    try {
      const m = parseMove(token);
      if (m.amount !== 1 && m.amount !== -1) continue;
      if (seenTokens.has(token)) continue;
      seenTokens.add(token);
      out[code] = token;
    } catch {
      // ignore invalid move tokens
    }
  }
  return Object.keys(out).length > 0 ? out : { ...DEFAULT_KEYBINDS };
}

function sanitizeFacelets(raw: unknown): string | null {
  if (typeof raw !== 'string' || raw.length !== 54) return null;
  try {
    const state = CubeState.fromFaceletString(raw);
    return state.validateLegality() ? raw : null;
  } catch {
    return null;
  }
}

export function loadPersistedState(storage: StorageLike | null = getDefaultStorage()): PersistedState {
  const fallback = defaultPersistedState();
  if (!storage) return fallback;

  let raw: string | null = null;
  try {
    raw = storage.getItem(STORAGE_KEY);
  } catch {
    return fallback;
  }
  if (!raw) return fallback;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return fallback;
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return fallback;
  const obj = parsed as Record<string, unknown>;

  // Safe migration/fallback if schema version changes
  if (obj.schemaVersion !== SCHEMA_VERSION) {
    return fallback;
  }

  const completedLessonIds = Array.isArray(obj.completedLessonIds)
    ? [...new Set(obj.completedLessonIds.filter((id): id is string => typeof id === 'string' && id.length > 0))]
    : [];

  const drillBestStreak =
    typeof obj.drillBestStreak === 'number' && Number.isFinite(obj.drillBestStreak) && obj.drillBestStreak >= 0
      ? Math.floor(obj.drillBestStreak)
      : 0;

  return {
    schemaVersion: SCHEMA_VERSION,
    completedLessonIds,
    drillBestStreak,
    keybinds: sanitizeKeybinds(obj.keybinds),
    lastCubeFacelets: sanitizeFacelets(obj.lastCubeFacelets),
    sidebarCollapsed: typeof obj.sidebarCollapsed === 'boolean' ? obj.sidebarCollapsed : false,
  };
}

export function savePersistedState(state: PersistedState, storage: StorageLike | null = getDefaultStorage()): void {
  if (!storage) return;
  try {
    const payload: PersistedState = {
      schemaVersion: SCHEMA_VERSION,
      completedLessonIds: [...new Set(state.completedLessonIds)],
      drillBestStreak: Math.max(0, Math.floor(state.drillBestStreak)),
      keybinds: { ...state.keybinds },
      lastCubeFacelets: state.lastCubeFacelets,
      sidebarCollapsed: Boolean(state.sidebarCollapsed),
    };
    storage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore quota / private mode errors
  }
}
