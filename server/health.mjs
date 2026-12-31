// Състояние: казва какво ще спре, преди да е спряло, и какво точно да направи Семир.
// Много предупреждения значат нула прочетени. Затова: неизвестното се премълчава, затвореният лаптоп е нормално нещо,
// всяко нещо се казва веднъж и пак само ако се влоши или след седмица, а нощем се чака утрото.
import { readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sha } from './auth.mjs';
import { SRC } from './flows.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), MIN = 60e3, HOUR = 60 * MIN, DAY = 24 * HOUR, GB = 1e9, EVERY = 5 * MIN;
const J = s => { try { return JSON.parse(s) || {}; } catch { return {}; } };
const MONTHS = ['януари', 'февруари', 'март', 'април', 'май', 'юни', 'юли', 'август', 'септември', 'октомври', 'ноември', 'декември'];
const many = (n, one, more) => `${n} ${n === 1 ? one : more}`;
const size = b => b < 1e6 ? 'под 1 MB' : b < GB ? `${Math.round(b / 1e6)} MB` : `${b < 10 * GB ? String(Math.round(b / 1e8) / 10).replace('.', ',') : Math.round(b / GB)} GB`;
const rest = b => `${size(b) === '1 GB' ? 'остава' : 'остават'} ${size(b)}`;
const ago = ms => ms < HOUR ? many(Math.max(1, Math.round(ms / MIN)), 'минута', 'минути') : ms < 2 * DAY ? many(Math.round(ms / HOUR), 'час', 'часа') : many(Math.round(ms / DAY), 'ден', 'дни');
const who = d => d.name === 'Настолен' ? 'Настолният' : d.name, on = d => ({ 'Настолен': 'Настолния', 'Другият лаптоп': 'Другия лаптоп' })[d.name] || d.name;
const APP = { claude: 'Claude', codex: 'ChatGPT' };
const isWin = d => { const os = J(d.info).os; return os ? String(os).startsWith('win') : d.kind === 'win'; };   // лаптопът може да е и Windows, и Mac
const how = (p, d) => `Отвори ${isWin(d) ? 'PowerShell' : 'Terminal'} там, напиши ${isWin(d) ? '& "$HOME\\.jarvis\\vhod.cmd"' : '~/.jarvis/vhod'} и влез.`;

