// Пазач на страниците на клиентите: на 5 минути отваря всяка и казва, когато спре или тръгне. Без модел, нищо не пипа.
// Състоянието е в базата, затова рестарт нито повтаря известие, нито го забравя.
import http from 'node:http';
import https from 'node:https';
import { lookup as dnsLookup } from 'node:dns';
import { BlockList, isIP } from 'node:net';
import { createGunzip, createInflate, createBrotliDecompress } from 'node:zlib';
import { id } from './db.mjs';
import { namer } from './clients.mjs';

const MIN = 60e3, MAX = 60, AGAIN = 6 * 60 * MIN, BODY = 1e6;
const line = s => String(s ?? '').replace(/\s+/g, ' ').trim();
/* ---------- само истински адреси в интернет, никога вътрешната мрежа ---------- */
const INNER = new BlockList();
for (const [a, n] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 4], ['240.0.0.0', 4]]) INNER.addSubnet(a, n);
for (const [a, n] of [['::', 127], ['2002::', 16], ['fc00::', 7], ['fe80::', 10], ['fec0::', 10], ['ff00::', 8]]) INNER.addSubnet(a, n, 'ipv6');
export function inner(ip) {
  const v6 = isIP(ip) === 6, m = v6 && /^64:ff9b:/i.test(ip) && /::([\da-f]{1,4}):([\da-f]{1,4})$/i.exec(ip);   // мрежа само с IPv6: истинският адрес е накрая
  if (m) { const [a, b] = [m[1], m[2]].map(x => parseInt(x, 16)); return inner([a >> 8, a & 255, b >> 8, b & 255].join('.')); }
  return /^64:ff9b:/i.test(ip) || INNER.check(ip.replace(/%.*$/, ''), v6 ? 'ipv6' : 'ipv4');
}
const hostOf = u => u.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '').toLowerCase();
const PRIVATE = 'Това е вътрешен адрес. Дай адреса, който отварят клиентите.';
// Връща защо адресът не става, или ''. allow се подава само от тестовете.
export function refuse(url, allow = () => false) {
  let u; try { u = new URL(url); } catch { return 'Това не прилича на адрес на страница.'; }
  if (!/^https?:$/.test(u.protocol)) return 'Адресът трябва да започва с https://';
  if (u.username || u.password) return 'Дай адреса без потребител и парола.';
  const h = hostOf(u); if (allow(h)) return '';
  if (!isIP(h) && !h.includes('.')) return 'Това не прилича на адрес на страница.';
  if (isIP(h) || /\.(localhost|local|internal|lan|home|intranet|corp|test|home\.arpa)$/.test(h)) return PRIVATE;
  return '';
}

