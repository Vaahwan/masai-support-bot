require('dotenv').config();
const express = require('express');
const api = require('./apiClient');
const conv = require('./conversationStore');
const { build } = require('./contextBuilder');
const llm = require('./llm');
const { SYSTEM } = require('./prompt');

let lastLlmError = null;
const app = express();
app.use(express.json({ limit: '256kb' }));
app.get('/health', (req, res) => res.json({
  ok: true,
  config: { support_key_set: !!process.env.SUPPORT_API_KEY, openrouter_key_set: !!process.env.OPENROUTER_API_KEY, model: process.env.OPENROUTER_MODEL || null, provider: process.env.LLM_PROVIDER || 'openrouter', stub: process.env.LLM_STUB === '1' },
  last_llm_error: lastLlmError,
}));

// Diagnostic: lists Haiku model ids from OpenRouter's public catalogue (no secrets), so the exact slug can be copied.
app.get('/diag/models', async (req, res) => {
  try {
    const r = await fetch((process.env.OPENROUTER_BASE_URL || 'https://openrouter.ai/api/v1') + '/models', { signal: AbortSignal.timeout(15000) });
    const j = await r.json();
    res.json({ status: r.status, haiku: (j.data || []).map(m => m.id).filter(id => /haiku/i.test(id)) });
  } catch (e) { res.json({ error: String(e.message) }); }
});

const reply = (reply, action, handoff_summary = '') => ({ reply, action, handoff_summary: action === 'handoff' ? (handoff_summary || 'Staff review needed; see conversation.') : '' });

async function handle(body) {
  const token = body && typeof body.student_token === 'string' ? body.student_token.trim() : '';
  const message = body && typeof body.message === 'string' ? body.message.trim() : '';
  const cid = body && body.conversation_id != null ? String(body.conversation_id) : 'default';
  if (!token) return reply('I could not verify your student access, so I cannot look into your account. Please sign in again and retry.', 'handoff', 'Request arrived without a student token; could not identify the student.');
  if (!message) return reply('Hi! What would you like help with - fees, attendance, assignments, evaluations or your certificate?', 'clarify');

  let session;
  try { session = await api.getSession(token); }
  catch (e) {
    if (e instanceof api.ApiError && (e.status === 401 || e.status === 403 || e.status === 404))
      return reply('I could not verify your student access, so I cannot share any account details. Please sign in again, or contact the Student Experience team.', 'handoff', `Student token rejected by the support API (${e.status}). Identity could not be verified; no data was shared. Student message: "${message.slice(0, 200)}"`);
    throw e;
  }

  const c = conv.get(cid, token);
  const bundle = await api.loadStudentBundle(token, session);
  const system = SYSTEM + build(bundle, session);
  const msgs = [...c.messages, { role: 'user', content: message }];
  let out;
  try { out = await llm.ask(system, msgs); }
  catch (e) {
    console.error('LLM failure:', String(e.message).slice(0, 200)); lastLlmError = String(e.message).slice(0, 200);
    out = reply('Sorry, I am having trouble looking this up right now. I have passed your question to the team so they can help you directly.', 'handoff',
      `${session.name} (${session.roll_no}, ${bundle.batch.ok ? bundle.batch.data.name : 'batch ' + session.batch_id}) asked: "${message.slice(0, 300)}". The assistant could not generate an answer (technical error). Please respond manually.`);
  }
  if (out.action === 'handoff' && !out.handoff_summary)
    out.handoff_summary = `${session.name} (${session.roll_no}) asked: "${message.slice(0, 300)}". Needs staff review.`;
  if (out.action !== 'handoff') out.handoff_summary = '';
  conv.add(c, 'user', message);
  conv.add(c, 'assistant', out.reply);
  return out;
}

app.post('/ask', async (req, res) => {
  const t0 = Date.now();
  let out;
  try {
    out = await Promise.race([
      handle(req.body),
      new Promise(r => setTimeout(() => r(reply('Sorry, this is taking longer than expected. I have passed your question to the team and they will get back to you.', 'handoff', 'Assistant timed out while processing the request: "' + String((req.body && req.body.message) || '').slice(0, 300) + '". Please respond manually.')), 26000)),
    ]);
  } catch (e) {
    console.error('handler error:', e && e.message);
    out = reply('Sorry, something went wrong on my side. I have passed your question to the team and they will get back to you.', 'handoff', 'Internal error while handling the student request; please respond manually.');
  }
  console.log(`[${new Date().toISOString()}] ${(req.body && req.body.conversation_id) || '-'} ${out.action} ${Date.now() - t0}ms`);
  res.json(out);
});

app.listen(process.env.PORT || 3000, () => console.log('listening on', process.env.PORT || 3000));
