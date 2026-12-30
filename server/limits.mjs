// Лимитите на абонаментите: една врата за всяко ИИ. Докато е затворена, никоя задача не тръгва към него, а щом се върне, всичко продължава само.
// Първо се вярва на точния час от програмата, после на текста ѝ, а накрая се пробва след 30 минути.
import { parts, localToUtc, dayOf, onDay, MONTHS } from './when.mjs';

const MIN = 60e3, H = 36e5, DAY = 864e5, SLACK = 90e3;   // SLACK: часовниците не са еднакви, затова се тръгва малко след обявения час
const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'], MODEL = '(opus|sonnet|haiku|fable)';
const NAME = p => p === 'codex' ? 'ChatGPT' : 'Claude';
const plain = s => String(s ?? '').slice(0, 4000).replace(/[’‘]/g, "'").replace(/[\u202f\u00a0]/g, ' ');
const zone = (z, or) => { try { new Intl.DateTimeFormat('en', { timeZone: z || or }); return z || or; } catch { return or; } };

// Часът от английския текст на Claude Code и Codex -> ms или 0, ако не е ясен.
// „resets 5“ не казва дали е час, затова се искат минути или am/pm.
const AT = /(?:resets?|try again)\s+(?:at\s+|on\s+)?(?:([a-z]{3})[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(?:(\d{4}),?\s+)?(?:at\s+)?)?(?=\d{1,2}(?::\d\d|\s*[ap]\.?m))(\d{1,2})(?::(\d{2}))?\s*(?:([ap])\.?m\b\.?)?(?![a-z\d])(?:\s*\(([A-Za-z_]+(?:\/[\w+-]+)*)\))?/i;
export function resetAt(text, now, tz) {
  const s = plain(text); let m; tz = zone(tz, 'Europe/Sofia');
  if ((m = /\|(\d{10})\b/.exec(s))) return m[1] * 1000;
  if ((m = /(?:try again|retry|resets?)\s+(?:in|after)\s+((?:\d+(?:\.\d+)?\s*(?:days?|hours?|hrs?|minutes?|mins?|seconds?|secs?|[dhms])(?![a-z])[\s,]*(?:and\s+)?)+)/i.exec(s)))
    return now + [...m[1].matchAll(/(\d+(?:\.\d+)?)\s*([dhms])/gi)].reduce((t, [, n, u]) => t + n * { d: DAY, h: H, m: MIN, s: 1000 }[u.toLowerCase()], 0);
  m = AT.exec(s); if (!m) return 0;
  const z = zone(m[7], tz), n = parts(now, z), h = m[6] ? m[4] % 12 + (/p/i.test(m[6]) ? 12 : 0) : +m[4], mi = +(m[5] || 0);
  if (m[6] && (+m[4] < 1 || +m[4] > 12)) return 0;
  if (!m[1]) { const t = localToUtc(n.y, n.m, n.d, h, mi, z), x = new Date(Date.UTC(n.y, n.m - 1, n.d + 1)); return (t < now - 2 * MIN ? localToUtc(x.getUTCFullYear(), x.getUTCMonth() + 1, x.getUTCDate(), h, mi, z) : t) || 0; }
  // Без година се взима най-близката дата: „Jan 2“ през декември е догодина, а „Dec 31“ в началото на януари вече е минал.
  const mo = MON.indexOf(m[1].toLowerCase()) + 1; if (!mo) return 0;
  return (m[3] ? [+m[3]] : [n.y - 1, n.y, n.y + 1]).map(y => localToUtc(y, mo, +m[2], h, mi, z)).filter(Boolean).sort((a, b) => Math.abs(a - now) - Math.abs(b - now))[0] || 0;
}

export function makeLimits(db, { tz = 'Europe/Sofia', clock = Date.now } = {}) {
  const LOGIN = 'login:', row = (p, s) => db.get('SELECT * FROM limits WHERE provider=? AND scope=?', p, s);
  const gates = p => db.all("SELECT * FROM limits WHERE scope NOT LIKE 'login:%'" + (p ? ' AND provider=?' : ''), ...(p ? [p] : []));
  const fits = (g, model) => !g.scope || String(model || '').toLowerCase().includes(g.scope);
  const shut = new Map(gates().map(g => [g.provider + '|' + g.scope, g.provider]));   // затворените врати, за които още не е казано, че са отворени

  /* ---------- вратата ---------- */
  function hit(p, { at = 0, type = '', text = '', tz: zoneOf = '' } = {}) {
    const now = clock(), s = plain(text), z = zone(zoneOf, tz);
    // Само моделите, които познаваме, имат своя врата. Непознат вид лимит затваря цялото ИИ, иначе задачите ще се блъскат в него.
    const scope = p === 'claude' ? (new RegExp(`^seven_day_${MODEL}(?:_|$)`).exec(type) || (type ? null : new RegExp(`(?:hit|reached) your (?:weekly )?${MODEL}\\b[^.\\n]{0,40}limit`, 'i').exec(s)))?.[1].toLowerCase() || '' : '';
    const old = row(p, scope), live = old?.until > now, again = !!old && !live && now - old.until <= 5 * MIN;
    let end = Number(at) > now - H ? Number(at) : resetAt(s, now, z);
    // Час без дата се чете като „следващия път“. Щом прозорецът е 5 часа, а излиза чак утре, значи вече е минал: съобщението е закъсняло.
    if (end > now + 6 * H && (/\b5-hour|five.hour|session limit/i.test(type + ' ' + s) || p === 'codex' && /again at \d{1,2}:/i.test(s) && dayOf(end, z) !== dayOf(now, z)) && !(Number(at) > now - H)) end = now;
    const weekly = /^seven_day/.test(type) || /weekly|\bweek\b/i.test(s), known = end > 0;
    let hits = again ? old.hits + 1 : known ? 0 : 1; const blind = now + (weekly && !known ? 6 * H : Math.min(30 * 2 ** Math.max(0, hits - 1), 120) * MIN);
    // Ново „не знам кога“ не скъсява точен час, а точен час замества предположение.
    if (live && !known) { hits = old.hits; end = old.until - SLACK; } else if (live && !old.hits) end = Math.max(end, old.until - SLACK); else if (!known || again) end = Math.max(end, blind);
    const until = Math.min(Math.max(end + SLACK, now + 2 * MIN), now + 8 * DAY);
    db.run('INSERT INTO limits(provider,scope,until,text,at,hits) VALUES(?,?,?,?,?,?) ON CONFLICT(provider,scope) DO UPDATE SET until=excluded.until, text=excluded.text, at=excluded.at, hits=excluded.hits', p, scope, until, s.slice(0, 300), now, hits);
    shut.set(p + '|' + scope, p);
    // Едно съобщение за врата. Ново има само ако връщането се отложи с часове (след 5-часовия лимит свърши и седмичният).
    return { until, fresh: !(live || again) || until > old.until + 3 * H, scope, long: until - now > 20 * MIN };
  }
  const gated = (p, model = '') => Math.max(0, ...gates(p).filter(g => g.until > clock() && fits(g, model)).map(g => g.until));
  const clear = p => { db.run("DELETE FROM limits WHERE provider=? AND scope NOT LIKE 'login:%'", p); };
  // Успех отваря вратата, но само ако работата е тръгнала след затварянето: започнатото преди лимита не доказва нищо.
  const ok = (p, startedAt, model = '') => { for (const g of gates(p)) if (startedAt > g.at && fits(g, model)) db.run('DELETE FROM limits WHERE provider=? AND scope=?', p, g.scope); };
  function opened(now = clock()) {
    const out = new Set();
    for (const [k, p] of shut) { const g = row(p, k.slice(p.length + 1)); if (g?.until > now) continue; shut.delete(k); if (!gates(p).some(g => !g.scope && g.until > now)) out.add(p); }
    db.run("DELETE FROM limits WHERE scope NOT LIKE 'login:%' AND until<?", now - 5 * MIN);   // дотогава редът помни колко пъти поред е удряно
    return [...out];
  }

  /* ---------- излязъл от акаунта ---------- */
  // until тук е кога може една пробна задача: така входът се забелязва и ако Семир не натисне „Влязох“.
  function loginOut(p, dev, text = '') {
    const fresh = !row(p, LOGIN + dev), now = clock();
    db.run('INSERT INTO limits(provider,scope,until,text,at) VALUES(?,?,?,?,?) ON CONFLICT(provider,scope) DO UPDATE SET until=excluded.until', p, LOGIN + dev, now + 30 * MIN, plain(text).slice(0, 300), now); return fresh;
  }
  const loginOk = (p, dev) => db.run('DELETE FROM limits WHERE provider=? AND scope=?', p, LOGIN + dev).changes > 0;
  // look: само поглежда, без да изхаби пробата.
  function loggedOut(p, dev, look = false) {
    const g = row(p, LOGIN + dev), now = clock(); if (!g) return false;
    if (look || now < g.until) return true;
    db.run('UPDATE limits SET until=? WHERE provider=? AND scope=?', now + 30 * MIN, p, g.scope); return false;
  }
  const logins = () => db.all("SELECT provider p, substr(scope,7) dev, at FROM limits WHERE scope LIKE 'login:%' AND NOT EXISTS(SELECT 1 FROM devices d WHERE d.id=substr(scope,7) AND d.gone=1) ORDER BY at").map(x => ({ ...x }));

  /* ---------- колко остава ---------- */
  const WINS = { five: 'за последните 5 часа', week: 'за седмицата' };
  function quota(p, q) {
    const now = clock(), all = db.cfg('quota') || {}, x = {};
    for (const k of Object.keys(WINS)) { const w = q?.[k]; if (Number.isFinite(w?.used) && w.used >= 0 && Number.isFinite(w.at) && w.at > now - H && w.at < now + 8 * DAY) x[k] = { used: Math.min(1, w.used), at: w.at, seen: now }; }
    if (Object.keys(x).length) db.set('quota', { ...all, [p]: { ...all[p], ...x, seen: now } });
  }
  function state(now = clock()) {
    const q = {};
    for (const [p, x] of Object.entries(db.cfg('quota') || {})) { q[p] = { seen: x.seen }; for (const k of Object.keys(WINS)) if (x[k]) q[p][k] = x[k].at > now ? { ...x[k], say: sayUntil(x[k].at, now) } : { ...x[k], used: 0, reset: true }; }
    return { gates: gates().filter(g => g.until > now).map(g => ({ p: g.provider, scope: g.scope, until: g.until, say: sayUntil(g.until, now) })), quota: q, logins: logins(), swap: !!db.cfg('swap') };
  }
  function warn(now = clock()) {
    const told = db.cfg('quota_told') || {}, out = [];
    for (const [p, x] of Object.entries(state(now).quota)) for (const k of Object.keys(WINS)) {
      // Codex смята часа наново всеки път и той мърда със секунди. Близък час е същият прозорец.
      const w = x[k], key = p + '.' + k; if (!w || w.reset || w.used < 0.9 || gated(p) || Math.abs(w.at - (told[key] || 0)) < H) continue;
      told[key] = w.at; out.push(`${NAME(p)} е на ${Math.round(w.used * 100)}% ${WINS[k]}. Нулира се ${w.say}.`);
    }
    if (out.length) db.set('quota_told', told); return out;
  }
  // „в 16:09“, „утре в 9:00“, „в събота в 9:00“, „на 7 януари в 1:32“
  function sayUntil(ms, now = clock()) {
    if (ms - SLACK > now + MIN && gates().some(g => g.until === ms)) ms -= SLACK;   // казва се обявеният час, а не нашият резерв след него
    const a = parts(ms, tz), day = dayOf(ms, tz), left = (day - dayOf(now, tz)) / DAY;
    return `${left === 0 ? '' : left === 1 ? 'утре ' : left > 1 && left < 7 ? onDay((new Date(day).getUTCDay() + 6) % 7) + ' ' : `на ${a.d} ${MONTHS[a.m - 1]} `}в ${a.h}:${String(a.mi).padStart(2, '0')}`;
  }
  return { hit, gated, clear, ok, loginOut, loginOk, loggedOut, logins, quota, state, warn, opened, sayUntil };
}
