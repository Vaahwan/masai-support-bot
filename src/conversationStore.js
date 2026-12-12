// In-memory conversation history, bound to the student token that opened it.
const store = new Map();
const MAX_TURNS = 12, TTL_MS = 6 * 3600 * 1000;

function get(conversationId, token) {
  const c = store.get(conversationId);
  if (c && c.token === token && c.exp > Date.now()) return c;
  const fresh = { token, messages: [], exp: Date.now() + TTL_MS };
  store.set(conversationId, fresh);   // new conversation, or token mismatch -> start fresh
  return fresh;
}
function add(conv, role, content) {
  conv.messages.push({ role, content });
  if (conv.messages.length > MAX_TURNS * 2) conv.messages.splice(0, conv.messages.length - MAX_TURNS * 2);
  conv.exp = Date.now() + TTL_MS;
}
setInterval(() => { for (const [k, v] of store) if (v.exp < Date.now()) store.delete(k); }, 600000).unref();
module.exports = { get, add };
