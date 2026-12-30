// Telegram: известията до Семир, решенията с бутони и файловете в двете посоки.
// Телефонът му няма втора защита, затова публикуване, бюджети, плащания и пращане навън се решават само в таблото,
// а съдържание от чатове с клиенти оттук изобщо не минава.
import { openAsBlob, existsSync } from 'node:fs';
import { randomInt } from 'node:crypto';
import { setTimeout as rest } from 'node:timers/promises';
import { HARD, askOf } from './seed.mjs';
import { NEWER } from './core.mjs';

const J = JSON.parse, SEC = 1e3, MIN = 60e3, DAY = 864e5, MAX = 4096, FILES = 10;
const TOKEN = /^\d+:[\w-]{30,}$/, PHOTO = /^image\/(png|jpeg|webp)$/;
const cut = (s, n) => { s = String(s ?? '').trim(); return s.length > n ? s.slice(0, n - 1).replace(/[\uD800-\uDBFF]$/, '') + '…' : s; };
const flat = s => String(s ?? '').replace(/\s+/g, ' ').trim();
// Кодът на бота стои в адреса на всяка заявка. В дневника не бива да стига.
const hide = e => String((typeof e === 'object' && e?.message) || e).replace(/\d{5,}:[\w-]{20,}/g, '…');
const fault = e => { const x = new Error(hide(e)); if (e?.stack) x.stack = hide(e.stack); if (e?.code) x.code = e.code; console.error('Telegram:', x); };   // копие: съобщението на някои грешки не може да се сменя
const oops = (code, text) => Object.assign(new Error(text), { code });
const GONE = 'Кодът на бота вече не важи. Сложи нов от BotFather.', LOST = 'Няма връзка с Telegram. Пробвам пак сам.', NOTOK = 'Telegram не приема този код. Копирай го пак от BotFather.', DONE = 'Това вече е решено.', SAID = { approved: 'Одобрено', changes: 'Върнато за поправка', rejected: 'Отказано' };

// Telegram приема до 4096 знака наведнъж. Реже се на край на ред или дума и никога през емотикона.
export function split(s, n = MAX) {
  const out = []; s = String(s ?? '').toWellFormed().trim();
  while (s.length > n) {
    let i = s.lastIndexOf('\n', n); if (i < n / 2) i = s.lastIndexOf(' ', n); if (i < n / 2) i = /[\uD800-\uDBFF]/.test(s[n - 1]) ? n - 1 : n;
    out.push(s.slice(0, i).trimEnd()); s = s.slice(i).trimStart();
  }
  return s ? [...out, s] : out;
}

