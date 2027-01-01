// Всички тестове наведнъж. С --pusni качва и пуска версията към Семир, но само ако всичко мине.
//   node test/vsichki.mjs [--pusni | --samo=agent,chats]
// GitHub прави същото сам при всяко качване в main (.github/workflows/proverki.yml). Оттук е за проверка преди качване и за случай, че там проверките не тръгнат.
import { spawn, spawnSync } from 'node:child_process'; import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'; import { availableParallelism, homedir, tmpdir } from 'node:os'; import { delimiter, dirname, join } from 'node:path'; import { fileURLToPath } from 'node:url';
const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = join(HERE, '..'), HOME = homedir(), WIN = process.platform === 'win32', go = process.argv.includes('--pusni'), only = process.argv.find(a => a.startsWith('--samo='))?.slice(7).split(',');
// Леките вървят по няколко едновременно. Тежките пускат истински Claude, Codex и Chrome, затова са накрая.
const LIGHT = ['guard', 'agent', 'core', 'proekti', 'limits', 'when', 'znanie', 'watch', 'chats', 'flows', 'health', 'server', 'telegram', 'nazad', 'update'], SCREEN = ['ui', 'ui-oshte'], HEAVY = ['e2e', ...SCREEN], ALL = [...LIGHT, ...HEAVY], want = t => !only || only.includes(t);
const stop = t => { console.error(t); process.exit(1); }, git = (...a) => { const r = spawnSync('git', a, { cwd: ROOT, encoding: 'utf8' }); if (r.status) throw new Error(`git ${a[0]}: ${(r.stderr || '').trim()}`); return r.stdout.trim(); }, is = (...a) => { try { git(...a); return true; } catch { return false; } };
const secs = ms => ms < 6e4 ? `${Math.round(ms / 1e3)} сек` : `${Math.floor(ms / 6e4)} мин ${Math.round(ms % 6e4 / 1e3)} сек`, many = (n, one, more) => `${n} ${n === 1 ? one : more}`;

// Липсващ тест е грешка, а не пропуск. Същото е и нов тест, който никой не е вписал тук.
const gone = ALL.filter(t => !existsSync(join(HERE, t + '.mjs'))), extra = readdirSync(HERE).filter(f => f.endsWith('.mjs')).map(f => f.slice(0, -4)).filter(t => ![...ALL, 'vsichki', 'fake-models'].includes(t)), odd = (only || []).filter(t => !ALL.includes(t));
if (gone.length) stop(`Липсват тестове: ${gone.map(t => `test/${t}.mjs`).join(', ')}`); if (extra.length) stop(`Тестове извън списъка във vsichki.mjs: ${extra.join(', ')}`); if (odd.length) stop(`Няма такъв тест: ${odd.join(', ')}`); if (go && only) stop('Пуска се само след всички тестове: без --samo.');

// Каквото трябва на тежките, се намира само. Codex на Mac идва с приложението ChatGPT и не е в PATH.
const inPath = c => process.env.PATH.split(delimiter).some(d => existsSync(join(d, c)) || (WIN && existsSync(join(d, c + '.cmd')))), RES = 'Applications/ChatGPT.app/Contents/Resources/codex-cli/bin';
if (want('e2e')) for (const c of ['claude', 'codex']) {
  const d = !inPath(c) && ['/' + RES, join(HOME, RES), join(HOME, '.local/bin'), '/opt/homebrew/bin', '/usr/local/bin'].find(d => existsSync(join(d, c))); if (d) process.env.PATH += delimiter + d;
  if (!inPath(c)) stop(`Не намирам ${c}. Без него тестът e2e не може да мине. Инсталирай го или го добави в PATH.`);
}
if (SCREEN.some(want) && !process.env.PW) {   // най-новото playwright-core от познатите места; старите не разбират новия Chrome
  const ls = d => { try { return readdirSync(d).map(x => join(d, x)); } catch { return []; } }, num = v => v.split('.').reduce((n, x) => n * 1e3 + parseInt(x), 0);
  const all = [ROOT, process.cwd(), join(HOME, '.cache/jarvis-testove'), HOME, '/opt/homebrew/lib', '/usr/local/lib', '/usr/lib', ...ls(join(HOME, '.npm/_npx')), ...ls(dirname(ROOT))].map(d => { try { return { d, v: JSON.parse(readFileSync(join(d, 'node_modules/playwright-core/package.json'), 'utf8')).version }; } catch { return null; } }).filter(x => x && num(x.v) >= num('1.60.0')).sort((a, b) => num(b.v) - num(a.v));
  if (!all.length) stop('Няма playwright-core 1.60 или по-ново, а той отваря екрана в Chrome. Пусни веднъж:\n  npm install --prefix ~/.cache/jarvis-testove playwright-core@1.63.0'); process.env.PW = all[0].d;
}
let head = ''; if (go) {
  if (git('status', '--porcelain') || git('branch', '--show-current') !== 'main') stop('Първо запиши промените (commit) в main.'); head = git('rev-parse', 'HEAD'); git('fetch', '-q', 'origin');
  for (const b of ['main', 'gotovo']) if (is('rev-parse', '-q', '--verify', `origin/${b}`) && !is('merge-base', '--is-ancestor', `origin/${b}`, head)) stop(`В GitHub клонът ${b} има нещо, което тук го няма. Първо го вземи: git pull --rebase`);
}

