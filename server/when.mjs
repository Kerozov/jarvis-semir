// Време на български: разбира „утре в 10“ и казва „в събота, 2 януари, в 10:00“. Чисти функции, без база и без свой часовник.
// Грешна дата е по-лоша от въпрос: при два възможни смисъла пита ({ ask }), а неясното оставя на модела (null).
const MIN = 60e3, H = 36e5, DAY = 864e5;
export const WDAYS = ['понеделник', 'вторник', 'сряда', 'четвъртък', 'петък', 'събота', 'неделя'];
export const MONTHS = ['януари', 'февруари', 'март', 'април', 'май', 'юни', 'юли', 'август', 'септември', 'октомври', 'ноември', 'декември'];
const two = n => String(n).padStart(2, '0');

/* ---------- часови зони ---------- */
const fmts = new Map();
export function parts(at, tz) {
  let f = fmts.get(tz); if (!f) fmts.set(tz, f = new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23' }));
  const p = Object.fromEntries(f.formatToParts(at).map(x => [x.type, +x.value])); return { y: p.year, m: p.month, d: p.day, h: p.hour, mi: p.minute, s: p.second };
}
// g е местният час, записан като UTC. Мери се разликата ден преди и ден след него: часът, който го няма през март,
// отива напред (03:30 става 04:30), а от повторения през октомври се взима първият.
function wall(g, tz) {
  const off = at => { const p = parts(at, tz); return Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s) - at; };
  const a = g - off(g - DAY), b = g - off(g + DAY); return a + off(a) === g || b + off(b) !== g ? a : b;
}
// NaN за дата или час, които не съществуват: 31 април не става 1 май.
export function localToUtc(y, m, d, h, mi, tz) {
  const g = Date.UTC(y, m - 1, d, h, mi), x = new Date(g);
  return x.getUTCFullYear() === y && x.getUTCMonth() === m - 1 && x.getUTCDate() === d && x.getUTCHours() === h && x.getUTCMinutes() === mi ? wall(g, tz) : NaN;
}
// Денят като число: полунощ по UTC. Така събирането на дни не зависи от лятното време.
export const dayOf = (at, tz) => { const p = parts(at, tz); return Date.UTC(p.y, p.m - 1, p.d); };
const wdOf = day => (new Date(day).getUTCDay() + 6) % 7;
export const onDay = wd => (wd === 1 ? 'във ' : 'в ') + WDAYS[wd];

/* ---------- как се казва ---------- */
export function sayWhen(at, now, tz) {
  const a = parts(at, tz), day = dayOf(at, tz), left = (day - dayOf(now, tz)) / DAY;
  const date = `, ${a.d} ${MONTHS[a.m - 1]}${a.y === parts(now, tz).y ? '' : ` ${a.y} г.`},`;
  return `${left ? (left === 1 ? 'утре' : left === -1 ? 'вчера' : onDay(wdOf(day))) + date : 'днес'} в ${two(a.h)}:${two(a.mi)}`;
}
// Моделите бъркат кой ден коя дата е, затова им се дава наготово.
export const days14 = (now, tz) => Array.from({ length: 14 }, (_, i) => { const day = dayOf(now, tz) + i * DAY; return `${new Date(day).toISOString().slice(0, 10)} ${WDAYS[wdOf(day)]}${[' (днес)', ' (утре)'][i] ?? ''}`; }).join(', ');

/* ---------- какво е казал ---------- */
// \b не разбира кирилица. Краят на дума е (?!\p{L}).
export const REMIND = /^(?:(?:jarvis|джарвис|хей|ей|моля(?:\s+те)?)[\s,!.]+)*(?:напомни|подсети)\s+(?:ми|ме)(?!\p{L})(?:[\s,]+моля(?:\s+те)?(?!\p{L}))?\s*/iu;
const ASKS = /^[\s,]*(?:за\s+)?(?:какв[оиа]|какъв|ко[йяие]|кого|кога|къде|как|колко|защо|дали)(?!\p{L})/iu;   // „напомни ми какво каза Мария“ е въпрос
export const isRemind = text => REMIND.test(String(text ?? '')) && !ASKS.test(String(text).replace(REMIND, ''));

