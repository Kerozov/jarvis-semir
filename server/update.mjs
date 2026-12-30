// Обновяване от GitHub, както в Jarvis на Zevs: има ли нова версия, какво е новото и бутон „Обнови“.
// Клонът gotovo се мести само след минали тестове (test/vsichki.mjs --pusni), затова тук идват само проверени версии.
// Сваля се файл по файл и всеки се сверява с отпечатъка му в git. Нищо от работещата версия не се презаписва.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

export const RESTART = 75, REPO = process.env.UPDATE_REPO || 'Kerozov/jarvis-semir', BRANCH = process.env.UPDATE_BRANCH || 'gotovo';
const GH = process.env.GITHUB_API || 'https://api.github.com', FILE = /^(server|agent)\/(?:[\w-][\w.-]*\/)*[\w-][\w.-]*$/, SHA = /^[0-9a-f]{40}$/;

export const versionDir = (data, v) => { if (!SHA.test(v)) throw new Error('Невалидна версия.'); return join(data, 'versii', v); };
export function readState(data) { try { const s = JSON.parse(readFileSync(join(data, 'versia.json'), 'utf8')), ok = k => SHA.test(s[k] || '') ? s[k] : ''; return { now: ok('now'), prev: ok('prev'), trial: ok('trial'), bad: ok('bad') }; } catch { return { now: '', prev: '', trial: '', bad: '' }; } }
export function writeState(data, s) { const f = join(data, 'versia.json'); writeFileSync(f + '.tmp', JSON.stringify(s)); renameSync(f + '.tmp', f); }
const blobSha = b => createHash('sha1').update(`blob ${b.length}\0`).update(b).digest('hex');

// Отпечатъците на файловете, които вървят сега: така се знае дали кодът е същият, дори да е сложен на ръка.
function localTree(app) {
  const out = {}, walk = d => { for (const e of readdirSync(join(app, d), { withFileTypes: true })) { const p = `${d}/${e.name}`; if (e.isDirectory()) walk(p); else if (FILE.test(p)) out[p] = blobSha(readFileSync(join(app, p))); } };
  walk('server'); walk('agent'); return out;
}