export function makeHealth(db, core, { data, upd, backup, tele, notify, changed }) {
  const ver = sha(readFileSync(join(HERE, '..', 'agent', 'agent.mjs'))).slice(0, 16), ask = new Map();   // ask: кой компютър през колко време да бъде питан пак за входа си
  let next = Date.now() + MIN;   // след рестарт компютрите имат минута да се обадят, преди някой да бъде броен за изключен
  const dayOf = ms => { const [, m, d] = core.local(ms).date.split('-'); return `${+d} ${MONTHS[m - 1]}`; };
  const soon = (ms, now) => `${core.local(ms).date === core.local(now).date ? 'днес' : 'утре'} в ${core.local(ms).time.replace(/^0/, '')}`;
  const level = k => db.get('SELECT level FROM alerts WHERE k=?', k)?.level || 0;
  const diskSt = s => !s.total ? 0 : s.free < GB ? 2 : s.free < Math.max(2 * GB, Math.min(s.total / 10, 5 * GB)) ? 1 : 0;

  // Ключ → находка (има проблем) или null (проверено, наред). Липсва ли ключът, не се знае: мълчи се и нищо не се променя.
  // st: колко е зле, за „казва се пак само ако се влоши“; night: казва се и нощем; back: какво се е оправило; mute: само се вижда, защото Семир няма какво да направи.
  function look(now) {
    const m = new Map(), put = (k, x) => m.set(k, x || null), sp = backup.space(), ds = core.devices();
    if (sp.total) {
      const st = diskSt(sp), left = rest(sp.free);
      put('disk', st && { st, level: st, night: sp.free < GB / 2, back: 'мястото на сървъра', act: { a: '', v: '' }, ...(st === 2 ? { t: `На сървъра няма място: ${left}.`, d: 'Пиши на Zevs веднага. Нови файлове не се приемат, а скоро може да спре и всичко друго.' } : { t: `Дискът на сървъра е почти пълен: ${left}.`, d: 'Пиши на Zevs да добави място. Засега всичко работи.' }) });
    }
    const outs = core.limits?.logins?.() || [];
    for (const d of ds) {
      const i = J(d.info), live = core.online(d), act = { a: 'device', v: d.id }, off = now - d.seen;
      // За изключен компютър важи последното, което се знае, но до седмица, и по него не се пише нищо ново.
      const pc = (k, x) => live ? put(k, x) : x && off < 7 * DAY && put(k, { ...x, idle: 1 });
      if (typeof i.free === 'number') pc('free:' + d.id, i.free < 5 && { st: i.free < 1 ? 2 : 1, level: 1, act, back: `мястото на ${on(d)}`, t: `На ${on(d)} ${rest(i.free * GB)} свободно място.`, d: 'Освободи място там, за да не спрат задачите му.' });
      pc('bad:' + d.id, i.bad === ver && { st: 1, level: 2, act: { a: 'update', v: '' }, back: `програмата на ${on(d)}`, t: `${who(d)} не прие новата версия и не взима задачи.`, d: upd.view().back ? 'Натисни „Върни предишната версия“ в Още, Версия и пиши на Zevs.' : 'Пиши на Zevs.' });
      for (const p of ['claude', 'codex']) {
        const k = p + ':' + d.id, l = J(d.info).login?.[p], said = outs.some(o => o.p === p && o.dev === d.id), left = l?.exp > 0 ? l.exp - now : 0;
        if (!i[p]) continue;
        const x = { act: { a: 'login', v: { p, dev: d.id } }, back: `входът в ${APP[p]} на ${on(d)}` };
        // Codex, с който тук никога не е работено, не е проблем, докато никой не го чака.
        if (said || (l?.in === false && (p === 'claude' || db.get("SELECT 1 FROM tasks WHERE device=? AND provider='codex' AND (tokens>0 OR status='queue')", d.id)))) pc(k, { ...x, st: 3, level: 2, said, t: `${APP[p]} на ${on(d)} не е влязъл в акаунта.`, d: how(p, d) });
        else if (l?.in !== true) continue;
        else if (left) pc(k, left <= 5 * DAY && { ...x, st: left <= 0 ? 3 : left <= DAY ? 2 : 1, level: left <= DAY ? 2 : 1, t: `Входът в ${APP[p]} на ${on(d)} ${left <= 0 ? 'е изтекъл' : `изтича ${left <= DAY ? soon(l.exp, now) : 'на ' + dayOf(l.exp)}`}.`, d: how(p, d) });
        else if (p === 'codex' || level(k) > 2) pc(k, null);   // Claude понякога спира да казва срока: тогава досегашното предупреждение не се отменя
      }
      // Изключен компютър е проблем само ако задача чака точно него.
      const n = live || off < 30 * MIN || db.cfg('hold') ? 0 : db.get("SELECT count(*) c FROM tasks WHERE device=? AND (status='run' OR (status='queue' AND (pinned=1 OR session<>''))) AND not_before<=?", d.id, now).c;
      put('off:' + d.id, n && { st: 1, level: 1, act, at: d.seen, t: `${who(d)} е изключен, а ${many(n, 'задача чака', 'задачи чакат')} точно него.`, d: 'Включи го и го остави отворен. ' + (n === 1 ? 'Ще продължи сама.' : 'Ще продължат сами.'), say: `${who(d)} е изключен от ${ago(off)}, а ${many(n, 'задача чака', 'задачи чакат')} точно него.` });
    }
    const b = backup.view(now); put('backup', !b.ok && { st: 1, level: 2, back: 'копието на данните', act: { a: '', v: '' }, t: `От ${ago(now - b.at)} няма ново копие на данните: ${b.err}.`, d: 'Пиши на Zevs. Данните са си тук, но няма ново резервно копие.' });
    const u = upd.view(), no = u.s === 'err' && /^(Ключът|Този ключ)/.test(u.err), left = u.exp > 0 ? u.exp - now : Infinity, key = { act: { a: 'update', v: '' }, back: 'ключът за обновления', d: 'Поискай нов от Zevs и го сложи в Още, Версия.' };
    if (u.key) { if (no || left <= 0) put('key', { ...key, st: 2, level: 2, t: 'Ключът за обновления вече не важи.' }); else if (left <= 14 * DAY) put('key', { ...key, st: 1, level: 1, t: `Ключът за обновления изтича на ${dayOf(u.exp)}.` }); else if (['same', 'new'].includes(u.s)) put('key', null); }
    const t = tele.view(); if (t.s === 'on') put('tg', null); if (t.s === 'err') put('tg', { st: 1, level: 1, back: 'Telegram', act: { a: 'tg', v: '' }, mute: /Пробвам пак сам/.test(t.err), t: 'Telegram не получава известията ми.', d: t.err || 'Свържи го пак от Още, Настройки.' });
    for (const [src, f] of Object.entries(db.cfg('feeds', {}))) {
      const d = ds.find(d => d.id === f.dev); if (!d || !SRC[src] || !core.online(d) || !db.get('SELECT 1 FROM chats WHERE src=? AND watch=1', src)) continue;
      const name = src === 'win' ? 'Известията от Windows' : SRC[src];
      put('feed:' + src, (f.err || now - Math.max(f.seen || 0, f.at || 0) > 30 * MIN) && { st: 1, level: 1, act: { a: 'feed', v: src }, back: src === 'win' ? 'известията от Windows' : `четенето на ${name}`, t: `${name} не се ${src === 'win' ? 'четат' : 'чете'} на ${on(d)}.`, d: f.err === 'NOACCESS' ? 'Компютърът иска разрешение. Стъпките са в Още, Чатове.' : f.err === 'ENC' ? 'Тази версия на Viber шифрова историята си. Включи „Известия от Windows“ от Още, Чатове.' : 'Рестартирай този компютър. Ако и после не тръгне, пиши на Zevs.' });
    }
    return m;
  }

  // Брои се чак при две поредни проверки, и като проблем, и като оправено. Така кратко прекъсване не вдига шум.
  function judge(now) {
    const m = look(now), n = core.local(now).time; ask.clear();
    for (const x of m.values()) if (x?.act?.a === 'login') ask.set(x.act.v.dev, Math.min(ask.get(x.act.v.dev) || HOUR, x.st > 2 ? 5 * MIN : HOUR));
    const day = n >= '08:00' && n < '21:30', tell = [], back = []; let moved = false;
    for (const [k, x] of m) if (x) db.run("INSERT OR IGNORE INTO alerts(k,since,data) VALUES(?,?,'{}')", k, now);
    for (const r of db.all('SELECT * FROM alerts')) {
      const x = m.get(r.k); if (x === undefined || x?.idle) continue;
      const o = J(r.data), a = o.raw || 0, b = x?.st || 0, lv = a && b ? Math.min(a, b) : a || b ? r.level : 0;
      let { told, told_level: tl } = r;   // tl под нулата: казано е и се е оправило
      if (lv && lv === b && lv < tl && now - told >= DAY) tl = lv;   // станало е по-леко и е останало така: ново влошаване пак се казва
      if (lv && lv === b && !x.said && !x.mute && (day || x.night) && (lv > Math.abs(tl) || now - told >= (tl > 0 ? 7 : 1) * DAY)) { told = now; tl = lv; o.back = x.back || ''; tell.push({ k: r.k, ...x }); }
      if (!lv && tl > 0 && (day || !o.back)) { tl = -tl; if (o.back) back.push(o.back); }
      moved ||= !lv !== !r.level;
      db.run('UPDATE alerts SET level=?,since=?,told=?,told_level=?,data=? WHERE k=?', lv, lv && !r.level ? now : r.since, told, tl, JSON.stringify({ ...o, raw: b }), r.k);
    }
    // Първо е записано, че е казано, и чак тогава се праща: прекъсване по средата не го повтаря.
    const text = l => l.length === 1 ? `${l[0].say || l[0].t}\n${l[0].d}` : `${l.length} неща искат внимание:\n${l.map(x => `• ${x.say || x.t} ${x.d}`).join('\n')}`;
    const send = (l, f) => l.length && f(text(l));
    send(tell, s => core.say(s, 'health')); send(tell.filter(x => x.k !== 'tg'), s => notify(s, {}));
    if (back.length) { const s = `Пак е наред: ${back.join(', ')}.`; core.say(s, 'health'); notify(s, {}); }
    if (moved) changed();
  }

  // Маха се само технически остатък, веднъж на ден и чак когато има прясно добро копие.
  function clean(now) {
    const day = core.local(now).date; if (db.cfg('clean_last') === day || backup.view(now).last !== day) return; db.set('clean_last', day);
    db.run("DELETE FROM log WHERE task IN(SELECT id FROM tasks WHERE status IN('done','off') AND max(coalesce(finished,0),coalesce(signal,0),coalesce(created,0))<?)", now - 180 * DAY);
    // Качен файл, който два дни не е влязъл в нито едно съобщение, задача или решение, е отказан.
    for (const f of db.all("SELECT id FROM files WHERE src='semir' AND msg=0 AND coalesce(task,'')='' AND at<?", now - 2 * DAY)) {
      if (db.get('SELECT 1 FROM tasks WHERE instr(files,?1) UNION ALL SELECT 1 FROM once WHERE instr(files,?1) UNION ALL SELECT 1 FROM approvals WHERE instr(files,?1) UNION ALL SELECT 1 FROM messages WHERE instr(data,?1) UNION ALL SELECT 1 FROM settings WHERE instr(v,?1) LIMIT 1', f.id)) continue;
      try { rmSync(join(data, 'files', f.id), { force: true }); db.run('DELETE FROM files WHERE id=?', f.id); } catch (e) { console.error('Почистване:', e); }   // зает файл на Windows: утре пак
    }
    for (const x of readdirSync(join(data, 'files'))) if (x.endsWith('.part') && now - statSync(join(data, 'files', x)).mtimeMs > 2 * DAY) rmSync(join(data, 'files', x), { force: true });   // качване, прекъснато от рестарт
    db.raw.exec('PRAGMA wal_checkpoint(TRUNCATE)');
  }
  function tick(now = Date.now()) {
    if (now < next && next - now <= EVERY) return; next = now + EVERY;
    for (const f of [judge, clean]) try { f(now); } catch (e) { console.error('Състояние:', e); }
  }
  // Показва се само потвърденото (при две проверки или от самата работа), но с пресните думи и числа. Оправеното изчезва веднага. Почти пълният диск не чака: потвърждението може да няма къде да се запише.
  function state(now = Date.now()) {
    try { const open = new Set(db.all('SELECT k FROM alerts WHERE level>0').map(r => r.k)); return [...look(now)].filter(([k, x]) => x && (x.said || open.has(k) || (k === 'disk' && x.night))).map(([k, x]) => ({ k, level: x.level, t: x.t, d: x.d, act: x.act, at: x.at || 0 })).sort((a, b) => b.level - a.level); }
    catch (e) { console.error('Състояние:', e); return []; }
  }

  /* ---------- „Провери всичко“ ---------- */
  const asks = new Map(), asked = new Map();   // компютър → чака ли се отговор; кога последно е питан сам
  // Вика се при всяка заявка на компютъра. true = прати му probe. Следващата му заявка вече носи пресните данни.
  // Докато има какво да се оправи по входа, се пита и сам: влезе ли Семир, предупреждението изчезва без бутон.
  function probe(dev, now = Date.now()) {
    const a = asks.get(dev);
    if (a) { if (!a.sent) return a.sent = true; asks.delete(dev); a.yes(true); return false; }
    if (!ask.has(dev) || now - (asked.get(dev) || 0) < ask.get(dev)) return false;
    asked.set(dev, now); return true;
  }
  const within = (p, ms) => { let t; return Promise.race([p, new Promise(r => { t = setTimeout(r, ms, null); })]).finally(() => clearTimeout(t)); };
  let busy = null, done = 0, rows = [];
  function check({ ms = 10e3, pause = 30e3 } = {}) {
    if (busy) return busy; if (Date.now() - done < pause) return Promise.resolve(rows);
    return busy = all(ms).then(r => rows = r).finally(() => { busy = null; done = Date.now(); });
  }
  async function all(ms) {
    const now = Date.now(), one = async (t, f) => { try { const [ok, d] = await f(); return { t, ok, d }; } catch (e) { console.error('Проверка:', e); return { t, ok: false, d: 'Проверката не стана. Опитай пак след малко.' }; } };
    const SLOW = [null, 'Не отговори навреме. Опитай пак след малко.'];
    return Promise.all([
      one('База данни', () => db.raw.prepare('PRAGMA quick_check').get().quick_check === 'ok' ? [true, `Наред е, ${size(bytes())}.`] : [false, 'Повредена е. Не прави нищо друго и пиши на Zevs веднага.']),
      one('Място на сървъра', () => { const s = backup.space(); return s.total ? [!diskSt(s), `Свободни са ${size(s.free)} от ${size(s.total)}.${diskSt(s) ? ' Пиши на Zevs да добави място.' : ''}`] : [null, 'Сървърът не казва колко място има.']; }),
      one('Нощно копие', () => { const v = backup.view(); return [v.last ? v.ok : v.err ? false : null, v.text]; }),
      one('Telegram', async () => {
        if (!['on', 'err'].includes(tele.view().s)) return [null, 'Не е свързан. Свързва се от Още, Настройки.'];
        if (await within(Promise.resolve(tele.check()).then(() => 1), ms) === null) return SLOW;
        const v = tele.view(); return v.s === 'on' ? [true, 'Свързан е.'] : [false, v.err || 'Не отговаря. Свържи го пак от Още, Настройки.'];
      }),
      one('Обновления', async () => {
        if (!upd.view().key) return [null, 'Още няма ключ. Слага се от Още, Версия.'];
        if (await within(Promise.resolve(upd.check()).then(() => 1), ms) === null) return SLOW;
        const v = upd.view(); return v.s === 'err' ? [false, v.err] : [true, `${v.s === 'new' ? 'Има нова версия. Виж я в Още, Версия.' : 'Това е последната версия.'}${v.exp ? ` Ключът важи до ${dayOf(v.exp)}.` : ''}`];
      }),
      ...core.devices().map(d => one(d.name, async () => {
        if (!core.online(d)) return [null, d.seen ? `Изключен е. Последно се обади преди ${ago(now - d.seen)}.` : 'Още не се е обаждал.'];
        const got = within(new Promise(yes => asks.set(d.id, { yes })), ms); changed(); if (!await got) { asks.delete(d.id); return [null, 'Не отговори. Опитай пак след малко.']; }
        const i = J(core.devices().find(x => x.id === d.id)?.info), l = i.login || {}, out = [];
        const say = (p, n) => { const s = l[p] || {}; if (!i[p]) out.push(`${n} липсва.`); else if (s.in === false) out.push(`${n} не е влязъл в акаунта. ${how(p, d)}`); else out.push(s.in ? `${n} е влязъл${s.exp > now ? ' до ' + dayOf(s.exp) : ''}.` : `${n} е инсталиран.`); };
        say('claude', 'Claude'); say('codex', 'Codex'); const low = typeof i.free === 'number' && i.free < 5, bad = i.bad === ver;
        if (typeof i.free === 'number') out.push(`Свободни са ${size(i.free * GB)}.`); if (bad) out.push('Не прие новата версия. Пиши на Zevs.');
        return [!(low || bad || l.claude?.in === false || (!i.claude && !i.codex)), out.join(' ')];
      })),
    ]);
  }

  /* ---------- „Копирай за Zevs“ ---------- */
  // Последните грешки на сървъра: само файл, ред и код. Самият текст може да носи чужди думи, затова изобщо не се пази.
  const errs = [], mine = new Set(readdirSync(HERE)), log = console.error;
  console.error = (...a) => {
    for (const e of a) if (e instanceof Error) {
      const at = String(e.stack).split('\n').map(l => /^\s+at .*[\\/]server[\\/]([\w-]+\.mjs):(\d+):\d+\)?$/.exec(l)).find(x => x && mine.has(x[1])), code = [e.code, e.cause?.code].find(c => /^(E[A-Z]{3,20}|ERR_[A-Z_]{3,40}|UND_ERR_[A-Z_]{3,40})$/.test(c)) || '';
      errs.push([Date.now(), `${at ? `${at[1]}:${at[2]}` : 'друго'}${code ? ' ' + code : ''}${Number.isInteger(e.errcode) ? ' ' + e.errcode : ''}`]); if (errs.length > 5) errs.shift();
    }
    log(...a);
  };
  const bytes = () => { const p = k => db.raw.prepare('PRAGMA ' + k).get()[k]; return p('page_count') * p('page_size'); };
  // Само числа, версии, да/не и думи от този файл. Нищо от базата не влиза, без да е минало през num, v, date или готов списък.
  function diag(now = Date.now()) {
    const num = x => Number.isFinite(+x) ? +x : 0, v = x => /\d+(\.\d+){1,3}/.exec(String(x))?.[0] || 'няма', date = x => /^\d{4}-\d\d-\d\d$/.test(x) ? x : 'няма', hash = x => /^[0-9a-f]{7,40}$/.test(x) ? x.slice(0, 7) : '', pick = (o, k, no = '?') => Object.hasOwn(o, String(k)) ? o[k] : no;
    const l = core.local(now), sp = backup.space(), b = backup.view(now), u = upd.view(), count = (q, ...a) => num(db.get(q, ...a).c), st = s => count('SELECT count(*) c FROM tasks WHERE status=?', s);
    const why = { лимит: 0, вход: 0, пазач: 0, 'спря да отговаря': 0, друго: 0 };
    for (const t of db.all("SELECT last FROM tasks WHERE status='error' AND max(coalesce(signal,0),coalesce(created,0))>?", now - DAY)) why[/лимит|претоварен/i.test(t.last) ? 'лимит' : /влязъл|влез/i.test(t.last) ? 'вход' : /пазач/i.test(t.last) ? 'пазач' : /спря да отговаря/i.test(t.last) ? 'спря да отговаря' : 'друго']++;
    const bad = Object.entries(why).filter(x => x[1]).map(x => x.join(' ')), open = state(now).map(a => pick({ disk: 'диск', free: 'място на компютър', bad: 'отказана версия', claude: 'вход Claude', codex: 'вход Codex', off: 'изключен', backup: 'копие', key: 'ключ', tg: 'Telegram', feed: 'чатове' }, a.k.split(':')[0]) + ' ' + num(a.level));
    const inn = x => x?.in === true ? `влязъл${num(x.exp) ? `, още ${Math.floor((num(x.exp) - now) / DAY)} дни` : ''}` : x?.in === false ? 'не е влязъл' : 'вход неизвестен';
    return [
      `JARVIS, ${l.date} ${l.time}`,
      `Версия: ${hash(u.ver) || 'инсталираната'}. Програма: ${ver}. Обновления: ${pick({ idle: 'без проверка', same: 'последна', new: 'има нова', work: 'обновява се', err: 'грешка' }, u.s)}, ключ ${u.key ? 'има' : 'няма'}${num(u.exp) ? `, още ${Math.floor((num(u.exp) - now) / DAY)} дни` : ''}`,
      `Сървър: Node ${process.versions.node}, ${process.platform}, работи от ${ago(process.uptime() * 1000)}`,
      `База: ${size(bytes())}. Свободно: ${sp.total ? `${size(sp.free)} от ${size(sp.total)}` : 'неизвестно'}`,
      `Копие: ${date(b.last)}, ${b.ok ? 'наред' : 'проблем'}`,
      `Telegram: ${pick({ '': 'не е свързан', pair: 'чака код', on: 'свързан', err: 'грешка' }, tele.view().s)}${/\b[45]\d\d\b/.exec(tele.view().err)?.[0].replace(/^/, ' ') || ''}`,
      ...core.devices().map((d, n) => { const i = J(d.info); return `Компютър ${n + 1} (${isWin(d) ? 'Windows' : 'Mac'}): ${core.online(d) ? 'на линия' : d.seen ? `изключен от ${ago(now - num(d.seen))}` : 'не се е обаждал'}, Claude ${v(i.claude)} (${inn(i.login?.claude)}), Codex ${v(i.codex)} (${inn(i.login?.codex)}), свободни ${typeof i.free === 'number' ? size(i.free * GB) : '?'}, копие ${date(i.have)}${i.bad === ver ? ', отказа новата версия' : ''}`; }),
      `Задачи: вървят ${st('run')}, на опашка ${st('queue')}, чакат решение ${st('wait')}, на пауза ${st('pause')}, спрели ${st('error')}${db.cfg('hold') === true ? ', всичко е спряно' : ''}`,
      `За 24 часа: готови ${count("SELECT count(*) c FROM tasks WHERE status='done' AND finished>?", now - DAY)}${bad.length ? `, спрели: ${bad.join(', ')}` : ''}`,
      `Внимание: ${open.join(', ') || 'няма'}`,
      `Последни грешки: ${errs.map(([at, s]) => `${s} (${core.local(at).time})`).join(', ') || 'няма'}`,
    ].join('\n');
  }
  return { tick, state, diag, check, probe };
}