const NUM = {}; 'един два три четири пет шест седем осем девет десет'.split(' ').forEach((w, i) => { NUM[w] = i + 1; if (i < 9) for (const e of ['адесет', 'айсет']) NUM[w + (i ? 'н' : '') + e] = i + 11; });
Object.assign(NUM, { една: 1, едно: 1, две: 2 }); const HN = Object.keys(NUM).join('|');
Object.assign(NUM, { двадесет: 20, двайсет: 20, тридесет: 30, трийсет: 30, четиридесет: 40, четирийсет: 40 }); const N = Object.keys(NUM).join('|');
const num = s => NUM[s.toLowerCase()] ?? +s, MON = MONTHS.join('|');
const PART = { 'сутрин': 9, 'обяд': 12, 'следобед': 15, 'вечер': 20, 'нощ': 0 };
// Часът по частта от деня: „в 7 вечерта“ е 19, „в 12 вечерта“ е 24, тоест полунощ след този ден. NaN = не се връзват.
const HOUR = {
  'сутрин': h => h > 0 && h < 12 ? h : NaN,
  'обяд': h => h === 11 || h === 12 ? h : h > 0 && h < 4 ? h + 12 : NaN,
  'следобед': h => h > 0 && h < 8 ? h + 12 : h > 11 && h < 20 ? h : NaN,
  'вечер': h => h > 3 && h < 12 ? h + 12 : h > 15 && h < 24 ? h : h === 12 || !h ? 24 : NaN,
  'нощ': h => h > 0 && h < 6 ? h : h > 7 && h < 12 ? h + 12 : h > 19 && h < 24 ? h : h === 12 || !h ? 24 : NaN,
};
// Две различни дати или два часа са неясно (bad). „Довечера“ и „през нощта“ си говорят за същото.
const put = (a, k, v) => { if (k in a && a[k] !== v && !(a[k] === 'вечер' && v === 'нощ')) a.bad = 1; a[k] = v; };
// Всяко парче се чете само от началото на текста.
const TOK = [
  [`след\\s+(?:(\\d{1,3}|${N})\\s*|(половин)\\s+)?(минут[аи]|мин|часа?|ч|ден|дни|дена|седмиц[аи]|месеца?)(?:\\s+и\\s+(?:(половина)|(\\d{1,2}|${N})\\s*мин(?:ути)?))?`, (m, a) => {
    const u = m[3].toLowerCase(), hour = u[0] === 'ч', min = u.startsWith('мин'), n = m[2] ? 0.5 : m[1] ? num(m[1]) : 1;
    if (!n || !m[1] && /^(?:минути|часа|дни|дена|седмици|месеца)$/.test(u) || (m[2] || m[5]) && !hour || m[4] && !hour && !min) return a.bad = 1;   // „след минути“ не казва колко
    if (hour || min) put(a, 'span', (n + (m[4] ? 0.5 : 0)) * (hour ? H : MIN) + (m[5] ? num(m[5]) * MIN : 0));
    else put(a, 'day', u[0] === 'м' ? { months: n } : { days: n * (u[0] === 'с' ? 7 : 1) });
  }],
  [`(?:на\\s+)?(\\d{1,2})(?:-?(?:ви|ри|ти|ми|и))?\\s+(${MON})(?:\\s+(\\d{4}))?(?:\\s*г(?:одина|\\.)?)?`, (m, a) => put(a, 'day', { d: +m[1], m: MONTHS.indexOf(m[2].toLowerCase()) + 1, y: +m[3] || 0 })],
  ['(?:на\\s+)?(\\d{1,2})\\.(\\d{1,2})\\.(\\d{4}|\\d{2})(?:\\s*г\\.?)?|на\\s+(\\d{1,2})\\.(\\d{1,2})\\.?', (m, a) => { if (+(m[2] || m[5]) > 12) return a.bad = 1; put(a, 'day', { d: +(m[1] || m[4]), m: +(m[2] || m[5]), y: m[3] ? +m[3] + (m[3].length < 3 ? 2000 : 0) : 0 }); }],
  [`(?:в(?:ъв)?\\s+)?(${WDAYS.join('|')})`, (m, a) => put(a, 'wd', WDAYS.indexOf(m[1].toLowerCase()))],
  ['днес|утре|вдругиден', (m, a) => put(a, 'day', { days: ['днес', 'утре', 'вдругиден'].indexOf(m[0].toLowerCase()) })],
  ['довечера|тази\\s+вечер', (m, a) => { put(a, 'day', { days: 0 }); put(a, 'part', 'вечер'); }],
  ['(?:в\\s+)?полунощ', (m, a) => { put(a, 'h', 0); put(a, 'part', 'нощ'); }],
  ['сутрин(та)?|(?:на|по)\\s+(обяд)|(следобед|след\\s+обяд)|вечер(та)?|през\\s+(нощта)', (m, a) => {
    const w = m[0].toLowerCase(), k = m[2] ? 'обяд' : m[3] ? 'следобед' : m[5] ? 'нощ' : w.startsWith('с') ? 'сутрин' : 'вечер';
    put(a, 'part', k); if (w === 'сутрин' || w === 'вечер') a.bare = 1;   // „вечер“ без ден е навик, а не час
  }],
  [`((?:точно\\s+)?в(?:ъв)?\\s+)?(\\d{1,2}|${HN})(?:[:.](\\d{2}))?(\\s*(?:час(?:а|ът)?|ч)\\.?)?(?:\\s+и\\s+(половина|\\d{1,2}|${N})(?:\\s*мин(?:ути)?)?)?(?:\\s*ч(?:аса)?\\.?)?`, (m, a) => {
    if (!m[1] && !m[3] && !m[4]) return false;
    const mi = m[5] ? (/^половина$/i.test(m[5]) ? 30 : num(m[5])) : +(m[3] || 0), h = num(m[2]);
    if (h > 23 || mi > 59 || m[5] && (m[3] || mi < 5)) return a.bad = 1;
    put(a, 'h', h); a.mi = mi; if (m[2][0] === '0') a.exact = 1;   // „в 05:00“ е по часовник, „в 5“ може да е и 17
  }],
].map(([re, f]) => [new RegExp(`^(?:${re})(?![\\p{L}\\d])`, 'iu'), f]);

