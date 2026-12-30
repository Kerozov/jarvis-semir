// Сървърът на Jarvis. Пуска се с: node server.mjs   (нужен е само Node 22.13 или по-нов)
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, createReadStream, createWriteStream, existsSync, statSync, readdirSync, rmSync, chmodSync } from 'node:fs';
import { join, dirname, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomInt, randomBytes } from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import { Transform } from 'node:stream';
import { openDb, id } from './db.mjs';
import { makeAuth, sha } from './auth.mjs';
import { makeCore } from './core.mjs';
import { makeUpdater, RESTART } from './update.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const DATA = resolve(process.env.JARVIS_DATA || join(HERE, '..', 'data'));
const PORT = Number(process.env.PORT || 8787), HOST = process.env.HOST || '127.0.0.1';
const PROXY = process.env.TRUST_PROXY === '1', PUBLIC = (process.env.PUBLIC_URL || '').replace(/\/$/, '');
const TG = process.env.TELEGRAM_API || 'https://api.telegram.org', EL = process.env.ELEVEN_API || 'https://api.elevenlabs.io';
const db = openDb(DATA);
try { chmodSync(DATA, 0o700); } catch { /* Windows */ }

if (process.argv[2] === 'reset-login') {
  db.run("DELETE FROM settings WHERE k IN('auth','auth_new','setup_code','totp_last')"); db.run('DELETE FROM sessions'); makeAuth(db, DATA);
  console.log('Входът е нулиран. Новият код за настройване:', db.cfg('setup_code'), '\nРестартирай сървъра и отвори таблото.'); process.exit(0);
}

const auth = makeAuth(db, DATA);
const AGENT = join(HERE, '..', 'agent', 'agent.mjs'), agentCode = readFileSync(AGENT), agentVer = sha(agentCode).slice(0, 16), VERSION = process.env.JARVIS_VERSION || '';

