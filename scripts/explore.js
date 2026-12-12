require('dotenv').config();
const fs = require('fs');
const BASE = process.env.SUPPORT_API_BASE, KEY = process.env.SUPPORT_API_KEY;
const students = { advait: 'stu_c5641acbb19dab5107ae5b75', saanvi: 'stu_1a0b40b4b27c7afae9b3da25', kabeer: 'stu_7a986e742a1536020a04d292' };
async function get(path, tok) {
  const r = await fetch(BASE + path, { headers: { 'X-API-Key': KEY, 'X-Student-Token': tok } });
  let b; const t = await r.text(); try { b = JSON.parse(t); } catch { b = t; }
  return { status: r.status, body: b };
}
(async () => {
  fs.mkdirSync('scratch', { recursive: true });
  for (const [n, tok] of Object.entries(students)) {
    const out = {};
    out.session = await get('/session', tok);
    const sid = out.session.body.student_id, bid = out.session.body.batch_id;
    for (const p of ['', '/tickets', '/progress', '/exceptions', '/fees', '/submissions', '/attendance']) out['student' + p] = await get(`/students/${sid}${p}`, tok);
    for (const p of ['', '/announcements', '/assignments', '/lectures', '/policies']) out['batch' + p] = await get(`/batches/${bid}${p}`, tok);
    out.handbook = await get('/handbook', tok);
    out.students = await get('/students', tok);
    fs.writeFileSync(`scratch/${n}.json`, JSON.stringify(out, null, 2));
    console.log(n, Object.entries(out).map(([k, v]) => `${k}:${v.status}`).join(' '));
  }
})();