function read(s) {
  const a = {}; let n = 0, go = true;
  while (go) { s = s.replace(/^[\s,]+/, ''); go = TOK.some(([re, f]) => { const m = re.exec(s); if (!m || f(m, a) === false) return false; s = s.slice(m[0].length); n++; return true; }); }
  return { a, n, rest: s };
}
const MONEY = '\\s*(?:лв|лева|евро|%|€)', word = s => new RegExp(`(?<!\\p{L})(?:${s})(?!\\p{L})`, 'iu');
const DAYISH = word(`понеделни\\p{L}*|вторни\\p{L}*|сряда|сред[аи]|четвъртъ\\p{L}*|петъ[кц]\\p{L}*|събот\\p{L}*|недел\\p{L}*|днес|утре|вдругиден|довечера|${MON}|седмиц\\p{L}*|месец\\p{L}*|годин\\p{L}*|(?<![\\d.,])\\d{1,2}\\.\\d{1,2}(?!\\d|${MONEY})`);
const HOURISH = word(`(?:в(?:ъв)?|към|около|преди|след)\\s+(?:\\d{1,2}|${N})|(?<![\\d.,])\\d{1,2}[:.]\\d\\d(?!\\d|${MONEY})|\\d\\s*(?:ч|часа?)|сутрин(?:та)?|(?:на|по|след|преди)\\s+обяд|следобед|вечер(?:та)?|полунощ|през\\s+нощта|рано|късно`);
const VAGUE = word('след|преди|час(?:а|ове)?|минут\\p{L}*|дни|скоро|по-?\\s*късно|после|когато|щом|като|ако|докато|до');
const HABIT = word('всек\\p{L}*|всяк\\p{L}*|ежедневно|ежеседмично|ежемесечно|редовно|през\\s+ден|делни\\p{L}*');
// „да потвърдя срещата в петък в 10“: часът може да е на срещата, а не на напомнянето.
const OWNER = word('срещ\\p{L}*|час(?:а|ът)?|обаждан\\p{L}*|разговор\\p{L}*|уебинар\\p{L}*|събити\\p{L}*|концерт\\p{L}*|полет\\p{L}*|интервю\\p{L}*|презентаци\\p{L}*|консултаци\\p{L}*|вечеря\\p{L}*|обяда?|рожден\\p{L}*|парти\\p{L}*|преглед(?:а|ът)?|лайв\\p{L}*|демо\\p{L}*|изпит\\p{L}*|влак\\p{L}*|автобус\\p{L}*|резерваци\\p{L}*|запис(?:а|ът)?|маса(?:та)?|мач\\p{L}*|кино\\p{L}*|театър\\p{L}*|семинар\\p{L}*|обучени\\p{L}*|урок\\p{L}*|тренировк\\p{L}*|доставк\\p{L}*|срок\\p{L}*|билет\\p{L}*|хотел\\p{L}*|пътуван\\p{L}*|че|дали|кога|когато|къде|какв\\p{L}*|ко[йяе]то|които|ако|до|преди|след');
const DANGLES = /(?<!\p{L})(?:за|от|до|на|към|с(?:ъс)?|в(?:ъв)?|около|и|или)\s*$/iu;
const AFTER = new RegExp(`^(?:\\d|(?:в(?:ъв)?|на|към|около|след|преди|от|до|без|по|и|или|а|но|ако|като|когато|щом|следващ\\p{L}*|друг\\p{L}*|идн\\p{L}*|тази|този|час\\p{L}*|мин\\p{L}*|${N}|${MON})(?!\\p{L}))`, 'iu');
// Второ нареждане в същото изречение не бива да изчезне в текста на напомнянето.
const ORDERS = /(?:,|(?<!\p{L})(?:и|а|после|след\s+това))\s+(?:после\s+|също\s+)?(?:ми\s+)?(?:напомни|подсети|направи|пусни|напиши|прати|изпрати|подготви|провери|виж|намери|спри|кажи|създай|запиши|запомни|отмени|премести|обнови|качи|публикувай|смени|добави|сложи|махни|питай|попитай|покажи|дай|вземи|поправи)(?!\p{L})/iu;
const many = s => s.length > 300 || /[.!?;]\s+\S|\n\s*\S/.test(s) || ORDERS.test(s) || s.split(/(?:,|(?<!\p{L})(?:и|или|а|после))\s+/iu).slice(1).some(x => read(x).n);
const hasTime = s => [DAYISH, HOURISH, VAGUE, HABIT].some(r => r.test(s));
// „напомни ми да звънна на Иван“: ясно какво, но не и кога.
export const noTime = s => /^да(?!\p{L})/iu.test(s) && !hasTime(s) && !many(s);

