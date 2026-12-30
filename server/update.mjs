// Обновяване от GitHub: има ли нова версия, какво е новото, бутон, който я слага, и бутон, който връща предишната.
// Клонът gotovo се мести само след минали тестове (.github/workflows/proverki.yml или test/vsichki.mjs --pusni), затова тук идват само проверени версии.
// Сваля се файл по файл и всеки се сверява с отпечатъка му в git. Нищо от работещата версия не се презаписва.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, statfsSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

export const RESTART = 75, REPO = process.env.UPDATE_REPO || 'Kerozov/jarvis-semir', BRANCH = process.env.UPDATE_BRANCH || 'gotovo';
const GH = process.env.GITHUB_API || 'https://api.github.com', FILE = /^(server|agent)\/(?:[\w-][\w.-]*\/)*[\w-][\w.-]*$/, SHA = /^[0-9a-f]{40}$/, SAVED = ['versia.json', 'versia-kopie.json'];

export const versionDir = (data, v) => { if (!SHA.test(v)) throw new Error('Невалидна версия.'); return join(data, 'versii', v); };
// now: коя върви; prev: предишната; trial: now е още на проба (във файла е нейният номер: пазачът от първата версия познава само него); bad: коя не тръгна. Празен номер е версията, сложена на ръка.
// Пазачът чете това с кода, с който е инсталиран, затова полетата не се преименуват. Вторият файл е за случай, че първият се повреди.
export function readState(data) {
  for (const f of SAVED) try { const { now, prev, trial, bad } = JSON.parse(readFileSync(join(data, f), 'utf8')); if ([now, prev, bad].every(v => v === '' || SHA.test(v))) return { now, prev, trial: !!trial, bad }; } catch { /* няма го или е повреден */ }
  return { now: '', prev: '', trial: false, bad: '' };
}
export function writeState(data, s) {
  const put = f => { const to = join(data, f); writeFileSync(to + '.tmp', JSON.stringify(s), { flush: true }); renameSync(to + '.tmp', to); };
  put(SAVED[0]); try { put(SAVED[1]); } catch { /* важен е първият */ }
}
const blobSha = b => createHash('sha1').update(`blob ${b.length}\0`).update(b).digest('hex'), size = f => { try { return statSync(f).size; } catch { return 0; } };

// Отпечатъците на файловете, които вървят сега: така се знае дали кодът е същият, дори да е сложен на ръка.
function localTree(app) {
  const out = {}, walk = d => { for (const e of readdirSync(join(app, d), { withFileTypes: true })) { const p = `${d}/${e.name}`; if (e.isDirectory()) walk(p); else if (FILE.test(p)) out[p] = blobSha(readFileSync(join(app, p))); } };
  walk('server'); walk('agent'); return out;
}
const TZ = process.env.JARVIS_TZ || 'Europe/Sofia', clock = (at, o) => Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23', ...o }).formatToParts(at).map(p => [p.type, p.value]));
const when = at => { const d = clock(at, { day: '2-digit', month: '2-digit' }); return `${d.day}.${d.month} в ${d.hour}:${d.minute}`; };   // 30.12 в 14:06
const awake = () => { const d = clock(Date.now()), t = `${d.hour}:${d.minute}`; return t >= '08:00' && t < '21:30'; };   // нощем не му се пише за версии
const refused = t => Object.assign(new Error(t), { key: true }), odd = () => new Error('GitHub върна нещо неочаквано. Опитай пак след малко.');

