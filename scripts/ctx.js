require('dotenv').config();
const api = require('../src/apiClient'), { build } = require('../src/contextBuilder');
(async () => { const tok = process.argv[2]; const s = await api.getSession(tok); const b = await api.loadStudentBundle(tok, s); console.log(build(b, s)); })();