/* ---------- известяване на екрана и компютрите ---------- */
const screens = new Set(), polls = new Map(); let dirty = null;
function changed() {
  if (!dirty) dirty = setTimeout(() => { dirty = null; if (screens.size) { const s = `data: ${JSON.stringify(snap())}\n\n`; for (const r of screens) r.write(s); } for (const w of polls.values()) w(); }, 120);
}
async function tg(method, body, ms = 10e3) {
  const t = db.cfg('tg'); if (!t) return null;
  const r = await fetch(`${TG}/bot${t.token}/${method}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(ms) });
  return r.json();
}
function notify(text) { const t = db.cfg('tg'); if (t?.chat) tg('sendMessage', { chat_id: t.chat, text: text + (PUBLIC ? `\n${PUBLIC}` : '') }).catch(e => console.error('Telegram:', e.message)); }
const core = makeCore(db, { changed, notify, tz: process.env.JARVIS_TZ || 'Europe/Sofia' });

const snap = () => ({ ...core.state(), upd: upd.view(), ver: VERSION || agentVer });

// Telegram: първо свързване с код, после Семир може да пише на Jarvis и оттам. Рисковите решения остават само в таблото.
let tgOff = 0, tgBusy = false, tgTalk = 0, tgSaid = 0;
async function tgPull() {
  const t = db.cfg('tg'); if (!t || tgBusy) return; tgBusy = true;
  try {
    const r = await tg('getUpdates', { offset: tgOff, timeout: 0, allowed_updates: ['message'] });
    for (const u of r?.result || []) {
      tgOff = u.update_id + 1; const m = u.message, text = String(m?.text || ''); if (m?.chat?.type !== 'private') continue;
      const now = db.cfg('tg');
      if (!now.chat) { if (text.includes(now.code)) { db.set('tg', { ...now, chat: m.chat.id }); notify('Свързано. Пиша ти, когато нещо чака теб, е готово или е спряло. Можеш и ти да ми пишеш тук.'); changed(); } continue; }
      if (m.chat.id !== now.chat || !text || Date.now() / 1000 - m.date > 600) continue;   // чужди и стари съобщения се прескачат
      tgSaid = db.get('SELECT max(id) i FROM messages').i || 0; tgTalk = Date.now(); core.hear(text.slice(0, 4000));
    }
    if (tgTalk && Date.now() - tgTalk < 5 * 60e3) for (const m of db.all("SELECT * FROM messages WHERE id>? AND who='j' AND kind NOT IN('task','decided') ORDER BY id", tgSaid)) { tgSaid = m.id; if (m.text) await tg('sendMessage', { chat_id: db.cfg('tg').chat, text: m.text.slice(0, 3500) }); }
  } catch (e) { console.error('Telegram:', e.message); } finally { tgBusy = false; }
}

/* ---------- нощно копие ---------- */
function backup() {
  const day = core.local().date, f = join(DATA, 'backups', `jarvis-${day}.db`);
  if (!existsSync(f)) db.raw.exec(`VACUUM INTO '${f.replaceAll("'", "''")}'`);
  try { chmodSync(f, 0o600); } catch { /* Windows */ }
  db.set('backup_last', day);
  for (const old of readdirSync(join(DATA, 'backups')).filter(x => /^jarvis-\d{4}-\d\d-\d\d\.db$/.test(x)).sort().slice(0, -14)) rmSync(join(DATA, 'backups', old));
}
/* ---------- обновяване ---------- */
const upd = makeUpdater({ db, data: DATA, app: join(HERE, '..'), version: VERSION, changed, tell: t => { core.say(t, '', { safe: 1 }); notify(t); },
  backup: name => { const f = join(DATA, 'backups', `${name}.db`); rmSync(f, { force: true }); db.raw.exec(`VACUUM INTO '${f.replaceAll("'", "''")}'`); try { chmodSync(f, 0o600); } catch { /* Windows */ }
    const l = readdirSync(join(DATA, 'backups')).filter(x => /^predi-[0-9a-f]{7}\.db$/.test(x)).map(x => [statSync(join(DATA, 'backups', x)).mtimeMs, x]).sort((a, b) => a[0] - b[0]).slice(0, -3); for (const [, x] of l) rmSync(join(DATA, 'backups', x)); },
  stop: () => { server.close(); server.closeAllConnections(); db.raw.close(); process.exit(RESTART); } });
if (process.env.JARVIS_KEEPER === '1') { process.on('message', m => { if (m?.good) upd.after(); }); setTimeout(() => upd.after(), 1500).unref(); const t = () => upd.check({ quiet: true }); setTimeout(t, 60e3).unref(); setInterval(t, 30 * 60e3).unref(); }
const seenOn = new Map();
setInterval(() => {
  try {
    const n = core.tick(); if (n.time >= '03:00' && db.cfg('backup_last') !== n.date) backup();
    for (const d of core.devices()) { const on = core.online(d); if (seenOn.has(d.id) && seenOn.get(d.id) !== on) changed(); seenOn.set(d.id, on); }
    for (const [c, p] of codes) if (p.exp < Date.now()) codes.delete(c);
    tgPull();
  } catch (e) { console.error(e); }
}, Number(process.env.TICK_MS || 5000)).unref?.();

/* ---------- http ---------- */
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const FMIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', mp3: 'audio/mpeg', pdf: 'application/pdf', html: 'text/html; charset=utf-8', htm: 'text/html; charset=utf-8', md: 'text/plain; charset=utf-8', txt: 'text/plain; charset=utf-8', csv: 'text/plain; charset=utf-8', json: 'text/plain; charset=utf-8' };
const codes = new Map();
class Stop extends Error { constructor(code, msg) { super(msg); this.code = code; } }
const send = (res, code, o, h = {}) => { const b = typeof o === 'string' || Buffer.isBuffer(o) ? o : JSON.stringify(o); res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...h }); res.end(b); };
async function body(req, max = 1e6) {
  const c = []; let n = 0; for await (const x of req) { n += x.length; if (n > max) throw new Stop(413, 'Твърде голямо.'); c.push(x); }
  try { const o = JSON.parse(Buffer.concat(c).toString() || '{}'); if (o && typeof o === 'object') return o; } catch { /* долу */ } throw new Stop(400, 'Невалидна заявка.');
}
const cookie = req => /(?:^|;\s*)jarvis=([\w-]+)/.exec(req.headers.cookie || '')?.[1];
const bearer = req => /^Bearer (\S+)$/.exec(req.headers.authorization || '')?.[1] || '';
const ipOf = req => (PROXY && String(req.headers['x-forwarded-for'] || '').split(',').pop().trim()) || req.socket.remoteAddress;
const base = req => PUBLIC || `http://${req.headers.host}`;
const secure = req => PUBLIC.startsWith('https') || (PROXY && req.headers['x-forwarded-proto'] === 'https');
const setCookie = (req, t, age = 30 * 86400) => ({ 'set-cookie': `jarvis=${t}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${age}${secure(req) ? '; Secure' : ''}` });
const str = (v, n = 200) => String(v ?? '').trim().slice(0, n);

