// Програмата на Jarvis за всеки компютър. Един файл, без външни пакети.
//   node agent.mjs              върви постоянно и взима задачи от таблото
//   node agent.mjs mcp <файл>   инструментите, които Claude и Codex ползват в задачата
//   node agent.mjs hook <файл>  пазачът: преценява всяко действие преди да се изпълни
import { spawn, spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync, copyFileSync, renameSync, realpathSync, createReadStream, statSync, readdirSync, appendFileSync, chmodSync, constants, openSync, readSync, closeSync } from 'node:fs';
import { join, dirname, resolve, basename, delimiter, sep, isAbsolute } from 'node:path';
import { homedir, platform, release } from 'node:os';
import { randomUUID, createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline';

const ME = fileURLToPath(import.meta.url), WIN = platform() === 'win32';
const HOME = process.env.JARVIS_HOME || join(homedir(), '.jarvis');
const read = f => JSON.parse(readFileSync(f, 'utf8'));
const cut = (s, n) => { s = String(s ?? '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
async function call(url, token, path, body, ms = 40e3, stop = null) {
  const r = await fetch(url + path, { method: 'POST', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' }, body: JSON.stringify(body), signal: stop ? AbortSignal.any([stop, AbortSignal.timeout(ms)]) : AbortSignal.timeout(ms) });
  const o = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(o.error || 'HTTP ' + r.status), { status: r.status }); return o;
}

/* =====================  пазачът  ===================== */
const DELETE = /(^|[\s;&|(`"'{\/])(rm|rmdir|unlink|shred|srm|trash|del|erase|rd|ri|remove-item|clear-content|clear-recyclebin|mkfs\S*|diskpart)(\.exe)?(?=[\s;"'`)]|$)|\s-delete\b|git\s+(\S+\s+)*(clean|reset\s+--hard|push\s.*(--force|-f\b))|os\.(remove|unlink|rmdir|removedirs)|shutil\.rmtree|\.unlink\(|rm(dir)?Sync|unlinkSync|fs\.(promises\.)?(rm|rmdir|unlink)\b|\[System\.IO\.(File|Directory)\]::Delete|\bdd\s+.*of=|(^|[\s;&|])format(\.com)?\s+[a-z]:/i;
const NESTED = /(^|[\s;&|(`"'\/\\])(claude|codex)(\.exe|\.cmd|\.js)?(\s|$)/i;
const OUTWARD = /git\s+(\S+\s+)*push|\b(vercel|netlify|wrangler|firebase|gh|npm|npx|heroku|flyctl|supabase)\b.*(\s--prod\b|\b(deploy|publish|release|create|merge|db\s+push)\b)|\bcurl\b.*(\s-X\s*(POST|PUT|PATCH|DELETE)|--request|\s-d\b|--data|\s-F\b|--form|\s-T\b|--json|--upload)|\bwget\b.*--(post|method|body)|invoke-(webrequest|restmethod)\b.*-(method|body)|\b(irm|iwr)\b.*-(method|body)|requests\.(post|put|patch|delete)|(^|[;&|(]\s*)(sendmail|mail|mailx|mutt|ssh|scp|sftp|ftp)\s|\brsync\b.*\S:|send-mailmessage|smtplib|osascript|\bopen\s+(-\S+\s+)*["']?(mailto|https?):/i;
const BUILTIN = new Set(['Read', 'Glob', 'Grep', 'LS', 'WebSearch', 'WebFetch', 'TodoWrite', 'TodoRead', 'Task', 'Agent', 'Skill', 'ToolSearch', 'BashOutput', 'TaskOutput', 'KillShell', 'TaskStop', 'TaskCreate', 'TaskUpdate', 'TaskList', 'TaskGet', 'ListMcpResourcesTool', 'ReadMcpResourceTool', 'NotebookRead', 'StructuredOutput', 'update_plan', 'view_image', 'image_gen', 'image_generation', 'list_mcp_resources', 'list_mcp_resource_templates', 'read_mcp_resource']);
const READS = /^(get|list|search|read|fetch|show|query|find|describe|check|preview|status|help|guide|view|count|lookup|tabs_context|download|analy[sz]e|insights?|report|diagnose)/;
const no = why => ({ v: 'deny', why }), yes = { v: 'allow' };
const real = p => { p = resolve(p); let tail = ''; while (!existsSync(p) && dirname(p) !== p) { tail = join(basename(p), tail); p = dirname(p); } try { p = realpathSync(p); } catch { /* както е */ } return tail ? join(p, tail) : p; };
const norm = p => (WIN || platform() === 'darwin') ? p.toLowerCase() : p;
const inside = (p, root) => { const a = norm(real(p)), b = norm(real(root)); return a === b || a.startsWith(b.endsWith(sep) ? b : b + sep); };
const home = p => String(p).replace(/^~(?=[\\/]|$)/, homedir());

// Задача, в която има текст от външни хора: чете и подготвя, но няма път навън, по който нещо да изтече.
const SAFE = new Set(['Read', 'Glob', 'Grep', 'LS', 'TodoWrite', 'TodoRead', 'ToolSearch', 'StructuredOutput', 'Write', 'Edit', 'MultiEdit', 'TaskCreate', 'TaskUpdate', 'TaskList', 'TaskGet']);
const CHATS = /group\.net\.whatsapp|chatstorage\.sqlite|wpndatabase|viberpc|viber\.db/i;
export function classify(tool, input, ctx) {
  input ??= {};
  if (!/^mcp__jarvis__/.test(tool)) {
    if (CHATS.test(JSON.stringify(input)) && !['Write', 'Edit'].includes(tool)) return no('Чатовете се четат само от Jarvis и само тези, които Семир е избрал.');
    if (ctx.safe && !SAFE.has(tool)) {
      if (!/^mcp__/.test(tool)) return no('В тази задача има чужд текст, затова командите и интернетът са изключени.');
      if (/https?:|www\./i.test(JSON.stringify(input)) || /chrome|browser|playwright|fetch|http/i.test(tool)) return no('В тази задача не се отварят адреси.');
      const r = classify(tool, input, { ...ctx, safe: false }); if (r.v !== 'allow') return r;
      const w = tool.split('__').slice(2).join('_').replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase().split(/[_-]+/);
      return w.slice(0, 3).some(x => READS.test(x)) && !w.some(x => /^(create|update|write|insert|append|copy|share|draft)$/.test(x)) ? r : { v: 'ask', kind: 'send', title: `${tool.split('__')[1].replace(/_/g, ' ')}: промяна в задача с чужд текст` };
    }
  }
  const secret = [HOME, join(homedir(), '.claude', '.credentials.json'), join(homedir(), '.codex', 'auth.json'), join(homedir(), '.ssh')];
  const abs = p => { p = home(p); return isAbsolute(p) ? p : join(ctx.cwd, p); };
  if (/^mcp__jarvis__/.test(tool)) return yes;
  if (tool === 'apply_patch') {
    const patch = String(input.command ?? input.patch ?? input.input ?? '');
    if (/^\*\*\* Delete File:/m.test(patch)) return no('Нищо не се трие. Премести файла в „Архив“.');
    const paths = [...patch.matchAll(/^\*\*\* (?:Add File|Update File|Move to): (.+)$/gm)].map(m => m[1].trim());
    return paths.every(p => ctx.roots.some(r => inside(abs(p), r))) ? { ...yes, saves: paths.map(abs) } : no('Пиши само в папката на задачата.');
  }
  if (['Write', 'Edit', 'MultiEdit', 'NotebookEdit'].includes(tool)) {
    const p = abs(input.file_path || input.notebook_path || '');
    if (secret.some(s => inside(p, s)) || /[\\/]\.(claude|codex|git)[\\/]/.test(p)) return no('Тази папка не се пипа.');
    return ctx.roots.some(r => inside(p, r)) ? { ...yes, saves: [p] } : no(`Пиши само в папката на задачата (${ctx.cwd})${ctx.roots.length > 1 ? ' или в ' + ctx.roots.slice(1).join(', ') : ''}.`);
  }
  if (['Bash', 'PowerShell', 'shell', 'exec_command', 'unified_exec', 'Monitor'].includes(tool)) {
    const c = Array.isArray(input.command) ? input.command.join(' ') : String(input.command ?? input.cmd ?? '');
    if (!c) return no('Празна команда.');
    if (/\.jarvis\b|\.credentials\.json|\.codex[\\/]auth|[\\/]\.ssh\b|JARVIS_HOME|find-generic-password|jarvis\.db/i.test(c) || c.includes(HOME)) return no('Тази папка не се пипа.');
    if (DELETE.test(c)) return no('Нищо не се трие. Премести старото в папка „Архив“.');
    if (NESTED.test(c)) return no('Не пускай друг агент от командния ред. Ползвай delegate.');
    if (OUTWARD.test(c)) return { v: 'ask', kind: /push|deploy|publish|--prod|release|merge/i.test(c) ? 'publish' : 'send', title: 'Команда, която праща нещо навън' };
    return yes;
  }
  if (/^mcp__/.test(tool)) {
    const [, server, ...rest] = tool.split('__'), full = rest.join('__').replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase(), s = server.toLowerCase();
    if (/chrome|browser|playwright|puppeteer|computer/.test(s)) {
      if (!ctx.browser) return no('Браузърът е изключен за този компютър. Семир го пуска от Още, Компютри.');
      return /javascript|evaluate|run_code/.test(full) ? no('Скриптове в страницата не са позволени.') : yes;
    }
    // Имената са от вида facebook_get_ads, ads_get_x, get_x: гледаме първия познат глагол.
    const words = full.split(/[_-]+/), verb = words.findIndex(w => /^(delete|trash|remove|purge|erase|destroy)$/.test(w));
    if (verb >= 0) return no('Нищо не се трие. Премести старото в „Архив“.');
    const acts = words.some(w => /^(create|update|edit|set|send|reply|forward|publish|activate|boost|post|apply|pay|buy|purchase|charge|refund|generate|execute|run|write|add|upload|share|invite|cancel|pause|enable|disable|toggle|deploy|merge|approve|submit|control|move|water|call|launch|insert|modify|change|duplicate|copy|replace|rename|import|start|stop|resume|schedule|subscribe|unsubscribe|register|grant|revoke|reset|restore|archive|confirm|connect|disconnect)$/.test(w));
    if (!acts && (READS.test(full) || words.slice(0, 3).some(w => READS.test(w)))) return yes;
    if (/drive|docs|sheets|slides|workspace/.test(s) && !/share|permission/.test(full)) return yes;   // командният център
    if (/create_draft|update_draft/.test(full)) return yes;
    const kind = /budget|bid|spend/.test(full + JSON.stringify(input).slice(0, 4000).toLowerCase()) ? 'budget' : /pay|buy|purchase|charge|generate|refund|invoice|subscri/.test(full) ? 'paid' : /send|reply|forward|message|mail|sms|call|invite|share/.test(full) ? 'send' : 'publish';
    return { v: 'ask', kind, title: `${server.replace(/_/g, ' ')}: ${rest.join(' ').replace(/_/g, ' ')}` };
  }
  if (BUILTIN.has(tool)) {
    const p = input.file_path || input.path;
    return p && secret.some(s => inside(abs(p), s)) ? no('Тази папка не се пипа.') : yes;
  }
  return no('Този инструмент не е позволен в задачите на Jarvis.');
}
async function hook(file) {
  let out; file ||= process.env.JARVIS_CTX;
  try {
    writeFileSync(file + '.pazach', '');   // знак, че пазачът наистина е извикан
    let s = ''; for await (const c of process.stdin) s += c; const e = JSON.parse(s), ctx = read(file), r = classify(e.tool_name, e.tool_input, ctx);
    if (r.v === 'ask') { const g = await call(ctx.url, ctx.run, '/run/guard', { tool: e.tool_name, input: e.tool_input, kind: r.kind, title: r.title }, 15e3); out = g.ok ? yes : no(g.why); }
    else out = r;
    // Преди промяна на файл извън папката на задачата се пази копие.
    for (const p of r.v === 'allow' && r.saves || []) if (existsSync(p) && !inside(p, ctx.cwd)) { const d = join(HOME, 'arhiv', new Date().toISOString().slice(0, 10)); mkdirSync(d, { recursive: true }); copyFileSync(p, join(d, `${Date.now()}-${basename(p)}`)); }
  } catch (e) { out = no('Пазачът не можа да провери действието: ' + e.message); }
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: out.v, ...(out.why ? { permissionDecisionReason: out.why } : {}) } }));
}

/* =====================  инструментите в задачата (MCP)  ===================== */
const str = d => ({ type: 'string', description: d }), files = { type: 'array', items: { type: 'string' }, description: 'Пътища до файлове, които Семир да види (снимки, видео, html, pdf, текст)' };
const TOOLS = [
  ['plan', 'Записва плана на задачата: 3 до 7 кратки стъпки на български. Извикай го първо. Може да се промени по-късно, готовите стъпки със същото име се пазят.', { steps: { type: 'array', items: { type: 'string' } } }, ['steps']],
  ['step', 'Отбелязва начало или край на стъпка от плана.', { number: { type: 'integer', description: 'Номер на стъпката, от 1' }, state: { type: 'string', enum: ['start', 'done'] }, note: str('Какво правиш в момента, с едно изречение') }, ['number', 'state']],
  ['ask', 'Показва нещо на Семир за решение. След него приключи хода си.', { kind: { type: 'string', enum: ['hypothesis', 'creative', 'offer', 'copy', 'design', 'email', 'reply', 'plan', 'other'] }, title: str('Въпросът, с едно изречение'), body: str('Самият материал: текстът, планът, офертата'), options: { type: 'array', description: 'Ако трябва да избере: 2 до 6 варианта', items: { type: 'object', properties: { title: str('Име'), detail: str('Обяснение') }, required: ['title'] } }, files }, ['kind', 'title']],
  ['finish', 'Приключва задачата, когато всички стъпки са готови.', { summary: str('Резултатът, с няколко изречения: какво е готово, къде е и какво остава'), files }, ['summary']],
  ['remember', 'Записва траен факт в общата памет за всички агенти.', { text: str('Фактът, с едно изречение'), about_client: { type: 'boolean', description: 'true, ако важи само за клиента на задачата' } }, ['text']],
  ['recall', 'Търси в общата памет и в предишни свършени задачи.', { query: str('Какво търсиш') }, ['query']],
  ['delegate', 'Възлага отделна задача на друг бот.', { bot: str('Идентификатор: crea, copy, meta, land, strat, event, rev, skool, rodop, tudas или друг бот. При грешно име ще получиш целия списък'), title: str('Име на задачата'), brief: str('Пълен бриф') }, ['bot', 'title', 'brief']],
].map(([name, description, properties, required]) => ({ name, description, inputSchema: { type: 'object', properties, required } }));
function mcp(file) {
  const ctx = read(file), out = o => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...o }) + '\n');
  async function upload(list) {
    const ids = [], bad = [];
    for (const f of (Array.isArray(list) ? list : []).slice(0, 12)) try {
      const p = isAbsolute(home(f)) ? home(f) : join(ctx.cwd, f);
      if (!ctx.roots.some(r => inside(p, r)) || inside(p, HOME)) throw new Error('извън папката на задачата');
      const n = statSync(p).size; if (n > 60e6) throw new Error('над 60 MB');
      const r = await fetch(`${ctx.url}/run/file?name=${encodeURIComponent(basename(p))}`, { method: 'POST', headers: { authorization: 'Bearer ' + ctx.run, 'content-length': String(n) }, body: createReadStream(p), duplex: 'half' });
      const o = await r.json(); if (!r.ok) throw new Error(o.error); ids.push(o.id);
    } catch (e) { bad.push(`${f}: ${e.message}`); }
    return { ids, bad };
  }
  createInterface({ input: process.stdin }).on('line', async l => {
    let m; try { m = JSON.parse(l); } catch { return; } if (m.id === undefined) return;
    if (m.method === 'initialize') return out({ id: m.id, result: { protocolVersion: m.params?.protocolVersion || '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'jarvis', version: '1.0.0' } } });
    if (m.method === 'tools/list') return out({ id: m.id, result: { tools: TOOLS } });
    if (m.method === 'ping') return out({ id: m.id, result: {} });
    if (m.method !== 'tools/call') return out({ id: m.id, error: { code: -32601, message: 'Няма такъв метод' } });
    try {
      const args = { ...m.params.arguments }; let bad = [];
      if (args.files?.length) { const u = await upload(args.files); args.files = u.ids; bad = u.bad; }
      if (bad.length) return out({ id: m.id, result: { isError: true, content: [{ type: 'text', text: 'Нищо не е записано. Тези файлове не можаха да се качат, оправи ги и извикай пак:\n' + bad.join('\n') }] } });
      const r = await call(ctx.url, ctx.run, '/run/tool', { name: m.params.name, args }); out({ id: m.id, result: { content: [{ type: 'text', text: r.text }] } });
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

/* =====================  постоянната програма  ===================== */
function findBin(name) {
  const dirs = (process.env.PATH || '').split(delimiter);
  for (const d of dirs) for (const ext of WIN ? ['.exe', '.cmd'] : ['']) {
    const f = join(d, name + ext); if (!existsSync(f)) continue;
    if (ext !== '.cmd') return [f];
    // npm слага .cmd обвивка, която не може да се пусне без shell. Намираме истинската програма зад нея.
    const t = name === 'claude' ? join(d, 'node_modules', '@anthropic-ai', 'claude-code', 'bin', 'claude.exe') : join(d, 'node_modules', '@openai', 'codex', 'bin', 'codex.js');
    if (existsSync(t)) return t.endsWith('.js') ? [process.execPath, t] : [t];
  }
  return null;
}
function daemon() {
  const cfgFile = join(HOME, 'config.json'), cfg = read(cfgFile), work = home(cfg.work || join(homedir(), 'Jarvis'));
  const extra = WIN ? [join(homedir(), '.local', 'bin'), join(process.env.APPDATA || '', 'npm')] : [join(homedir(), '.local/bin'), '/opt/homebrew/bin', '/usr/local/bin', '/usr/bin', '/bin'];
  process.env.PATH = [...new Set([...(cfg.path || '').split(delimiter), ...(process.env.PATH || '').split(delimiter), ...extra])].filter(Boolean).join(delimiter);
  mkdirSync(join(HOME, 'runs'), { recursive: true }); mkdirSync(work, { recursive: true });
  const ver = createHash('sha256').update(readFileSync(ME)).digest('hex').slice(0, 16), LOG = join(HOME, 'jarvis.log');
  if (existsSync(LOG) && statSync(LOG).size > 5e6) renameSync(LOG, LOG + '.old');
  const log = s => { const l = `${new Date().toISOString()} ${s}\n`; process.stdout.write(l); try { appendFileSync(LOG, l); } catch { /* пълен диск */ } };
  const live = new Map(); let chats = 0, again = null, info = {}, infoAt = 0, failN = 0;
  const freed = () => again?.abort();   // щом нещо приключи, пита веднага за следващото, вместо да чака края на заявката
  const cleanEnv = { ...process.env }; for (const k of Object.keys(cleanEnv)) if (/^(CLAUDECODE|CLAUDE_CODE_(ENTRYPOINT|SESSION_ID|SSE_PORT|CHILD_SESSION))$/.test(k)) delete cleanEnv[k];
  const post = async (path, b) => { for (let i = 0; i < 6; i++) try { return await call(cfg.url, cfg.token, path, b); } catch (e) { if (e.status && e.status < 500) return log(`${path}: ${e.message}`); await new Promise(r => setTimeout(r, 2000 * 2 ** i)); } log(`${path}: не успях да пратя`); };
  function probe() {
    if (Date.now() - infoAt < 10 * 60e3) return; infoAt = Date.now();
    const v = n => { const b = findBin(n); if (!b) return ''; const r = spawnSync(b[0], [...b.slice(1), '--version'], { encoding: 'utf8', timeout: 20e3, windowsHide: true, env: cleanEnv }); return r.status === 0 ? cut(r.stdout, 30) || 'да' : ''; };
    info = { claude: v('claude'), codex: v('codex'), os: `${platform()} ${release()}` };
  }
  function kill(p) {
    if (WIN) return spawnSync('taskkill', ['/PID', String(p.pid), '/T', '/F'], { windowsHide: true });
    try { process.kill(-p.pid, 'SIGTERM'); } catch { /* вече е спрял */ } setTimeout(() => { try { process.kill(-p.pid, 'SIGKILL'); } catch { /* вече е спрял */ } }, 5000);
  }
  // Пуска програма, подава текста през stdin и връща редовете на изхода един по един.
  function run(bin, args, { cwd, input, line, ms, env = cleanEnv }) {
    return new Promise(done => {
      const p = spawn(bin[0], [...bin.slice(1), ...args], { cwd, env, detached: !WIN, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] }); let err = '', out = '', late = false;
      const t = ms && setTimeout(() => { late = true; kill(p); }, ms);
      p.stdin.on('error', () => {}); p.stdin.end(input);
      createInterface({ input: p.stdout }).on('line', l => { if (line) line(l); else out += l + '\n'; }); p.stderr.on('data', d => { err = (err + d).slice(-4000); });
      p.on('error', e => { clearTimeout(t); done({ code: 1, err: e.message, out }); }); p.on('close', code => { clearTimeout(t); done({ code: late ? 1 : code, err: late ? 'Отне твърде дълго.' : err, out }); });
      if (line) line.p = p;
    });
  }
  // Ако програмата е била прекъсната насила, старата работа може още да върви. Спира се, за да не се върши два пъти.
  function sweep() {
    for (const x of readdirSync(join(HOME, 'runs')).filter(x => x.endsWith('.pid'))) {
      const file = join(HOME, 'runs', x), pid = Number(readFileSync(file, 'utf8')), id = x.replace(/\.json\.pid$/, '');
      if (pid > 1) {
        const q = WIN ? spawnSync('powershell', ['-NoProfile', '-Command', `(Get-CimInstance Win32_Process -Filter "ProcessId=${pid}").CommandLine`], { encoding: 'utf8', windowsHide: true, timeout: 20e3 }) : spawnSync('ps', ['-ww', '-o', 'command=', '-p', String(pid)], { encoding: 'utf8' });
        if (String(q.stdout).includes(id)) { log(`Спирам останала работа по ${id}`); kill({ pid }); }   // само ако наистина е нашата задача
      }
      rmSync(file, { force: true });
    }
  }
  const why = s => /usage limit|rate.?limit|hit your .*limit|limit reached|out of .*(usage|credits)|too many requests|quota/i.test(s) ? 'limit' : /not logged in|\/login|log ?in again|unauthori[sz]ed|\b401\b|authentication|invalid api key|oauth/i.test(s) ? 'login' : '';
  const toml = v => JSON.stringify(v);

  async function task(j) {
    const old = existsSync(join(HOME, 'runs', j.task + '.json')) ? read(join(HOME, 'runs', j.task + '.json')) : null;
    const slug = j.title.replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 50).trim(), cwd = old?.cwd && existsSync(old.cwd) ? old.cwd : join(work, `${new Date().toISOString().slice(0, 10)} ${slug || 'Задача'} ${j.task.replace(/[^\w]/g, '').slice(0, 5)}`);
    mkdirSync(cwd, { recursive: true });
    const roots = [cwd, ...j.roots.map(home).filter(existsSync)], f = join(HOME, 'runs', j.task + '.json');
    writeFileSync(f, JSON.stringify({ url: cfg.url, run: j.run, cwd, roots, browser: j.browser, safe: !!j.safe }), { mode: 0o600 });
    const send = e => post('/agent/event', { task: j.task, run: j.run, ...e }), res = { ok: false, text: '', tokens: 0 }; let lastLog = 0;
    const tell = s => { if (Date.now() - lastLog > 1500 && s) { lastLog = Date.now(); send({ type: 'log', text: cut(s, 300) }); } };
    let args, bin, input = j.prompt, line; const env = { ...cleanEnv };
    if (j.provider === 'claude') {
      const sys = join(HOME, 'runs', j.task + '.md'), set = join(HOME, 'runs', j.task + '.settings.json'), mc = join(HOME, 'runs', j.task + '.mcp.json'), sid = j.session || randomUUID();
      writeFileSync(sys, j.system, { mode: 0o600 });
      writeFileSync(set, JSON.stringify({ hooks: { PreToolUse: [{ matcher: '*', hooks: [{ type: 'command', command: process.execPath, args: [ME, 'hook', f], timeout: 30, onFailure: 'block' }] }] } }), { mode: 0o600 });
      writeFileSync(mc, JSON.stringify({ mcpServers: { jarvis: { command: process.execPath, args: [ME, 'mcp', f] } } }), { mode: 0o600 });
      bin = findBin('claude');
      args = ['-p', '--output-format', 'stream-json', '--verbose', '--permission-mode', 'dontAsk', '--settings', set, '--mcp-config', mc, '--append-system-prompt-file', sys, j.session ? '--resume' : '--session-id', sid, ...(j.model ? ['--model', j.model] : []), ...(j.browser ? ['--chrome'] : ['--no-chrome']), ...(roots.length > 1 ? ['--add-dir', ...roots.slice(1)] : [])];
      line = l => {
        let e; try { e = JSON.parse(l); } catch { return; }
        if (e.type === 'system' && e.subtype === 'init') send({ type: 'session', session: e.session_id });
        if (e.type === 'assistant') for (const c of e.message?.content || []) if (c.type === 'tool_use' && !/^mcp__jarvis/.test(c.name)) tell(describe(c.name, c.input));
        if (e.type === 'result') { res.ok = !e.is_error; res.text = String(e.result || e.errors?.join(' ') || e.subtype || ''); const u = e.usage || {}; res.tokens = (u.input_tokens || 0) + (u.output_tokens || 0) + (u.cache_creation_input_tokens || 0); }
      };
    } else {
      bin = findBin('codex');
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
      line = l => {
        let e; try { e = JSON.parse(l); } catch { return; }
        if (e.type === 'thread.started') send({ type: 'session', session: e.thread_id });
        if (e.type === 'item.started' && e.item?.type === 'command_execution') tell(describe('Bash', { command: e.item.command }));
        // Ако Codex по някаква причина не вика пазача, работата спира веднага.
        if (e.type === 'item.completed' && /command_execution|mcp_tool_call|file_change/.test(e.item?.type) && !existsSync(f + '.pazach') && !res.stop) { res.stop = 'Пазачът на Codex не тръгна на този компютър, затова спрях задачата. Обнови Codex или я дай на Claude.'; kill(line.p); }
        if (e.type === 'item.completed' && e.item?.type === 'agent_message') res.text = e.item.text;
        if (e.type === 'turn.completed') { res.ok = true; const u = e.usage || {}; res.tokens = Math.max(0, (u.input_tokens || 0) - (u.cached_input_tokens || 0)) + (u.output_tokens || 0); }
        if (e.type === 'turn.failed' || e.type === 'error') { res.ok = false; res.text = e.error?.message || e.message || 'Грешка в Codex'; }
      };
    }
    if (!bin) { live.delete(j.task); return send({ type: 'exit', ok: false, text: 'Програмата не е намерена.' }); }
    log(`Задача ${j.task} (${j.provider}) започва`);
    const pr = run(bin, args, { cwd, input, line, env }); live.set(j.task, line.p); if (line.p.pid) writeFileSync(f + '.pid', String(line.p.pid)); const r = await pr; rmSync(f + '.pid', { force: true });
    if (r.code !== 0) { res.ok = false; res.text ||= cut(r.err, 400); }
    if (res.stop) { res.ok = false; res.text = res.stop; }
    const bad = res.ok ? '' : res.stop ? 'guard' : why(res.text + ' ' + r.err);
    log(`Задача ${j.task}: ${res.ok ? 'край на хода' : 'грешка: ' + cut(res.text || r.err, 300)}`);
    await send({ type: 'exit', ok: res.ok, why: bad, text: cut(res.text, 600), tokens: res.tokens }); live.delete(j.task); freed();
  }
  function describe(n, i = {}) {
    if (n === 'Read') return `Чете ${basename(i.file_path || '')}`; if (['Write', 'Edit'].includes(n)) return `Пише ${basename(i.file_path || '')}`;
    if (/^(Bash|PowerShell)$/.test(n)) return i.description || 'Изпълнява команда'; if (n === 'WebSearch') return `Търси „${i.query}“`; if (n === 'WebFetch') return `Отваря ${String(i.url || '').split('/')[2] || 'страница'}`;
    if (/^mcp__/.test(n)) { const [, s, t = ''] = n.split('__'); return `${s.replace(/_/g, ' ')}: ${t.replace(/_/g, ' ')}`; } return '';
  }
  async function chat(j) {
    const dir = join(HOME, 'chat'); mkdirSync(dir, { recursive: true }); let ok = false, data = '';
    if (j.provider === 'claude') {
      const sys = join(dir, 'system.md'); writeFileSync(sys, j.system, { mode: 0o600 });
      const r = await run(findBin('claude') || ['claude'], ['-p', '--output-format', 'json', '--no-session-persistence', '--strict-mcp-config', '--setting-sources', '', '--tools', '', '--no-chrome', '--system-prompt-file', sys, '--json-schema', JSON.stringify(j.schema), '--model', j.model], { cwd: dir, input: j.prompt, ms: 120e3 });
      try { const o = JSON.parse(r.out); ok = !o.is_error && !!(o.structured_output || o.result); data = o.structured_output || String(o.result).replace(/^```(json)?|```$/g, '').trim(); if (!ok) log('Разговор: ' + cut(o.result, 300)); } catch { log('Разговор: ' + cut(r.err || r.out, 300)); }
    } else {
      const sch = join(dir, 'schema.json'), out = join(dir, 'out.json'); writeFileSync(sch, JSON.stringify(j.schema)); rmSync(out, { force: true });
      const r = await run(findBin('codex') || ['codex'], ['exec', '--ephemeral', '--skip-git-repo-check', '--ignore-user-config', '-s', 'read-only', ...['apps', 'browser_use', 'browser_use_external', 'computer_use'].flatMap(x => ['--disable', x]), '--output-schema', sch, '-o', out, '-'], { cwd: dir, input: `${j.system}\n\n---\n\n${j.prompt}`, ms: 120e3 });
      if (existsSync(out)) { data = readFileSync(out, 'utf8'); ok = r.code === 0 && !!data; } if (!ok) log('Разговор: ' + cut(r.err, 300));
    }
    await post('/agent/chat', { job: j.job, ok, data });
  }
  async function update() {
    const r = await fetch(cfg.url + '/agent/agent.mjs'); if (!r.ok) return; const b = Buffer.from(await r.arrayBuffer());
    const tmp = ME + '.new'; writeFileSync(tmp, b); if (spawnSync(process.execPath, ['--check', '--input-type=module'], { input: b, windowsHide: true }).status !== 0) return log('Новата версия е повредена, оставам на старата.');
    copyFileSync(ME, ME + '.old'); renameSync(tmp, ME); log('Обнових се и се рестартирам.'); process.exit(0);   // системата ме пуска отново
  }
  async function saveBackup(day) {
    if (!/^\d{4}-\d\d-\d\d$/.test(day)) return; const d = join(HOME, 'backups'), f = join(d, `jarvis-${day}.db`); if (existsSync(f)) return; mkdirSync(d, { recursive: true });
    const r = await fetch(cfg.url + '/agent/backup', { headers: { authorization: 'Bearer ' + cfg.token } }); if (!r.ok) return; writeFileSync(f, Buffer.from(await r.arrayBuffer()), { mode: 0o600 });
    for (const o of readdirSync(d).filter(x => /^jarvis-.*\.db$/.test(x)).sort().slice(0, -14)) rmSync(join(d, o)); log('Нощното копие е запазено тук.');
  }
  for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { for (const p of live.values()) if (p?.pid) kill(p); process.exit(0); });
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
  if (platform() === 'darwin') spawn('/usr/bin/caffeinate', ['-s', '-w', String(process.pid)], { stdio: 'ignore' }).on('error', () => {});   // докато Mac-ът е на ток, не заспива
  process.on('unhandledRejection', e => log('Грешка: ' + (e?.stack || e)));
  (async () => {
    sweep(); log(`Jarvis ${ver} е включен: ${cfg.name}, ${cfg.url}`);
    for (;;) try {
      probe();
      again = new AbortController();
      const r = await call(cfg.url, cfg.token, '/agent/poll', { running: [...live.keys()], chats, info, ver, feeds: feeds.map(f => [f.src, Object.keys(f.watch)]) }, 45e3, again.signal); if (failN) log('Връзката се върна.'); failN = 0;
      for (const j of r.jobs) {
        if (j.type === 'task' && !live.has(j.task)) { live.set(j.task, null); task(j).catch(e => { log('Задача: ' + e.stack); live.delete(j.task); freed(); post('/agent/event', { task: j.task, run: j.run, type: 'exit', ok: false, text: e.message }); }); }
        if (j.type === 'stop' && live.get(j.task)) kill(live.get(j.task));
        if (j.type === 'chat') { chats++; chat(j).catch(e => { log('Разговор: ' + e.message); return post('/agent/chat', { job: j.job, ok: false }); }).finally(() => { chats--; freed(); }); }
        if (j.type === 'update') await update();
      }
      if (r.feeds) feeds = r.feeds;
      if (r.jobs.length) await new Promise(r => setTimeout(r, 500));
      if (r.backup) await saveBackup(r.backup).catch(e => log('Копие: ' + e.message));
    } catch (e) {
      if (again.signal.aborted) continue;
      if (!failN++) log('Няма връзка с таблото: ' + e.message);
      if (e.status === 401 && failN > 3) { log('Този компютър е откачен от таблото. Свържи го отново.'); await new Promise(r => setTimeout(r, 10 * 60e3)); }
      await new Promise(r => setTimeout(r, Math.min(30e3, 1000 * 2 ** Math.min(failN, 5))));
    }
  })();
}
const [, main, cmd, arg] = process.argv;
if (main && realpathSync(main) === realpathSync(ME)) { if (cmd === 'mcp') mcp(arg); else if (cmd === 'hook') await hook(arg); else daemon(); }
