// Пазачът на страниците: местен сървър вместо интернет, часовник и адреси от теста.   node --no-warnings test/watch.mjs
import { createServer } from 'node:http'; import { mkdtempSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; import { gzipSync } from 'node:zlib'; import { createServer as tcp } from 'node:net';
import { openDb } from '../server/db.mjs'; import { makeWatch, refuse, inner, hasWord } from '../server/watch.mjs'; import { makeClients } from '../server/clients.mjs';

let bad = 0, n = 0; const ok = (c, t, x) => { n++; if (!c) { bad++; console.log('✗ ПРОВАЛ', t, x === undefined ? '' : JSON.stringify(x)); } };
const D = mkdtempSync(join(tmpdir(), 'watch-')); process.on('exit', () => rmSync(D, { recursive: true, force: true }));
const PORT = 26011, MIN = 60e3; let k = 0;
/* страниците: отговорът на всеки адрес се сменя от теста */
const page = {}, seen = []; const srv = createServer((q, r) => { seen.push(q.headers.host + q.url); const f = page[q.url] ?? page[q.headers.host.split(':')[0]] ?? 200; if (typeof f === 'function') return f(q, r); r.statusCode = f; r.end('<h1>Страница</h1>'); });
await new Promise(r => srv.listen(PORT, '127.0.0.1', r));
const body = (s, h = {}) => (q, r) => { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8', ...h }); r.end(s); };
const go = to => (q, r) => { r.writeHead(302, { location: Buffer.from(to).toString('latin1') }); r.end(); };
/* в теста само *.primer.bg води към местния сървър */
const lookup = (h, o, cb) => /\.primer\.bg$/.test(h) ? cb(null, [{ address: '127.0.0.1', family: 4 }]) : h === 'vutre.bg' ? cb(null, [{ address: '192.168.1.1', family: 4 }]) : h === 'dve.bg' ? cb(null, [{ address: '93.184.216.34', family: 4 }, { address: '::ffff:10.0.0.1', family: 6 }]) : cb(Object.assign(new Error('x'), { code: 'ENOTFOUND' }));
const U = (h, p = '/') => `http://${h}.primer.bg:${PORT}${p}`;
function kit(x = {}, db = openDb(join(D, String(++k)))) {
  const s = { db, now: Date.parse('2026-12-28T08:00:00Z'), said: [], sent: [], fired: [], net: true, asked: 0 };
  s.make = () => makeWatch(db, { say: (t, kind, data) => s.said.push(t), notify: (t, x) => { s.sent.push(t); s.x = x; }, changed: () => {}, fire: w => { s.fired.push(w); } }, { allow: h => /\.primer\.bg$/.test(h), now: () => s.now, every: 5 * MIN, lookup, online: async () => { s.asked++; return s.net; }, ...x });
  s.w = s.make(); s.round = async (m = 5) => { s.now += m * MIN; await s.w.tick(); }; s.take = () => s.said.splice(0); s.row = i => db.get('SELECT * FROM sites WHERE id=?', i ?? s.w.state()[0].id); return s;
}

/* ---------- кое изобщо може да се отваря ---------- */
for (const u of ['file:///etc/passwd', 'ftp://lipa.bg', 'javascript:alert(1)', 'http://localhost/', 'http://127.0.0.1/', 'http://127.1/', 'http://2130706433/', 'http://0x7f.1/', 'http://[::1]/', 'http://[::ffff:127.0.0.1]/', 'http://192.168.1.1/', 'http://93.184.216.34/', 'http://nas.local/', 'http://a.localhost./', 'http://x.internal/', 'http://ruter/', 'http://ivan:tayna@lipa.bg/', 'нещо', '']) ok(refuse(u), 'отказан адрес ' + u, refuse(u));
for (const u of ['https://lipa.bg', 'http://липа.бг/промо?x=1', 'https://lipa.bg:8443/a']) ok(refuse(u) === '', 'приет адрес ' + u, refuse(u));
for (const a of ['10.1.2.3', '127.0.0.1', '169.254.169.254', '172.16.0.1', '172.31.255.255', '192.168.0.1', '100.64.0.1', '0.0.0.0', '::1', '::', 'fc00::1', 'fd12::1', 'fe80::1%en0', '::ffff:192.168.1.1', '64:ff9b::7f00:1', '64:ff9b::a00:1', '64:ff9b::1', '64:ff9b:1::1:1']) ok(inner(a), 'вътрешен ' + a); for (const a of ['93.184.216.34', '172.32.0.1', '100.128.0.1', '2606:4700::1111', '64:ff9b::5db8:d822']) ok(!inner(a), 'външен ' + a);

/* ---------- добавяне ---------- */
{
  const s = kit(), { w } = s; makeClients(s.db, { changed() {}, createTask() {} }).save({ name: 'Липа Мебели', alias: 'Липа' });
  ok((await w.add({ url: '' })).e && (await w.add({ url: 'http://127.0.0.1:26011/' })).e && (await w.add({ url: 'file:///x' })).e && (await w.add({ url: 'localhost:26011' })).e, 'грешни адреси се отказват'); ok(/вътрешен/.test((await w.add({ url: 'http://vutre.bg/' })).e) && /вътрешен/.test((await w.add({ url: 'http://dve.bg/' })).e) && !w.state().length, 'име, което води към вътрешната мрежа, не се добавя');
  page['/skok'] = go(`http://127.0.0.1:${PORT}/tayna`); seen.length = 0; ok(/препраща към адрес, който не отварям/.test((await w.add({ url: U('a', '/skok') })).e) && !seen.some(x => x.includes('tayna')), 'препращане навътре не се следва', seen);
  let r = await w.add({ url: U('ok'), client: ' липа ', must: '' }); ok(/Отваря се нормално/.test(r.text) && w.state()[0].c === 'Липа Мебели' && w.state()[0].ok === s.now && w.state()[0].at === s.now, 'добавена и клиентът е разпознат', [r, w.state()]); ok(/вече се следи/.test((await w.add({ url: U('ok').slice(0, -1) + '#x' })).e), 'същата страница втори път');
  r = await w.add({ url: `star.primer.bg:${PORT}/a` }); ok(/нормално/.test(r.text) && w.state().some(x => x.url === U('star', '/a')), 'без https:// се пробва и старият http', r); w.off(w.state().find(x => /star/.test(x.url)).id);
  const two = await Promise.all([w.add({ url: U('dva') }), w.add({ url: U('dva') })]); ok(two.filter(x => x.text).length === 1 && w.state().length === 2, 'двойно натискане добавя една', two);
  page['bad.primer.bg'] = 503; r = await w.add({ url: U('bad') }); ok(/Добавих я, но сега има проблем: отговаря с грешка 503/.test(r.text), 'казва веднага, че не се отваря', r); await s.w.tick(); await s.w.tick(); ok(!s.said.length, 'проверка секунди след добавянето не вдига тревога', s.said);
  await s.round(); ok(s.said.length === 1 && /bad\.primer\.bg/.test(s.said[0]), 'след 5 минути казва', s.said);
  r = await w.add({ url: 'nyama-takuv.bg' }); ok(/адресът не се намира/.test(r.text) && w.state().some(x => x.url === 'https://nyama-takuv.bg'), 'адрес без https://', r); s.net = false; r = await w.add({ url: 'nyama2.bg' }); ok(/самият сървър няма интернет/.test(r.text), 'сървърът е без интернет', r); s.net = true;
}

/* ---------- тревогата ---------- */
{
  const s = kit(); page['lipa.primer.bg'] = 200; await s.w.add({ url: U('lipa', '/promo'), client: 'Липа' }); s.now += 1;
  page['lipa.primer.bg'] = 503; await s.round(); ok(!s.said.length && s.row().fails === 1 && s.w.state()[0].down === 0, 'един неуспех не вдига тревога'); await s.w.tick(); ok(s.row().fails === 1, 'преди да минат 5 минути няма втора проверка');
  s.w = s.make(); await s.round();   // рестарт между двата неуспеха
  ok(s.said.length === 1 && s.sent.length === 1 && /^Страницата на Липа \(lipa\.primer\.bg:26011\/promo\) не се отваря: отговаря с грешка 503\. Проверявам на 5 минути/.test(s.said[0]) && JSON.stringify(s.x) === '{}', 'втори неуспех: едно съобщение, и след рестарт', [s.said, s.x]); ok(s.fired.length === 1 && s.fired[0].url === U('lipa', '/promo') && s.fired[0].down_at === s.now - 5 * MIN && s.fired[0].client === 'Липа' && /503/.test(s.fired[0].err), 'автоматизацията тръгва веднъж, с данните', s.fired); ok(s.w.state()[0].down === s.now - 5 * MIN, 'екранът вижда откога', s.w.state());
  s.take(); s.w = s.make(); for (let i = 0; i < 71; i++) await s.round(); ok(!s.said.length, 'до 6 часа мълчи', s.said); await s.round(); ok(s.said.length === 1 && /още не се отваря, вече 6 ч и 5 мин: отговаря с грешка 503/.test(s.said[0]), 'след 6 часа напомня веднъж', s.said); ok(s.fired.length === 1, 'напомнянето не пуска автоматизацията пак');
  s.take(); page['lipa.primer.bg'] = 403; await s.round(); ok(!s.said.length && s.row().told_at, 'докато не пуска да се провери, не казва нито едно, нито друго'); page['lipa.primer.bg'] = 200; await s.round(); ok(s.said.length === 1 && /пак работи\. Проблемът трая около 6 ч и 15 мин/.test(s.said[0]), 'върна се, с времето', s.said); ok(s.row().fails === 0 && s.row().told_at === 0 && s.w.state()[0].ok === s.now, 'чисто начало', s.row());
  s.take(); page['lipa.primer.bg'] = 500; await s.round(); page['lipa.primer.bg'] = 200; await s.round(); page['lipa.primer.bg'] = 500; await s.round(); ok(!s.said.length, 'един неуспех между две успешни не казва нищо', s.said); await s.round(); ok(s.fired.length === 2, 'нова авария е ново събитие'); page['lipa.primer.bg'] = 200; await s.round(); s.take();

  page['lipa.primer.bg'] = 503; await s.w.check(s.row().id); await s.w.check(s.row().id); await s.w.check(s.row().id); ok(!s.said.length && s.row().fails === 0 && /503/.test(s.row().err), 'ръчната проверка не вдига тревога', s.row()); ok(/Има проблем: отговаря с грешка 503/.test(await s.w.check(s.row().id)), 'но казва какво е станало');
  await s.round(); await s.round(); ok(s.said.length === 1, 'пак е паднала'); page['lipa.primer.bg'] = 200; ok(await s.w.check(s.row().id) === 'Отваря се нормално.' && /пак работи/.test(s.said[1]), 'ръчна проверка вижда, че е тръгнала', s.said); s.take();
  page['lipa.primer.bg'] = 503; await s.round(); await s.round(); s.take(); s.w.set({ id: s.row().id, on: false }); page['lipa.primer.bg'] = 200; seen.length = 0; await s.round(); ok(!seen.length && !s.said.length, 'спряната не се проверява'); s.w.set({ id: s.row().id, on: true }); ok(s.w.state()[0].at === 0 && s.w.state()[0].on, 'пусната пак: още не е проверявана'); await s.round(); ok(!s.said.length && s.w.state()[0].ok === s.now, 'без закъсняло „пак работи“', s.said);
  page['lipa.primer.bg'] = 500; await s.round(); await s.round(); s.take(); s.now += 26 * 60 * MIN; page['lipa.primer.bg'] = 200; await s.round(); ok(/трая около 1 ден\./.test(s.said[0]), 'дните се казват правилно', s.said); s.take();
  const i = s.row().id; ok(s.w.off(i) === '' && !s.w.state().length && s.db.get('SELECT gone FROM sites WHERE id=?', i).gone === 1 && s.w.off(i) && s.w.set({ id: i }) && /вече не се следи/.test(await s.w.check(i)), 'махната: редът остава в базата'); ok(/Добавих/.test((await s.w.add({ url: U('lipa', '/promo') })).text), 'може да се добави пак');
}

/* ---------- какво е паднала страница ---------- */
{
  const s = kit(), one = async (p, must = '') => { page['/p'] = p; const x = { id: 'p', url: U('p', '/p'), must }; s.db.run('DELETE FROM sites'); s.db.insert('sites', { ...x, created: 1 }); return s.w.check('p'); };
  for (const [c, re] of [[200, /нормално/], [204, /нормално/], [404, /проблем: такава страница няма \(грешка 404\)/], [410, /проблем/], [500, /проблем: отговаря с грешка 500/], [401, /Не мога да проверя: сайтът не ни пуска да проверим \(401\)/], [403, /Не мога/], [429, /Не мога/], [418, /Не мога/]]) ok(re.test(await one(c)), 'код ' + c, await one(c));
  ok(/нормално/.test(await one(body('<p>ПОРЪЧАЙ&nbsp;\n сега</p>'), 'Поръчай сега')), 'дума през &nbsp; и нов ред'); ok(/отваря се, но на нея няма „Поръчай“/.test(await one(body('<p>Грешка</p>'), 'Поръчай')), 'празна страница с 200'); ok(/нормално/.test(await one(body('<a>Поръчай <b>сега</b></a>'), 'поръчай сега')) && /нормално/.test(await one(body('<input value="Поръчай">'), 'Поръчай')) && /нормално/.test(await one(body('&#1055;&#x43E;ръчай'), 'Поръчай')), 'през етикети, в бутон и с кодове'); ok(!hasWord('<!-- Поръчай -->', 'Поръчай'), 'коментар не се брои');
  ok(/нормално/.test(await one(body(gzipSync('<p>Поръчай</p>'), { 'content-encoding': 'gzip' }), 'Поръчай')), 'компресирана страница'); ok(/нормално/.test(await one(body(Buffer.from([0xcf, 0xee, 0xf0, 0xfa, 0xf7, 0xe0, 0xe9]), { 'content-type': 'text/html; charset=windows-1251' }), 'Поръчай')), 'стара кодировка');
  let sent = 0; page['/p'] = (q, r) => { r.writeHead(200); const t = Buffer.alloc(2e5, 'x'), f = () => { while (!r.destroyed && sent < 4e7) { sent += t.length; if (!r.write(t)) return r.once('drain', f); } r.end(); }; f(); r.on('close', () => { sent = Math.max(sent, 0); }); }; ok(/много дълга/.test(await one(page['/p'], 'Поръчай')) && sent < 2e7, 'дълга страница се реже и не вдига тревога', sent);
  ok(/връзката прекъсна/.test(await one((q, r) => q.socket.destroy())), 'прекъсната връзка'); ok(/връзката прекъсна/.test(await one((q, r) => { r.writeHead(200, { 'content-length': 100 }); r.write('x'); setTimeout(() => q.socket.destroy(), 20); }, 'Поръчай')), 'прекъсната насред страницата', await s.w.check('p'));
  page['/krag'] = go('/krag'); ok(/препраща в кръг/.test(await one(go('/krag'))), 'кръг от препращания'); page['/добре'] = undefined; page['/%D0%BD%D0%BE%D0%B2%D0%BE'] = body('ново'); ok(/нормално/.test(await one(go('/ново'), 'ново')), 'препращане към адрес на кирилица');
  ok(/нормално/.test(await one((q, r) => { if (/vljazoh=1/.test(q.headers.cookie || '')) return r.end('ok'); r.writeHead(302, { location: '/p', 'set-cookie': 'vljazoh=1; Path=/' }); r.end(); })), 'препращане, което иска бисквитка');
  ok(/адрес, който не отварям/.test(await one(go('http://vutre.bg/'))) && /адрес, който не отварям/.test(await one(go('file:///etc/passwd'))), 'препращане навътре'); s.db.update('sites', 'p', { url: `http://p.primer.bg:26999/` }); ok(/връзката е отказана/.test(await s.w.check('p')), 'никой не слуша'); s.net = false; ok(/сървър няма интернет/.test(await s.w.check('p')), 'без интернет на сървъра'); s.net = true;
  const t = tcp(c => { c.on('error', () => {}); c.write('SSH-2.0-x\r\n'); }); await new Promise(r => t.listen(26012, '127.0.0.1', r)); s.db.update('sites', 'p', { url: 'http://p.primer.bg:26012/' }); ok(/отговорът ѝ е повреден/.test(await s.w.check('p')), 'не е страница'); t.close();
}

/* ---------- кръгът ---------- */
{
  const s = kit({ ms: 700 }); for (let i = 0; i < 5; i++) { page[`g${i}.primer.bg`] = 200; await s.w.add({ url: U('g' + i), client: 'Клиент ' + i }); } for (let i = 0; i < 5; i++) page[`g${i}.primer.bg`] = 502;
  await s.round(); await s.round(); ok(s.said.length === 1 && s.sent.length === 1 && s.said[0].startsWith('5 страници имат проблем:\n• Клиент 0 (g0.primer.bg:26011): отговаря с грешка 502'), 'пет наведнъж са едно съобщение', s.said); ok(s.fired.length === 5, 'всяка е отделно събитие'); s.take(); for (let i = 0; i < 5; i++) page[`g${i}.primer.bg`] = 200; await s.round(); ok(s.said.length === 1 && /^5 страници пак работят/.test(s.said[0]), 'и се връщат с едно', s.said); s.take();
  /* без интернет не се брои */
  s.net = false; s.asked = 0; for (let i = 0; i < 5; i++) page[`g${i}.primer.bg`] = q => q.socket.destroy(); const at = s.w.state()[0].at; await s.round(); await s.round(); await s.round(); ok(!s.said.length && s.asked === 3 && s.w.state()[0].at === at && s.w.state().every(x => !x.err), 'без интернет на сървъра няма тревога и часът остава стар', [s.said, s.asked]); s.net = true; await s.round(); await s.round(); ok(s.said.length === 1 && /връзката прекъсна/.test(s.said[0]), 'с интернет вече брои', s.said); s.take(); for (let i = 0; i < 5; i++) page[`g${i}.primer.bg`] = 200; await s.round(); s.take();
  /* увиснала страница */
  page['g0.primer.bg'] = () => {}; seen.length = 0; s.now += 5 * MIN; const a = s.w.tick(); s.now += 5 * MIN; ok(s.w.tick() === a, 'кръговете не се застъпват'); await a; ok(seen.filter(x => x.startsWith('g1.')).length === 1 && /не отговаря/.test(s.w.state().find(x => x.url.includes('g0')).err), 'увисналата страница спира след времето си', seen);
  /* смяна по време на проверката */
  const g0 = s.w.state().find(x => x.url.includes('g0')).id; s.now += 5 * MIN; const b = s.w.tick(); s.w.set({ id: g0, on: false }); await b; ok(!s.said.length && s.row(g0).fails === 0, 'спряна насред проверката: резултатът не се записва', s.said);
  const none = kit(); await none.round(); ok(none.db.cfg('site_round') === null, 'без страници няма кръг');
  /* грешка в автоматизацията не спира пазача */
  const e = kit(), bang = makeWatch(e.db, { say: t => e.said.push(t), notify() {}, changed() {}, fire() { throw new Error('проба'); } }, { allow: () => true, now: () => e.now, every: 5 * MIN, lookup, online: async () => true }); page['boom.primer.bg'] = 200; await bang.add({ url: U('boom') }); page['boom.primer.bg'] = 500; const err = console.error; console.error = () => {}; for (let i = 0; i < 2; i++) { e.now += 5 * MIN; await bang.tick(); } console.error = err; ok(e.said.length === 1 && e.row().told_at === e.now, 'грешка при автоматизацията не губи тревогата', e.said);
}
srv.closeAllConnections(); srv.close(); 
console.log(bad ? `✗ ${bad} от ${n} не минаха` : `✓ Пазач на страниците: ${n} проверки минаха`); process.exit(bad ? 1 : 0);
