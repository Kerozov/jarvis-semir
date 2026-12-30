// „Обнови“ връща старата версия, ако новата не тръгне. Значи старата трябва да върви върху база, която новата вече е допълнила.
// Тук това се прави наистина: старата създава базата, новата я поема, после пак старата и пак новата, с редове във всяка таблица.
//   node test/nazad.mjs [commit или клон]   (без нищо: с версията при Семир и с последния commit)
import { spawn, spawnSync } from 'node:child_process'; import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'; import { DatabaseSync } from 'node:sqlite'; import { createHash } from 'node:crypto'; import { createServer } from 'node:net'; import { tmpdir } from 'node:os'; import { join, dirname } from 'node:path'; import { fileURLToPath } from 'node:url';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), T = mkdtempSync(join(tmpdir(), 'jnazad-')); let pass = 0, bad = 0, port = 22800;
const ok = (c, n, x = '') => { c ? pass++ : bad++; if (!c) console.log('✗ ПРОВАЛ ' + n + ' ' + JSON.stringify(x)?.slice(0, 900)); }, end = t => { if (t) { console.log('✗ ПРОВАЛ ' + t); bad++; } rmSync(T, { recursive: true, force: true }); console.log(`Връщане към старата версия: ${pass} от ${pass + bad} минаха`); process.exit(bad ? 1 : 0); };
const git = (...a) => spawnSync('git', a, { cwd: ROOT, maxBuffer: 1e8 }), sha = s => createHash('sha256').update(s).digest('hex'), now = Date.now();

const refs = process.argv[2] ? [process.argv[2]] : ['origin/gotovo', 'HEAD'], old = [];
for (const r of refs) {
  if (git('rev-parse', '-q', '--verify', r + '^{commit}').status) end(`Няма ${r}. Пусни: git fetch origin gotovo:refs/remotes/origin/gotovo`);
  const code = ['server', 'agent'].map(d => String(git('rev-parse', `${r}:${d}`).stdout)).join(); if (old.some(o => o.code === code)) continue;
  const dir = join(T, 'v' + old.length); mkdirSync(dir); const x = spawnSync('tar', ['-x', '-C', dir], { input: git('archive', r, 'server', 'agent').stdout }); if (x.status) end(`Не мога да разархивирам ${r}: ${x.stderr}`);
  old.push({ r, code, dir });
}
const nova = join(T, 'nova'); for (const d of ['server', 'agent']) cpSync(join(ROOT, d), join(nova, d), { recursive: true });