/* ---------- една проверка ---------- */
const WHY = [[/ENOTFOUND|EAI_AGAIN|ENODATA/, 'адресът не се намира'], [/ECONNREFUSED/, 'връзката е отказана'], [/ECONNRESET|EPIPE|ECONNABORTED/, 'връзката прекъсна'], [/ABORT|TIMEOUT|ETIMEDOUT/i, 'не отговаря 15 секунди'],
  [/CERT|SELF_SIGNED/, 'сертификатът не е наред'], [/EPROTO|SSL|TLS/, 'защитената връзка не става'], [/UNREACH|ENETDOWN/, 'няма път до сайта'], [/^HPE_|^Z_|ERR_STREAM/, 'отговорът ѝ е повреден']];
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', laquo: '«', raquo: '»', bdquo: '„', ldquo: '“', rdquo: '”', ndash: '–', mdash: '—', hellip: '…', shy: '' };
const unhtml = s => s.replace(/&(?:#(\d{1,7})|#x([\da-f]{1,6})|(\w{2,8}));/gi, (m, d, x, n) => { const c = d ? +d : x ? parseInt(x, 16) : 0; return n ? NAMED[n.toLowerCase()] ?? m : c && c < 0x110000 ? String.fromCodePoint(c) : ' '; });
const flat = s => unhtml(s).normalize('NFC').replace(/[\u00ad\u200b-\u200d\ufeff]/g, '').replace(/\s+/g, ' ').toLowerCase().trim();
export function hasWord(html, must) {
  // И в целия код, заради надписите на бутони, и в чистия текст, където думите може да са разделени от етикети.
  const w = flat(must), h = html.replace(/<!--[\s\S]*?-->/g, '');
  return [h, h.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]*>/g, ' ')].some(x => flat(x).includes(w));
}
function decode(buf, type) {
  const cs = (/charset=["']?([\w-]+)/i.exec(type) || /charset=["']?([\w-]+)/i.exec(buf.subarray(0, 4096).toString('latin1')))?.[1] || 'utf-8';
  try { return new TextDecoder(cs).decode(buf); } catch { return new TextDecoder().decode(buf); }
}

export function makeWatch(db, { notify, say, changed, fire }, opts = {}) {
  const { allow = () => false, now: clock = Date.now, every = Number(process.env.SITE_MS || 5 * MIN), ms = 15e3, lookup = dnsLookup, online = ownNet } = opts;
  const site = i => db.get('SELECT * FROM sites WHERE id=? AND gone=0', String(i ?? ''));

  // Името се превръща в адрес точно веднъж и се проверява точно този адрес, който се отваря.
  const safeLookup = (host, o, cb) => lookup(host, { ...o, all: true }, (e, l) => {
    if (!e && !allow(host) && l.some(a => inner(a.address))) e = Object.assign(new Error(PRIVATE), { refused: PRIVATE });
    if (e) return cb(e); o.all ? cb(null, l) : cb(null, l[0].address, l[0].family);
  });
  const get = (url, { signal, cookie, read }) => new Promise((done, fail) => {
    const no = refuse(url, allow); if (no) return fail(Object.assign(new Error(no), { refused: no }));
    const u = new URL(url), req = (u.protocol === 'https:' ? https : http).get(u, { signal, agent: false, lookup: safeLookup, autoSelectFamilyAttemptTimeout: 2e3, headers: { 'user-agent': 'Mozilla/5.0 (compatible; Jarvis site check)', accept: 'text/html,*/*;q=0.8', 'accept-language': 'bg,en;q=0.5', 'accept-encoding': 'gzip', 'cache-control': 'no-cache', ...(cookie ? { cookie } : {}) } }, res => {
      const end = (body = '', cutOff = false) => { done({ code: res.statusCode, head: res.headers, body, cutOff }); req.destroy(); };
      res.on('error', fail);
      if (!read || res.statusCode < 200 || res.statusCode > 299) return end();
      const z = { gzip: createGunzip, 'x-gzip': createGunzip, deflate: createInflate, br: createBrotliDecompress }[String(res.headers['content-encoding'] || '').toLowerCase()], s = z ? res.pipe(z()) : res, c = []; let n = 0;
      const text = () => decode(Buffer.concat(c), String(res.headers['content-type'] || ''));
      s.on('error', fail); s.on('end', () => end(text()));
      s.on('data', x => { if (n > BODY) return; c.push(x); if ((n += x.length) > BODY) end(text(), true); });
    });
    req.on('error', fail);
  });
  // s: up = работи, down = не работи, '?' = не може да се разбере и тогава не се вдига тревога.
  async function probe({ url, must }) {
    const signal = AbortSignal.timeout(ms), jar = {}; let at = url;
    try {
      for (let hop = 0; hop <= 5; hop++) {
        const host = hostOf(new URL(at)), r = await get(at, { signal, read: !!must, cookie: Object.entries(jar[host] || {}).map(x => x.join('=')).join('; ') }), c = r.code;
        for (const x of r.head['set-cookie'] || []) { const m = /^([^=;\s]+)=([^;]*)/.exec(x); if (m) (jar[host] ||= {})[m[1]] = m[2]; }
        if (c >= 300 && c < 400 && r.head.location) { at = new URL(Buffer.from(r.head.location, 'latin1').toString('utf8'), at).href; continue; }
        if (c >= 200 && c < 300) return !must || hasWord(r.body, must) ? { s: 'up', err: '' } : r.cutOff ? { s: '?', err: `страницата е много дълга и не стигнах до „${must}“` } : { s: 'down', err: `отваря се, но на нея няма „${must}“` };
        if (c === 404 || c === 410) return { s: 'down', err: `такава страница няма (грешка ${c})` };
        return c >= 500 ? { s: 'down', err: `отговаря с грешка ${c}` } : { s: '?', err: `сайтът не ни пуска да проверим (${c})` };
      }
      return { s: 'down', err: 'препраща в кръг' };
    } catch (e) {
      if (e.refused) return { s: '?', err: at === url ? 'адресът е вътрешен' : 'препраща към адрес, който не отварям', refused: e.refused };
      const code = `${e.code || ''} ${e.name || ''} ${e.cause?.code || ''}`;
      // Браузърите сами намират липсващ междинен сертификат, затова това не значи, че хората не виждат страницата.
      if (/UNABLE_TO_(VERIFY|GET_ISSUER)/.test(code)) return { s: '?', err: 'сертификатът не е настроен докрай и не мога да проверя' };
      return { s: 'down', net: true, err: signal.aborted ? 'не отговаря 15 секунди' : WHY.find(([re]) => re.test(code.trim()))?.[1] || 'връзката не става' };
    }
  }
  // Преди да обвини сайтовете, проверява дали самият сървър има интернет.
  async function ownNet() { return Promise.any(['https://www.gstatic.com/generate_204', 'https://www.cloudflare.com/cdn-cgi/trace', 'https://api.github.com/zen'].map(u => fetch(u, { signal: AbortSignal.timeout(8e3) }).then(r => { r.body?.cancel().catch(() => {}); return true; }))).catch(() => false); }

  /* ---------- какво се казва ---------- */
  const short = u => { let s = u.replace(/^https?:\/\/(www\.)?/i, '').replace(/[?#].*$/, '').replace(/\/$/, ''); try { s = decodeURI(s); } catch { /* остава както е */ } return s.length > 60 ? s.slice(0, 59) + '…' : s; };
  const label = s => s.client ? `${s.client} (${short(s.url)})` : short(s.url);
  const one = s => s.client ? `Страницата на ${label(s)}` : `Страницата ${label(s)}`;
  function lasted(t) { const m = Math.max(1, Math.round(t / MIN)), h = Math.floor(m / 60); return m < 60 ? `${m} мин` : m < 1440 ? `${h} ч${m % 60 ? ` и ${m % 60} мин` : ''}` : m < 2160 ? '1 ден' : `${Math.round(m / 1440)} дни`; }
  const tell = (text, x = {}) => { say(text, '', x); notify(text, {}); };
  // Паднат ли много страници наведнъж, причината обикновено е една. Тогава е едно съобщение.
  function group(l, single, title, item, end = '') {
    if (l.length > 3) tell(`${l.length} страници ${title}:\n${l.map(s => `• ${label(s)}${item(s)}`).join('\n')}${end && '\n' + end}`); else for (const s of l) tell(single(s), { site: s.id });
  }
  const opens = s => /^отваря се/.test(s.err) ? 'има проблем' : 'не се отваря';
  function report({ down, still, back }) {
    group(down, s => `${one(s)} ${opens(s)}: ${s.err}. Проверявам на 5 минути и ще кажа, когато тръгне.`, 'имат проблем', s => `: ${s.err}`, 'Проверявам на 5 минути и ще кажа, когато тръгнат.');
    group(still, s => `${one(s)} още ${opens(s)}, вече ${lasted(clock() - s.down_at)}: ${s.err}.`, 'още имат проблем', s => `: ${s.err}, вече ${lasted(clock() - s.down_at)}`);
    group(back, s => `${one(s)} пак работи. Проблемът трая около ${lasted(clock() - s.down_at)}.`, 'пак работят', s => `, след около ${lasted(clock() - s.down_at)}`);
    for (const s of down) try { fire(s); } catch (e) { console.error('Страници:', e); }
  }
  // Записва резултата. count = редовен кръг: само той брои към тревогата, за да не я пусне двойно натискане на „Провери сега“.
  function settle(was, r, out, count = true) {
    const s = site(was.id); if (!s?.on_ || s.url !== was.url || s.must !== was.must) return;   // междувременно я е спрял или сменил
    const at = clock(), x = { at, err: r.err };
    if (r.s === 'up') { if (s.told_at) out.back.push(s); Object.assign(x, { fails: 0, down_at: 0, told_at: 0, ok_at: at }); }
    // Неуспех веднага след друг (току-що добавена, рестарт) не е втори неуспех.
    if (r.s === 'down' && count && (!s.fails || at - s.at >= every / 2)) {
      Object.assign(x, { fails: s.fails + 1, down_at: s.down_at || at });
      if (x.fails >= 2 && !s.told_at) { x.told_at = at; out.down.push({ ...s, ...x }); } else if (s.told_at && at - s.told_at >= AGAIN) { x.told_at = at; out.still.push({ ...s, ...x }); }
    }
    db.update('sites', s.id, x);
  }
  const none = () => ({ down: [], still: [], back: [] });

  /* ---------- кръгът ---------- */
  let busy = null;
  async function round() {
    const q = db.all('SELECT * FROM sites WHERE on_=1 AND gone=0 ORDER BY created LIMIT ?', MAX), got = [];
    await Promise.all(Array.from({ length: 5 }, async () => { for (let s; (s = q.shift());) got.push([s, await probe(s)]); }));
    // Няма ли интернет самият сървър, кръгът не се брои и часът на последната проверка остава стар.
    const net = !got.some(([, r]) => r.net) || await online(), out = none();
    db.tx(() => { for (const [s, r] of got) if (net || r.s === 'up') settle(s, r, out); report(out); });
    changed();
  }
  function tick() {
    const t = clock(), last = db.cfg('site_round', 0); if (busy || (t >= last && t - last < every) || !db.get('SELECT 1 FROM sites WHERE on_=1 AND gone=0')) return busy;
    db.set('site_round', t); return busy = round().catch(e => console.error('Страници:', e)).finally(() => { busy = null; });
  }

  /* ---------- от екрана ---------- */
  const word = v => line(v).slice(0, 80), client = v => namer(db)(v).slice(0, 60);
  const key = u => { try { return new URL(u).href.replace(/#.*$/, '').replace(/\/$/, ''); } catch { return u; } };
  const twin = url => db.all('SELECT id,url FROM sites WHERE gone=0').some(s => key(s.url) === key(url));
  async function add(b) {
    let url = line(b.url); if (!url) return { e: 'Напиши адреса на страницата.' };
    const bare = !/^[a-z][a-z\d+.-]*:/i.test(url) || /^[^/:]+\.[^/:]+:\d+/.test(url) ? url : ''; if (bare) url = 'https://' + url;
    if (url.length > 500) return { e: 'Адресът е твърде дълъг.' };
    const no = refuse(url, allow); if (no) return { e: no };
    const full = () => twin(url) ? 'Тази страница вече се следи.' : db.get('SELECT count(*) c FROM sites WHERE gone=0').c >= MAX ? `Събират се до ${MAX} страници. Махни някоя, която вече не ти трябва.` : '';
    let e = full(); if (e) return { e };
    const must = word(b.must); let r = await probe({ url, must }); if (r.refused) return { e: /^препраща/.test(r.err) ? 'Тази страница препраща към адрес, който не отварям. Дай адреса, който виждат клиентите.' : r.refused };
    // Без https:// се пробва и старият http, както прави браузърът.
    if (bare && r.net) { const old = await probe({ url: 'http://' + bare, must }); if (old.s === 'up') { r = old; url = 'http://' + bare; } }
    const net = !r.net || await online(), bad = r.s === 'down' && net, t = clock(); if (!net) r.err = '';
    e = full(); if (e) return { e };   // второ натискане, докато първото е проверявало
    db.insert('sites', { id: id(6), url, client: client(b.client), must, at: net ? t : 0, err: r.err, ok_at: r.s === 'up' ? t : 0, fails: bad ? 1 : 0, down_at: bad ? t : 0, created: t }); changed();
    if (!net) return { text: 'Добавих я, но самият сървър няма интернет в момента. Ще я проверя, щом се върне.' };
    return { text: r.s === 'up' ? 'Добавих я. Отваря се нормално и ще я проверявам на всеки 5 минути.' : r.s === 'down' ? `Добавих я, но сега има проблем: ${r.err}. Ще я проверявам на всеки 5 минути.` : `Добавих я, но не мога да я проверя: ${r.err}.` };
  }
  function set(b) {
    const s = site(b.id); if (!s) return 'Тази страница вече не се следи.'; const x = {};
    if (b.client !== undefined) x.client = client(b.client);
    if (b.on !== undefined) x.on_ = b.on ? 1 : 0; if (b.must !== undefined) x.must = word(b.must);
    // Спряна страница или друга дума: започва се отначало, за да не излезе „пак работи“ за нещо, което той е сменил.
    if ((x.on_ ?? s.on_) !== s.on_ || (x.must ?? s.must) !== s.must) Object.assign(x, { fails: 0, down_at: 0, told_at: 0, at: 0, err: '' });
    if (Object.keys(x).length) { db.update('sites', s.id, x); changed(); } return '';
  }
  function off(i) { const s = site(i); if (!s) return 'Тази страница вече не се следи.'; db.update('sites', s.id, { gone: 1, on_: 0, fails: 0, down_at: 0, told_at: 0, err: '' }); changed(); return ''; }
  async function check(i) {
    const s = site(i); if (!s) return 'Тази страница вече не се следи.';
    const r = await probe(s), out = none();
    if (r.net && !await online()) return 'Самият сървър няма интернет в момента, затова не мога да проверя.';
    settle(s, r, out, false); report(out); changed();
    return r.s === 'up' ? 'Отваря се нормално.' : r.s === 'down' ? `Има проблем: ${r.err}.` : `Не мога да проверя: ${r.err}.`;
  }
  // down: откога не работи (само след потвърдена тревога); ok: кога последно е работила; at: последна проверка, 0 = още не е проверявана.
  const state = () => db.all('SELECT * FROM sites WHERE gone=0 ORDER BY client,created').map(s => ({ id: s.id, url: s.url, c: s.client, must: s.must, on: !!s.on_, at: s.at, ok: s.ok_at, down: s.told_at ? s.down_at : 0, err: s.err }));
  return { tick, add, set, off, check, state };
}
