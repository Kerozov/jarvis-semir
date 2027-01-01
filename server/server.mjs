// Сървърът на Jarvis. Пуска се с: node server.mjs   (нужен е само Node 22.13 или по-нов)
import { createServer } from 'node:http';
import { readFileSync, createReadStream, createWriteStream, existsSync, statSync, renameSync, rmSync, chmodSync, openSync, readSync, closeSync } from 'node:fs';
import { join, dirname, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes, createHash } from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import { Transform } from 'node:stream';
import { createInterface } from 'node:readline';
import { openDb, id } from './db.mjs';
import { makeAuth, sha } from './auth.mjs';
import { makeCore } from './core.mjs';
import { makeUpdater, RESTART } from './update.mjs';
import { makeBackup } from './backup.mjs';
import { makeHealth } from './health.mjs';
import { makeTelegram } from './telegram.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const DATA = resolve(process.env.JARVIS_DATA || join(HERE, '..', 'data'));
const PORT = Number(process.env.PORT || 8787), HOST = process.env.HOST || '127.0.0.1';
const PROXY = process.env.TRUST_PROXY === '1', PUBLIC = (process.env.PUBLIC_URL || '').replace(/\/$/, '');
const TG = process.env.TELEGRAM_API || 'https://api.telegram.org', EL = process.env.ELEVEN_API || 'https://api.elevenlabs.io';
// Проба преди обновяване: новата версия тръгва върху копие на истинските данни, показва, че работи, и нищо не праща навън.
const REH = process.env.JARVIS_REHEARSAL === '1'; if (REH) globalThis.fetch = async () => { throw new Error('Проба: навън не се излиза.'); };
const db = openDb(DATA);
try { chmodSync(DATA, 0o700); } catch { /* Windows */ }

if (process.argv[2] === 'reset-login') {
  db.run("DELETE FROM settings WHERE k IN('auth','auth_new','setup_code','totp_last')"); db.run('DELETE FROM sessions'); makeAuth(db, DATA);
  console.log('Входът е нулиран. Новият код за настройване:', db.cfg('setup_code'), '\nРестартирай сървъра и отвори таблото.'); process.exit(0);
}

const VERSION = process.env.JARVIS_VERSION || '', updater = x => makeUpdater({ db, data: DATA, app: join(HERE, '..'), version: VERSION, changed() {}, tell() {}, backup() {}, stop() {}, ...x });
// Инсталаторът подава ключа за обновления така, за да не остане в историята на командите.
if (process.argv[2] === 'update-key') {
  let key = ''; for await (const l of createInterface({ input: process.stdin })) { key = l.trim(); break; }
  const e = key ? await updater().saveKey(key) : 'Не получих ключ.'; console.log(e || 'Ключът е записан.'); db.raw.close(); process.exit(e ? 1 : 0);
}

const auth = makeAuth(db, DATA);
const AGENT = join(HERE, '..', 'agent', 'agent.mjs'), agentCode = readFileSync(AGENT), agentVer = sha(agentCode).slice(0, 16);

/* ---------- известяване на екрана и компютрите ---------- */
const screens = new Map(), polls = new Map(), said = new Map(); let show = null, wake = null, shown = 0, tele = null;
// Счупена част не спира другите и не пълни дневника: една и съща грешка се пише веднъж на час.
function part(name, f) {
  const bad = e => { const k = name + e?.message; if (Date.now() - (said.get(k) || 0) < 36e5) return; if (said.size > 200) said.clear(); said.set(k, Date.now()); console.error(new Date().toISOString(), name, e); };
  try { const r = f(); r?.catch?.(bad); return r; } catch (e) { bad(e); }
}
// Компютрите научават веднага, а екранът се пипа най-много веднъж в секунда. Двигателят вика това и докато още тръгва.
function changed() {
  wake ??= setTimeout(() => { wake = null; for (const p of polls.values()) p.wake(); }, 120);
  show ??= setTimeout(() => push(), Math.min(1000, Math.max(120, shown + 1000 - Date.now())));
}
const notify = (text, x) => tele ? tele.notify(text, x) : void setImmediate(() => tele.notify(text, x));   // двигателят може да заговори още докато тръгва
const core = makeCore(db, { changed, notify, tz: process.env.JARVIS_TZ || 'Europe/Sofia' });
const tell = (t, kind = '', x = {}) => { core.say(t, kind, { safe: 1, ...x }); notify(t, {}); };
const backup = makeBackup(db, { data: DATA, local: core.local, tell });
const upd = updater({ changed, tell, backup: backup.before, stop: () => { tele.stop(); server.close(); server.closeAllConnections(); db.raw.close(); process.exit(RESTART); } });
const pathOf = f => join(DATA, 'files', f);
tele = makeTelegram(db, core, { api: TG, publicUrl: PUBLIC, files: { save: saveFile, path: pathOf, used }, changed });
const health = makeHealth(db, core, { data: DATA, upd, backup, tele, notify, changed });