// Времето в края: „да звънна на Иван утре в 10“. Взима се най-дългият край, който целият е време.
function tail(s) {
  for (const m of s.matchAll(/(?<=^|\s)(?=(?:в(?:ъв)?|на|след|днес|утре|вдругиден|довечера|тази|сутринта|следобед|вечерта|\d{1,2}[:.]\d\d)(?![\p{L}\d]))/giu)) { const r = read(s.slice(m.index)); if (r.n && /^[\s.!]*$/.test(r.rest)) return { a: r.a, before: s.slice(0, m.index).trim() }; }
  return null;
}
const dated = a => 'day' in a || 'wd' in a, clocked = a => 'h' in a || 'part' in a;

// -> { at, note, rest, dated } | { ask, opts, day, rest, dated } | null. day е денят, ако вече е ясен и се пита само за часа.
export function parseWhen(text, now, tz) {
  const s = String(text ?? '').replace(REMIND, '').trim(); if (!s || s.length > 600 || ASKS.test(s) || HABIT.test(s)) return null;
  let { a, n, rest } = read(s); if (a.bad) return null;
  if (!('span' in a) && !('h' in a && dated(a))) {
    const z = tail(rest);
    if (z) {
      if (z.a.bad || !/^да(?!\p{L})/iu.test(z.before) && z.before || DANGLES.test(z.before) || OWNER.test(z.before) || HOURISH.test(z.before) || DAYISH.test(z.before)) return null;
      if (n && ('span' in z.a || dated(a) && dated(z.a) || ['h', 'part'].some(k => k in a && k in z.a))) return null;
      a = { ...a, ...z.a }; rest = z.before; n++;
    }
  }
  if (!n) return null;
  rest = rest.replace(/^[\s,.:;!–—-]+/, '').trim();
  if (!('span' in a) && !(dated(a) && clocked(a)) && rest && !/^(?:да|за|че)(?!\p{L})/iu.test(rest)) return null;   // „в 3 банки“ не е час
  if (many(rest) || ASKS.test(rest) || AFTER.test(rest) || HOURISH.test(rest) || !('span' in a) && !dated(a) && DAYISH.test(rest)) return null;
  const r = settle(a, now, tz); return r && { ...r, rest, dated: dated(a) };
}

// Датата като число; NaN, ако я няма (31 април).
const dateOf = (y, m, d) => { const x = Date.UTC(y, m - 1, d); return new Date(x).getUTCDate() === d ? x : NaN; };
const nameOf = day => `${new Date(day).getUTCDate()} ${MONTHS[new Date(day).getUTCMonth()]}`;

