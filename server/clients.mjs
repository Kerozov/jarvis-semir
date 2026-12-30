// Досиетата на клиентите: Семир ги попълва веднъж и всеки бот тръгва от тях.
// Името се познава само при точно съвпадение, без главни букви, кавички и „ООД“: сбъркан клиент е по-лошо от нов клиент.
import { id } from './db.mjs';

const line = s => String(s ?? '').replace(/\s+/g, ' ').trim();
const text = s => String(s ?? '').replace(/\r\n?/g, '\n').replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trim();
const norm = s => { const v = line(s).normalize('NFC').toLowerCase(); return line(v.replace(/[„“”"'«»‘’`,]/g, ' ')).replace(/ (оод|еоод|ад|еад|ood|eood|ltd)\.?$/, '') || v; };
const names = c => [c.name, ...c.alias.split(',').map(line).filter(Boolean)];
// Дадено име -> името от досието, а ако няма такова досие, същият текст. Действащите клиенти са преди архивираните.
export const namer = db => {
  const m = new Map(); for (const c of db.all('SELECT name,alias FROM clients ORDER BY gone,created')) for (const n of names(c)) if (!m.has(norm(n))) m.set(norm(n), c.name);
  return s => m.get(norm(s)) ?? line(s);
};
// Две имена са един и същ клиент, ако ключът им е еднакъв. Без клиент ключът е ''.
export const clientKey = db => { const n = namer(db); return s => norm(n(s)); };
// Всички имена, с които е записван този клиент.
export function aka(db, client) { const key = clientKey(db), k = key(client); return !k ? [] : [line(client), ...db.all('SELECT name,alias FROM clients').filter(c => key(c.name) === k).flatMap(names)]; }

// Колкото се събира в указанията на бота. Над това се казва, вместо част от правилата тихо да изчезне.
const PARTS = [['about', 'За какво е', 2000], ['rules', 'Правила на марката', 3000], ['rivals', 'Конкуренти', 600]], LINKS = 20;
const words = s => norm(s).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const FILL = `Само четене. Намери папката на клиента и документа „Прогрес и решения“ за него и събери сведенията за досието му: с какво се занимава, правилата на марката (тон, обръщение, забранени думи, цветове), адресите на сайта, страниците, рекламния акаунт и папката, и конкурентите.
Накрая извикай client_card само с това, което си видял в документите. Ако в досието горе вече има нещо, подай само новото. Каквото не намериш, остави празно и не го измисляй. Семир ще го прегледа и ще реши. После приключи с finish.`;

export function makeClients(db, { changed, createTask }) {
  const all = () => db.all('SELECT * FROM clients ORDER BY gone,created');
  const byId = i => db.get('SELECT * FROM clients WHERE id=?', String(i ?? ''));
  const byName = s => { const k = norm(s); return k ? all().find(c => names(c).some(n => norm(n) === k)) : undefined; };
  // Пита се за всеки ред от паметта, затова списъкът се чете веднъж и важи само до края на текущото действие.
  let known = null; const name = s => { if (!known) { known = namer(db); queueMicrotask(() => { known = null; }); } return known(s); };
  const wrote = () => { known = null; changed(); };

  // Връзките идват като списък или като редове „име, адрес“.
  function links(v) {
    const l = (Array.isArray(v) ? v : String(v ?? '').split('\n')).map(x => { if (x && typeof x === 'object') return { name: line(x.name), url: line(x.url) }; const s = line(x), u = /https?:\/\/[^\s,;]+/i.exec(s)?.[0] || ''; return { name: line(s.replace(u, ' ').replace(/^[\s,;:–-]+|[\s,;:–-]+$/g, '')), url: u }; }).filter(x => x.name || x.url);
    for (const x of l) {
      let u; try { u = new URL(x.url); } catch { /* долу */ }
      if (!/^https?:$/.test(u?.protocol) || /\s/.test(x.url)) return { e: `Адресът трябва да започва с https://${x.name ? `. Виж „${x.name.slice(0, 60)}“` : ''}.` };
      if (x.url.length > 500) return { e: 'Един от адресите е твърде дълъг.' };
      x.name = x.name.slice(0, 60) || u.hostname;
    }
    return l.length > LINKS ? { e: `Събират се до ${LINKS} връзки.` } : { l };
  }
  // Проверява полетата, които са подадени. Неподадените не се пипат.
  function clean(b) {
    const x = {};
    for (const [k, t, max] of PARTS) if (b[k] !== undefined) { x[k] = text(b[k]); if (x[k].length > max) return { e: `„${t}“ е ${x[k].length} знака, а се събират ${max}. Съкрати го малко.` }; }
    if (b.links !== undefined) { const r = links(b.links); if (r.e) return r; x.links = JSON.stringify(r.l); }
    return { x };
  }
  function save(b) {
    const old = b.id ? byId(b.id) : null; if (b.id && !old) return 'Няма такъв клиент.';
    const nm = line(b.name ?? old?.name); if (!/[\p{L}\p{N}]/u.test(nm)) return 'Напиши името на клиента.'; if (nm.length > 60) return 'Името на клиента е до 60 знака.';
    const c = clean(b); if (c.e) return c.e;
    // Старото име остава като друго име, за да не се откъснат старите задачи и чатове.
    const alias = [...String(b.alias ?? old?.alias ?? '').split(/[,\n]/), ...(old ? [old.name.replaceAll(',', ' ')] : [])].map(line).filter((n, i, l) => n && norm(n) !== norm(nm) && l.findIndex(m => norm(m) === norm(n)) === i);
    if (alias.join(', ').length > 600) return 'Другите имена са твърде много.';
    const x = { name: nm, alias: alias.join(', '), ...c.x }, mine = [nm, ...alias].map(norm), other = all().find(c => c.id !== old?.id && names(c).some(n => mine.includes(norm(n))));
    if (other && !old && Object.entries(x).every(([k, v]) => other[k] === v) && !other.gone) return '';   // второ натискане на „Запази“
    if (other) return `Вече има клиент с това име: ${other.name}.${other.gone ? ' Той е в архива. Върни го оттам.' : ''}`;
    if (old) db.update('clients', old.id, { ...x, at: Date.now() }); else db.insert('clients', { id: id(6), ...x, created: Date.now(), at: Date.now() });
    wrote(); return '';
  }
  function off(cid, on) { const c = byId(cid); if (!c) return 'Няма такъв клиент.'; db.update('clients', c.id, { gone: on ? 0 : 1, at: Date.now() }); wrote(); return ''; }

  function block(client) {
    const c = byName(client); if (!c || c.gone) return '';
    const l = JSON.parse(c.links), parts = [c.about && `За какво е: ${c.about}`, c.rules && `ПРАВИЛА НА МАРКАТА (спазвай ги)\n${c.rules}`, l.length && `ВРЪЗКИ\n${l.map(x => `- ${x.name}: ${x.url}`).join('\n')}`, c.rivals && `КОНКУРЕНТИ\n${c.rivals}`].filter(Boolean);
    return parts.length ? `КЛИЕНТЪТ: ${c.name}\n${parts.join('\n')}` : '';
  }
  function promptLine() {
    const l = all().filter(c => !c.gone).slice(0, 60);
    return l.length ? `КЛИЕНТИ (пиши името точно така): ${l.map(c => c.name + (c.alias ? ` (още: ${c.alias})` : '')).join('; ')}` : '';
  }
  // Приема номер на досие или име на клиент, който още няма досие.
  function fill(v) {
    const n = byId(v)?.name || name(v); if (!n) return 'Първо кажи за кой клиент.';
    const title = `Досие на ${n}`.slice(0, 120); if (db.get("SELECT 1 FROM tasks WHERE title=? AND status IN('queue','run','wait','pause')", title)) return 'Вече се попълва. Ще ти го покажа за преглед.';
    createTask({ title, brief: FILL, client: n, bot: 'strat' }); return '';
  }

  /* ---------- предложение от бот ---------- */
  // Предложеното само се добавя под написаното от Семир, никога не го сменя. Така и промяна от него междувременно остава.
  const fresh = (old, add) => { const had = new Set(old.split('\n').map(words)); return text(add.split('\n').filter(l => !words(l) || !had.has(words(l))).join('\n')); };
  function added(c, x) {
    const p = {}; for (const [k] of PARTS) if (x[k]) { const v = fresh(c?.[k] || '', x[k]); if (v) p[k] = v; }
    const had = new Set(JSON.parse(c?.links || '[]').map(l => l.url)), l = JSON.parse(x.links || '[]').filter((l, i, a) => !had.has(l.url) && a.findIndex(m => m.url === l.url) === i); if (l.length) p.links = l;
    return p;
  }
  function merged(c, p) {
    const o = {}; for (const [k] of PARTS) if (p[k]) o[k] = [c?.[k], p[k]].filter(Boolean).join('\n');
    if (p.links) o.links = [...JSON.parse(c?.links || '[]'), ...p.links]; return clean(o);
  }
  function card(t, args) {
    if (t.safe) return { e: 'В задача с чужд текст досието не се пипа. Кажи го на Семир във finish.' };
    const n = name(t.client); if (!n) return { e: 'Тази задача е без клиент, затова няма чие досие да се попълни.' };
    const a = clean({ about: args?.about, rules: args?.rules, rivals: args?.rivals, links: args?.links }); if (a.e) return a;
    const c = byName(n), p = added(c, a.x); if (!Object.keys(p).length) return { e: 'Няма нищо ново за досието.' };
    const m = merged(c, p); if (m.e) return { e: `Заедно с това, което вече е в досието: ${m.e}` };
    const old = c && (PARTS.some(([k]) => c[k]) || c.links !== '[]');
    return { title: `Досието на ${n}`.slice(0, 140), patch: JSON.stringify(p),
      body: `${old ? 'Написаното досега остава. Под него ще добавя:' : 'Ще запиша това и всички ботове ще го ползват:'}\n\n${[...PARTS.filter(([k]) => p[k]).map(([k, t]) => `${t.toUpperCase()}\n${p[k]}`), p.links && `ВРЪЗКИ\n${p.links.map(l => `- ${l.name}: ${l.url}`).join('\n')}`].filter(Boolean).join('\n\n')}` };
  }
  // Вика се само след „Одобри“ от Семир. Връща false, ако вече не може да се запише.
  function apply(patch, client) {
    try {
      let x = patch; while (typeof x === 'string') x = JSON.parse(x);
      const n = name(client), a = clean({ about: x.about, rules: x.rules, rivals: x.rivals, links: x.links }); if (!n || a.e) return false;
      const c = byName(n), m = merged(c, added(c, a.x)); if (m.e) return false;
      if (c) db.update('clients', c.id, { ...m.x, at: Date.now() }); else db.insert('clients', { id: id(6), name: n.slice(0, 60), ...m.x, created: Date.now(), at: Date.now() });
      wrote(); return true;
    } catch { return false; }
  }
  const state = () => all().map(c => ({ id: c.id, n: c.name, alias: c.alias, about: c.about, rules: c.rules, links: JSON.parse(c.links), rivals: c.rivals, gone: !!c.gone }));
  return { name, block, promptLine, save, off, fill, card, apply, state };
}
