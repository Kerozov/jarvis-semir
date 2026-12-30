// Търсене в задачите, файловете и паметта. Без модел и без пакети.
// SQLite не знае, че „ЛЕНДИНГ“ и „лендинг“ са една дума, а още по-малко „оферти“ и „офертата“. Затова се сравнява тук.
import { clientKey, aka } from './clients.mjs';

const J = JSON.parse, WORD = /[a-z0-9\u00c0-\u00d6\u00d8-\u00f6\u00f8-\u024f\u0370-\u052f]+/g;   // пет пъти по-бързо от \p{L}, а текстовете са на кирилица и латиница
const cut = (s, n) => { s = String(s ?? '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
const plain = s => String(s ?? '').normalize('NFKC').toLowerCase();
export const same = (a, b) => { const f = s => plain(s).replace(/\s+/g, ' ').trim().replace(/[\s.!?…,;:]+$/, ''); return f(a) === f(b); };

// Всичко се свежда до латиница, за да се намират „Родоп“ и „Rodop“, „Скул“ и „Skool“.
const LAT = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ж: 'zh', з: 'z', и: 'i', й: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sht', ъ: 'a', ь: 'i', ю: 'iu', я: 'ia' };
// Думи, които на английски се пишат иначе, а в имената на файлове са на английски: „banner.png“, „landing.html“.
const EN = new Map(Object.entries({ landing: 'лендинг', email: 'имейл', design: 'дизайн', banner: 'банер', facebook: 'фейсбук', creative: 'криейтив' }));
const lat = w => [...(EN.get(w) || w)].map(c => LAT[c] ?? c).join('').replace(/oo/g, 'u').replace(/[yj]/g, 'i').replace(/w/g, 'v').replace(/x/g, 'ks').replace(/c(?=[eiv])/g, 'ts').replace(/c(?!h)/g, 'k');
const STOP = new Set('и на за от да се с в във със по не ли че но а ако като към при или то са съм си е този тази това тези един една едно как какво какъв кой коя кое кога къде има няма беше бъде ще аз ти той тя ние вие те ми му ги го ме те я ни ви им до още само вече моля искам дай направи прави нов нова ново нови the a an of to for and in on is'.split(' ').map(lat));
// Окончанията за членуване и множествено число: „цена“, „цените“ и „цената“ имат общ корен.
const ENDS = ['a', 'ia', 'i', 'e', 'o', 'at', 'iat', 'ta', 'to', 'te', 'ite', 'ata', 'iata', 'eto', 'oto', 'ove', 'ovete', 'iia', 'iiat'];
const forms = w => [w, ...ENDS.filter(e => w.endsWith(e) && w.length - e.length >= (e.startsWith('ii') ? 4 : 3)).map(e => w.slice(0, -e.length))];
const bits = s => [...new Set((plain(s).match(WORD) || []).map(lat))].filter(w => w.length > 1), words = s => bits(s).filter(w => !STOP.has(w));
export const stems = s => [...new Set(words(s).flatMap(forms))];
const heads = (w, from) => Array.from({ length: Math.max(0, w.length - from) }, (_, i) => w.slice(0, from + i));

// Кои думи от въпроса ги има в даден текст. typed = той още пише, затова стига и началото на думата.
export function matcher(q, typed = false) {
  const Q = words(q), F = new Map(), P = new Map(), R = new Map(), memo = new Map(), NONE = [];
  if (typed && !Q.length && bits(q).length === 1) Q.push(...bits(q));   // „ли“ може да е началото на „Липа“
  const put = (m, k, i) => m.has(k) ? m.get(k).push(i) : m.set(k, [i]);
  Q.forEach((w, i) => { for (const f of forms(w)) put(F, f, i); for (const h of heads(w, 6)) put(P, h, i); if (typed) put(R, w, i); });
  // Думите в текстовете се повтарят, затова отговорът за всяка се помни.
  const look = raw => {
    let r = memo.get(raw); if (r) return r;
    const w = lat(raw), s = new Set(); for (const f of forms(w)) for (const m of [F, P]) for (const i of m.get(f) || NONE) s.add(i);
    for (const h of heads(w, 6)) for (const i of F.get(h) || NONE) s.add(i);
    if (typed) for (const h of heads(w, 2)) for (const i of R.get(h) || NONE) s.add(i);
    memo.set(raw, r = s.size ? [...s] : NONE); return r;
  };
  return { n: Q.length, hit: text => { const s = new Set(); if (Q.length) for (const w of plain(text).match(WORD) || NONE) for (const i of look(w)) s.add(i); return s; } };
}
// rows: [{ h: заглавие и клиент, b: текст, k: тежест }]. Рядката дума тежи повече, а дума в заглавието двойно.
// Връща [{ x, s, got }]: s е каква част от въпроса е намерена (до 2), got е колко думи.
function score(rows, q, typed) {
  const Q = matcher(q, typed), D = rows.map(x => { const h = Q.hit(x.h), b = Q.hit(x.b); return { x, h, all: h.union(b) }; });
  const df = Array(Q.n).fill(0); for (const d of D) for (const i of d.all) df[i]++;
  const w = df.map(c => Math.log(1 + D.length / (1 + c))), total = w.reduce((a, b) => a + b, 0) || 1;
  return { n: Q.n, l: D.map(d => { let s = 0; for (const i of d.all) s += w[i] * (d.h.has(i) ? 2 : 1); return { x: d.x, got: d.all.size, top: d.h.size, s: s / total * (d.x.k || 1) }; }) };
}
// Еднакво добрите остават в реда, в който са дадени: по-новото е първо.
const best = (rows, q, min, n) => score(rows, q).l.filter(d => d.got && d.s >= min).sort((a, b) => b.s - a.s).slice(0, n).map(d => d.x);
// За екрана: до две думи трябва да ги има всичките, при повече поне 60%.
function typedBest(rows, q, n = 8) { const r = score(rows, q, true), need = r.n < 3 ? r.n : Math.ceil(r.n * .6); return r.n ? r.l.filter(d => d.got >= need).sort((a, b) => b.s - a.s).slice(0, n).map(d => d.x) : []; }

const HIS = new Set(['Семир', 'Поправка']);   // казаното от него, за разлика от бележките на ботовете
const DATE = new Intl.DateTimeFormat('en-GB', { timeZone: process.env.JARVIS_TZ || 'Europe/Sofia', day: '2-digit', month: '2-digit', year: 'numeric' });
const date = at => DATE.format(at || 0).replaceAll('/', '.');

// Дали в текста е споменат друг клиент. Такъв текст не отива при този клиент, дори да е записан без клиент.
export function strangers(db, client) {
  const key = clientKey(db), mine = key(client), own = aka(db, client), all = new Set([...db.all('SELECT name,alias FROM clients').flatMap(c => [c.name, ...c.alias.split(',')]), ...db.all("SELECT DISTINCT client FROM tasks WHERE client<>''").map(t => t.client)]);
  // При клиент „Бор Дизайн“ думата „Бор“ е за него, дори да има и друг клиент „Бор“.
  const l = [...all].filter(n => key(n) && key(n) !== mine).map(n => matcher(n)).filter(m => m.n && !own.some(o => m.hit(o).size === m.n));
  return text => l.some(m => m.hit(text).size === m.n);
}

export function makeFind(db) {
  // Търсачката на Семир: вижда всичко негово, и архива. В текста на чатовете не търси.
  function find(q) {
    q = String(q ?? '').slice(0, 200); const like = (rows, f, out) => typedBest(rows.map(r => ({ r, ...f(r) })), q).map(x => out(x.r));
    const seen = new Set(), feeds = db.cfg('feeds', {});
    return {
      tasks: like(db.all('SELECT id,title,client,bot,status,finished,last,safe,substr(summary,1,1000) sum,substr(brief,1,500) brief FROM tasks WHERE quiet=0 ORDER BY created DESC LIMIT 5000'),
        t => ({ h: `${t.title} ${t.client}`, b: t.sum + (t.safe ? '' : ' ' + t.brief) }), t => ({ id: t.id, t: t.title, c: t.client, a: t.bot, s: t.status, fin: t.finished || 0, x: cut(t.sum || t.last, 160) })),
      files: like(db.all('SELECT f.id,f.name,f.mime,f.size,f.at,f.task,t.title,t.client FROM files f LEFT JOIN tasks t ON t.id=f.task ORDER BY f.at DESC LIMIT 5000').filter(f => { const k = f.task + '/' + f.name; return !f.task || !seen.has(k) && seen.add(k); }),
        f => ({ h: `${f.name} ${f.client || ''}`, b: f.title || '' }), f => ({ id: f.id, name: f.name, mime: f.mime, size: f.size, at: f.at, task: f.task || '', t: f.title || '', c: f.client || '' })),
      mem: like(db.all('SELECT id,text,client,archived FROM memory ORDER BY archived,at DESC'), m => ({ h: `${m.text} ${m.client}`, b: '', k: m.archived ? .5 : 1 }), m => ({ id: m.id, text: m.text, c: m.client, off: !!m.archived })),
      week: like(db.all('SELECT id,title,brief,client,day,time,on_ FROM schedules WHERE gone=0 ORDER BY day,time'), s => ({ h: `${s.title} ${s.client}`, b: s.brief }), s => ({ id: s.id, t: s.title, day: s.day, time: s.time, c: s.client, on: !!s.on_ })),
      autos: like(db.all('SELECT id,name,act,on_ FROM autos WHERE gone=0 ORDER BY created DESC'), a => ({ h: a.name, b: stepsText(a.act) }), a => ({ id: a.id, n: a.name, on: !!a.on_ })),
      chats: like(db.all('SELECT id,name,src,phone,client FROM chats ORDER BY watch DESC,recent DESC').filter(c => feeds[c.src]), c => ({ h: `${c.name} ${c.client}`, b: c.phone }), c => ({ id: c.id, n: c.name, src: c.src })),
    };
  }
  const stepsText = act => { const a = J(act); return [a, ...(Array.isArray(a.next) ? a.next : [])].map(s => s.brief || s.text || '').join(' '); };

  // Това получава бот, който търси. Затворена задача (в нея има чужд текст) вижда само своя клиент или своя чат,
  // за да не може човек отвън да измъкне през бота работа за друг.
  function recall(t, query) {
    const key = clientKey(db), mine = key(t.client), q = String(query ?? '').slice(0, 1000), other = t.safe ? strangers(db, t.client) : () => false;
    const mem = db.all('SELECT text,client FROM memory WHERE archived=0 ORDER BY at DESC').filter(m => m.client ? key(m.client) === mine : !other(m.text));
    const mayRead = r => !t.safe || r.parent === t.id || (r.client ? key(r.client) === mine : r.safe ? !!r.chat && r.chat === t.chat : !other(`${r.title} ${r.summary}`));
    const done = db.all("SELECT id,title,client,chat,safe,parent,finished,substr(summary,1,3000) summary FROM tasks WHERE status='done' AND quiet=0 AND id<>? AND safe<=? ORDER BY finished DESC LIMIT 1500", t.id, t.safe ? 1 : 0).filter(mayRead);
    const m = best(mem.map(m => ({ m, h: m.text, b: m.client })), q, .2, 6).map(x => `- ${x.m.client ? x.m.client + ': ' : ''}${x.m.text}`);
    const d = best(done.map(r => ({ r, h: `${r.title} ${r.client}`, b: r.summary, k: mine && key(r.client) === mine ? 1.5 : 1 })), q, .2, 6).map(({ r }) => {
      const f = [...new Set(db.all('SELECT name FROM files WHERE task=? ORDER BY at DESC LIMIT 30', r.id).map(f => cut(f.name, 80)))].slice(0, 8);
      return `- [${[date(r.finished), r.client].filter(Boolean).join(', ')}] ${r.title}: ${cut(r.summary, 500) || 'без описание'}${f.length ? ` Файлове: ${f.join(', ')}` : ''}`;
    });
    return [m.length && `ПАМЕТ\n${m.join('\n')}`, d.length && `СВЪРШЕНИ ЗАДАЧИ\n${d.join('\n')}`].filter(Boolean).join('\n\n') || 'Няма нищо записано за това.';
  }
  // Най-важните редове от паметта. Каквото Семир сам е поискал да се помни, остава винаги, колкото и бележки да добавят ботовете.
  // Кои редове може да вижда задачата, решава този, който вика.
  function relevant(rows, text, n) {
    const own = rows.filter(m => HIS.has(m.source)), rest = rows.filter(m => !HIS.has(m.source)).sort((a, b) => b.at - a.at);
    const more = score(rest.map(m => ({ m, h: m.text, b: m.client, plus: (m.client ? .5 : 0) + (m.source === 'Командният център' ? .3 : 0) })), text).l.sort((a, b) => b.s + b.x.plus - a.s - a.x.plus).map(d => d.x.m);
    return [...own, ...more.slice(0, Math.max(0, n - own.length))];
  }
  // Готова работа по същото за същия клиент, за да не се започва от нулата.
  function similar(t) {
    const key = clientKey(db), mine = key(t.client); if (t.safe || !mine) return '';
    const rows = db.all("SELECT id,title,client,finished,summary FROM tasks WHERE status='done' AND quiet=0 AND safe=0 AND client<>'' AND id<>? ORDER BY finished DESC LIMIT 1500", t.id).filter(r => key(r.client) === mine);
    // Името на клиента е във всяко негово заглавие и не казва нищо.
    const own = matcher(aka(db, t.client).join(' ')), q = String(t.title).split(/[^\p{L}\p{N}]+/u).filter(w => !own.hit(w).size).join(' ');
    const f = score(rows.map(r => ({ r, h: r.title, b: r.summary })), q), l = f.l.filter(d => d.top && d.top >= f.n / 3).sort((a, b) => b.s - a.s).slice(0, 2);
    return l.length ? `ПОДОБНА СВЪРШЕНА РАБОТА\n${l.map(({ x: { r } }) => `- [${date(r.finished)}] ${r.title}: ${cut(r.summary, 200) || 'без описание'}`).join('\n')}\nЗа подробности ползвай recall.` : '';
  }
  return { find, recall, relevant, similar };
}
