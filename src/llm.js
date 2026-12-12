// OpenRouter chat-completions client (Haiku 5.5 only).
const ALLOWED = ['answered', 'clarify', 'handoff'];

async function callModel(system, messages) {
  // LLM_PROVIDER=openai is for LOCAL DEV TESTING ONLY. The submitted bot must run with LLM_PROVIDER=openrouter (Haiku 5.5).
  const dev = process.env.LLM_PROVIDER === 'openai';
  const base = dev ? 'https://api.openai.com/v1' : (process.env.OPENROUTER_BASE_URL || 'https://openrouter.ai/api/v1');
  const key = dev ? process.env.OPENAI_API_KEY : process.env.OPENROUTER_API_KEY;
  const model = dev ? process.env.OPENAI_MODEL : process.env.OPENROUTER_MODEL;
  if (process.env.LLM_STUB === '1' || !key || !model) {
    return JSON.stringify({ reply: '[stub] LLM not configured.', action: 'handoff', handoff_summary: 'Stub mode: model not configured.' });
  }
  const r = await fetch(base + '/chat/completions', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      ...(dev ? { max_completion_tokens: 1500 } : { temperature: 0.2, max_tokens: 2000 }),
      response_format: { type: 'json_object' },
      messages: [{ role: 'system', content: system }, ...messages],
    }),
    signal: AbortSignal.timeout(Number(process.env.LLM_TIMEOUT_MS) || 20000),
  });
  if (!r.ok) throw new Error('OpenRouter ' + r.status + ' ' + (await r.text()).slice(0, 300));
  const j = await r.json();
  return j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
}

function parse(text) {
  if (!text) return null;
  let t = String(text).trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  try { return JSON.parse(t); } catch { /* try to extract the object */ }
  const m = t.match(/\{[\s\S]*\}/);
  if (m) { try { return JSON.parse(m[0]); } catch { /* fallthrough */ } }
  return null;
}

// Returns a validated {reply, action, handoff_summary}. Throws if the model fails twice.
// Last resort: pull fields out of malformed / truncated JSON text.
function salvage(text) {
  if (!text) return null;
  const grab = k => { const m = String(text).match(new RegExp('"' + k + '"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)', 's')); if (!m) return null; try { return JSON.parse('"' + m[1] + '"'); } catch { return m[1].replace(/\\n/g, ' '); } };
  const reply = grab('reply'); if (!reply) return null;
  return { reply, action: grab('action') || 'answered', handoff_summary: grab('handoff_summary') || '' };
}

async function ask(system, messages) {
  let last;
  for (let i = 0; i < 3; i++) {
    try {
      const raw = await callModel(system, i === 0 ? messages : [...messages, { role: 'user', content: '(System reminder: reply with ONE complete, valid JSON object only, keep "reply" under 120 words.)' }]);
      const o = parse(raw) || (i === 2 ? salvage(raw) : null);
      if (o && typeof o.reply === 'string' && o.reply.trim()) {
        let action = String(o.action || '').toLowerCase().trim();
        if (!ALLOWED.includes(action)) action = 'answered';
        return { reply: o.reply.trim(), action, handoff_summary: typeof o.handoff_summary === 'string' ? o.handoff_summary.trim() : '' };
      }
      last = new Error('bad model output: ' + String(raw).slice(0, 160).replace(/\s+/g, ' '));
    } catch (e) { last = e; }
  }
  throw last;
}
module.exports = { ask };
