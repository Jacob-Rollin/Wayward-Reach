// Non-destructive world override patch loader, local draft storage and export.

export interface OverrideTransform {
  x: number;
  z: number;
  rotY: number;
}

export interface AddedOverride {
  uid: string;
  prefab: string;
  x: number;
  z: number;
  rotY: number;
}

export interface WorldOverrides {
  version: 1;
  moved: Record<string, OverrideTransform>;
  hidden: string[];
  added: AddedOverride[];
}

export const OVERRIDES_STORAGE_KEY = 'waywardReach.worldOverrides.v1';
export const OVERRIDES_FILE_URL = `${import.meta.env.BASE_URL ?? '/'}maps/world_overrides.json`;

export function emptyOverrides(): WorldOverrides {
  return { version: 1, moved: {}, hidden: [], added: [] };
}

function finite(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export function sanitizeOverrides(raw: unknown): WorldOverrides {
  const out = emptyOverrides();
  if (!raw || typeof raw !== 'object') return out;
  const data = raw as Partial<WorldOverrides>;
  if (data.moved && typeof data.moved === 'object') {
    for (const [id, value] of Object.entries(data.moved)) {
      if (!id || !value || typeof value !== 'object') continue;
      out.moved[id] = {
        x: finite(value.x),
        z: finite(value.z),
        rotY: finite(value.rotY),
      };
    }
  }
  if (Array.isArray(data.hidden)) {
    const seen = new Set<string>();
    for (const id of data.hidden) {
      if (typeof id !== 'string' || !id || seen.has(id)) continue;
      seen.add(id);
      out.hidden.push(id);
    }
  }
  if (Array.isArray(data.added)) {
    const seen = new Set<string>();
    for (const item of data.added) {
      if (!item || typeof item !== 'object') continue;
      const uid = typeof item.uid === 'string' && item.uid ? item.uid : '';
      const prefab = typeof item.prefab === 'string' ? item.prefab : '';
      if (!uid || !prefab || seen.has(uid)) continue;
      seen.add(uid);
      out.added.push({
        uid,
        prefab,
        x: finite(item.x),
        z: finite(item.z),
        rotY: finite(item.rotY),
      });
    }
  }
  return out;
}

function mergeOverrides(base: WorldOverrides, local: WorldOverrides): WorldOverrides {
  const out = emptyOverrides();
  out.moved = { ...base.moved, ...local.moved };
  out.hidden = Array.from(new Set([...base.hidden, ...local.hidden]));
  out.added = [...base.added];
  const index = new Map(out.added.map((item, i) => [item.uid, i]));
  for (const item of local.added) {
    const existing = index.get(item.uid);
    if (existing !== undefined) out.added[existing] = { ...item };
    else {
      index.set(item.uid, out.added.length);
      out.added.push({ ...item });
    }
  }
  return out;
}

function readLocalDraft(): WorldOverrides | null {
  try {
    const text = localStorage.getItem(OVERRIDES_STORAGE_KEY);
    if (!text) return null;
    return sanitizeOverrides(JSON.parse(text));
  } catch {
    return null;
  }
}

let activeOverrides: WorldOverrides = emptyOverrides();
let baseOverrides: WorldOverrides = emptyOverrides();

/** The effective patch loaded at startup (base file plus local draft). */
export function getActiveOverrides(): WorldOverrides {
  return activeOverrides;
}

/**
 * Loads `/maps/world_overrides.json` and merges an autosaved local draft on
 * top. A missing or malformed file is non-fatal: the game runs unmodified.
 */
export async function loadWorldOverrides(): Promise<WorldOverrides> {
  let base = emptyOverrides();
  try {
    const response = await fetch(OVERRIDES_FILE_URL, { cache: 'no-cache' });
    if (response.ok) base = sanitizeOverrides(await response.json());
  } catch {
    base = emptyOverrides();
  }
  baseOverrides = base;
  const local = readLocalDraft();
  activeOverrides = local ? mergeOverrides(base, local) : sanitizeOverrides(base);
  return activeOverrides;
}

/** Autosaves the full effective override patch to localStorage. */
export function saveLocalOverrides(overrides: WorldOverrides): void {
  try {
    localStorage.setItem(OVERRIDES_STORAGE_KEY, JSON.stringify(overrides));
  } catch {
    // Storage may be unavailable (private mode/quota); live edits still work.
  }
}

export function hasLocalOverrides(): boolean {
  return readLocalDraft() !== null;
}

export function clearLocalOverrides(): void {
  try {
    localStorage.removeItem(OVERRIDES_STORAGE_KEY);
  } catch {
    // Ignore storage failures.
  }
}

/** Downloads the effective override patch as world_overrides.json. */
export function downloadOverridesFile(overrides: WorldOverrides): void {
  const blob = new Blob([`${JSON.stringify(overrides, null, 2)}\n`], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'world_overrides.json';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
