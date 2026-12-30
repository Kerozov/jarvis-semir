// Всички тестове наведнъж. С --pusni качва и пуска версията към Семир, но само ако всичко мине.
//   PW=<папка с playwright-core> node test/vsichki.mjs [--pusni]
import { spawn, spawnSync } from 'node:child_process'; import { mkdtempSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join, dirname } from 'node:path'; import { fileURLToPath } from 'node:url';
const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = join(HERE, '..'), go = process.argv.includes('--pusni');
const git = (...a) => { const r = spawnSync('git', a, { cwd: ROOT, encoding: 'utf8' }); if (r.status) throw new Error(`git ${a[0]}: ${r.stderr.trim()}`); return r.stdout.trim(); }, stop = t => { console.error(t); process.exit(1); };
if (go && (git('status', '--porcelain') || git('branch', '--show-current') !== 'main')) stop('Първо запиши промените (commit) в main.');
const head = go && git('rev-parse', 'HEAD');
const run = (f, ...a) => new Promise(r => { let o = ''; const p = spawn(process.execPath, ['--no-warnings', join(HERE, f), ...a], { stdio: ['ignore', 'pipe', 'pipe'] }), t = setTimeout(() => p.kill('SIGKILL'), 10 * 60e3); p.stdout.on('data', x => o += x); p.stderr.on('data', x => o += x); p.on('close', c => { clearTimeout(t); console.log(`${c === 0 ? '✓' : '✗'} ${f}`); if (c) console.log(o.slice(-3000)); r(c === 0); }); });
const all = await Promise.all([run('guard.mjs'), run('chats.mjs'), run('update.mjs'), run('e2e.mjs'), run('ui.mjs', mkdtempSync(join(tmpdir(), 'ekrani-')))]);
if (all.includes(false)) stop('Има паднали тестове. Нищо не е пуснато.');
if (go) { if (git('rev-parse', 'HEAD') !== head || git('status', '--porcelain')) stop('Кодът се промени по време на тестовете. Пусни пак.'); git('push', 'origin', `${head}:refs/heads/main`); git('push', 'origin', `${head}:refs/heads/gotovo`); console.log(`Пуснато: ${head.slice(0, 7)}. До половин час при Семир излиза „Обнови“.`); }