// Действията от екрана. Връщат текст с грешка или нищо.
const API = {
  say: b => core.hear(str(b.text, 8000)),
  decide: b => core.decide(b.id, b.how, str(b.answer, 4000), { rule: b.rule === true }),
  unlater: b => { db.run("UPDATE approvals SET later=0 WHERE id=? AND status='open'", str(b.id)); changed(); },
  hold: b => core.setHold(!!b.on),
  pause: b => { const t = core.task(b.id); return t && core.pause(t) ? '' : 'Тази задача не върви.'; },
  resume: b => { const t = core.task(b.id); return t && core.resume(t) ? '' : 'Тази задача не е спряна.'; },
  move: b => { const t = core.task(b.id); return t ? core.move(t, b.device) : 'Няма такава задача.'; },
  rule_toggle: b => { db.run('UPDATE rules SET on_=1-on_ WHERE id=?', str(b.id)); changed(); },
  rule_add: b => { if (b.type === 'auto') return core.addAuto(b.kind, str(b.client, 60)); if (!str(b.text)) return 'Напиши правилото.'; db.insert('rules', { id: id(), type: 'route', text: str(b.text) }); changed(); },
  mem_add: b => core.remember(b.text, str(b.client, 60)) ? '' : 'Това вече го има.',
  mem_archive: b => { db.run('UPDATE memory SET archived=1 WHERE id=?', str(b.id)); changed(); },
  week_toggle: b => { const n = core.local(), s = db.get('SELECT * FROM schedules WHERE id=?', str(b.id)); if (s) db.update('schedules', s.id, { on_: 1 - s.on_, last: n.time >= s.time ? n.date : s.last }); changed(); },
  week_add: b => core.addSchedule(b),
  week_archive: b => { db.run('UPDATE schedules SET gone=1,on_=0 WHERE id=?', str(b.id)); changed(); },
  bot_save: b => {
    if (!core.bot(b.id)) return 'Няма такъв бот.'; if (!str(b.instr)) return 'Инструкциите не може да са празни.';
    const old = core.bot(b.id), provider = ['claude', 'codex'].includes(b.provider) ? b.provider : old.provider;
    // Смени ли се ИИ-то, точният модел на стария вече не важи.
    db.update('bots', b.id, { instr: str(b.instr, 20000), tier: ['light', 'normal', 'strong'].includes(b.tier) ? b.tier : old.tier, provider, model: provider === old.provider ? old.model : '', kind: ['pro', 'win', 'air'].includes(b.kind) ? b.kind : old.kind }); changed();
  },
  models_set: b => core.setModel(str(b.key, 20), b.model), model_add: b => core.addModel(str(b.p, 10), b.id, str(b.n, 40)), model_drop: b => core.dropModel(str(b.p, 10), str(b.id, 60)),
  bot_model: b => core.botModel(str(b.id), b), task_model: b => core.taskModel(str(b.id), b),
  bot_add: b => { if (!str(b.n) || !str(b.instr)) return 'Дай му име и инструкции.'; db.insert('bots', { id: 'b' + id(4), n: str(b.n, 40), d: str(b.d || b.instr, 90), provider: 'claude', tier: 'normal', kind: 'pro', grp: 'Други', instr: str(b.instr, 20000), pos: Date.now() / 1000 | 0 }); changed(); },
  mgr_add: b => {
    const n = str(b.n, 24), kids = (Array.isArray(b.kids) ? b.kids : []).filter(k => core.bot(k));
    if (!n) return 'Дай му име.'; if (!kids.length) return 'Избери поне един бот.';
    if (db.all('SELECT n FROM managers WHERE gone=0').some(m => m.n.toLowerCase() === n.toLowerCase())) return 'Вече имаш мениджър с това име.';
    const m = 'm' + id(4); db.insert('managers', { id: m, n, instr: str(b.instr, 20000), file: str(b.file, 120) }); for (const k of kids) db.update('bots', k, { mgr: m });
    db.run('UPDATE managers SET gone=1 WHERE id NOT IN(SELECT mgr FROM bots WHERE mgr IS NOT NULL)'); core.say(`${n} вече е мениджър и води ${kids.length === 1 ? 'един бот' : kids.length + ' бота'}. Ти пак говориш само с мен.`);
  },
  mgr_off: b => { db.run('UPDATE bots SET mgr=NULL WHERE mgr=?', str(b.id)); db.run('UPDATE managers SET gone=1 WHERE id=?', str(b.id)); changed(); },
  device_save: b => {
    const roots = (Array.isArray(b.roots) ? b.roots : []).map(r => str(r, 400)).filter(Boolean).slice(0, 10);
    if (roots.some(r => !/^(\/|~\/|[a-z]:[\\/])/i.test(r) || /^(\/|~\/|[a-z]:[\\/])$/i.test(r))) return 'Напиши пълен път до конкретна папка, например ~/Documents/Jarvis.';
    db.update('devices', str(b.id), { slots: Math.min(4, Math.max(1, Number(b.slots) | 0)), browser: b.browser ? 1 : 0, roots: JSON.stringify(roots) }); changed();
  },
  digest: b => { db.set('digest', !!b.on); changed(); },
  feed: b => core.flows.setFeed(str(b.src), b.dev && core.devices().some(d => d.id === b.dev) ? b.dev : ''),
  chat_set: b => core.flows.setChat(str(b.id), { watch: typeof b.watch === 'boolean' ? b.watch : undefined, client: b.client === undefined ? undefined : str(b.client, 60) }),
  chat_done: b => core.flows.answered(str(b.id)),
  chat_reply: b => core.flows.chatTask(str(b.id), 'Подготви кратък и учтив отговор на последното, което пише човекът. ' + (str(b.note, 1000) ? `Семир иска да се каже: ${str(b.note, 1000)}. ` : '') + 'Ако ти липсва факт, не го измисляй, а напиши какво трябва да се провери. Покажи отговора с ask (kind: reply), като в body сложиш само текста за пращане.') ? '' : 'Този чат не се следи.',
  auto_save: b => core.flows.saveAuto(b), auto_toggle: b => core.flows.toggle(str(b.id)), auto_drop: b => core.flows.drop(str(b.id)), auto_test: b => core.flows.test(str(b.id)),
  auto_ready: b => { const r = core.flows.ready(Number(b.i)); return r ? core.flows.saveAuto(r) : 'Няма такава.'; },
  update: () => upd.go(), update_check: () => upd.check(), update_key: b => upd.saveKey(str(b.key, 300)),
  device_off: b => { db.run('UPDATE devices SET gone=1,token=? WHERE id=?', 'x' + id(16), str(b.id)); changed(); },
  eleven: b => { if (!str(b.key)) { db.run("DELETE FROM settings WHERE k='eleven'"); return changed(); } if (!/^\w{10,40}$/.test(str(b.voice))) return 'Липсва Voice ID.'; db.set('eleven', { key: str(b.key), voice: str(b.voice) }); changed(); },
  telegram: b => { const token = str(b.token); if (!token) { db.run("DELETE FROM settings WHERE k='tg'"); return changed(); } if (!/^\d+:[\w-]{30,}$/.test(token)) return 'Това не прилича на код от BotFather.'; db.set('tg', { token, code: String(randomInt(1e5, 1e6)) }); tgOff = 0; changed(); },
};

