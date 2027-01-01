// Всичко извън разговора, „Поглед“ и „Задачи“: страниците в „Още“, автоматизациите, моделите и листовете им.
// app.js и този файл се внасят взаимно. Затова нищо от app.js не се пипа, докато файлът се зарежда, а само вътре във функции.
import qrcode from './qrcode.js';
import { S, U, cur, $, esc, ic, K, KN, L, D, TIERN, TR, api, go$, toast, fail, val, sheet, again, render, go, hd, inp, area, sel, sel2, save, sw, cta, head, ph, empty, face, av, jarvis, ago, plural, get, dev, byKind, isWin, ag, clients, clientS, chatLi, taskLi, ferr, mname, mlabel, bmodel, onD, theme, voice, copyText, stT, once2, more1, fold, md } from './app.js';

const P = { folder: 'M3 6.500h6.500l2 2.500H21v10H3z', find: 'M11 4a7 7 0 100 14 7 7 0 000-14M20 20l-4-4', ok: 'M5 12l5 5L20 7', warn: 'M12 4L2.500 20h19zM12 10v4M12 17v.1', globe: 'M12 3a9 9 0 100 18 9 9 0 000-18M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18', arch: 'M4 5h16v5H4zM6 10v9h12v-9M10 14h4', people: 'M9 11a3.500 3.500 0 100-7 3.500 3.500 0 000 7M2.500 20c0-8 13-8 13 0M16 11a3 3 0 000-6M18 14c2.500.6 3.500 3 3.500 6', img: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9v.1', film: 'M4 6h16v12H4zM10 9l5 3-5 3z', down: 'M12 4v11M7 10l5 5 5-5M5 20h14', heart: 'M12 20C4 14 3 10 4 7.500 5.500 4 10 4 12 8c2-4 6.500-4 8-.5 1 2.500 0 6.500-8 12.500z', brain: 'M4 6c0-3 16-3 16 0v12c0 3-16 3-16 0zM4 6c0 3 16 3 16 0M4 12c0 3 16 3 16 0', bell: 'M6 16v-5a6 6 0 0112 0v5l1.500 2h-15zM10 21h4', pc: 'M4 5h16v10H4zM2 19h20' };
const oi = k => P[k] ? `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${P[k]}"/></svg>` : ic(k);
const box = () => $('#sheet'), low = s => String(s ?? '').trim().toLowerCase(), enc = encodeURIComponent, kk = (k, v) => k + ' ' + (v ?? '');
const X = () => `<button class="close" data-a="shut" aria-label="Затвори">${ic('x')}</button>`;
const btn = (a, v, t, c = '') => `<button class="b ${c}" data-a="${a}" data-v="${esc(v)}">${t}</button>`;
const note = t => `<p class="mut sm">${t}</p>`;
const cap = (t, x = '') => `<h3 class="cap${x ? ' capx' : ''}">${t}${x}</h3>`;
const line = (k, i, t, s, c = '') => `<button class="li ${c}" data-a="sub" data-v="${k}">${oi(i)}<div><b>${t}</b>${s ? `<span>${s}</span>` : ''}</div>${ic('r')}</button>`;

/* ---- час и ден: винаги по часа на агенцията, както ги казва и Jarvis ---- */
const now = () => Date.now() - S.skew, F0 = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Sofia', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const local = at => { const p = Object.fromEntries(F0.formatToParts(at).map(x => [x.type, x.value])); return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` }; };
const DAYS = ['в неделя', 'в понеделник', 'във вторник', 'в сряда', 'в четвъртък', 'в петък', 'в събота'], MON = ['януари', 'февруари', 'март', 'април', 'май', 'юни', 'юли', 'август', 'септември', 'октомври', 'ноември', 'декември'];
function sayAt(at) {
  const { date, time } = local(at), n = Math.round((Date.parse(date) - Date.parse(local(now()).date)) / 864e5), [y, m, d] = date.split('-').map(Number);
  return `${{ '-1': 'вчера', 0: 'днес', 1: 'утре' }[n] || (n > 1 && n < 7 ? DAYS[new Date(date + 'T12:00Z').getUTCDay()] : `${d} ${MON[m - 1]}${y === +local(now()).date.slice(0, 4) ? '' : ' ' + y}`)} в ${time}`;
}
const up1 = s => s[0].toUpperCase() + s.slice(1);

/* ---- форми ---- */
// Написаното в лист не се губи: нито когато дойде новина от сървъра, нито ако листът се затвори без „Запази“.
const drafts = new Map(), forms = new Map(); let F = {};
const secret = e => e.type === 'password';
function keep(e) {
  const t = e.target; if (!cur || !SH2[cur[0]] || !/^f-/.test(t.id) || /^f-(find|q)$/.test(t.id) || t.dataset.own || secret(t)) return;
  const k = kk(...cur); if (!drafts.has(k)) drafts.set(k, { f: {} }); drafts.get(k).f[t.id] = t.value;
}
// fresh: листът се отваря сега, а не само се рисува наново. Тогава се казва, че написаното е от преди.
function refill(k, fresh) {
  const d = drafts.get(k); if (!d || !cur || kk(...cur) !== k) return; let n = 0;
  for (const [id, v] of Object.entries(d.f)) { const e = box().querySelector('#' + CSS.escape(id)); if (e && e.value !== v) { e.value = v; n++; } }
  if (fresh) d.old = n > 0; if (d.old && !$('.old', box())) $('header', box())?.insertAdjacentHTML('afterend', oldH);
}
const oldH = '<p class="warn old">Това е от преди и още не е запазено. <button data-a="undraft">Изчисти</button></p>';
const wrap = (k, f) => v => { const key = kk(k, v), fresh = !(box().open && cur && kk(...cur) === key), h = f(v); if (h) queueMicrotask(() => refill(key, fresh)); return h; };
// Едно натискане, едно действие: докато сървърът отговаря, бутонът е заключен и второ натискане не прави нищо.
const busy = new Set();
async function one(k, b, f, label) {
  if (busy.has(k)) return; busy.add(k); const h = b?.innerHTML, fo = b && document.activeElement === b; if (b) { b.disabled = true; if (label) b.textContent = label; }
  try { return await f(); } finally { busy.delete(k); if (b) { b.disabled = false; if (label) b.innerHTML = h; if (fo && b.isConnected && document.activeElement === document.body) b.focus({ preventScroll: true }); } }
}
// Праща листа. Успее ли, го затваря и забравя черновата. Не успее ли, грешката излиза до бутона, а написаното остава.
// Отворен ли е още същият лист. Може да го е затворил, докато сървърът отговаря.
const held = () => { const k = cur && box().open ? kk(...cur) : ''; return { k, here: () => !!k && box().open && !!cur && kk(...cur) === k }; };
const put = (b, name, data, done, { stay, label } = {}) => {
  const { k, here } = held(); return one('put ' + name + k, b, async () => {
    let r; try { r = await api(name, data); } catch (e) { here() ? fail(e.message) : toast(e.message); return false; }
    drafts.delete(k); forms.delete(k); if (!stay && here()) box().close(); done?.(r); return r || true;
  }, label);
};
// Малко действие от страница или лист. Казва какво е станало.
const quick = (k, b, name, data, done, label) => one(k, b, async () => { try { const r = await api(name, data); typeof done === 'string' ? toast(done) : done?.(r); return true; } catch (e) { toast(e.message); return false; } }, label);
// Копчето се мести веднага, а ако сървърът откаже, се връща.
const flip = (b, name, data) => one(name + (data.id || ''), null, async () => { const was = b.getAttribute('aria-checked') === 'true'; b.setAttribute('aria-checked', !was); if (!await go$(name, data)) b.setAttribute('aria-checked', was); });
// Нищо не се трие. Каквото е било включено, се връща включено.
const undo = (k, id, on) => toast('Преместено в архива.', { t: 'Върни', f: () => quick('undo' + id, null, 'restore', { k, id }, async () => { if (on) await go$({ week: 'week_toggle', autos: 'auto_toggle', rules: 'rule_toggle' }[k], { id }); toast('Върнато е.'); }) });
const away = (b, name, k, id, on) => { const h = held(); return one(name + id, b, async () => { try { await api(name, { id }); } catch (e) { return h.k && !h.here() ? toast(e.message) : fail(e.message); } drafts.delete(h.k); forms.delete(h.k); if (h.here()) box().close(); undo(k, id, on); }); };

/* ---- търсачка над дълъг списък ---- */
const Q = {};
const srch = (k, t, n) => { if (n <= 12) { delete Q[k]; return ''; } const e = document.activeElement, at = e?.id === 'p-' + k ? e.selectionStart : -1; queueMicrotask(() => { sift(k); const x = $('#p-' + k); if (at >= 0 && x && x !== document.activeElement) { x.focus({ preventScroll: true }); x.setSelectionRange(at, at); } }); return `<input class="inp pf" id="p-${k}" type="search" placeholder="${t}" aria-label="${t}" autocomplete="off">`; };
function sift(k) {
  const e = $('#p-' + k), l = $(`[data-f="${k}"]`); if (!e || !l) return; if (e.value !== (Q[k] || '')) e.value = Q[k] || '';
  const q = low(Q[k]); let n = 0; for (const x of l.children) if (x.dataset.n !== undefined) { x.hidden = !x.dataset.n.includes(q); n += !x.hidden; } const no = $('.none', l); if (no) no.hidden = n > 0;
}
const none = '<div class="li none" hidden><div>Няма такова нещо тук.</div></div>';
document.addEventListener('input', e => { const m = /^p-(\w+)$/.exec(e.target.id || ''); if (m) { Q[m[1]] = e.target.value; sift(m[1]); } });
// Паролите и кодовете не се пазят, след като листът се затвори.
document.getElementById('sheet')?.addEventListener('close', e => { if (e.target !== e.currentTarget) return; for (const x of e.currentTarget.querySelectorAll('input')) if (secret(x)) for (const d of drafts.values()) delete d.f[x.id]; });

/* ---- автоматизации ---- */
const words = l => l?.length ? ` с „${l.join('“, „')}“` : '', every = m => m % 1440 === 0 ? (m === 1440 ? 'всеки ден' : `на ${m / 1440} дни`) : m % 60 === 0 ? (m === 60 ? 'всеки час' : `на ${m / 60} часа`) : `на ${m} минути`;
export const whenT = t => ({ chat_wait: `${t.client || 'Човек'} чака отговор над ${t.min >= 60 && t.min % 60 === 0 ? (t.min === 60 ? 'час' : t.min / 60 + ' часа') : t.min + ' минути'}`, chat_msg: `Ново съобщение${t.client ? ' от ' + t.client : ''}${words(t.words)}`, task_done: `${ag(t.bot).n} приключи задача${words(t.words)}`, every: `${up1(every(t.min || 60))}, от ${t.from} до ${t.to}`, hook: 'Сигнал от друга програма', site_down: `Спре страница${t.client ? ' на ' + t.client : ', която следиш'}` })[t.type] || 'Друго';
const TI = { chat_wait: 'clock', chat_msg: 'msg', task_done: 'rules', every: 'week', hook: 'bolt', site_down: 'globe' };
// Поредицата: какво я пуска и стъпките една след друга.
const flowH = (t, st) => `<div class="flow"><div class="fn trig"><span class="fi">${oi(TI[t.type] || 'bolt')}</span><div><small>Когато</small><b>${esc(whenT(t))}</b></div></div>${st.map((s, i) => `<div class="fn ${s.type}">${s.type === 'notify' ? `<span class="fi">${oi('bell')}</span>` : face(s.bot, 36)}<div><small>${i + 1}. ${s.type === 'notify' ? 'Казва ти' : esc(ag(s.bot).n)}</small><b>${esc(s.type === 'notify' ? s.text : s.brief)}</b></div></div>`).join('')}</div>`;
export function autosH() {
  const wk = S.week.filter(e => e.on_).length, on = S.once.length;
  return `<div class="pg wide">${ph('Автоматизации', 'Когато стане едно, Jarvis сам прави друго, стъпка по стъпка. Можеш и само да му го кажеш с думи.', `<button class="b y" data-a="addauto2">${ic('plus')}Нова автоматизация</button>`)}
 ${S.autos.length ? `<div class="autos">${S.autos.map(a => `<article class="auto ${a.on ? 'is-on' : ''}"><header><div><h3><button data-a="auto" data-v="${a.id}">${esc(a.n)}</button></h3><span>${a.steps.length > 1 ? `${a.steps.length} стъпки · ` : ''}${a.runs ? `${plural(a.runs, 'пускане', 'пускания')}, последно преди ${ago(a.last)}` : 'още не е тръгвала'}</span>${quietH(a)}</div><button class="sw" role="switch" aria-checked="${a.on}" aria-label="${esc(a.n)}" data-a="autosw" data-v="${a.id}"></button></header>${flowH(a.trig, a.steps)}<footer><button class="b sm" data-a="auto" data-v="${a.id}">${ic('edit')}Промени</button><button class="b sm" data-a="autotest" data-v="${a.id}">${ic('play')}Пробвай сега</button></footer></article>`).join('')}</div>` : empty('Още няма автоматизации', 'Включи някоя от готовите по-долу или направи своя.')}
 ${S.ready.length ? `${cap('Готови за включване')}<div class="tpls">${S.ready.map(r => `<article class="tpl"><div><h3>${esc(r.n)}</h3><p>${esc(r.d)}</p></div>${flowH(r.trig, r.steps)}<button class="b sm" data-a="ready" data-v="${r.i}">Включи</button></article>`).join('')}</div>` : ''}
 ${cap('По ден и час')}<div class="box">${line('week', 'week', 'Седмица и напомняния', [wk ? plural(wk, 'редовна задача', 'редовни задачи') : 'Каквото се повтаря в точен ден и час', on && `${plural(on, 'записано', 'записани')} за веднъж`].filter(Boolean).join(', '))}</div></div>`;
}
const quietH = a => a.quiet && a.quiet.at >= (a.hist.find(h => !h.q)?.at || 0) ? `<span>Последна проверка преди ${ago(a.quiet.at)}: нищо ново</span>` : '';

/* ---- модели ---- */
const other = p => p === 'claude' ? 'codex' : 'claude', SCOPE = { opus: 'Opus', sonnet: 'Sonnet', haiku: 'Haiku', fable: 'Fable' };
// Свършил лимит и излязъл от акаунта ИИ: какво става и какво може да се направи веднага.
const gateH = () => S.limits.gates.map(g => { const n = S.tasks.filter(t => t.s === 'queue' && t.l === g.p).length; return `<div class="hli"><b>Лимитът на ${L[g.p]}${g.scope ? ` за ${SCOPE[g.scope] || esc(g.scope)}` : ''} свърши</b><span>Връща се ${esc(g.say)}. ${n ? `${n === 1 ? 'Една задача чака и ще тръгне сама' : `${n} задачи чакат и ще тръгнат сами`}.` : 'Чакащото ще тръгне само.'}</span><div class="hb">${n ? btn('lswap', g.p, `Дай ${n === 1 ? 'я' : 'ги'} на ${L[other(g.p)]}`, 'sm') : ''}${btn('lclear', g.p, 'Вече работи', 'sm')}</div></div>`; }).join('');
const loginH = () => S.limits.logins.filter(l => dev(l.dev)).map(l => `<div class="hli"><b>${L[l.p]} на ${esc(onD(dev(l.dev).n))} излезе от акаунта си</b><span>${howIn(l.p, dev(l.dev))}</span><div class="hb">${btn('loginok', l.p + ':' + l.dev, 'Влязох', 'sm')}</div></div>`).join('');
const vhod = win => win ? '& "$HOME\\.jarvis\\vhod.cmd"' : '~/.jarvis/vhod';
const howIn = (p, d) => `На компютъра отвори ${isWin(d) ? 'PowerShell' : 'Terminal'}, напиши <b class="kbd">${esc(vhod(isWin(d)))}</b> и влез.`;
const pc = x => Math.round(Math.min(1, x) * 100);
const winH = (t, w) => !w ? '' : `<div class="lim ${w.used >= .8 ? 'hot' : ''}"><div><span>${t}</span><span>${w.reset ? 'започна наново' : pc(w.used) + '%'}</span></div><div class="bar"><span style="width:${w.reset ? 0 : pc(w.used)}%"></span></div>${w.say ? `<small>Нулира се ${esc(w.say)}</small>` : ''}</div>`;
export function modelsH() {
  const M = S.models.map, own = S.models.list.filter(m => m.own), u = {}, q = S.limits.quota; for (const x of S.usage) { const o = u[x.provider] ??= { t: 0, r: 0 }; o.t += x.tokens; o.r += x.runs; }
  return `<div class="pg wide">${ph('Модели', 'Кой изкуствен интелект и кой точно негов модел върши всяка работа. Сменя се с едно докосване.')}
 ${gateH() || loginH() ? `<div class="box hot">${gateH()}${loginH()}</div>` : ''}
 ${cap('Колко е изразходвано')}<div class="cols q2">${Object.keys(L).map(p => `<div class="box"><div class="li"><div class="tags"><span class="ai ${p}">${L[p]}</span></div>${u[p] ? `<small class="mut">${plural(u[p].r, 'пускане', 'пускания')} тази седмица</small>` : ''}</div>${q[p]?.five || q[p]?.week ? winH('Последните 5 часа', q[p].five) + winH('Седмицата', q[p].week) + `<div class="lim"><small style="margin:0">Към ${local(q[p].seen).time}${local(q[p].seen).date === local(now()).date ? '' : ' на ' + sayAt(q[p].seen).replace(/ в .*/, '')}</small></div>` : `<div class="li"><div class="mut sm">Ще се покаже след първата задача с ${L[p]}.</div></div>`}</div>`).join('')}</div>
 <div class="box">${sw('swapsw', '', 'При свършен лимит сам давай на другия', S.limits.swap, '<span>Само незапочнати задачи, които и другият умее</span>')}</div>
 ${cap('Три нива на работа')}<div class="tiers">${TR.map((t, i) => { const n = S.bots.filter(b => b.tier === t && !b.model).length; return `<section class="tier"><div class="lv" aria-hidden="true">${[0, 1, 2].map(k => `<i class="${k > i ? 'off' : ''}"></i>`).join('')}</div><h3>${TIERN[t][0]}</h3><p>${TIERN[t][1]}</p>${Object.keys(L).map(p => `<button class="mrow" data-a="pickm" data-v="tier:${p}.${t}" aria-label="${TIERN[t][0]} с ${L[p]}: ${esc(mname(p, M[p + '.' + t]))}"><span class="ai ${p}">${L[p]}</span><b>${esc(mname(p, M[p + '.' + t]))}</b>${ic('r')}</button>`).join('')}<small>${n ? `${n} ${n === 1 ? 'бот работи' : 'бота работят'} на това ниво` : 'Никой бот не е на това ниво'}</small></section>`; }).join('')}</div>
 <div class="cols"><div>${cap('Кой бот с какво работи')}<div class="box">${S.bots.map(b => `<button class="li" data-a="pickm" data-v="bot:${b.id}">${face(b.id, 44)}<div><b>${esc(b.n)}</b><div class="tags"><span class="ai ${b.provider}">${esc(mlabel(b.provider, bmodel(b)))}</span><span class="tag">${b.model ? 'винаги този модел' : TIERN[b.tier][0].toLowerCase()}</span></div></div>${ic('r')}</button>`).join('')}</div></div>
 <div>${cap('Разговорът с Jarvis')}<div class="box"><button class="li" data-a="pickm" data-v="brain"><div class="j">${jarvis}</div><div><b>Кой мисли, когато му пишеш</b><div class="tags"><span class="ai claude">${esc(mlabel('claude', M.brain))}</span></div></div>${ic('r')}</button></div>
 ${cap('Свои модели')}${own.length ? `<div class="box">${own.map(m => `<div class="li"><div><b>${esc(m.n)}</b><div class="tags"><span class="ai ${m.p}">${L[m.p]}</span>${m.n === m.id ? '' : `<span class="tag">${esc(m.id)}</span>`}</div></div><button class="x2" data-a="dropm" data-v="${esc(m.p + ':' + m.id)}" aria-label="Махни ${esc(m.n)} от списъка">${ic('x')}</button></div>`).join('')}</div>` : ''}<button class="b cta" data-a="newm">${ic('plus')}Добави точен модел</button><p class="mut sm" style="margin-top:-8px">За модел, който го няма в списъка. Пише се точното му име, както го показва Claude Code или Codex.</p></div></div></div>`;
}

/* ---- състояние и версия ---- */
const LAB = { device: ['device', 'Отвори компютъра'], update: ['sub', 'Към „Версия“'], tg: ['tg', 'Отвори Telegram'], login: ['loginok', 'Влязох'], feed: ['feed', 'Оправи го'] };
const hBtn = a => { const l = LAB[a?.a]; return l ? `<div class="hb">${btn(l[0], a.a === 'update' ? 'upd' : a.a === 'login' ? a.v.p + ':' + a.v.dev : a.v, l[1], 'sm')}</div>` : ''; };
const hLi = h => `<div class="hli ${h.level > 1 ? 'bad' : ''}"><b>${esc(h.t)}</b><span>${esc(h.d)}</span>${hBtn(h.act)}</div>`;
const nWant = n => n === 1 ? 'Едно нещо иска внимание' : `${n} неща искат внимание`;
const gb = n => n >= 1e10 ? Math.round(n / 1e9) : (n / 1e9).toFixed(1).replace('.', ',');
let chk = { on: false, rows: null };
const run = '<div class="pb" role="progressbar" aria-label="Работя"><span></span></div>';
// Новата версия: какво носи и един голям бутон. Същото стои в „Поглед“, в „Версия“ и под съобщението в разговора.
const newV = () => { const u = S.upd; return `<section class="nv"><div class="nvh"><div class="j">${jarvis}</div><div><h3>Има нова версия</h3><span>${u.notes.length ? 'Какво е новото' : 'Готова е за слагане'}</span></div></div>${u.notes.length ? `<ul>${u.notes.slice(0, 8).map(n => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}<button class="b y" data-a="update">Инсталирай най-новата версия</button><p>Отнема около минута. Пазя копие на всичко и ако нещо не тръгне, сам връщам сегашната.</p></section>`; };
const workV = () => `<section class="nv"><div class="nvh"><div class="j think">${jarvis}</div><div><h3>Слагам новата версия</h3><span>Около минута</span></div></div>${run}<p>Страницата ще се презареди сама. Започнатите задачи продължават.</p></section>`;

/* ---- клиенти ---- */
const full = c => !!(c && (c.about || c.rules || c.links?.length || c.rivals));
// Досиетата и работата по клиенти, събрани по име. Клиент без досие пак се вижда.
function people() {
  const a = clients(), have = new Set(S.clients.map(c => low(c.n))), l = [...S.clients.filter(c => !c.gone).map(c => ({ n: c.n, d: c, x: a.find(x => low(x.n) === low(c.n)) })), ...a.filter(x => !have.has(low(x.n))).map(x => ({ n: x.n, x }))], w = p => p.x ? p.x.wait + p.x.chat : 0;
  return l.sort((p, q) => w(q) - w(p) || (q.x?.run || 0) - (p.x?.run || 0) || p.n.localeCompare(q.n, 'bg'));
}
const letter = n => `<span class="av2">${esc((n.match(/[\p{L}\p{N}]/u)?.[0] || '?').toUpperCase())}</span>`;

/* ---- проектите от Claude ---- */
// Папките идват сами от компютрите. Проектите от claude.ai стоят само там, затова се внасят от файла с данните му.
let PR = {}, PI = {};   // отвореният проект; какво става с избрания файл
const placeOf = p => p.src === 'claude' ? 'claude.ai' : [dev(p.d)?.n || 'Откачен компютър', p.src === 'cowork' && 'Cowork'].filter(Boolean).join(', '), rulesN = n => n ? plural(n, 'файл с правила', 'файла с правила') : 'без правила';
const projLi = p => `<button class="li ${p.lost || p.gone ? 'dimd' : ''}" data-a="proj" data-v="${p.id}" data-n="${esc(low([p.n, p.p, placeOf(p)].join(' ')))}">${oi(p.src === 'claude' ? 'brain' : 'folder')}<div><b>${esc(p.n)}</b><span>${esc([placeOf(p), p.src === 'claude' ? (p.r ? 'с указания' : 'без указания') : p.err ? 'папката е заключена' : rulesN(p.r), p.lost ? 'папката я няма' : p.at && p.src !== 'claude' ? `преди ${ago(p.at)}` : ''].filter(Boolean).join(' · '))}</span></div>${ic('r')}</button>`;
const fileX = (k, l) => l.map((f, i) => more1(k + i, esc(f.n), `<div class="quote">${fold(`${PR.id}${k}${i}`, md(f.t))}</div>${f.more ? note('Дълъг е, тук е началото му.') : ''}`)).join('');
const JSONS = /(^|\/)projects(\/[^/]+)?\.json$/i;
// Отваря ZIP тук, в браузъра, и вади само проектите. Разговорите в него дори не се разопаковат.
async function unzip(file) {
  const view = async (a, b) => new DataView(await file.slice(a, b).arrayBuffer()), big = (v, o) => Number(v.getBigUint64(o, true)), bad = () => { throw new Error('Файлът не се отваря. Свали го наново от връзката в имейла.'); };
  const t = await view(Math.max(0, file.size - 65557), file.size); let e = t.byteLength - 22; while (e >= 0 && t.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) bad();
  let size = t.getUint32(e + 12, true), at = t.getUint32(e + 16, true);
  if (at === 0xffffffff || size === 0xffffffff) { if (e < 20 || t.getUint32(e - 20, true) !== 0x07064b50) bad(); const o = big(t, e - 12), z = await view(o, o + 56); size = big(z, 40); at = big(z, 48); }
  const d = await view(at, at + size), out = [];
  for (let p = 0; p + 46 <= d.byteLength && d.getUint32(p, true) === 0x02014b50;) {
    const how = d.getUint16(p + 10, true), nl = d.getUint16(p + 28, true), xl = d.getUint16(p + 30, true), cl = d.getUint16(p + 32, true), name = new TextDecoder().decode(new Uint8Array(d.buffer, p + 46, nl)); let c = d.getUint32(p + 20, true), u = d.getUint32(p + 24, true), o = d.getUint32(p + 42, true);
    for (let x = p + 46 + nl, end = x + xl; x + 4 <= end; x += 4 + d.getUint16(x + 2, true)) if (d.getUint16(x, true) === 1) { let k = x + 4; if (u === 0xffffffff) { u = big(d, k); k += 8; } if (c === 0xffffffff) { c = big(d, k); k += 8; } if (o === 0xffffffff) o = big(d, k); }
    p += 46 + nl + xl + cl; if (!JSONS.test(name) || u > 3e8) continue;
    const h = await view(o, o + 30), s = o + 30 + h.getUint16(26, true) + h.getUint16(28, true), b = file.slice(s, s + c); if (how !== 0 && how !== 8) bad();
    out.push(await new Response(how ? b.stream().pipeThrough(new DecompressionStream('deflate-raw')) : b).text());
  }
  return out;
}
// Файловете към един проект влизат, докато се съберат: останалите се броят и това се казва.
function projIn(x) {
  const s = v => typeof v === 'string' ? v : '', docs = [], len = v => new TextEncoder().encode(v).length; let room = 8e5, left = 0;
  for (const f of [].concat(x.docs || x.files || []).filter(f => f && typeof f === 'object')) { const t = s(f.content ?? f.text), n = s(f.filename ?? f.name) || 'файл', b = len(JSON.stringify(t)); if (t && b < room && docs.length < 60) { docs.push({ n, t }); room -= b; } else left++; }
  return { key: String(x.uuid ?? x.id), name: x.name, about: s(x.description), rules: s(x.prompt_template ?? x.instructions).slice(0, 6e4), docs, left, at: Date.parse(x.updated_at ?? x.created_at) || 0 };
}
async function bring(l) {
  if (PI.on || !l.length) return; const me = PI = { on: true }, show = () => { if (PI === me && cur?.[0] === 'addproj') sheet('addproj', ''); }; show();
  try {
    const js = []; for (const f of l) js.push(...(/\.json$/i.test(f.name) ? [await f.text()] : await unzip(f)));
    const all = js.flatMap(t => { let o; try { o = JSON.parse(t); } catch { throw new Error('Файлът е прекъснат. Свали го наново от връзката в имейла.'); } return Array.isArray(o) ? o : Array.isArray(o?.projects) ? o.projects : [o]; }).filter(x => x && typeof x.name === 'string' && x.name.trim() && (x.uuid || x.id) && !x.chat_messages && !x.is_starter_project);
    if (!all.length) throw new Error('В този файл не намерих проекти. Ако имаш такива в claude.ai, добави ги на ръка.');
    let n = 0, left = 0; for (const x of all) { const p = projIn(x); await api('project_bring', p); n++; left += p.left; } me.on = false; me.ok = `${n === 1 ? 'Внесен е 1 проект с указанията му' : `Внесени са ${n} проекта с указанията им`}.${left ? ` ${plural(left, 'файл не се събра', 'файла не се събраха')} или не ${left === 1 ? 'е' : 'са'} текст.` : ''}`;
  } catch (e) { me.on = false; me.err = e.message; } show(); if (PI === me && cur?.[0] !== 'addproj') toast(me.ok || me.err);
}

/* ---- следени страници ---- */
const host = u => { try { const x = new URL(u); return x.host.replace(/^www\./, '') + (x.pathname === '/' ? '' : decodeURI(x.pathname)); } catch { return u; } };
const siteS = s => !s.on ? ['', 'Спряна'] : s.down ? ['bad', `Има проблем от ${ago(s.down)}: ${s.err}`] : s.err ? ['mid', `Проверявам пак: ${s.err}`] : !s.at ? ['', 'Ще я проверя до минути'] : ['ok', `Отваря се, проверена преди ${ago(s.at)}`];
const siteLi = s => { const [c, t] = siteS(s); return `<button class="li" data-a="site" data-v="${s.id}" data-n="${esc(low(s.url + ' ' + s.c))}"><i class="dt ${c}"></i><div><b class="one">${esc(host(s.url))}</b><span>${esc([s.c, t].filter(Boolean).join(' · '))}</span></div>${ic('r')}</button>`; };

/* ---- файлове ---- */
const FT = [['', 'Всички'], ['img', 'Картинки'], ['video', 'Видео'], ['page', 'Страници'], ['doc', 'Документи']], files = new Map();
const fk = f => /^image\//.test(f.mime) ? 'img' : /^video\//.test(f.mime) ? 'video' : /^text\/html/.test(f.mime) ? 'page' : 'doc', furl = f => '/api/file/' + enc(f.id), ext = f => (/\.([^.]{1,5})$/.exec(f.name)?.[1] || 'файл').toUpperCase(), size = n => n >= 1e6 ? (n / 1e6).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(n / 1e3)) + ' KB';
let FL = { type: '' };
const fsig = () => S.tasks.reduce((n, t) => n + t.n, 0) + ':' + S.done;
// Първата страница се чете наново, щом излезе нов файл. „Покажи още“ добавя под нея.
async function loadF(more) {
  const me = FL; if (me.on) return; me.on = true; me.err = ''; const sig = fsig(), last = more && me.l?.at(-1);
  try {
    const r = await api(`files?type=${me.type}${last ? '&before=' + enc(last.at + ':' + last.id) : ''}`); for (const f of r) files.set(f.id, f);
    if (last) { me.l.push(...r); me.end = r.length < 24; }
    else { const z = r.at(-1), old = r.length < 24 ? [] : (me.l || []).filter(f => (f.at < z.at || (f.at === z.at && f.id < z.id)) && !r.some(x => x.task === f.task && x.name === f.name)); me.end = r.length < 24 || (!!old.length && me.end); me.l = [...r, ...old]; }
    me.sig = sig;
  } catch (e) { me.err = e.message; }
  me.on = false; if (U.sub === 'files' && FL === me) render();
}
const thumb = f => ({ img: () => `<img src="${furl(f)}" alt="" loading="lazy" decoding="async">`, video: () => `<video src="${furl(f)}#t=0.1" preload="metadata" muted playsinline tabindex="-1"></video><i class="pl">${ic('play')}</i>`, page: () => `<span>${oi('globe')}Страница</span>`, doc: () => `<span>${ic('file')}${esc(ext(f))}</span>` })[fk(f)]();
const fcard = f => `<button class="fc" data-a="file" data-v="${f.id}"><div class="ft">${thumb(f)}</div><b>${esc(f.name)}</b><small>${esc([f.c, 'преди ' + ago(f.at)].filter(Boolean).join(' · '))}</small></button>`;

/* ---- седмица и веднъж ---- */
const onceLi = o => `<button class="li" data-a="once" data-v="${o.id}">${oi(o.kind === 'say' ? 'bell' : 'play')}<div><b>${esc(o.t)}</b><span>${o.s === 'late' ? 'Закъсня. Чака да кажеш дали да тръгне' : esc([up1(sayAt(o.at)), o.kind === 'say' ? '' : ag(o.bot).n, o.c].filter(Boolean).join(', '))}</span></div>${ic('r')}</button>`;
const swLi = (open, a, v, t, s, on, off = '') => `<div class="li sl ${on ? '' : 'dimd'}"><button data-a="${open}" data-v="${v}"><b>${t}</b>${s ? `<span>${s}</span>` : ''}</button><button class="sw" role="switch" aria-checked="${!!on}" aria-label="${off || t}" data-a="${a}" data-v="${v}"></button></div>`;

/* ---- архив ---- */
const AK = [['mem', 'Памет'], ['week', 'Редовни'], ['autos', 'Автоматизации'], ['rules', 'Правила'], ['cl', 'Клиенти']]; let AR = { k: 'mem' };
async function loadA() { const me = AR; if (me.on || me.k === 'cl') return; me.on = true; me.err = ''; try { me.l = await api('archive?k=' + me.k); } catch (e) { me.err = e.message; } me.on = false; if (U.sub === 'arch' && AR === me) render(); }

const soon = '<div class="li"><div class="mut">Зареждам…</div></div>', again2 = (t, a) => `<p class="warn">${esc(t)}</p>${btn(a, '', 'Опитай пак')}`;

export const V = {
  '': () => {
    const h = S.health.length, d = S.devices.filter(d => d.on).length, cl = people(), w = cl.filter(p => p.x && p.x.wait + p.x.chat).length, s = S.sites.filter(s => s.on), bad = s.filter(s => s.down).length, ch = S.chats.filter(c => c.on).length, u = S.upd, prs = S.projects.list.filter(p => !p.gone && !p.lost).length;
    return ph('Още', 'Клиенти, проекти, файлове, памет и настройки.') + `<button class="srch" data-a="find">${oi('find')}<span>Търси задача, клиент, файл…</span></button>
 <div class="box">${line('health', h ? 'warn' : 'ok', h ? nWant(h) : 'Всичко е наред', h ? esc(S.health[0].t) : '', h ? 'hbad' : 'hok')}</div>
 <div class="box">${line('clients', 'people', 'Клиенти', cl.length ? plural(cl.length, 'клиент', 'клиента') + (w ? `, ${w} ${w === 1 ? 'чака' : 'чакат'} нещо` : '') : 'Кой какво прави и как говори')}${line('proj', 'folder', 'Проекти', prs ? `${plural(prs, 'проект', 'проекта')} от Claude, с правилата им` : 'Папките и правилата ти от Claude')}${line('files', 'img', 'Файлове', 'Каквото са направили ботовете')}${line('sites', 'globe', 'Следени страници', bad ? `<span class="err">${plural(bad, 'има проблем', 'имат проблем')}</span>` : s.length ? `Следя ${plural(s.length, 'страница', 'страници')}` : 'Казва ти, ако сайт на клиент спре')}${line('chats', 'msg', 'Чатове', ch ? `Следи ${plural(ch, 'чат', 'чата')}` : 'WhatsApp, Viber и други')}${line('dev', 'pc', 'Компютри', `${d} от 3 на линия`)}</div>
 <div class="box">${line('mem', 'brain', 'Памет', 'Каквото знае един, знаят всички')}${line('rules', 'rules', 'Правила', 'Кога да те пита и кое къде отива')}${line('arch', 'arch', 'Архив', 'Нищо не се трие, всичко се връща')}</div>
 <div class="box">${line('set', 'gear', 'Настройки', 'Вид, известия, Telegram и глас')}${line('upd', 'up', 'Версия', u.s === 'new' ? '<span class="new">Има нова версия</span>' : u.s === 'work' ? 'Слагам новата версия' : !u.key ? 'Свържи обновяването' : u.s === 'err' ? 'Последната проверка не стана' : u.s === 'same' ? 'Това е последната' : 'Новите версии идват тук')}</div>`;
  },
  proj: () => {
    const a = S.projects.list, l = a.filter(p => !p.gone && !p.lost), lost = a.filter(p => !p.gone && p.lost), off = a.filter(p => p.gone), own = S.projects.own;
    return head('Проекти', 'Всичко, по което работиш в Claude, с правилата, паметта и разговорите му.') + cta('Добави от claude.ai', 'addproj')
      + (own.length ? `<div class="box">${own.map(o => `<button class="li" data-a="proj" data-v="${o.id}">${oi('rules')}<div><b>Общите ти правила</b><span>${esc([dev(o.d)?.n, rulesN(o.r)].filter(Boolean).join(' · '))}</span></div>${ic('r')}</button>`).join('')}</div>` : '')
      + (l.length ? `${srch('pr', 'Търси проект', l.length)}<div class="box" data-f="pr">${l.map(projLi).join('')}${none}</div>` : empty('Още няма проекти', S.devices.length ? 'Папките, в които работиш с Claude, идват тук сами, до десетина минути след като компютърът е на линия.' : 'Първо свържи компютър. Папките, в които работиш с Claude на него, идват тук сами.'))
      + (lost.length ? `${cap('Вече ги няма на компютъра')}<div class="box">${lost.map(projLi).join('')}</div>` : '') + (off.length ? `${cap('Скрити')}<div class="box">${off.map(projLi).join('')}</div>` : '');
  },
  health: () => {
    const l = S.health, k = S.disk || {}, b = S.backup || {};
    return head('Състояние', 'Сам следя компютрите, входовете, копията и сайтовете. Ако нещо спре, ще ти пиша.') + (l.length ? `${cap(nWant(l.length))}<div class="box">${l.map(hLi).join('')}</div>` : `<div class="box"><div class="li hok">${oi('ok')}<div><b>Всичко е наред</b><span>Няма нищо за оправяне.</span></div></div></div>`)
      + (chk.on ? `<div class="box"><div class="hli"><b>Проверявам всичко</b><span>Отнема до десетина секунди.</span>${run}</div></div>` : cta('Провери всичко', 'checkall'))
      + (chk.rows && !chk.on ? `${cap('Последната проверка')}<div class="box">${chk.rows.map(r => `<div class="li"><i class="dt ${r.ok === true ? 'ok' : r.ok === false ? 'bad' : ''}"></i><div><b>${esc(r.t)}</b><span>${esc(r.d)}</span></div></div>`).join('')}</div>` : '')
      + `${cap('Данните ти')}<div class="box"><div class="li"><div><b>Резервно копие</b><span>${esc(b.text || 'Първото копие става тази нощ.')}</span></div></div>${k.total ? `<div class="li"><div><b>Място на сървъра</b><span>Свободни ${gb(k.free)} от ${gb(k.total)} GB</span></div></div>` : ''}</div>${cta('Копирай за Zevs', 'diag')}`;
  },
  clients: () => {
    const l = people(), g = S.clients.filter(c => c.gone).length;
    return head('Клиенти', 'Каквото пише в досието на клиента, го знаят всички ботове.') + cta(ic('plus') + 'Нов клиент', 'cedit') + (l.length ? `${srch('cl', 'Търси клиент', l.length)}<div class="box" data-f="cl">${l.map(p => `<button class="li" data-a="client" data-v="${esc(p.n)}" data-n="${esc(low(p.n + ' ' + (p.d?.alias || '')))}">${letter(p.n)}<div><b>${esc(p.n)}</b><span>${esc([p.x ? clientS(p.x) : '', full(p.d) ? '' : 'още няма досие'].filter(Boolean).join(', ') || 'Спокойно')}</span></div>${ic('r')}</button>`).join('')}${none}</div>` : empty('Още няма клиенти', 'Добави първия с две изречения: какво прави и как говори. Ботовете ще го четат преди всяка задача.')) + (g ? `<div class="more"><button data-a="arch" data-v="cl">${plural(g, 'клиент', 'клиента')} в архива</button></div>` : '');
  },
  sites: () => {
    const l = [...S.sites].sort((a, b) => !!b.down - !!a.down || b.on - a.on);
    return head('Следени страници', 'Отварям ги на всеки 5 минути. Спре ли някоя, ти казвам веднага.') + cta(ic('plus') + 'Следи страница', 'addsite') + (l.length ? `${srch('st', 'Търси страница', l.length)}<div class="box" data-f="st">${l.map(siteLi).join('')}${none}</div>` : empty('Още не следя страници', 'Дай ми лендинга на клиент, който върви с реклама. Ако спре, ще разбереш преди него.'));
  },
  files: () => {
    if (FL.sig !== fsig() && !FL.on && !FL.err) queueMicrotask(() => loadF());
    const l = FL.l; return head('Файлове', 'Каквото са направили ботовете, най-новото отгоре.') + `<div class="fbar" role="group" aria-label="Кои файлове">${FT.map(([k, t]) => `<button data-a="ftype" data-v="${k}" aria-pressed="${FL.type === k}">${t}</button>`).join('')}</div>`
      + (FL.err && !l ? again2(FL.err, 'fretry') : !l ? `<div class="fg">${'<div class="fc sk"><div class="ft"></div></div>'.repeat(4)}</div>` : l.length ? `<div class="fg">${l.map(fcard).join('')}</div>${FL.err ? again2(FL.err, 'fmore') : FL.end ? '' : cta('Покажи още', 'fmore')}` : empty(FL.type ? 'Няма такива файлове' : 'Още няма файлове', FL.type ? 'Виж в „Всички“.' : 'Щом някой бот направи картинка, страница или документ, ще ги намериш тук.'));
  },
  dev: () => head('Компютри', 'На всеки върви малка програма, която взима задачи оттук.') + `<div class="box">${K.map(k => { const d = byKind(k); return d ? `<button class="li" data-a="device" data-v="${d.id}"><div><b>${esc(d.n)}</b><span class="${d.on ? 'on' : 'off'}">${d.on ? 'На линия' : `Няма връзка${d.seen ? ' от ' + ago(d.seen) : ''}`}</span><span>${[d.claude && 'Claude Code', d.codex && 'Codex'].filter(Boolean).join(' и ') || 'Няма Claude Code и Codex'}</span></div>${ic('r')}</button>` : `<div class="li row"><div><b>${KN[k]}</b><span>Не е свързан</span></div><button class="b" data-a="pair" data-v="${k}">Свържи</button></div>`; }).join('')}</div>`,
  rules: () => { const a = S.rules.filter(r => r.type === 'auto'), r = S.rules.filter(r => r.type === 'route'), l = x => x.map(r => swLi('rulee', 'rule', r.id, esc(r.text), '', r.on_)).join(''); return head('Правила', 'Jarvis добавя правило, когато му кажеш „за това не ме питай“.') + `${cap('Без да ме пита')}<div class="box">${l(a) || '<div class="li"><div>Засега Jarvis те пита за всичко важно.</div></div>'}</div>${cta('Добави', 'addauto')}${cap('Кое къде отива')}<div class="box">${l(r) || '<div class="li"><div>Jarvis избира сам компютъра и бота.</div></div>'}</div>${cta('Добави', 'addroute')}${cap('Винаги минава през теб')}<div class="box">${['Публикуване и нови кампании', 'Бюджети и всичко платено', 'Изпращане на имейли и съобщения', 'Нищо не се трие'].map(x => `<div class="li">${oi('ok')}<div>${x}</div></div>`).join('')}</div>`; },
  mem: () => head('Памет', 'Claude и ChatGPT четат едно и също. Не обясняваш два пъти.') + cta('Запомни нещо', 'addmem') + (S.mem.length ? `${srch('mem', 'Търси в паметта', S.mem.length)}<div class="box" data-f="mem">${S.mem.map(m => `<div class="li sl" data-n="${esc(low(m.text + ' ' + m.client))}"><button data-a="meme" data-v="${m.id}">${esc(m.text)}<span>${esc([m.client, m.source].filter(Boolean).join(', '))}</span></button><button class="x2" data-a="memoff" data-v="${m.id}" aria-label="Премести в архива">${ic('x')}</button></div>`).join('')}${none}</div>` : empty('Паметта е празна', 'Кажи ми нещо веднъж и всички ботове ще го знаят.')),
  chats: () => { const on = S.chats.filter(c => c.on); return head('Чатове', 'Jarvis чете само избраните от теб. Никога не праща сам.') + (S.chats.length ? cta('Избери кои да следя', 'pickchats') : '') + (on.length ? `<div class="box">${on.map(chatLi).join('')}</div>` : '') + `${cap('Откъде се чете')}<div class="box">${[['wa', 'WhatsApp', 'От приложението WhatsApp на Mac'], ['vib', 'Viber', 'От приложението Viber на някой от компютрите'], ['win', 'Известия от Windows', 'Viber, WhatsApp, Messenger и други']].map(([k, n, d]) => { const f = S.feeds.find(f => f.src === k); return `<button class="li" data-a="feed" data-v="${k}"><div><b>${n}</b><span>${f ? (f.err ? '' : `Чете се от ${esc(onD(dev(f.dev)?.n) || 'откачен компютър')}`) : d}</span>${f?.err ? `<span class="err">${esc(ferr(f.err))}</span>` : ''}</div>${ic('r')}</button>`; }).join('')}</div>`; },
  week: () => head('Седмица', 'Каквото е включено, Jarvis го пуска сам. Докосни ред, за да го смениш.') + cta(ic('plus') + 'Добави нещо редовно', 'addweek') + `${cap('Веднъж')}<div class="box">${S.once.map(onceLi).join('')}<button class="li" data-a="addonce" data-v="say">${ic('plus')}<div><b>Напомни ми или пусни задача</b><span>За точен ден и час, само веднъж</span></div>${ic('r')}</button></div>` + [7, 8, 0, 1, 2, 3, 4, 5, 6].map(d => { const e = S.week.filter(e => e.day === d); return e.length ? `${cap(D[d] + (d === S.today ? ', днес' : ''))}<div class="box">${e.map(e => swLi('weeke', 'week', e.id, `${e.time}&ensp;${esc(e.title)}`, esc([ag(e.bot).n, e.client].filter(Boolean).join(', ')), e.on_, `${e.time} ${esc(e.title)}`)).join('')}</div>` : ''; }).join(''),
  arch: () => {
    const l = AR.k === 'cl' ? S.clients.filter(c => c.gone).map(c => ({ id: c.id, t: c.n, d: '', at: 0 })) : AR.l; if (!l && !AR.on && !AR.err) queueMicrotask(loadA);
    return head('Архив', 'Нищо не се трие. Каквото си махнал, чака тук да го върнеш.') + `<div class="fbar" role="group" aria-label="Какво">${AK.map(([k, t]) => `<button data-a="arch" data-v="${k}" aria-pressed="${AR.k === k}">${t}</button>`).join('')}</div>` + (AR.err ? again2(AR.err, 'aretry') : !l ? `<div class="box">${soon}</div>` : l.length ? `${srch('ar', 'Търси в архива', l.length)}<div class="box" data-f="ar">${l.map(r => `<div class="li row" data-n="${esc(low(r.t + ' ' + r.d))}"><div>${esc(r.t)}<span>${esc([r.d, r.at && sayAt(r.at).replace(/ в \d\d:\d\d$/, '')].filter(Boolean).join(', '))}</span></div>${btn('unarch', AR.k + ':' + r.id, 'Върни')}</div>`).join('')}${none}</div>` : empty('Тук няма нищо', 'Каквото преместиш в архива, ще се появи тук.'));
  },
  upd: () => {
    const u = S.upd, d = u.exp ? (u.exp - now()) / 864e5 : 99, back = u.key && u.back && u.s !== 'work' ? `<div class="more"><button data-a="upback" data-v="">Върни предишната версия${/\d\d\.\d\d/.test(u.back) ? ' от ' + esc(u.back) : ''}</button></div>` : '';
    return head('Версия', 'Новите версии идват сами. Ти решаваш кога да се сложат.')
      + (!u.key ? `<div class="box"><div class="hli"><b>Трябва само един ключ</b><span>Дава ти го Zevs. Поставяш го веднъж и оттам нататък новите версии излизат тук сами.</span></div></div><button class="b y wide1" data-a="ukey">Сложи ключа</button>`
        : u.s === 'work' ? workV()
        : u.s === 'new' && !u.bad ? newV()
        : u.s === 'new' ? `<div class="box"><div class="hli"><b>Има нова версия</b>${u.notes.slice(0, 8).map(n => `<span>${esc(n)}</span>`).join('')}</div></div><p class="warn">${esc(u.bad)}</p>${cta('Опитай пак', 'update')}`
        : u.s === 'err' ? `<p class="warn">${esc(u.err)}</p>${u.no ? cta('Сложи нов ключ', 'ukey') : cta('Провери пак', 'updcheck')}`
        : `<div class="box"><div class="li ${u.s === 'same' ? 'hok' : ''}">${oi(u.s === 'same' ? 'ok' : 'up')}<div><b>${u.s === 'same' ? 'Това е последната версия' : 'Още не съм проверявал'}</b><span>${u.at ? `Проверено преди ${ago(u.at)}` : 'Проверявам на всеки пет минути'}</span></div></div></div>${cta('Провери сега', 'updcheck')}`)
      + (u.key && !u.no && d < 15 ? `<p class="warn">${d > 0 ? `Ключът за новите версии изтича ${sayAt(u.exp).replace(/ в \d\d:\d\d$/, '')}.` : 'Ключът за новите версии изтече.'} Поискай нов от Zevs.</p>` : '')
      + back + (u.ver ? `<p class="mut sm" style="margin-top:14px">Номер на версията: ${esc(u.ver)}${u.date ? `, от ${esc(u.date)}` : ''}</p>` : '') + (u.key && !u.no && u.s !== 'work' ? '<div class="more"><button data-a="ukey">Смени ключа</button></div>' : '');
  },
  set: () => head('Настройки', 'Нищо от това не е задължително.') + `${cap('Вид')}<div class="seg" role="group" aria-label="Вид на таблото">${[['', 'Авто'], ['light', 'Светъл'], ['dark', 'Тъмен']].map(([k, t]) => `<button data-a="theme" data-v="${k}" aria-pressed="${theme() === k}">${t}</button>`).join('')}</div>${cap('Известия и глас')}<div class="box"><button class="li" data-a="tg"><div><b>Telegram</b><span class="${S.tg === 'err' ? 'err' : ''}">${{ on: 'Свързан', pair: 'Остава само да натиснеш Start', err: 'Иска внимание' }[S.tg] || 'Пише ти, когато нещо чака теб'}</span></div>${ic('r')}</button>${sw('digest', '', 'Сутрин и вечер ми казвай какво чака', S.digest)}${sw('voice', '', 'Jarvis чете отговорите на глас', voice())}<button class="li" data-a="eleven"><div><b>Глас от ElevenLabs</b><span>${S.voice ? 'Свързан' : 'Без него чете гласът на устройството'}</span></div>${ic('r')}</button></div><p class="mut sm">${esc(S.backup?.text || '')}</p><div class="more"><button data-a="logout">Изход</button></div>`,
};

/* ---- листове ---- */
const cls = () => `<datalist id="cls">${people().map(p => `<option value="${esc(p.n)}">`).join('')}</datalist>`;
const cinp = (v = '', t = 'Клиент', ph = 'По желание') => inp('f-client', t, ph, v, 'maxlength="60" list="cls"') + cls();
const sect = (t, x) => x ? `<div><h3 class="cap">${t}</h3>${x}</div>` : '', inbox = x => x ? `<div class="box in">${x}</div>` : '';
const more = (...l) => `<div class="more">${l.filter(Boolean).join('')}</div>`, mb = (a, v, t) => `<button data-a="${a}" data-v="${esc(v)}">${t}</button>`;
const botsO = () => S.bots.map(b => [b.id, b.n]), dayO = [7, 8, 0, 1, 2, 3, 4, 5, 6];
const wide = () => matchMedia('(min-width:900px)').matches, qrH = t => { const q = qrcode(0, 'M'); q.addData(t); q.make(); return q.createSvgTag({ scalable: true }); };
let G = {}, fq = { q: '', r: null, n: 0, t: 0 };   // G: какво е научил Jarvis за отворения клиент; fq: търсенето

// Досието на клиента, както се чете: само попълненото.
const dos = c => [['За какво е', esc(c.about)], ['Правила на марката', esc(c.rules)], ['Връзки', c.links?.map(l => `<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.name)}</a>`).join('')], ['Конкуренти', esc(c.rivals)], ['Други имена', esc(c.alias)]].filter(x => x[1]).map(([t, x]) => `<div><small>${t}</small><div>${x}</div></div>`).join('');
const autoT = () => [['chat_wait', 'Чат чака отговор'], ['chat_msg', 'Дойде ново съобщение'], ['task_done', 'Бот приключи задача'], ['every', 'Мине определено време'], ['site_down', 'Спре следена страница'], ['hook', 'Дойде сигнал от друга програма']];

const sheets = {
  /* ботове, мениджъри, компютри */
  editbot(v) { const a = ag(v); return hd(esc(a.n), 'Моделът му се сменя в таб „Модели“.') + inp('f-n', 'Име', '', a.n, 'maxlength="40"') + inp('f-d', 'С едно изречение', 'Какво прави', a.d, 'maxlength="90"') + area('f-instr', 'Инструкции', 'Опиши го, както на нов човек в екипа.', a.instr) + sel('f-kind', 'Обикновено на', K.map(k => [k, KN[k]]), a.kind) + save('savebot', 'Запази', v); },
  addbot: () => hd('Нов бот', 'Ще работи на MacBook Pro с Claude. После можеш да го смениш.') + inp('f-n', 'Как се казва?', 'Например Имейл бот', '', 'maxlength="40"') + area('f-instr', 'Какво прави и как?', 'Опиши го, както на нов човек в екипа.') + save('newbot', 'Създай бота'),
  mgr(v) { const g = S.mgrs.find(m => m.id === v); return g ? `<header><div style="display:flex;gap:13px;align-items:center">${av(g)}<div><h2>${esc(g.n)}</h2><p class="mut">Мениджър</p></div></div>${X()}</header>${g.instr ? `<div class="live long"><span class="mut sm">Инструкции${g.file ? ', ' + esc(g.file) : ''}</span><div style="white-space:pre-line;overflow-wrap:anywhere">${esc(g.instr)}</div></div>` : ''}<button class="b y" data-a="tell" data-v="Задача за ${esc(g.n)}: ">Дай задача</button><div class="box" style="margin:0">${S.bots.filter(b => b.mgr === v).map(b => `<button class="li" data-a="agent" data-v="${b.id}">${face(b.id, 44)}<div>${esc(b.n)}</div>${ic('r')}</button>`).join('')}</div>${more(mb('offmgr', v, 'Върни ботовете на Jarvis'))}` : ''; },
  addmgr: () => hd('Качи мениджър', 'Неговите инструкции важат за всички ботове, които води. Ти пак говориш само с Jarvis.') + `<label class="drop"><input type="file" id="mfile" accept=".md,.txt">${ic('up')}<div><b>${esc(F.file || 'Файл с инструкции')}</b><span>${F.file ? 'Готово. Докосни, за да го смениш.' : 'Текстов файл (.txt или .md). Или ги напиши долу.'}</span></div></label>` + inp('f-n', 'Как се казва?', 'Например Мария', F.n || '', 'maxlength="24" data-own="1"') + area('f-instr', 'Инструкции', 'Например: всички текстове да са на „ти“.', F.instr || '').replace('<textarea', '<textarea data-own="1"') + `<div class="fld"><b>Кои ботове поема?</b><div class="pick">${S.bots.map(a => `<button data-a="pick" data-v="${a.id}" aria-pressed="${F.kids.includes(a.id)}">${face(a.id, 40)}${esc(a.n)}</button>`).join('')}</div></div>` + save('savemgr', 'Качи мениджъра'),
  pair(v) {
    const d = byKind(v); if (F.cmd && !F.had && d) return hd('Готово') + `<div class="okb">${oi('ok')}<b>${esc(d.n)} е свързан</b><span>${d.claude || d.codex ? 'Вече може да взима задачи.' : 'Още гледам какво има на него. Трябва му приложението Claude или ChatGPT.'}</span></div>${btn('shut', '', 'Готово', 'y')}`;
    const win = v === 'win' || v === 'air' && F.win1;
    return hd(`Свържи ${onD(KN[v])}`, 'Направи го на самия компютър. Кодът важи 20 минути.') + (v === 'air' ? `<div class="seg" role="group" aria-label="Какъв е лаптопът">${[[1, 'Windows'], ['', 'Mac']].map(([k, t]) => `<button data-a="pairos" data-v="${k}" aria-pressed="${!!F.win1 === !!k}">${t}</button>`).join('')}</div>` : '') + (F.cmd ? `<p class="live onph">Най-лесно е така: отвори <b>${esc(location.host)}</b> на самия компютър, влез в Още, Компютри и копирай командата оттам.</p><ol class="ol"><li>${win ? 'Отвори <b>PowerShell</b> от менюто Start.' : 'Отвори <b>Terminal</b> (Cmd + интервал, после „Terminal“).'}</li><li>Постави това и натисни Enter:</li></ol><div class="cmd" id="cmd">${esc((win ? F.win : F.mac) || F.cmd)}</div><button class="b y" data-a="copy">Копирай</button><p class="mut sm">Щом компютърът се обади, ще го видиш тук. Трябват му приложенията Claude и ChatGPT. В Claude отвори веднъж раздела Code. Ако някъде трябва вход, браузърът се отваря сам.</p>` : '<p>Правя код…</p>' + run);
  },
  device(v) { const d = dev(v), bad = d ? S.limits.logins.filter(l => l.dev === v) : []; return d ? hd(esc(d.n), `${d.on ? 'На линия' : `Няма връзка${d.seen ? ' от ' + ago(d.seen) : ''}`}. Claude Code: ${esc(d.claude || 'няма')}. Codex: ${esc(d.codex || 'няма')}.`) + (d.on ? '' : '<p class="live">Включи го и го остави отворен. Обажда се сам, щом има интернет.</p>') + (bad.length ? `<div class="box in">${bad.map(l => `<div class="hli bad"><b>${L[l.p]} излезе от акаунта си</b><span>${howIn(l.p, d)}</span><div class="hb">${btn('loginok', l.p + ':' + v, 'Влязох', 'sm')}</div></div>`).join('')}</div>` : '') + sel('f-slots', 'Колко задачи наведнъж', [[1, 'Една'], [2, 'Две'], [3, 'Три'], [4, 'Четири']], d.slots) + area('f-roots', 'Папки, в които ботовете може да пишат', 'По една на ред, например ~/Documents/Клиенти', d.roots.join('\n')) + `<p class="mut sm">Освен тях, всяка задача има своя папка в „Jarvis“ в личната папка на компютъра. Има ли в твоя папка CLAUDE.md, Claude го чете.</p>` + sel('f-br', 'Браузър (Claude in Chrome)', [[0, 'Изключен'], [1, 'Включен']], d.browser ? 1 : 0) + '<p class="warn">В браузъра Claude вижда и може да натиска всичко, в което си влязъл. Там правилото „Publish само от мен“ е инструкция към него, а не заключена врата. Включи го само на компютъра, който прави черновите в Meta.</p>' + save('savedev', 'Запази', v) + more(mb('pair', d.kind, 'Инсталирай отново'), mb('offdev', v, 'Откачи компютъра')) : ''; },
  howin: () => hd('Влез в Claude и ChatGPT', 'Jarvis работи с твоите абонаменти. Влиза се веднъж на всеки компютър.') + `<ol class="ol"><li>Трябват му приложенията Claude и ChatGPT, влезли в акаунта ти. В Claude отвори веднъж раздела <b>Code</b>.</li><li>На Mac отвори <b>Terminal</b> и напиши <span class="cmd in2">${esc(vhod())}</span></li><li>На Windows отвори <b>PowerShell</b> и напиши <span class="cmd in2">${esc(vhod(true))}</span></li></ol><p class="mut sm">Щом влезеш, го виждам сам до минута.</p>${btn('sub', 'dev', 'Виж компютрите')}`,

  /* памет и правила */
  addmem: () => hd('Запомни нещо', 'Ще го знаят всички ботове.') + area('f-text', 'Какво?', 'Например: офертите ни винаги са без ДДС.') + cinp('', 'Само за клиент', 'Празно = за всичко') + save('savemem', 'Запомни'),
  meme(v) { const m = S.mem.find(m => m.id === v); return m ? hd('Какво помня', m.source ? `Записано от: ${esc(m.source)}` : '') + area('f-text', 'Запис', '', m.text) + cinp(m.client, 'Само за клиент', 'Празно = за всичко') + save('savemem', 'Запази', v) + more(mb('memoff', v, 'Премести в архива')) : ''; },
  addroute: () => hd('Кое къде отива') + area('f-text', 'Правилото', 'Например: Имейлите винаги на MacBook Pro.') + save('saveroute'),
  addauto: () => hd('Без да ме пита', 'Публикуване, бюджети, плащания и изпращане винаги минават през теб.') + sel('f-kind', 'За какво', Object.entries(S.kinds), 'email') + cinp('', 'Само за клиент', 'Празно = за всички') + save('saveauto'),
  rulee(v) { const r = S.rules.find(r => r.id === v); return !r ? '' : r.type === 'route' ? hd('Кое къде отива') + area('f-text', 'Правилото', '', r.text) + save('saveroute', 'Запази', v) + more(mb('ruleoff', v, 'Премести в архива')) : hd('Без да ме пита') + `<div class="quote">${esc(r.text)}</div>${note(r.on_ ? 'Докато е включено, Jarvis продължава сам и само ти казва какво е станало.' : 'В момента е изключено и Jarvis те пита.')}${btn('ruleoff', v, 'Премести в архива')}`; },

  /* седмица и веднъж */
  addweek: () => weekF(null),
  weeke(v) { const e = S.week.find(e => e.id === v); return e ? weekF(e) : ''; },
  once(v) {
    const o = S.once.find(o => o.id === v); if (!o) return ''; const say = o.kind === 'say', w = local(Math.max(o.at, now()));
    return hd(esc(o.t), `${say ? 'Напомняне' : 'Задача за ' + esc(ag(o.bot).n)}${o.c ? ', ' + esc(o.c) : ''}`) + `<div class="live"><span class="mut sm">${o.s === 'late' ? 'Трябваше да тръгне' : say ? 'Ще ти напомня' : 'Ще тръгне'}</span><b>${up1(sayAt(o.at))}</b></div>${o.brief && o.brief !== o.t ? `<div class="quote long">${esc(o.brief)}</div>` : ''}`
      + (say ? '' : btn('oncea', 'go:' + v, 'Пусни сега', 'y')) + `<div class="fld"><b>Премести за</b><div class="three"><button class="b" data-a="oncea" data-v="h1:${v}">След 1 час</button><button class="b" data-a="oncea" data-v="morning:${v}">Утре в 9:00</button><button class="b" data-a="other" data-v="" aria-pressed="${!!F.other}">Друг час</button></div></div>`
      + (F.other ? `<div class="two">${inp('f-date', 'Ден', '', w.date, 'type="date"')}${inp('f-time', 'Час', '', local(o.at).time, 'type="time"')}</div>${save('oncemove', 'Премести', v)}` : '') + more(mb('oncea', 'off:' + v, say ? 'Не ми напомняй' : 'Няма нужда'));
  },
  addonce(v) {
    const kind = F.kind || v || 'say', say = kind === 'say', w = local(now() + 36e5);
    return hd('Веднъж', say ? 'Ще ти пиша точно тогава.' : 'Ботът тръгва сам точно тогава.') + `<div class="seg" role="group" aria-label="Какво" style="margin:0">${[['say', 'Напомни ми'], ['task', 'Пусни задача']].map(([k, t]) => `<button data-a="oncek" data-v="${k}" aria-pressed="${k === kind}">${t}</button>`).join('')}</div>` + inp('f-title', say ? 'Какво?' : 'Каква задача?', say ? 'Например да се обадя за офертата' : 'Например Отчет за срещата', '', `maxlength="${say ? 300 : 120}"`)
      + `<div class="two">${inp('f-date', 'Ден', '', w.date, `type="date" min="${local(now()).date}"`)}${inp('f-time', 'Час', '', w.time.slice(0, 3) + '00', 'type="time"')}</div>` + (say ? '' : area('f-brief', 'Подробности', 'Какво точно да направи и какъв резултат чакаш.') + sel('f-bot', 'Кой', botsO(), 'strat') + cinp()) + save('saveonce', say ? 'Напомни ми' : 'Запиши задачата', kind) + (say ? note('Може и само да ми го кажеш: „напомни ми утре в 10 да…“') : '');
  },

  /* клиенти */
  client(v) {
    const c = S.clients.find(c => low(c.n) === low(v)), n = c?.n || v, eq = x => low(x) === low(n), t = S.tasks.filter(t => eq(t.c)), ch = S.chats.filter(c => c.on && eq(c.c)), w = S.wait.filter(a => eq(a.c)), m = S.mem.filter(m => eq(m.client)), st = S.sites.filter(s => eq(s.c)), x = clients().find(x => eq(x.n)), fx = low(G.n) === low(n) ? G.l || [] : [];
    const live = t.filter(t => t.s !== 'done' && t.s !== 'wait'), done = t.filter(t => t.s === 'done').slice(0, 5), quiet = ch.filter(c => !c.w);
    return hd(esc(n), c?.gone ? 'В архива' : x ? clientS(x) : '') + (c?.gone ? `<div class="live row"><div>Досието му е запазено, но ботовете не го четат.</div>${btn('clon', c.id, 'Върни го', 'sm')}</div>` : `<button class="b y" data-a="tell" data-v="Задача за ${esc(n)}: ">Дай задача</button>`)
      + sect('Чака теб', inbox(w.map(a => `<button class="li" data-a="show" data-v="${a.id}">${face(a.a, 44)}<div><b>${esc(a.h)}</b><span>${esc(ag(a.a).n)}</span></div>${ic('r')}</button>`).join('') + ch.filter(c => c.w).map(chatLi).join('')))
      + sect('Досие', full(c) || c?.alias ? `<div class="dos">${dos(c)}</div><div class="two" style="margin-top:12px">${btn('cedit', n, 'Промени')}${btn('cfill', c.id, 'Jarvis да допълни')}</div>` : `<div class="live"><b>Още няма досие</b><span class="mut sm" style="margin-top:3px">С няколко изречения за клиента ботовете пишат много по-точно.</span></div><div class="two" style="margin-top:12px">${btn('cedit', n, 'Ще го напиша')}${btn('cfill', c?.id || n, 'Jarvis да го напише')}</div>`)
      + sect('Задачи', inbox([...live, ...done].map(taskLi).join(''))) + sect('Чатове', inbox(quiet.map(chatLi).join('')))
      + (c?.gone ? '' : sect('Следени страници', inbox(st.map(siteLi).join('') + `<button class="li" data-a="addsite" data-v="${esc(n)}">${ic('plus')}<div>Следи страница</div></button>`)))
      + sect('Какво съм научил', inbox(fx.map(f => `<div class="li"><div>${esc(f.text)}<span>От твоя поправка</span></div><button class="x2" data-a="fixoff" data-v="${esc(f.k + ':' + f.id)}" aria-label="Забрави това">${ic('x')}</button></div>`).join('') + m.slice(0, 12).map(m => `<button class="li" data-a="meme" data-v="${m.id}"><div>${esc(m.text)}</div>${ic('r')}</button>`).join('')))
      + (c && !c.gone ? more(mb('cloff', c.id, 'Премести клиента в архива')) : '');
  },
  cedit(v) { const c = v && S.clients.find(c => low(c.n) === low(v)); return hd(v ? 'Досие' : 'Нов клиент', 'Попълни каквото знаеш. Останалото може и после.') + inp('f-name', 'Име', 'Например Салон Роза', c?.n || v || '', 'maxlength="60"') + area('f-about', 'За какво е', 'Какво продава, на кого и с какъв тон говори.', c?.about) + area('f-rules', 'Правила на марката', 'Например: без отстъпки в текста, винаги на „Вие“.', c?.rules) + area('f-links', 'Връзки', 'По една на ред: Сайт, https://…', c?.links?.map(l => `${l.name}, ${l.url}`).join('\n')) + area('f-rivals', 'Конкуренти', 'По желание', c?.rivals) + inp('f-alias', 'Други имена', 'Как още го наричаш, със запетая', c?.alias, 'maxlength="600"') + save('saveclient', v ? 'Запази' : 'Добави клиента', c?.id || ''); },

  /* проекти */
  proj(v) {
    const o = PR.id === v && PR.o, s = S.projects.list.find(p => p.id === v), own = S.projects.own.some(p => p.id === v), n = s?.n || o?.label || (own ? 'Общите ти правила' : 'Проект'); if (!o) return hd(esc(n)) + (PR.err ? `<p class="warn">${esc(PR.err)}</p>${btn('proj', v, 'Опитай пак')}` : run);
    const t = o.tasks.length || !own ? S.tasks.filter(t => t.pj === v).slice(0, 8) : [], w = l => esc((l || []).join(', ')), d = dev(o.d), has = [['Умения', w(o.skills)], ['Помощници', w(o.agents)], ['Команди', w(o.commands)], ['Връзки с програми', w(o.conn)]].filter(x => x[1]), mine = o.src === 'claude';
    return hd(own ? 'Общите ти правила' : esc(n), own ? `Важат за всичко в Claude${d ? ` на ${esc(onD(d.n))}` : ''}` : esc(mine ? 'claude.ai' : [placeOf(o), o.dirs?.[0]].filter(Boolean).join(', ')))
      + (o.gone ? `<div class="live row"><div>Скрит е и ботовете не го виждат.</div>${btn('projon', v, 'Върни го', 'sm')}</div>` : own ? '' : o.lost ? '<p class="warn">Папката вече я няма на компютъра. Това е последното, което видях в нея.</p>' : `<button class="b y" data-a="tell" data-v="Задача по проект „${esc(n)}“: ">Дай задача</button>`)
      + (o.err ? `<p class="warn">Mac не ми дава да чета тази папка. Отвори Системни настройки, Поверителност и сигурност, Пълен достъп до диска и включи node. До десет минути правилата ще са тук.</p>` : '') + (o.about ? `<div class="quote">${esc(o.about)}</div>` : '')
      + sect(mine ? 'Указания' : 'Правила', o.rules?.length ? mine ? `<div class="quote">${fold(v + 'r', md(o.rules[0].t))}</div>` : `<div class="exs">${fileX('r', o.rules)}</div>` : `<div class="live"><b>${mine ? 'Няма указания' : own ? 'Няма общи правила' : 'Няма свои правила'}</b><span class="mut sm" style="margin-top:3px">${mine ? 'Можеш да ги допишеш.' : own ? 'Когато напишеш нещо в ~/.claude/CLAUDE.md, ще се появи тук.' : 'Когато в папката има CLAUDE.md, ще се появи тук.'}</span></div>`)
      + sect('Файлове', o.docs?.length || o.left ? `<div class="exs">${fileX('d', o.docs || [])}</div>${o.left ? note(`Още ${plural(o.left, 'файл не се събра', 'файла не се събраха')} или не ${o.left === 1 ? 'е' : 'са'} текст.`) : ''}` : '')
      + sect('Какво помни Claude', o.memory?.length ? `<div class="exs">${o.memory.length > 6 ? fileX('m', o.memory.slice(0, 1)) + more1('mall', `Още ${plural(o.memory.length - 1, 'бележка', 'бележки')}`, `<div class="exs in">${fileX('n', o.memory.slice(1))}</div>`) : fileX('m', o.memory)}</div>` : '')
      + sect('Какво има в него', has.length ? `<dl class="facts">${has.map(([t, x]) => `<div><dt>${t}</dt><dd>${x}</dd></div>`).join('')}</dl>` : '') + sect('Задачи', inbox(t.map(taskLi).join('')))
      + sect(o.c > (o.talks?.length || 0) ? `Последни разговори от общо ${o.c}` : 'Разговори', inbox((o.talks || []).map(x => `<div class="li"><div>${esc(x.t)}${x.at ? `<span>преди ${ago(x.at)}</span>` : ''}</div></div>`).join('')))
      + (own || o.gone ? '' : more(mine && mb('editproj', v, 'Промени указанията'), mb('projoff', v, 'Скрий проекта')));
  },
  addproj: () => hd('Добави от claude.ai', 'Проектите в claude.ai стоят само там и Claude не ги дава на други програми. Влизат тук от файла с твоите данни.')
    + `<ol class="ol"><li>Отвори <a href="https://claude.ai/settings/data-privacy-controls" target="_blank" rel="noopener" style="color:var(--acc);font-weight:700">Поверителност в claude.ai</a> и натисни „Export data“.</li><li>В имейла ти идва връзка. Свали файла в същия ден, защото връзката изтича.</li><li>Дай ми го тук, както си е.</li></ol>`
    + `<label class="drop"><input type="file" id="pfile" accept=".zip,.json" multiple ${PI.on ? 'disabled' : ''}>${ic('up')}<div><b>${PI.on ? 'Чета файла…' : 'Избери файла'}</b><span>ZIP файлът от claude.ai</span></div></label>` + (PI.on ? run : PI.err ? `<p class="warn">${esc(PI.err)}</p>` : PI.ok ? `<div class="okb">${oi('ok')}<b>Готово</b><span>${esc(PI.ok)}</span></div>` : '')
    + note('Файлът се отваря тук, при теб. В Jarvis влизат само проектите, а разговорите ти остават в него.') + btn('editproj', '', 'Ще го напиша на ръка'),
  editproj(v) { const o = v && PR.id === v ? PR.o : null; return hd(v ? 'Указания на проекта' : 'Нов проект', v ? '' : 'Копирай ги от проекта в claude.ai, от полето „Instructions“.') + inp('f-name', 'Име', 'Както е в claude.ai', o?.n || '', 'maxlength="120"') + area('f-rules', 'Указания', 'Как да се работи по него: тон, правила, какво да се избягва.', o?.rules?.[0]?.t) + save('saveproj', v ? 'Запази' : 'Добави проекта', v); },

  /* следени страници */
  site(v) {
    const s = S.sites.find(s => s.id === v); if (!s) return ''; const [c, t] = siteS(s);
    return hd(esc(host(s.url)), s.c ? esc(s.c) : '') + `<div class="live"><b><i class="dt ${c}"></i>${esc(t)}</b>${s.down && s.ok ? `<span class="mut sm">Последно работеше ${sayAt(s.ok)}</span>` : ''}</div><div class="two"><a class="b" href="${esc(s.url)}" target="_blank" rel="noopener">Отвори я</a>${btn('sitego', v, 'Провери сега')}</div>` + cinp(s.c) + inp('f-must', 'Да съдържа', 'Дума, която винаги трябва да е на нея', s.must, 'maxlength="100"') + save('savesite', 'Запази', v) + more(mb('siteon', v, s.on ? 'Спри проверките за малко' : 'Пусни проверките'), mb('siteoff', v, 'Не я следи повече'));
  },
  addsite: v => hd('Следи страница', 'Проверявам я на всеки 5 минути и ти пиша, ако спре.') + inp('f-url', 'Адрес', 'https://', '', 'type="url" inputmode="url" autocapitalize="off" spellcheck="false" maxlength="500"') + cinp(v) + inp('f-must', 'Да съдържа', 'По желание, например „Поръчай“', '', 'maxlength="100"') + note('Ако напишеш дума, ще ти кажа и когато страницата се отваря, но е празна или сменена.') + save('newsite', 'Започни да следиш'),

  /* файл и търсене */
  file(v) {
    const f = files.get(v); if (!f) return ''; const k = fk(f), u = furl(f);
    return hd(esc(f.name), esc([f.c, size(f.size), sayAt(f.at)].filter(Boolean).join(', '))) + (k === 'img' ? `<a class="pv" href="${u}" target="_blank" rel="noopener"><img src="${u}" alt="${esc(f.name)}"></a>` : k === 'video' ? `<video class="pv" src="${u}" controls playsinline preload="metadata"></video>` : k === 'page' ? `<iframe class="page tall" sandbox src="${u}" title="${esc(f.name)}"></iframe>` : '')
      + `<div class="two"><a class="b y" href="${u}" target="_blank" rel="noopener">Отвори</a><a class="b" href="${u}?dl" download="${esc(f.name)}">${oi('down')}Свали</a></div>` + (f.task ? `<div class="box in"><button class="li" data-a="task" data-v="${f.task}">${ic('tasks')}<div>${esc(f.t || 'Задачата')}<span>Задачата, от която е</span></div>${ic('r')}</button></div>` : '');
  },
  find: () => hd('Търси') + `<input class="inp" id="f-q" type="search" enterkeyhint="search" placeholder="Задача, клиент, файл…" aria-label="Какво да намеря" autocomplete="off" spellcheck="false" maxlength="120" value="${esc(fq.q)}"><div id="fr" aria-live="polite">${foundH()}</div>`,

  /* връзки, ключове, известия */
  ukey: () => hd('Ключ за обновления', 'Дава ти го Zevs. С него се четат само новите версии.') + inp('f-ukey', 'Ключ', S.upd.key ? 'Запазен. Празно го маха.' : 'github_pat_', '', 'type="password"') + save('saveukey'),
  eleven: () => hd('Глас от ElevenLabs', 'Ползва твоя акаунт и неговия лимит.') + inp('f-key', 'API ключ', S.voice ? 'Запазен. Празно го маха.' : '', '', 'type="password"') + inp('f-voice', 'Voice ID') + save('saveeleven'),
  tg() {
    const link = `https://t.me/${enc(S.tgBot)}?start=${enc(S.tgCode)}`, off = more(mb('offtg', '', 'Изключи Telegram'));
    if (S.tg === 'on' || S.tgOn) return hd('Telegram', S.tgBot ? `Свързан с @${esc(S.tgBot)}` : 'Свързан') + (S.tg === 'err' ? `<p class="warn">${esc(S.tgErr)}</p>` : '') + `<p>Пише ти, когато нещо чака теб, е готово или е спряло. Можеш и ти да пишеш на Jarvis оттам. Публикуване, пари и изпращане се решават само тук.</p><div class="box in">${sw('tgfiles', '', 'Пращай ми и файловете', S.tgFiles, '<span>Картинки и документи от готовите задачи</span>')}</div>${S.tgBot ? `<a class="b" href="https://t.me/${enc(S.tgBot)}" target="_blank" rel="noopener">Отвори Telegram</a>` : ''}${off}`;
    if (S.tg && !S.tgCode) return hd('Telegram') + `<p class="warn">${esc(S.tgErr || 'Кодът изтече. Вземи нов.')}</p>${btn('tgagain', '', 'Вземи нов код', 'y')}${more(mb('offtg', '', 'Започни отначало'))}`;
    if (S.tg) return hd('Остава едно докосване', `Ботът ${S.tgBot ? '@' + esc(S.tgBot) + ' ' : ''}е готов.`) + (S.tg === 'err' ? `<p class="warn">${esc(S.tgErr)}</p>` : '') + (S.tgBot ? `<a class="b y" href="${esc(link)}" target="_blank" rel="noopener">Отвори го в Telegram</a><p>Натисни <b>Start</b> долу в чата с него. След няколко секунди ще ти отговори и тук ще пише „Свързан“.</p><div class="qr2 onpc">${qrH(link)}<span class="mut sm">Или сканирай с телефона</span></div>` : `<p>Отвори новия си бот в Telegram и му прати:</p><div class="cmd">${esc(S.tgCode)}</div>`) + `<p class="mut sm waitp">Чакам да натиснеш Start</p>${more(mb('offtg', '', 'Започни отначало'))}`;
    return hd('Свържи Telegram', 'Jarvis ще ти пише на телефона, когато нещо чака теб. Отнема две минути.') + `<ol class="ol"><li>Отвори <a href="https://t.me/BotFather" target="_blank" rel="noopener"><b>BotFather</b></a> в Telegram и натисни <b>Start</b>.</li><li>Прати му <span class="cmd in2">/newbot</span></li><li>Напиши име, например <b>Моят Jarvis</b>, после потребителско име на латиница, което завършва на <b>bot</b>.</li><li>Той ще ти даде дълъг код. Копирай го и го постави тук.</li></ol>` + inp('f-token', 'Кодът от BotFather', '123456789:AA…', '', 'type="password"') + save('savetg', 'Свържи');
  },
  diag: () => hd('Копирай за Zevs', 'Това ще се копира. Няма клиенти, съобщения и пароли.') + (F.diag ? `<div class="quote code long" id="cmd">${esc(F.diag)}</div>${btn('diagcopy', '', 'Копирай', 'y')}` : F.err ? `<p class="warn">${esc(F.err)}</p>${btn('diag', '', 'Опитай пак')}` : '<p>Събирам го…</p>' + run),

  /* чатове */
  pickchats: () => hd('Кои чатове да следя?', 'Текстът на останалите не напуска компютъра. Оттам идват само имената.') + `<div class="stick"><input class="inp" id="f-find" type="search" placeholder="Търси" aria-label="Търси чат" autocomplete="off"></div><div class="box in" id="cl">${S.chats.map(c => `<div class="li" data-n="${esc(low(c.n))}"><div>${esc(c.n)}<span>${S.srcs[c.src]}${c.grp ? ', група' : ''}</span></div><button class="sw" role="switch" aria-checked="${c.on}" aria-label="${esc(c.n)}" data-a="chatsw" data-v="${c.id}"></button></div>`).join('')}${none}</div>`,
  feed(v) {
    const f = S.feeds.find(f => f.src === v), l = S.devices.filter(d => v === 'vib' || (v === 'wa') !== isWin(d));
    return hd(v === 'wa' ? 'WhatsApp' : v === 'vib' ? 'Viber' : 'Известия от Windows', v === 'wa' ? 'Чете се от приложението WhatsApp на Mac. Вижда и какво си отговорил.' : v === 'vib' ? 'Чете се от приложението Viber, заедно с твоите отговори. Новите версии на Viber шифроват историята си. Ако твоята е такава, ще ти го кажа тук и ще ползваме известията.' : 'Чете се от известията на компютър с Windows. Вижда само получените съобщения, и то каквото се показва в известието. Дали си отговорил, отбелязваш ти.')
      + (l.length ? sel('f-dev', 'От кой компютър', [['', 'Не се чете'], ...l.map(d => [d.id, d.n])], f?.dev || '') + (v === 'vib' ? (f?.err ? `<p class="warn">${esc(ferr(f.err))}</p>` : '') : v === 'wa' ? `<div class="${f?.err === 'NOACCESS' ? 'warn' : 'live'}"><b>Веднъж на самия Mac:</b><ol class="ol" style="margin-top:8px"><li>Системни настройки, Поверителност и сигурност, Достъп до целия диск (Full Disk Access).</li><li>Натисни +, после Cmd + Shift + G и постави: <span class="cmd in2">~/.jarvis/node/bin/node</span></li><li>Включи го и рестартирай компютъра.</li></ol></div>` : `<p class="mut sm">Известията на Viber и WhatsApp трябва да са включени в Windows и да показват текста. Заглушен чат, снимка и гласово не се виждат.</p>`) + save('savefeed', 'Запази', v) : `<p>Първо свържи ${v === 'wa' ? 'компютър с Mac' : v === 'vib' ? 'някой компютър' : 'компютър с Windows'}.</p><button class="b y" data-a="sub" data-v="dev">Компютри</button>`);
  },

  /* автоматизации и модели */
  auto(v) {
    const a = S.autos.find(a => a.id === v), t = F.trig ||= a ? { ...a.trig } : { type: 'chat_wait', min: 30, from: '09:00', to: '19:00' }, st = F.steps ||= a ? a.steps.map(s => ({ ...s })) : [{ type: 'task', bot: 'copy', brief: '' }], bots = botsO();
    return hd(a ? esc(a.n) : 'Нова автоматизация', 'Стъпките тръгват една след друга. Всяка получава резултата от предишната.') + (F.old ? oldH : '') + inp('f-name', 'Име', 'Например Клиент чака отговор', F.name ?? a?.n ?? '', 'maxlength="80"')
      + `<section class="stp when"><header><span class="num">${ic('bolt')}</span><b>Когато</b></header>${sel2('f-type', 'Когато', autoT(), t.type)}`
      + (t.type === 'chat_wait' ? inp('f-min', 'Колко минути без отговор', '', t.min || 30, 'type="number" min="5" inputmode="numeric"') : t.type === 'every' ? sel('f-min', 'На колко време', [...new Set([15, 30, 60, 120, 180, 240, 360, 720, 1440, t.min || 60])].sort((a, b) => a - b).map(m => [m, up1(every(m))]), t.min || 60) : '')
      + (/wait|every/.test(t.type) ? `<div class="two">${inp('f-from', 'От', '', t.from || '09:00', 'type="time"')}${inp('f-to', 'До', '', t.to || '19:00', 'type="time"')}</div>` : '')
      + (t.type === 'task_done' ? sel('f-tbot', 'След кой бот', bots, t.bot || 'copy') : '') + (/msg|done/.test(t.type) ? inp('f-words', 'Само ако се споменава', 'Думи със запетая, по желание', (t.words || []).join(', ')) : '')
      + (t.type === 'hook' ? (t.key ? `<div class="fld"><b>Таен адрес</b><div class="cmd" id="cmd">${esc(location.origin + '/in/' + t.key)}</div><button class="b" data-a="copyhook">Копирай адреса</button><p class="mut sm">Сложи го като webhook в ConvertBuilder или друга програма. Който го знае, може да пусне тази автоматизация.</p></div>` : '<p class="mut sm">След като я запазиш, тук ще видиш таен адрес за другата програма.</p>') : t.type === 'task_done' ? '' : cinp(t.client || '', t.type === 'every' ? 'Клиент' : 'Само за клиент'))
      + (t.type === 'site_down' ? note(S.sites.length ? `Важи за ${plural(S.sites.length, 'страница', 'страници')} в „Следени страници“.` : 'Първо добави страница от Още, Следени страници.') : '') + '</section>'
      + st.map((s, i) => { const say = s.type === 'notify', q = say ? 'Какво да ти каже?' : 'Какво да направи?'; return `<section class="stp"><header><span class="num">${i + 1}</span><b>${i ? 'После' : 'Тогава'}</b>${st.length > 1 ? `${i ? `<button class="x2" data-a="stepup" data-v="${i}" aria-label="Премести стъпка ${i + 1} нагоре">${ic('au')}</button>` : ''}<button class="x2" data-a="stepdel" data-v="${i}" aria-label="Махни стъпка ${i + 1}">${ic('x')}</button>` : ''}</header>${sel2('f-bot' + i, `Кой прави стъпка ${i + 1}`, [['notify', 'Само ми кажи'], ...bots.map(([k, n]) => [k, n + ' поема задача'])], say ? 'notify' : s.bot)}<textarea class="inp" id="f-brief${i}" aria-label="${q}" placeholder="${say ? q : q + ' Опиши го, както на човек.'}">${esc(say ? s.text : s.brief)}</textarea>${i && !say ? `<p class="mut sm">Получава резултата от стъпка ${i}.</p>` : ''}</section>`; }).join('')
      + (st.length < 6 ? `<button class="b add2" data-a="addstep" data-v="">${ic('plus')}Добави стъпка</button>` : '<p class="mut sm">Най-много шест стъпки в една автоматизация.</p>')
      + save('saveauto2', 'Запази', a?.id || '') + (a ? `<button class="b" data-a="autotest" data-v="${v}">${F.dirty ? 'Запази и пробвай' : 'Пробвай сега'}</button>${sect('Последни пускания', inbox(a.hist.map(h => `<button class="li" data-a="task" data-v="${h.id}"><div>${esc(h.t)}<span>${a.steps.length > 1 && h.step >= 0 ? `стъпка ${h.step + 1}, ` : ''}преди ${ago(h.at)}</span></div>${h.q ? '<span class="st">Нищо ново</span>' : `<span class="st ${h.s}">${stT[h.s] || 'Прибрана'}</span>`}</button>`).join('')))}${more(mb('autodrop', v, 'Премести в архива'))}` : '');
  },
  // Избор на модел: за ниво (tier:claude.light), за разговора (brain), за бот (bot:id) или за една задача (task:id).
  pickm(v) {
    const k = v.split(':')[0], i = v.slice(k.length + 1), b = k === 'bot' ? ag(i) : null, t = k === 'task' ? get(i) : null, free = !!(b || t); if (k === 'task' && !t) return '';
    if (F.pm !== v) F = { from: F.from, pm: v, p: free ? (b ? b.provider : t.l) : k === 'brain' ? 'claude' : i.split('.')[0], tier: free ? (b || t).tier : k === 'tier' ? i.split('.')[1] : '', m: b ? b.model : t ? t.mdl : S.models.map[k === 'brain' ? 'brain' : i] };
    const list = S.models.list.filter(m => m.p === F.p && (!free || m.id)); if (F.m && !list.some(m => m.id === F.m)) list.unshift({ id: F.m, n: F.m });
    const mo = (id, n, d) => `<button class="mo" data-a="pmm" data-v="${esc(id)}" aria-pressed="${F.m === id}"><span class="rd"></span><div><b>${esc(n)}</b><span>${esc(d)}</span></div></button>`;
    return hd(k === 'brain' ? 'Разговорът с Jarvis' : k === 'tier' ? `${TIERN[F.tier][0]} с ${L[F.p]}` : esc(b ? b.n : t.t), k === 'brain' ? 'Този модел мисли, когато пишеш на Jarvis. Разговорът върви с Claude.' : k === 'tier' ? 'Важи за всеки бот на това ниво, който няма свой точен модел.' : b ? 'С кой изкуствен интелект и с кой точно модел работи този бот.' : 'Важи само за тази задача.')
      + (free ? `<div class="fld"><b>Кой работи</b><div class="three t" style="grid-template-columns:1fr 1fr">${Object.keys(L).map(p => `<button class="b" data-a="pmp" data-v="${p}" aria-pressed="${F.p === p}">${L[p]}</button>`).join('')}</div></div><div class="fld"><b>Колко тежка е работата</b><div class="three t">${TR.map(x => `<button class="b" data-a="pmt" data-v="${x}" aria-pressed="${F.tier === x}">${TIERN[x][0].split(' ')[0]}</button>`).join('')}</div></div>` : '')
      + `<div class="fld"><b>Точен модел</b><div class="mos">${free ? mo('', 'Според нивото', `Сега: ${mname(F.p, S.models.map[F.p + '.' + F.tier])}. Нивата се настройват в „Модели“.`) : ''}${list.map(m => mo(m.id, m.n, m.d || 'Точно име: ' + m.id)).join('')}</div></div>`
      + `<div class="fld"><b>Друг модел</b><div class="addm"><input class="inp" id="f-mid" aria-label="Точно име на друг модел" placeholder="${F.p === 'claude' ? 'Например claude-opus-5-6' : 'Както е изписан в Codex'}" maxlength="60" autocomplete="off" autocapitalize="off" spellcheck="false"><button class="b sm" data-a="pmadd">Добави</button></div></div>`
      + save('savepm', 'Запази', v);
  },
  newm: () => hd('Добави точен модел', 'За модел, който го няма в списъка. После го избираш за ниво, бот или задача.') + sel('f-mp', 'За кой изкуствен интелект', [['claude', 'Claude'], ['codex', 'ChatGPT (Codex)']], 'claude') + inp('f-mid', 'Точно име на модела', 'Например claude-opus-5-6', '', 'maxlength="60" autocapitalize="off" spellcheck="false"') + inp('f-mn', 'Как да се показва', 'По желание', '', 'maxlength="40"') + save('savem', 'Добави'),
};
export const SH2 = Object.fromEntries(Object.entries(sheets).map(([k, f]) => [k, wrap(k, f)]));

