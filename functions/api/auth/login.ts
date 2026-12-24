import {
  createSessionToken,
  errorJson,
  hashPassword,
  json,
  publicUsername,
  readJson,
  sessionCookie,
  timingSafeEqual,
  type PagesFunction,
} from '../_lib';

interface LoginRow {
  id: string;
  username: string;
  password_hash: string;
  password_salt: string;
  save_data: string | null;
}

export const onRequestPost: PagesFunction = async ({ request, env }) => {
  if (!env.DB) return errorJson('Accounts are not configured on this deployment. Use Guest Mode.', 503);
  const body = await readJson(request);
  if (!body) return errorJson('Invalid request body.');

  const username = publicUsername(body.username);
  if (!username || typeof body.password !== 'string' || body.password.length === 0) {
    return errorJson('Enter your username and password.');
  }

  try {
    // One DB read: account row and its saved character joined together.
    const row = await env.DB.prepare(
      'SELECT u.id, u.username, u.password_hash, u.password_salt, s.save_data ' +
        'FROM users u LEFT JOIN player_saves s ON s.user_id = u.id WHERE u.username = ?',
    )
      .bind(username)
      .first<LoginRow>();

    if (!row) return errorJson('Incorrect username or password.', 401);
    const hash = await hashPassword(body.password, row.password_salt);
    if (!timingSafeEqual(hash, row.password_hash)) return errorJson('Incorrect username or password.', 401);

    let saveData: unknown = null;
    if (row.save_data) {
      try {
        saveData = JSON.parse(row.save_data);
      } catch {
        saveData = null;
      }
    }

    const token = await createSessionToken(env, row.id, row.username);
    return json(
      { ok: true, token, username: row.username, save_data: saveData, is_new: !saveData },
      200,
      new Headers({ 'Set-Cookie': sessionCookie(token) }),
    );
  } catch {
    return errorJson('Could not sign in. Try again.', 500);
  }
};
