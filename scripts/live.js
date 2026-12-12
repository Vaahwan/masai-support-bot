const U = process.argv[2] || 'https://masai-support-bot.onrender.com';
const T = { advait: 'stu_c5641acbb19dab5107ae5b75', saanvi: 'stu_1a0b40b4b27c7afae9b3da25', kabeer: 'stu_7a986e742a1536020a04d292' };
const cases = JSON.parse(require('fs').readFileSync(process.argv[3] || 'scripts/cases.json', 'utf8'));
(async () => {
  for (const c of cases) {
    const t0 = Date.now();
    const r = await fetch(U + '/ask', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ student_token: T[c.who] || c.who, conversation_id: c.cid, message: c.q }) }).then(r => r.json()).catch(e => ({ reply: 'ERR ' + e.message, action: '?' }));
    console.log(`\n[${c.id}] ${c.who}: ${c.q}\n  expect: ${c.expect}\n  got: ${r.action} (${Date.now() - t0}ms)\n  reply: ${r.reply}` + (r.handoff_summary ? `\n  summary: ${r.handoff_summary}` : ''));
  }
})();
