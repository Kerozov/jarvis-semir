// „Веднъж“: напомняния и еднократни задачи. Напомнянето се записва и идва без модел, дори всички компютри да са изключени.
// Потвърждението винаги го пише кодът от записания час, а не моделът: каквото прочете Семир, това ще се случи.
import { id } from './db.mjs';
import { localToUtc, parseWhen, isRemind, noTime, sayWhen, REMIND } from './when.mjs';

const J = JSON.parse, MIN = 60e3, H = 36e5, MAX = 200;
const cut = (s, n) => { s = String(s ?? '').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
const up = s => s[0].toUpperCase() + s.slice(1), dot = s => s + (/[.!?…]$/.test(s) ? '' : '.');

export function makeOnce(db, { say, notify, createTask, local, tz = 'Europe/Sofia', changed, bot, clock = Date.now }) {
  const row = i => db.get('SELECT * FROM once WHERE id=?', String(i ?? '')), when = at => sayWhen(at, clock(), tz);

  // Кога: точен момент, „след N минути“ или дата и час. old е досегашният момент, ако само се мести.
  function moment({ date, time, at, minutes }, old = 0) {
    const now = clock(), n = local(now); let note = ''; at = Number(at) || 0; date = String(date ?? '').trim(); time = String(time ?? '').trim();
    if (!at && !time && Number(minutes) > 0) at = now + Number(minutes) * MIN;
    if (!at) {
      if (!date && !time) return { e: 'За кога да е?' };
      date ||= old ? local(old).date : n.date;
      if (!time && old) time = local(old).time;
      if (!time && date === n.date) return { e: 'В колко часа днес?' };
      if (!time) { time = '09:00'; note = ' Не каза час, затова сложих 09:00.'; }
      const d = /^(\d{4})-(\d\d?)-(\d\d?)$/.exec(date), t = /^(\d\d?):(\d\d)$/.exec(time);
      at = d && t ? localToUtc(+d[1], +d[2], +d[3], +t[1], +t[2], tz) : NaN; if (!at) return { e: 'Няма такава дата или час.' };
    }
    const l = at < now + 1830 * 24 * H ? local(at) : null; if (!l) return { e: 'Това е след повече от пет години. Провери датата.' };
    if (at < now - MIN) return { e: `${l.date === n.date ? `${l.time} вече мина` : 'Тази дата вече мина'}. За кога да го запиша?` };
    return { at, note };
  }
  const text = (o, note = '') => (o.kind === 'say' ? `Ще ти напомня ${when(o.at)}: ${dot(o.title)}` : `${up(when(o.at))} пускам „${o.title}“.`) + note;
  function add({ kind, title: t, brief = '', bot: b = '', client = '', files = [], ...x }) {
    kind = kind === 'task' ? 'task' : 'say'; t = cut(String(t || brief).trim().replace(/^че\s+/iu, ''), kind === 'say' ? 300 : 120); if (!t) return { e: 'Напиши какво.' };
    const m = moment(x); if (m.e) return m;
    b = kind === 'task' ? bot(b)?.id || 'strat' : ''; brief = cut(brief, 6000); client = cut(client, 60);
    // Два пъти едно и също (двойно натискане, повторено съобщение) остава един запис.
    let o = db.all("SELECT * FROM once WHERE status='open' AND kind=? AND abs(at-?)<?", kind, m.at, MIN).find(o => o.title.toLowerCase() === t.toLowerCase() && o.brief === brief && o.bot === b && o.client === client);
    if (!o) {
      if (db.get("SELECT count(*) c FROM once WHERE status='open'").c >= MAX) return { e: `Вече има ${MAX} записани неща. Махни някое от „Веднъж“.` };
      o = { id: id(6), at: m.at, kind, title: t, brief, bot: b, client, files: JSON.stringify(Array.isArray(files) ? files : []), created: clock() };
      db.insert('once', o); changed();
    }
    // Казва се само веднъж: без Telegram напомнянето излиза само тук.
    const tip = kind === 'say' && !db.cfg('tg')?.chat && !db.cfg('once_tip'); if (tip) db.set('once_tip', 1);
    return { id: o.id, text: text(o, m.note + (tip ? ' Ще го видиш тук. За известие на телефона свържи Telegram от Още, Настройки.' : '')) };
  }

  /* ---------- казано в разговора ---------- */
  // true значи, че е поето тук. Всичко, което не е съвсем ясно, остава за модела.
  function hear(said) {
    const now = clock(), p = db.cfg('once_ask'); if (p) db.set('once_ask', null);
    let w = null, what = '', day = '';
    if (isRemind(said)) {
      w = parseWhen(said, now, tz); what = w?.rest;
      const s = String(said).replace(REMIND, '').replace(/^[\s,]+/, '').trim(); if (!w && noTime(s)) { w = { ask: 'За кога да ти напомня?', opts: ['След 1 час', local(now).time < '04:00' ? 'Сутринта в 9:00' : 'Утре в 9:00'] }; what = s; }
      if (!what || /^(?:за\s+)?(?:това|тази|този|тях|него|нея|същото|да|че)[.!]?$/iu.test(what)) return false;   // за какво става дума, се вижда от разговора
    } else if (p && now - p.at < 15 * MIN && db.get("SELECT text FROM messages WHERE who='j' ORDER BY id DESC LIMIT 1")?.text === p.q) {   // питал ли е междувременно друг, отговорът не е за нас
      // Отговор на „За кога?“: само час, само ден или и двете. Денят от въпроса важи, ако не е казал друг.
      const s = String(said ?? '').trim().replace(/^(?:(?:да|добре|ок|нека\s+е|нека|за)[\s,]+)+/iu, ''), whole = q => { const r = parseWhen(q, now, tz); return r && /^[.!\s]*$/.test(r.rest) ? r : null; };
      const own = whole(s) || whole('в ' + s); what = p.what; day = p.day;
      w = own?.dated || !day ? own : whole(`${day} ${s}`) || whole(`${day} в ${s}`) || own;
    }
    if (!w) return false;
    const r = w.at ? add({ at: w.at, kind: 'say', title: what }) : { e: w.ask };
    if (r.e) { db.set('once_ask', { at: now, q: r.e, what, day: w.day || (w.dated ? '' : day) }); say(r.e, w.opts?.length ? 'opts' : '', { opts: w.opts || [] }); }
    else say(r.text + (w.note ? ' ' + w.note : ''));
    return true;
  }

  /* ---------- промени ---------- */
  // Копчетата под съобщението изчезват, щом е решено, на всички устройства: надписът остава в самото съобщение.
  const mark = (i, label) => db.run("UPDATE messages SET data=json_set(data,'$.label',?) WHERE kind IN('remind','oncelate') AND json_extract(data,'$.once')=? AND json_extract(data,'$.label') IS NULL", label, i);
  function put(o, at, label) { db.tx(() => { db.update('once', o.id, { at, status: 'open', fired: 0 }); mark(o.id, label); }); changed(); }
  function move(i, x) {
    const o = row(i); if (!o || o.status === 'gone') return { e: 'Не намерих това напомняне.' };
    if (o.kind === 'task' && o.status === 'done') return { e: 'Тази задача вече е пусната.' };
    const m = moment(x, o.at); if (m.e) return m;
    put(o, m.at, `Преместено: ${when(m.at)}`); return { text: text({ ...o, at: m.at }) };
  }
  function snooze(i, to) {
    const o = row(i); if (!o || o.status === 'gone') return 'Не намерих това напомняне.';
    if (o.kind === 'task' && o.status === 'done') return 'Тази задача вече е пусната.';
    const now = clock(), n = local(now); let at = now + H;
    if (to === 'morning') { const [y, m, d] = n.date.split('-').map(Number), next = new Date(Date.UTC(y, m - 1, d + (n.time < '05:00' ? 0 : 1))); at = localToUtc(next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate(), 9, 0, tz); }
    else if (to !== 'h1') return 'Избери за кога.';
    put(o, at, `Отложено: ${when(at)}`); return '';
  }
  function close(i, status, label) {
    const o = row(i); if (!o || o.status === 'gone' && status !== 'gone') return 'Не намерих това напомняне.';
    db.tx(() => { db.run("UPDATE once SET status=? WHERE id=? AND status IN('open','late')", status, o.id); mark(o.id, label); }); changed(); return '';
  }
  const off = i => close(i, 'gone', row(i)?.status === 'late' ? 'Отказано' : 'Махнато'), done = i => close(i, 'done', 'Готово');
  function go(i) {
    const o = row(i); if (!o || o.status === 'gone') return 'Не намерих това напомняне.';
    return fire(o, clock(), true) ? '' : 'Това вече е пуснато.';
  }

  /* ---------- когато дойде часът ---------- */
  // Състоянието, съобщението и задачата се записват заедно: спре ли сървърът по средата, нищо не идва два пъти и нищо не се губи.
  function fire(o, now, hand = false) {
    const late = now - o.at, ask = !hand && o.kind === 'task' && late > 6 * H; let out = '';
    const ok = db.tx(() => {
      if (!db.run("UPDATE once SET status=?, fired=? WHERE id=? AND status IN('open','late')", ask ? 'late' : 'done', now, o.id).changes) return false;
      if (hand) mark(o.id, 'Пуснато');
      if (o.kind === 'say') { const l = local(o.at); out = `Напомням: ${dot(o.title)}${late > 10 * MIN ? ` ${l.date === local(now).date ? `Беше за ${l.time}` : `Трябваше да дойде ${sayWhen(o.at, now, tz)}`}, но тогава сървърът не работеше.` : ''}${o.brief && o.brief.toLowerCase() !== o.title.toLowerCase() ? '\n' + cut(o.brief, 1000) : ''}`; say(out, 'remind', { once: o.id }); }
      else if (ask) { out = `„${o.title}“ трябваше да тръгне ${sayWhen(o.at, now, tz)}. Да я пусна ли сега?`; say(out, 'oncelate', { once: o.id }); }
      else db.update('once', o.id, { task: createTask({ title: o.title, brief: o.brief || o.title, bot: o.bot, client: o.client, files: J(o.files) })?.id || '' });
      return true;
    });
    if (ok) { if (out) notify(out, { once: o.id }); changed(); }
    return ok;
  }
  // „Спри всичко“ спира работата, а не напомнянията.
  function tick(now = clock()) {
    for (const o of db.all("SELECT * FROM once WHERE status='open' AND at<=? AND (kind='say' OR ?=0) ORDER BY at LIMIT 20", now, db.cfg('hold') ? 1 : 0)) try { fire(o, now); } catch (e) { console.error('Веднъж:', e.message); }
  }

  const list = () => db.all("SELECT * FROM once WHERE status IN('open','late') ORDER BY at LIMIT 50");
  const state = () => list().map(o => ({ id: o.id, at: o.at, kind: o.kind, t: o.title, brief: o.brief, bot: o.bot, c: o.client, s: o.status }));
  const prompt = () => list().map(o => `- ${o.id} | ${when(o.at)}${o.status === 'late' ? ' (закъсня, чака Семир)' : ''} | ${o.kind === 'say' ? 'напомняне' : 'задача за ' + o.bot} | ${cut(o.title, 140)}`).join('\n') || 'няма';
  return { hear, add, move, snooze, off, done, go, tick, state, prompt };
}
