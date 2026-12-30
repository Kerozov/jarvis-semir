// Пазачът на таблото. Пуска сървъра, сменя версията след „Обнови“ и връща старата, ако новата не тръгне.
//   node start.mjs
// Инсталираният код стои непипнат. Новите версии са в <данните>/versii/<номер>, а коя върви пише във versia.json.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readState, writeState, versionDir, RESTART } from './update.mjs';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..'), DATA = resolve(process.env.JARVIS_DATA || join(APP, 'data'));
const TRY = Number(process.env.TRY_MS || 60e3), HOLD = Number(process.env.HOLD_MS || 12e3);   // колко се чака да тръгне и колко трябва да издържи
let child = null, over = false;
const log = t => console.log(`${new Date().toISOString()} ${t}`);

function pick(s) {
  const f = s.now && join(versionDir(DATA, s.now), 'server', 'server.mjs');
  return f && existsSync(f) ? { ver: s.now, file: f } : { ver: '', file: join(APP, 'server', 'server.mjs') };
}
function run() {
  const s = readState(DATA), v = pick(s), trial = !!s.trial && s.trial === v.ver; let hold = null, good = !trial, killed = false;
  if (s.trial && !trial) writeState(DATA, { ...s, trial: '', bad: s.trial, now: s.prev || '' });   // файловете ги няма
  child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', v.file], { env: { ...process.env, JARVIS_DATA: DATA, JARVIS_VERSION: v.ver, JARVIS_KEEPER: '1' }, stdio: ['ignore', 'inherit', 'inherit', 'ipc'], windowsHide: true });
  const late = trial && setTimeout(() => { killed = true; log('Новата версия не тръгна навреме.'); child.kill('SIGKILL'); }, TRY);
  child.on('message', m => {
    if (m?.up !== true || !trial || hold) return; clearTimeout(late);
    hold = setTimeout(() => { good = true; const n = readState(DATA); writeState(DATA, { ...n, trial: '', bad: '' }); log(`Версия ${v.ver.slice(0, 7)} работи.`); if (child.connected) child.send({ good: true }); }, HOLD);
  });
  child.on('error', e => log(`Не мога да пусна сървъра: ${e.message}`));
  child.on('close', code => {
    clearTimeout(late); clearTimeout(hold); if (over) return process.exit(0);
    if (!good && (killed || code !== RESTART)) { const n = readState(DATA); writeState(DATA, { ...n, now: n.prev || '', trial: '', bad: v.ver }); log(`Версия ${v.ver.slice(0, 7)} не тръгна. Връщам предишната.`); return run(); }
    if (code === RESTART) return run();
    log(`Сървърът спря (${code}). Пускам го пак.`); setTimeout(() => over ? process.exit(0) : run(), 3000);
  });
}
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { over = true; if (!child || child.exitCode !== null) process.exit(0); child.kill('SIGTERM'); setTimeout(() => { child.kill('SIGKILL'); process.exit(0); }, 8000).unref(); });
run();