function snap() {
  const t = tele.view(), d = backup.space();
  return { ...core.state(), upd: upd.view(), ver: VERSION || agentVer, tg: t.s, tgCode: t.code, tgErr: t.err, tgFiles: t.files, tgBot: t.bot, tgOn: t.chat, health: health.state(), backup: backup.view(),
    disk: { free: Number.isFinite(d.free) ? Math.round(d.free / 1e8) * 1e8 : 0, total: d.total } };
}
// Първото съобщение към екрана е цялото състояние, следващите носят само променените части.
const frame = () => { const { now, ver, ...s } = snap(); return { head: `"now":${now},"ver":${JSON.stringify(ver)}`, all: Object.entries(s).map(([k, v]) => [k, JSON.stringify(v) ?? 'null']) }; };
const line = (head, l) => `data: {${[head, ...l.map(([k, v]) => `${JSON.stringify(k)}:${v}`)].join()}}\n\n`;
const push = () => part('Екран:', () => {
  clearTimeout(show); show = null; shown = Date.now(); if (!screens.size) return; const f = frame();
  for (const [r, had] of screens) {
    if (r.writableNeedDrain) continue;   // още чете предишното (или телефонът е заспал): нищо не се трупа, а като го изчете, взима всичко ново наведнъж
    const x = f.all.filter(([k, v]) => had.get(k) !== v); if (!x.length) continue; for (const [k, v] of x) had.set(k, v); r.write(line('"part":1,' + f.head, x));
  }
});

/* ---------- на всеки пет секунди ---------- */
const seenOn = new Map(), codes = new Map(), nudged = new Map(), logins = new Map();
if (!REH) {
  setInterval(() => {
    part('Двигател:', core.tick); part('Копие:', () => backup.nightly()); part('Състояние:', () => health.tick());
    part('Компютри:', () => { for (const d of core.devices()) { const on = core.online(d); if (seenOn.has(d.id) && seenOn.get(d.id) !== on) changed(); seenOn.set(d.id, on); } for (const [c, p] of codes) if (p.exp < Date.now()) codes.delete(c); });
  }, Number(process.env.TICK_MS || 5000)).unref();
  if (process.env.JARVIS_KEEPER === '1') { process.on('message', m => { if (m?.good) upd.after(); }); setTimeout(() => upd.after(), 1500).unref(); const t = () => part('Обновления:', () => upd.check({ quiet: true })); setTimeout(t, 60e3).unref(); setInterval(t, 5 * 60e3).unref(); }
}

/* ---------- http ---------- */
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const FMIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', mp3: 'audio/mpeg', pdf: 'application/pdf', html: 'text/html; charset=utf-8', htm: 'text/html; charset=utf-8', md: 'text/plain; charset=utf-8', txt: 'text/plain; charset=utf-8', csv: 'text/plain; charset=utf-8', json: 'text/plain; charset=utf-8' };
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

