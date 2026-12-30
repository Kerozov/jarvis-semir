// Пазачът на таблото. Пуска сървъра, сменя версията след „Обнови“ и връща старата, ако новата не тръгне.
//   node start.mjs
// Инсталираният код стои непипнат. Новите версии са в <данните>/versii/<номер>, а коя върви пише във versia.json.
// Самият пазач не се обновява с „Обнови“, затова тук е само нужното и нищо не може да го остави без работеща версия.
import { spawn } from 'node:child_process';
import { existsSync, rmSync, writeFileSync } from 'node:fs';
import { get } from 'node:http';
import { createServer } from 'node:net';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readState, writeState, versionDir, RESTART } from './update.mjs';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..'), DATA = resolve(process.env.JARVIS_DATA || join(APP, 'data'));
const PORT = Number(process.env.PORT || 8787), HOST = process.env.HOST || '127.0.0.1', ms = (k, d) => Number(process.env[k] || d);
const TRY = ms('TRY_MS', 60e3), HOLD = ms('HOLD_MS', 12e3);      // колко се чака новата да тръгне и колко трябва да издържи
const CALM = ms('CALM_MS', 30 * 60e3), WAIT = ms('WAIT_MS', 3e3), PULSE = ms('PULSE_MS', 60e3);   // пет спирания за толкова време значат, че версията е лоша; пауза преди ново пускане; колко често се проверява дали отговаря
let child = null, over = false, shift = 0, falls = [], owed = null, full = false;
const log = t => console.log(`${new Date().toISOString()} ${t}`), name = v => v ? v.slice(0, 7) : 'от инсталирането', sleep = t => new Promise(r => setTimeout(r, t));

// Дискът може да е пълен. Тогава решението се помни тук, за да не се пробва пак и пак версия, която не тръгва.
function read() { const d = readState(DATA); if (owed && JSON.stringify(d) === owed.on) { const { s } = owed; save(s); return s; } owed = null; return d; }
function save(s) { const on = JSON.stringify(readState(DATA)); try { writeState(DATA, s); owed = null; } catch (e) { owed = { on, s }; log(`Не мога да запиша коя версия върви: ${e.message}`); } }
const file = v => join(v ? versionDir(DATA, v) : APP, 'server', 'server.mjs');
const line = s => [s.now, s.prev, ''].filter((v, i, a) => a.indexOf(v) === i && existsSync(file(v)));   // сегашната, предишната и сложената на ръка
// На пълен диск базата не се отваря с никоя версия. Спиранията тогава не се броят, иначе добрата версия щеше да мине за лоша.
function stuck() {
  const f = join(DATA, 'disk.tmp'); let e = null; try { writeFileSync(f, Buffer.alloc(1e6), { flush: true }); } catch (x) { if (x.code !== 'ENOENT') e = x; } try { rmSync(f, { force: true }); } catch { /* другия път */ }
  if (e && !full) log(`На диска не може да се пише (${e.code}). Чакам да се освободи място.`); return full = !!e;
}
// Зает ли е портът от друга програма или от втори пазач, никоя версия не е виновна: чака се да се освободи.
const taken = () => new Promise(r => { if (!PORT) return r(false); const s = createServer(); s.once('error', e => r(e.code === 'EADDRINUSE')); s.listen({ port: PORT, host: HOST, exclusive: true }, () => s.close(() => r(false))); });

async function run() {
  for (let n = 0; await taken(); n++) { if (over) return; if (n % 20 === 0) log(`Порт ${PORT} е зает от друга програма. Чакам да се освободи.`); await sleep(WAIT); }
  if (over) return;
  let s = read(), all = line(s); if (all[0] !== s.now) { log(`Файловете на версия ${name(s.now)} ги няма.`); save(s = { now: all[0], prev: all[0], trial: false, bad: s.now }); all = line(s); }
  const v = all[shift %= all.length], mode = v !== s.now ? 'spare' : s.trial ? 'trial' : ''; let was = JSON.stringify(s), up = false, done = false, deaf = 0, hold, pulse;
  if (mode === 'spare') log(`Пробвам с версия ${name(v)}.`);

  const kill = why => { log(why); me?.kill('SIGKILL'); };
  const late = setTimeout(kill, mode ? TRY : TRY * 5, `Версия ${name(v)} не тръгна навреме.`);
  // Издържала е: новата остава, а резервната става основна.
  const settle = () => {
    const n = read(); if (n.now !== s.now) return;   // междувременно е избрана друга
    const next = mode === 'trial' ? { ...n, trial: false, bad: '' } : { now: v, prev: v, trial: false, bad: s.now }; save(next); was = JSON.stringify(next); s = next; shift = 0; falls = [];
    log(`Версия ${name(v)} работи.`); if (me.connected) me.send({ good: true }, () => {});
  };
  const end = async (code, sig) => {
    if (done) return; done = true; child = null; clearTimeout(late); clearTimeout(hold); clearInterval(pulse); if (over) return process.exit(0);
    let n = read(); if (code === RESTART && JSON.stringify(n) !== was) { shift = 0; falls = []; return run(); }   // избрана е друга версия от таблото
    if (await taken()) return run(); if (over) return;
    if (mode === 'trial' && s.trial && n.now === v) { save({ now: n.prev, prev: n.prev, trial: false, bad: v }); log(`Версия ${name(v)} не тръгна. Връщам предишната.`); return run(); }
    if (stuck()) { await sleep(WAIT * 5); return run(); }
    const t = performance.now(); falls = [...falls.filter(x => x > t - CALM), t]; log(`Сървърът спря (${sig || code}). Пускам го пак.`);
    if (shift || falls.length >= 5) { shift++; falls = []; }   // не е случайност: ред е на следващата версия, докато някоя издържи
    await sleep(WAIT); run();
  };

  let me = null; const env = { ...process.env, JARVIS_DATA: DATA, JARVIS_BASE: APP, JARVIS_VERSION: v, JARVIS_KEEPER: '1' };
  try { me = child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', file(v)], { env, stdio: ['ignore', 'inherit', 'inherit', 'ipc'], windowsHide: true }); }
  catch (e) { return end(e.message); }
  me.on('close', end); me.on('error', e => { log(`Не мога да пусна сървъра: ${e.message}`); if (!me.pid) end(e.code); });
  me.on('message', m => {
    if (m?.up !== true || up || done) return; up = true; clearTimeout(late); if (mode) hold = setTimeout(settle, mode === 'trial' ? HOLD : CALM);
    // Работи ли, но от пет минути не отговаря, значи е увиснал и няма кой да го рестартира.
    if (PORT) pulse = setInterval(() => { const q = get({ host: HOST.replace(/^0\.0\.0\.0$/, '127.0.0.1').replace(/^::$/, '::1'), port: PORT, path: '/api/hello', timeout: PULSE / 3, agent: false }, r => { r.resume(); deaf = 0; }); q.on('timeout', () => q.destroy(new Error('мълчи'))); q.on('error', () => { if (++deaf === 5) kill('Сървърът не отговаря. Рестартирам го.'); }); }, PULSE);
  });
}
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { over = true; if (!child) process.exit(0); child.kill('SIGTERM'); setTimeout(() => { child?.kill('SIGKILL'); process.exit(0); }, 8000).unref(); });
run();
