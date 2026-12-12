// Wrapper around the Masai Student Support API (read-only).
const BASE = () => process.env.SUPPORT_API_BASE || 'https://fde.iasam.dev/v1';
const KEY = () => process.env.SUPPORT_API_KEY;

class ApiError extends Error {
  constructor(status, body) { super(`API ${status}`); this.status = status; this.body = body; }
}

async function rawGet(path, token, timeoutMs = 8000) {
  const r = await fetch(BASE() + path, {
    headers: { 'X-API-Key': KEY(), 'X-Student-Token': token },
    signal: AbortSignal.timeout(timeoutMs),
  });
  const text = await r.text();
  let body; try { body = JSON.parse(text); } catch { body = text; }
  if (!r.ok) throw new ApiError(r.status, body);
  return body;
}

// GET with one retry on 5xx / network errors.
async function get(path, token, tries = 2) {
  let last;
  for (let i = 0; i < tries; i++) {
    try { return await rawGet(path, token); }
    catch (e) { last = e; if (e instanceof ApiError && e.status < 500) throw e; }
  }
  throw last;
}

// Follows page / has_more pagination and returns all rows.
async function getAll(path, token) {
  let page = 1, rows = [];
  for (;;) {
    const sep = path.includes('?') ? '&' : '?';
    const body = await get(`${path}${sep}page=${page}`, token);
    rows = rows.concat(body.data || []);
    if (!body.has_more || page >= 30) return rows;
    page++;
  }
}

// Small TTL cache for batch-level and handbook data (shared by all students in a batch).
const cache = new Map();
async function cached(key, ttlMs, fn) {
  const hit = cache.get(key);
  if (hit && hit.exp > Date.now()) return hit.val;
  const val = await fn();
  cache.set(key, { val, exp: Date.now() + ttlMs });
  return val;
}

async function safe(fn) { try { return { ok: true, data: await fn() }; } catch (e) { return { ok: false, error: e.status || String(e.message) }; } }

async function getSession(token) { return get('/session', token); }

async function loadStudentBundle(token, session) {
  const sid = session.student_id, bid = session.batch_id;
  const [student, tickets, progress, exceptions, fees, submissions, attendance, batch, announcements, assignments, lectures, policies, handbook] =
    await Promise.all([
      safe(() => get(`/students/${sid}`, token)),
      safe(() => getAll(`/students/${sid}/tickets`, token)),
      safe(() => getAll(`/students/${sid}/progress`, token)),
      safe(() => getAll(`/students/${sid}/exceptions`, token)),
      safe(() => get(`/students/${sid}/fees`, token, 3)),
      safe(() => getAll(`/students/${sid}/submissions`, token)),
      safe(() => getAll(`/students/${sid}/attendance`, token)),
      safe(() => cached(`b${bid}`, 300000, () => get(`/batches/${bid}`, token))),
      safe(() => cached(`a${bid}`, 60000, () => getAll(`/batches/${bid}/announcements`, token))),
      safe(() => cached(`as${bid}`, 300000, () => getAll(`/batches/${bid}/assignments`, token))),
      safe(() => cached(`l${bid}`, 300000, () => getAll(`/batches/${bid}/lectures`, token))),
      safe(() => cached(`p${bid}`, 300000, () => getAll(`/batches/${bid}/policies`, token))),
      safe(() => cached('handbook', 3600000, () => loadHandbook(token))),
    ]);
  return { student, tickets, progress, exceptions, fees, submissions, attendance, batch, announcements, assignments, lectures, policies, handbook };
}

async function loadHandbook(token) {
  const idx = await get('/handbook', token);
  const pages = await Promise.all((idx.data || []).map(p => get(`/handbook/${p.slug}`, token).catch(() => null)));
  return pages.filter(Boolean);
}

module.exports = { getSession, loadStudentBundle, ApiError };