const weekF = e => hd(e ? 'Редовна задача' : 'Нещо редовно', e ? (e.on_ ? 'Включена' : 'Изключена, не тръгва сама') + (e.ran ? `. Последно преди ${ago(e.ran.at)}${e.ran.q ? ': нищо ново' : ''}` : '') : 'Jarvis го пуска сам, в този ден и час.') + inp('f-title', 'Какво', 'Например Отчет за Skool', e?.title, 'maxlength="120"') + `<div class="two">${sel('f-day', 'Кога', dayO.map(d => [d, D[d]]), e?.day ?? 7)}${inp('f-time', 'Час', '', e?.time || '09:00', 'type="time"')}</div>` + area('f-brief', 'Подробности', 'Какво точно да направи и какъв резултат чакаш.', e?.brief) + sel('f-bot', 'Кой', botsO(), e?.bot || 'strat') + cinp(e?.client) + save('saveweek', 'Запази', e?.id || '') + (e ? btn('weekrun', e.id, 'Пусни сега') + more(mb('weekoff', e.id, 'Премести в архива')) : '');
// Автоматизацията се сглобява от полетата, за да се местят стъпките, без да се губи написаното.
const readAuto = () => { F.name = val('name'); F.trig = { ...F.trig, type: val('type'), ...($('#f-min') ? { min: +val('min') } : {}), ...($('#f-from') ? { from: val('from'), to: val('to') } : {}), ...($('#f-tbot') ? { bot: val('tbot') } : {}), ...($('#f-words') ? { words: val('words').split(',').map(x => x.trim()).filter(Boolean) } : {}), ...($('#f-client') ? { client: val('client') } : {}) }; F.steps = F.steps.map((s, i) => { const b = val('bot' + i), x = val('brief' + i); return b === 'notify' ? { type: 'notify', text: x } : { type: 'task', bot: b, brief: x }; }); touch(); };
// Формите, които не са просто полета (стъпки, избрани ботове), се пазят цели.
const touch = () => { if (!cur) return; F.dirty = true; forms.set(kk(...cur), F); };
const form = (k, v, o) => { F = forms.get(kk(k, v)) || o; F.old = !!F.dirty; sheet(k, v); };
const autoB = () => ({ name: F.name, trig: F.trig, act: F.steps[0], next: F.steps.slice(1) });
const changedF = () => [...box().querySelectorAll('[id^="f-"]')].some(e => e.tagName === 'SELECT' ? [...e.options].some(o => o.selected !== o.defaultSelected) && [...e.options].some(o => o.defaultSelected) : e.value !== e.defaultValue);
async function takeFile(f) { if (!f) return; if (!/\.(md|txt)$/i.test(f.name) || f.size > 1e5) return toast('Качи текстов файл .txt или .md до 100 KB. От Word и PDF копирай текста долу.'); F.n = val('n') || f.name.replace(/\.[^.]+$/, '').slice(0, 24); F.instr = (await f.text()).trim().slice(0, 20000); F.file = f.name; touch(); sheet('addmgr'); }