export function makeTelegram(db, core, { api, publicUrl = '', files, changed, pace = SEC }) {
  const cfg = () => db.cfg('tg'), bad = { poll: '', send: '' }, flag = (k, v) => { if (bad[k] !== v) { bad[k] = v; changed(); } };
  const board = publicUrl ? [[{ text: 'Отвори таблото', url: publicUrl }]] : [];
  let live = false, timer = null, poll = null, busy = false, album = null, lateAsk = null, waited = false, told = [], done = ''; const ended = new Map();   // done: последното пратено; ended: какво пише под вече натиснато съобщение

  // Една заявка към Telegram. Никога не хвърля: { ok, result } или { code, text, after }; code 0 значи, че няма връзка.
  async function call(method, body, { ms = 15 * SEC, token = cfg()?.token, signal } = {}) {
    const form = body instanceof FormData, end = AbortSignal.timeout(ms);
    try {
      const r = await fetch(`${api}/bot${token}/${method}`, { method: 'POST', headers: form ? {} : { 'content-type': 'application/json' }, body: form ? body : JSON.stringify(body), signal: signal ? AbortSignal.any([signal, end]) : end });
      const o = await r.json().catch(() => ({})); if (o.ok === true) return { ok: true, result: o.result };
      return { code: o.error_code || (r.ok ? 502 : r.status), text: hide(o.description || ''), after: Number(o.parameters?.retry_after) || 0 };
    } catch (e) { return { code: 0, text: hide(e.cause?.code || e) }; }
  }

  /* ---------- свързване ---------- */
  const fresh = () => ({ code: String(randomInt(1e5, 1e6)), at: Date.now(), until: Date.now() + 15 * MIN, tries: 0 });
  const uncode = t => { const { code, at, until, tries, ...x } = t; db.set('tg', x); changed(); };   // кодът се маха целият: празен код би отворил бота за всеки
  async function connect(token) {
    token = String(token ?? '').trim(); if (!TOKEN.test(token)) return 'Това не прилича на код от BotFather.';
    const r = await call('getMe', {}, { token });
    if (!r.ok) return [401, 404].includes(r.code) ? NOTOK : 'Няма връзка с Telegram. Опитай пак след малко.';
    if (cfg()?.token !== token) forget();
    db.set('tg', { token, bot: String(r.result?.username || ''), ...fresh() }); bad.poll = bad.send = ''; changed(); listen(); return '';
  }
  function again() { const t = cfg(); if (!t?.token) return 'Първо сложи кода от BotFather.'; db.set('tg', { token: t.token, bot: t.bot || '', ...fresh() }); changed(); return ''; }
  function forget() { db.run("DELETE FROM settings WHERE k IN('tg','tg_off','tg_fix','tg_ask','tg_wait','tg_album','tg_late','tg_talk')"); db.run('DELETE FROM tg_out'); album = null; ended.clear(); }
  function off() { poll?.abort(); forget(); bad.poll = bad.send = ''; changed(); return ''; }
  function pair(t, m, text) {
    if (!t.code || !(m.date * SEC > t.at - 10 * MIN)) return;   // още няма код или е писано отдавна; часовникът на сървъра може да е малко напред
    const code = /^(?:\/start\s+)?(\d{6})$/.exec(text)?.[1], say = s => call('sendMessage', { chat_id: m.chat.id, text: s });
    if (Date.now() < t.until && code === t.code) {
      db.set('tg', { token: t.token, bot: t.bot || '', chat: m.chat.id }); changed();
      return notify('Свързано. Пиша ти, когато нещо чака теб, е готово или е спряло. Можеш и ти да ми пишеш тук и да ми пращаш файлове. Публикуване, бюджети и плащания остават само в таблото.');
    }
    if (!/\d/.test(text)) return say('Прати ми шестте цифри от таблото.');
    // Пет грешни опита общо, от когото и да са, и кодът вече не важи.
    if (t.tries + 1 >= 5) return uncode(t); db.set('tg', { ...t, tries: t.tries + 1 }); return say('Кодът не е верен. Виж го в таблото и го прати пак.');
  }

  /* ---------- слушане ---------- */
  function listen() { poll?.abort(); const t = cfg(); if (live && t?.token) loop(t.token, poll = new AbortController()); }
  async function loop(token, c) {
    const pause = ms => rest(ms, null, { signal: c.signal, ref: false }).catch(() => {});
    for (let n = 0; !c.signal.aborted;) {
      const at = Date.now(), r = await call('getUpdates', { offset: db.cfg('tg_off', 0), timeout: album && !album.timer ? 0 : 25, allowed_updates: ['message', 'callback_query'] }, { ms: 35 * SEC, token, signal: c.signal });
      if (c.signal.aborted) return;
      if (!r.ok) {
        n++; if (n === 1 || n === 5) console.error('Telegram:', r.code, r.text);
        if ([401, 404].includes(r.code)) flag('poll', GONE); else if (n >= 3) flag('poll', r.code === 409 ? 'Друга програма слуша със същия бот. Спри я там или сложи нов бот от BotFather.' : LOST);
        await pause(Math.max(r.after * SEC, Math.min(5 * MIN, SEC * 2 ** Math.min(n, 9)))); continue;
      }
      n = 0; flag('poll', ''); let full = false;
      for (const u of Array.isArray(r.result) ? r.result : []) {
        if (c.signal.aborted) return;
        // Докъде е прочетено се пише преди изпълнението: след рестарт нищо не се прави втори път.
        // Номерът се пише какъвто е: след седмица тишина Telegram започва от друго число, понякога и от по-малко.
        const read = () => { if (db.cfg('tg_off') !== u.update_id + 1) db.set('tg_off', u.update_id + 1); };
        try { if (u.callback_query) { read(); await tap(u.callback_query); } else if (u.message) await message(u.message, read, c.signal); } catch (e) { sorry(e); }
        try { if (!c.signal.aborted) read(); } catch (e) { fault(e); full = true; break; }
      }
      if (full) { await pause(30 * pace); continue; }   // дискът е пълен и нищо не може да се отбележи: съобщенията чакат в Telegram, вместо да се изгубят или изпълнят два пъти
      if (album && !album.timer) album.timer = soon(flush);   // албум отпреди рестарта: ако има още снимки, те вече са дошли
      if (!r.result?.length && Date.now() - at < 900) await pause(SEC);   // отговорено е веднага, вместо да се чака
    }
  }

  /* ---------- какво пише той ---------- */
  const sorry = e => { fault(e); try { if (cfg()?.chat) put({ t: 'Нещо се обърка. Напиши ми го пак.' }); } catch (x) { fault(x); } }, soon = f => setTimeout(() => { try { f(); } catch (e) { sorry(e); } }, 1.5 * pace).unref();
  const rows = ids => ids.map(i => db.get("SELECT * FROM files WHERE id=? AND src='semir' AND msg=0", i)).filter(Boolean);
  const waiting = () => { const w = db.cfg('tg_wait'); return w && Date.now() - w.at < 30 * MIN ? rows(w.ids) : []; };   // файлове, пратени без нито дума
  const fileOf = m => { const [f, name] = m.document ? [m.document, 'файл'] : m.photo ? [m.photo.at(-1), `снимка-${m.message_id}.jpg`] : m.video ? [m.video, `видео-${m.message_id}.mp4`] : m.audio ? [m.audio, `аудио-${m.message_id}.mp3`] : []; return f && { ...f, name: f.file_name || name }; };
  async function* steady(body, touch) { for await (const x of body) { touch(); yield x; } }
  async function grab(f) {
    const big = oops(413, 'Telegram не дава на ботове файлове над 20 MB. Качи го в таблото с кламера.'), token = cfg().token;
    if (f.file_size > 20e6) throw big; if (waiting().length + (album?.rows.length || 0) >= FILES) throw oops(413, `Най-много ${FILES} файла наведнъж. Първо ми кажи какво да направя с тези.`);
    for (let n = 0; ; n++) {
      const c = new AbortController(); let idle; const touch = () => { clearTimeout(idle); idle = setTimeout(() => c.abort(), 45 * SEC); };
      try {
        const g = await call('getFile', { file_id: f.file_id }), p = String(g.result?.file_path || ''); if (g.code === 400 && /too big/i.test(g.text)) throw big;
        if (!g.ok || !/^[\w./-]+$/.test(p) || p.includes('..')) throw new Error('getFile ' + (g.text || p));
        touch(); const r = await fetch(`${api}/file/bot${token}/${p}`, { redirect: 'error', signal: c.signal }); if (!r.ok || !r.body) throw new Error('HTTP ' + r.status);
        return await files.save(steady(r.body, touch), { name: f.name, src: 'semir', max: 20e6 });
      } catch (e) { if (e.code >= 400) throw e; fault(e); if (n) throw oops(502, 'Не успях да взема файла. Прати го пак.'); } finally { clearTimeout(idle); }
    }
  }
  async function message(m, read, signal) {
    const t = cfg(), text = String(m.text ?? m.caption ?? '').trim(); if (!t || m.chat?.type !== 'private' || (m.from?.id ?? m.chat.id) !== m.chat.id) return;
    if (!t.chat) { read(); return pair(t, m, text); }
    if (m.chat.id !== t.chat) return; flag('send', '');
    const re = m.reply_to_message?.message_id || 0, f = fileOf(m), part = m.media_group_id; if (album && album.key !== part) flush(); clearTimeout(album?.timer);   // докато се сваля следващата снимка, албумът чака
    if (!f && !text) { read(); return put({ t: m.voice || m.video_note ? 'Гласови съобщения още не разбирам тук. Ползвай микрофона на клавиатурата.' : 'Това не го разбирам. Прати ми текст, снимка или файл.' }); }
    let row = null; if (f) try { row = await grab(f); } catch (e) { if (!(e.code >= 400)) throw e; read(); if (!album?.err) put({ t: e.message }); if (!part) return; (album ??= group(part)).err = 1; }
    if (signal.aborted) return;   // спрян е, докато е свалял: съобщението не е отбелязано и ще дойде пак
    const said = text && (m.forward_origin || m.forward_date) ? `[препратено от друг човек] ${text}` : text, old = Date.now() / SEC - m.date > 600;
    if (!part) { read(); return act({ text: said, rows: row ? [row] : [], old, re }); }
    // Албумът идва на отделни съобщения, а думите са само към едно от тях. Събраното се пази и в базата: рестарт по средата не губи нито снимките, нито думите.
    const was = album ?? group(part), a = { ...was, text: was.text || said, old: was.old || old, re: was.re || re, rows: row ? [...was.rows, row] : was.rows };
    db.tx(() => { db.set('tg_album', { key: a.key, text: a.text, old: a.old, re: a.re, err: a.err, ids: a.rows.map(f => f.id), at: Date.now() }); read(); }); album = { ...a, timer: soon(flush) };
  }
  const group = key => ({ key, rows: [], text: '', old: false, re: 0 });
  function flush() { const a = album; album = null; if (!a) return; clearTimeout(a.timer); db.run("DELETE FROM settings WHERE k='tg_album'"); if (a.rows.length) act(a); }
  function resume() { const a = db.cfg('tg_album'); if (a) album = { ...a, rows: rows(a.ids), old: a.old || Date.now() - a.at > 10 * MIN }; }
  const spend = l => { db.run("DELETE FROM settings WHERE k='tg_wait'"); return l; };
  function act({ text, rows: got, old, re = 0 }) {
    if (old) {   // писано, докато сървърът не е работил: пита веднъж за всичко, вместо да изпълнява стари поръчки
      const l = db.cfg('tg_late') || { texts: [], ids: [] }; db.set('tg_late', { texts: [...l.texts, ...(text ? [text] : [])].slice(-20), ids: [...l.ids, ...got.map(f => f.id)].slice(-FILES) }); clearTimeout(lateAsk); lateAsk = soon(askLate); return;
    }
    // Отговорил ли е точно на въпрос „Какво да поправя?“, важи неговата карта. Без отговор важи последната натисната, а отговор на друго съобщение не е поправка.
    const last = db.cfg('tg_fix'), asked = re && db.cfg('tg_ask', []).find(x => x.m === re)?.id, drop = () => { if (last?.id === was) db.run("DELETE FROM settings WHERE k='tg_fix'"); };
    let fix = asked || (last && Date.now() - last.at < 30 * MIN && (!re || re === last.m) ? last.id : ''); const stop = /^(спри|стоп|пауза( на)?)( всичко| всички)?[\s.!]*$/i.test(text);   // „Спри с червеното“ е поправка
    const was = fix; let a = fix && approval(fix); const next = a && newer(a); if (next) { a = next; fix = next.id; }   // показана е по-нова версия: думите му са за нея
    if (fix && a?.status !== 'open') { drop(); fix = ''; }   // междувременно е решено: думите му са нова поръчка, а не поправка
    if (fix && !stop) {
      if (!text) { keep(got); db.set('tg_fix', { ...(last?.id === was ? last : {}), id: fix, at: Date.now() }); return put({ t: `Взех файла. Напиши и какво да поправя в „${about(a)}“.` }); }
      const l = [...waiting(), ...got].slice(0, FILES), e = core.decide(fix, 'changes', text, { files: l }); drop();
      if (!e) { files.used(spend(l)); return put({ t: `Предадох поправката за „${about(a)}“.` }); }
      keep(got); return put({ t: `${e} Ако искаш друго, напиши ми го пак.` });
    }
    if (!text) { const n = keep(got); return put({ t: n === 1 ? 'Взех файла. Какво да направя с него?' : `Взех ги, вече са ${n} файла. Какво да направя с тях?` }); }
    if (text.startsWith('/') && !got.length) return put({ t: 'Свързан съм. Пиши ми с обикновени думи какво да направя.' });
    ask(text, spend([...waiting(), ...got].slice(0, FILES)));
    if (/^какво (ме )?чака( мен| ме)?[\s.!?]*$/i.test(text)) for (const a of db.all("SELECT id FROM approvals WHERE status='open' ORDER BY created LIMIT 5")) card(a.id);
  }
  const keep = got => { const l = [...waiting(), ...got]; if (got.length) db.set('tg_wait', { ids: l.map(f => f.id), at: Date.now() }); return l.length; };
  function ask(text, l = []) {
    const said = db.get('SELECT max(id) i FROM messages').i || 0; db.set('tg_talk', { said, msg: said + 1, at: Date.now() });
    core.hear(text.slice(0, 8000), l); files.used(l); mirror();
  }
  function askLate() {
    const l = db.cfg('tg_late'); if (!l || l.asked) return; db.set('tg_late', { ...l, asked: 1 }); const n = l.ids.length, what = [l.texts.length && `„${cut(l.texts.join(' / '), 600)}“`, n && (n === 1 ? 'един файл' : `${n} файла`)].filter(Boolean).join(' и ');
    put({ t: `Докато ме нямаше, ми прати: ${what}. Още ли е нужно?`, kb: [[{ text: 'Да, сега', callback_data: 'tl:1' }, { text: 'Не', callback_data: 'tl:0' }]] });
  }

  /* ---------- бутоните ---------- */
  // Какво може да се реши оттук. Гледа се в базата при всяко натискане, а не какво е пишело на бутона.
  const approval = i => db.get('SELECT a.*,t.safe,t.client,t.title tt,t.parent,t.bot FROM approvals a JOIN tasks t ON t.id=a.task WHERE a.id=?', String(i));
  const newer = a => a.answer === NEWER && approval(db.get("SELECT id FROM approvals WHERE task=? AND kind=? AND title=? AND status='open' ORDER BY created DESC", a.task, a.kind, a.title)?.id);
  const boardOnly = a => HARD.includes(a.kind) || !!a.tool || !!a.safe, about = a => cut(flat(a.safe ? name(a) : a.title), 80);
  async function tap(q) {
    const t = cfg(), pop = (text = '', show_alert = false) => call('answerCallbackQuery', { callback_query_id: q.id, text: cut(text, 200), show_alert });
    if (!t?.chat || q.from?.id !== t.chat || q.message?.chat?.id !== t.chat) return pop('Този бот не е за теб.');
    const [k, key, how = ''] = String(q.data || '').split(':'), at = { chat_id: t.chat, message_id: q.message.message_id };
    // Натиснатите бутони изчезват, а под текста остава какво е избрано.
    const end = async word => { ended.set(at.message_id, word); if (ended.size > 200) ended.delete(ended.keys().next().value); await pop(word); const s = q.message.text; await (s ? call('editMessageText', { ...at, text: `${cut(s, MAX - 300)}\n\n${cut(word, 250)}` }) : call('editMessageReplyMarkup', at)); };
    if (ended.has(at.message_id)) return end(ended.get(at.message_id));   // второ натискане: остава написаното след първото
    if (k === 'ap') {
      const a = approval(key); if (!a || a.status !== 'open') return end(a && newer(a) ? 'Има по-нова версия. Реши по последната.' : !SAID[a?.status] || a.mute || boardOnly(a) ? DONE : SAID[a.status] + (a.status === 'approved' && a.answer ? ': ' + a.answer.replace(/^Избра: /, '') : '.'));
      if (boardOnly(a)) return pop('Това се потвърждава само в таблото.', true);
      if (how === 'later') { core.decide(a.id, 'later'); return pop('Добре. Бутоните остават тук.'); }
      if (how === 'fix') { db.set('tg_fix', { id: a.id, at: Date.now(), m: at.message_id }); put({ t: `Какво да поправя в „${about(a)}“?`, force: 1, fix: a.id }); return pop(); }
      const o = J(a.options)[how], e = how === 'ok' || o ? core.decide(a.id, 'approved', how === 'ok' ? '' : how) : 'Няма такъв вариант.';
      return e ? pop(e, true) : end(o ? `Одобрено: ${o.t}` : 'Одобрено.');
    }
    if (k === 'op') {   // готов отговор на въпрос на Jarvis
      const m = db.get('SELECT * FROM messages WHERE id=?', Number(key) || 0), o = m && J(m.data).opts?.[how]; if (!o) return pop();
      if (db.get("SELECT 1 FROM messages WHERE who='s' AND id>?", m.id)) return end('Вече продължихме нататък.'); ask(String(o), spend(waiting())); return end(`Избра: ${o}`);
    }
    if (k === 'on') { const o = core.once, e = how === 'done' ? o.done(key) : how === 'go' ? o.go(key) : how === 'off' ? o.off(key) : o.snooze(key, how); return e ? pop(e, true) : end({ done: 'Готово.', h1: 'Ще ти напомня пак след час.', morning: 'Ще ти напомня пак сутринта.', go: 'Да, пускам я.', off: 'Добре, няма да я пускам.' }[how]); }
    if (k === 'cl') { if (!core.state().late) return end(DONE); core.late(key === '1');   // старо „Не“ не бива да затвори нещо, писано след въпроса
      return end(key === '1' ? 'Да, поемам го.' : 'Добре, оставям го.'); }
    if (k === 'tl') {
      const l = db.cfg('tg_late'); if (!l) return end(DONE); db.run("DELETE FROM settings WHERE k='tg_late'"); if (key === '1') { const his = x => !x.startsWith('[препратено от друг човек]'), say = [l.texts.filter(x => !his(x)).join('\n'), l.texts.filter(his).join('\n')].filter(Boolean); if (say.length) say.forEach((x, i) => ask(x, i ? [] : rows(l.ids))); else act({ text: '', rows: rows(l.ids) }); }   // чуждото и неговото остават отделни, иначе поръчката му минава за чужда
      return end(key === '1' ? 'Да, поемам го.' : 'Добре, оставям го.');
    }
    return pop();
  }

  /* ---------- какво му се праща ---------- */
  // Всичко минава през опашка в базата, по ред. Прекъсната връзка или рестарт не губят известие.
  const put = b => { db.insert('tg_out', { at: Date.now(), body: JSON.stringify(b) }); setImmediate(pump); };
  const text = (s, kb) => { const l = split(s); l.forEach((t, i) => put({ t, ...(kb?.length && i === l.length - 1 ? { kb } : {}) })); };
  const name = t => t.safe && t.parent ? core.bot(t.bot)?.n || 'задача' : t.tt || t.title;   // в затворена задача и заглавието може да е писано по чужд текст
  // Кои файлове тръгват към телефона: снимки до 10 MB и документи до 50 MB. Страниците се гледат в таблото.
  function pick(list, n) {
    const all = (Array.isArray(list) ? list : []).map(f => db.get('SELECT * FROM files WHERE id=?', String(f.id ?? f))).filter(Boolean), ok = db.cfg('tg_files', true) ? all.filter(f => f.size <= 50e6 && !/^text\/html/.test(f.mime)).slice(0, n) : [];
    return { ok, rest: all.filter(f => !ok.includes(f)) };
  }
  const left = l => l.length ? `\n\nВ таблото: ${cut(l.map(f => f.name).join(', '), 300)}.` : '';
  function card(aid) {
    const a = approval(aid); if (!a) return;
    if (!boardOnly(a)) for (const f of pick(J(a.files), 5).ok) put({ file: f.id, ap: a.id });
    put({ ap: a.id });
  }
  function cardBody(a) {
    if (a.safe) return { text: `Чака те решение: „${name(a)}“. Виж го в таблото.`, kb: board }; if (boardOnly(a)) return { text: `Чака те решение: ${askOf(a)}\nТова се потвърждава само в таблото.`, kb: board };
    const opts = J(a.options), b = s => ({ text: s[0], callback_data: `ap:${a.id}:${s[1]}` });
    return {
      text: cut([a.title + (a.client ? `\nКлиент: ${a.client}` : ''), cut(a.body, 2500) + (a.body.trim().length > 2500 ? '\nОстаналото е в таблото.' : ''), opts.map((o, i) => `${i + 1}. ${cut(o.t, 80)}${o.d ? ': ' + cut(o.d, 90) : ''}`).join('\n')].filter(Boolean).join('\n\n'), 3700) + left(pick(J(a.files), 5).rest),
      kb: [...(opts.length ? opts.map((o, i) => [b([cut(o.t, 40), i])]) : [[b(['Одобри', 'ok'])]]), [b(['Поправи', 'fix']), b(['Не сега', 'later'])], ...board],
    };
  }
  function notify(s, x = {}) {
    s = String(s ?? '').trim(); if (!s || !cfg()?.chat) return; x ??= {};
    told = [...told.filter(o => Date.now() - o.at < MIN), { t: flat(s), at: Date.now() }];
    if (x.ap) return card(x.ap);
    const t = x.task && db.get('SELECT * FROM tasks WHERE id=?', String(x.task));
    if (!t) return text(s, x.once ? remind(x.once) : board);
    const fin = Array.isArray(x.files);   // задачата току-що е свършила; иначе е неговото известие от автоматизация и минава, както го е написал
    if (t.safe) return text(fin ? `Готово: „${name(t)}“. Виж го в таблото.` : t.status === 'error' ? `Проблем: „${name(t)}“ спря. Виж го в таблото.` : s, board);
    const f = pick(x.files, 6); text(s + (fin && t.summary && !flat(s).includes(flat(t.summary).slice(0, 80)) ? '\n\n' + cut(t.summary, 3000) : '') + left(f.rest), board);
    for (const o of f.ok) put({ file: o.id });
  }
  // Напомнянето има три бутона, а закъсняла задача чака само „да“ или „не“.
  const remind = i => [(db.get('SELECT status FROM once WHERE id=?', String(i))?.status === 'late' ? [['Да, сега', 'go'], ['Не', 'off']] : [['Готово', 'done'], ['След 1 час', 'h1'], ['Утре сутрин', 'morning']]).map(([text, how]) => ({ text, callback_data: `on:${i}:${how}` }))];

  // Пише ли той оттук, отговорите на Jarvis идват и тук: пет минути след думите му, а ако още чакат компютър, докато им се отговори.
  function mirror() {
    const k = db.cfg('tg_talk'); if (!k || !cfg()?.chat) return; const now = Date.now();
    const m = db.get("SELECT id,data FROM messages WHERE who='s' AND id>=? ORDER BY id LIMIT 1", k.msg), open = !!m && !!J(m.data).open && (db.cfg('heard') || 0) < m.id && now - k.at < DAY;
    if (waited && !open) { k.at = now; db.set('tg_talk', k); } waited = open;
    if (!open && now - k.at > 5 * MIN) return db.run("DELETE FROM settings WHERE k='tg_talk'");
    const l = db.all("SELECT * FROM messages WHERE id>? AND who='j' AND kind NOT IN('task','decided') ORDER BY id", k.said); if (!l.length) return;
    db.set('tg_talk', { ...k, said: l.at(-1).id });
    for (const m of l) {
      const s = flat(m.text), d = J(m.data); if (!s) continue;
      if (told.some(o => Math.abs(o.at - m.at) < 10 * SEC && (o.t === s || (Math.min(o.t.length, s.length) > 11 && (o.t.startsWith(s) || s.startsWith(o.t)))))) continue;   // току-що мина като известие
      if (d.safe) { text('Отговорът е по чат с клиент, затова е само в таблото.', board); continue; }
      const opts = Array.isArray(d.opts) ? d.opts.slice(0, 4) : [];
      text(m.text, m.kind === 'late' ? [[{ text: 'Да, сега', callback_data: 'cl:1' }, { text: 'Не', callback_data: 'cl:0' }]] : d.once ? remind(d.once) : opts.map((o, i) => [{ text: cut(o, 40), callback_data: `op:${m.id}:${i}` }]));
    }
  }
  async function deliver(t, b) {
    const a = b.ap && approval(b.ap); if (b.ap && a?.status !== 'open') return { ok: true };   // решено е, докато е чакало реда си
    if (b.file) {
      const f = db.get('SELECT * FROM files WHERE id=?', b.file), p = f && files.path(f.id); if (!f || !existsSync(p)) return { ok: true };
      const send = async kind => { const form = new FormData(); form.set('chat_id', String(t.chat)); form.set(kind, await openAsBlob(p, { type: f.mime }), f.name); return call(kind === 'photo' ? 'sendPhoto' : 'sendDocument', form, { ms: 3 * MIN }); };
      const r = PHOTO.test(f.mime) && f.size <= 10e6 ? await send('photo') : { code: 400 }; return r.code === 400 ? send('document') : r;   // необичайна снимка минава като документ
    }
    const { text, kb } = a ? cardBody(a) : { text: b.t, kb: b.kb }, base = { chat_id: t.chat, text: text.toWellFormed(), link_preview_options: { is_disabled: true } };
    const r = await call('sendMessage', { ...base, ...(b.force ? { reply_markup: { force_reply: true } } : kb?.length ? { reply_markup: { inline_keyboard: kb } } : {}) });
    return r.code === 400 && (kb?.length || b.force) ? call('sendMessage', base) : r;
  }
  // Събраното през дълго прекъсване идва като едно съобщение, а не като порой.
  function crowd(first) {
    const l = db.all('SELECT body FROM tg_out').map(r => J(r.body)).filter(b => !b.file); if (l.length <= 10 || Date.now() - first.at < MIN) return false;
    const n = l.reduce((s, b) => s + (b.n || 1), 0), k = l.reduce((s, b) => s + (b.k || (b.ap && approval(b.ap)?.status === 'open' ? 1 : 0)), 0);
    db.tx(() => { db.run('DELETE FROM tg_out'); db.insert('tg_out', { at: Date.now(), body: JSON.stringify({ n, k, kb: board, t: `Докато нямаше връзка, се събраха ${n} известия${k ? k === 1 ? ', едно от тях чака решение' : `, ${k} от тях чакат решение` : ''}. Виж ги в таблото.` }) }); }); return true;
  }
  async function pump() {
    if (busy || !live) return; busy = true;
    try {
      for (;;) {
        const t = cfg(), o = db.get('SELECT * FROM tg_out ORDER BY id LIMIT 1'), now = Date.now(); if (!t?.chat || !o || o.next > now) return;
        const drop = () => db.run('DELETE FROM tg_out WHERE id=?', o.id), wait = (ms, n = 1) => db.update('tg_out', o.id, { tries: o.tries + n, next: Date.now() + ms });
        if (now - o.at > DAY) { drop(); continue; } if (o.tries && crowd(o)) continue;
        const key = o.id + ' ' + o.at; if (done === key) { drop(); continue; }   // пратено е, но пълен диск не е дал да се махне от опашката: не се праща пак всяка секунда
        const r = await deliver(t, J(o.body)); if (r.ok) done = key; if (cfg()?.token !== t.token) continue;   // ботът е сменен междувременно
        if (r.ok) { const { fix } = J(o.body); if (fix) db.set('tg_ask', [...db.cfg('tg_ask', []), { m: r.result?.message_id, id: fix }].slice(-30)); drop(); flag('send', ''); continue; }
        if (r.code === 429) return wait(Math.max(1, r.after) * SEC, 0);
        console.error('Telegram не прие съобщение:', r.code, r.text);
        // Тежък файл, който все не минава, не бива да държи решенията след него.
        const { file } = J(o.body); if (file && o.tries >= 4 && !(r.code >= 400 && r.code < 500)) { db.update('tg_out', o.id, { tries: 0, next: 0, body: JSON.stringify({ t: `Файлът „${cut(db.get('SELECT name FROM files WHERE id=?', file)?.name, 120)}“ не мина оттук. Виж го в таблото.`, kb: board }) }); continue; }
        if (r.code === 403) flag('send', 'Спрял си бота в Telegram. Отвори го там и натисни „Start“.');
        if (r.code >= 400 && r.code < 500 && ![401, 404].includes(r.code)) { drop(); continue; }
        return wait([5, 15, 60][o.tries] * SEC || 5 * MIN);
      }
    } catch (e) { fault(e); } finally { busy = false; }
  }
  function beat() { try { const t = cfg(); if (t?.code && Date.now() > t.until) uncode(t); mirror(); pump(); } catch (e) { fault(e); } }

  return {
    notify, connect, again, off,
    start() { if (live) return; live = true; resume(); timer = setInterval(beat, pace); timer.unref(); listen(); askLate(); },
    stop() { live = false; clearInterval(timer); poll?.abort(); clearTimeout(album?.timer); album = null; },   // започнатият албум е в базата
    // s: '' няма бот, 'pair' чака кода (празен код = изтекъл), 'on' работи, 'err' нещо не е наред и err казва какво
    view() {
      const t = cfg(), err = !t ? '' : bad.poll || bad.send, code = t?.code && Date.now() < t.until ? t.code : '';
      return { s: !t ? '' : err ? 'err' : t.chat ? 'on' : 'pair', code, err: err || (t && !t.chat && !code ? 'Кодът изтече. Вземи нов.' : ''), files: db.cfg('tg_files', true), bot: t?.bot || '', chat: !!t?.chat };
    },
    // За „Провери всичко“: пита Telegram сега и връща какво не е наред, или ''.
    async check() {
      if (!cfg()) return ''; const r = await call('getMe', {});
      if (!r.ok) flag('poll', [401, 404].includes(r.code) ? GONE : LOST); else if (bad.poll) { flag('poll', ''); listen(); }
      return bad.poll || bad.send;
    },
  };
}
