// Проектите на Семир от Claude, с правилата, паметта и разговорите им.
// Папките идват сами от програмата на всеки компютър. Проектите от claude.ai се внасят от файла с данните му или се пишат на ръка: Claude не ги дава на програми.
// Изчезнала папка само се отбелязва: последното видяно от нея остава тук.
import { id } from './db.mjs';

const J = JSON.parse, line = (s, n = 200) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n), norm = s => line(s).normalize('NFC').toLowerCase();
const int = v => Number.isFinite(Number(v)) && Number(v) > 0 ? Math.round(Number(v)) : 0, list = v => Array.isArray(v) ? v : [];
const FILE = 60e3, FILES = 60, RULES = 40e3;   // знаци на файл, файлове, указания на ръка
const files = l => list(l).slice(0, FILES).map(f => ({ n: line(f?.n, 200), t: String(f?.t ?? '').slice(0, FILE), ...(f?.more || String(f?.t ?? '').length > FILE ? { more: 1 } : {}), ...(f?.imp ? { imp: 1 } : {}) })).filter(f => f.n && f.t.trim());
const words = l => list(l).slice(0, 80).map(x => line(x, 60)).filter(Boolean);
const base = p => p.split(/[\\/]/).filter(Boolean);

export function makeProjects(db, { changed, devices }) {
  const byId = i => db.get('SELECT * FROM projects WHERE id=?', String(i ?? '')) || null;
  const nameOf = dev => devices().find(d => d.id === dev)?.name || '';
  // На екрана отива само кратката част. Правилата се четат, когато проектът се отвори.
  const brief = o => JSON.stringify({ p: o.dirs?.[0] || '', r: list(o.rules).length, m: list(o.memory).length, f: list(o.docs).length, ...(o.err ? { err: o.err } : {}) });
  function put({ src, device = '', key, name, sha = '', at = 0, n = 0, data }) {
    const old = db.get('SELECT id FROM projects WHERE src=? AND device=? AND key=?', src, device, key), x = { name, sha, at, n, data: JSON.stringify(data), info: brief(data), lost: 0, seen: Date.now() };
    if (old) db.update('projects', old.id, x); else db.insert('projects', { id: 'p' + id(5), src, device, key, created: Date.now(), ...x }); return old?.id;
  }

  /* ---------- от компютрите ---------- */
  // Първо идват само отпечатъците. Връща се кои проекти да прати целите.
  function ingest(d, b) {
    if (b.keys && typeof b.keys === 'object') {
      const keys = new Map(Object.entries(b.keys).slice(0, 1000).map(([k, v]) => [k, String(v)])), had = db.all("SELECT id,key,sha,lost FROM projects WHERE device=? AND src<>'claude'", d.id), now = Date.now(); let moved = false;
      db.tx(() => { for (const r of had) { const here = keys.has(r.key); if (here ? r.lost : b.full === true && !r.lost) { db.update('projects', r.id, { lost: here ? 0 : now }); moved = true; } } });
      if (moved) changed(); const sha = new Map(had.map(r => [r.key, r.sha])); return { need: [...keys].filter(([k, v]) => sha.get(k) !== v).map(([k]) => k) };
    }
    const l = list(b.items).slice(0, 300).filter(x => x && typeof x.key === 'string' && x.key && x.key.length <= 1000 && ['own', 'code', 'cowork'].includes(x.kind)); if (!l.length) return {};
    db.tx(() => {
      for (const x of l) put({ src: x.kind, device: d.id, key: x.key, name: line(x.name, 120) || 'Проект', sha: line(x.sha, 64), at: Math.min(int(x.at), Date.now()), n: int(x.n), data: {
        dirs: list(x.dirs).filter(p => typeof p === 'string' && /^(\/|[a-z]:[\\/])./i.test(p)).map(p => p.slice(0, 1000)).slice(0, 10), rules: files(x.rules), memory: files(x.memory), talks: list(x.talks).slice(0, 8).map(t => ({ t: line(t?.t, 120), at: int(t?.at) })).filter(t => t.t),
        skills: words(x.skills), agents: words(x.agents), commands: words(x.commands), conn: words(x.conn), ...(x.err === 'closed' ? { err: 'closed' } : {}) } });
    });
    changed(); return {};
  }

  /* ---------- от claude.ai: файл или на ръка ---------- */
  function save(b) {
    const old = b.id ? byId(b.id) : null; if (b.id && (!old || old.src !== 'claude')) return 'Правилата на този проект се сменят в папката му.';
    const name = line(b.name, 500), rules = String(b.rules ?? '').replace(/\r\n?/g, '\n').trim(); if (!/[\p{L}\p{N}]/u.test(name)) return 'Напиши името на проекта.'; if (name.length > 120) return 'Името е до 120 знака.';
    if (rules.length > RULES) return `Указанията са ${rules.length} знака, а се събират ${RULES}. Съкрати ги малко.`;
    const twin = db.all("SELECT * FROM projects WHERE src='claude'").find(p => p.id !== old?.id && norm(p.name) === norm(name)); if (twin) return `Вече има проект „${twin.name}“ от claude.ai.${twin.gone ? ' Скрит е, върни го от списъка.' : ''}`;
    const o = old ? J(old.data) : {}; put({ src: 'claude', key: old?.key || 'm' + id(6), name, at: Date.now(), data: { ...o, rules: rules ? [{ n: 'Указания', t: rules }] : [] } }); changed(); return '';
  }
  // Един проект от файла с данните. Внесе ли се пак, обновява се същият. Писаният на ръка със същото име става този от файла.
  function bring(b) {
    const key = line(b.key, 80), name = line(b.name, 120), t = String(b.rules ?? '').trim(), about = line(b.about, 2000); if (!key || !name) return 'Това не е проект от claude.ai.';
    const docs = files(b.docs), data = { about, docs, rules: files([{ n: 'Указания', t }]), left: int(b.left) };
    const own = !db.get("SELECT 1 FROM projects WHERE src='claude' AND key=?", key) && db.all("SELECT id,name FROM projects WHERE src='claude' AND key LIKE 'm%'").find(p => norm(p.name) === norm(name)); if (own) db.update('projects', own.id, { key });
    put({ src: 'claude', key, name, at: Math.min(int(b.at), Date.now()), data }); changed(); return '';
  }
  function hide(i, on) { const p = byId(i); if (!p) return 'Няма такъв проект.'; db.update('projects', p.id, { gone: on ? 0 : 1 }); changed(); return ''; }

  /* ---------- имена ---------- */
  // Папки с едно име се различават по най-късия път нагоре, който другите ги няма, а при същия път, по компютъра.
  function named() {
    const l = db.all("SELECT id,src,device,name,at,n,info,lost,gone FROM projects WHERE src<>'own' ORDER BY gone,lost>0,at DESC,name").map(p => ({ ...p, info: J(p.info), label: p.name }));
    const twins = f => { const m = Map.groupBy(l.filter(p => !p.gone), p => norm(p.label)); for (const g of m.values()) if (g.length > 1) for (const p of g) { const x = f(p, g.filter(o => o !== p)); if (x) p.label = `${p.name} (${x})`; } };
    const up = (p, k) => p.src === 'code' ? base(p.info.p).slice(0, -1).slice(-k).join('/') : p.src === 'cowork' ? 'Cowork' : 'claude.ai';
    twins((p, g) => { for (let k = 1, n = base(p.info.p || '').length; k < n; k++) if (g.every(o => norm(up(o, k)) !== norm(up(p, k)))) return up(p, k); return up(p, 1); });
    twins(p => nameOf(p.device)); return l;
  }
  function find(ref) {
    const k = norm(ref); if (!k) return null; const l = named().filter(p => !p.gone), hit = l.filter(p => p.id === String(ref).trim()), a = hit.length ? hit : l.filter(p => norm(p.label) === k), b = a.length ? a : l.filter(p => norm(p.name) === k); return b.length === 1 ? byId(b[0].id) : null;
  }
  // Казал е „проект „X““ с точното име: важи и ако моделът е пропуснал да го отбележи.
  function heard(text) { const s = new Set([...String(text).matchAll(/проект(?:а|ът)?\s+[„"“]([^“”"]{1,160})[“”"]/giu)].map(m => find(m[1])?.id).filter(Boolean)); return s.size === 1 ? [...s][0] : ''; }

  /* ---------- в задачите ---------- */
  const dirs = p => list(J(p.data).dirs);
  // Компютърът, на който е папката. Проект без папка върви навсякъде.
  const home = i => { const p = i && byId(i); return p && p.device && !p.lost && dirs(p).length && devices().some(d => d.id === p.device) ? p.device : ''; };
  const roots = (t, d) => { const own = J(d.roots), p = !t.safe && t.project && home(t.project) === d.id ? byId(t.project) : null; return p ? [...new Set([...own, ...dirs(p)])] : own; };
  // Тези Claude си зарежда сам от папката на проекта. Codex получава всичко като текст.
  const AUTO = /^(CLAUDE\.md|CLAUDE\.local\.md|\.claude\/CLAUDE\.md|\.claude\/rules\/)/;
  function block(t, d) {
    const p = !t.safe && t.project && byId(t.project); if (!p) return ''; const o = J(p.data), here = home(p.id) === d.id, claude = t.provider === 'claude', self = f => claude && here && !f.imp && AUTO.test(f.n);
    let room = 90e3; const put = (l, max = room) => l.map(f => { const n = Math.min(max, room), s = f.t.slice(0, n); room -= s.length; max -= s.length; return s ? `### ${f.n}\n${s}${s.length < f.t.length || f.more ? '\n(съкратено, целият е във файла)' : ''}` : `### ${f.n}\n(не се събра тук${here ? ', прочети го от папката' : ''})`; }).join('\n\n');
    const own = !claude && p.device ? db.get("SELECT data FROM projects WHERE src='own' AND device=?", p.device) : null, r = list(o.rules), rest = r.filter(f => !self(f) && !(claude && f.n === 'AGENTS.md' && r.some(x => x.n === 'CLAUDE.md'))), auto = r.filter(self), mem = list(o.memory).filter(f => f.n === 'MEMORY.md');
    return [`ПРОЕКТЪТ ОТ CLAUDE: ${p.name}`, o.about && `За какво е: ${o.about}`,
      here ? `Папка: ${dirs(p).join('; ')}\nРаботи направо в нея: там са истинските файлове на Семир и там отива готовото. В текущата папка остават само черновите. Първо виж какво вече има.` : dirs(p).length ? `Папката му е на друг компютър${nameOf(p.device) ? ` (${nameOf(p.device)})` : ''} и тук я няма. Ако ти трябват файлове от нея, кажи го с ask.` : '',
      r.length && `Правилата на проекта важат за цялата задача. Противоречат ли на ТВЪРДИ ПРАВИЛА, важат твърдите.${auto.length ? ` Вече са заредени от папката: ${auto.map(f => f.n).join(', ')}.` : ''}`,
      own && list(J(own.data).rules).length && `ОБЩИТЕ ПРАВИЛА НА СЕМИР В CLAUDE\n${put(J(own.data).rules, 20e3)}`, rest.length && `ПРАВИЛА НА ПРОЕКТА\n${put(rest)}`, mem.length && `КАКВО ПОМНИ CLAUDE ЗА ПРОЕКТА\n${put(mem, 15e3)}`, list(o.docs).length && `ФАЙЛОВЕ КЪМ ПРОЕКТА В CLAUDE.AI\n${put(o.docs, 60e3)}`].filter(Boolean).join('\n\n');
  }
  function promptLine() {
    const l = named().filter(p => !p.gone && !p.lost).slice(0, 80);
    return l.length ? `ПРОЕКТИ ОТ CLAUDE (id | име | къде е)\n${l.map(p => `- ${p.id} | ${p.label} | ${p.src === 'claude' ? 'claude.ai, без папка' : nameOf(p.device) || 'откачен компютър'}`).join('\n')}` : '';
  }

  /* ---------- екранът ---------- */
  function one(i) {
    const p = byId(i); if (!p) return null; const o = J(p.data), l = named().find(x => x.id === p.id);
    return { id: p.id, n: p.name, label: l?.label || p.name, src: p.src, d: p.device, at: p.at, c: p.n, lost: p.lost, gone: !!p.gone, seen: p.seen, ...o, tasks: db.all("SELECT id FROM tasks WHERE project=? AND quiet=0 ORDER BY created DESC LIMIT 8", p.id).map(t => t.id) };
  }
  const state = () => ({ list: named().map(p => ({ id: p.id, n: p.label, src: p.src, d: p.device, at: p.at, c: p.n, ...p.info, ...(p.lost ? { lost: p.lost } : {}), ...(p.gone ? { gone: 1 } : {}) })), own: db.all("SELECT id,device,info FROM projects WHERE src='own' AND lost=0").filter(p => nameOf(p.device)).map(p => ({ id: p.id, d: p.device, r: J(p.info).r })) });
  return { ingest, save, bring, hide, find, heard, home, roots, block, promptLine, one, state, named, byId };
}