function settle(a, now, tz) {
  if ('span' in a) return dated(a) || clocked(a) ? null : { at: now + a.span };
  const n = parts(now, tz), today = dayOf(now, tz), late = n.h < 4, d = a.day, time = (day, h) => wall(day + h * H + (a.mi || 0) * MIN, tz);
  const ask = (text, opts = [], day = '') => ({ ask: text, opts, day });
  // Копчетата са готови отговори, които същият код разбира. След полунощ „утре“ има два смисъла, затова тогава са с дати.
  const opt = at => { const p = parts(at, tz), day = dayOf(at, tz), left = (day - today) / DAY; return `${left > 1 || late ? `На ${nameOf(day)}${left > 180 ? ` ${p.y} г.` : ''}` : left ? 'Утре' : 'Днес'} в ${two(p.h)}:${two(p.mi)}`; };

  /* кой ден */
  let days = [today], why = '';
  if (d && 'months' in d) { const x = dateOf(n.y, n.m + d.months, n.d); if (!x) return null; days = [x]; }
  else if (d && 'days' in d) { days = [today + d.days * DAY]; if (late && d.days === 1) { days = [today, today + DAY]; why = 'Минава полунощ. '; } }
  else if (d) {
    let x = dateOf(d.y || n.y, d.m, d.d);
    if (!d.y && !(x >= today)) x = dateOf(n.y + 1, d.m, d.d);
    if (!x) return ask('Няма такава дата. За коя дата да е?');
    if (!d.y && x - today > 300 * DAY) return ask(`${nameOf(x)} вече мина. За кога да го запиша?`);   // „на 29 декември“, казано на 30: едва ли е след година
    if (x < today) return ask('Тази дата вече мина. За кога да го запиша?');
    days = [x];
  }
  if ('wd' in a && !d) { const left = (a.wd - wdOf(today) + 7) % 7; days = left ? [today + left * DAY] : [today, today + 7 * DAY]; if (!left) why = `Днес е ${WDAYS[a.wd]}. `; }
  else if ('wd' in a) { const x = days.find(x => wdOf(x) === a.wd); if (x === undefined) return ask(`${nameOf(days[0])} е ${WDAYS[wdOf(days[0])]}, а не ${WDAYS[a.wd]}. За кога да е?`); days = [x]; }

  /* кой час */
  let hs = [9], note = 'Не каза час, затова сложих 09:00.', first = false;
  if ('h' in a) {
    const part = a.part || (a.h === 0 && !(a.exact && dated(a)) ? 'нощ' : ''), h = part ? HOUR[part](a.h) : a.h; if (Number.isNaN(h)) return null;
    note = ''; hs = !part && !a.exact && h > 0 && h < 7 ? [h, h + 12] : [h];   // „в 5“ може да е и 17:00
    if (part === 'нощ' && (h === 24 || h < 6)) {   // нощта е между два дни: „в петък в 2 през нощта“ трябва да се уточни
      first = !dated(a) || days.length === 1 && days[0] === today; hs = [h % 24]; days = [...new Set(days.flatMap(x => [x, x + DAY]))];
    }
  } else if (a.part) { if (a.part === 'нощ' || a.bare && !dated(a)) return null; hs = [PART[a.part]]; note = `Не каза час, затова сложих ${two(hs[0])}:00.`; }
  else if (days.length === 1 && days[0] === today) return ask('В колко часа днес?', ['След 1 час', ...(n.h < 17 ? ['Днес в 18:00'] : [])], onDate(today));
  if (a.part === 'сутрин' && !dated(a) && n.h >= 12) days = [today + DAY];   // казано следобед, „сутринта“ е утрешната

  const all = days.flatMap(x => hs.map(h => time(x, h))).filter(t => t > now).sort((x, y) => x - y);
  if (all.length > 1 && !first) { const [x, y] = all.map(opt); return ask(`${why}${x} или ${y[0].toLowerCase() + y.slice(1)}?`, [x, y], dated(a) && days.length === 1 ? onDate(days[0]) : ''); }
  if (all.length) return { at: all[0], note };
  const h = hs.at(-1), again = h > 6 && h < 12 && !a.part ? [time(today, h + 12)].filter(t => t > now) : [];
  return ask(`${two(h)}:${two(a.mi || 0)} вече мина. За кога да го запиша?`, [...again, ...hs.map(x => time(today + DAY, x))].slice(0, 2).map(opt));
}
const onDate = day => { const x = new Date(day); return `на ${x.getUTCDate()}.${x.getUTCMonth() + 1}.${x.getUTCFullYear()}`; };