/* ---- търсене ---- */
function foundH() {
  const { q, r } = fq; if (low(q).length < 2) return note('Търси в задачите, файловете, паметта, чатовете и всичко редовно.'); if (fq.err) return `<p class="warn">${esc(fq.err)}</p>`; if (!r) return run;
  const cl = people().filter(p => low(p.n + ' ' + (p.d?.alias || '')).includes(low(q))).slice(0, 5), li = (a, v, i, t, s) => `<button class="li" data-a="${a}" data-v="${esc(v)}">${i}<div><b>${esc(t)}</b>${s ? `<span>${esc(s)}</span>` : ''}</div>${ic('r')}</button>`, bs = (t, l) => l.length ? `${cap(t)}<div class="box in">${l.join('')}</div>` : '';
  for (const f of r.files) files.set(f.id, f);
  const pj = S.projects.list.filter(p => !p.gone && low(p.n + ' ' + p.p).includes(low(q))).slice(0, 5);
  const h = bs('Клиенти', cl.map(p => li('client', p.n, letter(p.n), p.n, p.x ? clientS(p.x) : ''))) + bs('Проекти', pj.map(p => li('proj', p.id, oi(p.src === 'claude' ? 'brain' : 'folder'), p.n, placeOf(p))))
    + bs('Задачи', r.tasks.map(t => li('task', t.id, face(t.a, 42), t.t, [t.c, t.s === 'done' ? 'готова преди ' + ago(t.fin) : t.s === 'off' ? 'прибрана' : low(stT[t.s])].filter(Boolean).join(', '))))
    + bs('Файлове', r.files.map(f => li('file', f.id, oi({ img: 'img', video: 'film', page: 'globe', doc: 'file' }[fk(f)]), f.name, [f.c, f.t].filter(Boolean).join(', '))))
    + bs('Памет', r.mem.map(m => m.off ? li('arch', 'mem', oi('arch'), m.text, 'в архива') : li('meme', m.id, oi('brain'), m.text, m.c)))
    + bs('Редовни неща', [...r.week.map(w => li('weeke', w.id, ic('week'), w.t, `${D[w.day]} в ${w.time}${w.on ? '' : ', изключено'}`)), ...r.autos.map(a => li('auto', a.id, ic('bolt'), a.n, a.on ? 'автоматизация' : 'автоматизация, изключена'))])
    + bs('Чатове', r.chats.map(c => li('chatv', c.id, letter(c.n), c.n, S.srcs[c.src])));
  return h || `<p class="mut" style="padding:8px 2px">Няма нищо по „${esc(q.trim())}“. Опитай с името на клиента.</p>`;
}
const foundW = () => { const e = $('#fr'); if (e && cur?.[0] === 'find') e.innerHTML = foundH(); };
// Отговорът на по-старо търсене не измества по-новото.
async function look() { const n = ++fq.n, q = fq.q.trim(); clearTimeout(fq.t); fq.err = ''; if (low(q).length < 2) { fq.r = null; return foundW(); } try { const r = await api('find?q=' + enc(q)); if (n !== fq.n) return; fq.r = r; } catch (e) { if (n !== fq.n) return; fq.err = e.message; } foundW(); }