/* ---------- файлове ---------- */
const LOOK = "sandbox; default-src 'none'; img-src * data:; style-src * 'unsafe-inline'; font-src *; media-src *";
// Затворена задача чете думи на външни хора и може да ги послуша. Нейният файл не тегли нищо отвън: и адресът на една картинка стига, за да изнесе данни, без никой да е натиснал нещо.
const SHUT = "sandbox; default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:; media-src data:; base-uri 'none'; form-action 'none'";
// Правилата спират самата заявка, но сайта на рамка или <link> браузърът търси предварително, а и в името му се побират данни. Затова такива тагове стават празни, а страницата не може и да се смени сама с друга.
const still = b => b.toString('utf8').replace(/<(\/?)(?:(link|frame)|iframe|fencedframe)\b/gi, (_, end, lone) => `<${end}${lone ? 'bgsound' : 'template'}`).replace(/http-equiv/gi, 'data-equiv');
const playlist = f => { const h = openSync(f), b = Buffer.alloc(64); try { readSync(h, b); } finally { closeSync(h); } return b.includes('#EXTM3U'); };   // „видео“, което е списък с адреси
const RUNS = /\.(exe|bat|cmd|com|ps1|psm1|sh|js|mjs|cjs|vbs|scr|msi|lnk|jar|py|hta|reg|command|app|dmg|pkg)$/i;
// Едно име трябва да става и на Mac, и на Windows, и да не лъже какъв е файлът (скрити и обръщащи посоката знаци).
function safeName(n) {
  n = String(n ?? '').toWellFormed().normalize('NFC').replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, '').replace(/[\\/:*?"<>|]/g, '_').replace(/\s+/g, ' ').replace(/^[. ]+|[. ]+$/g, '');
  const e = extname(n).slice(0, 20); if (n.length > 120) n = n.slice(0, 120 - e.length).replace(/[\uD800-\uDBFF]$/, '').trimEnd() + e;
  return !n ? 'файл' : /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(n) ? '_' + n : n;
}
// Всеки файл минава оттук: от задача, от таблото и от Telegram. Пише се встрани и става истински чак като дойде целият.
async function saveFile(from, { name, task = null, src = '', max = 60e6, size = 0 }) {
  const his = src === 'semir', f = id(12), path = pathOf(f), tmp = path + '.part', h = createHash('sha256'); let n = 0; name = safeName(name);
  const big = new Stop(413, his ? `Файлът е над ${max / 1e6} MB. Сложи го в Drive и ми дай връзката.` : 'Файлът е над 60 MB. Дай пътя му в текста.'), full = new Stop(507, his ? 'На сървъра няма място. Кажи на човека, който поддържа Jarvis.' : 'Няма място на сървъра. Дай пътя до файла в текста.');
  if (his && RUNS.test(name)) throw new Stop(415, 'Такъв файл не приемам. Прати снимка, PDF, документ, таблица, видео или текст.');
  if (his && db.get("SELECT count(*) c FROM files WHERE src='semir' AND msg=0 AND at>?", Date.now() - 36e5).c >= 40) throw new Stop(429, 'Качи 40 файла, които още не си пратил. Прати ги или опитай пак след час.');
  if (size > max) throw big; if (backup.space().free - size < Math.max(Number(process.env.DISK_RESERVE || 1e9), 2 * statSync(join(DATA, 'jarvis.db')).size)) throw full;
  // Прекаленото се дочита, без да се пише: прекъсната ли е връзката по средата, той вижда „няма връзка“ вместо причината.
  const count = new Transform({ transform(c, _, cb) { n += c.length; if (n > max) return cb(n > 4 * max ? big : null); h.update(c); cb(null, c); } });
  try {
    await pipeline(from, count, createWriteStream(tmp, { mode: 0o600 })); if (n > max) throw big; if (his && !n) throw new Stop(400, 'Файлът е празен.');
    // Същият файл от същата задача, качен пак (първо за преглед, после с готовото), не се пази втори път. Става най-пресният: вижда се той, а не друга версия със същото име, качена между двата пъти.
    const hash = h.digest('hex'), had = task && db.all('SELECT * FROM files WHERE task=? AND name=? AND hash=? AND src=?', task, name, hash, src).find(x => existsSync(pathOf(x.id)));
    if (had) { rmSync(tmp, { force: true }); db.update('files', had.id, { at: Date.now() }); return had; }
    renameSync(tmp, path); db.insert('files', { id: f, task, name, mime: FMIME[extname(name).slice(1).toLowerCase()] || 'application/octet-stream', size: n, at: Date.now(), src, hash }); return db.get('SELECT * FROM files WHERE id=?', f);
  } catch (e) { for (const x of [tmp, path]) rmSync(x, { force: true }); throw e.code === 'ENOSPC' ? full : e; }   // без ред в базата файлът не бива да остава да заема място
}
// Файловете към думите му: само качени от него и още непратени. Минат ли, повече не се водят за непратени.
function used(l) { for (const f of l) db.run('UPDATE files SET msg=-1 WHERE id=? AND msg=0', f.id); }
function withFiles(ids, f) {
  ids = [...new Set((Array.isArray(ids) ? ids : []).map(String))]; if (ids.length > 10) return 'Най-много 10 файла наведнъж.';
  const l = ids.map(i => db.get("SELECT * FROM files WHERE id=? AND src='semir' AND msg=0", i)); if (l.includes(undefined)) return 'Един от файловете вече го няма. Качи го пак.';
  const r = f(l); if (!(typeof r === 'string' && r) && !r?.e) used(l); return r;
}

const did = new Map();
// Действията от екрана. Връщат текст с грешка, { e: грешка }, обект за екрана или нищо.
const act = (b, f) => { const t = core.task(str(b.id)); return t ? f(t) : 'Няма такава задача.'; };
// Дълъг текст не се реже мълчаливо: краят му може да е най-важното.
const say = (s, n, f) => (s = String(s ?? '').trim()).length > n ? 'Текстът е твърде дълъг. Прати го като файл.' : f(s);
const API = {
  // k: номерът на съобщението от екрана. Пропадне ли само отговорът, екранът (или самият браузър) го праща пак, а то вече е тук.
  say: b => { const k = str(b.k, 40), had = db.cfg('said', []); if (k && had.includes(k)) return; return say(b.text, 8000, s => withFiles(b.files, l => { core.hear(s, l); if (k) db.set('said', [...had, k].slice(-100)); })); },
  decide: b => say(b.answer, 4000, s => withFiles(b.files, files => core.decide(str(b.id), str(b.how), s, { rule: b.rule === true, learn: b.learn === true, files }))),
  late: b => core.late(b.go === true),
  task_tell: b => say(b.text, 4000, s => withFiles(b.files, l => core.tell(str(b.id), s, l))), task_close: b => act(b, t => core.close(t) ? '' : 'Тази задача вече е прибрана.'),
  task_again: b => say(b.text, 4000, s => core.again(str(b.id), s)), task_over: b => core.handover(str(b.id)),
  limit_clear: b => core.limitClear(str(b.p)), limit_swap: b => core.swap(str(b.p)), swap: b => core.setSwap(b.on === true), login_ok: b => core.loginOk(str(b.p), str(b.dev)),
  once_add: b => core.once.add({ ...b, files: [] }), once_move: b => core.once.move(str(b.id), b), once_snooze: b => core.once.snooze(str(b.id), str(b.to)),
  once_off: b => core.once.off(str(b.id)), once_done: b => core.once.done(str(b.id)), once_go: b => core.once.go(str(b.id)),
  week_save: b => core.edit.weekSave(b), week_run: b => core.edit.weekRun(str(b.id)), mem_save: b => core.edit.memSave(b), rule_save: b => core.edit.ruleSave(b), rule_archive: b => core.edit.ruleArchive(str(b.id)),
  restore: b => core.edit.restore(str(b.k), str(b.id)), bot_save: b => core.edit.botSave(b),
  client_save: b => core.clients.save(b), client_off: b => core.clients.off(str(b.id), b.on), client_fill: b => core.clients.fill(str(b.id)), fix_mute: b => core.lessons.mute(str(b.k), str(b.id)),
  project_save: b => core.projects.save(b), project_bring: b => core.projects.bring(b), project_hide: b => core.projects.hide(str(b.id), b.on),
  site_add: b => core.watch.add(b), site_set: b => core.watch.set(b), site_off: b => core.watch.off(str(b.id)), site_check: async b => ({ text: await core.watch.check(str(b.id)) }),
  check_all: async () => ({ rows: await health.check() }),
  unlater: b => { db.run("UPDATE approvals SET later=0 WHERE id=? AND status='open'", str(b.id)); changed(); },
  hold: b => core.setHold(!!b.on),
  pause: b => act(b, t => core.pause(t) ? '' : 'Тази задача не върви.'),
  resume: b => act(b, t => core.resume(t) ? '' : 'Тази задача не е спряна.'),
  move: b => act(b, t => core.move(t, str(b.device))),
  rule_toggle: b => { db.run('UPDATE rules SET on_=1-on_ WHERE id=?', str(b.id)); changed(); },
  rule_add: b => { if (b.type === 'auto') return core.addAuto(b.kind, str(b.client, 60)); if (!str(b.text)) return 'Напиши правилото.'; db.insert('rules', { id: id(), type: 'route', text: str(b.text) }); changed(); },
  mem_add: b => core.remember(b.text, str(b.client, 60)) ? '' : 'Това вече го има.',
  mem_archive: b => { db.run('UPDATE memory SET archived=1,at=? WHERE id=? AND archived=0', Date.now(), str(b.id)); changed(); },
  week_toggle: b => { const n = core.local(), s = db.get('SELECT * FROM schedules WHERE id=?', str(b.id)); if (s) db.update('schedules', s.id, { on_: 1 - s.on_, last: n.time >= s.time ? n.date : s.last }); changed(); },
  week_add: b => core.addSchedule(b),
  week_archive: b => { db.run('UPDATE schedules SET gone=1,on_=0 WHERE id=?', str(b.id)); changed(); },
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
  update: () => upd.go(), update_check: async () => { await upd.check(); return upd.view(); }, update_key: b => upd.saveKey(str(b.key, 300)), update_back: () => upd.back(),
  device_off: b => core.deviceOff(str(b.id)),
  eleven: b => { if (!str(b.key)) { db.run("DELETE FROM settings WHERE k='eleven'"); return changed(); } if (!/^\w{10,40}$/.test(str(b.voice))) return 'Липсва Voice ID.'; db.set('eleven', { key: str(b.key), voice: str(b.voice) }); changed(); },
  telegram: b => b.again === true ? tele.again() : str(b.token) ? tele.connect(str(b.token)) : tele.off(), tg_files: b => { db.set('tg_files', b.on === true); changed(); },
};
// Какво екранът чете при нужда, а не с всяка промяна.
const READ = {
  task: q => core.card(q('id')), find: q => core.find.find(q('q')), done: q => core.doneList({ before: q('before'), f: q('f') }), files: q => core.fileList({ before: q('before'), type: q('type') }), msgs: q => core.older(q('before')),
  archive: q => core.edit.archive(q('k')), client: q => ({ fixes: core.lessons.list(q('id')) }), project: q => core.projects.one(q('id')), diag: () => ({ text: health.diag() }),
  chat: q => core.flows.history(q('id'), 60), log: q => db.all('SELECT text,at FROM log WHERE task=? ORDER BY id DESC LIMIT 60', q('task')),
};
// От компютъра влиза само очакваното и само в очаквания вид. Имейл и организация нямат място тук, дори да ги прати.
function infoOf(i) {
  const o = {}, l = {}; for (const k of ['claude', 'codex', 'os']) o[k] = typeof i?.[k] === 'string' ? str(i[k], 40) : '';
  if (i?.free >= 0 && i.free < 1e6 && typeof i.free === 'number') o.free = Math.round(i.free * (i.free < 10 ? 10 : 1)) / (i.free < 10 ? 10 : 1);
  for (const p of ['claude', 'codex']) { const x = i?.login?.[p]; if (typeof x?.in === 'boolean') l[p] = { in: x.in, ...(p === 'claude' ? { exp: Number.isSafeInteger(x.exp) && x.exp > 0 ? x.exp : 0 } : {}) }; } if (l.claude || l.codex) o.login = l;
  if (typeof i?.bad === 'string' && /^[0-9a-f]{16}$/.test(i.bad)) o.bad = i.bad; if (typeof i?.have === 'string' && /^\d{4}-\d\d-\d\d$/.test(i.have)) o.have = i.have; return o;
}

async function route(req, res) {
  if (!URL.canParse(req.url, 'http://x')) throw new Stop(400, 'Невалиден адрес.');
  const u = new URL(req.url, 'http://x'), p = u.pathname, ip = ipOf(req), post = req.method === 'POST';
  res.setHeader('x-content-type-options', 'nosniff'); res.setHeader('referrer-policy', 'no-referrer'); res.setHeader('x-frame-options', 'SAMEORIGIN');
  if (secure(req)) res.setHeader('strict-transport-security', 'max-age=31536000');

  /* компютрите */
  if (p === '/agent/pair' && post) {
    if (auth.blocked(ip)) throw new Stop(429, 'Твърде много опити. Изчакай 15 минути.');
    const b = await body(req), c = codes.get(str(b.code).toUpperCase());
    if (!c || c.exp < Date.now()) { auth.fail(ip); throw new Stop(403, 'Кодът е изтекъл. Вземи нов от таблото.'); }
    codes.delete(str(b.code).toUpperCase());
    const token = randomBytes(32).toString('base64url'), names = { pro: 'MacBook Pro', win: 'Настолен', air: 'Другият лаптоп' }, old = db.get('SELECT * FROM devices WHERE kind=? ORDER BY gone,seen DESC', c.kind);
    // Нова инсталация на същия компютър запазва задачите, чатовете и настройките му, дори да е бил откачен. Спряното от откачането продължава само.
    if (old) { db.update('devices', old.id, { token: sha(token), seen: Date.now(), gone: 0 }); for (const t of db.all("SELECT * FROM tasks WHERE device=? AND status='pause' AND last='Компютърът е откачен'", old.id)) core.resume(t); }
    else db.insert('devices', { id: id(6), name: names[c.kind], kind: c.kind, token: sha(token), seen: Date.now() });
    core.say(`${names[c.kind]} е свързан.`); return send(res, 200, { token, name: names[c.kind] });
  }
  if (p === '/agent/install.sh' || p === '/agent/install.ps1') {
    const f = join(HERE, '..', 'agent', p.slice(7)); return send(res, 200, readFileSync(f, 'utf8').replaceAll('__URL__', base(req)), { 'content-type': 'text/plain; charset=utf-8' });
  }
  if (p === '/agent/agent.mjs') return send(res, 200, agentCode, { 'content-type': 'text/javascript; charset=utf-8' });
  if (p.startsWith('/agent/')) {
    const d = db.get('SELECT * FROM devices WHERE token=? AND gone=0', sha(bearer(req))); if (!d) throw new Stop(401, 'Този компютър не е свързан.');
    if (p === '/agent/backup') { const f = backup.file(); if (!f) throw new Stop(404, 'Няма копие.'); res.writeHead(200, { 'content-type': 'application/octet-stream' }); return pipeline(createReadStream(f), res); }
    if (!post) throw new Stop(405, 'POST');
    const b = await body(req, 5e6);
    if (p === '/agent/poll') {
      const was = core.online(d), old = JSON.parse(d.info), info = infoOf(b.info), txt = JSON.stringify(info);
      db.update('devices', d.id, { seen: Date.now(), info: txt }); if (!was || txt !== d.info) changed();
      // Влязъл е наново: беше отвън или срокът на входа му се е удължил. Само „влязъл е“ не стига, защото и спрян вход понякога изглежда така.
      for (const k of ['claude', 'codex']) { const w = d.id + k, a = logins.get(w) ?? old.login?.[k], z = info.login?.[k]; if (!z) continue; logins.set(w, z); if (a && z.in && (!a.in || (a.exp && z.exp > a.exp))) core.loginOk(k, d.id); }
      const running = (Array.isArray(b.running) ? b.running : []).map(String).slice(0, 20), same = b.ver === agentVer, no = !same && info.bad === agentVer;
      const look = () => {
        const now = db.get('SELECT * FROM devices WHERE id=? AND token=? AND gone=0', d.id, d.token); if (!now) return [];   // откачен или сменен, докато е чакал
        // Стара програма първо се обновява. Не е ли станало, пробва се пак след минута, а не два пъти в секунда.
        if (!same && !no && !running.length && !b.chats && Date.now() - (nudged.get(d.id) || 0) >= 60e3) { nudged.set(d.id, Date.now()); return [{ type: 'update', ver: agentVer }]; }
        // Докато довършва задача или е отказал новата версия, не взима други, но разговорът с Jarvis не спира: и предишната програма го разбира.
        const jobs = core.dispatch(same ? now : { ...now, slots: 0 }, running); if (!b.chats) { const c = core.brainFor(now); if (c) jobs.push(c); }
        if (health.probe(d.id) && !jobs.some(j => j.type === 'probe')) jobs.push({ type: 'probe' }); return jobs;
      };
      // Само най-новата заявка на компютъра взима работа. По-старата може вече да няма кой да я чуе, затова доизчаква с празни ръце.
      let gone = false; const me = { wake() {} }, mine = () => !gone && polls.get(d.id) === me; polls.set(d.id, me); res.on('close', () => { gone = true; me.wake(); });
      let jobs = look(); const end = Date.now() + Math.min(25e3, Math.max(0, Number(b.wait ?? 25e3) || 0));
      const reads = () => JSON.stringify(core.flows.wants(d).map(f => [f.src, Object.keys(f.watch)])), had = JSON.stringify(b.feeds ?? []);
      while (!jobs.length && !gone && Date.now() < end && (!mine() || reads() === had)) {
        await new Promise(r => { const t = setTimeout(r, Math.min(2000, end - Date.now())); me.wake = () => { clearTimeout(t); r(); }; });
        if (mine()) jobs = look();
      }
      if (polls.get(d.id) === me) polls.delete(d.id); if (gone) return;
      db.update('devices', d.id, { seen: Date.now() });
      return send(res, 200, { jobs, ver: agentVer, feeds: core.flows.wants(d), backup: backup.view().last });
    }
    if (p === '/agent/event') { core.event(d, b); return send(res, 200, {}); }
    if (p === '/agent/chats') { core.flows.ingest(d, b); return send(res, 200, { feeds: core.flows.wants(d) }); }
    if (p === '/agent/projects') return send(res, 200, core.projects.ingest(d, b));
    if (p === '/agent/chat') { core.brainDone(d, b); return send(res, 200, {}); }
    throw new Stop(404, 'Няма такова нещо.');
  }
  if (p.startsWith('/run/')) {
    const t = core.byRun(bearer(req)); if (!t) throw new Stop(401, 'Тази задача вече не е активна.');
    // Файл от Семир: дава се само този, който е към същата задача.
    if (!post && p.startsWith('/run/file/')) {
      const f = JSON.parse(t.files || '[]').some(f => f.id === p.slice(10)) && db.get('SELECT * FROM files WHERE id=?', p.slice(10)); if (!f || !existsSync(pathOf(f.id))) throw new Stop(404, 'Няма такъв файл.');
      res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': statSync(pathOf(f.id)).size, 'x-sha256': f.hash || '' }); return pipeline(createReadStream(pathOf(f.id)), res);
    }
    if (!post) throw new Stop(405, 'POST');
    if (p === '/run/tool') { const b = await body(req); return send(res, 200, { text: core.tool(t, str(b.name), b.args) }); }
    if (p === '/run/guard') return send(res, 200, core.guard(t, await body(req)));
    if (p === '/run/file') {
      // Броят се различните файлове: десет банера с пет кръга поправки пак са десет.
      const name = safeName(u.searchParams.get('name')), c = db.get("SELECT count(*) c,count(DISTINCT name) n,coalesce(max(name=?),0) old FROM files WHERE task=? AND src<>'semir'", name, t.id);
      if ((!c.old && c.n >= 80) || c.c >= 1000) throw new Stop(413, 'Твърде много файлове за една задача. Дай пътя до папката в текста.');
      const f = await saveFile(req, { name, task: t.id, size: Number(req.headers['content-length']) || 0 }); return send(res, 200, { id: f.id });
    }
    throw new Stop(404, 'Няма такова нещо.');
  }

  /* сигнали от други програми: тайният адрес пуска само своята автоматизация */
  if (p.startsWith('/in/')) {
    if (!post) throw new Stop(405, 'POST');
    const c = []; let n = 0; for await (const x of req) { n += x.length; if (n > 64e3) throw new Stop(413, 'Твърде голямо.'); c.push(x); }
    // Първо се гледа адресът: чужди опити от същото място не бива да спират истинските сигнали.
    if (core.flows.hook(p.slice(4), Buffer.concat(c).toString('utf8'))) return send(res, 200, { ok: true });
    // Броят се отделно от входа: програма в офиса, която още вика махната автоматизация, не бива да заключи таблото за всички там.
    if (auth.blocked('in ' + ip)) throw new Stop(429, 'Твърде много опити.'); auth.fail('in ' + ip); throw new Stop(404, 'Няма такъв адрес.');
  }

  /* екранът */
  if (p.startsWith('/api/')) {
    if (post && (req.headers['x-jarvis'] !== '1' || (req.headers.origin && (!URL.canParse(req.headers.origin) || new URL(req.headers.origin).host !== req.headers.host)))) throw new Stop(403, 'Отказано.');
    if (p === '/api/hello') return send(res, 200, { ready: auth.ready(), in: auth.valid(cookie(req)) });
    if (['/api/setup', '/api/confirm', '/api/login'].includes(p) && post) {
      if (auth.blocked(ip)) throw new Stop(429, 'Твърде много опити. Изчакай 15 минути.');
      const b = await body(req, 5000), r = p === '/api/setup' ? auth.start(ip, b.code, b.pw) : p === '/api/confirm' ? auth.confirm(ip, b.code, b.totp) : auth.login(ip, b.pw, b.totp);
      if (r.e) throw new Stop(400, r.e); return r.token ? send(res, 200, {}, setCookie(req, r.token)) : send(res, 200, r);
    }
    if (!auth.valid(cookie(req))) throw new Stop(401, 'Влез отново.');
    if (p === '/api/logout' && post) { auth.logout(cookie(req)); return send(res, 200, {}, setCookie(req, '', 0)); }
    if (p === '/api/events') {
      const f = frame(); res.on('error', () => {}); res.on('drain', () => show ??= setTimeout(() => push(), 120)); res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', 'x-accel-buffering': 'no' }); res.write(line(f.head, f.all)); screens.set(res, new Map(f.all));
      // Пулсът се вижда от екрана: замлъкне ли, той сам се свързва наново.
      const t = setInterval(() => { if (auth.valid(cookie(req))) res.write('event: hb\ndata: 1\n\n'); else { screens.delete(res); res.destroy(); } }, Number(process.env.BEAT_MS || 20e3)); return void res.on('close', () => { clearInterval(t); screens.delete(res); });
    }
    if (!post && Object.hasOwn(READ, p.slice(5))) { const r = READ[p.slice(5)](k => str(u.searchParams.get(k))); if (!r) throw new Stop(404, p === '/api/task' ? 'Няма такава задача.' : 'Няма такова нещо.'); return send(res, 200, r); }
    if (p === '/api/upload' && post) {
      const f = await saveFile(req, { name: u.searchParams.get('name'), src: 'semir', size: Number(req.headers['content-length']) || 0 }); return send(res, 200, { id: f.id, name: f.name, mime: f.mime, size: f.size });
    }
    if (p.startsWith('/api/file/')) {
      const f = db.get('SELECT * FROM files WHERE id=?', p.slice(10)); if (!f || !existsSync(pathOf(f.id))) throw new Stop(404, f ? 'Файлът липсва на сървъра.' : 'Няма такъв файл.');
      const path = pathOf(f.id), size = statSync(path).size, dl = u.searchParams.has('dl'), shut = !!db.get('SELECT 1 FROM tasks WHERE id=? AND safe=1', f.task || ''), av = /^(video|audio)/.test(f.mime), mime = shut && av && playlist(path) ? 'application/octet-stream' : f.mime;
      const h = { 'content-type': mime, 'accept-ranges': 'bytes', 'cache-control': 'private, max-age=86400', 'content-security-policy': shut ? SHUT : LOOK, 'content-disposition': `${dl || mime === 'application/octet-stream' ? 'attachment' : 'inline'}; filename*=UTF-8''${encodeURIComponent(f.name.toWellFormed())}` };
      if (f.mime === 'application/pdf' || av) delete h['content-security-policy'];
      if (shut && !dl && /^text\/html/.test(mime)) { delete h['accept-ranges']; return send(res, 200, still(readFileSync(path)), { ...h, 'x-dns-prefetch-control': 'off' }); }
      const r = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');   // видеото на iPhone иска части
      if (r && (r[1] || r[2])) {
        const a = r[1] ? +r[1] : Math.max(0, size - r[2]), z = r[1] && r[2] ? Math.min(size - 1, +r[2]) : size - 1;
        if (a >= size) { res.writeHead(416, { 'content-range': `bytes */${size}` }); return res.end(); }
        if (a <= z) { res.writeHead(206, { ...h, 'content-range': `bytes ${a}-${z}/${size}`, 'content-length': z - a + 1 }); return pipeline(createReadStream(path, { start: a, end: z }), res); }
      }
      res.writeHead(200, { ...h, 'content-length': size }); return pipeline(createReadStream(path), res);
    }
    if (!post) throw new Stop(404, 'Няма такова нещо.');
    if (p === '/api/pair') {
      const b = await body(req); if (!['pro', 'win', 'air'].includes(b.kind)) throw new Stop(400, 'Избери компютър.');
      const code = randomBytes(5).toString('hex').toUpperCase(); codes.set(code, { kind: b.kind, exp: Date.now() + 20 * 60e3 }); const url = base(req);
      const win = `$env:JARVIS_CODE='${code}'; irm ${url}/agent/install.ps1 | iex`, mac = `curl -fsSL ${url}/agent/install.sh | JARVIS_CODE=${code} bash`;
      return send(res, 200, { code, win, mac, cmd: b.kind === 'win' ? win : mac });   // за лаптопа екранът пита Windows или Mac е, кодът е един и същ
    }
    if (p === '/api/tts') {
      const e = db.cfg('eleven'), b = await body(req); if (!e) throw new Stop(404, 'Няма глас.');
      const r = await fetch(`${EL}/v1/text-to-speech/${e.voice}?output_format=mp3_44100_64`, { method: 'POST', headers: { 'xi-api-key': e.key, 'content-type': 'application/json' }, body: JSON.stringify({ text: str(b.text, 700), model_id: 'eleven_flash_v2_5', language_code: 'bg' }), signal: AbortSignal.timeout(20e3) });
      if (!r.ok) throw new Stop(502, 'ElevenLabs отказа. Провери ключа и лимита.');
      return send(res, 200, Buffer.from(await r.arrayBuffer()), { 'content-type': 'audio/mpeg' });
    }
    const name = p.slice(5); if (!Object.hasOwn(API, name)) throw new Stop(404, 'Няма такова нещо.');
    // x-once: номерът на натискането. Пропадне ли само отговорът, екранът или самият браузър праща същото пак, а то вече е направено: връща се първият отговор.
    const b = await body(req), k = str(req.headers['x-once'], 40); let run = k && did.get(k); if (!run) { run = (async () => API[name](b))(); if (k) { did.set(k, run); if (did.size > 300) did.delete(did.keys().next().value); } }
    const r = await run, e = typeof r === 'string' ? r : r?.e; if (show) push();   // своето той вижда веднага, без да чака секундата
    if (e) throw new Stop(400, e); return send(res, 200, r && typeof r === 'object' ? r : {});
  }

  /* файловете на интерфейса */
  const f = p === '/' ? 'index.html' : p.slice(1);
  if (!/^[\w.-]+$/.test(f) || f.startsWith('.') || !existsSync(join(HERE, 'public', f))) throw new Stop(404, 'Няма такава страница.');
  send(res, 200, readFileSync(join(HERE, 'public', f)), { 'content-type': MIME[extname(f)] || 'application/octet-stream', 'cache-control': extname(f) === '.woff2' ? 'public, max-age=31536000' : 'no-cache',
    'content-security-policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self' blob: data:; frame-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'" });
}
// Пълен диск: базата не може да запише нищо. По-добре да знае какво да направи, отколкото „нещо се обърка“.
const noRoom = e => /ENOSPC|disk is full/i.test(`${e.code} ${e.message}`) || (e.code === 'ERR_SQLITE_ERROR' && backup.space().free < 1e6);
const server = createServer((req, res) => route(req, res).catch(e => {
  if (!(e instanceof Stop) && !['ERR_STREAM_PREMATURE_CLOSE', 'ECONNRESET'].includes(e.code)) console.error(new Date().toISOString(), req.method, req.url.split('?')[0].replace(/^\/in\/.*/, '/in/…'), e);   // тайният адрес не влиза в дневника
  if (res.headersSent) return res.destroy(); if (e instanceof Stop) return send(res, e.code, { error: e.message }); const f = noRoom(e); send(res, f ? 507 : 500, { error: f ? 'Дискът на сървъра е пълен. Кажи на Zevs да освободи място.' : 'Нещо се обърка в сървъра.' });
}));
server.requestTimeout = 10 * 60e3;
server.listen(PORT, HOST, () => {
  console.log(`Jarvis работи на ${PUBLIC || `http://${HOST}:${PORT}`}`);
  if (!auth.ready()) console.log(`Код за първото настройване: ${db.cfg('setup_code')}`);
  snap(); process.send?.({ up: true });   // пазачът и пробата преди обновяване чакат това
  if (!REH) tele.start();
});
process.on('unhandledRejection', e => part('Недочакано:', () => { throw e; }));   // забравена заявка не бива да спира таблото
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { tele.stop(); server.close(); server.closeAllConnections(); db.raw.close(); process.exit(0); });