async function route(req, res) {
  const u = new URL(req.url, 'http://x'), p = u.pathname, ip = ipOf(req), post = req.method === 'POST';
  res.setHeader('x-content-type-options', 'nosniff'); res.setHeader('referrer-policy', 'no-referrer'); res.setHeader('x-frame-options', 'SAMEORIGIN');
  if (secure(req)) res.setHeader('strict-transport-security', 'max-age=31536000');

  /* компютрите */
  if (p === '/agent/pair' && post) {
    if (auth.blocked(ip)) throw new Stop(429, 'Твърде много опити. Изчакай 15 минути.');
    const b = await body(req), c = codes.get(str(b.code).toUpperCase());
    if (!c || c.exp < Date.now()) { auth.fail(ip); throw new Stop(403, 'Кодът е изтекъл. Вземи нов от таблото.'); }
    codes.delete(str(b.code).toUpperCase());
    const token = randomBytes(32).toString('base64url'), names = { pro: 'MacBook Pro', win: 'Настолен', air: 'MacBook Air' }, old = db.get('SELECT * FROM devices WHERE kind=? AND gone=0', c.kind);
    // Нова инсталация на същия компютър запазва задачите и настройките му.
    if (old) db.update('devices', old.id, { token: sha(token), seen: Date.now() });
    else db.insert('devices', { id: id(6), name: names[c.kind], kind: c.kind, token: sha(token), seen: Date.now() });
    core.say(`${names[c.kind]} е свързан.`); return send(res, 200, { token, name: names[c.kind] });
  }
  if (p === '/agent/install.sh' || p === '/agent/install.ps1') {
    const f = join(HERE, '..', 'agent', p.slice(7)); return send(res, 200, readFileSync(f, 'utf8').replaceAll('__URL__', base(req)), { 'content-type': 'text/plain; charset=utf-8' });
  }
  if (p === '/agent/agent.mjs') return send(res, 200, agentCode, { 'content-type': 'text/javascript; charset=utf-8' });
  if (p.startsWith('/agent/')) {
    const d = db.get('SELECT * FROM devices WHERE token=? AND gone=0', sha(bearer(req))); if (!d) throw new Stop(401, 'Този компютър не е свързан.');
    if (p === '/agent/backup') { const f = join(DATA, 'backups', `jarvis-${db.cfg('backup_last')}.db`); if (!existsSync(f)) throw new Stop(404, 'Няма копие.'); res.writeHead(200, { 'content-type': 'application/octet-stream' }); return pipeline(createReadStream(f), res); }
    if (!post) throw new Stop(405, 'POST');
    const b = await body(req, 5e6);
    if (p === '/agent/poll') {
      const was = core.online(d), info = JSON.stringify({ claude: str(b.info?.claude, 40), codex: str(b.info?.codex, 40), os: str(b.info?.os, 40) });
      db.update('devices', d.id, { seen: Date.now(), info }); if (!was || info !== d.info) changed();
      const running = (Array.isArray(b.running) ? b.running : []).map(String).slice(0, 20);
      const look = () => {
        const now = db.get('SELECT * FROM devices WHERE id=? AND gone=0', d.id); if (!now) return [];
        if (b.ver !== agentVer) { if (!running.length && !b.chats) return [{ type: 'update', ver: agentVer }]; return core.dispatch({ ...now, slots: 0 }, running); }
        const jobs = core.dispatch(now, running); if (!b.chats) { const c = core.brainFor(now); if (c) jobs.push(c); }
        return jobs;
      };
      let jobs = look(); const end = Date.now() + Math.min(25e3, Number(b.wait ?? 25e3));
      let gone = false; res.on('close', () => { gone = true; polls.get(d.id)?.(); });
      const me = {}; polls.get(d.id)?.();
      const reads = () => JSON.stringify(core.flows.wants(d).map(f => [f.src, Object.keys(f.watch)])), had = JSON.stringify(b.feeds ?? []);
      while (!jobs.length && !gone && Date.now() < end && reads() === had) {
        await new Promise(r => { const t = setTimeout(r, Math.min(2000, end - Date.now())); me.wake = () => { clearTimeout(t); r(); }; polls.set(d.id, me.wake); });
        if (polls.get(d.id) !== me.wake) break;   // има по-нова заявка от същия компютър
        if (!gone) jobs = look();
      }
      if (polls.get(d.id) === me.wake) polls.delete(d.id);
      if (!gone) db.update('devices', d.id, { seen: Date.now() });
      return send(res, 200, { jobs, ver: agentVer, feeds: core.flows.wants(d), backup: db.cfg('backup_last', '') });
    }
    if (p === '/agent/event') { core.event(d, b); return send(res, 200, {}); }
    if (p === '/agent/chats') { core.flows.ingest(d, b); return send(res, 200, { feeds: core.flows.wants(d) }); }
    if (p === '/agent/chat') { core.brainDone(d, b); return send(res, 200, {}); }
    throw new Stop(404, 'Няма такова нещо.');
  }
  if (p.startsWith('/run/')) {
    const t = core.byRun(bearer(req)); if (!t || !post) throw new Stop(401, 'Тази задача вече не е активна.');
    if (p === '/run/tool') { const b = await body(req); return send(res, 200, { text: core.tool(t, str(b.name), b.args) }); }
    if (p === '/run/guard') return send(res, 200, core.guard(t, await body(req)));
    if (p === '/run/file') {
      const name = str(u.searchParams.get('name'), 160).replace(/[\\/\0-\x1f]/g, '_') || 'файл', f = id(12), path = join(DATA, 'files', f); let n = 0;
      if (db.get('SELECT count(*) c FROM files WHERE task=?', t.id).c >= 80) throw new Stop(413, 'Твърде много файлове за една задача.');
      try { await pipeline(req, new Transform({ transform(c, _, cb) { n += c.length; cb(n > 60e6 ? new Stop(413, 'Файлът е над 60 MB. Дай пътя му в текста.') : null, c); } }), createWriteStream(path, { mode: 0o600 })); }
      catch (e) { rmSync(path, { force: true }); throw e; }
      db.insert('files', { id: f, task: t.id, name, mime: FMIME[extname(name).slice(1).toLowerCase()] || 'application/octet-stream', size: n, at: Date.now() }); return send(res, 200, { id: f });
    }
    throw new Stop(404, 'Няма такова нещо.');
  }

  /* сигнали от други програми: тайният адрес пуска само своята автоматизация */
  if (p.startsWith('/in/')) {
    if (!post) throw new Stop(405, 'POST'); if (auth.blocked(ip)) throw new Stop(429, 'Твърде много опити.');
    const c = []; let n = 0; for await (const x of req) { n += x.length; if (n > 64e3) throw new Stop(413, 'Твърде голямо.'); c.push(x); }
    if (!core.flows.hook(p.slice(4), Buffer.concat(c).toString('utf8'))) { auth.fail(ip); throw new Stop(404, 'Няма такъв адрес.'); }
    return send(res, 200, { ok: true });
  }

  /* екранът */
  if (p.startsWith('/api/')) {
    if (post && (req.headers['x-jarvis'] !== '1' || (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host))) throw new Stop(403, 'Отказано.');
    if (p === '/api/hello') return send(res, 200, { ready: auth.ready(), in: auth.valid(cookie(req)) });
    if (['/api/setup', '/api/confirm', '/api/login'].includes(p) && post) {
      if (auth.blocked(ip)) throw new Stop(429, 'Твърде много опити. Изчакай 15 минути.');
      const b = await body(req, 5000), r = p === '/api/setup' ? auth.start(ip, b.code, b.pw) : p === '/api/confirm' ? auth.confirm(ip, b.code, b.totp) : auth.login(ip, b.pw, b.totp);
      if (r.e) throw new Stop(400, r.e); return r.token ? send(res, 200, {}, setCookie(req, r.token)) : send(res, 200, r);
    }
    if (!auth.valid(cookie(req))) throw new Stop(401, 'Влез отново.');
    if (p === '/api/logout' && post) { auth.logout(cookie(req)); return send(res, 200, {}, setCookie(req, '', 0)); }
    if (p === '/api/events') {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', 'x-accel-buffering': 'no' }); res.write(`data: ${JSON.stringify(snap())}\n\n`); screens.add(res);
      const t = setInterval(() => auth.valid(cookie(req)) ? res.write(': \n\n') : res.end(), 20e3); return void req.on('close', () => { clearInterval(t); screens.delete(res); });
    }
    if (p === '/api/chat') return send(res, 200, core.flows.history(str(u.searchParams.get('id')), 60));
    if (p === '/api/log') return send(res, 200, db.all('SELECT text,at FROM log WHERE task=? ORDER BY id DESC LIMIT 60', str(u.searchParams.get('task'))));
    if (p.startsWith('/api/file/')) {
      const f = db.get('SELECT * FROM files WHERE id=?', p.slice(10)); if (!f) throw new Stop(404, 'Няма такъв файл.');
      const path = join(DATA, 'files', f.id), size = statSync(path).size, h = { 'content-type': f.mime, 'accept-ranges': 'bytes', 'cache-control': 'private, max-age=86400', 'content-security-policy': "sandbox; default-src 'none'; img-src * data:; style-src * 'unsafe-inline'; font-src *; media-src *", 'content-disposition': `${u.searchParams.has('dl') || f.mime === 'application/octet-stream' ? 'attachment' : 'inline'}; filename*=UTF-8''${encodeURIComponent(f.name)}` };
      if (f.mime === 'application/pdf' || /^(video|audio)/.test(f.mime)) delete h['content-security-policy'];
      const r = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');   // видеото на iPhone иска части
      if (r && +r[1] < size) { const a = +r[1], z = Math.min(size - 1, r[2] ? +r[2] : size - 1); res.writeHead(206, { ...h, 'content-range': `bytes ${a}-${z}/${size}`, 'content-length': z - a + 1 }); return pipeline(createReadStream(path, { start: a, end: z }), res); }
      res.writeHead(200, { ...h, 'content-length': size }); return pipeline(createReadStream(path), res);
    }
    if (!post) throw new Stop(404, 'Няма такова нещо.');
    if (p === '/api/pair') {
      const b = await body(req); if (!['pro', 'win', 'air'].includes(b.kind)) throw new Stop(400, 'Избери компютър.');
      const code = randomBytes(5).toString('hex').toUpperCase(); codes.set(code, { kind: b.kind, exp: Date.now() + 20 * 60e3 }); const url = base(req);
      return send(res, 200, { code, cmd: b.kind === 'win' ? `$env:JARVIS_CODE='${code}'; irm ${url}/agent/install.ps1 | iex` : `curl -fsSL ${url}/agent/install.sh | JARVIS_CODE=${code} bash` });
    }
    if (p === '/api/tts') {
      const e = db.cfg('eleven'), b = await body(req); if (!e) throw new Stop(404, 'Няма глас.');
      const r = await fetch(`${EL}/v1/text-to-speech/${e.voice}?output_format=mp3_44100_64`, { method: 'POST', headers: { 'xi-api-key': e.key, 'content-type': 'application/json' }, body: JSON.stringify({ text: str(b.text, 700), model_id: 'eleven_flash_v2_5', language_code: 'bg' }), signal: AbortSignal.timeout(20e3) });
      if (!r.ok) throw new Stop(502, 'ElevenLabs отказа. Провери ключа и лимита.');
      return send(res, 200, Buffer.from(await r.arrayBuffer()), { 'content-type': 'audio/mpeg' });
    }
    const name = p.slice(5); if (!Object.hasOwn(API, name)) throw new Stop(404, 'Няма такова нещо.');
    const e = await API[name](await body(req)); if (typeof e === 'string' && e) throw new Stop(400, e); return send(res, 200, {});
  }

  /* файловете на интерфейса */
  const f = p === '/' ? 'index.html' : p.slice(1);
  if (!/^[\w.-]+$/.test(f) || f.startsWith('.') || !existsSync(join(HERE, 'public', f))) throw new Stop(404, 'Няма такава страница.');
  send(res, 200, readFileSync(join(HERE, 'public', f)), { 'content-type': MIME[extname(f)] || 'application/octet-stream', 'cache-control': extname(f) === '.woff2' ? 'public, max-age=31536000' : 'no-cache',
    'content-security-policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self' blob:; frame-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'" });
}
const server = createServer((req, res) => route(req, res).catch(e => {
  if (!(e instanceof Stop) && !['ERR_STREAM_PREMATURE_CLOSE', 'ECONNRESET'].includes(e.code)) console.error(new Date().toISOString(), req.method, req.url.split('?')[0], e);
  if (res.headersSent) return res.destroy(); send(res, e instanceof Stop ? e.code : 500, { error: e instanceof Stop ? e.message : 'Нещо се обърка в сървъра.' });
}));
server.requestTimeout = 10 * 60e3;
server.listen(PORT, HOST, () => {
  console.log(`Jarvis работи на ${PUBLIC || `http://${HOST}:${PORT}`}`);
  if (!auth.ready()) console.log(`Код за първото настройване: ${db.cfg('setup_code')}`);
  snap(); process.send?.({ up: true });   // пазачът и пробата преди обновяване чакат това
});
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { server.close(); server.closeAllConnections(); db.raw.close(); process.exit(0); });