/* ---- действия ---- */
const split = v => { const i = v.indexOf(':'); return [v.slice(0, i), v.slice(i + 1)]; };
const open = k => v => { F = {}; sheet(k, v ?? ''); };
export const act2 = {
  /* ботове, мениджъри, компютри */
  mgr: open('mgr'), editbot: open('editbot'), addbot: open('addbot'), device: open('device'), howin: open('howin'),
  addmgr: () => form('addmgr', '', { kids: [] }),
  pick: (v, b) => { F.kids = F.kids.includes(v) ? F.kids.filter(x => x !== v) : [...F.kids, v]; b.setAttribute('aria-pressed', F.kids.includes(v)); touch(); },
  savemgr: (v, b) => put(b, 'mgr_add', { n: val('n'), instr: val('instr'), kids: F.kids, file: F.file || '' }, () => { U.seg = 'map'; go('work'); }),
  offmgr: (v, b) => once2(b, 'Натисни пак, за да ги върнеш') && put(b, 'mgr_off', { id: v }, () => toast('Ботовете пак са при Jarvis.')),
  newbot: (v, b) => put(b, 'bot_add', { n: val('n'), instr: val('instr') }, () => toast('Готово. Ботът е в „Екип“ и чака задача.')),
  savebot: (v, b) => put(b, 'bot_save', { id: v, n: val('n'), d: val('d'), instr: val('instr'), kind: val('kind') }, () => toast('Запазено.')),
  savedev: (v, b) => put(b, 'device_save', { id: v, slots: val('slots'), browser: val('br') === '1', roots: val('roots').split('\n') }, () => toast('Запазено.')),
  offdev: (v, b) => once2(b, 'Натисни пак, за да го откачиш') && put(b, 'device_off', { id: v }, () => toast('Откачен е. Можеш да го свържеш пак от „Компютри“.')),
  pairos: v => { F.win1 = !!v; sheet('pair', 'air'); },
  pair: async v => { const f = F = { had: !!byKind(v), win1: byKind(v)?.os ? isWin(byKind(v)) : !/Macintosh/.test(navigator.userAgent) }; sheet('pair', v); try { const r = await api('pair', { kind: v }); Object.assign(f, r); if (F === f && box().open && cur?.[0] === 'pair') sheet('pair', v); } catch (e) { if (cur?.[0] === 'pair') box().close(); toast(e.message); } },
  copy: async () => { if (!await copyText(F.cmd)) getSelection().selectAllChildren($('#cmd')); },
  loginok: (v, b) => { const [p, d] = split(v); return quick('login' + v, b, 'login_ok', { p, dev: d }, `Проверявам ${L[p]} на компютъра. До минута ще се вижда тук.`); },

  /* памет и правила */
  addmem: open('addmem'), meme: open('meme'), addroute: open('addroute'), addauto: open('addauto'), rulee: open('rulee'),
  savemem: (v, b) => put(b, v ? 'mem_save' : 'mem_add', { id: v, text: val('text'), client: val('client') }, () => toast(v ? 'Запазено.' : 'Запомних го.')),
  memoff: (v, b) => away(b, 'mem_archive', 'mem', v),
  rule: (v, b) => flip(b, 'rule_toggle', { id: v }),
  ruleoff: (v, b) => away(b, 'rule_archive', 'rules', v, S.rules.find(r => r.id === v)?.on_),
  saveroute: (v, b) => put(b, v ? 'rule_save' : 'rule_add', { id: v, type: 'route', text: val('text') }, () => toast('Запазено.')),
  saveauto: (v, b) => put(b, 'rule_add', { type: 'auto', kind: val('kind'), client: val('client') }, () => toast('Запазено.')),
  sub: v => { if (v === 'arch') AR = { k: AR.k }; go(U.tab === 'chat' ? 'more' : U.tab, v); },   // архивът се чете наново: може току-що да е преместил нещо в него
  arch: v => { AR = { k: v || 'mem' }; delete Q.ar; go(U.tab === 'chat' ? 'more' : U.tab, 'arch'); },
  aretry: () => { AR = { k: AR.k }; render(); },
  unarch: (v, b) => { const [k, i] = split(v); return k === 'cl' ? quick('un' + v, b, 'client_off', { id: i, on: true }, 'Върнат е при клиентите.') : quick('un' + v, b, 'restore', { k, id: i }, r => { toast(r.text); AR = { k: AR.k, l: AR.l?.filter(x => x.id !== i) }; render(); }); },

  /* седмица и веднъж */
  addweek: open('addweek'), weeke: open('weeke'), once: open('once'), addonce: open('addonce'),
  week: (v, b) => flip(b, 'week_toggle', { id: v }),
  weekoff: (v, b) => away(b, 'week_archive', 'week', v, S.week.find(e => e.id === v)?.on_),
  saveweek: (v, b) => put(b, 'week_save', { id: v, ...weekB() }, () => toast(v && !S.week.find(e => e.id === v)?.on_ ? 'Запазено. Още е изключена.' : 'Запазено.')),
  weekrun: (v, b) => { const h = held(); return one('weekrun' + v, b, async () => { try { if (changedF()) { await api('week_save', { id: v, ...weekB() }); drafts.delete(h.k); } await api('week_run', { id: v }); } catch (e) { return h.here() ? fail(e.message) : toast(e.message); } if (h.here()) box().close(); toast('Тръгна. Ще я видиш в „Задачи“.'); }); },
  oncek: v => { F.kind = v; again('oncek', v); },
  saveonce: (v, b) => put(b, 'once_add', { date: val('date'), time: val('time'), kind: v, title: val('title'), brief: val('brief'), bot: val('bot'), client: val('client') }, r => toast(r.text)),
  oncemove: (v, b) => put(b, 'once_move', { id: v, date: val('date'), time: val('time') }, r => toast(r.text)),
  other: () => { F.other = !F.other; again('other'); },
  // Едно и също от листа и от съобщението в разговора: готово, след час, утре сутрин, пусни, махни.
  oncea: (v, b) => {
    const [a, i] = split(v), o = S.once.find(o => o.id === i), n = { done: 'once_done', off: 'once_off', go: 'once_go' }[a] || 'once_snooze';
    return quick('once' + i, b, n, n === 'once_snooze' ? { id: i, to: a } : { id: i }, () => {
      if (box().open && cur?.[0] === 'once') box().close();
      if (a !== 'off') return toast({ done: 'Отбелязах го.', go: 'Тръгна. Ще я видиш в „Задачи“.', h1: 'Добре, след един час.', morning: 'Добре, утре в 9:00.' }[a]);
      const back = o && o.at > now() && { t: 'Върни', f: () => quick('back' + i, null, 'once_add', { ...local(o.at), kind: o.kind, title: o.t, brief: o.brief, bot: o.bot, client: o.c }, r => toast(r.text)) }; toast('Махнах го.', back || undefined);
    });
  },

  /* клиенти */
  client: async v => { const g = G = { n: v }; F = {}; sheet('client', v); try { g.l = (await api('client?id=' + enc(v))).fixes; if (G === g && g.l.length && box().open && cur?.[0] === 'client') sheet(...cur); } catch { /* останалото се вижда и без това */ } },
  cedit: open('cedit'),
  saveclient: (v, b) => { const n = val('name'); return put(b, 'client_save', { ...(v ? { id: v } : {}), ...Object.fromEntries(['name', 'about', 'rules', 'links', 'rivals', 'alias'].filter(k => !v || $('#f-' + k).value !== $('#f-' + k).defaultValue).map(k => [k, val(k)])) }, () => { toast('Запазено. Ботовете вече го знаят.'); setTimeout(() => box().open || act2.client(n), 250); }); },
  cfill: (v, b) => quick('fill' + v, b, 'client_fill', { id: v }, 'Започвам. Ще ти покажа досието за преглед, преди да го запиша.'),
  cloff: (v, b) => { const h = held(); return one('cloff', b, async () => { if (!await go$('client_off', { id: v, on: false })) return; if (h.here()) box().close(); toast('Клиентът е в архива.', { t: 'Върни', f: () => quick('cl' + v, null, 'client_off', { id: v, on: true }, 'Върнат е.') }); }); },
  clon: (v, b) => quick('cl' + v, b, 'client_off', { id: v, on: true }, 'Върнат е.'),
  fixoff: (v, b) => { const [k, i] = split(v); return quick('fix' + v, b, 'fix_mute', { k, id: i }, () => { G.l = G.l?.filter(f => f.id !== i || f.k !== k); toast('Забравих го.'); if (cur?.[0] === 'client') sheet(...cur); }); },

  /* страници и файлове */
  site: open('site'), addsite: open('addsite'),
  proj: async v => { const g = PR = { id: v }; F = {}; sheet('proj', v); try { g.o = await api('project?id=' + enc(v)); } catch (e) { g.err = e.message; } if (PR === g && box().open && cur?.[0] === 'proj' && cur[1] === v) sheet('proj', v); },
  addproj: () => { if (!PI.on) PI = {}; sheet('addproj', ''); }, editproj: v => sheet('editproj', v),
  saveproj: (v, b) => put(b, 'project_save', { id: v, name: val('name'), rules: val('rules') }, () => { toast(v ? 'Запазено.' : 'Проектът е добавен.'); if (v) setTimeout(() => box().open || act2.proj(v), 250); else go('more', 'proj'); }),
  projoff: (v, b) => { const h = held(); return one('projoff', b, async () => { if (!await go$('project_hide', { id: v, on: false })) return; if (h.here()) box().close(); toast('Скрих го. Папката му не съм пипал.', { t: 'Върни', f: () => quick('pj' + v, null, 'project_hide', { id: v, on: true }, 'Върнат е.') }); }); },
  projon: (v, b) => quick('pj' + v, b, 'project_hide', { id: v, on: true }, () => { toast('Върнат е.'); if (PR.id === v && PR.o) PR.o.gone = false; if (cur?.[0] === 'proj') sheet(...cur); }),
  newsite: (v, b) => put(b, 'site_add', { url: val('url'), client: val('client'), must: val('must') }, r => toast(r.text), { label: 'Отварям я…' }),
  savesite: (v, b) => put(b, 'site_set', { id: v, client: val('client'), must: val('must') }, () => toast('Запазено.')),
  sitego: (v, b) => quick('site' + v, b, 'site_check', { id: v }, r => toast(r.text), 'Проверявам…'),
  siteon: (v, b) => { const s = S.sites.find(s => s.id === v); return s && quick('siteon' + v, b, 'site_set', { id: v, on: !s.on }, s.on ? 'Спрях проверките на тази страница.' : 'Пак я следя.'); },
  siteoff: (v, b) => { const h = held(); return one('siteoff', b, async () => { const s = S.sites.find(s => s.id === v); if (!await go$('site_off', { id: v })) return; if (h.here()) box().close(); toast('Вече не я следя.', s && { t: 'Върни', f: () => quick('sb' + v, null, 'site_add', { url: s.url, client: s.c, must: s.must }, 'Пак я следя.') }); }); },
  ftype: v => { FL = { type: v }; render(); }, fmore: (v, b) => one('fmore', b, () => loadF(true), 'Зареждам…'), fretry: () => { FL = { type: FL.type }; render(); },
  file: open('file'),
  find: () => { sheet('find', ''); const e = $('#f-q'); e.focus(); e.select(); if (low(fq.q).length > 1) look(); },

  /* състояние и версия */
  checkall: async () => { if (chk.on) return; chk = { on: true, rows: null }; render(); try { chk = { on: false, rows: (await api('check_all', {})).rows }; } catch (e) { chk = { on: false, rows: null }; toast(e.message); } render(); },
  diag: async () => { const f = F = {}; sheet('diag', ''); try { f.diag = (await api('diag')).text; } catch (e) { f.err = e.message; } if (F === f && box().open && cur?.[0] === 'diag') sheet('diag', ''); },
  diagcopy: async () => { if (!await copyText(F.diag, 'Копирано. Прати го на Zevs.')) getSelection().selectAllChildren($('#cmd')); },
  update: (v, b) => one('update', b, async () => { if (await go$('update', {})) { S.upd = { ...S.upd, s: 'work' }; render(); } }, 'Започвам…'),
  updcheck: (v, b) => one('updcheck', b, async () => { try { const r = await api('update_check', {}), t = { new: 'Има нова версия.', same: 'Това е последната версия.', err: r.err }[r.s]; if (r.s) { S.upd = { ...S.upd, ...r }; render(); } if (t) toast(t); } catch (e) { toast(e.message); } }, 'Проверявам…'),
  upback: (v, b) => once2(b, 'Натисни пак, за да я върнеш') && one('upback', b, async () => { if (await go$('update_back', {})) { S.upd = { ...S.upd, s: 'work' }; render(); } }, 'Връщам я…'),
  ukey: open('ukey'), saveukey: (v, b) => put(b, 'update_key', { key: val('ukey') }, () => toast('Запазено.'), { label: 'Проверявам го…' }),

  /* настройки, Telegram, глас, чатове */
  eleven: open('eleven'), saveeleven: (v, b) => put(b, 'eleven', { key: val('key'), voice: val('voice') }, () => toast('Запазено.')),
  digest: (v, b) => flip(b, 'digest', { on: !S.digest }),
  tg: open('tg'), tgfiles: (v, b) => flip(b, 'tg_files', { on: !S.tgFiles }),
  savetg: (v, b) => put(b, 'telegram', { token: val('token') }, null, { stay: true, label: 'Проверявам кода…' }),
  tgagain: (v, b) => quick('tg', b, 'telegram', { again: true }),
  offtg: (v, b) => once2(b, S.tg === 'on' ? 'Натисни пак, за да го изключиш' : 'Натисни пак, за да започнеш отначало') && quick('tg', b, 'telegram', { token: '' }, 'Telegram е изключен.'),
  feed: open('feed'), savefeed: (v, b) => put(b, 'feed', { src: v, dev: val('dev') }, () => toast('Запазено. Имената идват до минута.')),
  pickchats: open('pickchats'), chatsw: (v, b) => { const on = b.getAttribute('aria-checked') !== 'true'; return one('chat' + v, null, async () => { b.setAttribute('aria-checked', on); if (!await go$('chat_set', { id: v, watch: on })) b.setAttribute('aria-checked', !on); }); },

  /* автоматизации */
  auto: v => form('auto', v, {}), addauto2: () => form('auto', '', {}),
  autosw: (v, b) => flip(b, 'auto_toggle', { id: v }),
  ready: (v, b) => quick('ready' + v, b, 'auto_ready', { i: +v }, 'Включих я.'),
  autodrop: (v, b) => away(b, 'auto_drop', 'autos', v, S.autos.find(a => a.id === v)?.on),
  autotest: (v, b) => { const ed = box().open && cur?.[0] === 'auto', d = ed && F.dirty, h = held(), f = F; let ok = false; return one('auto', b, async () => {
    if (ed) $('[data-a="saveauto2"]', box()).disabled = true;
    try { if (d) { readAuto(); await api('auto_save', { id: v, ...autoB() }); forms.delete(h.k); f.dirty = f.old = false; ok = true; } await api('auto_test', { id: v }); if (ed && h.here()) box().close(); toast(d ? 'Запазих я и пробата тръгна. Резултатът идва в разговора.' : 'Пробата тръгна. Резултатът идва в разговора.'); }
    catch (e) { (ed && !h.here() ? toast : fail)((ok ? 'Запазих промените, но пробата не тръгна. ' : '') + e.message); } finally { const s = ed && $('[data-a="saveauto2"]', box()); if (s) s.disabled = false; }
  }, 'Пускам я…').then(() => { if (ok) b.textContent = 'Пробвай сега'; }); },
  saveauto2: (v, b) => { readAuto(); return put(b, 'auto_save', { id: v, ...autoB() }, () => toast('Запазено.')); },
  copyhook: async () => { if (!await copyText($('#cmd').textContent)) getSelection().selectAllChildren($('#cmd')); },
  addstep: () => { readAuto(); F.steps.push({ type: 'task', bot: F.steps.findLast(s => s.bot)?.bot || 'copy', brief: '' }); sheet(...cur); $('#f-brief' + (F.steps.length - 1))?.focus(); },
  stepdel: v => { readAuto(); F.steps.splice(+v, 1); again('addstep'); },
  stepup: v => { readAuto(); const s = F.steps; [s[v - 1], s[v]] = [s[v], s[v - 1]]; again('stepup', String(Math.max(1, v - 1))); },

  /* модели */
  pickm: v => { F = { from: box().open && cur ? [...cur] : null }; sheet('pickm', v); },
  pmp: v => { if (F.p !== v) { F.p = v; F.m = ''; } again('pmp', v); },
  pmt: v => { F.tier = v; again('pmt', v); },
  pmm: v => { F.m = v; drafts.delete(kk(...cur)); again('pmm', v); },
  pmadd: (v, b) => one('pmadd', b, addPm),
  // Написаното в „Друг модел“ също се запазва, дори да не е натиснал „Добави“.
  savepm: (v, b) => { const h = held(); return one('savepm', b, async () => {
    if (val('mid') && !await addPm() || !h.here()) return; const [k, i] = v.includes(':') ? split(v) : [v, ''], from = F.from;
    try { await api(k === 'bot' || k === 'task' ? k + '_model' : 'models_set', k === 'bot' || k === 'task' ? { id: i, provider: F.p, tier: F.tier, model: F.m } : { key: k === 'brain' ? k : i, model: F.m }); } catch (e) { return h.here() ? fail(e.message) : toast(e.message); }
    drafts.delete(h.k); toast('Запазено.'); if (h.here()) from ? sheet(...from) : box().close();
  }); },
  newm: open('newm'), savem: (v, b) => put(b, 'model_add', { p: val('mp'), id: val('mid'), n: val('mn') }, () => toast('Добавен е. Избери го за ниво, бот или задача.')),
  dropm: (v, b) => { const [p, i] = split(v); return quick('dm' + v, b, 'model_drop', { p, id: i }, 'Махнах го от списъка.'); },
  lclear: (v, b) => quick('lc' + v, b, 'limit_clear', { p: v }, `Добре, пробвам ${L[v]} сега.`),
  lswap: (v, b) => quick('ls' + v, b, 'limit_swap', { p: v }, `${L[other(v)]} ги пое.`),
  swapsw: (v, b) => flip(b, 'swap', { on: !S.limits.swap }),

  undraft: () => { const k = kk(...cur), [n, v] = cur; drafts.delete(k); forms.delete(k); if (n === 'auto') F = {}; if (n === 'addmgr') F = { kids: [] }; F.old = false; sheet(n, v); },
  steps0: () => { hidden1 = true; try { localStorage.setItem('jarvis-start', '0'); } catch { /* частен режим */ } render(); },
};
const weekB = () => ({ day: val('day'), time: val('time'), title: val('title'), brief: val('brief'), bot: val('bot'), client: val('client') });
async function addPm() { const m = val('mid'), h = held(); if (!m) { $('#f-mid').focus(); return false; } try { await api('model_add', { p: F.p, id: m, n: m }); } catch (e) { h.here() ? fail(e.message) : toast(e.message); return false; } if (!h.here()) return false; if (!S.models.list.some(x => x.p === F.p && x.id === m)) S.models.list.push({ p: F.p, id: m, n: m, own: 1 }); F.m = m; drafts.delete(h.k); again('pmm', m); return true; }

