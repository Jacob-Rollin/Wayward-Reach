import {
  createSessionToken,
  errorJson,
  hashPassword,
  json,
  publicUsername,
  randomHex,
  readJson,
  sessionCookie,
  validPassword,
  type PagesFunction,
} from '../_lib';

export const onRequestPost: PagesFunction = async ({ request, env }) => {
  if (!env.DB) return errorJson('Accounts are not configured on this deployment. Use Guest Mode.', 503);
  const body = await readJson(request);
  if (!body) return errorJson('Invalid request body.');

  const username = publicUsername(body.username);
  if (!username) return errorJson('Username must be 3-20 letters, numbers or underscores.');
  if (!validPassword(body.password)) return errorJson('Password must be 6-72 characters.');

  try {
    const existing = await env.DB.prepare('SELECT id FROM users WHERE username = ?').bind(username).first();
    if (existing) return errorJson('That username is already taken.', 409);

    const userId = crypto.randomUUID();
    const salt = randomHex(16);
    const hash = await hashPassword(body.password, salt);
    const now = Date.now();

    await env.DB.prepare(
      'INSERT INTO users (id, username, password_hash, password_salt, created_at) VALUES (?, ?, ?, ?, ?)',
    )
      .bind(userId, username, hash, salt, now)
      .run();

    const token = await createSessionToken(env, userId, username);
    return json(
      { ok: true, token, username, save_data: null, is_new: true },
      201,
      new Headers({ 'Set-Cookie': sessionCookie(token) }),
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (/unique/i.test(message)) return errorJson('That username is already taken.', 409);
    return errorJson('Could not create the account. Try again.', 500);
  }
};
