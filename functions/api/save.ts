import {
  bearerToken,
  errorJson,
  json,
  readJson,
  verifySessionToken,
  type PagesFunction,
} from './_lib';

function objectOr<T>(value: unknown, fallback: T): unknown {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : fallback;
}

function cleanSave(raw: unknown): Record<string, unknown> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const value = raw as Record<string, unknown>;
  const required = ['appearance', 'skills', 'inventory', 'worn_equipment', 'bank', 'quests', 'last_safe_pos'];
  if (!required.every((key) => key in value)) return null;
  return {
    version: Number.isFinite(Number(value.version)) ? Number(value.version) : 1,
    appearance: objectOr(value.appearance, {}),
    skills: objectOr(value.skills, {}),
    gp: Math.max(0, Math.min(999999, Math.floor(Number(value.gp) || 0))),
    inventory: objectOr(value.inventory, {}),
    worn_equipment: objectOr(value.worn_equipment, {}),
    bank: objectOr(value.bank, {}),
    quests: objectOr(value.quests, {}),
    last_safe_pos: objectOr(value.last_safe_pos, { x: 0, z: 64 }),
    upgrades: objectOr(value.upgrades, undefined),
    counters: objectOr(value.counters, undefined),
    shortcut_unlocked: Boolean(value.shortcut_unlocked),
  };
}

export const onRequestPost: PagesFunction = async ({ request, env }) => {
  if (!env.DB) return errorJson('Saves are not configured on this deployment. Use Guest Mode.', 503);
  const token = bearerToken(request);
  if (!token) return errorJson('Not signed in.', 401);
  const session = await verifySessionToken(env, token);
  if (!session) return errorJson('Session expired. Sign in again.', 401);

  const body = await readJson(request);
  if (!body) return errorJson('Invalid request body.');
  const saveData = cleanSave(body.save_data);
  if (!saveData) return errorJson('Save data is missing required fields.');

  try {
    const now = Date.now();
    const serialized = JSON.stringify(saveData);
    // One DB write: insert or replace the player's save row.
    await env.DB.prepare(
      'INSERT INTO player_saves (user_id, save_data, updated_at) VALUES (?, ?, ?) ' +
        'ON CONFLICT(user_id) DO UPDATE SET save_data = excluded.save_data, updated_at = excluded.updated_at',
    )
      .bind(session.sub, serialized, now)
      .run();
    return json({ ok: true, updated_at: now, username: session.username });
  } catch {
    return errorJson('Could not save progress. Try again.', 500);
  }
};