// Пуска версията върху базата, прави f през таблото и я спира. Часовникът ѝ бърза, за да минат и редовните ѝ проверки.
async function live(app, data, f = () => {}) {   // f = null: само тръгва и спира, още няма вход
  do port++; while (!await new Promise(r => { const s = createServer().once('error', () => r(false)).listen(port, '127.0.0.1', () => s.close(() => r(true))); }));   // може да върви и друг такъв тест
  const p = port, H = { cookie: 'jarvis=kuki', 'x-jarvis': '1', 'content-type': 'application/json' }, env = { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, JARVIS_DATA: data, PORT: String(p), TICK_MS: '40' };
  const c = spawn(process.execPath, ['--no-warnings', join(app, 'server/server.mjs')], { env, stdio: ['ignore', 'ignore', 'pipe', 'ipc'] }); let err = ''; c.stderr.on('data', x => err += x); const gone = new Promise(r => c.on('close', r));
  const up = await Promise.race([new Promise(r => c.on('message', m => m?.up && r(true))), gone.then(() => false), new Promise(r => setTimeout(r, 15e3, false))]); let s = null;
  const post = async (n, b) => { const r = await fetch(`http://127.0.0.1:${p}/api/${n}`, { method: 'POST', headers: H, body: JSON.stringify(b) }); return r.status; };
  if (up && f) try { s = { codes: await f(post) }; await new Promise(r => setTimeout(r, 250)); const r = await fetch(`http://127.0.0.1:${p}/api/events`, { headers: H }), rd = r.body.getReader(), d = new TextDecoder(); let t = ''; for (let x; !t.includes('\n\n') && !(x = await rd.read()).done;) t += d.decode(x.value, { stream: true }); await rd.cancel(); Object.assign(s, JSON.parse(t.slice(6, t.indexOf('\n\n')))); } catch (e) { err += e.stack; }
  c.kill(); await gone; return { up, s, err };
}
const open = (data, f) => { const d = new DatabaseSync(join(data, 'jarvis.db')); d.exec('PRAGMA busy_timeout=4000'); try { return f(d); } finally { d.close(); } };
const tables = d => d.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all().map(x => x.name), count = data => open(data, d => Object.fromEntries(tables(d).map(t => [t, d.prepare(`SELECT count(*) c FROM ${t}`).get().c])));
// Ред във всяка таблица, с всяко състояние, което версията познава. Таблица, добавена по-късно, се пълни сама според колоните си.
const ST = ['queue', 'run', 'wait', 'pause', 'done', 'error', 'off'];
function fill(data, k, fresh) {
  open(data, d => {
    const bot = d.prepare('SELECT id FROM bots LIMIT 1').get().id, st = fresh ? ST : ST.slice(0, 6), put = (t, o) => {
      const cols = d.prepare(`PRAGMA table_info(${t})`).all(), row = {};
      for (const c of cols) { if (c.name in o) row[c.name] = o[c.name]; else if (c.dflt_value === null && !(c.pk && /INT/.test(c.type))) row[c.name] = /INT/.test(c.type) ? now : `${k}-${c.name}`; else if (fresh && /INT/.test(c.type) && !c.pk) row[c.name] = 1; }
      const n = Object.keys(row); d.prepare(`INSERT INTO ${t}(${n}) VALUES(${n.map(() => '?')})`).run(...Object.values(row));
    };
    const own = {
      settings: [{ k: k + '-nov', v: '{"a":[1]}' }], sessions: [{ hash: k === 's' ? sha('kuki') : sha(k), exp: now + 9e8 }],
      devices: [{ kind: 'pro', info: '{"claude":"2.1","codex":"0.180"}', seen: now, roots: '["~/Documents"]', gone: 0 }], bots: [{ provider: 'claude', tier: 'normal', kind: 'pro', mgr: null, pos: 99 }],
      tasks: st.map((status, i) => ({ id: `${k}-t${i}`, status, bot, device: null, provider: i % 2 ? 'codex' : 'claude', tier: 'normal', steps: '[{"n":"Чета","s":"done"},{"n":"Пиша","s":"now"}]', run: status === 'run' ? sha(k + i) : '', parent: null, created: now, finished: status === 'done' ? now : null, files: '[{"id":"f","name":"а.pdf","mime":"application/pdf","size":1}]', sent: now, signal: now, not_before: 0, auto: '', chat: '', safe: 0, depth: 0 })),
      approvals: ['design', 'publish', 'reply', 'other'].map((kind, i) => ({ id: `${k}-a${i}`, task: `${k}-t2`, kind, status: ['open', 'approved', 'rejected', 'changes'][i], options: '[{"t":"А","d":"б"}]', files: '[]', tool: null, hash: null, patch: fresh ? '{"about":"x"}' : '', created: now, decided: null })),
      messages: ['', 'made', 'task', 'decided', ...(fresh ? ['remind', 'oncelate', 'limit', 'late', 'upd', 'health'] : [])].map((kind, i) => ({ id: null, who: i ? 'j' : 's', text: `Текст ${k} ${i}`, kind, data: kind === 'made' ? `{"tasks":["${k}-t4"]}` : '{}' })),
      rules: [{ type: 'auto', kind: 'design' }, { type: 'route' }].map((x, i) => ({ id: `${k}-r${i}`, ...x })), memory: [{ archived: 0 }], schedules: [{ day: 8, time: '09:00', bot, on_: 1, gone: 0, last: '' }], files: [{ task: `${k}-t4`, name: 'а.png', mime: 'image/png' }],
      chats: [{ src: 'wa', grp: 0, watch: 1, watched: now, last_in: now - 6e5, last_out: 0, recent: now, since: now - 6e5 }], chat_msgs: [{ chat: k + '-id', out: 0 }], autos: [{ trig: JSON.stringify(fresh ? { type: 'site_down' } : { type: 'chat_wait', min: 30, from: '00:00', to: '23:59' }), act: JSON.stringify({ type: 'task', bot, brief: 'х', next: [{ type: 'notify', text: 'y' }] }), on_: 1, gone: 0 }],
      limits: [{ provider: 'claude', until: now + 36e5, scope: '' }], once: [{ kind: 'say', status: 'open', at: now + 9e8, files: '[]' }], clients: [{ links: '[]', gone: 0 }], sites: [{ url: 'http://127.0.0.1:9/', on_: 0, gone: 0 }], tg_out: [{ body: '{}', next: now + 9e8 }], alerts: [{ data: '{}' }],
    };
    for (const t of tables(d)) { if (k === 'n' && t === 'limits') d.exec('DELETE FROM limits'); for (const o of own[t] || [{}]) put(t, o); }
  });
}
const calm = (n, x) => { ok(x.up && x.s, n + ': тръгва и таблото отговаря', x.err.slice(-700)); ok(!/Error|error/.test(x.err), n + ': върви без грешки', x.err.slice(-700)); }, less = (a, b) => Object.keys(a).filter(t => !(b[t] >= a[t]));

// Запис без имена на колоните спира да работи, щом следваща версия добави колона, а тогава тази вече не е годна за връщане.
for (const f of readdirSync(join(nova, 'server')).filter(f => f.endsWith('.mjs'))) ok(!/INSERT( OR \w+)? INTO \w+ (VALUES|SELECT)/i.test(readFileSync(join(nova, 'server', f), 'utf8')), `${f}: всеки INSERT казва колоните си`);

for (const { r, dir } of old) try {
  const data = join(T, 'data' + port); let was;
  ok((await live(dir, data, null)).up, `${r} тръгва на празно`); fill(data, 's', false); open(data, d => d.prepare("INSERT OR REPLACE INTO settings(k,v) VALUES('hold','true')").run()); was = count(data);
  let x = await live(nova, data, async p => [await p('mem_add', { text: 'Новата помни' }), await p('rule_add', { type: 'route', text: 'Ново правило' })]); calm(`новата след ${r}`, x); ok(x.s?.codes.every(c => c === 200), 'новата записва', x.s?.codes); ok(!less(was, count(data)).length, 'новата не губи нищо', less(was, count(data)));
  fill(data, 'n', true); was = count(data);
  x = await live(dir, data, async p => [await p('mem_add', { text: 'Старата помни' }), await p('rule_add', { type: 'route', text: 'Старо правило' }), await p('say', { text: 'Здравей' }), await p('week_toggle', { id: 's-id' })]); calm(`${r} след новата`, x); ok(x.s?.codes.every(c => c === 200), 'старата записва', x.s?.codes); ok(x.s?.mem.some(m => /Новата помни/.test(m.t || m.text)), 'и вижда записаното от новата', x.s?.mem); ok(!less(was, count(data)).length, 'старата не губи нищо', less(was, count(data)));
  x = await live(nova, data); calm(`пак новата след ${r}`, x); ok(x.s?.mem.some(m => /Старата помни/.test(m.t || m.text)), 'всичко е на мястото си', x.s?.mem);
} catch (e) { ok(false, `${r}: ${e.message}`, e.stack); }
end();