export function makeUpdater({ db, data, app, version, changed, tell, backup, stop, free = () => { try { const s = statfsSync(data); return s.bavail * s.bsize; } catch { return Infinity; } } }) {
  const local = localTree(app), can = process.env.JARVIS_KEEPER === '1', BASE = process.env.JARVIS_BASE, token = () => db.cfg('upd_key', ''), forget = (...k) => { for (const x of k) db.run('DELETE FROM settings WHERE k=?', x); };
  let st = { s: 'idle' }, last = null, work = false, job = null, no = 0, mine = '', back_ = null;   // st.s: idle, same, new, err; last: последният добър отговор на GitHub
  const set = x => { st = x; changed(); };
  // Проверка и обновяване никога не вървят едновременно.
  async function alone(f) { while (job) await job.catch(() => {}); job = f(); try { return await job; } finally { job = null; } }

  async function gh(path, { raw = false, key = token() } = {}) {
    let r, b; try { r = await fetch(GH + path, { headers: { accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', 'user-agent': 'jarvis', authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(30e3) }); b = Buffer.from(await r.arrayBuffer()); }
    catch { throw new Error('Няма връзка с GitHub. Опитай пак след малко.'); }
    const till = Date.parse(r.headers.get('github-authentication-token-expiration') || ''); if (till > 0 && key === token() && till !== db.cfg('upd_exp', 0)) db.set('upd_exp', till);
    if (r.status === 401) throw refused('Ключът за обновления е изтекъл или не важи. Поискай нов от Zevs.');
    if (r.status === 429 || (r.status === 403 && (r.headers.get('x-ratelimit-remaining') === '0' || /rate limit/i.test(b)))) throw new Error('GitHub отказа засега. Опитай пак след час.');
    if ([403, 404, 409].includes(r.status)) throw refused('Ключът не отваря новите версии на Jarvis. Поискай нов от Zevs.');
    if (!r.ok) throw new Error(`GitHub върна грешка ${r.status}. Опитай пак след малко.`);
    if (raw) return b; try { return JSON.parse(b); } catch { throw odd(); }
  }
  const head = async key => { const c = await gh(`/repos/${REPO}/commits/${BRANCH}?per_page=1`, { key }), root = c.commit?.tree?.sha; if (!SHA.test(c.sha) || !SHA.test(root)) throw odd(); return { sha: c.sha, root, at: Date.parse(c.commit.committer?.date) || 0 }; };
  const tree = async root => { const t = await gh(`/repos/${REPO}/git/trees/${root}?recursive=1`); if (t.truncated) throw new Error('Новата версия е непълна. Не я слагам.'); return (t.tree || []).filter(x => x.type !== 'tree' && /^(server|agent)\//.test(x.path)); };
  const log = async (of, path = '') => (await gh(`/repos/${REPO}/commits?sha=${of}&per_page=100${path && '&path=' + path}`)).filter(x => SHA.test(x.sha));
  const touch = async of => new Set([...await log(of, 'server'), ...await log(of, 'agent')].map(x => x.sha));   // само те сменят нещо при Семир
  const same = files => files.length === Object.keys(local).length && files.every(f => local[f.path] === f.sha);

  // Кога е писан кодът, който върви: най-новата дата на файл. Копиране без запазени дати я прави по-късна, тоест сгрешеното е към „нищо не се предлага“.
  const born = () => Math.max(0, ...Object.keys(local).map(p => { const s = statSync(join(app, p)); return Math.min(s.mtimeMs, s.ctimeMs); }));
  // Върви ли тук нещо по-ново от готовото: тогава няма какво да се предлага. Сложената на ръка версия няма номер, затова се търси коя от качените е същата.
  async function ahead(h) {
    const all = await log('main'), at = s => all.findIndex(x => x.sha === s);
    if (!version && !mine) { const hot = await touch('main'); for (const x of all.filter(x => hot.has(x.sha)).slice(0, 40)) if (same(await tree(x.commit.tree.sha))) { mine = x.sha; date('', Date.parse(x.commit.committer?.date)); break; } }
    const here = at(version || mine), goal = at(h.sha); if (here >= 0) return goal < 0 || here < goal;
    // GitHub не познава този код: сложен е на ръка, преди да е качен. Тогава решават датите, а при съмнение се мълчи: „новата версия“ щеше да го върне назад.
    return !(h.at > ((version && dates()[version]) || born()));
  }
  // Новото спрямо това, което върви. Връща null, ако няма по-ново.
  async function look(h) {
    if (h.sha === version) return null; const files = await tree(h.root); if (same(files)) return null;
    if (files.length > 300 || files.reduce((n, f) => n + (f.size || 0), 0) > 30e6 || files.some(f => !FILE.test(f.path) || f.path.includes('..') || !/^100/.test(f.mode) || !SHA.test(f.sha))) throw new Error('Новата версия съдържа неочаквани файлове. Не я слагам.');
    for (const f of ['server/server.mjs', 'server/start.mjs', 'agent/agent.mjs']) if (!files.some(x => x.path === f)) throw new Error('Новата версия е непълна. Не я слагам.');
    if (await ahead(h)) return null;
    const list = await log(h.sha), hot = await touch(h.sha), at = list.findIndex(x => x.sha === (version || mine));
    const notes = list.slice(0, at < 0 ? 5 : at).filter(x => hot.has(x.sha) && (x.parents || []).length < 2).map(x => String(x.commit?.message || '').split('\n')[0].replace(/\s*\[[a-z]+ [a-z]+\]/gi, '').replace(/\s*\(#\d+\)$/, '').trim().slice(0, 160)).filter(Boolean);
    return { files, notes: notes.length ? notes : ['Дребни подобрения.'] };
  }
  const found = (h, n) => { last = { s: n ? 'new' : 'same', sha: h.sha, notes: n?.notes, bad: n ? why(h.sha) : '', at: Date.now() }; set(last); };
  const why = sha => [readState(data).bad, db.cfg('upd_fail')].includes(sha) ? 'Последния път тя не тръгна и останах на старата. Можеш да опиташ пак.' : db.cfg('upd_skip') === sha ? 'Ти се върна от тази версия. Можеш да я сложиш пак, когато поискаш.' : '';

  // quiet: редовната проверка. Докато клонът стои на място, тя е една заявка, а кратко прекъсване на мрежата не скрива вече намереното.
  async function check({ quiet = false } = {}) {
    if (work || (quiet && job)) return view(); if (!token()) { last = null; if (st.s !== 'idle') set({ s: 'idle' }); return view(); }
    await alone(async () => {
      try {
        const h = await head(); if (last?.sha === h.sha) { last = { ...last, at: Date.now() }; set(last); } else found(h, await look(h));
        no = 0; if (quiet) offer();
      } catch (e) {
        no = e.key ? no + 1 : 0; if (quiet && last && no < 2) return; set({ ...last, s: 'err', err: e.message, bad: '', key: !!e.key, at: Date.now() });   // за отказан ключ му пише „Състояние“ (health.mjs)
      }
    }); return view();
  }
  // Казва се веднъж, докато той не обнови, а не при всяко качване: бутонът и без това слага най-новата. Напомня се след седмица, а ако сложената не е била добра (тогава upd_told се забравя), веднага щом има следваща.
  function offer() {
    const t = db.cfg('upd_told') || {}; if (last.s !== 'new' || last.bad || t.sha === last.sha || !awake()) return;
    if (t.ver === version && Date.now() - t.at < 7 * 864e5) return;
    db.set('upd_told', { sha: last.sha, ver: version, at: Date.now() }); tell(`Има нова версия на Jarvis.\n${last.notes.slice(0, 5).map(x => '• ' + x).join('\n')}\nСлага се с един бутон в Още, Версия.`, 'upd', { sha: last.sha.slice(0, 7) });
  }

  /* ---------- смяна ---------- */
  const dates = () => db.cfg('upd_dates', {}), date = (v, at) => { const d = dates(); if (at > 0) db.set('upd_dates', { '': d[''], [version]: d[version], [v]: at }); };   // на инсталираната, сегашната и новата
  const dirOf = v => v ? versionDir(data, v) : BASE || '';
  // Към коя версия може да се върне: '' е сложената на ръка, null значи към никоя.
  const prior = () => { const s = readState(data), v = s.prev; return can && s.now === version && !s.trial && v !== version && v !== db.cfg('upd_skip') && (v || BASE) && existsSync(join(dirOf(v), 'server', 'server.mjs')) ? v : null; };   // старият пазач не казва къде е сложената на ръка
  const lookBack = () => { const v = prior(); back_ = v === null ? '' : dates()[v] ? when(dates()[v]) : v.slice(0, 7) || 'първата'; };
  const PROBA = join(data, 'proba'), clean = () => { try { rmSync(PROBA, { recursive: true, force: true }); } catch { /* следващия път */ } };
  function room(extra) { const f = join(data, 'jarvis.db'); if (free() < extra + 50e6 + 2.5 * (size(f) + size(f + '-wal'))) throw new Error('На сървъра няма достатъчно място за обновяване. Нищо не е променено.'); }

  // Версията тръгва встрани, върху копие на истинските данни. Ако не може, работещата изобщо не се спира.
  const start = dir => new Promise(done => {
    const env = { ...process.env, JARVIS_DATA: PROBA, JARVIS_REHEARSAL: '1', PORT: '0', HOST: '127.0.0.1' }; delete env.JARVIS_KEEPER; let up = false, err = '';
    const c = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', join(dir, 'server', 'server.mjs')], { env, stdio: ['ignore', 'ignore', 'pipe', 'ipc'], windowsHide: true });
    const t = setTimeout(() => c.kill('SIGKILL'), 45e3); c.stderr.on('data', x => err = (err + x).slice(-600)); c.on('message', m => { if (m?.up) { up = true; c.kill(); } }); c.on('error', e => err += e.message);
    c.on('close', () => { clearTimeout(t); if (!up) console.error('Пробата на версията:', err); done(up); });
  });
  async function rehearse(to, ...dirs) {
    const f = `predi-${(to || '0000000').slice(0, 7)}`, copy = join(PROBA, 'jarvis.db'), { DatabaseSync } = await import('node:sqlite'); backup(f); clean();
    try {
      mkdirSync(PROBA, { mode: 0o700 }); copyFileSync(join(data, 'backups', `${f}.db`), copy);
      const d = new DatabaseSync(copy); d.exec("DELETE FROM settings WHERE k IN('tg','eleven','upd_key')"); d.close();   // пробата няма с какво да пише навън
      for (const x of dirs) if (!await start(x)) return false; return true;
    } finally { clean(); }
  }
  // Записва се коя да тръгне и сървърът спира. Останалото е на пазача: пуска я на проба и връща тази, ако не издържи.
  function swap(to, info) {
    db.set('upd_go', { sha: to, ...info }); try { writeState(data, { now: to, prev: version, trial: to || true, bad: '' }); } catch (e) { forget('upd_go'); throw e; }
    try { for (const d of readdirSync(join(data, 'versii'))) if (d !== to && d !== version) rmSync(join(data, 'versii', d), { recursive: true, force: true }); } catch { /* другия път */ }
    setTimeout(stop, 400);
  }
  // Работи сам, екранът само гледа. Докато не е готово, сегашната версия не спира. f връща true, ако предстои смяна.
  function begin(f) {
    if (!can) return 'Таблото не е пуснато през start.mjs, затова не мога да го обновя оттук.'; if (work) return 'Вече работя по това. Изчакай малко.'; work = true; changed();
    alone(async () => {
      try { if (await f()) return; work = false; changed(); }
      catch (e) { if (!/[а-я]/i.test(e.message)) console.error('Обновяване:', e); work = false; if (last?.s === 'new') last.bad = why(last.sha); set({ ...last, s: 'err', err: /[а-я]/i.test(e.message) ? e.message : 'Обновяването не стана. Нищо не е променено.', bad: '', key: !!e.key, at: Date.now() }); }
    }); return '';
  }
  const go = () => !token() && can ? 'Първо сложи ключа за обновления.' : begin(async () => {
    const h = await head(), n = await look(h); found(h, n); if (!n) return false;
    const dir = versionDir(data, h.sha), nova = dir + '.nova'; room(n.files.reduce((s, f) => s + (f.size || 0), 0));
    try {
      rmSync(nova, { recursive: true, force: true }); const q = [...n.files];
      const one = async () => { for (let f; f = q.pop();) { const p = f.path.split('/'), to = join(nova, ...p), b = local[f.path] === f.sha ? readFileSync(join(app, ...p)) : await gh(`/repos/${REPO}/git/blobs/${f.sha}`, { raw: true }); mkdirSync(dirname(to), { recursive: true }); if (blobSha(b) !== f.sha) throw new Error('Свалянето е повредено. Опитай пак.'); writeFileSync(to, b, { flush: true }); } };
      await Promise.all([one(), one(), one(), one()]);
      // После тръгва и сегашната върху същото копие: ако новата не издържи, има къде да се върне.
      if (!await rehearse(h.sha, nova, app)) { db.set('upd_fail', h.sha); forget('upd_told'); throw new Error('Новата версия не мина пробата. Останах на старата.'); }
      rmSync(dir, { recursive: true, force: true }); renameSync(nova, dir);
    } catch (e) { rmSync(nova, { recursive: true, force: true }); throw e; }
    forget('upd_skip', 'upd_bad', 'upd_fail'); date(h.sha, h.at); swap(h.sha, { notes: n.notes }); return true;
  });
  const back = () => prior() === null && can ? 'Няма предишна версия, към която да се върна.' : begin(async () => {
    const to = prior(); if (to === null) return false; room(0);
    if (!await rehearse(to, dirOf(to))) throw new Error('Предишната версия не мина пробата. Останах на тази.');
    db.set('upd_skip', version); forget('upd_told'); swap(to, { back: 1 }); return true;
  });
  // След смяната: казва какво е станало. Новата версия се обажда чак когато пазачът я приеме.
  function after() {
    const g = db.cfg('upd_go'), s = readState(data); if (s.trial) return; lookBack(); const fell = !g && s.bad && s.bad !== db.cfg('upd_bad'), ok = g?.sha === version;
    if (s.bad) db.set('upd_bad', s.bad); if (!g && !fell) return; forget('upd_go'); if (!ok) forget('upd_told');
    if (fell) tell('Последната версия спираше сама и върнах предишната. Нищо не е загубено. Кажи на Zevs.');
    else if (g.back) tell(ok ? 'Върнах предишната версия. Задачите и разговорите са си тук. Ще ти кажа, когато излезе следваща.' : 'Предишната версия не тръгна и останах на тази. Нищо не е загубено.');
    else tell(ok ? `Обнових се.${g.notes?.length ? ' Новото:\n' + g.notes.slice(0, 8).map(x => '• ' + x).join('\n') : ''}` : 'Новата версия не тръгна и върнах старата. Нищо не е загубено.');
    last = null; check();
  }
  async function saveKey(k) {
    const key = String(k || '').trim(); if (!key) { forget('upd_key', 'upd_exp'); last = null; set({ s: 'idle' }); return ''; }
    if (!/^github_pat_\w{20,}$/.test(key)) return 'Ключът започва с github_pat_ и важи само за Jarvis. Друг вид не приемам.';
    try {
      await gh(`/repos/${REPO}`, { key });
      // Ключ, който отваря и други частни проекти, не бива да стои на чужд компютър.
      const l = await gh('/user/repos?visibility=private&per_page=5', { key }).catch(() => []); if (Array.isArray(l) && l.some(r => String(r.full_name).toLowerCase() !== REPO.toLowerCase())) return 'Този ключ отваря и други проекти в GitHub. Поискай от Zevs нов, само за Jarvis.';
      await head(key);   // ключ без право да чете кода отваря проекта, но не и версиите
    } catch (e) { return e.message; }
    forget('upd_exp'); db.set('upd_key', key); last = null; no = 0; check(); return '';
  }
  // bad: защо да внимава с тази версия; no: ключът е отказан; exp: до кога важи; back: от кога е предишната, ако може да се върне.
  const view = () => ({ s: work ? 'work' : st.s, err: st.err || '', notes: st.notes || [], sha: (st.notes && st.sha || '').slice(0, 7), bad: st.bad || '', at: st.at || 0, key: !!token(), no: !!st.key, exp: db.cfg('upd_exp', 0), back: back_, ver: version.slice(0, 7), date: dates()[version] ? when(dates()[version]) : '' });
  if (can) clean(); lookBack();
  if (process.env.JARVIS_REHEARSAL === '1') process.on('disconnect', () => process.exit(0));   // тук сме на проба: спре ли този, който я пусна, няма за кого да върви
  return { check, saveKey, after, go, back, view };
}
