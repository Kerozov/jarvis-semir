import qrcode from './qrcode.js';
import { V, SH2, act2, autosH, modelsH, whenT, blocks } from './oshte.js';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => r.querySelectorAll(s), esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const calm = matchMedia('(prefers-reduced-motion: reduce)'), keys = matchMedia('(hover:hover) and (pointer:fine)');   // keys: има истинска клавиатура
// Паметта на браузъра може да е забранена (частен режим) или пълна: тогава просто не помним.
const mem = (k, v, b = localStorage) => { try { if (v === undefined) return b.getItem(k); if (v === null) b.removeItem(k); else b.setItem(k, v); } catch { /* без памет */ } return null; };
const theme = () => mem('jarvis-theme') || '', paint = () => { const t = theme(), r = document.documentElement; if (t) r.dataset.theme = t; else delete r.dataset.theme; }; paint();
const C = { pro: '#7aa2ff', win: '#ffd23f', air: '#ff9dd6' }, K = ['win', 'pro', 'air'], KN = { pro: 'MacBook Pro', win: 'Настолен', air: 'Другият лаптоп' }, L = { claude: 'Claude', codex: 'ChatGPT' };
const TIERN = { light: ['Лека работа', 'Проверки, сверки, подреждане и теглене на данни'], normal: ['Нормална работа', 'Ежедневни задачи, отчети и отговори'], strong: ['Тежка работа', 'Текст, стратегия, планове и страници'] }, TR = ['light', 'normal', 'strong'], D = ['Понеделник', 'Вторник', 'Сряда', 'Четвъртък', 'Петък', 'Събота', 'Неделя', 'Всеки ден', 'Делнични дни'];
const TABS = [['chat', 'Jarvis', 'chat'], ['now', 'Поглед', 'now'], ['work', 'Задачи', 'tasks'], ['autos', 'Автоматизации', 'bolt'], ['models', 'Модели', 'spark'], ['more', 'Още', 'more']];
let S = null; const U = { tab: 'chat', sub: '', seg: 'tasks', tf: 'live', fm: '', mode: null, dec: '', pick: {}, full: new Set(), follow: '', asked: 0, hl: '' };
const I={chat:'M4 5h16v11H10l-5 4v-4H4z',work:'M4 5h16v10H4zM2 19h20',more:'M4 7h16M4 12h16M4 17h16',r:'M9 6l6 6-6 6',l:'M15 6l-6 6 6 6',x:'M6 6l12 12M18 6L6 18',pause:'M9 6v12M15 6v12',play:'M8 5l11 7-11 7z',team:'M5 9h14v11H5zM12 9V5M9 14v1M15 14v1',mem:'M4 6c0-3 16-3 16 0v12c0 3-16 3-16 0zM4 6c0 3 16 3 16 0M4 12c0 3 16 3 16 0',up:'M12 16V5M7 10l5-5 5 5M5 19h14',plus:'M12 5v14M5 12h14',help:'M9 9a3 3 0 115 2c-1 1-2 1.500-2 3M12 18v.1',rules:'M5 12l5 5L20 7',week:'M4 6h16v14H4zM4 11h16M8 3v4M16 3v4'};
const jarvis='<svg class="jv" viewBox="0 0 120 120" width="100%" height="100%" aria-hidden="true"><path d="M60 24V12" stroke="#1d1033" stroke-width="5" stroke-linecap="round"/><circle cx="60" cy="10" r="7" fill="#ff5a2b"/><rect x="2" y="50" width="16" height="34" rx="8" fill="#7aa2ff"/><rect x="102" y="50" width="16" height="34" rx="8" fill="#ff9dd6"/><rect x="11" y="23" width="98" height="88" rx="30" fill="#fff"/><path d="M11 78v3a30 30 0 0030 30h38a30 30 0 0030-30v-3a30 30 0 01-30 24H41a30 30 0 01-30-24z" fill="#1d103318"/><rect x="21" y="34" width="78" height="60" rx="21" fill="#1d1033"/><path d="M42 34h22L42 72a21 21 0 01-21-17 21 21 0 0121-21z" fill="#fff" opacity=".07"/><g class="eyes" fill="#ffd23f"><rect x="38" y="48" width="13" height="19" rx="6.5"/><rect x="69" y="48" width="13" height="19" rx="6.5"/></g><g class="smile" fill="none" stroke="#ffd23f" stroke-width="6" stroke-linecap="round"><path d="M36 62q8-13 16 0M68 62q8-13 16 0"/></g><g class="lids" stroke="#ffd23f" stroke-width="5" stroke-linecap="round"><path d="M37 60h14M69 60h14"/></g><path class="mouth" d="M49 76q11 10 22 0" fill="none" stroke="#ffd23f" stroke-width="5" stroke-linecap="round"/></svg>';
const ic = k => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${I[k]}"/></svg>`;
Object.assign(I, { now: 'M3 13h4l3-8 4 14 3-6h4', msg: 'M4 5h16v11H10l-5 4v-4H4zM8 9h8M8 12h5', bolt: 'M13 3L5 14h6l-1 7 8-11h-6z', gear: 'M12 9a3 3 0 100 6 3 3 0 000-6M12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2 2M16.400 16.400l2 2M18.400 5.600l-2 2M7.600 16.400l-2 2', file: 'M6 3h8l4 4v14H6zM14 3v4h4', tasks: 'M10 6h10M10 12h10M10 18h10M4 6l1.5 1.5L8 5M4 12l1.5 1.5L8 11M4 18l1.5 1.5L8 17', spark: 'M11 4l1.8 4.7 4.7 1.8-4.7 1.8L11 17l-1.8-4.7-4.7-1.8 4.7-1.8zM18.5 15l.8 1.9 1.9.8-1.9.8-.8 1.9-.8-1.9-1.9-.8 1.9-.8z', bell: 'M6 16v-5a6 6 0 0112 0v5l1.5 2h-15zM10 21h4', edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4', clock: 'M12 7v5l3 2M21 12a9 9 0 11-18 0 9 9 0 0118 0z', au: 'M12 19V5M6 11l6-6 6 6' });
Object.assign(I, { find: 'M10.5 4a6.5 6.5 0 110 13 6.5 6.5 0 010-13M15.500 15.500L20 20', dl: 'M12 5v10M7 11l5 5 5-5M5 20h14', down: 'M12 5v14M6 13l6 6 6-6', clip: 'M20 11l-8.500 8.500a5 5 0 01-7-7L13 4a3.500 3.500 0 015 5l-8.500 8.500a2 2 0 01-3-3L14 7', copy: 'M9 9h11v11H9zM5 15H4V4h11v1', open: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6', redo: 'M20 11a8 8 0 10-2 6M20 5v6h-6' });

/* ---- показване без премигване ---- */
// Новият HTML се налива върху стария: каквото не се е сменило, остава същият елемент, със своя фокус, превъртане, избран текст и пуснато видео.
const same = n => n.nodeType !== 1 ? n.nodeName : n.nodeName + '|' + (n.id || n.dataset.k || (n.dataset.a ? n.dataset.a + '|' + (n.dataset.v ?? '') : n.getAttribute('src') || '.' + (n.classList[0] || '')));
function pour(a, b, set) {
  const old = [...a.childNodes], ks = old.map(same), free = new Set(old.keys());
  const l = [...b.childNodes].map(y => { const k = same(y); for (const i of free) if (ks[i] === k) { free.delete(i); melt(old[i], y, set); return old[i]; } return y; });
  for (const i of free) old[i].remove();
  let p = a.firstChild; for (const x of l) if (x === p) p = p.nextSibling; else a.insertBefore(x, p);
}
// set: стойностите на полетата стават каквито са в новия HTML. Без него написаното остава.
function melt(x, y, set) {
  const yv = set && /^(INPUT|TEXTAREA|SELECT)$/.test(y.tagName) ? y.value : '';   // преди pour(): тя мести съдържанието на новото поле в старото
  if (x.nodeType !== 1) { if (x.data !== y.data) x.data = y.data; return; }
  if (x.arm || (!set && x.isEqualNode(y))) return;   // бутон, който чака второ докосване, си пази надписа
  for (const { name, value } of [...y.attributes]) if (name !== 'open' && x.getAttribute(name) !== value) x.setAttribute(name, value);
  for (const { name } of [...x.attributes]) if (!y.hasAttribute(name) && name !== 'open' && name !== 'aria-busy') x.removeAttribute(name);
  if (x.dataset.own === undefined) pour(x, y, set);
  if (set && /^(INPUT|TEXTAREA|SELECT)$/.test(x.tagName)) { if (/^(checkbox|radio)$/.test(x.type)) x.checked = y.checked; else if (x.type !== 'file' && x.value !== yv) x.value = yv; }
}
function put(e, h, set) {
  if (e.h === h && !set) return; if (e.h === undefined) e.innerHTML = h; else { const t = document.createElement('template'); t.innerHTML = h; pour(e, t.content, set); } e.h = h;
}
// Счупена част не спира останалите.
const part = f => { try { return f(); } catch (e) { console.error(e); return `<div class="empty"><b>Тази част не се отвори</b><span>Останалото работи. Опитай да заредиш страницата наново.</span><button class="b sm" data-a="fresh">Зареди наново</button></div>`; } };

/* ---- сървърът ---- */
// Всяко натискане има номер. Повторено до две минути след пропаднал отговор, то отива със същия номер и сървърът не го прави втори път.
const rid = () => Date.now().toString(36) + Math.random().toString(36).slice(2), lostK = new Map();
// Помни се само пратеното, което създава нещо. Пауза, превключвател и запис на готово може нарочно да се натиснат пак и второто натискане трябва да мине.
const makes = (n, b) => /^(decide|task_again|task_tell|chat_reply|week_run|once_go|auto_test|auto_ready|client_fill)$/.test(n) || /_(add|save)$/.test(n) && !b.id;
async function api(name, b) {
  const q = b === undefined ? '' : name + JSON.stringify(b), old = lostK.get(q), k = old && Date.now() - old[1] < 12e4 ? old[0] : rid(), ask = () => fetch('/api/' + name, q ? { method: 'POST', headers: { 'content-type': 'application/json', 'x-jarvis': '1', 'x-once': k }, body: JSON.stringify(b) } : {});
  const r = await ask().catch(async x => { if (!q || !S || navigator.onLine === false || /^(say|update|logout|login|setup|confirm)/.test(name)) throw x; await new Promise(r => setTimeout(r, 1e3)); return ask(); }).catch(() => { if (q && makes(name, b)) lostK.set(q, [k, Date.now()]); if (S) { away(); heard = Math.min(heard, Date.now() - 45e3); } throw Object.assign(new Error('Няма връзка със сървъра. Опитай пак.'), { net: true }); });   // не мина ли заявка, и живата връзка се проверява веднага
  if (q && name !== 'say') lostK.clear(); const o = await r.json().catch(() => ({})); if (r.status === 401 && !['login', 'setup', 'confirm'].includes(name)) gate(); if (!r.ok) throw new Error(o.error || 'Нещо се обърка. Опитай пак.'); return o;
}
// Съобщението стои най-отгоре и над отворен лист. С бутон (t, f) остава по-дълго, за да се стигне до него.
let tt = 0; const pop = f => { try { $('#toast')[f](); } catch { /* стар браузър или вече е така */ } };
function toast(m, { t, f } = {}) {
  if (!m) return; const e = $('#toast'), b = document.createElement('button'), s = document.createElement('span'); s.textContent = m; b.textContent = t || ''; b.onclick = () => { hush(); f?.(); };
  e.replaceChildren(s, ...(t ? [b] : [])); e.hidden = false; lift(); clearTimeout(tt); tt = setTimeout(hush, t ? 7000 : Math.max(3500, m.length * 60));
}
// Отвореният лист затъмнява всичко извън него, затова съобщението влиза в листа.
const lift = () => { const e = $('#toast'); if (e.hidden) return; const p = sh.open ? sh : document.body; if (e.parentNode !== p) p.append(e); pop('hidePopover'); pop('showPopover'); };
const hush = () => { clearTimeout(tt); pop('hidePopover'); $('#toast').hidden = true; };
const go$ = async (name, b) => { try { await api(name, b); return true; } catch (e) { toast(e.message); return false; } };

// Живата връзка. Сървърът се обажда на 20 секунди: замлъкне ли, свързваме се наново, вместо да показваме старо.
let es = null, heard = 0, lostT = 0, retry = 0, ver = null;
const hear = () => { heard = Date.now(); clearTimeout(lostT); lostT = 0; $('#net').hidden = true; };
const away = () => { lostT ||= setTimeout(() => { $('#net').textContent = S?.upd?.s === 'work' ? 'Обновявам се. Връщам се след малко.' : 'Няма връзка със сървъра. Опитвам пак.'; const e = atEnd(); $('#net').hidden = false; if (e && S && U.tab === 'chat') down(); }, 3000); };
function listen() {
  es?.close(); clearTimeout(retry); heard = Date.now(); const my = es = new EventSource('/api/events');
  es.onmessage = e => { if (my === es) { hear(); const n = JSON.parse(e.data); take(n); if (!wait4) resend(!n.part); } }; es.addEventListener('hb', () => { if (my === es) { hear(); if (!wait4) resend(); } });
  es.onerror = () => { if (my !== es) return; away(); if (es.readyState === 2) { es = null; retry = setTimeout(async () => { try { const h = await api('hello'); h.in ? listen() : gate(); } catch { listen(); } }, 3000); } };
}
setInterval(() => { if (es && !document.hidden && Date.now() - heard > 50e3) { away(); listen(); } }, 5e3);
const wake = () => { if (S && !document.hidden && $('#gate').hidden && (!es || es.readyState !== 1 || Date.now() - heard > 5e3)) listen(); };
document.addEventListener('visibilitychange', wake); addEventListener('online', wake); addEventListener('offline', () => S && away()); addEventListener('pageshow', wake);

let lastMsg = 0, M = [], more = false, held = 0, wait4 = null, typed = 0, touched = 0, downOn = null;
// Докато нещо е натиснато, екранът не мърда под пръста му.
addEventListener('wheel', () => { touched = Date.now(); }, { capture: true, passive: true });
addEventListener('pointerdown', e => { downOn = e.target; touched = Date.now(); clearTimeout(held); held = setTimeout(free, 5e3); }, true); for (const k of ['pointerup', 'pointercancel', 'blur']) addEventListener(k, e => { if (held && (k !== 'blur' || e.target === window)) { clearTimeout(held); held = setTimeout(free, 0); } }, true);
function free() { clearTimeout(held); held = 0; if (wait4) { take(wait4, true); resend(true); } }
const atEnd = () => (l => l.scrollHeight - l.scrollTop - l.clientHeight < 160)($('#log'));
// Същото съобщение е, ако и думите, и файловете са същите.
const sameM = (o, m) => o.t === m.t && o.f.map(f => f.id).join() === (m.files || []).map(f => f.id).join();
function take(n, whole) {
  if (n.part && !whole) { if (!S) return; n = { ...(wait4 || S), ...n }; } if (held && S) return void (wait4 = n); wait4 = null;   // след първото идват само променените части
  const first = !S, end = atEnd(), was = S && active()?.id; S = n; S.skew = Date.now() - n.now; ver ??= n.ver; if (n.ver !== ver) renew();
  const l = S.msgs, a = l[0]?.id ?? 0, old = M.filter(m => m.id < a), gap = old.length && !M.some(m => m.id >= a);
  if (first) { more = l.length >= 60; out = out.filter(o => !l.some(m => m.w === 's' && sameM(o, m) && m.at + S.skew > (o.at || 0))); } else if (gap || (old.length > 400 && end)) { old.length = 0; more = true; } M = [...old, ...l];
  const top = M.at(-1)?.id || 0, fresh = first ? [] : l.filter(m => m.id > lastMsg), his = fresh.filter(m => m.w === 'j'); lastMsg = top;
  for (const m of fresh) if (m.w === 's') { const i = out.findIndex(o => sameM(o, m)); if (i >= 0) { out.splice(i, 1); if (U.asked) U.asked = m.id; keepDraft(); } }
  if (his.length) { const t = his.filter(m => m.k !== 'decided' && m.t).map(m => m.t).join('\n'); $('#live').textContent = t.slice(0, 500); if (t) speak(t); feel('talk', 1500); } else if (S.busy) feel('think'); else if (mood === 'think') feel('');
  if (U.mode && !busyB.has(U.mode) && !S.wait.some(w => w.id === U.mode)) lostMode();
  if (first) { $('#app').hidden = false; back2(); grow(); trail(); } const lg = $('#log'), de = was && cache.get('d' + was)?.el, y0 = de?.offsetParent ? de.getBoundingClientRect().top : NaN; seenDone(); render(); live();
  // Той е попитал: гледа се въпросът му и отговорът под него. Решил е: гледа се следващото. Иначе екранът върви с разговора само ако вече е най-долу.
  const gone = was && active()?.id !== was && !S.wait.some(w => w.id === was && !w.later);
  if (first || gone || (U.follow && !S.wait.some(w => w.id === U.follow && !w.later))) { U.follow = ''; down('', first); if (first) document.fonts?.ready.then(() => down('', true)); }
  else if (U.asked && his.length) { down(U.asked); U.asked = 0; } else if ((fresh.length || S.busy || active()?.id !== was) && end) down();
  else if (Date.now() - aim[0] < 900 && touched < aim[0]) down(aim[1]);
  else if (de?.isConnected && y0 - lg.getBoundingClientRect().top < lg.clientHeight * .4) lg.scrollTop += de.getBoundingClientRect().top - y0;   // новото влиза над картата, а тя не мърда под пръста му
}
// Излезе нова версия на екрана: зареждаме я, щом той не пише, не качва и не чете лист. Черновата го чака.
let rt = 0; function renew() { clearTimeout(rt); if (out.some(o => !o.e) || upping() || rec || undone() || (sh.open && Date.now() - touched < 30e3) || (document.activeElement?.matches?.('input,textarea') && Date.now() - typed < 6e3)) { rt = setTimeout(renew, 1000); return; } keepDraft(); location.reload(); }
// След презареждане той е там, където беше.
const place = () => mem('jarvis-at', JSON.stringify([U.tab, U.sub, U.seg, U.tf]), sessionStorage);
function back2() { try { const [t, s, g, f] = JSON.parse(mem('jarvis-at', undefined, sessionStorage)) || []; if (TABS.some(x => x[0] === t)) Object.assign(U, { tab: t, sub: V[s] ? s : '', seg: g, tf: f }); } catch { /* нищо запазено */ } }

const get = i => S.tasks.find(t => t.id === i), ap = i => S.wait.find(a => a.id === i), dev = i => S.devices.find(d => d.id === i), kindOf = i => dev(i)?.kind || '', byKind = k => S.devices.find(d => d.kind === k), isWin = d => d?.os ? d.os.startsWith('win') : d?.kind === 'win';   // лаптопът може да е и Windows, и Mac: казва го самият той
const active = () => S.wait.find(a => a.id === U.dec) || S.wait.find(a => !a.later), runs = () => S.tasks.filter(t => t.s === 'run'), ag = i => S.bots.find(b => b.id === i) || { id: i, n: 'Бот', d: '', kind: 'pro', provider: 'claude', tier: 'normal', model: '' };
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const ago = t => { const m = Math.max(1, Math.round((Date.now() - S.skew - t) / 6e4)), d = Math.round(m / 1440); return m < 60 ? `${m} мин` : m < 1440 ? `${Math.round(m / 60)} ч` : d === 1 ? '1 ден' : `${d} дни`; };
const hm = t => new Date(t).toLocaleTimeString('bg', { hour: '2-digit', minute: '2-digit' }).replace(/ ч\.?$/, ''), dmy = t => new Date(t).toLocaleDateString('bg', { day: 'numeric', month: 'long', ...(new Date(t).getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) });
const dayN = t => Math.round((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 864e5), whenA = t => dayN(t) < 1 ? `преди ${ago(t)}` : dayN(t) === 1 ? `вчера в ${hm(t)}` : `на ${dmy(t)}`;
const dayT = t => dayN(t) < 1 ? 'Днес' : dayN(t) === 1 ? 'Вчера' : (s => s[0].toUpperCase() + s.slice(1))(new Date(t).toLocaleDateString('bg', { weekday: 'long', day: 'numeric', month: 'long' }));
const lost = t => t.s === 'run' && dev(t.m) && !dev(t.m).on, gated = t => S.limits?.gates?.find(g => g.p === t.l && (!g.scope || String(tmodel(t)).includes(g.scope)));
const doing = t => lost(t) ? `Няма връзка от ${ago(dev(t.m).seen)}` : S.hold && !['wait', 'done', 'off'].includes(t.s) ? 'Всичко е спряно' : t.s === 'queue' && dev(t.m) && !dev(t.m).on ? `Чака ${onD(dev(t.m).n)} да се включи` : t.lg;
const stT = { run: 'Работи', wait: 'Чака теб', queue: 'Чака ред', done: 'Готово', pause: 'На пауза', error: 'Спря с грешка', off: 'Прибрана' }, stH = t => `<span class="st ${t.s}">${t.q && t.s === 'done' ? 'Нищо ново' : t.s === 'queue' && gated(t) ? 'Чака лимита' : stT[t.s] || ''}</span>`;
// Точният модел: на задачата, после на бота, иначе този на нивото.
const mname = (p, m) => S.models.list.find(x => x.p === p && x.id === m)?.n || m || 'Избраният в Codex', mlabel = (p, m) => p === 'codex' && !m ? 'ChatGPT' : `${L[p]} ${mname(p, m)}`;
const tmodel = t => t.mdl || S.models.map[t.l + '.' + t.tier], bmodel = b => b.model || S.models.map[b.provider + '.' + b.tier];
export const onD = n => ({ 'Настолен': 'Настолния', 'Другият лаптоп': 'Другия лаптоп' })[n] || n;   // „на Настолния“, „Свържи Настолния“
const ph = (t, s, x = '') => `<header class="ph"><div><h2>${t}</h2><p>${s}</p></div>${x}</header>`, empty = (t, s, x = '') => `<div class="empty"><div class="j">${jarvis}</div><b>${t}</b><span>${s}</span>${x}</div>`;
const findB = `<button class="rb" data-a="find" aria-label="Търси навсякъде">${ic('find')}</button>`;
// Текстът от ботовете: само удебелено, заглавия, точки и връзки. Всичко друго се показва както е.
const inline = s => esc(s).replace(/```([^`\n]+)```/g, '$1').replace(/^```[^\n]*\n?/gm, '').replace(/`([^`\n]+)`/g, '$1').replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>').replace(/^#{1,4} (.+)$/gm, '<b>$1</b>').replace(/^(\s*)[-*] (?=\S)/gm, '$1• ');
const links = s => String(s ?? '').replace(/\[([^\]\n]+)\]\((https?:\/\/(?:[^\s()]|\([^\s()]*\))+)\)/g, (_, t, u) => t === u ? u : `${t}: ${u}`);
// Адресите се вадят, преди да се гледат знаците, и се връщат накрая: иначе тире след адрес става точка, а звездичките около него остават.
const md = s => { const l = []; return inline(links(s).replace(/[\uE000\uE001]/g, '').replace(/https?:\/\/[^\s<>"'„“”`]+/g, x => { let e = /[.,;:!?)\]*]+$/.exec(x)?.[0] || ''; const u = () => x.slice(0, x.length - e.length), n = c => u().split(c).length; while (e[0] === ')' && n('(') > n(')')) e = e.slice(1); return `\uE000${l.push(esc(u())) - 1}\uE001${e}`; })).replace(/\uE000(\d+)\uE001/g, (_, i) => `<a href="${l[i]}" target="_blank" rel="noopener noreferrer">${l[i]}</a>`); };
const plain = s => String(s ?? '').split(/^```[^`\n]*\n([\s\S]*?)^```[^\n]*$/m).map((x, i) => i % 2 ? x : links(x).replace(/```([^`\n]+)```/g, '$1').replace(/\*\*|^```.*$|^#{1,4} /gm, '').replace(/`([^`\n]+)`/g, '$1')).join('');   // между оградите е код: той се копира непипнат
// Дълъг текст се показва сгънат, но целият е там. Бутонът излиза само ако наистина има още.
const fold = (k, h, c = '') => `<div class="fold ${c} ${U.full.has(k) ? 'all' : ''}" data-k="fold ${esc(k)}">${h}</div><button class="undo" data-a="full" data-v="${esc(k)}" hidden>${U.full.has(k) ? 'Свий' : 'Покажи целия текст'}</button>`;
const folds = () => { for (const e of $$('.fold')) { const m = e.classList.contains('all') || e.scrollHeight > e.clientHeight + 6; e.classList.toggle('cut', m && !e.classList.contains('all')); e.nextElementSibling.hidden = !m; } };
function face(id, s = 72) {
  const i = Math.max(0, S.bots.findIndex(a => a.id === id)) + 1, t = S.tasks.find(t => t.a === id && t.s === 'run'), bg = C[t ? kindOf(t.m) : ag(id).kind] || C.pro;
  const head = ['<rect x="14" y="22" width="44" height="38" rx="6"/>', '<circle cx="36" cy="41" r="23"/>', '<path d="M14 60V38a22 22 0 0144 0v22z"/>', '<path d="M20 22h32l8 14-6 24H18l-6-24z"/>'][i % 4];
  const eyes = ['<circle cx="28" cy="40" r="4.5"/><circle cx="44" cy="40" r="4.5"/>', '<rect x="22" y="36" width="28" height="8" rx="4"/>', '<rect x="24" y="35" width="7" height="11" rx="2"/><rect x="41" y="35" width="7" height="11" rx="2"/>'][i % 3];
  const ant = ['<path d="M36 22V10"/><circle cx="36" cy="9" r="3"/>', '<path d="M24 23l-6-11M48 23l6-11"/>', '<path d="M27 18h18"/>', '<path d="M36 22V13h10"/>', '<path d="M10 36v12M62 36v12"/>'][i % 5];
  return `<svg width="${s}" height="${s}" viewBox="0 0 72 72" aria-hidden="true" style="flex:none"><rect width="72" height="72" rx="16" fill="${bg}"/><g fill="none" stroke="#150a24" stroke-width="4" stroke-linecap="round">${ant}</g><g fill="#fff">${head}</g><g fill="#150a24">${eyes}</g><path d="M30 52h12" stroke="#150a24" stroke-width="3" stroke-linecap="round"/></svg>`;
}
const av = m => `<span class="av">${esc(m.n[0].toUpperCase())}</span>`;

/* ---- рамка ---- */
let mood = '', moodT = 0;
function feel(m, ms) { mood = m; clearTimeout(moodT); if (ms) moodT = setTimeout(() => feel(S?.busy ? 'think' : ''), ms); $('#face').className = 'j ' + (S?.hold && !m ? 'sleep' : m); }
function shell() {
  const h = new Date().getHours(), n = S.wait.length, r = runs().length, x = S.tasks.filter(t => t.s === 'error').length, cnt = { chat: n, now: W().length };
  $('#hi').textContent = h < 5 || h > 17 ? 'Добър вечер, Семир' : h < 11 ? 'Добро утро, Семир' : 'Здравей, Семир';
  $('#sub').textContent = S.hold ? 'Всичко е спряно.' : [n && `${n} за решение`, r && `${r} ${r === 1 ? 'върви' : 'вървят'}`, W().length && `${W().length} без отговор`, x && `${x} ${x === 1 ? 'спря' : 'спряха'} с грешка`].filter(Boolean).slice(0, 2).join(', ') || 'Нищо не чака теб';
  const b = $('#hold'); put(b, ic(S.hold ? 'play' : 'pause')); b.setAttribute('aria-label', S.hold ? 'Пусни всичко' : 'Спри всичко');
  put($('#nav'), TABS.map(([k, t, i]) => `<button data-a="go" data-v="${k}" ${U.tab === k ? 'aria-current="page"' : ''}><span class="ni">${ic(i)}${cnt[k] ? `<span class="dot">${cnt[k]}</span>` : ''}</span>${t}</button>`).join(''));
  put($('#devs'), K.map(k => { const d = byKind(k), t = d && runs().find(t => t.m === d.id); return `<button class="${k} ${d?.on ? 'up' : ''}" data-k="${k}" data-a="${d ? 'device' : 'pair'}" data-v="${d ? d.id : k}"><i></i><span>${esc(d?.n || KN[k])}</span><small>${!d ? 'не е свързан' : !d.on ? 'няма връзка' : t ? t.p + '%' : 'свободен'}</small></button>`; }).join(''));
  $('#app').className = U.tab === 'chat' ? 'chat' : ''; $('#log').hidden = $('#compose').hidden = U.tab !== 'chat'; $('#view').hidden = U.tab === 'chat';
  document.title = n ? `(${n}) Jarvis` : 'Jarvis'; if (!mood) feel('');
}

/* ---- екип и компютри ---- */
function groups() { const m = S.mgrs.map(m => ({ m, k: S.bots.filter(b => b.mgr === m.id) })), g = {}; for (const b of S.bots) if (!S.mgrs.some(m => m.id === b.mgr)) (g[b.grp] ??= []).push(b); return [...m, ...Object.entries(g).map(([n, k]) => ({ n, k }))].filter(x => x.k.length); }
function node(b) {
  const t = S.tasks.find(t => t.a === b.id && t.s === 'run'), w = S.wait.find(w => w.a === b.id), q = S.tasks.find(t => t.a === b.id && /queue|pause|error/.test(t.s)), k = t ? kindOf(t.m) : b.kind;
  return `<button class="nd ${w ? 'w' : ''} ${U.fm && k !== U.fm ? 'dim' : ''} ${U.hl === b.id ? 'hl' : ''}" data-a="agent" data-v="${b.id}"><div ${t ? `style="--p:${t.p}"` : ''}>${face(b.id, 54)}</div>${esc(b.n)}<small>${t ? (lost(t) ? 'няма връзка' : t.p + '%') : w ? 'чака теб' : q ? stT[q.s].toLowerCase() : 'свободен'}</small></button>`;
}
function mapH() {
  const g = groups(), r = runs();
  return `<div class="map"><svg class="wires" data-own aria-hidden="true"></svg><button class="boss" data-a="go" data-v="chat"><div class="j">${jarvis}</div><div><b>Jarvis</b><span>${S.mgrs.length ? `${plural(S.mgrs.length, 'мениджър', 'мениджъри')}, ` : 'Управлява '}${plural(S.bots.length, 'бот', 'бота')}</span></div></button>
 <div class="grps" style="--g:${Math.min(4, g.length)}">${g.map(x => `<section class="grp ${x.k.some(b => r.some(t => t.a === b.id && !lost(t))) && !S.hold ? 'run' : ''}">${x.m ? `<button class="mg" data-a="mgr" data-v="${x.m.id}">${av(x.m)}<div><b>${esc(x.m.n)}</b><span>Мениджър</span></div>${ic('r')}</button>` : `<h3>${esc(x.n)}</h3>`}<div class="nodes" style="--n:${Math.min(4, Math.max(3, x.k.length))}">${x.k.map(node).join('')}</div></section>`).join('')}<button class="grp add" data-a="addmgr">${ic('up')}<div><b>Качи мениджър</b>Поема група ботове вместо теб</div></button><button class="grp add" data-a="addbot">${ic('plus')}<div><b>Нов бот</b>Със свои инструкции</div></button></div></div>
 <div class="leg" role="group" aria-label="Покажи само един компютър">${K.map(m => `<button class="${m}" data-a="fm" data-v="${m}" aria-pressed="${U.fm === m}">${KN[m]}</button>`).join('')}</div>
 ${r.length ? `<h3 class="cap" style="margin-top:30px">В момента</h3><div class="box">${r.map(t => `<button class="li" data-a="task" data-v="${t.id}">${face(t.a, 44)}<div><b>${esc(doing(t))}</b><span>${esc(t.t)}</span></div>${ic('r')}</button>`).join('')}</div>` : ''}`;
}
/* линиите се смятат от истинските места на картите */
function wires(){const m=$('#view .map');if(!m||U.tab!=='work')return;const o=m.getBoundingClientRect(),b=$('.boss',m).getBoundingClientRect(),g=[...m.querySelectorAll('section.grp')],q=g.map(e=>e.getBoundingClientRect()),wide=innerWidth>=760;
 const s=$('.wires',m),h=q.map((r,i)=>{const d=wide?(()=>{const x=b.left+b.width/2-o.left,y=b.bottom-o.top,X=r.left+r.width/2-o.left,Y=r.top-o.top,h=(q[0].top-b.bottom)/2;return `M${x} ${y}C${x} ${y+h} ${X} ${q[0].top-o.top-h} ${X} ${q[0].top-o.top}V${Y}`})():(()=>{const x=8,y=b.top+b.height/2-o.top,X=r.left-o.left,Y=r.top+30-o.top;return `M${b.left-o.left} ${y}H${x+14}Q${x} ${y} ${x} ${y+14}V${Y-12}Q${x} ${Y} ${X} ${Y}`})();return `<path d="${d}"/>${g[i].classList.contains('run')?`<path class="flow" d="${d}"/>`:''}`}).join('');if(s.h!==h)s.innerHTML=s.h=h}   // не през put(): там линиите стават обикновен HTML и не се рисуват
const projN = i => (i = i && S.projects.list.find(p => p.id === i)) ? `проект ${i.n}` : '';
const taskLi = t => `<button class="li" data-a="task" data-v="${t.id}"><div>${esc(t.t)}<span>${esc([t.c, t.s === 'done' ? ag(t.a).n : stT[t.s]].filter(Boolean).join(', '))}</span></div>${ic('r')}</button>`;
const machH = () => K.map(k => {
  const m = byKind(k), all = S.tasks.filter(t => m && t.m === m.id && t.s !== 'done'), [t, ...rr] = all.filter(t => t.s === 'run'), q = [...rr, ...all.filter(t => t.s !== 'run')];
  if (!m) return `<section class="mach ${k}" data-k="${k}"><button class="mt" data-a="pair" data-v="${k}"><div class="r"><span class="pill">${KN[k]}</span></div><h3>Не е свързан</h3>Докосни, за да го свържеш</button></section>`;
  return `<section class="mach ${k}" data-k="${k}">${t ? `<button class="mt" data-a="task" data-v="${t.id}"><div class="r"><span class="pill">${esc(m.n)}</span><span class="big">${t.p}%</span></div><h3>${esc(t.t)}</h3>${esc([ag(t.a).n, t.c].filter(Boolean).join(', '))}<div class="bar"><span style="width:${t.p}%"></span></div>${lost(t) ? `<p class="err" style="margin-top:8px">${esc(doing(t))}</p>` : ''}</button>` : `<button class="mt" data-a="device" data-v="${m.id}"><div class="r"><span class="pill">${esc(m.n)}</span></div><h3>${m.on ? 'Свободен' : 'Няма връзка'}</h3>${m.on ? 'Чака следващата задача' : m.seen ? `Последно на линия преди ${ago(m.seen)}` : 'Още не се е обаждал'}</button>`}${q.map(taskLi).join('')}</section>`;
}).join('');
const noDev = () => { const l = S.tasks.filter(t => !dev(t.m) && t.s !== 'done'); return l.length ? `<h3 class="cap">Без компютър</h3><div class="box">${l.map(taskLi).join('')}</div>` : ''; };
// Колоната до разговора на широк екран.
function workH() { const d = S.tasks.filter(t => t.s === 'done').slice(0, 8); return `<h2>Какво върви</h2>${machH()}${noDev()}${d.length ? `<h3 class="cap">Последно готови</h3><div class="box">${d.map(taskLi).join('')}</div>` : ''}`; }

/* ---- задачи ---- */
const TF = [['live', 'Активни', t => t.s !== 'done'], ['wait', 'Чакат теб', t => t.s === 'wait'], ['run', 'Вървят', t => t.s === 'run'], ['queue', 'На опашка', t => t.s === 'queue'], ['stop', 'Спрени', t => /pause|error/.test(t.s)], ['done', 'Готови'], ['off', 'Прибрани']];
const NONE = { live: ['Няма активни задачи', 'Кажи на Jarvis какво да се свърши и той ще избере кой бот и кой компютър.'], wait: ['Нищо не чака теб', 'Щом бот има въпрос, ще го видиш тук и в разговора.'], run: ['В момента нищо не върви', 'Дай задача и тя тръгва на първия свободен компютър.'], queue: ['Няма задачи на опашка', 'Всичко дадено вече е поето.'], stop: ['Няма спрени задачи', 'Нищо не е на пауза и нищо не е спряло с грешка.'], done: ['Още няма готови задачи', 'Тук остава всичко, което ботовете са свършили.'], off: ['Няма прибрани задачи', 'Прибраното не се трие и може да се върне оттук.'] };
const same2 = t => doing(t).replace(/\.$/, '').toLowerCase() === stT[t.s].toLowerCase();   // думата вече е на етикета, втори път само пълни екрана
const taskC = t => `<button class="tc ${kindOf(t.m)} s-${t.s}" data-a="task" data-v="${t.id}"><div class="tch">${face(t.a, 42)}<div><b>${esc(t.t)}</b><span>${esc([t.c, ag(t.a).n].filter(Boolean).join(' · '))}</span></div>${stH(t)}</div>${!/done|off/.test(t.s) ? `${same2(t) ? '' : `<div class="tcl">${esc(doing(t))}</div>`}<div class="bar"><span style="width:${t.p}%"></span></div>` : t.sum ? `<div class="tcl">${esc(plain(t.sum))}</div>` : ''}<div class="tcf"><span class="tag dev">${esc(dev(t.m)?.n || 'Без компютър')}</span><span class="tag">${esc(mlabel(t.l, tmodel(t)))}</span>${!/done|off/.test(t.s) ? `<b class="pct">${t.p}%</b>` : t.fin ? `<span class="mut">${whenA(t.fin)}</span>` : ''}</div></button>`;
// Готовите и прибраните се четат от сървъра по 30. Най-новите готови идват и сами със състоянието.
const PG = { done: { l: [], more: null, busy: false }, off: { l: [], more: null, busy: false } };
async function page(f, next) {
  const p = PG[f]; if (p.busy) return; p.busy = true; const last = next && p.l.at(-1);
  try { const r = await api(`done?f=${f}${last ? `&before=${last.fin}:${encodeURIComponent(last.id)}` : ''}`); p.l = last ? [...p.l, ...r] : r; p.more = r.length >= 30; p.err = ''; } catch (e) { p.err = e.message; } p.busy = false; if (U.tab === 'work') render();
}
const doneL = () => { const now = S.tasks.filter(t => t.s === 'done'), m = new Map([...PG.done.l, ...now].map(t => [t.id, t])); for (const t of S.tasks) if (t.s !== 'done') m.delete(t.id); return [...m.values()].sort((a, b) => b.fin - a.fin); };
const offL = () => PG.off.l.filter(t => !get(t.id));
let doneN = -1; function seenDone() { const n = S.done; if (doneN >= 0 && n !== doneN) for (const t of S.tasks) if (t.s === 'done' && Date.now() - S.skew - t.fin < 6e4) TC.delete(t.id); doneN = n; }
function tasksH() {
  const F = TF.filter(x => x[0] !== 'off' || offL().length || U.tf === 'off'), f = F.find(x => x[0] === U.tf) || F[0], k = f[0], p = PG[k], ord = { wait: 0, run: 1, error: 2, queue: 3, pause: 4 };
  const l = k === 'done' ? doneL() : k === 'off' ? offL() : S.tasks.filter(f[2]).sort((a, b) => ord[a.s] - ord[b.s] || b.made - a.made);
  return `<div class="fbar" role="group" aria-label="Кои задачи">${F.map(([k, t, fn]) => { const n = fn ? S.tasks.filter(fn).length : 0; return `<button data-a="tf" data-v="${k}" aria-pressed="${f[0] === k}">${t}${n ? `<em>${n}</em>` : ''}</button>`; }).join('')}</div>${l.length ? `<div class="tcs">${l.map(taskC).join('')}</div>` : p?.busy ? '<p class="mut wait1">Зареждам…</p>' : empty(...NONE[k], /done|off/.test(k) ? '' : '<button class="b y sm" data-a="tell" data-v="">Дай задача</button>')}
 ${p?.err ? `<p class="err" role="alert">${esc(p.err)}</p>` : ''}${p && (p.more || p.err) ? `<button class="b cta" data-a="pagen" data-v="${k}">${p.busy ? 'Зареждам…' : p.err ? 'Опитай пак' : 'Покажи по-стари'}</button>` : ''}`;
}
function tabH() {
  const r = runs().length, w = S.tasks.filter(t => t.s === 'wait').length;
  return `<div class="pg wide">${ph('Задачи', `${r ? `${r} ${r === 1 ? 'върви' : 'вървят'} сега` : 'В момента нищо не върви'}${w ? `, ${w} ${w === 1 ? 'чака' : 'чакат'} теб` : ''}.`, `<div class="phb">${findB}<button class="b y" data-a="tell" data-v="">${ic('plus')}Дай задача</button></div>`)}<div class="seg" role="group" aria-label="Изглед">${[['tasks', 'Задачи'], ['map', 'Екип'], ['list', 'Компютри']].map(([k, t]) => `<button data-a="seg" data-v="${k}" aria-pressed="${U.seg === k}">${t}</button>`).join('')}</div><div data-k="seg ${U.seg}">${U.seg === 'map' ? mapH() : U.seg === 'list' ? `<div class="machs">${machH()}</div>${noDev()}` : tasksH()}</div></div>`;
}

/* ---- поглед ---- */
const W = () => (S?.chats || []).filter(c => c.w).sort((a, b) => a.w - b.w);
const ferr = e => e === 'NOACCESS' ? 'Трябва разрешение на компютъра' : e === 'ENC' ? 'Тази версия на Viber шифрова историята си. Включи „Известия от Windows“.' : e;
const chatLi = c => `<button class="li" data-a="chatv" data-v="${c.id}">${`<span class="av2">${esc((c.n.match(/[\p{L}\p{N}]/u)?.[0] || '?').toUpperCase())}</span>`}<div><b>${esc(c.n)}</b><span class="one">${esc(c.x || 'Още няма съобщения')}</span></div>${c.w ? `<em class="wt">${ago(c.w)}</em>` : ic('r')}</button>`;
function clients() {
  const m = new Map(), g = n => { const k = n.toLowerCase(); if (!m.has(k)) m.set(k, { n, run: 0, wait: 0, chat: 0, done: 0, at: 0 }); return m.get(k); };
  for (const t of S.tasks) if (t.c) { const x = g(t.c); if (t.s === 'done') x.done++; else if (t.s === 'wait') x.wait++; else x.run++; x.at = Math.max(x.at, t.fin || t.made); }
  for (const c of S.chats) if (c.on && c.c) { const x = g(c.c); if (c.w) x.chat++; x.at = Math.max(x.at, c.at); }
  return [...m.values()].sort((a, b) => (b.wait + b.chat) - (a.wait + a.chat) || b.run - a.run || b.at - a.at);
}
const clientS = x => [x.wait && `${x.wait} за решение`, x.chat && `${x.chat} без отговор`, x.run && `${x.run} в работа`].filter(Boolean).join(', ') || (x.done ? plural(x.done, 'готова', 'готови') : 'Спокойно');
// Копчето казва какво ще стане и само „да“ решава.
const ASK = { publish: 'Да публикувам ли?', budget: 'Да сменя ли бюджета?', send: 'Да изпратя ли?' }, askT = a => a.tool ? ASK[a.kind] || 'Да го направя ли? Може да струва пари.' : a.h;
const decLi = a => `<button class="li" data-a="show" data-v="${a.id}">${face(a.a, 44)}<div><b>${esc(askT(a))}</b><span>${esc([a.tool ? a.h : '', a.c, ag(a.a).n, a.later && 'отложено'].filter(Boolean).join(', '))}</span></div>${ic('r')}</button>`;
function nowH() {
  const bad = S.tasks.filter(t => t.s === 'error'), w = W(), t0 = new Date(Date.now() - S.skew), d0 = new Date(t0).setHours(0, 0, 0, 0), done = S.tasks.filter(t => t.s === 'done' && t.fin >= d0), cl = clients(), n = S.wait.length + w.length + bad.length + (S.health?.length || 0), r = runs().length, day = t0.toLocaleDateString('bg', { weekday: 'long', day: 'numeric', month: 'long' });
  const kpi = (v, t, a, x, hot) => `<button class="kpi ${hot && v ? 'hot' : ''}" data-a="${a}" data-v="${x}"><b>${v}</b><span>${t}</span></button>`;
  return `<div class="pg"><div class="phf">${ph(n ? `${plural(n, 'нещо чака', 'неща чакат')} теб` : S.devices.length ? 'Всичко е под контрол' : 'Да започваме', day[0].toUpperCase() + day.slice(1))}${findB}</div>
 <div class="kpis">${kpi(S.wait.length, 'за решение', S.wait.length ? 'show' : 'go', (active() || S.wait[0])?.id || 'chat', 1)}${kpi(w.length, 'без отговор', 'sub', 'chats')}${kpi(r, r === 1 ? 'върви сега' : 'вървят сега', 'tf', 'run')}${kpi(S.done, S.done === 1 ? 'готова днес' : 'готови днес', 'tf', 'done')}</div>
 ${part(blocks.top)}
 ${S.wait.length ? `<h3 class="cap">Решения</h3><div class="box">${S.wait.map(decLi).join('')}</div>` : ''}
 ${w.length ? `<h3 class="cap">Чакат отговор</h3><div class="box">${w.slice(0, 8).map(chatLi).join('')}${w.length > 8 ? `<button class="li" data-a="sub" data-v="chats"><div>Още ${w.length - 8}</div>${ic('r')}</button>` : ''}</div>` : ''}
 ${bad.length ? `<h3 class="cap">Спрели с грешка</h3><div class="box">${bad.map(t => `<button class="li" data-a="task" data-v="${t.id}"><div><b>${esc(t.t)}</b><span class="err">${esc(t.lg)}</span></div>${ic('r')}</button>`).join('')}</div>` : ''}
 ${S.devices.length && !S.chats.some(c => c.on) ? `<button class="grp add" style="width:100%;margin:18px 0 0" data-a="sub" data-v="chats">${ic('msg')}<div><b>Свържи чатовете</b>За да виждаш тук кой чака отговор</div></button>` : ''}
 ${S.devices.length ? `<h3 class="cap">Компютрите сега</h3><div class="mini box">${K.map(k => { const m = byKind(k), t = m && runs().find(t => t.m === m.id); return `<button class="li ${k}" data-k="${k}" ${t ? `data-a="task" data-v="${t.id}"` : m ? `data-a="device" data-v="${m.id}"` : `data-a="pair" data-v="${k}"`}><div><b>${t ? esc(t.t) : !m ? 'Не е свързан' : m.on ? 'Свободен' : 'Няма връзка'}</b><span>${esc(m?.n || KN[k])}${t ? ', ' + esc(lost(t) ? 'няма връзка' : t.lg) : m && !m.on && m.seen ? `, от ${ago(m.seen)}` : ''}</span></div>${t ? `<b class="big">${t.p}%</b>` : ic('r')}</button>`; }).join('')}</div>` : ''}
 ${cl.length ? `<h3 class="cap">По клиенти</h3><div class="cls">${cl.slice(0, 12).map(x => `<button data-a="client" data-v="${esc(x.n)}" class="${x.wait + x.chat ? 'hot' : ''}"><b>${esc(x.n)}</b><span>${clientS(x)}</span></button>`).join('')}</div>` : ''}
 ${part(blocks.next)}
 ${done.length ? `<h3 class="cap">Готово днес</h3><div class="box">${done.slice(0, 8).map(taskLi).join('')}${S.done > 8 ? `<button class="li" data-a="tf" data-v="done"><div>Виж всички ${S.done}</div>${ic('r')}</button>` : ''}</div>` : ''}</div>`;
}
const row = (k, i, t, s) => `<button class="li" data-a="sub" data-v="${k}">${ic(i)}<div><b>${t}</b><span>${s}</span></div>${ic('r')}</button>`;
const head = (t, s) => `<button class="back" data-a="sub" data-v="">${ic('l')}Назад</button>${ph(t, s)}`;
const cta = (t, a, v = '') => `<button class="b cta" data-a="${a}" data-v="${v}">${t}</button>`;
const sw = (a, v, t, o, x = '') => `<div class="li"><div>${esc(t)}${x}</div><button class="sw" role="switch" aria-checked="${!!o}" aria-label="${esc(t)}" data-a="${a}" data-v="${v}"></button></div>`;
const num = n => n >= 1e6 ? (n / 1e6).toFixed(1).replace('.', ',') + ' млн.' : n >= 1e3 ? Math.round(n / 1e3) + ' хил.' : String(n);
const kb = n => n >= 1e6 ? (n / 1e6).toFixed(1).replace('.', ',').replace(',0', '') + ' MB' : Math.max(1, Math.round((n || 0) / 1e3)) + ' KB';

/* ---- файлове от ботовете ---- */
const fu = (f, dl) => '/api/file/' + encodeURIComponent(f.id) + (dl ? '?dl' : ''), dlB = (f, c = 'dl') => `<a class="${c}" href="${fu(f, 1)}" download="${esc(f.name)}" aria-label="Свали ${esc(f.name)}">${ic('dl')}</a>`;
function filesH(l) {
  if (!l?.length) return ''; const im = l.filter(f => /^(image|video)/.test(f.mime)), pg = l.find(f => /^text\/html/.test(f.mime)), ot = l.filter(f => !im.includes(f));
  return (im.length ? `<div class="shots">${im.map(f => `<figure data-k="${esc(f.id)}">${f.mime.startsWith('image') ? `<a href="${fu(f)}" target="_blank" rel="noopener"><img src="${fu(f)}" alt="${esc(f.name)}" loading="lazy"></a>` : `<video src="${fu(f)}" controls playsinline preload="metadata" aria-label="${esc(f.name)}"></video>`}${dlB(f)}</figure>`).join('')}</div>` : '')
    + (pg ? `<iframe class="page" sandbox src="${fu(pg)}" title="${esc(pg.name)}" loading="lazy"></iframe>` : '') + ot.map(f => `<div class="fl" data-k="${esc(f.id)}"><a class="flink" href="${fu(f)}" target="_blank" rel="noopener">${ic('file')}<span>${esc(f.name)}${f.size ? `<small>${kb(f.size)}</small>` : ''}</span></a>${dlB(f, 'flink dl2')}</div>`).join('');
}
// От файл с едно и също име се показва най-новият, старите са отдолу.
function versH(l, k) { const seen = new Set(), neu = l.filter(f => !seen.has(f.name) && seen.add(f.name)), old = l.filter(f => !neu.includes(f)); return filesH(neu) + (old.length ? `<details data-k="old ${k}"><summary>По-стари версии (${old.length})</summary>${old.map(f => `<div class="fl"><a class="flink" href="${fu(f)}" target="_blank" rel="noopener">${ic('file')}<span>${esc(f.name)}<small>${whenA(f.at)}</small></span></a>${dlB(f, 'flink dl2')}</div>`).join('')}</details>` : ''); }
// Снимка, която вече я няма на сървъра, го казва с думи, вместо да остане празна.
document.addEventListener('error', e => { const x = e.target; if (/^(IMG|VIDEO)$/.test(x.tagName) && x.closest('.shots,.tray')) x.closest('figure,.tf')?.classList.add('gone'); }, true);

/* ---- решения ---- */
const NAMES = { page: 'Страница', page_id: 'Страница', to: 'До', recipient: 'До', recipients: 'До', cc: 'Копие до', subject: 'Тема', text: 'Текст', message: 'Текст', body: 'Текст', caption: 'Текст', content: 'Текст', name: 'Име', title: 'Име', budget: 'Бюджет', daily_budget: 'Бюджет', lifetime_budget: 'Бюджет', url: 'Адрес', link: 'Адрес', date: 'Кога', time: 'Кога', start: 'Кога', start_time: 'Кога', status: 'Състояние', command: 'Команда', cwd: 'В папка', files: 'Съдържание', description: 'Описание от бота' };
const DAY = { daily_budget: ' на ден', lifetime_budget: ' за целия срок' }, SAYS = { ACTIVE: 'включено', PAUSED: 'на пауза', draft: 'чернова', published: 'публикувано' }, MONEY = /budget|bid|spend|amount|price/i;
// Всяко поле от действието е тук, точно както ще се изпрати. Двусмислено име носи и истинското си.
function factsH(a) {
  let o; try { o = JSON.parse(a.body); } catch { /* не е списък с полета */ } if (!o || typeof o !== 'object') return `<div class="quote code">${fold('b' + a.id, esc(a.body))}</div>`;
  const cmd = /^(Bash|PowerShell|Monitor)$/.test(a.tool) && typeof o.command === 'string', rows = [], add = (k, v, up) => rows.push([k, v, up]);
  for (const [k, v] of Object.entries(o)) { if (cmd && k === 'command') continue; if (v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length) for (const [x, y] of Object.entries(v)) add(x, y, k); else add(k, v); }
  const lab = ([k, , up]) => (NAMES[k] || k) + (DAY[k] || '') + (up ? `, ${NAMES[up] || up}` : ''), ls = rows.map(lab); let coin = false;
  const say = v => v === '' || v === null || (typeof v === 'object' && !Object.keys(v).length) ? '<i>празно</i>' : v === true ? 'да' : v === false ? 'не' : Array.isArray(v) && v.every(x => x === null || typeof x !== 'object') ? esc(v.join('\n')) : typeof v === 'object' ? `<code>${esc(JSON.stringify(v, null, 2))}</code>` : esc(v) + (SAYS[v] || atT(v) ? ` <span class="mut">(${SAYS[v] || atT(v)})</span>` : '');
  return `${cmd ? `<div><p class="mut sm" style="margin-bottom:6px">${esc(a.h)}</p><div class="cmd">${fold('c' + a.id, esc(o.command))}</div></div>` : ''}${rows.length ? `<dl class="facts">${rows.map((r, i) => { const c = !coin && MONEY.test(r[0]) && /\d/.test(JSON.stringify(r[1])) && (coin = true); return `<div data-k="${i}"><dt>${esc(ls[i])}${NAMES[r[0]] && ls.indexOf(ls[i]) !== ls.lastIndexOf(ls[i]) ? ` <small>${esc(r[0])}</small>` : ''}</dt><dd>${fold('v' + a.id + i, say(r[1]))}${c ? '<small>Точно както се изпраща. Някои системи смятат в стотинки.</small>' : ''}</dd></div>`; }).join('')}</dl>` : ''}<details class="ex" data-k="ex${a.id}"><summary>Точните данни</summary><div class="quote code">${esc(JSON.stringify(o, null, 2))}</div></details>`;
}
const atT = v => { const d = /^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(v) && +new Date(v); return d ? `${dmy(d)}, ${hm(d)} при теб` : ''; };
const toolN = t => { const m = /^mcp__(.+?)__(.+)$/.exec(t); return m ? `${m[1].replace(/_/g, ' ')}, ${m[2]}` : t; };
// Едно и също показване за отвореното решение и за старите в картата на задачата.
// Отговорът до човек от чат се показва точно както ще се прати: без знаците, с които ботът подчертава.
const bodyH = a => a.tool ? `${/^(Bash|PowerShell|Monitor)$/.test(a.tool) ? '' : `<p class="mut sm">Действие: ${esc(toolN(a.tool))}</p>`}${factsH(a)}` : a.body ? `<div class="quote">${fold('b' + a.id, a.to ? esc(plain(a.body)) : a.safe ? inline(a.body) : md(a.body))}</div>` : '';
const viaWa = to => to.src === 'wa' && to.ph && !to.grp;   // има номер и за Viber, но отговорът там не минава през WhatsApp
function decH(a) {
  const p = U.pick[a.id], rest = S.wait.length - 1, t = get(a.task);
  return `<div class="dec"><div class="from">${face(a.a, 46)}<div><b>${esc(ag(a.a).n)}</b><span class="mut">${esc([a.c, t && t.t !== askT(a) && t.t].filter(Boolean).join(', '))}</span></div>${rest ? `<button class="nx" data-a="nextd" data-v="${a.id}">Още ${rest}${ic('r')}</button>` : ''}</div><h2>${esc(askT(a))}</h2><div class="dw">${bodyH(a)}${a.tool ? '<p class="mut sm">Твоето „да“ важи веднъж и само за точно това.</p>' : ''}${filesH(a.files)}${a.opts.length ? `<div class="ang" role="group" aria-label="Варианти">${a.opts.map((o, i) => `<button data-a="ang" data-v="${a.id}.${i}" aria-pressed="${p === i}"><b>${esc(o.t)}</b>${o.d ? `<span>${esc(o.d)}</span>` : ''}</button>`).join('')}</div>` : ''}
 ${U.mode === a.id ? '' : `<div class="acts"><button class="b y" data-a="${a.to ? 'sendto' : 'yes'}" data-v="${a.id}">${a.to ? (viaWa(a.to) ? 'Отвори в WhatsApp' : 'Копирай текста') : a.tool ? 'Да, направи го' : a.opts.length ? 'Избирам това' : 'Одобри'}</button><button class="b" data-a="${a.tool ? 'nope' : 'fix'}" data-v="${a.id}">${a.tool ? 'Не' : 'Поправи'}</button></div><div class="more"><button data-a="later" data-v="${a.id}">Не сега</button>${a.tool ? '' : `<button data-a="nope" data-v="${a.id}">Откажи</button>`}${a.hard || a.to || a.patch ? '' : `<button data-a="rule1" data-v="${a.id}">За това не ме питай</button>`}</div>`}</div></div>`;
}

/* ---- съобщения ---- */
const STALL = { none: ['Ще отговоря, щом свържеш компютър.', ['sub', 'dev', 'Свържи компютър']], off: ['Ще отговоря, щом някой компютър се включи.'], bare: ['Ще отговоря, щом на някой компютър има Claude или ChatGPT.', ['sub', 'dev', 'Виж компютрите']], limit: ['Чака лимита.'] };
function noteH() { const [t, b] = STALL[S.stall] || []; const g = S.stall === 'limit' && S.limits.gates.filter(g => !g.scope).sort((a, b) => a.until - b.until)[0]; return t ? `<p class="nt">${t}${g ? ` Връща се ${esc(g.say)}.` : ''}${b ? ` <button data-a="${b[0]}" data-v="${b[1]}">${b[2]}</button>` : ''}</p>` : ''; }
const FWD = /^\[препратено от друг човек\]\s*/;   // така идва от Telegram чужд текст
function msgH(m, last, note) {
  if (m.k === 'decided') return `<button class="done ${m.how === 'approved' ? '' : 'no'}" ${m.task ? `data-a="task" data-v="${m.task}"` : ''}><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${m.how === 'approved' ? I.rules : I.x}"/></svg><div>${esc(m.t)}<span>${esc(m.label.replace(/: Семир го изпраща сам\.?$/, '. Изпращаш го ти.'))}</span></div></button>`;
  const fw = m.w === 's' && FWD.test(m.t), say = fw ? m.t.replace(FWD, '') : m.t; let x = say ? `<div class="bub">${m.safe || fw ? inline(say) : md(say)}</div>` : ''; if (fw) x += '<p class="nt">Препратено от друг човек</p>'; const o = l => `<div class="opts">${l.map(([a, v, t]) => `<button class="b" data-a="${a}" data-v="${esc(v)}">${esc(t)}</button>`).join('')}</div>`;
  if (m.w === 's' && m.files?.length) x += `<div class="mine">${m.files.map(f => /^image/.test(f.mime) ? `<figure class="tf" data-k="${esc(f.id)}"><a href="${fu(f)}" target="_blank" rel="noopener"><img src="${fu(f)}" alt="${esc(f.name)}" loading="lazy"></a></figure>` : `<a class="flink" href="${fu(f)}" target="_blank" rel="noopener">${ic('file')}<span>${esc(f.name)}</span></a>`).join('')}</div>`;
  if (note) x += noteH();
  if (m.k === 'waiters' && last && W().length) x += `<div class="box" style="margin:8px 0 0">${W().slice(0, 8).map(chatLi).join('')}</div>`;
  if (m.k === 'status' && last) x += `<div class="mini" style="margin-top:8px">${S.devices.map(d => { const t = runs().find(t => t.m === d.id); return `<button class="li ${d.kind}" data-k="${d.id}" ${t ? `data-a="task" data-v="${t.id}"` : `data-a="device" data-v="${d.id}"`}><div>${t ? esc(t.t) : d.on ? 'Свободен' : 'Няма връзка'}<span>${esc(d.n)}</span></div>${t ? `<b class="big">${t.p}%</b>` : ''}</button>`; }).join('')}</div>`;
  if (m.k === 'made') for (const id of m.tasks || []) { const t = get(id); if (!t) continue; const g = S.mgrs.find(g => g.id === ag(t.a).mgr), i = '<i></i>'; x += `<button class="path" data-a="task" data-v="${t.id}" aria-label="Отвори задачата ${esc(t.t)}"><span><span style="width:44px;height:44px">${jarvis}</span>Jarvis</span>${i}${g ? `<span>${av(g)}${esc(g.n)}</span>${i}` : ''}<span>${face(t.a, 44)}${esc(ag(t.a).n)}</span>${i}<span class="${kindOf(t.m)}"><span class="pc">${ic('work')}</span>${esc(dev(t.m)?.n || 'Без компютър')}</span></button>`; }
  if (m.k === 'task') x += `<div class="mt8">${filesH(m.files)}<div class="ml"><button data-a="task" data-v="${m.task}">Виж задачата</button>${get(m.task)?.s === 'done' && !get(m.task).ch ? `<button data-a="change" data-v="${m.task}">Искам промяна</button>` : ''}</div></div>`;
  if (m.k === 'late' && S.late && last) x += o(m.retry ? [['late', 'go', 'Опитай пак'], ['late', '', 'Остави го']] : [['late', 'go', 'Да, сега'], ['late', '', 'Не е нужно']]);
  x += part(() => blocks.msg(m, last) || '');
  if (m.opts?.length && last) x += o(m.opts.map(t => ['opt', t, t]));
  return x;
}
// Прати го той, но още не е стигнало до сървъра.
const outH = o => `${o.t ? `<div class="bub">${esc(o.t)}</div>` : ''}${o.f.length ? `<div class="mine">${o.f.map(f => `<span class="flink">${ic('file')}<span>${esc(f.name)}</span></span>`).join('')}</div>` : ''}${o.e ? `<p class="nt err" role="alert">${esc(o.e)}</p><div class="ml"><button data-a="resend" data-v="${o.n}">Прати пак</button><button data-a="unsend" data-v="${o.n}">Върни го в полето</button></div>` : ''}`;
const cache = new Map();
function chat() {
  const c = $('#chat'), a = active(), l = [], open = S.stall ? M.findLast(m => m.w === 's' && m.open)?.id : 0; let d = '';
  if (more) l.push(['older', '', () => `<button class="undo" data-a="older">${U.old ? 'Зареждам…' : 'По-стари съобщения'}</button>`, 'dy']);
  // Въпрос с копчета си ги пази, докато той не отговори, дори под него да дойде друга новина.
  const his = M.findLastIndex(m => m.w === 's'), ask = M.findLastIndex(m => m.opts?.length || m.k === 'late');
  M.forEach((m, i) => { const t = dayT(m.at); if (t !== d) l.push(['day' + (d = t), '', () => esc(t), 'dy']); l.push([m.id, m.w, () => msgH(m, (i === ask && i > his) || (!S.busy && i === M.length - 1), m.id === open)]); });
  if (!M.length && !a && !out.length) l.push(['hello', 'j', () => `<div class="bub">Здравей, аз съм Jarvis. Кажи ми с твои думи какво трябва да се свърши, а аз ще избера кой бот и кой компютър да го направи.</div>${S.devices.length ? '' : '<div class="opts"><button class="b" data-a="sub" data-v="dev">Първо свържи компютър</button></div>'}`]);
  for (const o of out) l.push(['out' + o.n, 's', () => outH(o)]);
  // Отговорът на Jarvis излиза над картата, а тя остава най-долу.
  if (S.busy || out.some(o => !o.e) || (S.queued && !S.stall && !S.late)) l.push(['typing', 'j', () => '<div class="bub typing" role="img" aria-label="Jarvis мисли"><i></i><i></i><i></i></div>']);
  if (a) l.push(['d' + a.id, 'j', () => decH(a), 'w']);
  const ids = new Set(l.map(x => x[0])); for (const [i, e] of cache) if (!ids.has(i)) { e.el.remove(); cache.delete(i); }
  let p = c.firstChild; for (const [i, w, f, k] of l) { let e = cache.get(i); if (!e) { e = { el: document.createElement('div'), at: Date.now() }; e.el.className = `m ${w} ${k || ''}`; cache.set(i, e); } put(e.el, f()); if (e.el === p) p = p.nextSibling; else c.insertBefore(e.el, p); }
}
async function older() {
  if (U.old || !more) return; const b = M[0]?.id; if (!b) return; U.old = true; chat();
  try { const r = await api('msgs?before=' + b), l = $('#log'), h = l.scrollHeight, y = l.scrollTop; U.old = false; if (M[0]?.id !== b) return chat(); M = [...r, ...M]; more = r.length >= 40; chat(); folds(); l.scrollTop = y + l.scrollHeight - h; } catch (e) { U.old = false; chat(); toast(e.message); }
}

/* ---- писане и файлове ---- */
let out = [], outN = 0, tx = {}, fn = 0, going = 0; const FS = {};   // tx и FS: текст и файлове по ключ. '' е разговорът, номер на решение е бележка към него, 'change:…' е лист.
const key = () => U.mode || '', files = k => (FS[k] || []).filter(x => x.id).map(x => x.id), upping = () => Object.values(FS).some(l => l.some(x => !x.id && !x.e));
const fileT = x => `<div class="tf ${x.e ? 'bad' : ''}" data-k="${x.n}">${x.th || (x.id && /^image/.test(x.mime)) ? `<img src="${x.th || fu(x)}" alt="">` : `<span class="fi2">${ic('file')}</span>`}<div><b>${esc(x.name)}</b>${x.e ? (x.no ? '<span class="err">Не го приемам</span>' : `<button data-a="refile" data-v="${x.n}">Опитай пак</button>`) : `<span>${x.id ? kb(x.size) : x.p ? Math.round(x.p * 100) + '%' : 'Чака'}</span>`}${x.id || x.e ? '' : `<i style="width:${Math.round(x.p * 100)}%"></i>`}</div><button class="tx" data-a="unfile" data-v="${x.n}" aria-label="Махни ${esc(x.name)}">${ic('x')}</button></div>`;
const trayIn = k => (FS[k] || []).map(fileT).join('');
const trayH = k => `<div class="fld"><div class="tray" data-tray="${esc(k)}" data-own>${trayIn(k)}</div><button class="b sm clipb" data-a="clip" data-v="${esc(k)}">${ic('clip')}Добави файл или снимка</button></div>`;
function tray(k) { if (k === key()) { const t = $('#tray'), n = !!FS[k]?.length; put(t, trayIn(k)); if (t.hidden === n) { const e = atEnd(); t.hidden = !n; if (e) down(); } able(); } for (const e of $$('#sheet .tray')) if (e.dataset.tray === k) put(e, trayIn(k)); }
const findF = n => { for (const [k, l] of Object.entries(FS)) { const x = l.find(x => x.n === +n); if (x) return [k, x, l]; } return []; };
// Малка снимка за полето: рисува се на място, без да чака качването. Непознат вид остава с икона.
async function thumb(k, x) { if (!/^image\//.test(x.mime)) return; try { const b = await createImageBitmap(x.file), s = 112 / Math.min(b.width, b.height), c = document.createElement('canvas'); c.width = c.height = 112; c.getContext('2d').drawImage(b, (112 - b.width * s) / 2, (112 - b.height * s) / 2, b.width * s, b.height * s); x.th = c.toDataURL('image/jpeg', .8); b.close(); tray(k); } catch { /* икона */ } }
function addF(k, list) {
  const l = FS[k] ??= []; let no = '';
  for (const f of list) { if (l.length >= 10) { no = 'Най-много 10 файла наведнъж.'; break; } if (f.size > 60e6) { no = `„${f.name}“ е над 60 MB. Сложи го в Drive и ми дай връзката.`; continue; } if (!f.size) { no = `„${f.name}“ е празен.`; continue; } const x = { n: ++fn, name: f.name || 'Файл', size: f.size, mime: f.type || '', file: f, p: 0 }; l.push(x); thumb(k, x); }
  if (no) toast(no); tray(k); pump();
}
// По два наведнъж, за да върви и на мобилна връзка.
function pump() {
  if (going >= 2) return; for (const [k, l] of Object.entries(FS)) for (const x of l) if (!x.id && !x.e && !x.job) {
    going++; x.job = upload(x.file, { progress: p => { x.p = Math.min(p, .99); tray(k); } });
    x.job.then(r => { Object.assign(x, r); x.file = null; }, e => { x.e = e.message || 'Не се качи.'; x.no = e.no; if (l.includes(x)) toast(`„${x.name}“: ${x.e}`); }).finally(() => { going--; x.job = null; tray(k); keepDraft(); pump(); }); if (going >= 2) return;
  }
}
// Изчаква качването. Не се ли качи нещо, казва кое, вместо да прати без него.
async function ready(k) { while ((FS[k] || []).some(x => !x.id && !x.e)) await new Promise(r => setTimeout(r, 150)); if ((FS[k] || []).some(x => x.e)) { fail('Един файл не се качи. Опитай пак или го махни.'); return false; } return true; }
const able = () => { const e = $('#say').value.trim() || FS[key()]?.length; $('#mic').hidden = !SR || (!!e && !rec); $('#send').hidden = !!SR && !e; };
const grow = () => { const e = $('#say'); e.style.height = ''; const h = e.scrollHeight + 3; if (e.value) e.style.height = Math.min(150, Math.max(54, h)) + 'px'; e.style.overflowY = h > 150 ? 'auto' : 'hidden'; able(); };
const NONET = 'Няма връзка. Ще го пратя сам, щом се върне.';
let dt = 0; const later1 = () => { clearTimeout(dt); dt = setTimeout(keepDraft, 300); };
function keepDraft() {
  clearTimeout(dt); if (!S) return; tx[key()] = $('#say').value; const f = {}, t = {}; for (const [k, l] of Object.entries(FS)) { const q = l.filter(x => x.id).map(({ id, name, mime, size }) => ({ id, name, mime, size })); if (q.length) f[k] = q; } for (const k in tx) if (tx[k]) t[k] = tx[k];
  mem('jarvis-draft', Object.keys(f).length + Object.keys(t).length + out.length ? JSON.stringify({ at: Date.now(), m: U.mode, t, f, o: out.map(({ k, t, f, at, go, net }) => ({ k, t, f, at, go, net })) }) : null);
}
// Файл, който не е пратен до два дни, се маха от сървъра, затова и черновата живее толкова.
function backDraft() {
  let d; try { d = JSON.parse(mem('jarvis-draft')); } catch { /* няма чернова */ } if (!d || Date.now() - d.at > 1.7e8) return;
  tx = d.t || {}; U.mode = d.m || null; for (const k in d.f) FS[k] = d.f[k].map(x => ({ ...x, n: ++fn })); out = (d.o || []).map(o => ({ ...o, n: ++outN, e: o.net ? NONET : 'Не съм сигурен, че стигна до мен.' })); $('#say').value = tx[key()] || '';
}
// Бележка към решение се пише в същото поле, а недописаното съобщение чака отделно.
function setMode(id) { tx[key()] = $('#say').value; U.mode = id || null; U.learn = false; $('#say').value = tx[key()] || ''; put($('#tray'), ''); chips(); tray(key()); $('#tray').hidden = !FS[key()]?.length; grow(); later1(); if (S) chat(); }
function lostMode() { const k = U.mode, t = $('#say').value.trim(), f = FS[k] || []; delete FS[k]; tx[k] = ''; $('#say').value = ''; setMode(null); tx[k] = ''; if (!t && !f.length) return; $('#say').value = [$('#say').value, t].filter(Boolean).join('\n'); FS[''] = [...(FS[''] || []), ...f].slice(0, 10); tray(''); grow(); toast('Това решение вече е взето. Написаното остана в полето.'); }
// k: номер на съобщението. Стигнало ли е веднъж, сървърът не го приема втори път, затова повторното пращане е безопасно.
async function post(o) {
  o.e = ''; o.net = false; keepDraft(); render(); down('out' + o.n); U.asked = 'out' + o.n; unlock();
  try {
    await Promise.race([api('say', { k: o.k, text: o.t, files: o.f.map(f => f.id) }), new Promise((_, no) => setTimeout(no, 15e3, Object.assign(new Error('Няма връзка със сървъра. Опитай пак.'), { net: true })))]);
    setTimeout(() => { if (!out.includes(o)) return; if (!o.seen) { o.seen = 1; listen(); return setTimeout(gone1, 5000, o); } gone1(o); }, 5000);   // прието е, а новината още я няма: новините са замлъкнали
  } catch (e) { if (!out.includes(o)) return; o.last = Date.now(); o.net = !!e.net && (o.try = (o.try || 0) + 1) < 6; o.e = o.net ? NONET : e.message; keepDraft(); render(); down('out' + o.n); }
}
const gone1 = o => { const i = out.indexOf(o); if (i >= 0) { out.splice(i, 1); keepDraft(); render(); } };
// Едно по едно и по реда си. Върне ли се връзката, непратеното тръгва само. След четвърт час решава той.
// fresh: връзката току-що се върна. Иначе пропадналото се пробва най-много през пет секунди.
let res = false; async function resend(fresh) {
  if (res || !S) return; res = true; const seen = new Set(); let o;
  try { while ((o = out.find(o => o.net && !seen.has(o)))) {
    seen.add(o); if (Date.now() - (o.go || o.at) > 9e5) { o.net = false; o.e = 'Връзката се върна, но това е отпреди повече от 15 минути и не го пратих.'; keepDraft(); render(); down('out' + o.n); continue; }
    if (!fresh && o.e && Date.now() - (o.last || 0) < 5e3) break; await post(o); if (o.net) break;
  } } finally { res = false; const l = out.filter(o => o.net && !o.e); for (const o of l) o.e = NONET; if (l.length) { keepDraft(); render(); } }
}
const send = (t, f = []) => { const o = { n: ++outN, k: rid(), t, f, e: '', net: true, at: Date.now() }; out.push(o); keepDraft(); render(); down('out' + o.n); return resend(true); };
const sending = new Set(); async function submitSay() {
  const e = $('#say'), k = key(); if (sending.has(k)) return; if (!e.value.trim() && !FS[k]?.length) return e.focus(); if (rec) { rec.onresult = null; rec.abort(); }
  const max = k ? 4000 : 8000; if (e.value.trim().length > max) { const t = e.value.trim(); return toast('Текстът е твърде дълъг. Прати го като файл.', { t: 'Направи го файл', f: () => { addF(k, [new File([t], 'Текст.txt', { type: 'text/plain' })]); if (key() === k) { e.value = ''; grow(); } } }); }
  sending.add(k); const b = $('#send'), t0 = e.value, learn = U.learn; if ((FS[k] || []).some(x => !x.id && !x.e)) { b.setAttribute('aria-busy', 'true'); toast('Пращам го, щом се качат файловете.'); }
  try {
    if (!await ready(k)) return; const here = key() === k; if (!sending.has(k)) return;   // „Назад“ отказва поправката. Минал ли е на друго, и тя, и съобщението пак се пращат
    const now = here ? e.value : tx[k] || '', f = FS[k] || []; if (!now.trim() && !f.length) return;
    // Праща се каквото е било в полето, когато е натиснал. Писаното след това остава за следващото съобщение.
    const t = (k ? now : t0).trim(), rest = k || now === t0 ? '' : now.startsWith(t0) ? now.slice(t0.length).trimStart() : now;
    if (!k) { delete FS['']; tx[''] = rest; if (here) { if (now !== rest) e.value = rest; put($('#tray'), ''); tray(''); } grow(); send(t, f.map(({ id, name, mime, size }) => ({ id, name, mime, size }))); return; }
    b.setAttribute('aria-busy', 'true'); if (await decide(k, { how: 'changes', answer: t, files: files(k), learn: !!(here ? U.learn : learn) })) { delete FS[k]; tx[k] = ''; if (U.mode === k) { e.value = ''; setMode(null); } tx[k] = ''; keepDraft(); }
  } finally { sending.delete(k); b.removeAttribute('aria-busy'); }
}
function chips() {
  const a = active(), l = U.mode ? [] : [...(!a && S.wait.length ? [[`Отложени решения: ${S.wait.length}`, 'nextd', '']] : []), ...(W().length ? [['Кой чака отговор?']] : []), ['Как вървят нещата?'], ['Дай задача', 'tell', ''], [S.hold ? 'Пусни всичко' : 'Спри всичко']];
  put($('#chips'), l.map(([t, k, v]) => `<button class="chip" data-a="${k || 'chip'}" data-v="${k ? v : esc(t)}">${t}</button>`).join('')); $('#chips').hidden = !l.length; $('#compose').classList.toggle('deciding', !!a);
  const w = U.mode && ap(U.mode), m = $('#mode'); m.hidden = !w; put(m, w ? `<div><b>Какво да се промени?</b><button data-a="nomode">Назад</button></div><button class="ck" role="checkbox" aria-checked="${!!U.learn}" data-a="learn">Запомни го ${w.c ? `за ${esc(w.c)}` : 'и за напред'}</button>` : ''); $('#say').placeholder = w ? 'Напиши какво да е различно' : 'Кажи на Jarvis';
}
function render() {
  if (!S) return; shell(); chips(); chat(); if (U.mode || FS['']?.length) tray(key());
  if (U.tab !== 'chat') { const v = $('#view'), k = U.tab + '/' + U.sub, h = part(() => U.sub ? `<div class="pg">${V[U.sub]()}</div>` : ({ work: tabH, now: nowH, autos: autosH, models: modelsH }[U.tab] || (() => `<div class="pg">${V['']()}</div>`))()); if (v.k !== k) { v.k = k; v.h = undefined; v.scrollTop = 0; } put(v, h); wires(); }
  put($('#work'), workH()); folds(); place();
}
// Без номер: най-долу, а ако последното е високо, началото му. С номер: точно това съобщение отгоре.
let aim = [0];   // накъде върви екранът: дойде ли нещо по средата, пътят се смята наново
function down(id, jump) { aim = [Date.now(), id]; requestAnimationFrame(() => { const l = $('#log'), x = id && cache.get(id)?.el, e = x || $('#chat').lastElementChild; if (!e || l.hidden) return; folds(); const tall = x || e.offsetHeight > l.clientHeight - 40; l.scrollTo({ top: tall ? e.offsetTop - l.offsetTop - 12 : l.scrollHeight, behavior: jump || calm.matches ? 'auto' : 'smooth' }); }); }

/* ---- глас ---- */
const voice = () => mem('jarvis-voice') === '1', player = new Audio(); let un = false;
// iPhone пуска звук само след докосване. Отключено е чак когато тихият звук наистина тръгне.
const unlock = () => { if (voice() && S?.voice && !un && player.paused) { player.src = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA='; player.play().then(() => { un = true; }, () => {}); } };
async function speak(t) {
  if (!voice() || document.hidden) return; t = plain(t).replace(/https?:\/\/\S+/g, '').slice(0, 600);
  if (S.voice) try { const r = await fetch('/api/tts', { method: 'POST', headers: { 'content-type': 'application/json', 'x-jarvis': '1' }, body: JSON.stringify({ text: t }) }); if (r.ok) { if (/^blob:/.test(player.src)) URL.revokeObjectURL(player.src); player.src = URL.createObjectURL(await r.blob()); return await player.play(); } } catch { /* гласът на устройството */ }
  if (window.speechSynthesis) { const u = new SpeechSynthesisUtterance(t); u.lang = 'bg-BG'; speechSynthesis.cancel(); speechSynthesis.speak(u); }
}
const SR = window.SpeechRecognition || window.webkitSpeechRecognition; let rec = null;
const MICE = { 'not-allowed': 'Разреши микрофона за тази страница.', 'service-not-allowed': 'Гласът не е позволен тук. Ползвай микрофона на клавиатурата.', 'audio-capture': 'Не намирам микрофон.', network: 'Гласът иска връзка с интернет. Опитай пак.', 'no-speech': 'Не чух нищо. Опитай пак.' };
function mic() {
  if (rec) return void rec.stop(); const e = $('#say'), base = e.value ? e.value + ' ' : '', r = rec = new SR(); r.lang = 'bg-BG'; r.interimResults = true; r.continuous = false; const on = y => { $('#mic').classList.toggle('on', y); $('#mic').setAttribute('aria-label', y ? 'Спри записа' : 'Говори'); able(); };
  r.onresult = x => { e.value = base + [...x.results].map(r => r[0].transcript).join(''); grow(); later1(); }; r.onerror = x => { if (MICE[x.error]) toast(MICE[x.error]); }; r.onend = () => { if (rec === r) rec = null; on(false); };
  try { r.start(); on(true); } catch { rec = null; on(false); toast(MICE['service-not-allowed']); }
}
function setVoice(on) { mem('jarvis-voice', on ? '1' : '0'); render(); if (on) { unlock(); speak('Добре, ще ти чета отговорите.'); } else { player.pause(); window.speechSynthesis?.cancel(); } }

/* ---- листове ---- */
const sh = $('#sheet'); let cur = null; const X = `<button class="close" data-a="shut" aria-label="Затвори">${ic('x')}</button>`;
const hd = (t, s = '') => `<header><div><h2>${t}</h2>${s ? `<p class="mut" style="margin-top:6px">${s}</p>` : ''}</div>${X}</header>`;
const inp = (id, t, ph = '', v = '', x = '') => `<label class="fld"><b>${t}</b><input class="inp" id="${id}" autocomplete="off" placeholder="${esc(ph)}" value="${esc(String(v ?? '').replace(/\s*\n\s*/g, ' '))}" ${x}></label>`;
const area = (id, t, ph = '', v = '') => `<label class="fld"><b>${t}</b><textarea class="inp" id="${id}" placeholder="${esc(ph)}">${esc(v)}</textarea></label>`;
const sel2 = (id, t, o, v) => `<select class="inp" id="${id}" aria-label="${esc(t)}">${o.map(([k, n]) => `<option value="${esc(k)}" ${String(k) === String(v) ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`, sel = (id, t, o, v) => `<label class="fld"><b>${t}</b>${sel2(id, t, o, v)}</label>`;
const save = (a, t = 'Запази', v = '') => `<p class="err" id="ferr" role="alert" hidden></p><button class="b y" data-a="${a}" data-v="${v}">${t}</button>`;
let T = {};   // отвореният чат
// Всичко за една задача, колкото и да е стара: каквото е в състоянието, допълнено от сървъра.
const TC = new Map(), tBusy = new Set();
const sigT = v => { const t = get(v); return t ? [t.s, t.step, t.p, t.fx, t.n, t.lg, t.sum.length, S.wait.filter(a => a.task === v).length].join('|') : ''; };
async function card(v, force) {
  const c = TC.get(v), g = sigT(v); if (tBusy.has(v) || (!force && c && c.sig === g)) return; if (!force && c && Date.now() - c.got < 2500) { clearTimeout(c.w); c.w = setTimeout(() => cur?.[0] === 'task' && cur[1] === v && card(v), 2600); return; }
  tBusy.add(v); try { TC.set(v, { ...await api('task?id=' + encodeURIComponent(v)), sig: g, got: Date.now() }); } catch (e) { if (!get(v)) { if (cur?.[0] === 'task' && cur[1] === v) shut(); toast(e.message); } else if (force) toast(e.message); } finally { tBusy.delete(v); }
  if (sh.open && cur?.[0] === 'task' && cur[1] === v && TC.has(v)) { sheet('task', v, true); if (sigT(v) !== TC.get(v).sig) card(v); }
}
const full = v => { const t = get(v), c = TC.get(v); return t ? { ...c, ...t, sum: c?.sum && c.sum.startsWith(t.sum.slice(0, 500).replace(/…$/, '')) ? c.sum : t.sum } : c; };
const other = p => p === 'claude' ? 'codex' : 'claude', AN = { approved: 'Одобрено', changes: 'Върнато за поправка', rejected: 'Отказано' };
const more1 = (k, t, h, x = '') => `<details class="ex" data-k="${k}" ${x}><summary>${t}</summary>${h}</details>`;
const oldDec = a => { const s = /^Семир го/.test(a.ans) ? '' : a.ans; return more1('dec' + a.id, `<span class="dr"><b>${esc(askT(a))}</b><small>${esc([a.tool && a.h, AN[a.st] + (a.dec ? ', ' + whenA(a.dec) : '')].filter(Boolean).join('. '))}</small></span>`, `<div class="gr">${bodyH(a)}${filesH(a.files)}${s ? `<p>${/^(Избра:|По правило|Задачата е прибрана)/.test(s) ? esc(s) : `<b>Ти каза:</b> ${esc(s)}`}</p>` : ''}${a.tool || !a.body || a.opts.length ? '' : `<button class="b sm" data-a="copydec" data-v="${a.task}:${a.id}">Копирай текста</button>`}</div>`); };
function statusH(t) {
  const over = /done|off/.test(t.s), g = t.s === 'queue' && gated(t), i = t.steps.filter(s => s.s === 'done').length;
  if (over) return `<div class="live row"><div><b>${t.s === 'off' ? 'Прибрана' : t.q ? 'Нищо ново' : 'Готова'}${t.fin ? ', ' + whenA(t.fin) : ''}</b>${t.s === 'off' ? '<span class="mut sm">Нищо не е изтрито. Можеш да я върнеш.</span>' : ''}</div>${stH(t)}</div>`;
  return `<div class="live"><div class="r2"><b class="big">${t.p}%</b>${stH(t)}</div><div class="bar"><span style="width:${t.p}%"></span></div>${same2(t) ? '' : `<b class="${t.s === 'error' ? 'err' : ''}">${esc(doing(t))}</b>`}${g && !/Лимит/.test(t.lg) ? `<span class="mut sm">Лимитът се връща ${esc(g.say)}.</span>` : t.steps.length ? `<span class="mut sm">Стъпка ${Math.min(i + 1, t.steps.length)} от ${t.steps.length}</span>` : ''}</div>`;
}
const SH = {
  task(v) {
    const t = full(v), c = TC.get(v); if (!t) return `${hd('Задача')}<p class="mut wait1">Зареждам…</p>`;
    const w = S.wait.find(a => a.task === t.id), k = kindOf(t.m), au = t.auto && S.autos.find(a => a.id === t.auto), B = (a, n, x = '') => `<button class="b ${x}" data-a="${a}" data-v="${t.id}">${n}</button>`, st = !t.ch, o = other(t.l);
    const over = /queue|pause|error/.test(t.s) && !w && !t.sf && gated(t) && !S.limits.gates.some(g => g.p === o && !g.scope) && (!dev(t.m) || dev(t.m)[o]), pcs = K.filter(byKind), gone = !dev(t.m), mv = gone ? /queue|pause|error/.test(t.s) && pcs.length : /queue|pause/.test(t.s) && !t.moved && pcs.length > 1;   // откачен ли е нейният компютър, местим и започнатата
    const acts = { done: st ? [B('change', 'Искам промяна', 'y'), B('redo', 'Пусни я пак')] : [], off: [B('resume', 'Върни я', 'y')], wait: w ? [`<button class="b y" data-a="show" data-v="${w.id}">Виж решението</button>`] : [], run: [B('change', 'Искам промяна'), B('pause', 'Пауза')], queue: [B('change', 'Искам промяна'), B('pause', 'Пауза')], pause: [B('resume', 'Продължи', 'y'), B('change', 'Искам промяна')], error: [B('resume', 'Опитай пак', 'y'), B('change', 'Искам промяна')] }[t.s] || [];
    if (over) acts.unshift(B('over', `Дай я на ${L[o]}`, 'y'));
    return `${hd(esc(t.t), esc([t.c, projN(t.pj), ag(t.a).n, au && au.steps.length > 1 && `стъпка ${t.step + 1} от ${au.steps.length} на „${au.n}“`].filter(Boolean).join(', ')))}${statusH(t)}
 ${acts.length ? `<div class="acts2">${acts.join('')}</div>` : ''}
 ${t.sum ? `<section class="gr"><div class="sh2"><h3 class="cap">Резултат</h3><button class="undo" data-a="copysum" data-v="${t.id}">Копирай</button></div><div class="quote">${fold('s' + t.id, t.sf ? inline(t.sum) : md(t.sum))}</div></section>` : ''}
 ${c?.files?.length ? `<section class="gr"><h3 class="cap">Файлове</h3>${versH(c.files, t.id)}</section>` : ''}
 ${c?.kids?.length || c?.parent ? `<div class="box in">${[c.parent, ...(c.kids || [])].filter(Boolean).map(x => `<button class="li" data-a="task" data-v="${x.id}"><div>${esc(x.t)}<span>${esc([x === c.parent ? 'Дойде от тази задача' : `Възложена на ${ag(x.a).n}`, stT[get(x.id)?.s || x.s]].join(', '))}</span></div>${ic('r')}</button>`).join('')}</div>` : ''}
 ${t.steps.length && !/done|off/.test(t.s) ? `<ul class="steps">${t.steps.map((s, i) => `<li data-k="${i}" class="${{ done: 'd', now: 'c', err: 'e' }[s.s] || ''}">${esc(s.n)}</li>`).join('')}</ul>` : ''}
 ${mv ? `<div><p class="mut" style="margin-bottom:8px">На кой компютър</p><div class="three" style="grid-template-columns:repeat(${pcs.length},1fr)">${pcs.map(m => `<button class="b ${m}" data-a="move" data-v="${t.id}.${m}" aria-pressed="${k === m}">${esc(byKind(m).n)}</button>`).join('')}</div></div>` : ''}
 <div class="live row"><div><span class="mut sm">Модел</span><b>${esc(mlabel(t.l, tmodel(t)))}</b></div>${['queue', 'pause', 'error'].includes(t.s) ? `<button class="b sm" data-a="pickm" data-v="task:${t.id}">Смени</button>` : ''}</div>
 ${c ? `<div class="exs">${c.decisions.filter(d => AN[d.st]).length ? more1('decs', `Решения (${c.decisions.filter(d => AN[d.st]).length})`, `<div class="exs in">${c.decisions.filter(d => AN[d.st]).map(oldDec).join('')}</div>`) : ''}${t.steps.length && /done|off/.test(t.s) ? more1('steps', 'Стъпки', `<ul class="steps">${t.steps.map(s => `<li class="${s.s === 'done' ? 'd' : ''}">${esc(s.n)}</li>`).join('')}</ul>`) : ''}${more1('brief', 'Какво поиска', `<div class="gr"><div class="quote">${fold('q' + t.id, t.sf ? inline(c.brief) : md(c.brief))}</div>${c.mine?.length ? filesH(c.mine) : ''}</div>`)}${more1('hist', 'История', `<ul class="hist">${c.log.map(h => `<li>${dayN(h.at) ? dmy(h.at) + ', ' : ''}${hm(h.at)} <b>${esc(h.text)}</b></li>`).join('')}</ul>`)}</div>` : '<p class="mut wait1">Зареждам останалото…</p>'}
 ${/done|off/.test(t.s) ? '' : `<div class="more"><button data-a="taskoff" data-v="${t.id}">Прибери я, не ми трябва</button></div>`}`;
  },
  change(v) { const t = full(v); return t && `${hd('Искам промяна', esc(t.t))}${area('f-tell', 'Какво да е различно?', 'Например: направи заглавието по-късо.')}${trayH('change:' + v)}${save('sendchange', 'Прати промяната', v)}`; },
  redo(v) { const t = full(v); return t && `${hd('Пусни я пак', esc(t.t))}<p class="mut">Тръгва нова задача със същото задание. Старата остава, каквато е.</p>${area('f-tell', 'Нещо да се добави ли?', 'По желание. Например: този път за коледната оферта.')}${trayH('redo:' + v)}${save('sendredo', 'Пусни я', v)}`; },
  no(v) { const a = ap(v); return a && `${hd('Отказваш', esc([askT(a), a.tool && a.h].filter(Boolean).join(' ')))}${area('f-why', 'Защо?', 'По желание. Помага на бота да не го предлага пак.')}${save('sendno', 'Откажи', v)}`; },
  agent(v) { const a = ag(v), l = S.tasks.filter(t => t.a === v).slice(0, 8); return `<header><div class="ah">${face(v, 64)}<div><h2>${esc(a.n)}</h2><p class="mut">${esc(a.d)}</p></div></div>${X}</header><button class="b y" data-a="tell" data-v="Задача за ${esc(a.n)}: ">Дай му задача</button><div class="live row"><div><span class="mut sm">Работи с</span><b>${esc(mlabel(a.provider, bmodel(a)))}</b><span class="mut sm">${a.model ? 'винаги този модел' : TIERN[a.tier][0].toLowerCase()}, обикновено на ${esc(onD(byKind(a.kind)?.n || KN[a.kind]))}</span></div><button class="b sm" data-a="pickm" data-v="bot:${a.id}">Смени</button></div><button class="b" data-a="editbot" data-v="${a.id}">Промени инструкциите</button>${l.length ? `<div class="box in">${l.map(taskLi).join('')}</div>` : ''}`; },
  chatv(v) {
    const c = S.chats.find(c => c.id === v); if (!c) return ''; const day = a => new Date(a).toLocaleString('bg', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    return hd(esc(c.n), esc([S.srcs[c.src], c.grp && 'група', c.w && `чака от ${ago(c.w)}`].filter(Boolean).join(', '))) + `<div class="tk" data-k="tk" tabindex="0" role="log" aria-label="Съобщения">${T.id === v && T.l ? T.l.map(m => `<div class="${m.out ? 'o' : ''}"><small>${esc([!m.out && c.grp ? m.who : '', day(m.at)].filter(Boolean).join(', '))}</small>${esc(m.text)}</div>`).join('') || '<p class="mut">Още няма съобщения.</p>' : T.e ? `<p class="err">${esc(T.e)}</p>` : '<p class="mut">Зареждам…</p>'}</div>` + area('f-note', 'Какво да му се каже?', 'По желание. Jarvis ще го напише добре.') + `<button class="b y" data-a="chatreply" data-v="${v}">Подготви отговор</button>${c.w ? `<button class="b" data-a="chatdone" data-v="${v}">Няма нужда от отговор</button>` : ''}` + inp('f-client', 'Клиент', 'Към кой клиент е този чат?', c.c, 'maxlength="60" list="cls"') + `<datalist id="cls">${[...new Set([...S.clients.filter(x => !x.gone), ...clients()].map(x => x.n))].map(n => `<option value="${esc(n)}">`).join('')}</datalist>` + save('chatclient', 'Запази клиента', v).replace('b y', 'b') + `<div class="more"><button data-a="chatoff" data-v="${v}">Спри да го следиш</button></div>`;
  },
};
async function talk(v) { const at = S.chats.find(c => c.id === v)?.at; T.at = at; try { const l = await api('chat?id=' + encodeURIComponent(v)); if (T.id !== v) return; T.l = l; T.e = ''; } catch (e) { T.e = e.message; } if (sh.open && cur?.[0] === 'chatv' && cur[1] === v) { const k = $('.tk'), end = !T.seen || k.scrollHeight - k.scrollTop - k.clientHeight < 60; sheet('chatv', v, true); T.seen = true; if (end) $('.tk').scrollTop = 1e6; } }

// Написаното в лист на този файл се помни, ако листът се затвори без пращане. Паролите не се помнят. Листовете в oshte.js си пазят своето сами.
const keepS = new Map(), kv = () => cur && cur[0] + ' ' + (cur[1] ?? ''), dirty = () => [...$$('#sheet .inp')].filter(e => e.id && !/^f-(q|find)$/.test(e.id) && e.type !== 'password' && (e.tagName === 'SELECT' ? ![...e.options].find(o => o.defaultSelected)?.selected && [...e.options].some(o => o.defaultSelected) : e.value !== e.defaultValue));
// Недописаното в листовете минава през презареждане в същия прозорец. Паролите не се записват.
const maps = () => [keepS, ...blocks.maps], undone = () => sh.open && (dirty().length > 0 || [...$$('#sheet input[type=password]')].some(e => e.value) || blocks.maps[1].has(kv()));
const stash = () => { leave(); const l = maps().map(m => [...m]); mem('jarvis-forms', l.some(x => x.length) ? JSON.stringify(l) : null, sessionStorage); };
function leave() { if (!cur || SH2[cur[0]]) return; const d = cur.sent ? [] : dirty(), k = kv(); if (d.length) keepS.set(k, Object.fromEntries(d.map(e => [e.id, e.value]))); else keepS.delete(k); }
// live: ново състояние. Тогава написаното в полетата не се пипа.
function sheet(k, v, live) {
  const on = sh.open && cur?.[0] === k && cur[1] === v, h = part(() => SH[k](v)); if (!h) return shut();
  let b = $(':scope>div', sh); if (!on) { leave(); b?.remove(); b = document.createElement('div'); $('.close', sh).after(b); cur = [k, v]; }
  sh.className = k === 'task' ? kindOf(full(v)?.m) : k === 'pair' ? v : k === 'auto' ? 'wide' : ''; put(b, h, !live && on);
  if (!on) { const d = keepS.get(kv()); if (d && !SH2[k]) for (const i in d) { const e = $('#' + CSS.escape(i), sh); if (e) e.value = d[i]; } }
  sh.setAttribute('aria-label', $('h2', sh)?.textContent || ''); if (!sh.open) { sh.showModal(); lift(); trail(); } if (!on) { sh.scrollTop = 0; sh.focus({ preventScroll: true }); } folds();
}
// „Назад“ на браузъра и на телефона: затваря листа, после подстраницата, после таба, и чак тогава излиза от таблото.
let dep = history.state?.d || 0, own = 0, trT = 0, goT = 0; const lvl = () => (U.tab !== 'chat') + !!U.sub + sh.open;
function trail() { clearTimeout(trT); trT = setTimeout(() => {
  if (!S || Date.now() - own < 1500) return; const n = lvl(); clearTimeout(goT); if (n < dep) { own = Date.now(); history.go(n - dep); goT = setTimeout(() => { if (own) { own = 0; trail(); } }, 800); } else while (dep < n) history.pushState({ d: ++dep }, '');
}); }
addEventListener('popstate', e => { dep = e.state?.d || 0; if (own) own = 0; else if (S) { if (sh.open && lvl() > dep) shut(); if (U.sub && lvl() > dep) go(U.tab); if (U.tab !== 'chat' && lvl() > dep) go('chat'); } trail(); });
function shut() { if (sh.open) { leave(); cur = null; sh.close(); } }
const again = (a, v = '') => { sheet(...cur); $(`#sheet [data-a="${a}"][data-v="${CSS.escape(v)}"]`)?.focus({ preventScroll: true }); };
const LIVE = new Set(['task', 'agent', ...blocks.live]);
function live() {
  if (!sh.open || !cur) return; const [k, v] = cur; if (k === 'chatv') { const c = S.chats.find(c => c.id === v); if (!c) return; if (c.at !== T.at) talk(v); return sheet(k, v, true); }
  if (!LIVE.has(k) || sh.contains(document.activeElement) && document.activeElement.matches('.inp') || dirty().length) return; sheet(k, v, true); if (k === 'task') card(v);
}
const waLink = (to, text) => `https://wa.me/${to.ph}?text=${encodeURIComponent(text)}`;
const val = i => $('#f-' + i)?.value.trim() ?? '';
const fail = m => { const x = sh.open && $('#ferr'); if (x) { x.textContent = m; x.hidden = false; x.scrollIntoView({ block: 'nearest' }); } else toast(m); };
// Копира и казва какво е станало. Без разрешение маркира текста, за да го копира сам.
async function copyText(t, ok = 'Копирано.') {
  try { await navigator.clipboard.writeText(t); toast(ok); return true; } catch { /* без https или без разрешение */ }
  const e = document.createElement('textarea'); e.value = t; e.style.cssText = 'position:fixed;opacity:0'; (sh.open ? sh : document.body).append(e); e.select(); let y = false; try { y = document.execCommand('copy'); } catch { /* стар браузър */ } e.remove(); toast(y ? ok : 'Копирането не е позволено. Маркирай текста и го копирай.'); return y;
}
// Две докосвания за нещо сериозно: първото сменя надписа на бутона за 4 секунди, второто връща true. Двойно докосване по погрешка не минава за второ.
let pressed = null; function once2(v, text = 'Сигурен ли си?') { const b = v?.nodeType ? v : pressed; if (!b) return false; if (b.arm) { if (Date.now() - b.arm.at < 500) return false; clearTimeout(b.arm.t); b.innerHTML = b.arm.h; b.arm = null; return true; } b.arm = { at: Date.now(), h: b.innerHTML, t: setTimeout(() => { if (b.arm) { b.innerHTML = b.arm.h; b.arm = null; } }, 4000) }; b.textContent = text; return false; }
// Качва един файл и казва докъде е стигнал. Връща каквото връща сървърът.
function upload(file, { progress } = {}) {
  let x; const p = new Promise((ok, no) => {
    x = new XMLHttpRequest(); x.open('POST', '/api/upload?name=' + encodeURIComponent(file.name || 'файл')); x.setRequestHeader('x-jarvis', '1'); x.setRequestHeader('content-type', 'application/octet-stream'); x.upload.onprogress = e => progress?.(e.lengthComputable ? e.loaded / e.total : 0);
    x.onload = () => { let o = {}; try { o = JSON.parse(x.responseText); } catch { /* не е отговор от Jarvis */ } if (x.status === 401) gate(); x.status === 200 ? ok(o) : no(Object.assign(new Error(o.error || 'Не се качи.'), { no: /^4(00|13|15)$/.test(x.status) })); }; x.onerror = () => no(new Error('Връзката прекъсна.')); x.onabort = () => no(new Error('Спряно.')); x.send(file);
  }); p.abort = () => x.abort(); return p;
}
// c: листът, от който е пратено. Междувременно може да е отворил друг: той не се затваря и грешката не излиза в него.
async function submit(name, b, done, stay, c = cur) { const now = () => dirty().map(e => e.id + e.value).join('\n'), was = cur === c ? now() : null; try { const r = await api(name, b); if (!stay && cur !== c && cur && c && cur[0] === c[0] && cur[1] === c[1] && now() === was) c = cur; if (c) c.sent = true; if (!stay) keepS.delete(c && c[0] + ' ' + (c[1] ?? '')); if (!stay && cur === c) shut(); else if (c) c.sent = false; done?.(r); return r; } catch (e) { cur === c ? fail(e.message) : toast(e.message); return false; } }

/* ---- действия ---- */
let shown = 0;   // кога е отворил разговора: картата, която току-що е излязла, още не е прочетена
function go(t, s = '') { if (t !== 'work') U.hl = ''; shut(); if (t === 'chat' && U.tab !== t) shown = Date.now(); U.tab = t; U.sub = s; render(); $('#view').scrollTop = 0; if (t === 'chat') down('', true); if (t === 'work') { page('done'); page('off'); } fbar(); trail(); }
const fbar = () => { const b = $('.fbar [aria-pressed=true]'); if (b) b.parentElement.scrollTo({ left: b.offsetLeft - 40, behavior: 'instant' }); };
// Току-що излязла карта не се решава: второто докосване на бързия пръст беше за предишната.
const tooSoon = id => busyB.has(id) || Date.now() - Math.max(shown, cache.get('d' + id)?.at || 0) < 700;
const busyB = new Set();
async function decide(id, b) {
  if (busyB.has(id)) return false; busyB.add(id); U.follow = id; const r = await go$('decide', { id, ...b }); busyB.delete(id); if (!r) { U.follow = ''; return r; }
  // Сървърът вече е записал решението: картата си отива веднага, без да чака следващата новина.
  if (U.dec === id) U.dec = ''; delete U.pick[id]; const w = ap(id); if (w) { S.wait = b.how === 'later' ? [...S.wait.filter(a => a !== w), { ...w, later: 1 }] : S.wait.filter(a => a !== w); U.follow = ''; render(); down(); } return r;
}
const yes = (v, rule) => { const a = ap(v); if (!a) return; if (a.opts.length && U.pick[v] === undefined) return void toast('Първо избери един от вариантите.'); return decide(v, { how: 'approved', answer: a.opts.length ? String(U.pick[v]) : '', rule }); };
const openT = v => { sheet('task', v); card(v, true); };
// Праща текста и файловете от лист към задача. Празно не се праща.
async function sendT(name, k, v, need) {
  const f = `${k}:${v}`, t = val('tell'); if (need && !t && !FS[f]?.length) { fail('Напиши какво да се промени.'); return $('#f-tell')?.focus(); } if (t.length > 4000) return fail('Текстът е твърде дълъг. Прати го като файл.');
  const c = cur; if (!await ready(f)) return; const r = await submit(name, { id: v, text: t, files: files(f) }, null, false, c); if (r) { delete FS[f]; keepDraft(); TC.delete(v); } return r;
}
const act = {
  go: v => go(v), sub: v => go(U.tab === 'chat' ? 'more' : U.tab, v), seg: v => { U.seg = v; render(); fbar(); }, tf: v => { U.tf = v; U.seg = 'tasks'; if (U.tab === 'work' && !U.sub) { render(); fbar(); if (PG[v]) page(v); } else go('work'); }, pagen: v => page(v, true), theme: v => { mem('jarvis-theme', v); paint(); render(); }, fm: v => { U.fm = U.fm === v ? '' : v; render(); }, shut: () => shut(), fresh: () => location.reload(),
  hold: async () => { const on = !S.hold; if (await go$('hold', { on })) toast(on ? 'Всичко е спряно. Нищо няма да тръгне, докато не го пуснеш.' : 'Всичко върви пак.'); }, task: v => openT(v), agent: v => sheet('agent', v),
  tell: v => { go('chat'); if (U.mode) setMode(null); const e = $('#say'); if (v && !e.value.startsWith(v)) e.value = v + e.value; grow(); e.focus(); e.setSelectionRange(e.value.length, e.value.length); later1(); },
  yes: v => tooSoon(v) ? undefined : yes(v, false), rule1: async (v, b) => { const a = ap(v); if (!a || tooSoon(v) || (a.opts.length && U.pick[v] === undefined ? (toast('Първо избери един от вариантите.'), true) : !once2(b, 'Одобри и повече не ме питай'))) return; if (await yes(v, true)) toast('Одобрено. За такова вече няма да те питам. Сменя се в Още, Правила.'); },
  nope: v => { if (!tooSoon(v)) sheet('no', v); }, sendno: async v => { const why = val('why'), c = cur; if (why.length > 4000) return fail('Текстът е твърде дълъг.'); if (await decide(v, { how: 'rejected', answer: why })) { keepS.delete('no ' + v); if (cur === c) { c.sent = true; shut(); } } },
  later: v => tooSoon(v) ? undefined : decide(v, { how: 'later' }), fix: v => { if (tooSoon(v)) return; setMode(v); $('#say').focus(); }, nomode: () => { sending.delete(U.mode); setMode(null); }, learn: (v, b) => { U.learn = !U.learn; b.setAttribute('aria-checked', U.learn); },
  ang: v => { const [i, n] = v.split('.'); U.pick[i] = +n; render(); }, show: v => { U.dec = v; shown = Date.now(); go('chat'); }, nextd: v => { const l = S.wait, i = l.findIndex(a => a.id === v); U.dec = l[(i + 1) % l.length].id; shown = Date.now(); render(); down(); },
  opt: v => send(v), chip: v => send(v), late: v => go$('late', { go: v === 'go' }), older: () => { older(); }, full: (v, b) => { U.full.has(v) ? U.full.delete(v) : U.full.add(v); const f = b.previousElementSibling, y = U.full.has(v); f.classList.toggle('all', y); f.classList.toggle('cut', !y); b.textContent = y ? 'Свий' : 'Покажи целия текст'; if (!y) f.scrollIntoView({ block: 'nearest' }); },
  resend: v => { const o = out.find(o => o.n === +v); if (!o) return; o.go = Date.now(); o.try = 0; return post(o); }, unsend: v => { const i = out.findIndex(o => o.n === +v), [o] = out.splice(i, 1); if (!o) return; if (U.mode) setMode(null); $('#say').value = [$('#say').value, o.t].filter(Boolean).join('\n'); FS[''] = [...(FS[''] || []), ...o.f.map(x => ({ ...x, n: ++fn }))]; tray(''); grow(); keepDraft(); render(); $('#say').focus(); },
  clip: v => { const p = $('#pick'); p.dataset.k = v || key(); p.value = ''; p.click(); }, unfile: v => { const [k, x, l] = findF(v); if (!x) return; l.splice(l.indexOf(x), 1); x.job?.abort(); tray(k); later1(); }, refile: v => { const [k, x] = findF(v); if (!x) return; x.e = ''; x.p = 0; tray(k); pump(); },
  move: v => { const [id, d] = v.split('.'); return go$('move', { id, device: d }); }, pause: v => go$('pause', { id: v }), resume: v => go$('resume', { id: v }), over: async v => { if (await go$('task_over', { id: v })) toast('Дадена е. Тръгва, щом се освободи компютър.'); },
  change: v => sheet('change', v), redo: v => sheet('redo', v), sendchange: async v => { if (await sendT('task_tell', 'change', v, true)) toast('Пратено. Ще видиш резултата в разговора.'); }, sendredo: async v => { const r = await sendT('task_again', 'redo', v); if (r) { toast('Пуснах я пак.'); if (r.id) openT(r.id); } },
  taskoff: async v => { const c = cur; if (!await go$('task_close', { id: v })) return; TC.delete(v); if (cur === c) shut(); page('off'); toast('Прибрах я. Нищо не е изтрито.', { t: 'Върни', f: async () => { if (await go$('resume', { id: v })) { page('off'); toast('Върнах я.'); } } }); }, copysum: v => copyText(plain(full(v).sum)), copydec: v => { const [t, i] = v.split(':'), a = TC.get(t)?.decisions.find(a => a.id === i); return a && copyText(plain(a.body)); },
  voice: () => setVoice(!voice()), mic,
  chatv: v => { T = { id: v }; sheet('chatv', v); talk(v); },
  chatreply: async v => { const at = cur, c = S.chats.find(c => c.id === v), cl = val('client'), note = val('note'); if (c && cl !== c.c && !await submit('chat_set', { id: v, client: cl }, null, true, at)) return; return submit('chat_reply', { id: v, note }, () => { toast('Подготвям отговора. Ще ти го покажа в разговора.'); }, false, at); }, chatdone: v => submit('chat_done', { id: v }), chatoff: async (v, b) => { if (once2(b, 'Наистина ли да спра?')) await submit('chat_set', { id: v, watch: false }, () => toast('Вече не го следя. Връща се от Още, Чатове.')); }, chatclient: v => submit('chat_set', { id: v, client: val('client') }, () => toast('Запазено.'), true),
  // WhatsApp се отваря веднага, преди да питаме сървъра: иначе iPhone блокира прозореца.
  sendto: async v => { const a = ap(v); if (!a || tooSoon(v)) return; const text = plain(a.body); if (viaWa(a.to)) open(waLink(a.to, text), '_blank', 'noopener'); else if (!await copyText(text, `Копирано. Постави го в чата с ${a.to.n}.`)) return; await decide(v, { how: 'approved', answer: 'Семир го изпраща сам.' }); },
  logout: async () => { if (!await go$('logout', {})) return; for (const k of ['jarvis-draft']) mem(k, null); for (const m of maps()) m.clear(); S = null; location.reload(); },
};
// Едно докосване, едно действие: докато то върви и 700 мс след него, същият бутон не прави нищо.
const hot = new Set();
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (!b) { if (e.target === sh && downOn === sh) shut(); return; } const a = b.dataset.a, k = /^(hold|chip|opt)$/.test(a) ? a : a + '|' + (b.dataset.v ?? ''); if (b.disabled || hot.has(k)) return; pressed = b; let r;
  try { r = act[a]?.(b.dataset.v, b); } catch (x) { console.error(x); toast('Това не се получи. Опитай пак.'); }
  if (r?.then) { hot.add(k); b.setAttribute('aria-busy', 'true'); r.catch(x => { console.error(x); toast('Това не се получи. Опитай пак.'); }).finally(() => setTimeout(() => { hot.delete(k); b.removeAttribute('aria-busy'); }, 700)); }
});
sh.addEventListener('close', () => { if (sh.open) return; trail(); leave(); cur = null; T = {}; lift(); });
sh.addEventListener('input', e => blocks.onInput?.(e)); sh.addEventListener('change', e => blocks.onChange?.(e));
for (const k of ['dragover', 'dragleave', 'drop']) sh.addEventListener(k, e => blocks.onDrop?.(e));
$('#form').addEventListener('submit', e => { e.preventDefault(); submitSay(); });
$('#say').addEventListener('input', () => { typed = Date.now(); grow(); later1(); });
// На телефон Enter е нов ред: там няма Shift.
$('#say').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && keys.matches) { e.preventDefault(); $('#form').requestSubmit(); } });
document.addEventListener('input', () => { typed = Date.now(); }, true);
document.addEventListener('keydown', e => { const w = e.target.matches?.('input,textarea,select'); if (!S || sh.open || !act.find) return; if ((e.key.toLowerCase() === 'k' || e.key.toLowerCase() === 'к') && (e.metaKey || e.ctrlKey) || (e.key === '/' && !w)) { e.preventDefault(); act.find(''); } });
$('#pick').addEventListener('change', e => addF(e.target.dataset.k || '', [...e.target.files]));
// Къде отива пуснат или поставен файл: в отворения лист, ако приема файлове, иначе в разговора.
const drop = () => sh.open ? $('.tray', sh)?.dataset.tray : S ? key() : undefined;
document.addEventListener('paste', e => { const f = [...(e.clipboardData?.files || [])], k = drop(); if (!f.length || k === undefined || e.clipboardData.getData('text/plain')) return; e.preventDefault(); if (!sh.open && U.tab !== 'chat') go('chat'); addF(k, f.map(x => /^image\.\w+$/.test(x.name) ? new File([x], `Снимка ${hm(Date.now()).replace(':', '.')}.${x.name.split('.').pop()}`, { type: x.type }) : x)); });
let dg = 0; const drag = on => { clearTimeout(dg); $('#drop').hidden = !on; };
for (const k of ['dragover', 'drop']) document.addEventListener(k, e => {
  if (e.defaultPrevented || ![...(e.dataTransfer?.types || [])].includes('Files')) return; e.preventDefault(); const d = drop(); if (d === undefined) return void (e.dataTransfer.dropEffect = 'none');
  if (k === 'dragover') { drag(!sh.open); dg = setTimeout(drag, 250); return; } drag(false); const f = [...e.dataTransfer.items].filter(i => i.kind === 'file' && !i.webkitGetAsEntry?.()?.isDirectory).map(i => i.getAsFile()).filter(Boolean); if (!f.length) return toast('Папка не приемам. Пусни файловете от нея.'); if (!sh.open && U.tab !== 'chat') go('chat'); addF(d, f);
});
// Клавиатурата на iPhone покрива страницата, вместо да я смали. Затова височината се смята по видимото.
const vv = window.visualViewport, fit = () => { const kbd = vv.scale > 1.05 ? 0 : innerHeight - vv.height, on = kbd > 120, r = document.documentElement, was = r.classList.contains('kb'), e = !was && atEnd(); r.style.setProperty('--h', on ? vv.height + 'px' : '100dvh'); r.style.setProperty('--kb', on ? kbd + 'px' : '0px'); r.classList.toggle('kb', on); if (on) { scrollTo(0, 0); if (e) down(); } };
if (vv) { vv.addEventListener('resize', fit); vv.addEventListener('scroll', () => document.documentElement.classList.contains('kb') && scrollTo(0, 0)); }
document.addEventListener('toggle', () => folds(), true);   // дълъг текст в сгънат ред се мери чак когато се отвори
addEventListener('resize', () => { if (!S) return; wires(); folds(); if (document.activeElement === $('#say')) down(); });
addEventListener('pagehide', () => { keepDraft(); stash(); }); addEventListener('beforeunload', e => { if (upping() || undone()) e.preventDefault(); });
try { (JSON.parse(mem('jarvis-forms', undefined, sessionStorage)) || []).forEach((l, i) => l.forEach(([k, v]) => maps()[i].set(k, v))); mem('jarvis-forms', null, sessionStorage); } catch { /* нищо запазено */ }
setInterval(() => { if (S && !document.hidden && !held) render(); }, 60e3);   // „преди 5 мин“ остарява и без новина от сървъра
/* ---- вход ---- */
async function gate() {
  es?.close(); es = null; $('#net').hidden = true; shut(); $('#app').hidden = true; const g = $('#gate'); if (!g.hidden && g.innerHTML) return; g.hidden = false; const h = await api('hello').catch(() => ({ ready: true }));
  const err = '<p class="err" id="gerr" role="alert" hidden></p>', pw = a => `<label class="fld"><b>Парола</b><input class="inp" id="g-pw" type="password" autocomplete="${a}" required></label>`, otp = '<label class="fld"><b>Код от приложението</b><input class="inp" id="g-totp" inputmode="numeric" autocomplete="one-time-code" maxlength="7" required></label>';
  const form = (x, fn) => { g.innerHTML = `<form><div class="j">${jarvis}</div>${x}</form>`; const f = $('form', g); $('input', f)?.focus(); f.onsubmit = async e => { e.preventDefault(); const b = $('button.y', f); b.disabled = true; try { await fn(); } catch (x) { const p = $('#gerr'); p.textContent = x.message; p.hidden = false; } b.disabled = false; }; };
  const enter = () => { g.hidden = true; g.innerHTML = ''; S = null; M = []; listen(); };
  if (h.ready) return form(`<h1>Здравей, Семир</h1>${pw('current-password')}${otp}${err}<button class="b y">Влез</button>`, async () => { await api('login', { pw: $('#g-pw').value, totp: $('#g-totp').value }); enter(); });
  form(`<h1>Първо настройване</h1><label class="fld"><b>Код за настройване</b><input class="inp" id="g-code" autocomplete="off" required></label><p class="mut sm" style="margin-top:-8px">Показа го инсталацията на сървъра.</p><label class="fld"><b>Нова парола</b><input class="inp" id="g-pw" type="password" minlength="10" autocomplete="new-password" required></label><p class="mut sm" style="margin-top:-8px">Поне 10 знака.</p>${err}<button class="b y">Напред</button>`, async () => {
    const code = $('#g-code').value, r = await api('setup', { code, pw: $('#g-pw').value }), q = qrcode(0, 'M'); q.addData(r.uri); q.make();
    form(`<h1>Втора защита</h1><p>Сканирай с Google Authenticator или с Passwords на iPhone. Ако си на телефона, <a href="${esc(r.uri)}">отвори го оттук</a>.</p><div class="qr">${q.createSvgTag({ scalable: true })}</div><p class="mut sm">Или въведи ръчно: <code>${esc(r.secret)}</code></p>${otp}${err}<button class="b y">Готово</button>`, async () => { await api('confirm', { code, totp: $('#g-totp').value }); enter(); });
  });
}
/* ---- какво дава този файл на oshte.js ----
   sheet(k, v)     рисува лист. Извикан пак за отворения лист, налива новото върху старото: фокусът, превъртането и пуснатото видео остават, а полетата стават каквито са в HTML-а. Затова първо прочети формата.
   sheet(k, v, 1)  същото, но написаното в полетата не се пипа.
   blocks.live     листове, които се опресняват при ново състояние, но само ако в тях няма фокус в поле и недописан текст.
   Чернови         за листовете оттук. Листовете от oshte.js си ги пазят сами.
   Действия        щом пращат нещо, връщат обещанието си: докато не свърши и още 700 мс същият бутон не се натиска втори път.
   once2(b, т)     true чак при второто докосване на същия бутон в рамките на 4 секунди.
   Файлове         trayH(ключ) е полето с файлове, files(ключ) са качените им номера, пускането и поставянето работят сами. */
Object.assign(SH, SH2); Object.assign(act, act2);
export { S, U, cur, $, $$, esc, ic, I, C, K, KN, L, D, TIERN, TR, api, go$, toast, submit, fail, val, sheet, again, render, go, hd, inp, area, sel, sel2, save, sw, cta, row, head, ph, empty, face, av, jarvis, md, ago, plural, get, ap, dev, kindOf, byKind, isWin, ag, clients, clientS, chatLi, taskLi, taskC, filesH, ferr, W, runs, num, mname, mlabel, tmodel, bmodel, theme, paint, voice, setVoice, copyText, stT, once2, upload, trayH, files, more1, fold };
$('#face').innerHTML = jarvis; document.fonts?.ready.then(() => S && wires()); backDraft(); grow(); if (vv) fit();
const start = () => api('hello').then(h => { $('#net').hidden = true; h.in ? listen() : gate(); }).catch(() => { $('#net').hidden = false; setTimeout(start, 4000); }); start();