export function makeUpdater({ db, data, app, version, changed, tell, backup, stop }) {
  let st = { s: 'idle' }, busy = false;   // idle, same, new, work, err
  const local = localTree(app), can = process.env.JARVIS_KEEPER === '1', token = () => db.cfg('upd_key', '');
  const set = x => { st = x; changed(); };
  async function gh(path, { raw = false, key = token() } = {}) {
    let r; try { r = await fetch(GH + path, { headers: { accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', 'user-agent': 'jarvis', authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(30e3) }); }
    catch { throw new Error('Няма връзка с GitHub. Опитай пак след малко.'); }
    if (r.status === 401) throw new Error('Ключът за обновления е изтекъл или не важи. Сложи нов.');
    if (r.status === 404 || r.status === 409) throw new Error('Ключът не отваря версиите на Jarvis или още няма готова версия.');
    if (r.status === 403 || r.status === 429) throw new Error('GitHub отказа засега. Опитай пак след час.');
    if (!r.ok) throw new Error(`GitHub върна грешка ${r.status}. Опитай пак след малко.`);
    return raw ? Buffer.from(await r.arrayBuffer()) : r.json();
  }
  // Новото спрямо това, което върви. Връща null, ако кодът е същият.
  async function look() {
    const c = await gh(`/repos/${REPO}/commits/${BRANCH}`), sha = c.sha, root = c.commit?.tree?.sha; if (!SHA.test(sha) || !SHA.test(root)) throw new Error('GitHub върна нещо неочаквано.');
    const t = await gh(`/repos/${REPO}/git/trees/${root}?recursive=1`); if (t.truncated) throw new Error('Новата версия е непълна.');
    const files = (t.tree || []).filter(x => x.type === 'blob' && /^(server|agent)\//.test(x.path));
    if (files.length > 300 || files.reduce((n, f) => n + (f.size || 0), 0) > 30e6 || files.some(f => !FILE.test(f.path) || f.path.includes('..') || !/^100/.test(f.mode) || !SHA.test(f.sha))) throw new Error('Новата версия съдържа неочаквани файлове. Не я слагам.');
    for (const f of ['server/server.mjs', 'server/start.mjs', 'agent/agent.mjs']) if (!files.some(x => x.path === f)) throw new Error('Новата версия е непълна. Не я слагам.');
    if (files.length === Object.keys(local).length && files.every(f => local[f.path] === f.sha)) return null;
    const list = await gh(`/repos/${REPO}/commits?sha=${sha}&per_page=30`), at = list.findIndex(x => x.sha === version), fresh = (at >= 0 ? list.slice(0, at) : list.slice(0, 5));
    return { sha, files, notes: fresh.filter(x => (x.parents || []).length < 2).map(x => String(x.commit?.message || '').split('\n')[0].slice(0, 160)).filter(Boolean) };
  }
  async function check({ quiet = false } = {}) {
    if (busy) return; if (!token()) return set({ s: 'idle' }); busy = true;
    try {
      const n = await look(); if (!n) return set({ s: 'same', at: Date.now() });
      const bad = readState(data).bad === n.sha; set({ s: 'new', sha: n.sha, notes: n.notes, bad, at: Date.now() });
      if (quiet && !bad && db.cfg('upd_told') !== n.sha) { db.set('upd_told', n.sha); tell(`Има нова версия на Jarvis.${n.notes.length ? '\n' + n.notes.slice(0, 5).map(x => '• ' + x).join('\n') : ''}\nНатисни „Обнови“ в Още, Версия.`); }
    } catch (e) { set({ s: 'err', err: e.message, at: Date.now() }); } finally { busy = false; }
  }
  // Новата версия първо тръгва встрани, с празни данни. Ако не може, работещата изобщо не се спира.
  const rehearse = dir => new Promise((yes, no) => {
    const tmp = mkdtempSync(join(tmpdir(), 'jarvis-proba-')), env = { ...process.env, JARVIS_DATA: tmp, PORT: '0', HOST: '127.0.0.1' }; delete env.JARVIS_KEEPER;
    const c = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', join(dir, 'server', 'server.mjs')], { env, stdio: ['ignore', 'ignore', 'pipe', 'ipc'], windowsHide: true }); let up = false, err = '';
    const t = setTimeout(() => c.kill('SIGKILL'), 45e3); c.stderr.on('data', x => err = (err + x).slice(-600)); c.on('message', m => { if (m?.up) { up = true; c.kill(); } }); c.on('error', () => {});
    c.on('close', () => { clearTimeout(t); try { rmSync(tmp, { recursive: true, force: true }); } catch { /* Windows понякога още държи файла */ } if (up) yes(); else { console.error('Пробата на новата версия:', err); no(new Error('Новата версия не мина пробата. Останах на старата.')); } });
  });
  async function go() {
    if (busy) return; busy = true; const was = st; set({ ...was, s: 'work' }); let tmp = '';
    try {
      const n = await look(); if (!n) return set({ s: 'same', at: Date.now() });
      const dir = versionDir(data, n.sha); mkdirSync(join(data, 'versii'), { recursive: true }); rmSync(dir + '.nova', { recursive: true, force: true }); tmp = dir + '.nova';
      const q = [...n.files], one = async () => { for (let f; f = q.pop();) { const to = join(tmp, ...f.path.split('/')); mkdirSync(dirname(to), { recursive: true }); if (local[f.path] === f.sha) { cpSync(join(app, ...f.path.split('/')), to); continue; } const b = await gh(`/repos/${REPO}/git/blobs/${f.sha}`, { raw: true }); if (blobSha(b) !== f.sha) throw new Error('Свалянето е повредено. Опитай пак.'); writeFileSync(to, b); } };
      await Promise.all([one(), one(), one(), one()]);
      await rehearse(tmp); if (n.sha !== version) { rmSync(dir, { recursive: true, force: true }); renameSync(tmp, dir); } tmp = '';
      backup(`predi-${n.sha.slice(0, 7)}`);
      const keep = new Set([n.sha, version]); for (const d of readdirSync(join(data, 'versii'))) if (!keep.has(d)) rmSync(join(data, 'versii', d), { recursive: true, force: true });
      db.set('upd_go', { sha: n.sha, notes: n.notes }); writeState(data, { now: n.sha, prev: version, trial: n.sha, bad: '' }); setTimeout(stop, 400);
    } catch (e) { busy = false; if (tmp) rmSync(tmp, { recursive: true, force: true }); set({ s: 'err', err: e.message, at: Date.now() }); return; }
    if (st.s !== 'work') busy = false;
  }
  // След смяната: казва какво е станало. Новата версия се обажда чак когато пазачът я приеме.
  function after() {
    const g = db.cfg('upd_go'); if (!g) return; const b = readState(data);
    if (b.now === g.sha && !b.trial) { db.run("DELETE FROM settings WHERE k='upd_go'"); tell(`Обнових се.${g.notes?.length ? ' Новото:\n' + g.notes.slice(0, 8).map(x => '• ' + x).join('\n') : ''}`); check(); }
    else if (b.bad === g.sha) { db.run("DELETE FROM settings WHERE k='upd_go'"); tell('Новата версия не тръгна и върнах старата. Нищо не е загубено.'); check(); }
  }
  async function saveKey(key) {
    if (!key) { db.run("DELETE FROM settings WHERE k='upd_key'"); return set({ s: 'idle' }); }
    if (!/^github_pat_\w{20,}$/.test(key)) return 'Ключът започва с github_pat_ и важи само за едно repo. Друг вид не приемам.';
    try {
      await gh(`/repos/${REPO}`, { key });
      // Ключ, който отваря и други частни repo-та, не бива да стои на чужд компютър.
      const l = await gh('/user/repos?visibility=private&per_page=5', { key }).catch(() => []); if (Array.isArray(l) && l.some(r => String(r.full_name).toLowerCase() !== REPO.toLowerCase())) return 'Този ключ отваря и други repo-та. Направи нов само за това на Jarvis.';
    } catch (e) { return e.message; }
    db.set('upd_key', key); await check();
  }
  return { check, saveKey, after, go: () => { if (!can) return 'Таблото не е пуснато през start.mjs, затова не мога да го обновя оттук.'; if (!token()) return 'Първо сложи ключа за обновления.'; if (busy) return 'Вече работя по това.'; go(); return ''; },
    view: () => ({ s: st.s, err: st.err || '', notes: st.notes || [], bad: !!st.bad, at: st.at || 0, key: !!token(), ver: version.slice(0, 7) }) };
}