/* ---- това, което app.js слага в „Поглед“ и под съобщенията ---- */
let hidden1 = false;
// Първи стъпки: отметките идват от истинското състояние, а не от това какво е натискал.
function first() {
  let off = hidden1; try { off ||= localStorage.getItem('jarvis-start') === '0'; } catch { /* частен режим */ } if (off) return '';
  const out = d => S.limits.logins.some(l => l.dev === d.id) || S.health.some(h => h.act?.a === 'login' && h.act.v.dev === d.id), D0 = S.devices.length > 0, l = [['Свържи компютър', 'На него ще работят ботовете', D0, 'sub', 'dev'], ['Влез в Claude и ChatGPT на него', 'Jarvis ползва твоите абонаменти', S.devices.some(d => (d.claude || d.codex) && !out(d)), 'howin', ''], ['Кажи първата задача', 'С твои думи, както на човек', S.tasks.length > 0 || S.done > 0, 'tell', ''], ['Свържи Telegram', 'По желание, за да ти пише на телефона', S.tg === 'on', 'tg', ''], ['Добави клиент', 'По желание, за да го познават ботовете', S.clients.length > 0, 'cedit', '']];
  const n = l.filter(x => x[2]).length; if (n === l.length) return ''; const i = l.findIndex(x => !x[2]);
  return `${cap('Първи стъпки', `<span>${n} от ${l.length}</span>`)}<div class="box fs">${l.map(([t, s, ok, a, v], k) => ok ? `<div class="li okd">${oi('ok')}<div>${t}</div></div>` : `<button class="li ${k === i ? 'nxt' : ''}" data-a="${a}" data-v="${v}"><i>${k + 1}</i><div><b>${t}</b><span>${s}</span></div>${ic('r')}</button>`).join('')}</div>${more(mb('steps0', '', 'Скрий първите стъпки'))}`;
}
// Редът отваря точно нещото, което следва.
const nextA = x => { const w = S.week.find(e => e.on_ && e.title === x.t && e.time === x.time), a = !w && S.autos.find(a => a.on && a.n === x.t); return x.once ? `data-a="once" data-v="${x.once}"` : w ? `data-a="weeke" data-v="${w.id}"` : a ? `data-a="auto" data-v="${a.id}"` : 'data-a="sub" data-v="week"'; };
const lastOf = f => S.msgs.findLast(f)?.id;
export const blocks = {
  live: ['client', 'proj', 'once', 'site', 'tg', 'pair'], maps: [drafts, forms],   // недописаното в листовете
  top() {
    const u = S.upd, h = S.health, g = S.limits.gates.length || S.limits.logins.length, q = Object.entries(S.limits.quota).flatMap(([p, x]) => [[p, 'за последните 5 часа', x.five], [p, 'за седмицата', x.week]]).filter(x => x[2] && !x[2].reset && x[2].used >= .8 && !S.limits.gates.some(g => g.p === x[0] && !g.scope));
    return (u.s === 'work' ? workV() : u.s === 'new' && !u.bad ? newV() : '')
      + (h.length ? `${cap(nWant(h.length))}<div class="box">${h.slice(0, 3).map(hLi).join('')}${h.length > 3 ? line('health', 'warn', `Още ${h.length - 3}`, '') : ''}</div>` : '')
      + (g || q.length ? `${h.length ? '' : cap('Лимити')}<div class="box">${gateH()}${h.some(x => x.act?.a === 'login') ? '' : loginH()}${q.map(([p, t, w]) => `<button class="li" data-a="go" data-v="models">${ic('spark')}<div><b>${L[p]} е на ${pc(w.used)}% ${t}</b><span>${w.say ? `Нулира се ${esc(w.say)}` : ''}</span></div>${ic('r')}</button>`).join('')}</div>` : '')
      + first();
  },
  next: () => S.next.length ? `${cap('Какво следва')}<div class="box">${S.next.map(x => `<button class="li" ${nextA(x)}>${oi(x.once && !x.a ? 'bell' : 'clock')}<div><b>${esc(x.t)}</b><span>${x.k === 0 ? 'Днес' : x.k === 1 ? 'Утре' : D[(S.today + x.k) % 7]} в ${x.time}${x.a ? ', ' + esc(ag(x.a).n) : ''}</span></div>${ic('r')}</button>`).join('')}</div>` : '',
  // Копчета под съобщение. Щом нещото е решено, ги няма.
  msg(m) {
    const o = l => `<div class="mact">${l.map(([a, v, t, c]) => btn(a, v, t, 'sm ' + (c || ''))).join('')}</div>`;
    if (m.k === 'remind') return m.label ? `<p class="mlab">${esc(m.label)}</p>` : o([['oncea', 'done:' + m.once, 'Готово'], ['oncea', 'h1:' + m.once, 'След 1 час'], ['oncea', 'morning:' + m.once, 'Утре в 9:00']]);
    if (m.k === 'oncelate') return m.label ? `<p class="mlab">${esc(m.label)}</p>` : o([['oncea', 'go:' + m.once, 'Пусни сега'], ['once', m.once, 'Премести'], ['oncea', 'off:' + m.once, 'Няма нужда']]);
    if (m.k === 'upd') return S.upd.s === 'new' && !S.upd.bad && m.sha === S.upd.sha && m.id === lastOf(x => x.k === 'upd') ? `<div class="mact">${btn('update', '', 'Инсталирай най-новата версия', 'y')}</div>` : '';
    if (m.k === 'limit') { const n = S.tasks.filter(t => t.s === 'queue' && t.l === m.p).length; return S.limits.gates.some(g => g.p === m.p) && m.id === lastOf(x => x.k === 'limit' && x.p === m.p) ? o([...(m.swap && n ? [['lswap', m.p, `Дай ${n === 1 ? 'я' : 'ги'} на ${L[other(m.p)]}`]] : []), ['lclear', m.p, 'Вече работи']]) : ''; }
    if (m.k === 'login') return S.limits.logins.some(l => l.p === m.p && l.dev === m.dev) && m.id === lastOf(x => x.k === 'login' && x.p === m.p && x.dev === m.dev) ? o([['loginok', m.p + ':' + m.dev, 'Влязох']]) : '';
    if (m.k === 'health') return S.health.length && m.id === lastOf(x => x.k === 'health') ? o([['sub', 'health', 'Виж „Състояние“']]) : '';
    return '';
  },
  onInput(e) {
    const i = e.target.id, k = cur?.[0];
    if (i === 'f-find') { const q = low(e.target.value); let n = 0; for (const l of $('#cl').children) if (l.dataset.n !== undefined) { l.hidden = !l.dataset.n.includes(q); n += !l.hidden; } $('#cl .none').hidden = n > 0; return; }
    if (i === 'f-q') { fq.q = e.target.value; fq.err = ''; clearTimeout(fq.t); if (low(fq.q).length < 2) { fq.n++; fq.r = null; return foundW(); } fq.t = setTimeout(look, 250); if (!fq.r) foundW(); return; }
    if (k === 'auto') { readAuto(); const b = $('[data-a="autotest"]', box()); if (b && !b.disabled) b.textContent = 'Запази и пробвай'; return; }
    if (k === 'addmgr') { F.n = val('n'); F.instr = val('instr'); return touch(); }
    keep(e);
    if (k === 'weeke') $('[data-a="weekrun"]', box()).textContent = changedF() ? 'Запази и пусни' : 'Пусни сега';
    if (k === 'pickm' && i === 'f-mid') for (const b of box().querySelectorAll('.mo')) b.setAttribute('aria-pressed', !val('mid') && b.dataset.v === F.m);
  },
  onChange(e) { const i = e.target.id; if (cur?.[0] === 'auto' && (i === 'f-type' || /^f-bot\d$/.test(i))) { readAuto(); sheet(...cur); $('#' + i).focus(); } else if (i === 'mfile') takeFile(e.target.files[0]); else if (i === 'pfile') bring([...e.target.files]); else if (i) blocks.onInput(e); },
  onDrop(e) { const d = $('.drop', box()); if (!d || !/^add(mgr|proj)$/.test(cur?.[0])) return; e.preventDefault(); d.classList.toggle('on', e.type === 'dragover'); if (e.type === 'drop') cur[0] === 'addproj' ? bring([...e.dataTransfer.files]) : takeFile(e.dataTransfer.files[0]); },
};
// Enter в търсенето търси веднага и прибира клавиатурата на телефона.
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'f-q') { e.preventDefault(); look(); if (matchMedia('(pointer:coarse)').matches) e.target.blur(); } });