// Всеки тест е в своя група процеси: увисне ли или го спреш, си отиват и сървърите, които е пуснал.
const live = new Set(), kill = p => { try { if (WIN) spawnSync('taskkill', ['/pid', String(p.pid), '/T', '/F']); else process.kill(-p.pid, 'SIGKILL'); } catch { /* вече го няма */ } };
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { for (const p of live) kill(p); drop(); process.exit(1); });
const pics = SCREEN.some(want) ? mkdtempSync(join(tmpdir(), 'ekrani-')) : '', res = [], drop = () => pics && rmSync(pics, { recursive: true, force: true });
const run = t => new Promise(done => {
  let o = '', late = false; const at = Date.now(), p = spawn(process.execPath, ['--no-warnings', join(HERE, t + '.mjs'), ...(SCREEN.includes(t) ? [pics] : [])], { cwd: ROOT, detached: !WIN, stdio: ['ignore', 'pipe', 'pipe'] }), max = HEAVY.includes(t) ? 15 : 4, clock = setTimeout(() => { late = true; kill(p); }, max * 6e4); live.add(p);
  for (const s of [p.stdout, p.stderr]) s.setEncoding('utf8').on('data', x => o += x);
  p.on('error', e => o += e.message); p.on('exit', () => kill(p)); p.on('close', (c, sig) => {
    clearTimeout(clock); live.delete(p); const l = o.trim().split('\n'); console.log(`${c === 0 ? '✓' : '✗'} ${t}, ${secs(Date.now() - at)}${c === 0 ? '' : late ? `: не свърши за ${max} минути` : `: падна${sig ? ` (${sig})` : ''}`}`);
    if (c !== 0) { const f = l.filter(x => x.includes('✗')); console.log([...f.slice(0, 20), ...(f.length ? [] : l.slice(-25))].map(x => '    ' + x.slice(0, 700)).join('\n')); } done(c === 0);
  });
});
const at = Date.now(), q = LIGHT.filter(want), crowd = q.length > 1, again = [], lane = async () => { for (let t; t = q.shift();) await run(t) ? res.push(true) : again.push(t); };
if (!WIN) for (const f of ['install-server.sh', 'agent/install.sh']) { const r = spawnSync('bash', ['-n', f], { cwd: ROOT, encoding: 'utf8' }); if (r.status) { res.push(false); console.log(`✗ ${f}: ${r.stderr}`); } }
await Promise.all(Array.from({ length: Math.min(4, Math.max(1, availableParallelism() >> 1)) }, lane));
// Паднал заедно с други се пуска още веднъж, сам: така се вижда кодът ли е виновен, или само натовареният компютър. Казва се и в края.
const tight = [], twice = async (t, was) => { if (was) console.log(`${t} още веднъж, сам:`); const good = was && await run(t); res.push(good); if (good) tight.push(t); }; for (const t of again) await twice(t, crowd);
// Двата теста на екрана вървят заедно само на компютър, който ги носи.
for (const g of availableParallelism() >= 8 ? [['e2e'], SCREEN] : HEAVY.map(t => [t])) { const l = g.filter(want), r = await Promise.all(l.map(run)); for (const [i, t] of l.entries()) r[i] ? res.push(true) : await twice(t, l.length > 1); }
const bad = res.filter(x => !x).length, shots = pics && bad && readdirSync(pics).length; if (!shots) drop();
console.log(bad ? `\n${bad === 1 ? 'Падна' : 'Паднаха'} ${bad} от ${res.length} за ${secs(Date.now() - at)}.${shots ? ` Снимките на екраните: ${pics}` : ''}` : `\nМинаха всички ${res.length} за ${secs(Date.now() - at)}.${tight.length ? ` Чак от втория път, пуснати сами: ${tight.join(', ')}.` : ''}`);
if (bad) stop(go ? 'Нищо не е качено и при Семир нищо не се променя.' : 'Така не може да се пусне.');

const titles = (a, b) => git('log', '--no-merges', '--format=• %s', `${a}..${b}`, '--', 'server', 'agent');
if (go) {
  if (git('rev-parse', 'HEAD') !== head || git('status', '--porcelain')) stop('Кодът се промени по време на тестовете. Пусни пак.');
  const first = !is('rev-parse', '-q', '--verify', 'origin/gotovo'), l = first ? '' : titles('origin/gotovo', head); git('push', '--atomic', 'origin', `${head}:refs/heads/main`, `${head}:refs/heads/gotovo`);
  console.log(`Пуснато: ${head.slice(0, 7)}. До пет минути при Семир излиза бутонът за новата версия.${l ? `\nТова ще прочете:\n${l}` : first ? '' : '\nВ нея няма нищо ново за него.'}`);
} else if (is('rev-parse', '-q', '--verify', 'origin/gotovo') && is('rev-parse', '-q', '--verify', 'origin/main')) {
  const n = titles('origin/gotovo', 'origin/main').split('\n').filter(Boolean).length; console.log(`При Семир е ${git('rev-parse', '--short=7', 'origin/gotovo')}. ${n ? `В main ${n === 1 ? 'чака' : 'чакат'} ${many(n, 'промяна', 'промени')} за него.` : 'По-ново за него в main няма.'}`);
}
