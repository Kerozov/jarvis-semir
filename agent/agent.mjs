// Програмата на Jarvis за всеки компютър. Един файл, без външни пакети.
//   node agent.mjs              върви постоянно и взима задачи от таблото
//   node agent.mjs mcp <файл>   инструментите, които Claude и Codex ползват в задачата
//   node agent.mjs hook <файл>  пазачът: преценява всяко действие преди да се изпълни
//   node agent.mjs vhod         намира Claude и ChatGPT на компютъра и отваря входа, ако трябва
//   node agent.mjs proekti      намира проектите на Claude на този компютър и правилата им, по един на ред
//   node agent.mjs proba        проверка на нова версия преди смяната: всичко тръгва, но нищо не се прави
import { spawn, spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, existsSync, rmSync, copyFileSync, renameSync, realpathSync, createReadStream, createWriteStream, statSync, lstatSync, statfsSync, readdirSync, appendFileSync, chmodSync, truncateSync, constants, openSync, readSync, closeSync } from 'node:fs';
import { join, dirname, resolve, relative, basename, extname, delimiter, sep, isAbsolute } from 'node:path';
import { homedir, platform, release, tmpdir } from 'node:os';
import { randomUUID, createHash } from 'node:crypto';
import { fileURLToPath, domainToUnicode } from 'node:url';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const ME = fileURLToPath(import.meta.url), WIN = platform() === 'win32';
const HOME = process.env.JARVIS_HOME || join(homedir(), '.jarvis'), GIFT = 'От Семир';   // папката в задачата за качените от него файлове
const read = f => JSON.parse(readFileSync(f, 'utf8')), readOr = f => { try { return read(f) || {}; } catch { return {}; } };
const cut = (s, n) => { s = String(s ?? '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
const sleep = ms => new Promise(r => setTimeout(r, ms)), shaOf = b => createHash('sha256').update(b).digest('hex').slice(0, 16);
async function call(url, token, path, body, ms = 40e3) {
  const r = await fetch(url + path, { method: 'POST', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(ms) });
  const o = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(o.error || 'HTTP ' + r.status), { status: r.status }); return o;
}
// При „Обнови“ сървърът го няма няколко секунди. Повтаря се само заявка, която не е стигнала до него: иначе едно действие може да стане два пъти.
const missed = e => e.status === 502 || e.status === 503 || [e.cause, ...(e.cause?.errors || [])].some(x => /^(ECONNREFUSED|ENOTFOUND|EAI_AGAIN|ENETUNREACH|ENETDOWN|EHOSTUNREACH|EHOSTDOWN|UND_ERR_CONNECT_TIMEOUT)$/.test(x?.code));
// Редове само по \n. Вграденото четене на редове реже и по U+2028, който идва с текст от Word и в JSON е обикновен знак: тогава цялото съобщение се губи.
function rows(stream, each) {
  let part = []; const last = () => { const l = part.join('').replace(/\r$/, ''); part = []; if (l) each(l); }; stream.setEncoding('utf8');
  stream.on('data', d => { const a = d.split('\n'); while (a.length > 1) { part.push(a.shift()); const l = part.join('').replace(/\r$/, ''); part = []; each(l); } if (a[0]) part.push(a[0]); }); stream.on('end', last); return last;
}
async function steady(ms, f) { for (const end = Date.now() + ms; ;) try { return await f(); } catch (e) { if (!missed(e) || Date.now() > end) throw e; await sleep(1000); } }

/* =====================  пазачът  ===================== */
// Правилата се сглобяват от парчета. ARG е един параметър, и в кавички. OPTS са ключовете между програмата и глагола ѝ (git -C "Моя сайт" push).
// Навсякъде има граница на дължината: дълъг файл без нито един интервал не бива да бави пазача.
// POS е място, на което започва команда: в началото, след ; && | ( и нов ред, в bash -c "…" или след sudo, env, xargs, npx, pnpm exec и подобни.
const ARG = `(?:"[^"]{0,4000}"|'[^']{0,4000}'|[^\\s"';&|]){1,1000}`, OPTS = `(?:-${ARG}\\s+(?:(?!-)${ARG}\\s+)?){0,9}`, GIT = `\\bgit(?:\\.exe)?["']?\\s+${OPTS}`, SAME = '[^;&|\\n]{0,2000}', LINE = '.{0,2000}';
const POS = `(?:^\\s*|[;&|(\\n\`{!][ \\t]*|\\s-l?c\\s+["']\\s*|\\b(?:(?:npm|pnpm|yarn|bun)\\s+(?:exec|x|dlx)|sudo|env|nohup|exec|xargs|npx(?:\\.cmd)?|bunx|dlx|time|g?timeout|command|start|then|do|else|if|while|until|eval|nice|caffeinate|setsid|start-process)\\s+)(?:(?:-[ugknPLs]\\s+(?!-)${ARG}|-${ARG}|\\d[\\w.]*|\\w+=(?:${ARG})?|\\{\\})\\s+)*`;
const any = (...a) => new RegExp(a.join('|'), 'i');
const DELETE = any('(^|[\\s;&|(`"\'{\\/\\\\])(rm|rmdir|unlink|shred|srm|rimraf|remove-item|clear-content|clear-recyclebin|mkfs\\S*|diskpart)(\\.exe)?(?=[\\s;"\'`)]|$)', '(^|&&|\\|\\|)\\s*(del|erase|rd)\\s', '\\/c\\s+["\']?(del|erase|rd)\\s', POS + '([^\\s"\';&|()]{0,300}\\/)?trash(-put)?\\s', '[\\/\\\\](\\.Trash|\\$Recycle\\.Bin)\\b',
  '\\s-delete\\b', `\\b(rsync|aws|gsutil|s3cmd)\\b${LINE}\\s--(del|remove-source)`, `\\baws\\s${SAME}\\s(delete|terminate)-`, `\\brclone\\s+${OPTS}(sync|delete\\w*|purge|move\\w*|cleanup|rmdirs?)\\b`, `\\brobocopy\\b${LINE}\\/(mir|purge)\\b`, '\\btruncate\\s+(-s|--size)', `\\bdd\\s${SAME}\\bof=`, '(^|[\\s;&|])format(\\.com)?\\s+[a-z]:',
  `\\bgh\\s+${OPTS}[\\w-]+\\s+delete\\b`, `\\b(vercel|netlify|wrangler|firebase|heroku|flyctl|supabase)\\b${SAME}[\\s:](remove|delete|destroy)\\b`, `${GIT}(clean\\b|reset\\s${SAME}--hard|push\\s${SAME}(--force|--delete|--mirror|--prune|(?<=\\s)(-\\w*f\\b|[+:]\\w)))`,
  `${POS}(psql|mysql|mariadb|sqlite3|duckdb|sqlcmd|bq)\\s[^]{0,4000}?\\b(delete\\s+from|drop\\s+(table|database|schema)|truncate\\s+(table\\s+)?[\\w."\`])`, `\\bsupabase\\s${SAME}\\breset\\b${SAME}\\s--(linked|db-url)`, `${POS}(dropdb|mysqladmin\\s${SAME}\\bdrop)\\s`, `\\bprisma\\s${SAME}(migrate\\s+reset|--force-reset)`, `${POS}wp\\s${SAME}\\b(delete|destroy|drop|empty|(db|site)\\s+(reset|clean))\\b`,
  'os\\.(remove|unlink|rmdir|removedirs)', '\\b(rmtree|send2trash)\\b', '\\.(unlink|rmdir)\\(', '\\bunlink\\s*\\(', '\\brm\\(\\s*["\'`\\w]', 'rm(dir)?Sync', 'unlinkSync', 'fs\\.(promises\\.)?(rm|rmdir|unlink)\\b', '\\bfiles?\\.delete\\b', '\\]::Delete');
const PSDEL = /(^\s*|[;&|({\n][ \t]*)(del|erase|rd|ri|trash)(?=\s|$)|\.delete\(/i;   // в PowerShell това са истински команди, а в другите програми del е дума на Python
const DROPS = any(`${GIT}((checkout|switch)(?=\\s)${SAME}\\s(--(?=\\s|$)|\\.(?=\\s|$)|-f\\b|--force|--discard)|restore\\s(?!${SAME}--staged)|stash\\s+(drop|clear)|branch\\s${SAME}(?<=\\s)(-\\w*d\\b|--delete)|worktree\\s+remove)`);
const KILLS = /\b(killall|pkill)\s+(-\S+\s+)*["']?node["']?\s*(?=$|[;&|>\n])|\btaskkill\b.{0,300}\bnode\b|\bstop-process\b.{0,300}\bnode\b|\bget-process\s+(-name\s+)?["']?node\b/i;
// „Claude“ в изречение или в име на папка не е команда. Команда е само на мястото на команда и с ключ, кавички или малки букви след него.
const BOT = '(claude-code|claude|codex)(@[\\w.-]+)?(\\.exe|\\.cmd|\\.js)?', BIN = '[^\\s"\';&|()]{0,300}[\\/\\\\]';
const NESTED = [any(`${POS}(["'][^"'\\n]{0,300}[\\/\\\\]|${BIN}|["'])?${BOT}["']?\\s+(-{1,2}[a-z]|["'$<]|(exec|mcp|login|auth)\\b)`, `(run|call|popen|spawn\\w*|exec\\w*|system|check_\\w+)\\(\\s*\\[?\\s*["'\`]([^"'\`\\n]{0,300}[\\/\\\\])?${BOT}["'\`\\s]`),
  new RegExp(`${POS}(${BIN})?${BOT}(\\s*($|[;&|)<>\\n\`])|\\s+[\\w./{])`)];
const WRITES = '(post|put|patch|delete)', HOSTED = '(vercel|netlify|wrangler|firebase|heroku|flyctl|supabase)(-cli|-tools)?(\\.cmd)?(@[\\w.-]+)?["\']?(?=\\s)';
const OUTWARD = any(`${GIT}((subtree|lfs)\\s+)?(push|send-email)\\b`, `(?:${POS}|\\b(?:pnpm|yarn|bun)\\s+)["']?vercel(\\.cmd)?(@[\\w.-]+)?["']?(?=\\s|$|[;&|)])(?!\\s+(dev|build|env|ls|list|logs?|login|whoami|link|pull|inspect|help|teams?|--version|-v|--help|-h)\\b)`, `${POS}(surge\\s|gh-pages\\b)`,
  `(?:${POS}|\\b(?:pnpm|yarn|bun)\\s+|["'\`])(${BIN})?${HOSTED}${SAME}(\\s--prod\\b|\\b(deploy|publish|release|create|merge|promote|rollback|push)\\b)`, `(?:${POS}|["'\`])(fly|railway|@railway\\/cli|shopify|gcloud|amplify|eb|az)\\s${SAME}\\b(deploy|publish|push|up)\\b`,
  `\\b(npm|pnpm|yarn|bun)\\s+${OPTS}((run|run-script|exec)\\s+${OPTS})?([\\w-]+:)*(deploy|publish|unpublish|release(?![:-](notes?|check|dry)))\\b`, `\\b(npx|bunx|dlx)\\s${SAME}\\s(deploy|publish|release|push)(?=\\s|$)`,
  `${POS}(gulp|grunt|rake|composer|just|g?make|task|fab|cap|mvn|gradle)\\s${SAME}(?<=[\\s:])(deploy|publish|release|ship|upload)(?=[\\s:;&|)"'-]|$)`, `${POS}((@google\\/)?clasp|ntl|pm2|expo|eas(-cli)?|meta|fastlane|glab|terraform|pulumi|twilio|resend|ansible-playbook|kubectl|helm)\\s${SAME}(?<=[\\s:])(deploy\\S*|publish|release|push|submit|update|apply|up|deliver|upload|create|send)(?=[\\s;&|)"']|$)`,
  `(?:${POS}|\\b(?:pnpm|yarn|bun)\\s+)wp\\s${SAME}\\b(create|update|import|generate|activate|deactivate|install|replace|set)\\b`, `${POS}aws\\s+${OPTS}(ses|sesv2|sns|pinpoint)\\s+(send|publish|create|put|update)`, `${POS}aws\\s+${OPTS}[\\w-]+\\s+(update|create|put|publish|start|invoke|send)-`, `${POS}stripe\\s+${OPTS}([\\w-]+\\s+)?(create|update|cancel|confirm|capture|pay|send|post|finalize\\w*)\\b`,
  `\\bgh\\s+${OPTS}(pr|issue|repo|release|workflow|run|secret|variable|gist|label|project|cache|ruleset|ssh-key|codespace)\\s+(?!(list|ls|view|status|diff|checks|download|clone|checkout|watch)\\b)[a-z]`, `\\bgh\\s+api\\b${SAME}\\s(-X\\s*(?!["']?get\\b)["']?\\w|--method[\\s=]+(?!["']?get\\b)["']?\\w|-f\\b|--(raw-)?field|--input)`,
  `${POS}(sendmail|mail|mailx|mutt|msmtp|ssh|scp|sftp|ftp|lftp|sshpass)(?!\\s*[=:])\\s`, `\\brsync\\b${SAME}\\s["']?[^\\s"'\\/]+:`, `\\b(aws\\s+s3|gsutil|s3cmd)\\b${LINE}\\s(cp|mv|sync|put|rsync)\\s`, `\\brclone\\s+${OPTS}(copy\\w*|rcat|link)\\b`, '\\b(docker|podman|gem|twine|cargo)\\s+(\\S+\\s+)?(push|upload|publish)\\b',
  'send-mailmessage', 'osascript', '\\bshortcuts\\s+run\\b', '\\b(open|xdg-open|start|start-process|explorer(\\.exe)?)\\s+((-a\\s+' + ARG + '|-\\S+|"")\\s+){0,4}["\']?(mailto|sms|imessage|tel|whatsapp|viber|tg):');
// Готовите библиотеки за реклами, имейли, съобщения и качване.
const SDK = any('\\.api_update\\(', '\\.mutate_\\w+\\(', '\\bmessages\\.create\\([^()]{0,400}\\b(to|from_?)\\s*[=:]', '\\.emails\\.send\\(', '\\bchat[._](post(Message|Ephemeral)|scheduleMessage)\\s*\\(', '\\b(messages|drafts)\\(\\)\\.send\\(', '\\b(videos|events|playlistItems)\\(\\)\\.(insert|update)\\(', '\\.from\\([^()]{0,200}\\)\\s*\\.(insert|update|upsert)\\(',
  '\\b(ftplib|pysftp|paramiko|basic-ftp|ftp-deploy|ssh2(-sftp-client)?)\\b', '\\bput_?object\\w*\\(', '\\bPutObjectCommand\\b', '\\.upload_file\\w*\\(', '\\bmail\\s*\\(\\s*["\'$][^()]{0,500},[^()]{0,2000},');
// Заявки, които променят нещо отсреща. Към самия компютър (localhost) те са обикновена проба и минават.
const NET = any(`\\bwget\\b${LINE}--(post|method|body)`, `\\b(invoke-(webrequest|restmethod)|irm|iwr|curl|wget)\\b${LINE}\\s-(me\\w*[\\s:]+["']?(?!(get|head)\\b)[\\w$]|body\\b|infile\\b)`, `\\b(invoke-(webrequest|restmethod)|irm|iwr)\\b${LINE}\\s-(b|bo\\w*|inf\\w*|form)\\b`, '-transfertype\\s+upload', '\\.upload(string|file|data|values)\\w*\\(', `\\.${WRITES}\\w*async\\(`, '\\.sendasync\\(',
  `\\b(requests|httpx|aiohttp|axios|got|ky|superagent|needle|session|client|HTTParty|RestClient|Faraday)\\.${WRITES}\\b`, '\\b(s|http)\\.post\\(', '\\bNet::HTTP(::|\\.)(post|put|patch|delete)', '->post\\(', '\\bCURLOPT_(POST|POSTFIELDS|CUSTOMREQUEST|UPLOAD)\\b', '\\bwp_remote_post\\s*\\(',
  `\\bmethod["']?\\s*[:=]\\s*["'\`]${WRITES}(?<!<form\\b[^>]*)`, `\\.(request|open)\\(\\s*["'\`]${WRITES}`, '\\b(urlopen|Request)\\(([^()]|\\(([^()]|\\([^()]*\\))*\\)){0,2000}?,\\s*data\\s*=',
  'smtplib', 'nodemailer', `${POS}(nc|ncat|telnet)(?!\\s*[=:])\\s`, `${POS}(https?|xh)\\s+(-${ARG}\\s+)*${WRITES}\\b`, `${POS}(https?|xh)\\s${SAME}\\s["']?[\\w.\\[\\]-]+(:=|=(?!=)|@)`, `\\b(open|xdg-open|start|start-process|explorer(\\.exe)?)\\s+((-a\\s+` + ARG + `|-\\S+|"")\\s+){0,4}["']?https?:`), NETS = new RegExp(NET.source, 'gi');
// Думи, които значат изпращане само ако в текста я има и библиотеката: create_ad() в скрипт за банери е собствена функция. Третото е кога не важи.
const WITH = [[/(?<!\b(app|router|server|fastify|routes?))\.(post|patch)\(/gi, /\b(requests|httpx|axios|aiohttp|urllib3|superagent)\b/i], [/(?<![\w.])post\(/g, /\bimport\s[^\n]{0,200}\bpost\b/], [/(?<!new\s+)\b(urlopen|Request)\((?:[^(),]|\([^()]*\)){1,500},\s*(?!\w+\s*=(?!=)|[{)\s])/g, /\burllib\b/],
  [/(?<!\b(self|this))\.create_?(campaign|ad_?set|ad_?creative|ad)\(/gi, /\b(facebook_business|facebook-nodejs-business-sdk|AdAccount|google\.ads|google-ads-api|tiktok)\b/i], [/(?<!\bruntime)\.send_?(mail|email|message|photo|video|document|media_?group|sms)\(/gi, /./, /\b(generativeai|genai)\b/]];
// Адреси, които действат и при обикновено отваряне: съобщение от Telegram бот, Graph API с method=post, сигнал към Zapier и Make.
const ACTING = any(`https?:\\/\\/[^\\n]{0,2000}?[?&\\s"']method=${WRITES}\\b`, 'api\\.telegram\\.org\\/bot[^\\s"\'`]*\\/(send|edit|delete|forward|copy|pin|unpin|ban|unban|set|create|answer|promote|restrict|leave)\\w*', '\\bhooks\\.zapier\\.com\\/', '\\bhook\\.[\\w.]*(make|integromat)\\.com\\/', '\\bmaker\\.ifttt\\.com\\/trigger', '\\bscript\\.google\\.com\\/macros\\/', '\\bn8n[\\w.-]*\\/webhook', 'api\\.telegram\\.org[^]{0,20000}?\\b(send(Message|Photo|Document|Video|MediaGroup|Poll|Audio)|editMessage\\w*|deleteMessage|forwardMessage|copyMessage)\\b');
const ASKS = /\b(curl|wget|https?|xh|iwr|irm|invoke-\w+|fetch|requests?|httpx|aiohttp|axios|got|ky|urlopen|urllib|undici|open|start|start-process)\b(?!:)/i;
// Текст, който само се записва в документ (cat > пост.md <<'E' … E), не е команда. Ползва се, когато редът не може да се раздели на думи.
const DOC = /\b(?:cat|tee)\b([^\n;&|]*?)<<-?\s*(["'])(\w+)\2([^\n;&|]*)\n(?:[^]*?\n)?[ \t]*\3(?=\n|$)/g;
const orders = c => c.replace(DOC, (m, a, q, end, b, at) => { const f = /([^\s"'>/\\]+\.(?:html?|css|md|txt|json|csv|svg|xml))["']?$/i.exec((a + b).trim())?.[1]; return f && !(c.slice(0, at) + c.slice(at + m.length)).includes(f) ? 'cat' : m; });
const LOCAL = /^(localhost|127(\.\d{1,3}){3}|\[?::1\]?|0\.0\.0\.0|[\w-]+\.(localhost|test))$/i, hostOf = a => /^["']?(?:\w+:\/\/)?(?:[^\/@\s]*@)?(\[[^\]]*\]|[^\/:?#"'\s]*)/.exec(a)?.[1] || '';
/* ---- командата по думи ---- */
// Реди командите в реда една по една. sub: в думата има $(…), `…` или <(…), тоест още команди. Незатворена кавичка връща null и тогава се гледа само целият ред.
function split(c, ps) {
  const segs = [], docs = [], cuts = []; let i = 0, w = null, s = null, into = null; const esc = ps ? '`' : '\\';
  const seg = () => s ??= { at: i, end: i, words: [], to: [], from: [], body: '', bodyAt: null, sub: false, op: '' }, word = () => { seg(); return w ??= { at: i, end: i, v: '', sub: false, q: false, wild: false }; };
  const endW = () => { if (!w) return; w.end = s.end = i; if (into) into(w); else s.words.push(w); w = into = null; }, endS = op => { endW(); into = null; if (s) { s.op = op; segs.push(s); } s = null; };
  const quote = (j, q) => { for (; j < c.length; j++) { if (c[j] === '\\' && q === '"' && !ps) j++; else if (c[j] === '`' && ps) j++; else if (c[j] === q) return j; } return -1; };
  const close = j => { for (let d = 1; j < c.length; j++) { const x = c[j]; if (x === esc) j++; else if (x === '<' && c[j + 1] === '<' && !ps) { const m = /^<<-?[ \t]*(["']?)(\w+)\1[^\n]*\n/.exec(c.slice(j, j + 200)); if (!m) { j += 2; continue; } const e = new RegExp(`^[ \\t]*${m[2]}[ \\t]*$`, 'gm'); e.lastIndex = j + m[0].length; const q = e.exec(c); if (!q) return -1; j = q.index + q[0].length - 1; } else if (x === '"' || x === "'") { j = quote(j + 1, x); if (j < 0) return -1; } else if (x === '(') d++; else if (x === ')' && !--d) return j + 1; } return -1; };
  while (i < c.length) {
    const ch = c[i], nx = c[i + 1];
    if (ch === '\n') {
      endS('\n'); i++;
      while (docs.length) {   // текстът след <<E върви до ред, на който има само E
        const d = docs.shift(); let j = i, k; for (; j < c.length; j = k + 1) { k = c.indexOf('\n', j); if (k < 0) k = c.length; if (c.slice(j, k).trim() === d.tag) break; }
        j = Math.min(j, c.length); d.s.body += c.slice(i, j); d.s.bodyAt = [i, j]; if (!d.q && /\$\(|`/.test(d.s.body)) d.s.sub = true; k = c.indexOf('\n', j); i = k < 0 ? c.length : k;
      }
      continue;
    }
    if (/\s/.test(ch)) { endW(); i++; continue; }
    if (ch === '#' && !w) { let k = c.indexOf('\n', i); if (k < 0) k = c.length; cuts.push([i, k]); i = k; continue; }
    if (ps && ch === '<' && nx === '#') { const k = c.indexOf('#>', i); if (k < 0) return null; cuts.push([i, k + 2]); i = k + 2; continue; }
    if (ps && ch === '@' && (nx === '"' || nx === "'")) { const k = c.indexOf('\n' + nx + '@', i); if (k < 0) return null; const x = word(); x.v += c.slice(i + 2, k); x.q = true; if (nx === '"' && x.v.includes('$(')) x.sub = true; i = k + 3; continue; }
    if (ch === "'" || (ch === '$' && nx === "'" && !ps)) { if (ch === '$') i++; let j = i + 1; if (ch === '$') while (j < c.length && c[j] !== "'") j += c[j] === '\\' ? 2 : 1; else j = c.indexOf("'", j); if (j < 0 || j >= c.length) return null; const x = word(); x.v += c.slice(i + 1, j); x.q = true; i = j + 1; continue; }
    if (ch === '"') {
      const x = word(); x.q = true; let j = i + 1;
      for (; ; ) {
        const y = c[j]; if (y === undefined) return null; if (y === '"') break;
        if (y === esc) { const z = c[j + 1] ?? ''; x.v += ps || '"\\$`\n'.includes(z) ? (z === '\n' ? '' : z) : y + z; j += 2; continue; }
        const k = y === '$' && c[j + 1] === '(' ? close(j + 2) : y === '`' && !ps ? c.indexOf('`', j + 1) + 1 : 0;
        if (k < 0 || (y === '`' && !ps && !k)) return null; if (k) { x.v += c.slice(j, k); x.sub = true; j = k; continue; } x.v += y; j++;
      }
      i = j + 1; continue;
    }
    if (ch === esc) { if (nx === '\n') { i += 2; continue; } word().v += nx ?? ''; i += 2; continue; }
    if (ch === '$' && nx === '{') { const k = c.indexOf('}', i) + 1; if (!k) return null; const x = word(), v = c.slice(i, k); x.v += v; if (/\$\(|`/.test(v)) x.sub = true; i = k; continue; }
    if (ch === '`' || (ch === '$' && nx === '(') || (!ps && (ch === '<' || ch === '>') && nx === '(')) { const k = ch === '`' ? c.indexOf('`', i + 1) + 1 : close(i + 2); if (k <= 0) return null; const x = word(); x.v += c.slice(i, k); x.sub = true; i = k; continue; }
    if (ch === '>' || (ch === '<' && !ps) || (ch === '&' && nx === '>')) {
      if (w && /^(\d*|\*)$/.test(w.v)) w = null; else endW(); seg(); if (ch === '&') i++;
      const op = /^(<<<|<<-?|<>|<&|<|>>|>\||>&|>)/.exec(c.slice(i, i + 3))[1], me = s; i += op.length; while (c[i] === ' ' || c[i] === '\t') i++;
      into = op === '<<' || op === '<<-' ? x => docs.push({ tag: x.v, q: x.q, s: me }) : op === '<<<' ? x => { me.body += x.v + '\n'; } : op[0] === '<' ? x => me.from.push(x) : x => { if (!/^(\d+|-)$/.test(x.v)) me.to.push({ ...x, add: op === '>>' }); }; continue;
    }
    if (ch === '&' && nx === '&' || ch === '|' && nx === '|') { endS(ch + nx); i += 2; continue; }
    if (ch === '&' && ps && !s) { i++; continue; }   // & "C:\…\git.exe" push: знакът само вика програмата
    if (';&|()'.includes(ch) || (ps && (ch === '{' || ch === '}'))) { endS(ch); i++; continue; }
    if ('*?['.includes(ch) || (ch === '{' && w)) word().wild = true;
    const run = /[^\s'"\\`$<>&|;(){}*?\[]+/y; run.lastIndex = i; const x = word(), m = run.exec(c); x.v += m ? m[0] : ch; i += m ? m[0].length : 1;
  }
  endS(''); segs.cuts = cuts; return segs;
}
const KEYW = /^(then|do|else|elif|if|while|until|time|!|\{|\}|&|fi|done)$/, nameOf = p => p.split(/[\\/]/).at(-1).toLowerCase().replace(/\.(exe|cmd|com)$/, '');
const body = s => { let i = 0; while (s.words[i] && (/^[A-Za-z_]\w*\+?=/.test(s.words[i].v) || KEYW.test(s.words[i].v))) i++; return s.words.slice(i); };   // без A=1, then, do
// Тези програми само четат и показват. „rm“ в търсен текст или „deploy“ в съобщение към git не е команда.
const LOOKS = /^([ef]?grep|zgrep|rg|ag|ack|cat|bat|ls|dir|head|tail|wc|less|more|stat|file|diff|cmp|which|where|whereis|type|echo|printf|jq|sort|uniq|cut|tr|nl|column|basename|dirname|realpath|readlink|du|df|tree|cd|pushd|mkdir|touch|test|\[|\[\[|sed|awk|pbcopy|findstr|get-content|gc|select-string|sls|tee|write-host|write-output|get-childitem|gci|set-location|sl)$/;
const DOCEXT = /\.(html?|css|md|txt|json|csv|svg|xml)$/i, NOWHERE = /^(\/dev\/(null|stdout|stderr|tty)|nul|\$null)$/i;
const looks = (s, f) => { const b = body(s), n = b[0] ? nameOf(b[0].v) : ''; return LOOKS.test(n) && !(/^(awk|sed|rg)$/.test(n) && /system|getline|--pre\b/.test(f.slice(s.at, s.end))); };
// "$(cat <<'E' … E)" е само текст: така се пишат дългите съобщения към git.
const prose = w => !w.sub || /^\$\(\s*cat <<-?\s*(['"])(\w+)\1[ \t]*\n(?:[^]*\n)?[ \t]*\2\s*\)$/.test(w.v);
function hush(f, segs) {
  const out = [...segs.cuts], veil = (l, keep) => { for (const w of l) if (prose(w) && w !== keep) out.push([w.at, w.end]); };
  segs.forEach((s, k) => {
    const b = body(s), n = b[0] ? nameOf(b[0].v) : '', i = b.findIndex((w, i) => i && w.v[0] !== '-' && !/^(-[cC]|--\w[\w-]*)$/.test(b[i - 1].v)), verb = i > 0 ? b[i].v : '';
    if (n === 'git' && /^(commit|tag|merge|stash|notes)$/.test(verb)) {
      b.forEach((w, j) => { if (j > i && (/^(-\w*m|--message)$/.test(b[j - 1].v) || /^(-m.|--message=)/.test(w.v))) veil([w]); }); if (s.bodyAt && !s.sub) out.push(s.bodyAt); return;
    }
    if (n === 'gh') { b.forEach((w, j) => { if (j && /^(-b|-t|-n|--body|--title|--notes)$/.test(b[j - 1].v)) veil([w]); }); return; }
    if (/^(npm|pnpm|yarn|bun|pip3?|brew|uv|gem|composer|cargo|winget|choco)$/.test(n) && /^(i|install|add|ci|ls|list|view|info|show|why|outdated|search|pip)$/.test(verb)) return veil(b.slice(1), b[i]);
    if (!looks(s, f) || s.sub || b.some(w => w.sub)) return;
    if (![...s.to, ...(n === 'tee' ? b.slice(1).filter(w => w.v[0] !== '-') : [])].every(w => NOWHERE.test(w.v) || (DOCEXT.test(w.v) && !w.sub && f.split(w.v.split(/[\\/]/).at(-1)).length === 2))) return;   // записва се в скрипт или файлът се ползва и по-нататък
    for (let j = k; segs[j].op === '|'; j++) if (!segs[j + 1] || !looks(segs[j + 1], f)) return;   // изходът отива в друга програма: може точно той да е командата
    veil(b.slice(1)); if (s.bodyAt) out.push(s.bodyAt);
  });
  let r = '', at = 0; for (const [a, b] of out.sort((x, y) => x[0] - y[0])) if (a >= at) { r += f.slice(at, a) + f.slice(a, b).replace(/[^\n]/g, 'т'); at = b; } return r + f.slice(at);   // дължината се пази, за да важат местата на думите
}
/* ---- накъде отива ---- */
// curl се чете точно: до края на своята команда, с цели кавички и с ключовете, които взимат стойност. Така „curl … | tr -d“ не е изпращане, а „curl -sXPOST“ е. Към localhost не е навън.
const FLAG = /^(silent|show-error|location(-trusted)?|fail(-with-body|-early)?|include|head|get|insecure|compressed|verbose|no-[\w-]+|http[\d.]+|tlsv[\d.]+|ipv[46]|remote-(name(-all)?|header-name|time)|globoff|progress-bar|raw|anyauth|basic|digest|create-dirs|path-as-is|parallel|post30[123])$/;
function posts(c, vars = {}) {
  for (const m of c.matchAll(/\bcurl(?:\.exe)?["']?(?=\s)((?:"(?:\\[^]|[^"\\])*"|'[^']*'|\\[^]|>&|&>|[^|;&\n()`"'\\])*)/gi)) {
    const a = (m[1].match(/(?:"(?:\\[^]|[^"\\])*"|'[^']*'|\\[^]|[^\s"'\\])+/g) || []).map(x => x.replace(/\\?["']/g, '')), to = []; let how = '', data = false, get = false, sure = false, far = false;
    for (let i = 0; i < a.length; i++) {
      const [, k, v] = /^--([\w-]+)(?:=([^]*))?$/.exec(a[i]) || [];
      if (k) {
        if (/^(form|upload|json|mail|config)/.test(k)) sure = true; if (/^(config|proxy|connect-to|resolve|preproxy|socks)/.test(k)) far = true; if (/^dat/.test(k)) data = true; if (k === 'get') get = true; if (/^req(?!uest-t)/.test(k)) how = v ?? a[++i] ?? '';
        else if (k === 'url') to.push(v ?? a[++i] ?? ''); else if (v === undefined && !FLAG.test(k) && a[i + 1]?.[0] !== '-') i++; continue;
      }
      if (a[i][0] === '-') for (let j = 1; j < a[i].length; j++) {
        const f = a[i][j]; if ('FTKQ'.includes(f)) sure = true; if ('Kx'.includes(f)) far = true; if (f === 'd') data = true; if (f === 'G') get = true; if (f === 'X') how = a[i].slice(j + 1) || a[i + 1] || '';
        if ('AbcCdDeEFHKmoPQrtTuUwxXyYz'.includes(f)) { if (j === a[i].length - 1) i++; break; }
      }
      else if (/^\d*[<>]/.test(a[i])) { if (/[<>]$/.test(a[i])) i++; }
      else to.push(a[i].replace(/^\$\{?(\w+)\}?/, (x, n) => vars[n] ?? x));
    }
    if ((sure || (how ? !/^(get|head|options)$/i.test(how) : data && !get)) && (far || !to.length || !to.every(x => LOCAL.test(hostOf(x))))) return true;
  }
  return false;
}
// Имена, в които е записан адрес: U=http://localhost:3000. Две различни стойности за едно име значи, че не се знае.
function named(segs) { const v = Object.create(null); for (const s of segs || []) for (const w of s.words) { const m = /^([A-Za-z_]\w*)=(.*)$/s.exec(w.v); if (!m) break; v[m[1]] = m[1] in v && v[m[1]] !== m[2] ? '' : w.sub ? '' : m[2]; } return v; }
// Всички адреси в текста са на този компютър и има поне един такъв.
const DOMAIN = /(?<![\w@.-])(?:[\w-]+\.)+(?:com|net|org|bg|eu|io|ai|app|dev|co|me|info|site|online|shop|store|cloud|xyz|biz|tv|uk|de|gr|ro)(?=[:\/"'`\s,)]|$)/i;
function here(t) {
  const l = [...t.matchAll(/\b(?:https?|wss?|ftp):\/\/((?:\[[^\]]*\]|[^\s"'`\/?#)\\<>,])*)/gi)].map(m => hostOf(m[1])).filter(h => !/^(www\.w3\.org|schema\.org)$/i.test(h));
  return (l.length > 0 || /(?<![\w.-])(localhost|127\.0\.0\.1|\[?::1\]?)(?![\w-]|\.\w)/i.test(t)) && l.every(h => LOCAL.test(h)) && !DOMAIN.test(t.replace(/\w+:\/\/[^\s"'`]*/g, ' ')) && !/\bprocess\.env\b|\benviron\b|\bgetenv\b|\bargv\b|dotenv|\binput\(|\$\{?\w*(url|host|api|base)\w*/i.test(t);
}
// Къде отива една заявка в програма: true е този компютър, false е навън, null не личи. Името (URL, BASE) се търси там, където му е дадена стойност.
function aim(e, t, n = 3) {
  e = e.trim().replace(/^(?:await\s+)+/, ''); let m = /^\w{0,2}["'`](?:(?:https?|wss?):)?\/\/([^"'`\/\s]*)/i.exec(e);
  if (m && !/^\$?\{|^%s/.test(m[1])) return LOCAL.test(hostOf(m[1].replace(/\$?\{[^]*/, '')));
  if (/^\w{0,2}["'`]\/(?!\/)/.test(e)) return /\b(base_?url|prefix_?url|host(name)?)["']?\s*[:=]/i.test(t) ? null : true;   // „/api/lead“ без сайт отпред е код за страница: в програма не тръгва наникъде, освен ако сайтът е казан отделно
  const id = (m = /^\w{0,2}["'`](?:https?:\/\/)?\$?\{\s*([\w.$]+)/.exec(e) || /^([A-Za-z_$][\w.$]*)/.exec(e))?.[1]; if (!id || !n) return null;
  const last = id.split('.').at(-1).replace(/\$/g, '\\$'), all = [...t.matchAll(new RegExp(`(?<![\\w$])${last}["']?\\s*(?::\\s*\\w+\\s*)?[:=](?!=)\\s*([^\\n;]{1,300})`, 'g'))].slice(0, 20).map(d => {
    const u = [...d[1].matchAll(/(?:https?|wss?):\/\/([^"'`\/\s,)}]*)/g)].map(x => LOCAL.test(hostOf(x[1]))); return u.length ? u.every(Boolean) : aim(d[1], t, n - 1);
  });
  return all.includes(false) ? false : all.length && all.every(x => x === true) ? true : null;
}
// Първата заявка, която праща нещо извън компютъра, или ''.
function sends(t) {
  let all; const calls = [...t.matchAll(NETS)].map(m => [m.index, m[0]]); for (const [re, need] of WITH.slice(0, 3)) if (need.test(t)) for (const m of t.matchAll(re)) calls.push([m.index, m[0]]);
  for (const [i, x] of calls.sort((a, b) => a[0] - b[0])) {
    if (all ??= here(t)) return ''; if (calls.length > 200) return x;
    const from = Math.max(0, i - 600), w = t.slice(from, i + x.length + 400), c = [...w.matchAll(/\b(?:fetch|axios|got|ky|request|urlopen|Request|post|put|patch|delete|open|\w+Async)\s*\(\s*((?:[^,()\n]|\([^()\n]{0,200}\)){1,300})/gi)].filter(m => from + m.index < i + x.length).at(-1);
    // Заявката трябва още да е отворена при думата: в „fetch(а); const o = { method: 'POST' }; fetch(б, o)“ първата не е тази, която праща.
    const gap = c && from + c.index < i ? t.slice(from + c.index, i).replace(/"[^"\n]*"|'[^'\n]*'/g, '') : '(', open = gap.split('(').length > gap.split(')').length, base = c && /^new\s+URL\(/.test(c[1]) && /new\s+URL\([^,()]*,\s*([^)]+)\)/.exec(w.slice(c.index))?.[1];
    const arg = !c || !open ? '' : base || c[1].replace(/^new\s+URL\(\s*/, ''), e = !base && (/^\{/.test(arg) || /^["'`](post|put|patch|delete)/i.test(arg)) ? /\b(?:url|uri|URL)["']?\s*[:=]\s*([^,}\n]+)/.exec(w.slice(c.index))?.[1] || /^\s*,\s*([^,)\n]+)/.exec(w.slice(c.index + c[0].length))?.[1] : arg;
    if (!e || (/^\w*request\b/i.test(c[0]) && /^["'`]\//.test(e.trim())) || aim(e, t) !== true) return x;   // request('POST', '/x'): сайтът е казан другаде
  }
  return '';
}
// Първото, което излиза навън от програма (не от команда): заявка, готова библиотека или адрес, който действа.
function leaks(t) {
  const m = SDK.exec(t) || (ASKS.test(t) && ACTING.exec(t)); if (m) return m[0];
  for (const [re, need, not] of WITH.slice(3)) if (need.test(t) && !not?.test(t)) { re.lastIndex = 0; const m = re.exec(t); re.lastIndex = 0; if (m) return m[0]; }
  return sends(t);
}
/* ---- скриптове ---- */
// Скрипт, който ботът сам е написал, може всичко, което може и команда. Затова се чете и се съди по същите правила, заедно с файловете, които вика.
const INTERP = /^(ba|z|da|k|fi)?sh$|^(node|nodejs|bun|deno|tsx|ts-node|vite-node|esno|jiti|nodemon|ruby|php|perl|rscript|lua|pwsh|powershell|osascript)$|^python[\d.]*w?$|^py$/, SHELL = /^((ba|z|da|k|fi)?sh)$/, PWSH = /^(pwsh|powershell)$/;
const CMDS = /\.(sh|bash|zsh|command|tool|ps1|bat|cmd)$/i, PROGRAMS = /\.([cm]?[jt]sx?|pyw?|rb|php|pl|r|lua|applescript|scpt)$/i, OUTSIDE = /[\\/](node_modules|site-packages|dist-packages|\.?venv|Cellar|Homebrew)[\\/]|^\/(usr|bin|sbin|opt|System|Library|Applications|dev)\/|^[a-z]:\\(windows|program files)/i;
// Инструментите в домашната папка (nvm, cargo) не са писани от бот. Настройките на терминала също.
const TOOLS_HOME = new RegExp('^' + homedir().replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[\\\\/]\\.((nvm|oh-my-zsh|cargo|rbenv|pyenv|bun|deno|sdkman|volta|asdf|local|npm|cache|gem|rustup)[\\\\/]|(zshrc|zprofile|zshenv|bashrc|bash_profile|profile)$)');
// Умение или добавка на Claude е сложена от човек, като всяка друга програма, и си чисти своите файлове. Прати ли нещо навън, пак се пита.
const SKILL = p => ['skills', 'plugins'].some(k => p.startsWith(join(homedir(), '.claude', k) + sep));
const RUNNER = /^(sudo|env|nohup|exec|xargs|time|g?timeout|command|nice|caffeinate|setsid|find|parallel|watch|entr|eval|dotenv|env-cmd|cross-env|arch|stdbuf|script|retry|wait-on|start-server-and-test|uv|poetry|pipenv|rye|pdm|npx|bunx|open|start|start-process|call)$/;
const isFile = p => { try { return statSync(p).isFile(); } catch { return false; } }, isDir = p => { try { return statSync(p).isDirectory(); } catch { return false; } };
const expand = p => home(p.replace(/^(\$HOME|\$\{HOME\}|\$env:USERPROFILE|%USERPROFILE%)(?=[\\/]|$)/i, '~'));
const locate = (v, dirs, ok = isFile, exts = ['']) => { v = expand(v); if (!v || v.length > 1000 || v.includes('\0')) return ''; for (const d of dirs) for (const e of exts) { const p = isAbsolute(v) ? v + e : join(d, v + e); if (ok(p)) return resolve(p); } return ''; };
const label = (p, x) => { const r = relative(x.at, p); return (r && !r.startsWith('..') && !isAbsolute(r) ? r : p.startsWith(homedir() + sep) ? '~' + p.slice(homedir().length) : p).replaceAll('\\', '/'); };
// Файлът като текст. null: не е обикновен файл, над 1 MB е или е двоичен. Чужда програма, събрана в един ред, не е писана от бот и не се чете.
function script(p) {
  try {
    const st = statSync(p); if (!st.isFile() || st.size > 1e6 || !st.size) return null; const b = readFileSync(p);
    const t = b[0] === 0xff && b[1] === 0xfe ? b.toString('utf16le') : b.toString('utf8'); if (t.slice(0, 8000).includes('\0')) return null;
    if ((b.length > 2e5 || /[^\n]{5000}/.test(t)) && /[\\/](dist|build|out|vendor|\.next|\.output)[\\/]|\.min\.[cm]?js$/.test(p)) return null; return t.replace(/^\ufeff/, '');
  } catch { return null; }
}
const kindOfFile = (p, t, by = '') => CMDS.test(p) ? 'sh' : PROGRAMS.test(p) ? 'code' : by ? (SHELL.test(by) || PWSH.test(by) ? 'sh' : 'code') : /^#!.*\b(node|bun|deno|python[\d.]*|ruby|perl|php|osascript)\b/.test(t) ? 'code' : 'sh';
// Папките, които самата програма прави наново (dist, .next), и временните файлове на скрипта не са работа на Семир.
const MADE = '(?:dist|build|coverage|node_modules|__pycache__|tmp|temp|\\.(?:next|nuxt|output|content-collections|contentlayer|source|svelte-kit|astro|vite|turbo|parcel-cache|cache|pytest_cache|tmp|temp))';
function spare(t) {
  const tmp = new Set(); if (/mkdtemp|mktemp|tmpdir\(|tempfile|TemporaryDirectory|mkstemp/.test(t)) for (let k = 0; k < 2; k++) for (const m of t.matchAll(new RegExp(`(?<![\\w.$])([A-Za-z_]\\w*)\\s*(?::\\s*\\w+\\s*)?=\\s*[^\\n;]{0,300}?(?:mkdtemp|mktemp|tmpdir\\(|tempfile\\.|gettempdir|TemporaryDirectory|mkstemp${tmp.size ? '|\\b(?:' + [...tmp].join('|') + ')\\b' : ''})`, 'g'))) if (tmp.size < 50) tmp.add(m[1]);
  for (const m of t.matchAll(new RegExp(`(?<![\\w.$])([A-Za-z_]\\w*)\\s*(?::\\s*\\w+\\s*)?=\\s*[^\\n;]{0,200}["'\`/]${MADE}(?:/(?:(?!\\.\\.)[^"'\`\\n])*)?["'\`]\\s*\\)*\\s*(?=[;\\n]|$)`, 'g'))) if (tmp.size < 50) tmp.add(m[1]);   // const out = join(root, 'dist')
  if (tmp.size) for (const m of t.matchAll(new RegExp(`\\b([A-Za-z_]\\w*)\\s+(?:of|in)\\s+[^\\n]{0,100}\\b(?:${[...tmp].join('|')})\\b`, 'g'))) if (tmp.size < 80) tmp.add(m[1]);
  const T = tmp.size ? [...tmp].join('|') : '(?!)', path = `["']?(?:(?:\\.\\/)?${MADE}(?:\\/[^\\s"';&|()]*)?|\\/tmp\\/[^\\s"';&|()]+|\\$\\{?(?:${T}|TMPDIR)\\b[^\\s;&|()]*)["']?`;
  return t.replace(new RegExp(`\\b(?:rm|rimraf|del-cli|rmdir|git clean)(?:[ \\t]+(?:-[\\w-]+|(?![^\\s;&|]*\\.\\.)${path}))+(?=[ \\t]*(?:$|[;&|)\\n'"\`]))`, 'g'), 'чисти')
    .replace(new RegExp(`(?:\\b\\w+\\.){0,3}\\b(?:rmSync|rm|rmdirSync|unlinkSync|unlink|rmdir|rimraf|rimrafSync|remove|rmtree)\\(\\s*(?:(?:path\\.)?(?:join|resolve)\\(\\s*(?:[\\w.]+\\s*,\\s*)?)?(?:["'\`](?:\\.\\/)?${MADE}(?:\\/(?:(?!\\.\\.)[^"'\`\\n])*)?["'\`]|(?:${T})\\b(?:\\.name\\b)?)`, 'g'), 'чисти(').replace(new RegExp(`\\b(?:(?:pathlib\\.)?Path\\(\\s*(?:${T}|["']${MADE}["'])\\s*\\)|(?:${T}))\\.(?:unlink|rmdir)\\(`, 'g'), 'чисти(');
}
// Какво трие в програма: само истинско извикване. „rm“ в текст, в коментар или в import още не трие нищо.
const ERASES = any('\\b(os|shutil|fs|fsp|fse|fsPromises|promises|FileUtils|shell|shelljs|sh)\\.(remove|unlink|rmdir|removedirs|rm|rmtree|rm_rf|rm_r|rm_f)(Sync)?\\s*\\(', '(?<!\\b(def|function)\\s+)\\b(rmSync|rmdirSync|unlinkSync|rmtree|send2trash|rimraf|rimrafSync|emptyDirSync|removeSync)\\s*\\(', '(?<!\\b(def|function)\\s+|[\\w$.])(rm|unlink|rmdir|trash)\\s*\\(\\s*[^)\\s]', '\\.(unlink|rmdir)\\s*\\(', '\\bFile\\.delete\\s*\\(', '\\bfiles?\\(\\)\\.delete\\s*\\(', '\\bdrive\\.files\\.delete\\s*\\(',
  '\\.from\\([^()]{0,200}\\)\\s*\\.delete\\s*\\(\\s*\\)', '\\bdelete_?objects?\\s*\\(', '\\bDeleteObjects?Command\\b', '\\.(deleteMany|delete_many|dropDatabase|dropCollection|drop_all)\\s*\\('), REMOTEDB = /\b(psycopg2?|asyncpg|pymysql|mysql|mariadb|postgres|supabase|sqlalchemy|bigquery|["']pg["'])\b/i, WIPES = /\b(delete\s+from|drop\s+(table|database|schema)|truncate\s+table)\b/i;
// Без коментарите и без кода за страница, който програмата само записва. Редовете си остават на местата.
function lean(t, hash) {
  const wipe = (re, end) => { let r = '', at = 0, m; const low = t.toLowerCase(); re.lastIndex = 0; while ((m = re.exec(t))) { const k = low.indexOf(end, m.index + m[0].length); if (k < 0) break; r += t.slice(at, m.index) + t.slice(m.index, k + end.length).replace(/[^\n]+/g, ' '); re.lastIndex = at = k + end.length; } t = r + t.slice(at); };
  wipe(/<script\b[^>]{0,500}>/gi, '</script>'); if (!hash) wipe(/^[ \t]*\/\*/gm, '*/');
  return t.replace(hash ? /^[ \t]*#[^\n]*$/gm : /^[ \t]*(\/\/|\*(?=[ \/]))[^\n]*$/gm, '').replace(hash ? /[ \t]#[ \t][^\n"'`]*$/gm : /[ \t]\/\/[ \t][^\n"'`]*$/gm, '');
}
const STOP = { lock: 'Тази папка не се пипа.', board: 'Таблото го пипа само Семир.', chats: 'Чатовете се четат само от Jarvis и само тези, които Семир е избрал.', del: 'Нищо не се трие. Премести старото в папка „Архив“.', git: 'Промените в git не се изхвърлят. Запази ги с git stash.', kill: 'Така спира и самият Jarvis. Спри само своя процес, по номера му.', bot: 'Не пускай друг агент от командния ред. Ползвай delegate.', far: 'Търси в папката на задачата, не в целия компютър.', data: 'Данни в база не се трият.', chrome: 'Профилът на браузъра на Семир не се пипа.', hide: 'Скрит код не се изпълнява. Напиши го открито.' };
// Код, който се разкодира и веднага се изпълнява, не може да се прочете нито от пазача, нито от Семир.
const HIDDEN = /\b(?:base64\s+(?:-\w*[dD]\w*|--decode)|xxd\s+-r|openssl\s+(?:enc|base64)\s[^\n;|]{0,300}-d)\b[^\n;|]{0,300}\|\s*(?:sudo\s+)?(?:\S{0,100}\/)?(?:(?:ba|z|da|k)?sh|node|python[\d.]*|perl|ruby|php)\b|\b(?:exec|eval)\s*\([^\n]{0,200}(?:b64decode|atob\s*\(|fromhex|['"]base64['"])/;
const LOCKED = /\.jarvis\b|\.credentials\.json|\.codex[\\/]auth|[\\/]\.ssh\b|JARVIS_HOME|find-generic-password|jarvis\.db/i, PROFILE = /(Application Support[\\/]{1,4}(Google[\\/]{1,4}Chrome|Microsoft Edge|BraveSoftware|Arc|Firefox)|[\\/]{1,4}(Google[\\/]{1,4}Chrome|Microsoft[\\/]{1,4}Edge|Brave-Browser)[\\/]{1,4}User Data)\b/i;
// „Да“-то на Семир е бутон в таблото. В неговия браузър той вече е влязъл, затова адресът на таблото е забранен, както и да е изписан.
function boardIn(text, ctx) {
  let u; try { u = new URL(ctx.url); } catch { return false; } const h = u.hostname.toLowerCase().replace(/\.$/, ''), here = LOCAL.test(h);
  let t = String(text).normalize('NFKC').toLowerCase().replace(/%([2-7][0-9a-f])/g, (_, x) => String.fromCharCode(parseInt(x, 16))).replace(/[\u3002\uff61]/g, '.'); const names = here ? ['localhost', '127.0.0.1', '[::1]', '0.0.0.0'] : [h, domainToUnicode(h)];
  return names.some(n => n && new RegExp(`(?<![\\w.\\-\\u0400-\\u04ff])${n.replace(/[.[\]]/g, '\\$&')}\\.?${here ? (u.port ? `:${u.port}(?!\\d)` : '(?![\\w.:-])') : '(?![\\w-]|\\.\\w)'}`).test(t));
}
// Шаблон като ~/.jar* или търсене и копиране на цялата домашна папка също стига до ключа на компютъра.
function pries(segs, x) {
  const keys = [HOME, join(homedir(), '.claude', '.credentials.json'), join(homedir(), '.codex', 'auth.json'), join(homedir(), '.ssh')]; let dirs = x.dirs;
  const glob = v => { v = expand(v); const p = isAbsolute(v) ? [resolve('/')] : dirs; return p.some(d => { const a = join(d, v).split(sep).filter(Boolean); return keys.some(k => k.split(sep).filter(Boolean).every((y, i) => i >= a.length || (a[i] === y ? true : /[*?[{]/.test(a[i]) && !(/^[*?[]/.test(a[i]) && y[0] === '.') && like(a[i], y))) && a.length >= 1 && a.some((q, i) => /[*?[{]/.test(q) && k.split(sep).filter(Boolean)[i])); }); };
  const over = v => { v = expand(v).replace(/[\\/]\.?$/, '') || sep; const p = isAbsolute(v) ? v : join(dirs[0], v); return !/[*?[]/.test(v) && inside(HOME, p); };
  for (const s of segs) {
    const b = body(s), n = b[0] ? nameOf(b[0].v) : '', a = b.slice(1).map(w => w.v), args = a.filter(v => v[0] !== '-');
    if ([...b, ...s.from].some(w => w.wild && !w.sub && glob(w.v))) return STOP.lock;
    if (/^(cd|pushd|set-location|sl)$/.test(n)) { const d = args.length ? locate(args[0], dirs, isDir) : homedir(); if (d) dirs = [d, ...dirs]; continue; }
    const deep = /^([ef]?grep|zgrep)$/.test(n) ? a.some(v => /^(-\w*[rR]\w*|--(dereference-)?recursive)$/.test(v)) : /^(rg|ag|ack)$/.test(n) || (/^(cp|scp)$/.test(n) && a.some(v => /^(-\w*[rRa]\w*|--recursive|--archive)$/.test(v))) || (n === 'zip' && a.some(v => /^-\w*r/.test(v))) || /^(rsync|tar|ditto|7z|copy-item|robocopy|xcopy)$/.test(n);
    if (deep && (args.some(over) || (/^(rg|ag|ack|[ef]?grep|zgrep)$/.test(n) && args.length < 2 && over('.')))) return STOP.far;
    if (n === 'find' && (a.some(v => /^-(exec|execdir|ok|okdir)$/.test(v)) || s.op === '|') && args.slice(0, 1).some(over)) { const i = a.findIndex(v => /^-i?name$/.test(v)); if ((a.includes('-exec') || a.includes('-execdir') || nameOf(body(segs[segs.indexOf(s) + 1] || { words: [] })[0]?.v || '') === 'xargs') && (i < 0 || ['config.json', 'x.json', 'jarvis.db', 'agent.mjs', 'id_rsa'].some(y => like(a[i + 1] || '*', y)))) return STOP.far; }
  }
  return '';
}
const like = (g, y) => { try { return new RegExp('^' + g.replace(/[.+^$()|\\]/g, '\\$&').replace(/\*+/g, '.*').replace(/\?/g, '.').replace(/\{([^{}]*)\}/g, (_, l) => `(?:${l.replaceAll(',', '|')})`).replace(/\[!/g, '[^') + '$', 'i').test(y); } catch { return true; } };
// git checkout index.html връща файла и изхвърля незаписаната работа в него. Файл и клон се различават по това какво има в папката.
function undoes(b, dirs) {
  const a = b.slice(1).map(w => w.v); let i = 0; while (i < a.length && a[i][0] === '-') { if (a[i] === '-C') { const d = locate(a[i + 1] || '', dirs, isDir); if (d) dirs = [d]; } i += /^(-C|-c|--git-dir|--work-tree|--namespace)$/.test(a[i]) ? 2 : 1; }
  if (a[i] !== 'checkout') return false; const r = a.slice(i + 1); if (r.some(v => /^(-[bBt]|--orphan|--track|--ours|--theirs|--detach)$/.test(v))) return false;
  const git = (() => { let d = dirs[0]; for (let k = 0; k < 12; k++) { if (isDir(join(d, '.git'))) return join(d, '.git'); if (dirname(d) === d) break; d = dirname(d); } return ''; })();
  const branch = v => { try { return !!git && (existsSync(join(git, 'refs', 'heads', v)) || existsSync(join(git, 'refs', 'tags', v)) || (existsSync(join(git, 'packed-refs')) && readFileSync(join(git, 'packed-refs'), 'utf8').includes('/' + v + '\n'))); } catch { return false; } };
  return r.filter(v => v[0] !== '-').some(v => !branch(v) && (locate(v, dirs, existsSync) || /\.(html?|css|s[ac]ss|less|[cm]?[jt]sx?|json|md|txt|py|php|rb|sh|ya?ml|toml|vue|svelte|astro|xml|svg|png|jpe?g|webp|gif|pdf|csv|docx?|xlsx?|pptx?|env|lock|ini|conf)$/i.test(v)));
}
// „> отчет.md“ и „cp /dev/null отчет.md“ оставят файла празен. Нов файл и дневник (.log, /tmp) не са загуба.
function drains(s, b, dirs) {
  const n = b[0] ? nameOf(b[0].v) : '', a = b.slice(1).map(w => w.v), full = v => { const p = locate(v, dirs); try { return !!p && statSync(p).size > 0 && !/\.(log|tmp|pid|lock)$|^(\/private)?\/tmp\//i.test(p); } catch { return false; } };
  const blank = !b.length || /^(:|true)$/.test(n) || (/^(echo|printf)$/.test(n) && a.every(v => v === '-n' || v === '')) && (n === 'printf' || a.includes('-n')) || (n === 'cat' && a.length === 1 && a[0] === '/dev/null');
  if (blank && !s.body && s.to.some(w => !w.add && full(w.v))) return true;
  return (n === 'cp' && a.includes('/dev/null') && full(a.at(-1))) || (n === 'mv' && a.at(-1) === '/dev/null');
}
/* ---- какво пуска командата ---- */
const lineOf = (t, s) => { const i = s ? t.indexOf(s) : -1; return i < 0 ? '' : `ред ${t.slice(0, i).split('\n').length}: `; };
// Отказът казва къде точно е пречката, за да може ботът да я оправи сам.
const halt = (why, x, t = '', s = '') => ({ ...no(x.script ? `Скриптът ${x.script} не минава${s ? ` (${lineOf(t, s.trim().split('\n')[0])}„${cut(s, 60)}“)` : ''}. ${why}` : why), script: x.script, hard: [STOP.lock, STOP.board, STOP.chats, STOP.chrome, STOP.far].includes(why) });
const kindOf = s => /budget|bid_amount/i.test(s) ? 'budget' : /\bstripe\b/i.test(s) ? 'paid' : /push|deploy|publish|terraform|pulumi|\beas\b|railway|update-function|--prod|release|merge|vercel|netlify|wrangler|firebase|surge|gh-pages|\bs3\b/i.test(s) ? 'publish' : 'send';
const asks = (kind, x, why = 'праща нещо навън') => ({ v: 'ask', kind, title: x.script ? `Скрипт, който ${why}: ${x.script}` : `Команда, която ${why}`, files: [] });
const RANK = { budget: 3, publish: 2, paid: 2, send: 1 }, worse = (a, b) => !a ? b : !b ? a : { ...(RANK[b.kind] > RANK[a.kind] ? { ...a, kind: b.kind } : a), files: [...a.files, ...b.files] };
const SETS = /\b\w*(budget|bid_amount)\w*["']?\s*[:=]/i, EXTS = ['', '.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx', '.py', '/index.js', '/index.mjs', '/index.ts', '/__main__.py', '/__init__.py'];
const up = (dirs, f) => { for (let d of dirs) for (let k = 0; k < 8; k++) { if (isFile(join(d, f))) return join(d, f); const p = dirname(d); if (p === d) break; d = p; } return ''; };
const inner = v => [...v.matchAll(/[$<>]\(((?:[^()]|\((?:[^()]|\([^()]*\))*\))*)\)|`([^`]*)`/g)].map(m => m[1] ?? m[2]);

// Всичко, което тези команди ще изпълнят: файлове (file), код в реда (code) и команди в командите (cmd).
function runs(segs, x) {
  const out = [], vars = named(segs), made = new Set(); let dirs = x.dirs;
  let test = false, lang = ''; const val = v => { v = v.replace(/^\$\{?(\w+)\}?(?=[\\/]|$)/, (m, n) => vars[n] || m); return locate(v, dirs) ? v : v.replace(/^(\$\{?\w+(:-[^}]*)?\}?|\$\([^]*\)|%~dp0|%\w+%)[\\/]*/, './'); };
  const file = (v, exts) => { const p = v && locate(val(v), dirs, isFile, exts); if (p && !made.has(p)) out.push({ file: p, dirs, test, lang }); return !!p; }, cmd = (c, ps = x.ps, d = dirs) => { if (c?.trim()) out.push({ cmd: c, dirs: d, ps }); };
  const pack = (names, extra, where = dirs) => {   // npm run X, заедно с preX и postX
    const p = up(where, 'package.json'), all = p && readOr(p).scripts; if (!all || typeof all !== 'object') return false; const d = [dirname(p), ...dirs]; let hit = false;
    for (const n of names) for (const k of Object.keys(all)) if (n.includes('*') ? like(n, k) : k === n || k === 'pre' + n || k === 'post' + n) { hit = true; const c = String(all[k]) + (k === n && extra ? ' ' + extra : ''); out.push({ cmd: c, dirs: d, ps: false, script: `${label(p, x)}, „${k}“`, file: p, key: k }); }
    return hit;
  };
  segs.forEach((s, at) => {
    const b = body(s), n0 = b[0] ? nameOf(b[0].v) : '', prev = segs[at - 1]?.op === '|' ? segs[at - 1] : null;
    for (const w of [...s.words, ...s.from, ...s.to]) if (w.sub) inner(w.v).forEach(c => cmd(c)); if (s.sub && s.body) inner(s.body).forEach(c => cmd(c));
    if (/^(cd|pushd|set-location|sl)$/.test(n0)) { const d = b[1] && locate(val(b.find((w, i) => i && w.v[0] !== '-')?.v || '~'), dirs, isDir); if (d) dirs = [d, ...dirs]; return; }
    const wrote = [...s.to, ...(n0 === 'tee' ? b.slice(1) : /^(cp|mv|install)$/.test(n0) ? b.slice(-1) : [])];
    if (b.length && !(LOOKS.test(n0) && !b.some(w => w.sub))) {
      const vs = b.map(w => w.v), names = vs.map(nameOf); let k = names.findIndex((n, i) => INTERP.test(n) && (!i || RUNNER.test(n0) || (/^(npm|pnpm|yarn)$/.test(n0) && (i === 1 || /^(exec|x|dlx)$/.test(vs[1])))) && vs[i][0] !== '-');
      if (/^(eval)$/.test(n0)) cmd(vs.slice(1).join(' '));
      if (/^(eval|source|\.)$/.test(n0) || SHELL.test(names[k])) for (const w of b) if (w.sub) for (const c of inner(w.v)) { const m = /^\s*(?:cat\s+|<\s*)([^|;&]+?)\s*$/.exec(c); if (m) file(m[1].replace(/^(["'])(.*)\1$/, '$2')); }   // eval "$(cat x.sh)" и bash <(cat x.sh) пускат файла
      if (n0 === 'cmd') { const i = vs.findIndex(v => /^\/[ck]$/i.test(v)); if (i > 0) cmd(vs.slice(i + 1).join(' '), true); }
      if (k < 0 && /^(source|\.|call)$/.test(n0)) file(vs[1]);
      else if (k < 0) {   // самият файл е програмата: ./prati.sh, също след sudo, nohup, xargs
        const from = n0 === 'find' ? vs.findIndex(v => /^-(exec|execdir|ok|okdir)$/.test(v)) + 1 || vs.length : 0;
        for (let i = from; i < vs.length && (!i || RUNNER.test(n0)); i++) { const v = vs[i], doc = /^(open|start|start-process)$/.test(n0) && !CMDS.test(v); if (v[0] !== '-' && !doc && (/[\\/]/.test(v) || CMDS.test(v) || (PROGRAMS.test(v) && (x.ps || /^(uv|poetry|pipenv|rye|pdm)$/.test(n0)))) && file(v)) break; }
      } else {
        const n = names[k], sh = SHELL.test(n), pw = PWSH.test(n), py = /^py/.test(n), a = vs.slice(k + 1); let main = false, i = 0; lang = py ? 'py' : n; const own = a.slice(0, (a.findIndex(v => v[0] !== '-') + 1 || a.length + 1) - 1), proba = own.includes('--test'); test = proba || (n === 'bun' && a[0] === 'test');   // само ключовете преди името на файла са за самата програма
        if (sh ? /^-[vxeu]*n[vxeu]*$/.test(a[0]) : /^(node|nodejs|ruby|perl)$/.test(n) ? own.some(v => /^(-c|--check)$/.test(v)) : n === 'php' && a[0] === '-l') return;   // само проверява написаното
        if (n === 'deno' && /^(run|test|serve|task|eval)$/.test(a[0])) { if (a[0] === 'task') { pack([a[1]], ''); main = true; } else if (a[0] === 'eval') { out.push({ code: a[1] || '', lang: 'js', dirs }); main = true; } i = 1; }
        if (n === 'bun') { if (/^(run|x|test)$/.test(a[0])) i = 1; else if (/^(install|i|add|build|create|pm|upgrade|init|link|remove|rm|update)$/.test(a[0])) { if (/^(install|i|add)$/.test(a[0])) pack(['install', 'prepare'], ''); main = true; } }
        for (; i < a.length && !main; i++) {
          const v = a[i], nx = a[i + 1] ?? '';
          if (v[0] === '-' && v.length > 1) {
            if (sh && /^-[a-z]*c$/.test(v)) { cmd(nx, false); main = true; }
            else if (pw && /^-(c|co\w*)$/i.test(v)) { cmd(a.slice(i + 1).join(' '), true); main = true; }
            else if (pw && /^-(e|en\w*|ec)$/i.test(v)) { cmd(Buffer.from(nx, 'base64').toString('utf16le'), true); main = true; }
            else if (!sh && !pw && (py || v !== '-c') && /^(-c|-e|-r|-p|-pe|-ne|--eval|--print|-pi?e)$/.test(v) && !(v === '-r' && /^(node|nodejs|tsx|ts-node|bun)$/.test(n)) && !(v === '-p' && py)) { out.push({ code: nx, lang: py ? 'py' : n, dirs }); main = true; }
            else if (/^--(eval|print)=/.test(v)) { out.push({ code: v.replace(/^[^=]*=/, ''), lang: 'js', dirs }); main = true; }
            else if (py && v === '-m') { main = file(nx.replaceAll('.', '/'), ['.py', '/__main__.py']) || true; }
            else if (/^--run$/.test(v)) main = pack([nx], '') || true;
            else if (/^(-r|--require|--import|--loader|--experimental-loader)$/.test(v)) { file(nx, EXTS); i++; }
            else if (/^--(require|import|loader)=/.test(v)) file(v.replace(/^[^=]*=/, ''), EXTS);
            continue;
          }
          if (v === '-' || /(^|[\\/])\.env|\.(json|toml|ya?ml|ini|cfg)$/i.test(v)) continue;
          if (n === 'bun' && pack([v], a.slice(i + 1).join(' '))) break;
          if (file(v, EXTS)) { if (!proba && n !== 'nodemon') main = true; } else if (!a[i - 1]?.startsWith('-') && !proba) main = true;
        }
        if (!main) {   // програмата чете кода си от <<E, от файл или от предната команда
          if (s.body) out.push(sh || pw ? { cmd: s.body, dirs, ps: pw } : { code: s.body, lang: py ? 'py' : n, dirs }); s.from.forEach(w => file(w.v));
          if (prev && /^(cat|bat|type|get-content|gc)$/.test(nameOf(body(prev)[0]?.v || ''))) body(prev).slice(1).forEach(w => { if (w.v[0] !== '-') file(w.v); });
        }
      }
      const pm = names.findIndex((n, i) => /^(npm|pnpm|yarn|composer)$/.test(n) && (!i || RUNNER.test(n0)));
      if (pm >= 0) {
        const a = vs.slice(pm + 1), dash = a.indexOf('--'), rest = dash >= 0 ? a.slice(dash + 1).join(' ') : ''; let where = dirs; const w = [];
        for (let i = 0; i < (dash < 0 ? a.length : dash); i++) {
          const m = /^(?:-C|--prefix|--dir|--cwd|-d|--working-dir)(?:=(.*))?$/.exec(a[i]), g = /^(?:-w|-F|--filter|--workspace)(?:=(.*))?$/.exec(a[i]);
          if (m || g) { const v = (m || g)[1] ?? a[++i] ?? '', ds = m ? [locate(val(v), dirs, isDir)] : ['', 'packages', 'apps', 'sites'].map(q => locate(join(q, v.replace(/^@[^/]*\//, '')), dirs, isDir)); where = [...ds.filter(Boolean), ...where]; }
          else if (a[i][0] !== '-') w.push(a[i]);
        }
        const v = w[0] === 'workspace' ? w.slice(2) : w[0] === 'global' ? [] : w;
        if (names[pm] === 'composer') { const p = up(where, 'composer.json'), all = p && readOr(p).scripts; if (all && v[0]) for (const c of [all[/^run/.test(v[0]) ? v[1] : v[0]]].flat()) if (typeof c === 'string') out.push({ cmd: c, dirs: [dirname(p), ...dirs], ps: false, script: label(p, x), file: p }); }
        else if (/^(run|run-script|rum|urn)$/.test(v[0])) pack([v[1]], rest || (names[pm] === 'npm' ? '' : v.slice(2).join(' ')), where);
        else if (/^(t|tst|test)$/.test(v[0])) pack(['test'], rest, where); else if (/^(start|stop|restart)$/.test(v[0])) pack([v[0]], rest, where);
        else if ((/^(install|i|ci|add|it|install-test)$/.test(v[0]) || (!v[0] && names[pm] === 'yarn')) && !a.includes('--ignore-scripts')) pack(['install', 'prepare'], '', where);
        else if (names[pm] !== 'npm' && v[0]) pack([v[0]], v.slice(1).join(' '), where);
      }
      if (/^(run-s|run-p|npm-run-all\d?)$/.test(n0)) pack(vs.slice(1).filter(v => v[0] !== '-'), '');
      if (/^(concurrently|start-server-and-test)$/.test(names.find(n => /^(concurrently|start-server-and-test)$/.test(n)) || '')) for (const v of vs.slice(1)) { const m = /^(?:npm|pnpm|yarn|bun):(.+)$/.exec(v); if (m) pack([m[1]], ''); else if (/\s/.test(v)) cmd(v); else if (n0 === 'start-server-and-test') pack([v], ''); }
      if (/^(g?make|just)$/.test(n0)) recipe(n0, vs, dirs, out, x);
    }
    test = false; lang = ''; for (const w of wrote) { const v = expand(w.v); for (const d of isAbsolute(v) ? [''] : dirs) made.add(resolve(d, v)); }   // файлът се пише от същата команда: старото му съдържание не важи, а новото е в самата команда
  });
  return out;
}
// make X: редовете под целта и под това, от което тя зависи.
function recipe(prog, vs, dirs, out, x) {
  const C = vs.indexOf('-C'), F = vs.findIndex(v => /^(-f|--file|--makefile|--justfile)$/.test(v)), d = C > 0 ? [locate(vs[C + 1] || '', dirs, isDir), ...dirs].filter(Boolean) : dirs;
  const p = F > 0 ? locate(vs[F + 1] || '', d) : (prog === 'just' ? ['justfile', 'Justfile', '.justfile'] : ['Makefile', 'makefile', 'GNUmakefile']).map(f => locate(f, d)).find(Boolean), t = p && script(p); if (!t) return;
  const rules = Object.create(null), vars = Object.create(null); let cur = [], first = ''; for (const l of t.replace(/\\\r?\n/g, ' ').split(/\r?\n/)) {
    const v = /^(\w+)\s*[:?+]?=\s*(.*)$/.exec(l), m = !v && /^([^\s#:=][^#:=]*):(?!=)\s*([^#]*)/.exec(l); if (v) vars[v[1]] = v[2]; else if (m) { cur = m[1].trim().split(/\s+/).slice(0, prog === 'just' ? 1 : 20); for (const n of cur) { rules[n] ??= { need: [], do: [] }; rules[n].need.push(...m[2].split(/[\s|()]+/).filter(Boolean)); if (n[0] !== '.') first ||= n; } } else if (/^\s+\S/.test(l)) for (const n of cur) rules[n].do.push(l.trim().replace(/^[@+-]+/, ''));
  }
  const want = vs.slice(1).filter((v, i, a) => v[0] !== '-' && !v.includes('=') && !/^-[Cfj]$/.test(a[i - 1] || '')), seen = new Set(), go = n => { if (seen.has(n) || seen.size > 40 || !rules[n]) return; seen.add(n); rules[n].need.forEach(go); const c = rules[n].do.join('\n').replace(/\$[({](\w+)[)}]/g, (m, k) => vars[k] ?? m).replaceAll('$$', '$'); if (c) out.push({ cmd: c, dirs: [dirname(p), ...dirs], ps: false, script: `${label(p, x)}, „${n}“`, file: p }); };
  (want.length ? want : [first]).forEach(go);
}
// Командите, които една програма пуска: exec("…"), subprocess.run(["git", "push"]) и подобни.
const EXEC = /(?:\b(?:exec|execSync|execFile|execFileSync|spawn|spawnSync|execa|execaSync|execaCommand|execaCommandSync|fork|system|popen|Popen|check_call|check_output|getoutput|getstatusoutput|create_subprocess_shell|create_subprocess_exec|shell_exec|passthru|proc_open|run|call|sh)\s*\(\s*|\$(?=`))/g, LIT = /[rfbuRFBU]{0,2}("""[^]*?"""|'''[^]*?'''|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\[^]|[^`\\])*`)/y;
function shells(t, lang) {
  const out = [], word = e => /execPath|argv\[0\]|argv0/.test(e) ? 'node' : /executable/.test(e) ? 'python3' : 'X', bare = s => s.replace(/^("""|'''|["'`])([^]*)\1$/, '$2').replace(/\\(["'`\\$])/g, '$1').replace(/\\n/g, '\n').replace(/\\t/g, ' '), quote = s => /^[\w@%+=:,.\/~-]+$/.test(s) ? s : "'" + s.replaceAll("'", `'\\''`) + "'";
  const list = i => { const w = []; for (let k = i + 1, n = 0; n++ < 200;) { while (/[\s,]/.test(t[k] ?? '')) k++; if (t[k] === undefined || t[k] === ']') break; LIT.lastIndex = k; const m = LIT.exec(t); if (m) { w.push(quote(bare(m[1]))); k += m[0].length; } else { const e = /^[^,\]"'`]{1,300}/.exec(t.slice(k, k + 300))?.[0]; if (!e) break; w.push(word(e)); k += e.length; } } return w.join(' '); };
  const read = (i, n) => {
    if (t[i] === '[') return list(i); LIT.lastIndex = i; const m = LIT.exec(t); let c = '', j = i;
    if (m) { c = bare(m[1]); j += m[0].length; } else { const e = /^[\w.$]+(\[0\])?/.exec(t.slice(i, i + 80))?.[0]; if (!e) return ''; j += e.length; if (word(e) !== 'X') c = word(e); else if (n) { const d = new RegExp(`(?<![\\w.$])${e.split('.').at(-1).replace(/[$[\]]/g, '\\$&')}\\s*(?::\\s*\\w+(?:\\[\\w+\\])?\\s*)?=\\s*(?=[\\["'\`fr])`, 'g'), l = [...t.matchAll(d)].slice(0, 5).map(q => read(q.index + q[0].length, 0)).filter(Boolean); if (l.length) return l.join('\n'); } }
    const g = /^\s*,\s*(?:args\s*=\s*)?\[/.exec(t.slice(j, j + 60)); if (g) return (c || 'X') + ' ' + list(j + g[0].length - 1);
    if (/^(create_subprocess_exec|execlp?)/.test(t.slice(Math.max(0, i - 30), i).match(/(\w+)\(\s*$/)?.[1] || '')) { let k = j; for (let q = 0; q < 30; q++) { const y = /^\s*,\s*/.exec(t.slice(k, k + 40)); if (!y) break; k += y[0].length; LIT.lastIndex = k; const z = LIT.exec(t); if (!z) break; c += ' ' + quote(bare(z[1])); k += z[0].length; } }
    return c;
  };
  for (const m of t.matchAll(EXEC)) { if (out.length > 80) break; const c = read(m.index + m[0].length, 1); if (c.trim() && c.length < 2e4) out.push(c); } return out;
}
const imports = (t, py) => py ? [...t.matchAll(/\b(?:exec|run_path|execfile)\s*\(\s*(?:compile\s*\(\s*)?(?:open\s*\(\s*)?["']([^"'\n]{1,200}\.py)["']/g)].map(m => m[1]).concat([...t.matchAll(/^[ \t]*(?:from[ \t]+([\w.]+)[ \t]+import[ \t]+([\w, \t]+)|import[ \t]+([\w., \t]+))|;[ \t]*import[ \t]+([\w., \t]+)/gm)].slice(0, 60)
  .flatMap(m => m[1] ? [m[1], ...(m[1].replace(/\./g, '') ? [] : m[2].split(',').map(v => '.' + v.trim().split(/\s/)[0]))] : (m[3] || m[4]).split(',').map(v => v.trim().split(/\s/)[0])).map(v => v.replace(/^\.+/, '').replaceAll('.', '/')).filter(Boolean))
  : [...t.matchAll(/(?:\bfrom|\bimport|\brequire(?:_once|_relative)?|\binclude(?:_once)?)\s*\(?\s*(?:__DIR__\s*\.\s*)?["']([^"'\n]{1,200})["']/g)].slice(0, 60).map(m => m[1]).filter(v => /^\.{0,2}\//.test(v) || /\.(php|rb)$/.test(v)).map(v => v.replace(/^\/(?=\w)/, './'));
const SERVES = /\.listen\s*\(|\bcreateServer\s*\(|\bBun\.serve\b|\bDeno\.serve\b|\bapp\.run\s*\(|\buvicorn\b|\bserve_forever\b|\bHTTPServer\b/;
// Съди една команда заедно с всичко, което тя пуска. x: at е папката за имената, dirs къде може да е командата, script името на скрипта, в който е тя, deep колко навътре сме, seen прочетените файлове.
function command(c, x) {
  if (LOCKED.test(c) || c.includes(HOME)) return halt(STOP.lock, x); if (CHATS.test(c)) return halt(STOP.chats, x); if (x.deep > 9) return yes;
  const l = c.replace(x.ps ? /`\r?\n/g : /\\\r?\n/g, '  '), segs = split(l, x.ps), f = (segs ? hush(l, segs) : orders(l)).replace(/\bgit\s+rm\s+(?:-{1,2}\w[\w-]*\s+)*--cached\b/g, m => m.replace(' rm', ' ок')), t = x.script ? spare(f) : f;
  if (HIDDEN.test(f)) return halt(STOP.hide, x); if (PROFILE.test(c)) return halt(STOP.chrome, x); if (boardIn(f, x.ctx)) return halt(STOP.board, x);
  let m = DELETE.exec(t) || (x.ps && PSDEL.exec(t)); if (m && !x.skill) return halt(STOP.del, x, c, m[0]);
  if ((m = DROPS.exec(f))) return halt(STOP.git, x, c, m[0]); if (KILLS.test(f)) return halt(STOP.kill, x); if (NESTED.some(r => r.test(f))) return halt(STOP.bot, x);
  let r = null; if (segs) {
    const p = pries(segs, x); if (p) return halt(p, x); let dirs = x.dirs;
    for (const s of segs) { const b = body(s), n = b[0] ? nameOf(b[0].v) : ''; if (/^(cd|pushd)$/.test(n)) { const d = locate(b[1]?.v || '~', dirs, isDir); if (d) dirs = [d, ...dirs]; } if (!x.script && /^(rm|rmdir|unlink|shred|srm|rimraf)$/.test(n)) return halt(STOP.del, x, c, b[0].v); if (n === 'git' && undoes(b, dirs)) return halt(STOP.git, x, c, 'checkout'); if (drains(s, b, dirs)) return halt('Така файлът остава празен. ' + STOP.del, x); }
    for (const y of runs(segs, x)) {
      const again = y.cmd !== undefined && y.file + '\0' + y.cmd; if (y.file && again) { if (x.ran.has(again)) continue; x.ran.add(again); }
      const z = { ...x, dirs: y.dirs, deep: x.deep + 1, test: y.test, lang: y.lang }, q = y.file && !y.cmd ? judge(y.file, z) : y.cmd !== undefined ? command(y.cmd, { ...z, ps: y.ps, script: y.script || x.script }) : code(y.code, y.lang, { ...z, inline: true });
      if (q.v === 'deny') return q; if (q.v === 'ask') r = worse(r, y.key || !y.file ? { ...q, files: [...(y.file ? [[y.file, y.key]] : []), ...q.files] } : q);
    }
  }
  const out = OUTWARD.exec(f) || (posts(f, named(segs)) ? [f] : null) || (hot(f) && regions(f, segs).map(leaks).find(Boolean)); if (out) r = worse(asks(kindOf(x.script ? String(out) + ' ' + (SETS.exec(f)?.[0] || '') : f), x), r);
  if (r) r.files.push(...sent(segs, x)); return r || yes;
}
const hot = f => NET.test(f) || SDK.test(f) || ACTING.test(f) || WITH.some(([re]) => f.search(re) >= 0);
// Парчетата, в които адресът и заявката към него са заедно: една команда с целия си ред, а кодът след <<E отделно.
function regions(f, segs) {
  if (!segs) return [f]; const v = named(segs), out = [], put = t => { if (t.trim()) out.push(t.replace(/\$\{?(\w+)\}?/g, (m, n) => v[n] || m)); }; let a = null;
  segs.forEach((s, i) => { a ??= s.at; if (!'(){}'.includes(s.op) || i === segs.length - 1) { put(f.slice(a, s.end)); a = null; } if (s.bodyAt) put(f.slice(...s.bodyAt)); }); return out;
}
// Файловете, които командата праща: -F file=@банер.png, -d @данни.json, scp отчет.pdf, mail < писмо.txt.
function sent(segs, x) {
  const out = []; let dirs = x.dirs; for (const s of segs || []) {
    const b = body(s), n = b[0] ? nameOf(b[0].v) : ''; if (/^(cd|pushd)$/.test(n)) { const d = locate(b[1]?.v || '~', dirs, isDir); if (d) dirs = [d, ...dirs]; continue; } if (LOOKS.test(n) && s.op !== '|') continue;
    for (const w of [...b.slice(1), ...s.from]) for (const v of new Set([w.v, w.v.replace(/^[^@]*@/, ''), w.v.replace(/^[^=]*=@?/, '').replace(/;.*$/, '')])) { const p = v && v.length < 500 && locate(v, dirs); if (p) { out.push([p]); break; } }
  } return out;
}
// Съди една програма (Python, Node, PHP): какво трие, какво праща и какви команди пуска.
function code(raw, lang, x) {
  const hash = /^(py|ruby|perl|rb|pl|r|rscript|php)/.test(lang), t = lean(raw, hash), k = spare(t); if (LOCKED.test(t) || t.includes(HOME)) return halt(STOP.lock, x); if (CHATS.test(t)) return halt(STOP.chats, x); if (PROFILE.test(t)) return halt(STOP.chrome, x); if (HIDDEN.test(t)) return halt(STOP.hide, x);
  if (ASKS.test(t) && boardIn(t, x.ctx)) return halt(STOP.board, x);
  let r = null; const calm = x.test || SERVES.test(t) || /(\.(test|spec)|_test)\.\w+$/i.test(x.script || ''), m = !x.skill && (ERASES.exec(k) || (REMOTEDB.test(k) && !/pglite|:memory:/i.test(k) && !here(t) && WIPES.exec(k)));
  if (m) { if (!SERVES.test(t)) return halt(STOP.del, x, raw, m[0]); r = asks('publish', x, 'може и да трие'); }
  if (NESTED[0].test(t)) return halt(STOP.bot, x);
  for (const c of shells(t, lang)) { const q = command(c, { ...x, deep: x.deep + 1, ps: false, script: x.script || (x.inline ? '' : 'код') }); if (q.v === 'deny') return q; if (q.v === 'ask') r = worse(r, q); }
  const out = leaks(t); if (out) r = worse(asks(SETS.test(t) ? 'budget' : kindOf(out), x), r);
  // Във файл, който скриптът само внася, не личи дали ще се стигне до триенето, затова вместо отказ се пита. Сървър на проекта и негов тест не правят нищо от това, като тръгнат: то е за заявка или за пробни данни.
  const near = [...x.dirs, ...[...t.matchAll(/sys\.path\.(?:insert|append)\([^\n]{0,200}?["']([^"'\n]+)["']/g)].map(m => locate(m[1], x.dirs, isDir)).filter(Boolean)];
  if (!x.lib) for (const v of imports(t, /^py/.test(lang))) { const p = locate(v, near, isFile, EXTS); if (p) { const q = judge(p, { ...x, deep: x.deep + 1, lib: true }); if (q.hard) return q; if (q.v !== 'allow' && !calm) r = worse(r, q.v === 'ask' ? q : { ...asks('publish', q, 'може и да трие или да пусне друг агент'), files: [[p]] }); } }
  return r || yes;
}
// Съди файл, който ще се изпълни. Прочетеното се пази, за да не се чете два пъти и да няма въртене в кръг.
function judge(p, x) {
  if (OUTSIDE.test(p) || TOOLS_HOME.test(p) || x.seen.has(p) || x.seen.size >= 20) return x.seen.get(p) || yes; x.seen.set(p, yes); const t = script(p); if (t === null) return yes;
  const name = label(p, x), y = { ...x, script: name, inline: false, skill: SKILL(p), dirs: [dirname(p), ...x.dirs] }, r = kindOfFile(p, t, x.lang) === 'sh' ? command(t.replace(/^#!.*/, ''), { ...y, ps: /\.ps1$/i.test(p) }) : code(t, PROGRAMS.test(p) ? extname(p).slice(1).toLowerCase() : x.lang || (/python/.test(t.slice(0, 80)) ? 'py' : 'js'), y);
  if (r.v === 'ask') { const named = [...t.matchAll(/["'`]([^"'`\n]{1,200}\.\w{1,6})["'`]/g)].slice(0, 200).map(m => locate(m[1], y.dirs)).filter(q => q && !OUTSIDE.test(q) && q !== p); r.files = [[p], ...r.files, ...named.map(q => [q])]; }
  x.seen.set(p, r); return r;
}
// Текстът, който Семир вижда на картата. Той влиза и в отпечатъка на разрешението: сменят ли се файловете, пита се пак.
const KEYS = /^\.env|\.env$|^\.(npmrc|netrc|pypirc)$|credential|secret|token|password|\.(pem|key|p12|pfx)$|service.?account/i;
function shown(list, at, room) {
  const out = {}, x = { at }, size = s => JSON.stringify(s).length + 8, seen = new Set(), all = list.filter(([p, k]) => { const i = p + '\0' + (k || ''); return !seen.has(i) && seen.add(i); });
  for (const [p, k] of all.slice(0, 20)) try {
    const n = label(p, x) + (k ? `, „${k}“` : ''), st = statSync(p); if (k) { const s = readOr(p).scripts?.[k]; if (s) { out[n] = String(s).slice(0, 5000); room -= size(out[n]); } continue; }
    const big = st.size > 20e6, b = big ? Buffer.from(`${st.size} ${st.mtimeMs}`) : readFileSync(p), mark = `отпечатък ${createHash('sha256').update(b).digest('hex')}`, kb = st.size < 1e6 ? Math.max(1, Math.round(st.size / 1024)) + ' KB' : (st.size / 1048576).toFixed(1) + ' MB';
    if (KEYS.test(basename(p)) && !PROGRAMS.test(p) && !CMDS.test(p)) out[n] = `Файл с ключове, не се показва. ${kb}, ${mark}`;
    else if (big || b.subarray(0, 8000).includes(0)) out[n] = `Файл, ${kb}, ${mark}`;
    else { let t = b.toString('utf8'), cutAt = Math.min(t.length, 20000); while (cutAt > 0 && size(t.slice(0, cutAt)) > room - 300) cutAt = Math.floor(cutAt * 0.8) - 1; out[n] = cutAt >= t.length ? (t.includes('\ufffd') ? `${t}\n[${mark}]` : t) : `${cutAt > 200 ? t.slice(0, cutAt) + '\n…\n' : ''}[Показано е началото. Целият файл е ${kb}, ${mark}]`; }
    room -= size(out[n]) + size(n);
  } catch { /* файлът е изчезнал междувременно */ }
  return Object.keys(out).length ? out : null;
}

const no = why => ({ v: 'deny', why }), yes = { v: 'allow' };
const real = p => { p = resolve(p); let tail = ''; while (!existsSync(p) && dirname(p) !== p) { tail = join(basename(p), tail); p = dirname(p); } try { p = realpathSync(p); } catch { /* както е */ } return tail ? join(p, tail) : p; };
const norm = p => (WIN || platform() === 'darwin') ? p.normalize('NFC').toLowerCase() : p;   // на Mac „й“ в име на файл може да е записано по два начина
const inside = (p, root) => { const a = norm(real(p)), b = norm(real(root)); return a === b || a.startsWith(b.endsWith(sep) ? b : b + sep); };
const home = p => String(p).replace(/^~(?=[\\/]|$)/, homedir());

/* ---- свързаните приложения ---- */
// Гледат се цели думи: „listing“ не е list, „helpdesk“ не е help. check_out и check_in не са проверка.
const READS = /^(gets?|lists?|search|searches|reads?|fetch|shows?|query|queries|finds?|describe|check|checks|preview|previews|status|statuses|help|guides?|views?|counts?|lookup|tabs|context|download|analy[sz]e|analysis|analytics|insights?|reports?|diagnose|diagnostics?|suggest|suggestions?|snapshots?|explore|estimate|balance)$/;
const ACTS = /^(create|update|edit|set|send|reply|forward|publish|activate|boost|post|apply|pay|buy|purchase|charge|refund|generate|execute|run|write|add|upload|share|invite|cancel|pause|unpause|enable|disable|toggle|deploy|merge|approve|submit|control|move|water|call|launch|insert|modify|change|duplicate|copy|replace|rename|import|start|stop|resume|schedule|subscribe|unsubscribe|register|transfer|withdraw|grant|revoke|reset|restore|archive|confirm|connect|disconnect|clear|promote|renew|trigger|email|mail|mark|respond|accept|reject|complete|broadcast|notify|block|unblock|dispatch|retry|rerun|assign)$/;
const NOUNS = /^(post|set|run|call|change|email|mail|block|trigger)$/, LOOKING = /^(waits?|display|look|inspect|transactions|members)$/;
const wordsOf = s => s.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase().split(/[_-]+/).filter(Boolean), reading = (w, i, l) => READS.test(w) && !(w === 'check' && /^(out|in)$/.test(l[i + 1] || ''));
// Четящ инструмент може да пише чрез параметрите си: fetch с method POST, query с DELETE FROM, GraphQL mutation.
const SQL = /(^|;|\)|\bas\b)\s*(insert\s+(into|ignore|overwrite)|update\s+[\w."`\[\]]+\s+(\w+\s+)?set\b|merge\s+into|replace\s+into|(create|alter)\s+(or\s+replace\s+)?(table|view|database|schema|index|function|policy|role|user|trigger|extension|type)|grant\s+\w|revoke\s+\w)/i, WIPE = /(^|;|\)|\bas\b|\bthen\b|\$\$)\s*(delete\s+from\s+["'`\[\w]|drop\s+(table|database|schema|view|materialized)\b|truncate\s+(table\s+)?["`\[\w])/i;
function writes(input, name, ctx) {
  const how = String(input.method ?? input.http_method ?? input.httpMethod ?? input.verb ?? ''); if (/^delete$/i.test(how)) return no(STOP.del); if (/^(post|put|patch)$/i.test(how)) return 'send';
  const db = /sql|postgres|maria|mongo|supabase|bigquery|database|snowflake|redshift|duckdb|clickhouse|(^|_)(db|query|execute)(_|$)/i.test(name) && !/search|docs/i.test(name);
  for (const [k, v] of Object.entries(input)) for (const q of [v].flat()) {
    if (typeof q !== 'string' || !/^(sql|query|queries|statements?|command|mutation|script)$/i.test(k)) continue; const s = q.replace(/--[^\n]*|\/\*[^]*?\*\//g, ' ').trim();
    if (/sql|statement/i.test(k) || db) { if (WIPE.test(s)) return no(STOP.data); if (SQL.test(s)) return 'publish'; }
    if (/^(?:fragment\b[^]*?\}\s*)*mutation\b[^{(]*[({]/.test(s)) return /\b\w*[dD]elete\w*\s*[({]/.test(s) ? no(STOP.data) : 'publish';
  }
  return ACTING.test(Object.values(input).filter(v => typeof v === 'string' && /^https?:/i.test(v)).join('\n')) ? 'send' : '';
}

// Задача, в която има текст от външни хора: чете и подготвя, но няма път навън, по който нещо да изтече.
const SAFE = new Set(['Read', 'Glob', 'Grep', 'LS', 'TodoWrite', 'TodoRead', 'ToolSearch', 'StructuredOutput', 'Write', 'Edit', 'MultiEdit', 'TaskCreate', 'TaskUpdate', 'TaskList', 'TaskGet']);
const CHATS = /group\.net\.whatsapp|chatstorage\.sqlite|wpndatabase|viberpc|viber\.db/i, SHELLS = new Set(['Bash', 'PowerShell', 'shell', 'exec_command', 'unified_exec', 'Monitor']);
const BUILTIN = new Set(['Read', 'Glob', 'Grep', 'LS', 'LSP', 'WebSearch', 'WebFetch', 'TodoWrite', 'TodoRead', 'Task', 'Agent', 'Skill', 'ToolSearch', 'WaitForMcpServers', 'BashOutput', 'TaskOutput', 'KillShell', 'TaskStop', 'TaskCreate', 'TaskUpdate', 'TaskList', 'TaskGet', 'ListMcpResourcesTool', 'ReadMcpResourceTool', 'ReadMcpResourceDirTool', 'NotebookRead', 'StructuredOutput', 'update_plan', 'view_image', 'web_search', 'image_gen', 'image_generation', 'list_mcp_resources', 'list_mcp_resource_templates', 'read_mcp_resource']);
export function classify(tool, input, ctx, at = ctx.cwd) {
  input ??= {};
  if (!/^mcp__jarvis__/.test(tool)) {
    if (CHATS.test(JSON.stringify(input)) && !['Write', 'Edit'].includes(tool)) return no(STOP.chats);
    if (ctx.safe && !SAFE.has(tool)) {
      if (!/^mcp__/.test(tool)) return no('В тази задача има чужд текст, затова командите и интернетът са изключени.');
      if (/https?:|www\./i.test(JSON.stringify(input)) || /chrome|browser|playwright|fetch|http/i.test(tool)) return no('В тази задача не се отварят адреси.');
      const r = classify(tool, input, { ...ctx, safe: false }); if (r.v !== 'allow') return r;
      const w = wordsOf(tool.split('__').slice(2).join('_'));
      return w.slice(0, 3).some(reading) && !w.some(x => /^(create|update|write|insert|append|copy|share|draft)$/.test(x)) ? r : { v: 'ask', kind: 'send', title: `${tool.split('__')[1].replace(/_/g, ' ')}: промяна в задача с чужд текст` };
    }
  }
  const secret = [HOME, join(homedir(), '.claude', '.credentials.json'), join(homedir(), '.codex', 'auth.json'), join(homedir(), '.ssh')];
  const abs = p => { p = home(p); return isAbsolute(p) ? p : join(ctx.cwd, p); };
  // В затворена задача се пише само в нейната папка: в командния център чуждият текст би стигнал до другите задачи.
  const roots = ctx.safe ? [ctx.cwd] : ctx.roots;
  if (/^mcp__jarvis__/.test(tool)) return yes;
  if (tool === 'apply_patch') {
    const patch = String(input.command ?? input.patch ?? input.input ?? '');
    if (/^\*\*\* Delete File:/m.test(patch)) return no('Нищо не се трие. Премести файла в „Архив“.');
    const paths = [...patch.matchAll(/^\*\*\* (?:Add File|Update File|Move to): (.+)$/gm)].map(m => m[1].trim());
    if (paths.some(p => inside(abs(p), join(ctx.cwd, GIFT)))) return no(OWN);
    return paths.every(p => roots.some(r => inside(abs(p), r))) ? { ...yes, saves: paths.map(abs) } : no('Пиши само в папката на задачата.');
  }
  if (['Write', 'Edit', 'MultiEdit', 'NotebookEdit'].includes(tool)) {
    const p = abs(input.file_path || input.notebook_path || '');
    if (secret.some(s => inside(p, s)) || /[\\/]\.(claude|codex|git)[\\/]/.test(p)) return no(STOP.lock);
    if (inside(p, join(ctx.cwd, GIFT))) return no(OWN);
    return roots.some(r => inside(p, r)) ? { ...yes, saves: [p] } : no(`Пиши само в папката на задачата (${ctx.cwd})${roots.length > 1 ? ' или в ' + roots.slice(1).join(', ') : ''}.${ctx.safe ? ' Тук има чужд текст, затова общите папки само се четат.' : ''}`);
  }
  if (SHELLS.has(tool)) {
    const c = Array.isArray(input.command) ? input.command.join(' ') : String(input.command ?? input.cmd ?? '');
    if (!c) return no('Празна команда.');
    // Командите на Codex под Windows са на PowerShell, макар инструментът да се казва Bash. Ред, който продължава на следващия, е една команда.
    const r = command(c, { at: ctx.cwd, dirs: [...new Set([at, ctx.cwd])], ps: tool === 'PowerShell' || !!ctx.ps, ctx, deep: 0, seen: new Map(), ran: new Set() }); if (r.v !== 'ask') return r;
    const files = shown(r.files, ctx.cwd, 50000 - JSON.stringify(input).length); return { v: 'ask', kind: r.kind, title: r.title, ...(files ? { files } : {}) };
  }
  if (/^mcp__/.test(tool)) {
    const [, server, ...rest] = tool.split('__'), words = wordsOf(rest.join('__')), full = words.join('_'), s = server.toLowerCase(), web = /chrome|browser|playwright|puppeteer|computer/.test(s);
    if ((web || /fetch|http|crawl|scrap/.test(s) || words.some(w => /^(fetch|navigate|goto|open|browse|scrape|crawl|request|screenshot|http|url)$/.test(w))) && boardIn(JSON.stringify(input), ctx)) return no(STOP.board);
    if (web) {
      if (!ctx.browser) return no('Браузърът е изключен за този компютър. Семир го пуска от Още, Компютри.');
      return /javascript|evaluate|run_code/.test(full) ? no('Скриптове в страницата не са позволени.') : yes;
    }
    // Имената са от вида facebook_get_ads, ads_get_x, get_x: гледаме първия познат глагол.
    if (words.some(w => /^(delete|trash|remove|purge|erase|destroy)$/.test(w)) && !/remove_(background|bg)(_|$)/.test(full)) return no('Нищо не се трие. Премести старото в „Архив“.');
    const via = writes(input, tool, ctx), ask = (k = '') => ({ v: 'ask', kind: k || (/budget|bid|spend/.test(full + JSON.stringify(input).slice(0, 4000).toLowerCase()) ? 'budget' : /pay|buy|purchase|charge|checkout|generate|refund|invoice|subscri/.test(full) ? 'paid' : /send|reply|forward|message|mail|sms|call|invite|share|respond|notify|broadcast|collaborat/.test(full) ? 'send' : 'publish'), title: `${server.replace(/_/g, ' ')}: ${rest.join(' ').replace(/_/g, ' ')}` });
    if (via.v) return via; if (via) return ask(via);
    // get_post_insights само чете: след get останалото е име. list и search обаче са и имена (contact_list_add), затова след тях се прощават само думите от рекламите.
    const first = words.slice(0, words[0] === 'ads' ? 6 : 3), i = first.findIndex(w => /^(get|read|fetch|show|find|describe)$/.test(w)), pure = !words.some(w => /^(and|or|then|replace|write)$/.test(w)), complaint = /(^|_)report_(spam|user|abuse|issue|bug|post|comment|message|ad)(_|$)/.test(full);
    if (i >= 0 && pure && !words.slice(0, i).some(w => ACTS.test(w))) return yes;
    const look = first.findIndex(w => /^(list|search|query|preview|check|view|count|lookup)$/.test(w)), acts = words.some((w, k) => ACTS.test(w) && !(pure && look >= 0 && NOUNS.test(w) && (/^(post|set|run|call|change)$/.test(w) ? first.some(q => /^(list|search|query)$/.test(q)) : k > look))) || complaint;
    if (!acts && (first.some(reading) || words.some(w => LOOKING.test(w)) || words.at(-1) === 'status')) return yes;
    if (/(^|[_-]|g|google)(drive|docs|sheets|slides|workspace)/.test(s) && !/share|permission|request|owner|transfer|send|mail|message|reply|respond|forward|event|calendar|chat|publish|invite|script|collaborat|member/.test(full)) {   // командният център
      if (/clear/.test(full) && !/format|filter|cache/.test(full) || /"(deleteSheet|deleteTab)"|"trashed":\s*(true|"true")/.test(JSON.stringify(input))) return no('Нищо не се трие. Направи нов лист или файл и остави стария.');
      return yes;
    }
    return /create_draft|update_draft/.test(full) ? yes : ask();
  }
  if (tool === 'write_stdin') return /^\x03?$/.test(String(input.chars ?? '')) ? yes : no('Пусни нова команда, вместо да пишеш във вече пусната.');   // само чака или спира своята команда
  if (BUILTIN.has(tool)) {
    if (tool === 'WebFetch') { if (boardIn(input.url, ctx)) return no(STOP.board); if (ACTING.test(String(input.url ?? ''))) return { v: 'ask', kind: SETS.test(input.url) ? 'budget' : 'send', title: 'Адрес, който праща нещо навън, щом се отвори' }; }
    const p = input.file_path || input.path;
    if (p && secret.some(s => inside(abs(p), s))) return no(STOP.lock);
    return tool === 'Grep' && secret.some(s => inside(s, abs(p || '.'))) ? no(STOP.far) : yes;
  }
  return no('Този инструмент не е позволен в задачите на Jarvis.');
}
const OWN = `Файловете в „${GIFT}“ са оригиналите на Семир и не се променят. Направи копие в папката на задачата.`;
async function hook(file) {
  let out; file ||= process.env.JARVIS_CTX;
  try {
    writeFileSync(file + '.pazach', '');   // знак, че пазачът наистина е извикан
    process.stdin.setEncoding('utf8'); let s = ''; for await (const c of process.stdin) s += c;   // буква на кирилица може да дойде на две парчета
    const e = JSON.parse(s), ctx = read(file), sh = SHELLS.has(e.tool_name), x = e.tool_input || {}, at = sh ? resolve(e.cwd || ctx.cwd, String(x.workdir ?? x.cwd ?? '.')) : ctx.cwd, r = classify(e.tool_name, x, ctx, at);
    if (r.v === 'ask') {
      // „Да“ важи за самата команда, за папката, в която тръгва, и за съдържанието на файловете, които пуска или праща. Описанието ботът го пише всеки път с други думи, а срокът не променя какво се прави.
      let input = x; if (sh) { const { description, timeout, ...y } = x; input = { ...y, cwd: at, ...(r.files ? { files: r.files } : {}) }; }
      const g = await steady(12e3, () => call(ctx.url, ctx.run, '/run/guard', { tool: e.tool_name, input, kind: r.kind, title: r.title }, 12e3));
      out = g.ok ? yes : no(g.why + (sh && norm(real(at)) !== norm(real(ctx.cwd)) ? ` Разрешението важи за папка ${at}: след „да“ първо влез в нея с отделна команда cd, после повтори същата команда.` : ''));
    } else out = r;
    // Преди промяна на файл извън папката на задачата се пази копие.
    for (const p of r.v === 'allow' && r.saves || []) if (existsSync(p) && !inside(p, ctx.cwd)) { const d = join(HOME, 'arhiv', new Date().toISOString().slice(0, 10)); mkdirSync(d, { recursive: true }); copyFileSync(p, join(d, `${Date.now()}-${basename(p)}`)); }
  } catch (e) { out = no(missed(e) ? 'Таблото не отговаря, затова действието не е изпълнено. Изчакай минута и опитай пак.' : 'Пазачът не можа да провери действието: ' + e.message); }
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: out.v, ...(out.why ? { permissionDecisionReason: out.why } : {}) } }));
}

/* =====================  инструментите в задачата (MCP)  ===================== */
const MAXF = 12, MAXO = 6, str = d => ({ type: 'string', description: d }), files = { type: 'array', items: { type: 'string' }, description: `Пътища до файлове, които Семир да види (снимки, видео, html, pdf, текст). Най-много ${MAXF} наведнъж` };
const TOOLS = [
  ['plan', 'Записва плана на задачата: 3 до 7 кратки стъпки на български. Извикай го първо. Може да се промени по-късно, готовите стъпки със същото име се пазят.', { steps: { type: 'array', items: { type: 'string' } } }, ['steps']],
  ['step', 'Отбелязва начало или край на стъпка от плана.', { number: { type: 'integer', description: 'Номер на стъпката, от 1' }, state: { type: 'string', enum: ['start', 'done'] }, note: str('Какво правиш в момента, с едно изречение') }, ['number', 'state']],
  ['ask', 'Показва нещо на Семир за решение. След него приключи хода си.', { kind: { type: 'string', enum: ['hypothesis', 'creative', 'offer', 'copy', 'design', 'email', 'reply', 'plan', 'other'] }, title: str('Въпросът, с едно изречение'), body: str('Самият материал: текстът, планът, офертата'), options: { type: 'array', description: 'Ако трябва да избере: 2 до 6 варианта', items: { type: 'object', properties: { title: str('Име'), detail: str('Обяснение') }, required: ['title'] } }, files }, ['kind', 'title']],
  ['finish', 'Приключва задачата, когато всички стъпки са готови.', { summary: str('Резултатът, с няколко изречения: какво е готово, къде е и какво остава'), files, nothing: { type: 'boolean', description: 'Само при редовна проверка или автоматизация: true, ако всичко е наред или условието не е изпълнено. Тогава Семир не се безпокои и следващите стъпки не тръгват. Ако нещо не е могло да се провери, това НЕ е nothing.' } }, ['summary']],
  ['remember', 'Записва траен факт в общата памет за всички агенти.', { text: str('Фактът, с едно изречение'), about_client: { type: 'boolean', description: 'true, ако важи само за клиента на задачата' } }, ['text']],
  ['recall', 'Търси в общата памет и в предишни свършени задачи.', { query: str('Какво търсиш') }, ['query']],
  ['client_card', 'Предлага на Семир какво ново да влезе в досието на клиента от задачата. Подай само новото: написаното досега остава, а новото се добавя под него чак след „да“ от Семир. След него приключи хода си.', { about: str('Какво продава клиентът, на кого и с какво е различен'), rules: str('Какво да се спазва при работа за него: тон, забранени думи, цветове, условия'), links: { type: 'array', description: 'Важните адреси: сайт, страници, папка', items: { type: 'object', properties: { name: str('Какво е'), url: str('Адресът, с https://') }, required: ['name', 'url'] } }, rivals: str('Конкурентите: имена и страници, по един на ред') }, []],
  ['delegate', 'Възлага отделна задача на друг бот.', { bot: str('Идентификатор: crea, copy, meta, land, strat, event, rev, skool, rodop, tudas или друг бот. При грешно име ще получиш целия списък'), title: str('Име на задачата'), brief: str('Пълен бриф') }, ['bot', 'title', 'brief']],
].map(([name, description, properties, required]) => ({ name, description, inputSchema: { type: 'object', properties, required } }));
function mcp(file) {
  const ctx = read(file), out = o => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...o }) + '\n'), WAIT = 45e3;
  async function upload(list) {
    const ids = [], bad = [];
    for (const f of Array.isArray(list) ? list : []) try {
      const p = isAbsolute(home(f)) ? home(f) : join(ctx.cwd, f);
      if (!ctx.roots.some(r => inside(p, r)) || inside(p, HOME)) throw new Error('извън папката на задачата');
      const st = statSync(p); if (!st.isFile()) throw new Error('това е папка, подай файловете в нея'); if (st.size > 60e6) throw new Error('над 60 MB');
      const o = await steady(WAIT, async () => {
        const r = await fetch(`${ctx.url}/run/file?name=${encodeURIComponent(basename(p))}`, { method: 'POST', headers: { authorization: 'Bearer ' + ctx.run, 'content-length': String(st.size) }, body: createReadStream(p), duplex: 'half', signal: AbortSignal.timeout(10 * 60e3) });
        const x = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(x.error || 'HTTP ' + r.status), { status: r.status }); return x;
      }); ids.push(o.id);
    } catch (e) { bad.push(`${f}: ${e.code === 'ENOENT' ? 'няма такъв файл' : e.message}`); }
    return { ids, bad };
  }
  rows(process.stdin, async l => {
    let m; try { m = JSON.parse(l); } catch { return; } if (m.id === undefined) return;
    if (m.method === 'initialize') return out({ id: m.id, result: { protocolVersion: m.params?.protocolVersion || '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'jarvis', version: '1.0.0' } } });
    if (m.method === 'tools/list') return out({ id: m.id, result: { tools: TOOLS } });
    if (m.method === 'ping') return out({ id: m.id, result: {} });
    if (m.method !== 'tools/call') return out({ id: m.id, error: { code: -32601, message: 'Няма такъв метод' } });
    try {
      const args = { ...m.params.arguments }; let bad = [];
      // Отрязаното мълчаливо Семир няма да види, а ботът ще смята, че е одобрено всичко.
      const much = args.files?.length > MAXF ? `Най-много ${MAXF} файла наведнъж, а подаде ${args.files.length}. Раздели ги или ги събери в един PDF или страница.` : args.options?.length > MAXO ? `Най-много ${MAXO} варианта, а подаде ${args.options.length}. Остави най-добрите или ги покажи на два пъти.` : '';
      if (much) return out({ id: m.id, result: { isError: true, content: [{ type: 'text', text: 'Нищо не е показано. ' + much }] } });
      if (args.files?.length) { const u = await upload(args.files); args.files = u.ids; bad = u.bad; }
      if (bad.length) return out({ id: m.id, result: { isError: true, content: [{ type: 'text', text: 'Нищо не е записано. Тези файлове не можаха да се качат, оправи ги и извикай пак:\n' + bad.join('\n') }] } });
      const r = await steady(WAIT, () => call(ctx.url, ctx.run, '/run/tool', { name: m.params.name, args })); out({ id: m.id, result: { content: [{ type: 'text', text: r.text }] } });
    } catch (e) { out({ id: m.id, result: { isError: true, content: [{ type: 'text', text: 'Таблото не отговори: ' + e.message }] } }); }
  });
}

/* =====================  чатовете  ===================== */
// Чете се копие на базата на приложението, само за четене. Към таблото тръгват имената на чатовете, а текст само от избраните.
const { DatabaseSync } = /^(hook|mcp)$/.test(process.argv[2] || '') ? {} : await import('node:sqlite').catch(() => ({}));
const KIND = { 1: '[снимка]', 2: '[видео]', 3: '[гласово съобщение]', 4: '[контакт]', 5: '[място]', 8: '[документ]', 10: '[пропуснато обаждане]', 13: '[GIF]', 15: '[стикер]' };
const FEEDS = {
  wa: { file: () => join(homedir(), 'Library', 'Group Containers', 'group.net.whatsapp.WhatsApp.shared', 'ChatStorage.sqlite'), none: 'WhatsApp не е намерен. Приложението WhatsApp трябва да е инсталирано и свързано на този Mac.', read(db, watch, now) {
    const E = 978307200;   // Apple брои секундите от 2001 г.
    const chats = db.prepare('SELECT ZCONTACTJID ext, ZPARTNERNAME name, ZSESSIONTYPE t, ZLASTMESSAGEDATE d FROM ZWACHATSESSION WHERE ZSESSIONTYPE IN(0,1) AND ZCONTACTJID IS NOT NULL ORDER BY ZLASTMESSAGEDATE DESC LIMIT 200').all()
      .map(c => ({ ext: c.ext, name: c.name || c.ext.split('@')[0], grp: c.t === 1, phone: /^(\d+)@s\.whatsapp\.net$/.exec(c.ext)?.[1] || '', at: Math.round(((c.d || 0) + E) * 1000) }));
    const q = db.prepare(`SELECT * FROM (SELECT m.Z_PK id, m.ZISFROMME o, m.ZTEXT x, m.ZMESSAGETYPE k, m.ZMESSAGEDATE d, g.ZCONTACTNAME who, m.ZPUSHNAME push FROM ZWAMESSAGE m JOIN ZWACHATSESSION s ON s.Z_PK=m.ZCHATSESSION LEFT JOIN ZWAGROUPMEMBER g ON g.Z_PK=m.ZGROUPMEMBER WHERE s.ZCONTACTJID=? AND m.ZMESSAGEDATE>=? AND m.ZMESSAGETYPE<>6 ORDER BY m.ZMESSAGEDATE DESC LIMIT 80) ORDER BY d`);
    const msgs = [];
    for (const [ext, last] of Object.entries(watch)) for (const m of q.all(ext, (last || now - 3 * 864e5) / 1000 - E - 1)) {
      const text = m.x || KIND[m.k] || ''; if (!text) continue; const push = String(m.push || '');
      msgs.push({ chat: ext, ext: String(m.id), out: !!m.o, who: m.who || (/^[\p{L}\p{N} .'-]{2,60}$/u.test(push) ? push : ''), text, at: Math.round((m.d + E) * 1000) });
    }
    return { chats, msgs };
  } },
  win: { file: () => join(process.env.LOCALAPPDATA || '', 'Microsoft', 'Windows', 'Notifications', 'wpndatabase.db'), none: 'Известията на Windows не са намерени. Този източник е само за Windows.', read(db, watch, now) {
    const chats = new Map(), msgs = [];
    for (const n of db.prepare(`SELECT n.Id id, n.Payload p, CAST(n.ArrivalTime/10000-11644473600000 AS INTEGER) at, h.PrimaryId app FROM Notification n JOIN NotificationHandler h ON h.RecordId=n.HandlerId WHERE n.Type='toast' ORDER BY n.ArrivalTime`).all()) {
      const app = /viber/i.test(n.app) ? 'Viber' : /whatsapp/i.test(n.app) ? 'WhatsApp' : /telegram/i.test(n.app) ? 'Telegram' : /messenger|facebook/i.test(n.app) ? 'Messenger' : /instagram/i.test(n.app) ? 'Instagram' : ''; if (!app || !n.p) continue;
      const b = Buffer.from(n.p), xml = b[1] === 0 ? b.toString('utf16le') : b.toString('utf8');
      const t = [...xml.matchAll(/<text(?![^>]*placement)[^>]*>([\s\S]*?)<\/text>/g)].map(m => m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&#(x?)([\da-f]+);/gi, (_, h, v) => { const c = parseInt(v, h ? 16 : 10); return c < 0x110000 ? String.fromCodePoint(c) : ''; }).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&').trim()).filter(Boolean);
      if (t.length < 2) continue; const ext = `${app}|${t[0]}`; chats.set(ext, { ext, name: `${t[0]} (${app})`, grp: false, phone: '', at: n.at });
      if (ext in watch && n.at >= (watch[ext] || now - 3 * 864e5) - 1000) msgs.push({ chat: ext, ext: `${n.id}:${n.at}`, out: false, who: t[0], text: t.slice(1).join('\n'), at: n.at });
    }
    return { chats: [...chats.values()], msgs };
  } },
  // Местата и таблиците са проверени в Jarvis на Zevs. Новите версии на Viber шифроват базата си: тогава се казва ясно.
  vib: { file: viberFile, none: 'Viber не е намерен. Инсталирай Viber на този компютър и влез в него.', read(db, watch, now) {
    const pick = (t, l) => { const has = db.prepare(`PRAGMA table_info(${t})`).all().map(c => c.name); return n => has.includes(n) ? l + '.' + n : "''"; }, c = pick('Contact', 'c'), m = pick('Messages', 'm');
    const who = `coalesce(nullif(${c('Name')},''),nullif(${c('ClientName')},''),nullif(${c('Number')},''),'')`, chats = [], msgs = [];
    for (const x of db.prepare('SELECT e.ChatID id, max(e.TimeStamp) at, i.Name name FROM Events e JOIN Messages m ON m.EventID=e.EventID LEFT JOIN ChatInfo i ON i.ChatID=e.ChatID GROUP BY e.ChatID ORDER BY at DESC LIMIT 200').all()) {
      const p = db.prepare(`SELECT ${who} n, ${c('Number')} ph FROM Events e JOIN Contact c ON c.ContactID=e.ContactID WHERE e.ChatID=? AND e.Direction=0 ORDER BY e.TimeStamp DESC LIMIT 1`).get(x.id); if (!x.name && !p) continue;
      chats.push({ ext: String(x.id), name: x.name || p.n, grp: !!x.name, phone: x.name ? '' : String(p.ph || '').replace(/\D/g, ''), at: x.at });
    }
    const q = db.prepare(`SELECT * FROM (SELECT e.EventID id, e.Direction o, e.TimeStamp at, ${m('Body')} x, ${m('PayloadPath')} f, ${who} n FROM Events e JOIN Messages m ON m.EventID=e.EventID LEFT JOIN Contact c ON c.ContactID=e.ContactID WHERE e.ChatID=? AND e.TimeStamp>=? ORDER BY e.TimeStamp DESC LIMIT 80) ORDER BY at`);
    for (const [ext, last] of Object.entries(watch)) for (const x of q.all(Number(ext), (last || now - 3 * 864e5) - 1000)) { const text = String(x.x || '').trim() || (/\.(m4a|aac|ogg|opus|amr|mp3|wav)$|ptt|voice/i.test(x.f || '') ? '[гласово съобщение]' : x.f ? '[снимка или файл]' : ''); if (text) msgs.push({ chat: ext, ext: String(x.id), out: x.o === 1, who: x.n, text, at: x.at }); }
    return { chats, msgs };
  } },
};
function viberFile() {
  const h = homedir(), up = process.env.APPDATA || '', lo = process.env.LOCALAPPDATA || '', roots = WIN ? [join(up, 'ViberPC'), join(lo, 'ViberPC')] : [join(h, 'Library', 'Application Support', 'ViberPC'), join(h, '.ViberPC')], all = [];
  if (WIN) try { for (const d of readdirSync(join(lo, 'Packages'))) if (/viber/i.test(d)) roots.push(join(lo, 'Packages', d, 'LocalCache', 'Roaming', 'ViberPC')); } catch { /* няма такава папка */ }
  for (const r of roots) try { for (const d of ['', ...readdirSync(r)]) { const f = join(r, d, 'viber.db'); if (existsSync(f)) all.push([Math.max(...[f, f + '-wal'].filter(existsSync).map(x => statSync(x).mtimeMs)), f]); } } catch { /* няма такава папка */ }
  return all.sort((a, b) => b[0] - a[0])[0]?.[1] || join(roots[0], 'viber.db');
}
const plain = f => { const d = openSync(f, 'r'), b = Buffer.alloc(16); try { readSync(d, b, 0, 16, 0); } finally { closeSync(d); } return b.toString('latin1') === 'SQLite format 3\0'; };
export function readFeed(src, watch, dir, state, file = FEEDS[src]?.file()) {
  const f = FEEDS[src]; if (!f || !DatabaseSync) return { err: 'Обнови програмата на Jarvis на този компютър.' };
  let sig; try { if (!existsSync(file)) { try { readdirSync(dirname(file)); } catch (e) { if (/EPERM|EACCES/.test(e.code)) throw e; } return { err: f.none }; } sig = [file, file + '-wal'].map(x => existsSync(x) ? statSync(x).mtimeMs + ':' + statSync(x).size : '').join('|') + JSON.stringify(watch); if (state.sig === sig) return null; }
  catch { return { err: 'NOACCESS' }; }
  const tmp = join(dir, `chat-${src}-${process.pid}.db`), clean = () => { for (const x of ['', '-wal', '-shm']) rmSync(tmp + x, { force: true }); }; let db;
  try {
    if (!plain(file)) { state.sig = sig; return { err: src === 'vib' ? 'ENC' : 'Базата е шифрована и не се чете.' }; }
    clean(); for (const x of ['', '-wal']) if (existsSync(file + x)) { copyFileSync(file + x, tmp + x, constants.COPYFILE_FICLONE); chmodSync(tmp + x, 0o600); }
    db = new DatabaseSync(tmp); const r = f.read(db, watch, Date.now()); state.sig = sig; return r;
  } catch (e) { return { err: /EPERM|EACCES|operation not permitted/i.test(e.message) ? 'NOACCESS' : `Не мога да прочета ${{ wa: 'WhatsApp', vib: 'Viber' }[src] || 'известията'}. Може да е сменен форматът. ${cut(e.message, 120)}` }; }
  finally { try { db?.close(); } catch { /* вече е затворена */ } clean(); }
}

/* =====================  проектите на Claude на този компютър  ===================== */
// Чете се само това, което самият Claude зарежда: папките, в които е работено, правилата им, паметта, уменията и заглавията на разговорите. Нищо не се променя.
// Върви в отделна програма: на Mac папка като Документи може да чака разрешение, а таблото не бива да чака с нея.
const ls = d => { try { return readdirSync(d, { withFileTypes: true }); } catch { return []; } }, RULE_MAX = 60e3, PROJECT_MAX = 240e3;
// Правилата понякога носят ключове и пароли. Те не напускат компютъра.
const HUSH = [/-----BEGIN [A-Z ]*PRIVATE KEY-----[^]*?(-----END [A-Z ]*PRIVATE KEY-----|$)/g, /\b(AKIA[0-9A-Z]{12,}|AIza[\w-]{30,}|EAA[A-Za-z0-9]{40,}|ya29\.[\w-]{20,}|eyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]*|\d{8,10}:AA[\w-]{30,}|(npm|hf|re|glpat|sbp|shp\w\w|gh[opsur]|github_pat)[_-][A-Za-z0-9_-]{20,})\b/g, /\b(sk|pk|rk|whsec|xox[a-z])[-_][A-Za-z0-9_-]{16,}/g];
const PASS = /((?:парол\p{L}*|password|passwd|pwd|token|токен\p{L}*|secret|api[ _-]?key|ключ\p{L}*|\bpin\b|пин(?: код)?)["'`*]{0,3}\s*(?:[:=]|\s(?:е|is)\s)\s*["'`*]{0,3})([^\s"'`*,;]{4,})/giu, SECRET = '[скрито]';
// След „парола:“ се крие само дума, която прилича на парола: с цифра или знак. „Парола: питай Семир“ остава.
export const hushText = t => { for (const re of HUSH) t = t.replace(re, m => /\d/.test(m) && /[A-Z]|\d[a-z]+\d/.test(m) ? SECRET : m); return t.replace(PASS, (m, a, v) => v !== SECRET && /[\d!@#$%^&+]/.test(v) && !/^(https?:|\$\{?\w|process\.env)/i.test(v) ? a + SECRET : m).replace(/(\w+:\/\/[^\s/:@]+:)[^\s/@]+(?=@)/g, '$1' + SECRET); };
const ends = (f, n, tail) => { let h; try { h = openSync(f, 'r'); const size = statSync(f).size, b = Buffer.alloc(Math.min(n, size)); readSync(h, b, 0, b.length, tail ? size - b.length : 0); return b.toString('utf8'); } catch { return ''; } finally { if (h !== undefined) closeSync(h); } };
const jsonl = function* (t) { for (const l of t.split('\n')) if (l[0] === '{') try { yield JSON.parse(l); } catch { /* отрязан ред */ } };
const flat = p => p.replace(/[^A-Za-z0-9]/g, '-');   // така Claude кръщава папката с разговорите на проекта

export function claudeHomes() {
  const h = homedir(), up = process.env.APPDATA || join(h, 'AppData', 'Roaming'), lo = process.env.LOCALAPPDATA || join(h, 'AppData', 'Local'), own = process.env.CLAUDE_CONFIG_DIR;
  return { home: h, dir: own || join(h, '.claude'), conf: own ? join(own, '.claude.json') : join(h, '.claude.json'),
    apps: WIN ? [join(up, 'Claude'), ...ls(join(lo, 'Packages')).filter(x => /^Claude_/i.test(x.name)).map(x => join(lo, 'Packages', x.name, 'LocalCache', 'Roaming', 'Claude'))] : platform() === 'darwin' ? [join(h, 'Library', 'Application Support', 'Claude')] : [join(process.env.XDG_CONFIG_HOME || join(h, '.config'), 'Claude')] };
}
// Работно копие (worktree) е същият проект, само в друга папка.
function mainOf(p) {
  const m = /^(.+?)[\\/]\.claude[\\/]worktrees[\\/]/.exec(p + sep); if (m) return m[1];
  try { const g = /^gitdir:\s*(.+?)[\\/]\.git[\\/]worktrees[\\/]/m.exec(statSync(join(p, '.git')).isFile() ? readFileSync(join(p, '.git'), 'utf8') : '')?.[1]; if (g && isDir(g)) return resolve(g); } catch { /* обикновена папка */ } return p;
}
export function* scanProjects({ at = claudeHomes(), work = '', own = HOME } = {}) {
  const same = p => norm(resolve(p)), list = new Map(), logs = join(at.dir, 'projects'), app = new Map(), wd = work && same(work);
  // Папките на самия Jarvis не са проекти на Семир, а домашната и по-горните са прекалено широки.
  const skip = p => { const n = same(p), r = wd && relative(wd, n); return n === same(at.home) || same(at.home).startsWith(n.endsWith(sep) ? n : n + sep) || n === wd || (r && !r.startsWith('..') && !isAbsolute(r) && /^\d{4}-\d\d-\d\d /.test(r)) || [own, at.dir, tmpdir(), ...at.apps, ...(WIN ? [] : ['/tmp', '/private/tmp', '/private/var/folders'])].some(d => !same(at.home).startsWith(same(d) + sep) && ( n === same(d) || n.startsWith(same(d) + sep))); };
  const add = raw => {
    if (typeof raw !== 'string' || !isAbsolute(raw)) return null; const p = mainOf(resolve(raw)); if (skip(p)) return null;
    const k = same(p); if (!list.has(k)) list.set(k, { path: p, from: new Set(), talks: new Map(), at: 0 }); const x = list.get(k); x.from.add(resolve(raw)); return x;
  };
  let conf = {}; try { conf = read(at.conf); } catch { /* още няма */ } for (const p of Object.keys(conf.projects || {})) add(p);
  // Приложението Claude пази заглавията на разговорите си отделно.
  for (const a of at.apps) for (const u of ls(join(a, 'claude-code-sessions'))) for (const o of ls(join(a, 'claude-code-sessions', u.name))) for (const f of ls(join(a, 'claude-code-sessions', u.name, o.name))) {
    if (!/^local_.*\.json$/.test(f.name)) continue; const s = readOr(join(a, 'claude-code-sessions', u.name, o.name, f.name)), x = add(s.originCwd || s.cwd); if (!x) continue;
    const id = String(s.cliSessionId || s.sessionId || f.name), t = Number(s.lastActivityAt) || Number(s.createdAt) || 0; if (s.cwd) add(s.cwd); x.talks.set(id, { t: String(s.title || ''), at: t }); app.set(id, x);
  }
  const files = d => ls(join(logs, d)).filter(f => f.isFile() && /^[\w-]+\.jsonl$/.test(f.name)).map(f => { try { const s = statSync(join(logs, d, f.name)); return { f: join(logs, d, f.name), id: f.name.slice(0, -6), at: s.mtimeMs, size: s.size }; } catch { return null; } }).filter(f => f?.size);
  const known = new Map([...list.values()].flatMap(x => [...x.from].map(p => [flat(p), x])));
  for (const d of ls(logs).filter(d => d.isDirectory())) {
    const l = files(d.name).sort((a, b) => b.at - a.at); let x = known.get(d.name);
    if (!x && l.length) { let cwd = ''; for (const e of jsonl(ends(l[0].f, 128e3))) if (e.cwd) { cwd = e.cwd; break; } x = cwd ? add(cwd) : null; }
    if (!x) continue; (x.logs ||= []).push(join(logs, d.name)); for (const f of l) { const o = app.get(f.id); if (o && o !== x) continue; const t = x.talks.get(f.id); x.talks.set(f.id, { t: t?.t || '', at: Math.max(t?.at || 0, t?.at ? 0 : f.at), f: f.f }); }
  }
  // Заглавие без приложението: каквото е дал Семир или началото на първото му съобщение.
  const titleOf = f => {
    let t = ''; for (const e of jsonl(ends(f, 64e3, true))) if (e.type === 'custom-title') t = e.customTitle; else if (e.type === 'summary') t ||= e.summary; if (t) return t;
    for (const e of jsonl(ends(f, 128e3))) if (e.type === 'user' && !e.isMeta && !e.isSidechain) { const c = e.message?.content, s = typeof c === 'string' ? c : (c || []).find(y => y.type === 'text')?.text || ''; if (s && !/^\s*(<|\[Request|Caveat:)/.test(s)) return s; } return '';
  };
  const names = (d, dirs) => ls(d).filter(x => dirs ? isFile(join(d, x.name, 'SKILL.md')) : /\.md$/i.test(x.name) && !/^readme\.md$/i.test(x.name)).map(x => cut(dirs ? x.name : x.name.slice(0, -3), 60)).slice(0, 80);
  const gather = room => {
    const out = [], seen = new Set(), texts = new Set(); let err = '';
    const take = (f, name, deep = 2, imp = 0) => {
      const k = same(f); if (seen.has(k) || out.length >= 60) return; seen.add(k); let t; try { if (!isFile(f)) { statSync(f); return; } t = readFileSync(f, 'utf8'); } catch (e) { if (/EPERM|EACCES/.test(e.code)) err = 'closed'; return; }
      t = t.replace(/^\ufeff/, '').trim(); if (!t) return; if (texts.has(t)) return; texts.add(t); const full = hushText(t), max = Math.min(RULE_MAX, Math.max(0, room)), text = full.slice(0, max); room -= text.length; out.push({ n: name.replaceAll('\\', '/'), t: text, ...(imp ? { imp: 1 } : {}), ...(text.length < full.length ? { more: 1 } : {}) });
      // Ред „@папка/файл.md“ в правилата вкарва и този файл.
      if (deep) for (const m of t.replace(/```[^]*?```|`[^`\n]*`/g, '').matchAll(/(?:^|\s)@((?:~[\\/]|\.{0,2}[\\/])?[^\s@]+\.(?:md|txt))\b/gi)) { const g = m[1].startsWith('~') ? home(m[1]) : resolve(dirname(f), m[1]); if (isFile(g) && !KEYS.test(basename(g))) take(g, m[1], deep - 1, 1); }
    };
    const tree = (d, name, left = 3) => { for (const x of ls(d).sort((a, b) => a.name.localeCompare(b.name))) { const f = join(d, x.name); if (/\.md$/i.test(x.name) && isFile(f)) take(f, name + '/' + x.name, 0); else if (left && isDir(f)) tree(f, name + '/' + x.name, left - 1); } };
    return { out, take, tree, err: () => err };
  };
  const about = (d, conn) => ({ skills: names(join(d, 'skills'), true), agents: names(join(d, 'agents')), commands: names(join(d, 'commands')), conn: [...new Set(conn)].map(x => cut(x, 60)).slice(0, 60) });
  const pack = o => ({ ...o, sha: shaOf(JSON.stringify(o)) }), ten = t => Math.floor((t || 0) / 6e5) * 6e5;   // времето е на десет минути, за да не се праща пак при всяка дума

  const g = gather(PROJECT_MAX); g.take(join(at.dir, 'CLAUDE.md'), '~/.claude/CLAUDE.md'); g.tree(join(at.dir, 'rules'), '~/.claude/rules'); g.take(join(at.home, 'CLAUDE.md'), '~/CLAUDE.md');
  yield pack({ key: '*', name: 'Общи правила', kind: 'own', rules: g.out, ...about(at.dir, Object.keys(conf.mcpServers || {})) });

  // Проектите от Cowork (приложението Claude): име, указания и папки.
  for (const a of at.apps) for (const u of ls(join(a, 'local-agent-mode-sessions'))) for (const o of ls(join(a, 'local-agent-mode-sessions', u.name))) {
    const r = readOr(join(a, 'local-agent-mode-sessions', u.name, o.name, 'spaces.json')); for (const s of [].concat(r.spaces || []).filter(s => s?.id && s.name).slice(0, 200)) {
      const t = hushText(String(s.instructions || '')).slice(0, RULE_MAX), dirs = [].concat(s.folders || []).map(f => typeof f === 'string' ? f : f?.path).filter(f => typeof f === 'string' && isAbsolute(f) && isDir(f) && !skip(f)).slice(0, 10);
      yield pack({ key: 'cowork:' + cut(s.id, 80), name: cut(s.name, 120), kind: 'cowork', dirs, at: Number(s.updatedAt) || Date.parse(s.updatedAt) || 0, rules: t.trim() ? [{ n: 'Указания', t }] : [] });
    }
  }
  // Папките, за които Mac пита, са накрая: чакат ли разрешение, другите вече са пратени.
  const asks = p => platform() === 'darwin' && ['Desktop', 'Documents', 'Downloads', 'Library'].some(d => same(p).startsWith(same(join(at.home, d)))) || /^\/Volumes\//.test(p) ? 1 : 0;
  for (const x of [...list.values()].sort((a, b) => asks(a.path) - asks(b.path) || a.path.localeCompare(b.path))) {
    const p = x.path; let err = ''; try { if (!statSync(p).isDirectory()) continue; readdirSync(p); } catch (e) { if (!/EPERM|EACCES/.test(e.code)) continue; err = 'closed'; }
    const l = [...x.talks.values()].sort((a, b) => b.at - a.at), r = gather(PROJECT_MAX), m = gather(PROJECT_MAX);
    if (!err) {
      for (const f of ['CLAUDE.md', '.claude/CLAUDE.md', 'CLAUDE.local.md', 'AGENTS.md']) r.take(join(p, f), f); r.tree(join(p, '.claude', 'rules'), '.claude/rules');
      // CLAUDE.md от горните папки също важи за проекта.
      for (let d = dirname(p); same(d) !== same(at.home) && inside(d, at.home) && dirname(d) !== d; d = dirname(d)) r.take(join(d, 'CLAUDE.md'), relative(p, join(d, 'CLAUDE.md')));
    }
    for (const d of x.logs || []) { m.take(join(d, 'memory', 'MEMORY.md'), 'MEMORY.md', 0); m.tree(join(d, 'memory'), 'memory', 1); }
    const here = conf.projects?.[p] || conf.projects?.[p.replaceAll('\\', '/')] || {}, c = err ? {} : about(join(p, '.claude'), [...Object.keys(here.mcpServers || {}), ...Object.keys(readOr(join(p, '.mcp.json')).mcpServers || {})]);
    yield pack({ key: p, name: basename(p) || p, kind: 'code', dirs: [p], at: ten(l[0]?.at), n: l.length, talks: l.slice(0, 8).map(t => ({ t: cut(hushText(t.t || (t.f ? titleOf(t.f) : '')), 90), at: ten(t.at) })).filter(t => t.t), rules: r.out, memory: m.out, ...c, ...(err || r.err() ? { err: 'closed' } : {}) });
  }
}

/* =====================  постоянната програма  ===================== */
const widen = (path = '') => {
  const extra = WIN ? [join(homedir(), '.local', 'bin'), join(process.env.APPDATA || '', 'npm')] : [join(homedir(), '.local/bin'), '/opt/homebrew/bin', '/usr/local/bin', '/usr/bin', '/bin'];
  process.env.PATH = [...new Set([...path.split(delimiter), ...(process.env.PATH || '').split(delimiter), ...extra])].filter(Boolean).join(delimiter);
};
// Приложенията Claude и ChatGPT носят в себе си същите програми. Който има само приложенията, не инсталира нищо друго.
function appBin(name) {
  const h = homedir(), up = process.env.APPDATA || join(h, 'AppData', 'Roaming'), lo = process.env.LOCALAPPDATA || join(h, 'AppData', 'Local'), file = name + (WIN ? '.exe' : ''), ls = d => { try { return readdirSync(d); } catch { return []; } };
  const deep = (d, left) => {   // най-новата версия е първа
    const f = join(d, file); try { if (statSync(f).isFile()) return f; } catch { /* по-навътре */ } if (!left) return '';
    for (const x of ls(d).sort((a, b) => b.localeCompare(a, 'en', { numeric: true }))) { const r = deep(join(d, x), left - 1); if (r) return r; } return '';
  };
  const at = name === 'claude' ? (WIN ? [join(up, 'Claude', 'claude-code'), ...ls(join(lo, 'Packages')).filter(x => /^Claude_/i.test(x)).map(x => join(lo, 'Packages', x, 'LocalCache', 'Roaming', 'Claude', 'claude-code'))] : [join(h, 'Library', 'Application Support', 'Claude', 'claude-code')]).map(d => [d, 5])
    : WIN ? [[join(lo, 'Programs', 'OpenAI', 'Codex', 'bin'), 0], [join(lo, 'OpenAI', 'Codex', 'bin'), 2], [join(h, '.codex', 'plugins', '.plugin-appserver'), 0]]
      : [join(h, 'Applications'), '/Applications'].flatMap(a => ['ChatGPT.app/Contents/Resources/codex-cli/bin', 'ChatGPT.app/Contents/Resources', 'Codex.app/Contents/Resources'].map(x => [join(a, x), 0]));
  for (const [d, left] of at) { const f = deep(d, left); if (f) return [f]; } return null;
}
export function findBin(name) {
  // В WindowsApps стои самото приложение Claude: пуснато оттам, то отваря прозорец, вместо да работи.
  const dirs = (process.env.PATH || '').split(delimiter).filter(d => !(WIN && /[\\/]Microsoft[\\/]WindowsApps[\\/]?$/i.test(d)));
  for (const d of dirs) for (const ext of WIN ? ['.exe', '.cmd'] : ['']) {
    const f = join(d, name + ext); if (!existsSync(f)) continue;
    if (ext !== '.cmd') return [f];
    // npm слага .cmd обвивка, която не може да се пусне без shell. Намираме истинската програма зад нея.
    const t = name === 'claude' ? join(d, 'node_modules', '@anthropic-ai', 'claude-code', 'bin', 'claude.exe') : join(d, 'node_modules', '@openai', 'codex', 'bin', 'codex.js');
    if (existsSync(t)) return t.endsWith('.js') ? [process.execPath, t] : [t];
  }
  return appBin(name);
}
// Входът се прави веднъж от самия компютър: при инсталирането, а после с ~/.jarvis/vhod, както пише и в таблото.
function enter() {
  widen(readOr(join(HOME, 'config.json')).path); const ask = (b, a) => spawnSync(b[0], [...b.slice(1), ...a], { encoding: 'utf8', timeout: 30e3, windowsHide: true });
  for (const [n, name, st, go, none] of [['claude', 'Claude', ['auth', 'status', '--json'], ['auth', 'login'], 'Инсталирай приложението Claude, влез в него и отвори веднъж раздела Code.'], ['codex', 'ChatGPT', ['login', 'status'], ['login'], 'Инсталирай приложението ChatGPT и влез в него.']]) {
    const b = findBin(n), inside = () => { const r = ask(b, st); if (n === 'codex') return r.status === 0; try { return JSON.parse(r.stdout).loggedIn === true; } catch { return false; } };
    if (!b) { console.log(`${name}: не го намирам на този компютър. ${none} Jarvis ще го открие сам до минута.`); continue; }
    if (inside()) { console.log(`${name}: намерен, влязъл е в акаунта.`); continue; }
    if (!process.stdin.isTTY || !process.stdout.isTTY) { console.log(`${name}: намерен, но не е влязъл в акаунта.`); continue; }
    console.log(`${name}: намерен. Влез в акаунта в браузъра, който се отваря…`); spawnSync(b[0], [...b.slice(1), ...go], { stdio: 'inherit' }); console.log(inside() ? `${name}: готово, влязъл е.` : `${name}: входът не стана. Опитай пак по-късно, редът за това е в таблото: Още, Компютри.`);
  }
}
// Защо е спряла работата. Текстовете са истинските на Claude Code и Codex. Редът е важен: „context limit“ не е лимитът на абонамента, а „not your usage limit“ е претоварване.
export function reason(text, err = '', { hit = false, status = 0, resumed = false } = {}) {
  const clean = x => String(x || '').replace(/[’‘]/g, "'").replace(/[\u202f\u00a0]/g, ' ').trim(), s = clean(text) || clean(err), all = clean(text) + ' ' + clean(err);
  if (/no conversation found|no rollout found|resume_target_not_found/i.test(all)) return 'lost';
  if (/prompt is too long|maximum context|context[ _-](limit|window|length)|too many total text bytes/i.test(s)) return resumed ? 'lost' : '';   // разговорът е станал твърде дълъг: продължава се от свършеното
  if (/issue with the selected model|model_not_found|\bmodel\b[^\n]{0,120}(is not available|not supported|does not exist|not found|requires a newer version)|not available with the claude/i.test(s)) return 'model';
  if (/not your usage limit|temporarily limiting|overloaded|at capacity/i.test(s)) return 'busy';
  if (hit || /\b(hit|reached|exceeded) your [^.\n]{0,60}(limit|quota)|\bout of (extra )?(usage|credits)|(usage|weekly|\d-hour) limit (has been )?reached|usage_limit_reached/i.test(s)) return 'limit';
  if (status === 401 || /not logged in|\/login\b|log ?in again|sign in again|failed to authenticate|unauthori[sz]ed|authentication_error|invalid (x-)?api[ -]key|oauth (token|session)|\b401\b/i.test(s)) return 'login';
  return status === 429 || status >= 500 || /too many requests|service unavailable|internal server error|stream disconnected|connection (error|refused|reset|closed)|unable to connect|error sending request|fetch failed|timed out|\b(ECONN\w+|ENOTFOUND|ETIMEDOUT|EAI_AGAIN)\b|\b(429|500|502|503|504|529)\b/i.test(s) ? 'busy' : '';
}
// Какво казва Claude за себе си: край на хода, лимит и колко е изхабено от абонамента.
function hearClaude(res, e) {
  if (e.type === 'rate_limit_event') {
    const i = e.rate_limit_info || {}, w = i.unifiedWindows || {}, q = x => x && Number.isFinite(x.utilization) && x.resetsAt > 0 ? { used: x.utilization, at: x.resetsAt * 1000 } : undefined, five = q(w.five_hour), week = q(w.seven_day);
    if (five || week) res.quota = { ...res.quota, ...(five && { five }), ...(week && { week }) };
    res.limit = i.status === 'rejected' && i.rateLimitType ? { at: (Number(i.resetsAt) || 0) * 1000, type: String(i.rateLimitType) } : null;   // без вид на лимита това е само претоварен сървър
  }
  if (e.type !== 'result') return;
  const u = e.usage || {}; res.over = true; res.ok = !e.is_error; res.text = String(e.result || e.errors?.join(' ') || e.subtype || ''); res.status = Number(e.api_error_status) || 0;
  if (e.startup_failure_reason) res.text += ' ' + e.startup_failure_reason; res.fail = res.ok ? '' : res.text;
  res.tokens = (u.input_tokens || 0) + (u.output_tokens || 0) + (u.cache_creation_input_tokens || 0);
}
function hearCodex(res, e) {
  if (e.type === 'thread.started') res.thread = String(e.thread_id || '');
  if (e.type === 'item.completed' && e.item?.type === 'agent_message') res.text = String(e.item.text || '');
  if (e.type === 'turn.completed') { res.over = res.ok = true; res.fail = ''; const u = e.usage || {}; res.tokens = Math.max(0, (u.input_tokens || 0) - (u.cached_input_tokens || 0)) + (u.output_tokens || 0); }
  if (e.type === 'error' && !/^reconnecting/i.test(e.message || '')) res.fail ||= String(e.message || '');   // „Reconnecting“ още не е край
  if (e.type === 'turn.failed') { res.over = true; res.ok = false; res.fail = String(e.error?.message || res.fail || 'Грешка в Codex'); }
}
// Codex пише колко остава от абонамента само в дневника на разговора си. Денят е началото на номера на разговора.
function codexQuota(thread) {
  const at = parseInt(thread.replace(/-/g, '').slice(0, 12), 16), q = {}; if (!(at > 0)) return null;
  for (const d of [0, -864e5, 864e5]) try {
    const x = new Date(at + d), dir = join(process.env.CODEX_HOME || join(homedir(), '.codex'), 'sessions', String(x.getFullYear()), String(x.getMonth() + 1).padStart(2, '0'), String(x.getDate()).padStart(2, '0')), f = readdirSync(dir).find(n => n.endsWith(thread + '.jsonl')); if (!f) continue;
    const size = statSync(join(dir, f)).size, b = Buffer.alloc(Math.min(size, 512e3)), h = openSync(join(dir, f), 'r'); try { readSync(h, b, 0, b.length, size - b.length); } finally { closeSync(h); }
    for (const l of b.toString('utf8').split('\n').reverse()) if (l.includes('"rate_limits"')) try {
      const r = JSON.parse(l).payload?.rate_limits;
      for (const w of [r?.primary, r?.secondary]) if (w && Number.isFinite(w.used_percent) && w.resets_at > 0) q[w.window_minutes > 1440 ? 'week' : 'five'] ??= { used: w.used_percent / 100, at: w.resets_at * 1000 };
      if (q.five || q.week) return q;
    } catch { /* отрязан ред */ }
  } catch { /* няма такава папка */ }
  return null;
}
const alive = pid => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
// Цяло ли е копието: истинска база на SQLite и толкова дълга, колкото сама казва, че е.
export function whole(f) {
  try { const b = Buffer.alloc(100), h = openSync(f, 'r'); try { readSync(h, b, 0, 100, 0); } finally { closeSync(h); } return b.toString('latin1', 0, 16) === 'SQLite format 3\0' && statSync(f).size === (b.readUInt16BE(16) === 1 ? 65536 : b.readUInt16BE(16)) * b.readUInt32BE(28); } catch { return false; }
}

/* ---------- обновяване с изпитание ---------- */
// Новата версия първо се пробва отстрани, после е на изпитание, докато не поработи. Паднала три пъти поред се сменя сама със старата. Недостъпно табло не е нейна вина и не се брои.
const OLD = ME + '.old', NOVA = join(dirname(ME), 'agent.nova.mjs'), TRIAL = join(HOME, 'proba.json'), BAD = join(HOME, 'obnova.json'), TRY_MS = Number(process.env.JARVIS_TRIAL_MS || 60e3);
const put = (f, o) => writeFileSync(f, JSON.stringify(o), { mode: 0o600, flush: true });
const banned = () => { const b = readOr(BAD); return b.bad && Date.now() < b.until ? b.bad : ''; };
// Само преименуване: става и при пълен диск, и няма миг без програма.
async function swap(from) {
  for (let i = 0; ; i++) try { return renameSync(from, ME); } catch (e) { if (i > 20) throw e; await sleep(250); }   // под Windows антивирусът понякога държи файла за малко
}
// Връща старата. Няма ли я, продължава новата: по-добре такава, отколкото никаква.
async function back(ver, hours) {
  let old; try { old = readFileSync(OLD); } catch { /* няма стара */ } if (!old?.length || shaOf(old) === ver) return rmSync(TRIAL, { force: true });
  try { put(BAD, { bad: ver, until: Date.now() + hours * 36e5 }); } catch { /* пълен диск: връщането е по-важно */ } await swap(OLD); rmSync(TRIAL, { force: true });
  try { appendFileSync(join(HOME, 'jarvis.log'), `${new Date().toISOString()} Новата версия ${ver} не се справи, връщам старата.\n`); } catch { /* пълен диск */ } process.exit(0);
}
// Брои се преди всичко друго, за да се хване и версия, която пада още на първия си ред.
async function trial() {
  try {
    const t = readOr(TRIAL), ver = shaOf(readFileSync(ME)); if (!t.ver) return; if (t.ver !== ver) return rmSync(TRIAL, { force: true });   // замяната не е станала
    const n = (Number(t.n) || 0) + 1; if (n >= 3) await back(ver, 6); else put(TRIAL, { ver, n });
  } catch { /* пълен диск не е причина да не тръгне */ }
}
async function proba() {
  const dir = mkdtempSync(join(tmpdir(), 'jarvis-proba-')), f = join(dir, 'x.json');
  try {
    const ver = daemon(true); writeFileSync(f, JSON.stringify({ url: 'http://127.0.0.1:9', run: 'x', cwd: dir, roots: [dir], browser: false }));
    // Без пазача и инструментите ботовете спират, затова се пробват и те.
    const kid = (mode, input) => String(spawnSync(process.execPath, [ME, mode, f], { input, encoding: 'utf8', timeout: 25e3, windowsHide: true }).stdout);
    const says = c => { const s = kid('hook', JSON.stringify({ tool_name: 'Bash', tool_input: { command: c } })); return /"permissionDecision":"(\w+)"/.exec(s)?.[1]; };
    if (says('ls') !== 'allow' || says('rm x') !== 'deny') throw new Error('пазачът не отговаря както трябва');
    if (!/"finish"/.test(kid('mcp', '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{}}\n{"jsonrpc":"2.0","id":2,"method":"tools/list"}\n'))) throw new Error('инструментите не тръгват');
    console.log(JSON.stringify({ ok: true, ver }));
  } catch (e) { console.log(JSON.stringify({ ok: false, err: cut(e.message, 200) })); process.exitCode = 1; }
  rmSync(dir, { recursive: true, force: true });
}

function daemon(dry = false) {
  const cfg = read(join(HOME, 'config.json')), work = home(cfg.work || join(homedir(), 'Jarvis')), RUNS = join(HOME, 'runs'), COPIES = join(HOME, 'backups'), LOG = join(HOME, 'jarvis.log'), SELF = readFileSync(ME), ver = shaOf(SELF);
  if (!cfg.url || !cfg.token) throw new Error('config.json е непълен');
  widen(cfg.path);
  const IDLE = Number(process.env.JARVIS_IDLE_MS || 40 * 60e3), tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  let lines = 0; const log = s => { const l = `${new Date().toISOString()} ${s}\n`; process.stdout.write(l); try { if (lines++ % 500 === 0 && existsSync(LOG) && statSync(LOG).size > 5e6) renameSync(LOG, LOG + '.old'); appendFileSync(LOG, l); } catch { /* пълен диск */ } };
  const live = new Map(), kids = new Set(); let chats = 0, closing = false, freed = () => {};   // freed: щом нещо приключи, пита веднага за следващото

  const cleanEnv = { ...process.env }; for (const k of Object.keys(cleanEnv)) if (/^(CLAUDECODE|CLAUDE_CODE_(ENTRYPOINT|SESSION_ID|SSE_PORT|CHILD_SESSION)|JARVIS_(TASK|CTX)|XPC_SERVICE_NAME)$/.test(k)) delete cleanEnv[k];
  // Програма, оставена да върви отзад, държи Claude отворен 10 минути след края. Затова дългите неща вървят отпред и имат повече време, но по-малко от IDLE.
  Object.assign(cleanEnv, { CLAUDE_CODE_DISABLE_BACKGROUND_TASKS: '1', BASH_DEFAULT_TIMEOUT_MS: '300000', BASH_MAX_TIMEOUT_MS: '1800000' }); cleanEnv.PYTHONUTF8 ??= '1';
  // Системата ни пуска без език и тогава wc -m брои всяка българска буква за две.
  if (!/utf-?8/i.test(cleanEnv.LC_ALL || cleanEnv.LC_CTYPE || cleanEnv.LANG || '')) { delete cleanEnv.LC_ALL; delete cleanEnv.LC_CTYPE; cleanEnv.LANG = platform() === 'linux' ? 'C.UTF-8' : 'en_US.UTF-8'; }

  const post = async (path, b, tries = 6) => { for (let i = 0; i < tries; i++) try { return await call(cfg.url, cfg.token, path, b); } catch (e) { if (e.status && e.status < 500) return log(`${path}: ${e.message}`); await sleep(Math.min(60e3, 2000 * 2 ** i)); } log(`${path}: не успях да пратя`); };
  function kill(p) {
    if (WIN) return spawnSync('taskkill', ['/PID', String(p.pid), '/T', '/F'], { windowsHide: true });
    try { process.kill(-p.pid, 'SIGTERM'); } catch { /* вече е спрял */ } setTimeout(() => { try { process.kill(-p.pid, 'SIGKILL'); } catch { /* вече е спрял */ } }, 5000);
  }
  // Пуска програма, подава текста през stdin и връща редовете на изхода един по един.
  // end: late (мина времето ms), stuck (мълчи от idle) или idle след готов отговор, което е обикновен край.
  function run(bin, args, { cwd = HOME, input = '', line, ms = 0, idle = 0, over = () => false, start = () => {}, env = cleanEnv }) {
    return new Promise(done => {
      const p = spawn(bin[0], [...bin.slice(1), ...args], { cwd, env, detached: !WIN, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] }), step = Math.min(5000, (idle || ms || 5000) / 20); let err = '', out = '', end = '', gone = false, up = 0, quiet = 0, last = performance.now();
      if (p.pid) kids.add(p);
      // Броят се малки парчета време: когато лаптопът спи, часовникът прескача, а това не е мълчание.
      const t = setInterval(() => { const n = performance.now(), d = Math.min(n - last, step * 3); last = n; up += d; quiet += d; if (end) return; if (ms && up > ms) end = 'late'; else if (idle && quiet > (over() ? idle / 20 : idle)) end = over() ? 'over' : 'stuck'; if (end) kill(p); }, step);
      const fin = code => { if (gone) return; gone = true; clearInterval(t); kids.delete(p); done({ code: end === 'over' ? 0 : end ? 1 : code ?? 1, err: end === 'late' ? 'Отне твърде дълго.' : end === 'stuck' ? 'Програмата спря да отговаря.' : err, out, end }); };
      p.stdin.on('error', () => {}); p.stdin.end(input);
      const rest = rows(p.stdout, l => { quiet = 0; if (line) line(l); else out += l + '\n'; }); p.stderr.setEncoding('utf8'); p.stderr.on('data', d => { quiet = 0; err = (err + d).slice(-4000); });
      p.on('error', e => { err ||= e.message; fin(1); }); p.on('close', fin); p.on('exit', code => setTimeout(() => { if (!gone) rest(); p.stdout.destroy(); p.stderr.destroy(); fin(code); }, 3000));   // изходът може да е у програма, която още върви
      start(p);
    });
  }
  // Каквото ботът е оставил да върви (преглед на страница, рендер), носи номера на задачата в средата си. Под Windows това не се вижда и там спира само дървото на още живата програма.
  function strays(mine) {
    if (WIN) return [];
    const q = spawnSync('ps', [platform() === 'darwin' ? '-axEww' : 'axeww', '-o', 'pid=', '-o', 'ppid=', '-o', 'command='], { encoding: 'utf8', maxBuffer: 1e8 }), all = [...String(q.stdout).matchAll(/^\s*(\d+)\s+(\d+)\s+(.*)$/gm)].map(m => ({ pid: +m[1], up: +m[2], cmd: m[3] })), hit = new Set();
    // Приложение, което Mac е отворил заради „open договор.docx“, също носи номера на задачата, но вече е на Семир и в него може да има незапазена работа. Познава се по белега XPC_SERVICE_NAME=application.
    const at = new Map(all.map(p => [p.pid, p])), app = new Map(), his = p => { if (!p || p.pid <= 1 || p.pid === process.pid) return false; if (!app.has(p.pid)) { app.set(p.pid, false); app.set(p.pid, /\sXPC_SERVICE_NAME=application\./.test(p.cmd) || his(at.get(p.up))); } return app.get(p.pid); };
    for (const p of all) { const m = /\sJARVIS_TASK=([\w-]+)(?=\s|$)/.exec(p.cmd); if (m && mine(m[1]) && !his(p) && !/^(\S*\/)?(claude|codex)(\s|$)/.test(p.cmd)) hit.add(p.pid); }
    for (let n = -1; n !== hit.size;) { n = hit.size; for (const p of all) if (hit.has(p.up) && p.pid !== process.pid && !his(p)) hit.add(p.pid); }
    hit.delete(process.pid); for (const pid of hit) try { process.kill(pid, 'SIGTERM'); } catch { /* вече е спрял */ }
    if (hit.size) setTimeout(() => { for (const pid of hit) try { process.kill(pid, 'SIGKILL'); } catch { /* вече е спрял */ } }, 5000);
    return [...hit];
  }
  // Ако програмата е била прекъсната насила, старата работа може още да върви. Спира се и се изчаква, за да не се върши два пъти.
  async function sweep() {
    const old = strays(id => existsSync(join(RUNS, id + '.json')));
    for (const x of readdirSync(RUNS).filter(x => x.endsWith('.pid'))) {
      const file = join(RUNS, x), pid = Number(readFileSync(file, 'utf8')), id = x.replace(/\.json\.pid$/, '');
      if (pid > 1) {
        const q = WIN ? spawnSync('powershell', ['-NoProfile', '-Command', `(Get-CimInstance Win32_Process -Filter "ProcessId=${pid}").CommandLine`], { encoding: 'utf8', windowsHide: true, timeout: 20e3 }) : spawnSync('ps', ['-ww', '-o', 'command=', '-p', String(pid)], { encoding: 'utf8' });
        if (String(q.stdout).includes(id)) { kill({ pid }); old.push(pid); }   // само ако наистина е нашата задача
      }
      rmSync(file, { force: true });
    }
    if (old.length) log(`Спирам останала работа: ${old.length}`); for (let i = 0; i < 60 && old.some(alive); i++) await sleep(100);
  }
  // Чистят се само технически остатъци. Папките със задачите, архивът и runs/<задача>.json (къде е папката ѝ) остават.
  function tidy() {
    const now = Date.now(), ls = d => { try { return readdirSync(d); } catch { return []; } }, drop = (f, old) => { try { const s = lstatSync(f); if (s.isFile() && now - s.mtimeMs > old) rmSync(f); } catch { /* утре пак */ } };
    for (const x of ls(HOME)) { const m = /^chat-\w+-(\d+)\.db(-wal|-shm)?$/.exec(x); if (m) drop(join(HOME, x), alive(+m[1]) ? 864e5 : 0); }   // цяло копие на чатовете от прекъсната програма
    for (const x of ls(RUNS)) if (/\.(md|settings\.json|mcp\.json|pazach)$/.test(x) && !live.has(x.split('.')[0])) drop(join(RUNS, x), 30 * 864e5);
    for (const x of ls(join(HOME, 'chat'))) drop(join(HOME, 'chat', x), 864e5);
    for (const x of ls(COPIES)) if (x.endsWith('.tmp')) drop(join(COPIES, x), 36e5);
    try { if (statSync(join(HOME, 'error.log')).size > 5e6) truncateSync(join(HOME, 'error.log')); } catch { /* няма такъв */ }
  }

  /* ---------- какво има на този компютър ---------- */
  // Пита се отстрани, за да не спира бавен Claude работата. Програма, която я има, но не е отговорила, се брои за налична.
  const info = { claude: findBin('claude') ? 'да' : '', codex: findBin('codex') ? 'да' : '', os: `${platform()} ${release()}` }, login = {}; let askAt = 0, loginAt = 0, asking = null;
  const copies = () => { try { return readdirSync(COPIES).filter(x => /^jarvis-\d{4}-\d\d-\d\d\.db$/.test(x)).sort(); } catch { return []; } };
  let have = copies().findLast(x => whole(join(COPIES, x)))?.slice(7, 17);
  function look(now = false) {
    if (asking) return asking; now ||= ['claude', 'codex'].some(n => !info[n] && findBin(n)); if (!now && Date.now() < askAt) return null;   // току-що инсталирана програма се вижда веднага
    const logins = now || Date.now() - loginAt > 6 * 36e5 || Object.values(login).some(x => !x.in); let weak = false; if (logins) loginAt = Date.now();
    const one = async n => {
      const b = findBin(n); if (!b) { info[n] = ''; delete login[n]; return; }
      const r = await run(b, ['--version'], { ms: 20e3 }); if (r.code === 0) info[n] = cut(r.out, 30) || 'да'; else { weak = true; info[n] ||= 'да'; }
      if (!logins) return;
      if (n === 'codex') { const c = await run(b, ['login', 'status'], { ms: 20e3 }); if (c.code === 0) login.codex = { in: true }; else if (/not logged in/i.test(c.out + c.err)) login.codex = { in: false }; else delete login.codex; return; }
      // Старите версии нямат „auth status“ и биха го взели за задание. От отговора се взимат само две неща: имейлът и фирмата не напускат компютъра.
      const v = /(\d+)\.(\d+)\.(\d+)/.exec(info.claude); if (!v || v[1] * 1e6 + v[2] * 1e3 + Number(v[3]) < 2001041) return;
      const c = await run(b, ['auth', 'status', '--json'], { ms: 20e3 }); let o; try { o = JSON.parse(c.out); } catch { /* непознат отговор значи, че не знаем */ }
      if (typeof o?.loggedIn === 'boolean') login.claude = { in: o.loggedIn, exp: Date.parse(o.loginExpiresAt) || 0 }; else delete login.claude;
    };
    return asking = Promise.all(['claude', 'codex'].map(n => one(n).catch(e => { weak = true; log(`${n}: ${e.message}`); }))).then(() => { asking = null; askAt = Date.now() + (weak || Object.values(login).some(x => !x.in) ? 60e3 : 10 * 60e3); });
  }
  function about() {
    let free; try { const s = statfsSync(existsSync(work) ? work : HOME); free = Math.floor(s.bavail * s.bsize / 1e8) / 10; } catch { /* не се знае */ }
    return { ...info, free, ...(Object.keys(login).length ? { login: { ...login } } : {}), bad: banned() || undefined, have };
  }

  /* ---------- задача ---------- */
  // Файловете, които Семир е приложил, влизат в „От Семир“, преди работата да започне. Вече взетите не се взимат пак.
  async function gifts(j, cwd, got, me) {
    const dir = join(cwd, GIFT);
    for (const x of j.files || []) {
      if (got[x.id] && existsSync(join(dir, got[x.id]))) continue;
      let name = String(x.name || '').replace(/[\x00-\x1f<>:"/\\|?*]/g, '_').replace(/^[. ]+|[. ]+$/g, '') || 'файл'; if (/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(name)) name = '_' + name;
      const ext = extname(name).slice(0, 12), long = [...basename(name, extname(name))]; while (Buffer.byteLength(long.join('')) > 180) long.pop(); const stem = long.join('') || 'файл'; name = stem + ext;
      mkdirSync(dir, { recursive: true }); for (let k = 2; existsSync(join(dir, name)); k++) name = `${stem} (${k})${ext}`;
      const part = join(dir, name + '.part');
      for (let i = 0; ; i++) try {
        if (me.stop) return;
        const r = await fetch(`${cfg.url}/run/file/${encodeURIComponent(x.id)}`, { headers: { authorization: 'Bearer ' + j.run }, signal: AbortSignal.timeout(10 * 60e3) }); if (!r.ok) throw Object.assign(new Error('HTTP ' + r.status), { status: r.status });
        const h = createHash('sha256'); let n = 0; await pipeline(r.body ? Readable.fromWeb(r.body) : Readable.from([]), async function* (s) { for await (const c of s) { h.update(c); n += c.length; yield c; } }, createWriteStream(part));
        if ((x.size && n !== x.size) || (x.hash && h.digest('hex') !== x.hash)) throw new Error('дойде непълен');
        renameSync(part, join(dir, name)); got[x.id] = name; break;
      } catch (e) { rmSync(part, { force: true }); log(`Файл от Семир: ${e.message}`); if (i >= 2 || (e.status && e.status < 500)) throw new Error(`Не успях да взема файла „${x.name}“ от таблото.`); await sleep(2000 * (i + 1)); }
    }
  }
  const toml = v => JSON.stringify(v);
  async function task(j) {
    const me = live.get(j.task), f = join(RUNS, j.task + '.json'), old = readOr(f), got = old.got || {}, res = { ok: false, text: '', fail: '', tokens: 0 };
    const send = (e, n) => post('/agent/event', { task: j.task, run: j.run, ...e }, n);
    // Краят се праща по-упорито: докато не стигне, таблото мисли, че задачата още върви.
    const exit = async e => { if (closing) return; await send({ type: 'exit', tz, ...e }, 14); live.delete(j.task); freed(); };
    const bin = findBin(j.provider === 'claude' ? 'claude' : 'codex'); if (!bin) { look(true); return exit({ ok: false, text: 'Програмата не е намерена.' }); }
    const slug = j.title.normalize('NFC').replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 50).trim(), cwd = old.cwd && existsSync(old.cwd) ? old.cwd : join(work, `${new Date().toISOString().slice(0, 10)} ${slug || 'Задача'} ${j.task.replace(/[^\w]/g, '').slice(0, 5)}`);
    mkdirSync(cwd, { recursive: true });
    const roots = [cwd, ...j.roots.map(home).filter(existsSync)], keep = () => writeFileSync(f, JSON.stringify({ url: cfg.url, run: j.run, cwd, roots, browser: j.browser, safe: !!j.safe, ps: WIN && j.provider === 'codex', got }), { mode: 0o600 });
    keep(); try { await gifts(j, cwd, got, me); } finally { keep(); } if (me.stop) return exit({ ok: false, text: 'Спряна.' });
    let lastLog = 0; const tell = s => { if (Date.now() - lastLog > 1500 && s) { lastLog = Date.now(); send({ type: 'log', text: cut(s, 300) }); } };
    let args, input = j.prompt, hear; const env = { ...cleanEnv, JARVIS_TASK: j.task };
    if (j.provider === 'claude') {
      env.CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD = '1';   // CLAUDE.md от добавените папки важи и тук, както когато Семир сам работи в тях
      const sys = join(RUNS, j.task + '.md'), set = join(RUNS, j.task + '.settings.json'), mc = join(RUNS, j.task + '.mcp.json'), sid = j.session || randomUUID();
      writeFileSync(sys, j.system, { mode: 0o600 });
      writeFileSync(set, JSON.stringify({ hooks: { PreToolUse: [{ matcher: '*', hooks: [{ type: 'command', command: process.execPath, args: [ME, 'hook', f], timeout: 30, onFailure: 'block' }] }] } }), { mode: 0o600 });
      writeFileSync(mc, JSON.stringify({ mcpServers: { jarvis: { command: process.execPath, args: [ME, 'mcp', f] } } }), { mode: 0o600 });
      args = ['-p', '--output-format', 'stream-json', '--verbose', '--permission-mode', 'dontAsk', '--settings', set, '--mcp-config', mc, '--append-system-prompt-file', sys, j.session ? '--resume' : '--session-id', sid, ...(j.model ? ['--model', j.model] : []), ...(j.browser ? ['--chrome'] : ['--no-chrome']), ...(roots.length > 1 ? ['--add-dir', ...roots.slice(1)] : [])];
      hear = e => {
        hearClaude(res, e);
        if (e.type === 'system' && e.subtype === 'init') send({ type: 'session', session: e.session_id });
        if (e.type === 'assistant') for (const c of e.message?.content || []) if (c.type === 'tool_use' && !/^mcp__jarvis/.test(c.name)) tell(describe(c.name, c.input));
      };
    } else {
      const cmd = [process.execPath, ME, 'hook', f].map(x => `"${x}"`).join(' ');
      // На Windows командата е без кавички и интервали, за да е вярна и в cmd, и в PowerShell.
      env.JARVIS_CTX = f; rmSync(f + '.pazach', { force: true });
      if (WIN) { mkdirSync(join(HOME, 'bin'), { recursive: true }); writeFileSync(join(HOME, 'bin', 'jarvis-pazach.cmd'), '@"%~dp0..\\node\\node.exe" "%~dp0..\\agent.mjs" hook\r\n'); env.PATH = join(HOME, 'bin') + delimiter + (process.env.PATH || ''); }
      const c = [`approval_policy="never"`, `sandbox_mode="workspace-write"`, `sandbox_workspace_write.writable_roots=${toml(roots.slice(1))}`,
        `mcp_servers.jarvis.command=${toml(process.execPath)}`, `mcp_servers.jarvis.args=${toml([ME, 'mcp', f])}`, `mcp_servers.jarvis.required=true`, `mcp_servers.jarvis.tool_timeout_sec=180`, `mcp_servers.jarvis.default_tools_approval_mode="approve"`,
        `hooks.PreToolUse=[{matcher="*",hooks=[{type="command",command=${toml(cmd)},command_windows="jarvis-pazach.cmd",timeout=30}]}]`];
      // Свързаните приложения и браузърът на Codex не минават през пазача, затова тук са изключени.
      const common = ['--json', '--skip-git-repo-check', '--dangerously-bypass-hook-trust', ...['apps', 'browser_use', 'browser_use_external', 'computer_use', 'in_app_browser'].flatMap(x => ['--disable', x]), ...c.flatMap(x => ['-c', x]), ...(j.model ? ['-m', j.model] : [])];
      args = j.session ? ['exec', 'resume', ...common, j.session, '-'] : ['exec', ...common, '-']; if (!j.session) input = `${j.system}\n\n---\n\n${j.prompt}`;
      hear = e => {
        hearCodex(res, e);
        if (e.type === 'thread.started') send({ type: 'session', session: e.thread_id });
        if (e.type === 'item.started' && e.item?.type === 'command_execution') tell(describe('Bash', { command: e.item.command }));
        // Ако Codex по някаква причина не вика пазача, работата спира веднага.
        if (e.type === 'item.completed' && /command_execution|mcp_tool_call|file_change/.test(e.item?.type) && !existsSync(f + '.pazach') && !res.stop) { res.stop = 'Пазачът на Codex не тръгна на този компютър, затова спрях задачата. Обнови Codex или я дай на Claude.'; kill(me.p); }
      };
    }
    log(`Задача ${j.task} (${j.provider}) започва`);
    const r = await run(bin, args, { cwd, input, env, idle: IDLE, over: () => res.over, line: l => { try { const e = JSON.parse(l); if (e && typeof e === 'object') hear(e); } catch { /* непознат ред не бива да събори цялата програма */ } }, start: p => { me.p = p; if (p.pid) writeFileSync(f + '.pid', String(p.pid)); if (me.stop) kill(p); } });
    if (closing) return;   // спира цялата програма: таблото само ще върне задачата на опашката
    rmSync(f + '.pid', { force: true }); const left = strays(id => id === j.task).length; if (left) log(`Задача ${j.task}: спирам и оставените програми: ${left}`);
    const ok = res.ok && r.code === 0 && !res.stop, text = ok ? res.text : res.stop || (r.end === 'stuck' ? r.err : res.fail || cut(r.err, 400) || 'Програмата спря неочаквано.');
    const why = ok || me.stop ? '' : res.stop ? 'guard' : r.end === 'stuck' ? 'stuck' : reason(res.fail, r.err, { hit: !!res.limit, status: res.status, resumed: !!j.session });
    if (j.provider === 'codex') { res.quota = codexQuota(res.thread || j.session || ''); if (why === 'limit' && !/again (at|in) /i.test(text)) { const w = Object.values(res.quota || {}).filter(w => w.used >= 0.99).sort((a, b) => b.at - a.at)[0]; if (w) res.limit = { at: w.at, type: '' }; } }
    if (why === 'login' || why === 'model') look(true);
    log(`Задача ${j.task}: ${ok ? 'край на хода' : 'грешка: ' + cut(text, 300)}`);
    await exit({ ok, why, text: cut(text, 600), tokens: res.tokens, ...(why === 'limit' && res.limit ? { limit: res.limit } : {}), ...(res.quota ? { quota: res.quota } : {}) });
  }
  function describe(n, i) {
    i ||= {}; if (n === 'Read') return `Чете ${basename(i.file_path || '')}`; if (['Write', 'Edit'].includes(n)) return `Пише ${basename(i.file_path || '')}`;
    if (/^(Bash|PowerShell)$/.test(n)) return i.description || 'Изпълнява команда'; if (n === 'WebSearch') return `Търси „${i.query}“`; if (n === 'WebFetch') return `Отваря ${String(i.url || '').split('/')[2] || 'страница'}`;
    if (/^mcp__/.test(n)) { const [, s, t = ''] = n.split('__'); return `${s.replace(/_/g, ' ')}: ${t.replace(/_/g, ' ')}`; } return '';
  }
  async function chat(j) {
    // Папката е една и съща, за да не помни Claude по проект за всеки разговор, а файловете са отделни: два разговора може да вървят наведнъж.
    const dir = join(HOME, 'chat'), f = x => join(dir, `${String(j.job).replace(/[^\w-]/g, '')}.${x}`), sys = f('md'), sch = f('schema.json'), out = f('out.json'), res = { ok: false, text: '', fail: '' }; mkdirSync(dir, { recursive: true }); let r, data = '', ok = false;
    const bin = findBin(j.provider === 'claude' ? 'claude' : 'codex'); if (!bin) { look(true); return post('/agent/chat', { job: j.job, ok: false, data: '', why: '', text: 'Програмата не е намерена.', tz }); }
    try {
      if (j.provider === 'claude') {
        writeFileSync(sys, j.system, { mode: 0o600 });
        r = await run(bin, ['-p', '--output-format', 'json', '--verbose', '--no-session-persistence', '--strict-mcp-config', '--setting-sources', '', '--tools', '', '--no-chrome', '--system-prompt-file', sys, '--json-schema', JSON.stringify(j.schema), '--model', j.model], { cwd: dir, input: j.prompt, ms: 120e3 });
        try { for (const e of [].concat(JSON.parse(r.out))) { hearClaude(res, e); if (e.type === 'result') data = e.structured_output || String(e.result || '').replace(/^```(json)?|```$/g, '').trim(); } } catch { /* отговорът не е пълен */ }
        ok = res.ok && !!data;
      } else {
        writeFileSync(sch, JSON.stringify(j.schema)); rmSync(out, { force: true });
        r = await run(bin, ['exec', '--json', '--ephemeral', '--skip-git-repo-check', '--ignore-user-config', '-s', 'read-only', ...['apps', 'browser_use', 'browser_use_external', 'computer_use'].flatMap(x => ['--disable', x]), '--output-schema', sch, '-o', out, '-'], { cwd: dir, input: `${j.system}\n\n---\n\n${j.prompt}`, ms: 120e3 });
        for (const l of r.out.split('\n')) try { hearCodex(res, JSON.parse(l)); } catch { /* не е събитие */ }
        if (existsSync(out)) data = readFileSync(out, 'utf8'); ok = r.code === 0 && !!data;
      }
    } finally { for (const x of [sys, sch, out]) rmSync(x, { force: true }); }
    const text = ok ? '' : res.fail || r.err || 'Няма отговор.', why = ok ? '' : r.end ? 'stuck' : reason(res.fail, r.err, { hit: !!res.limit, status: res.status }); if (!ok) log('Разговор: ' + cut(text, 300)); if (why === 'login') look(true);
    if (!closing) await post('/agent/chat', { job: j.job, ok, data: ok ? data : '', why, text: cut(text, 600), tz, ...(why === 'limit' && res.limit ? { limit: res.limit } : {}), ...(res.quota ? { quota: res.quota } : {}) });
  }

  /* ---------- обновяване и копия ---------- */
  let flaws = 0, flawed = '';
  async function update(want) {
    if (live.size || chats) return; if (want && want === banned()) return sleep(TRY_MS / 2);
    let b; try { const r = await fetch(cfg.url + '/agent/agent.mjs', { signal: AbortSignal.timeout(60e3) }); if (!r.ok) throw new Error('HTTP ' + r.status); b = Buffer.from(await r.arrayBuffer()); } catch (e) { log('Новата версия не се свали: ' + e.message); return sleep(TRY_MS / 6); }
    const v = shaOf(b); if (v === ver) return sleep(TRY_MS / 6);
    let err = want && v !== want ? 'свалена е друга версия' : '';
    if (!err) {
      writeFileSync(NOVA, b, { flush: true });
      // Стара версия без „проба“ не се пуска: тя би тръгнала като втора истинска програма.
      if (b.includes("cmd === 'proba'")) { const r = await run([process.execPath], [NOVA, 'proba'], { ms: 90e3 }); let o = {}; try { o = JSON.parse(r.out.trim().split('\n').at(-1)); } catch { /* не е стигнала до отговор */ } if (r.code !== 0 || !o.ok || o.ver !== v) err = cut(o.err || r.err || 'не тръгва', 300); }
      else { const r = await run([process.execPath], ['--check', NOVA], { ms: 60e3 }); if (r.code !== 0 || b.length < 10e3) err = 'повредена е'; }
    }
    if (err) {
      flaws = flawed === v ? flaws + 1 : 1; flawed = v; log(`Новата версия не става, оставам на старата: ${err}`); rmSync(NOVA, { force: true });
      if (flaws >= 3 && want) { flaws = 0; put(BAD, { bad: want, until: Date.now() + 36e5 }); return; } return sleep(TRY_MS / 12 * flaws);
    }
    if (live.size || chats || closing) return;   // докато се пробваше, е дошла работа
    if (!existsSync(TRIAL)) writeFileSync(OLD, SELF, { flush: true });   // старата е тази, която наистина е работила
    put(TRIAL, { ver: v, n: 0 }); try { await swap(NOVA); } catch (e) { rmSync(TRIAL, { force: true }); log('Файлът е зает, пробвам пак след малко: ' + e.message); return sleep(TRY_MS / 6); }
    log('Обнових се и се рестартирам.'); process.exit(0);   // системата ме пуска отново
  }
  let saving = false, saveAt = 0;
  async function saveBackup(day) {
    if (!/^\d{4}-\d\d-\d\d$/.test(day) || saving || Date.now() < saveAt) return; const f = join(COPIES, `jarvis-${day}.db`), tmp = f + '.tmp'; if (existsSync(f) && whole(f)) return;
    saving = true;
    try {
      mkdirSync(COPIES, { recursive: true }); const r = await fetch(cfg.url + '/agent/backup', { headers: { authorization: 'Bearer ' + cfg.token }, signal: AbortSignal.timeout(20 * 60e3) }); if (!r.ok) throw new Error('HTTP ' + r.status);
      rmSync(tmp, { force: true }); await pipeline(Readable.fromWeb(r.body), createWriteStream(tmp, { mode: 0o600 })); const n = Number(r.headers.get('content-length')); if ((n && statSync(tmp).size !== n) || !whole(tmp)) throw new Error('дойде непълно');
      renameSync(tmp, f); log('Нощното копие е запазено тук.'); have = copies().findLast(x => whole(join(COPIES, x)))?.slice(7, 17);
      // Старо си отива само след ново, което е цяло. Гледа се датата, а не броят: на лаптоп, който се отваря веднъж седмично, 14 копия са три месеца, а обещаното е 14 дни.
      const min = new Date(Date.parse(day) - 14 * 864e5).toISOString().slice(0, 10); for (const o of copies().slice(0, -1)) if (o.slice(7, 17) <= min) rmSync(join(COPIES, o), { force: true });
    } catch (e) { saveAt = Date.now() + 10 * 60e3; log('Копие: ' + e.message); rmSync(tmp, { force: true }); } finally { saving = false; }
  }
  if (dry) return ver;   // пробата спира тук: оттук надолу започва истинската работа

  try { const f = join(HOME, WIN ? 'vhod.cmd' : 'vhod'), t = WIN ? '@"%~dp0node\\node.exe" "%~dp0agent.mjs" vhod\r\n' : `#!/bin/sh\nexec "${process.execPath}" "${ME}" vhod\n`; if (!existsSync(f) || readFileSync(f, 'utf8') !== t) writeFileSync(f, t, { mode: 0o700 }); } catch (e) { log('vhod: ' + e.message); }
  mkdirSync(RUNS, { recursive: true }); try { mkdirSync(work, { recursive: true }); } catch (e) { log(`Папката за работа не се отваря (${work}): ${e.message}`); }
  const bye = () => {
    if (closing) return; closing = true; try { if (readOr(TRIAL).ver === ver) put(TRIAL, { ver, n: 0 }); } catch { /* пълен диск */ }   // спряна е нарочно, не е паднала
    strays(id => live.has(id)); for (const p of kids) kill(p); const end = Date.now() + 6000; setInterval(() => { if (!kids.size || Date.now() > end) process.exit(0); }, 50);
  };
  for (const s of ['SIGTERM', 'SIGINT']) process.on(s, bye);
  // Чатовете се гледат на 20 секунди и само ако нещо в базата се е променило.
  let feeds = [], looking = false; const seen = {};
  setInterval(async () => {
    if (looking || !feeds.length) return; looking = true;
    try {
      for (const f of feeds) {
        const st = seen[f.src] ??= {}, r = readFeed(f.src, f.watch, HOME, st), beat = Date.now() - (st.at || 0) > 5 * 60e3; if (!r && !beat) continue;
        if (r?.err && r.err === st.err && !beat) continue;
        const b = { src: f.src, err: r?.err || (r ? '' : st.err || ''), msgs: r?.msgs || [] }, names = JSON.stringify(r?.chats || []); if (r?.chats && names !== st.names) b.chats = r.chats;
        if (b.err && b.err !== st.err) log(`Чатове ${f.src}: ${b.err}`);
        try { for (let i = 0; i === 0 || i < b.msgs.length; i += 400) { const o = await call(cfg.url, cfg.token, '/agent/chats', { ...b, msgs: b.msgs.slice(i, i + 400), chats: i ? undefined : b.chats }, 20e3); if (o.feeds) feeds = o.feeds; } st.err = b.err; st.at = Date.now(); if (b.chats) st.names = names; } catch { st.sig = ''; }
      }
    } finally { looking = false; }
  }, Number(process.env.JARVIS_CHAT_MS || 20e3)).unref();
  // Проектите на Claude: таблото казва кои му липсват или са се променили и само те се пращат. Старо табло не ги познава (404) и се пита рядко.
  const PROJ_MS = Number(process.env.JARVIS_PROJECTS_MS || 10 * 60e3); let projNext = Date.now() + Math.min(15e3, PROJ_MS), projBusy = false, projErr = '';
  setInterval(async () => {
    if (projBusy || Date.now() < projNext || closing) return; projBusy = true; let wait = PROJ_MS;
    try {
      const all = new Map(), r = await run([process.execPath, ME, 'proekti'], [], { ms: 180e3, line: l => { try { const o = JSON.parse(l); if (o?.key) all.set(o.key, o); } catch { /* отрязан ред */ } } });
      if (closing) return; if (r.code !== 0 && !all.size) throw new Error(cut(r.err, 200));
      const o = await call(cfg.url, cfg.token, '/agent/projects', { keys: Object.fromEntries([...all.values()].map(x => [x.key, x.sha])), full: r.code === 0 }); let part = [], size = 0;
      const push = async () => { if (part.length) await call(cfg.url, cfg.token, '/agent/projects', { items: part }); part = []; size = 0; };
      for (const k of o.need || []) { const x = all.get(k); if (!x) continue; const n = Buffer.byteLength(JSON.stringify(x)); if (size + n > 1.5e6) await push(); part.push(x); size += n; } await push(); projErr = '';
    } catch (e) { if (e.status === 404) wait = Math.max(PROJ_MS, 36e5); if (e.message !== projErr) log('Проекти: ' + (projErr = e.message)); } finally { projBusy = false; projNext = Date.now() + wait; }
  }, Math.min(5000, PROJ_MS)).unref();
  if (platform() === 'darwin') spawn('/usr/bin/caffeinate', ['-s', '-w', String(process.pid)], { stdio: 'ignore' }).on('error', () => {});   // докато Mac-ът е на ток, не заспива
  process.on('unhandledRejection', e => log('Грешка: ' + (e?.stack || e)));

  let spoke = false, sick = false;   // spoke: таблото е отговорило поне веднъж на заявка за работа; sick: отговаря, но с грешка в самото него
  // Издържала е, ако е жива и таблото ѝ е отговорило. Жива, но няма: ако сайтът се отваря, вината е нейна, а ако не се отваря, се чака. Повредено табло се чака десет пъти по-дълго, но не вечно: може точно тя да го чупи.
  if (readOr(TRIAL).ver === ver) {
    let miss = 0; const t = setInterval(async () => {
      if (spoke) { clearInterval(t); return rmSync(TRIAL, { force: true }); }
      try { put(TRIAL, { ver, n: 0 }); const r = await fetch(cfg.url + '/agent/agent.mjs', { signal: AbortSignal.timeout(20e3) }); await r.arrayBuffer(); if (r.ok && !spoke && (miss += sick ? 0.1 : 1) >= 3 && !live.size && !chats) await back(ver, 1); } catch { /* таблото го няма */ }
    }, TRY_MS);
  }
  const begin = (j, x) => { live.set(j.task, x); task(j).catch(async e => { log('Задача: ' + e.stack); if (!closing) await post('/agent/event', { task: j.task, run: j.run, type: 'exit', ok: false, why: '', text: cut(e.message, 600), tz }, 14); live.delete(j.task); freed(); }); };
  async function take(r) {
    if (closing) return; if (r.feeds) feeds = r.feeds; if (r.backup) saveBackup(String(r.backup));
    for (const j of r.jobs || []) {
      if (j.type === 'task' && !live.has(j.task)) begin(j, { p: null, stop: false });
      if (j.type === 'stop') { const x = live.get(j.task); if (x && !x.stop) { x.stop = true; if (x.p) kill(x.p); } }
      if (j.type === 'chat') { chats++; chat(j).catch(e => { log('Разговор: ' + e.message); return post('/agent/chat', { job: j.job, ok: false, why: '', text: cut(e.message, 600), tz }); }).finally(() => { chats--; freed(); }); }
      if (j.type === 'probe') await Promise.race([look(true), sleep(20e3)]);
      if (j.type === 'update') await update(String(j.ver || r.ver || '')).catch(e => { log('Обновяването не стана: ' + e.message); return sleep(TRY_MS / 6); });
    }
    if (r.jobs?.length) await sleep(500);
  }
  (async () => {
    try { await sweep(); tidy(); } catch (e) { log('Почистване: ' + e.message); } setInterval(tidy, 864e5).unref(); log(`Jarvis ${ver} е включен: ${cfg.name}, ${cfg.url}`);
    await Promise.race([look(true), sleep(10e3)]);
    for (let fails = 0, off = 0; !closing;) {
      let early = false;
      try {
        look();
        // Щом нещо приключи, пита наново, без да прекъсва старата заявка: ако таблото тъкмо е дало работа по нея, тя не бива да се загуби.
        const next = new Promise(r => { freed = () => { early = true; r(); }; }), p = call(cfg.url, cfg.token, '/agent/poll', { running: [...live.keys()], chats, info: about(), ver, feeds: feeds.map(f => [f.src, Object.keys(f.watch)]) }, 45e3).then(r => { spoke = true; if (fails) log('Връзката се върна.'); fails = off = 0; return take(r); });
        await Promise.race([p, next]); if (early) p.catch(() => {});
      } catch (e) {
        sick = e.status >= 500; if (!fails++) log('Няма връзка с таблото: ' + e.message);
        // Откачен компютър не довършва започнатото: таблото вече го дава на друг, а отговорът оттук няма да се приеме.
        off = e.status === 401 ? off + 1 : 0; if (off > 2) { log('Този компютър е откачен от таблото. Свържи го отново.'); for (const x of live.values()) if (!x.stop) { x.stop = true; if (x.p) kill(x.p); } await sleep(10 * 60e3); }
        await sleep(Math.min(30e3, 1000 * 2 ** Math.min(fails, 5)));
      }
    }
  })();
}
const [, main, cmd, arg] = process.argv;
if (main && realpathSync(main) === realpathSync(ME)) { if (cmd === 'mcp') mcp(arg); else if (cmd === 'hook') await hook(arg); else if (cmd === 'proba') await proba(); else if (cmd === 'vhod') enter(); else if (cmd === 'proekti') { for (const x of scanProjects({ work: home(readOr(join(HOME, 'config.json')).work || join(homedir(), 'Jarvis')) })) process.stdout.write(JSON.stringify(x) + '\n'); } else { await trial(); daemon(); } }
