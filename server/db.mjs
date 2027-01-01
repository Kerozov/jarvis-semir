// База данни: един SQLite файл, вграден в Node. Без външни пакети.
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { BOTS, ROUTES, MEMORY, WEEK } from './seed.mjs';

export const id = (n = 9) => randomBytes(n).toString('base64url');

export function openDb(dir) {
  mkdirSync(join(dir, 'files'), { recursive: true });
  mkdirSync(join(dir, 'backups'), { recursive: true });
  const raw = new DatabaseSync(join(dir, 'jarvis.db'));
  raw.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=4000;
  CREATE TABLE IF NOT EXISTS settings(k TEXT PRIMARY KEY, v TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY, exp INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS devices(id TEXT PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL, token TEXT NOT NULL,
    seen INTEGER DEFAULT 0, info TEXT DEFAULT '{}', slots INTEGER DEFAULT 1, browser INTEGER DEFAULT 0, roots TEXT DEFAULT '[]', gone INTEGER DEFAULT 0);
  CREATE TABLE IF NOT EXISTS bots(id TEXT PRIMARY KEY, n TEXT NOT NULL, d TEXT NOT NULL, provider TEXT, tier TEXT, kind TEXT, grp TEXT, instr TEXT DEFAULT '', mgr TEXT, pos INTEGER);
  CREATE TABLE IF NOT EXISTS managers(id TEXT PRIMARY KEY, n TEXT NOT NULL, instr TEXT DEFAULT '', file TEXT DEFAULT '', gone INTEGER DEFAULT 0);
  CREATE TABLE IF NOT EXISTS tasks(id TEXT PRIMARY KEY, title TEXT NOT NULL, brief TEXT NOT NULL, client TEXT DEFAULT '', bot TEXT, device TEXT, pinned INTEGER DEFAULT 0,
    provider TEXT, tier TEXT, status TEXT NOT NULL, steps TEXT DEFAULT '[]', last TEXT DEFAULT '', summary TEXT DEFAULT '', session TEXT DEFAULT '', resume TEXT DEFAULT '',
    run TEXT DEFAULT '', stop_after INTEGER DEFAULT 0, not_before INTEGER DEFAULT 0, tries INTEGER DEFAULT 0, nudged INTEGER DEFAULT 0, sent INTEGER DEFAULT 0,
    signal INTEGER DEFAULT 0, by TEXT DEFAULT 'Семир', parent TEXT, created INTEGER, finished INTEGER, tokens INTEGER DEFAULT 0);
  CREATE INDEX IF NOT EXISTS tasks_status ON tasks(status, device);
  CREATE TABLE IF NOT EXISTS approvals(id TEXT PRIMARY KEY, task TEXT NOT NULL REFERENCES tasks(id), kind TEXT NOT NULL, title TEXT NOT NULL, body TEXT DEFAULT '', options TEXT DEFAULT '[]',
    files TEXT DEFAULT '[]', tool TEXT, hash TEXT, status TEXT NOT NULL, answer TEXT DEFAULT '', later INTEGER DEFAULT 0, used INTEGER DEFAULT 0, told INTEGER DEFAULT 0, created INTEGER, decided INTEGER);
  CREATE TABLE IF NOT EXISTS messages(id INTEGER PRIMARY KEY AUTOINCREMENT, who TEXT NOT NULL, text TEXT NOT NULL, kind TEXT DEFAULT '', data TEXT DEFAULT '{}', at INTEGER);
  CREATE TABLE IF NOT EXISTS rules(id TEXT PRIMARY KEY, type TEXT NOT NULL, text TEXT NOT NULL, kind TEXT DEFAULT '', client TEXT DEFAULT '', on_ INTEGER DEFAULT 1);
  CREATE TABLE IF NOT EXISTS memory(id TEXT PRIMARY KEY, text TEXT NOT NULL, client TEXT DEFAULT '', source TEXT DEFAULT '', archived INTEGER DEFAULT 0, at INTEGER);
  CREATE TABLE IF NOT EXISTS schedules(id TEXT PRIMARY KEY, day INTEGER, time TEXT, title TEXT, brief TEXT, bot TEXT, client TEXT DEFAULT '', on_ INTEGER DEFAULT 0, last TEXT DEFAULT '', gone INTEGER DEFAULT 0);
  CREATE TABLE IF NOT EXISTS files(id TEXT PRIMARY KEY, task TEXT, name TEXT, mime TEXT, size INTEGER, at INTEGER);
  CREATE TABLE IF NOT EXISTS usage(day TEXT, provider TEXT, tier TEXT, tokens INTEGER, runs INTEGER, PRIMARY KEY(day, provider, tier));
  CREATE TABLE IF NOT EXISTS log(id INTEGER PRIMARY KEY AUTOINCREMENT, task TEXT, text TEXT, at INTEGER);
  CREATE INDEX IF NOT EXISTS log_task ON log(task, id);
  CREATE TABLE IF NOT EXISTS chats(id TEXT PRIMARY KEY, src TEXT NOT NULL, ext TEXT NOT NULL, name TEXT, phone TEXT DEFAULT '', grp INTEGER DEFAULT 0, client TEXT DEFAULT '', watch INTEGER DEFAULT 0, watched INTEGER DEFAULT 0,
    recent INTEGER DEFAULT 0, last_in INTEGER DEFAULT 0, last_out INTEGER DEFAULT 0, since INTEGER DEFAULT 0, done INTEGER DEFAULT 0, UNIQUE(src, ext));
  CREATE TABLE IF NOT EXISTS chat_msgs(chat TEXT, ext TEXT, out INTEGER, who TEXT, text TEXT, at INTEGER, PRIMARY KEY(chat, ext));
  CREATE INDEX IF NOT EXISTS chat_msgs_at ON chat_msgs(chat, at);
  CREATE TABLE IF NOT EXISTS autos(id TEXT PRIMARY KEY, name TEXT NOT NULL, trig TEXT NOT NULL, act TEXT NOT NULL, on_ INTEGER DEFAULT 1, on_at INTEGER DEFAULT 0, last INTEGER DEFAULT 0, runs INTEGER DEFAULT 0, created INTEGER, gone INTEGER DEFAULT 0);
  CREATE TABLE IF NOT EXISTS auto_runs(auto TEXT, key TEXT, at INTEGER, task TEXT DEFAULT '', PRIMARY KEY(auto, key));`);
  // Колони, добавени след версия 1: старата база се допълва, без да се губи нищо.
  const add = (table, list) => { const cols = new Set(raw.prepare(`PRAGMA table_info(${table})`).all().map(c => c.name)); for (const [c, t] of list) if (!cols.has(c)) raw.exec(`ALTER TABLE ${table} ADD COLUMN ${c} ${t}`); };
  add('tasks', [['chat', "TEXT DEFAULT ''"], ['safe', 'INTEGER DEFAULT 0'], ['depth', 'INTEGER DEFAULT 0'], ['auto', "TEXT DEFAULT ''"], ['model', "TEXT DEFAULT ''"], ['step', 'INTEGER DEFAULT 0']]);
  add('bots', [['model', "TEXT DEFAULT ''"]]);   // точен модел за бота; празно = според нивото му
  // files: качени от Семир за задачата; fixes: колко пъти е връщана за поправка; quiet: редовна проверка без нищо ново;
  // sched: от кой ред в „Седмица“ е тръгнала; picked: 1, ако ИИ-то е избрано изрично, 2, ако вече е местена заради лимит.
  add('tasks', [['files', "TEXT DEFAULT '[]'"], ['fixes', 'INTEGER DEFAULT 0'], ['quiet', 'INTEGER DEFAULT 0'], ['sched', "TEXT DEFAULT ''"], ['picked', 'INTEGER DEFAULT 0']]);
  add('approvals', [['patch', "TEXT DEFAULT ''"], ['mute', 'INTEGER DEFAULT 0']]);   // patch: промяна в досие, която се прилага след „Одобри“; mute: поправката да не се помни
  add('files', [['src', "TEXT DEFAULT ''"], ['msg', 'INTEGER DEFAULT 0'], ['hash', "TEXT DEFAULT ''"]]);   // src = semir: качен от него; msg: към кое съобщение е
  add('rules', [['gone', 'INTEGER DEFAULT 0']]);
  raw.exec(`CREATE TABLE IF NOT EXISTS limits(provider TEXT, scope TEXT DEFAULT '', until INTEGER DEFAULT 0, text TEXT DEFAULT '', at INTEGER DEFAULT 0, hits INTEGER DEFAULT 0, PRIMARY KEY(provider, scope));
  CREATE TABLE IF NOT EXISTS once(id TEXT PRIMARY KEY, at INTEGER NOT NULL, kind TEXT NOT NULL, title TEXT NOT NULL, brief TEXT DEFAULT '', bot TEXT DEFAULT '', client TEXT DEFAULT '', files TEXT DEFAULT '[]', status TEXT DEFAULT 'open', created INTEGER, fired INTEGER DEFAULT 0, task TEXT DEFAULT '');
  CREATE INDEX IF NOT EXISTS once_at ON once(status, at);
  CREATE TABLE IF NOT EXISTS clients(id TEXT PRIMARY KEY, name TEXT NOT NULL, alias TEXT DEFAULT '', about TEXT DEFAULT '', rules TEXT DEFAULT '', links TEXT DEFAULT '[]', rivals TEXT DEFAULT '', gone INTEGER DEFAULT 0, created INTEGER, at INTEGER);
  CREATE TABLE IF NOT EXISTS fixes(id TEXT PRIMARY KEY, task TEXT, client TEXT DEFAULT '', bot TEXT DEFAULT '', text TEXT NOT NULL, safe INTEGER DEFAULT 0, mute INTEGER DEFAULT 0, at INTEGER);
  CREATE TABLE IF NOT EXISTS sites(id TEXT PRIMARY KEY, url TEXT NOT NULL, client TEXT DEFAULT '', must TEXT DEFAULT '', on_ INTEGER DEFAULT 1, gone INTEGER DEFAULT 0, fails INTEGER DEFAULT 0, down_at INTEGER DEFAULT 0, told_at INTEGER DEFAULT 0, ok_at INTEGER DEFAULT 0, at INTEGER DEFAULT 0, err TEXT DEFAULT '', created INTEGER);
  CREATE TABLE IF NOT EXISTS alerts(k TEXT PRIMARY KEY, level INTEGER DEFAULT 0, since INTEGER DEFAULT 0, told INTEGER DEFAULT 0, told_level INTEGER DEFAULT 0, data TEXT DEFAULT '{}');
  CREATE TABLE IF NOT EXISTS tg_out(id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER, body TEXT, tries INTEGER DEFAULT 0, next INTEGER DEFAULT 0);
  CREATE INDEX IF NOT EXISTS tasks_auto ON tasks(auto, created);
  CREATE INDEX IF NOT EXISTS tasks_run ON tasks(run);
  CREATE INDEX IF NOT EXISTS tasks_fin ON tasks(status, finished);
  CREATE INDEX IF NOT EXISTS tasks_parent ON tasks(parent);
  CREATE INDEX IF NOT EXISTS approvals_task ON approvals(task, status);
  CREATE INDEX IF NOT EXISTS approvals_status ON approvals(status, created);
  CREATE INDEX IF NOT EXISTS files_task ON files(task);
  CREATE INDEX IF NOT EXISTS files_at ON files(at);`);
  // Проектите от Claude: lost = папката вече я няма на компютъра, gone = Семир го е скрил, info = кратката част за екрана.
  raw.exec(`CREATE TABLE IF NOT EXISTS projects(id TEXT PRIMARY KEY, src TEXT NOT NULL, device TEXT DEFAULT '', key TEXT NOT NULL, name TEXT NOT NULL, sha TEXT DEFAULT '', at INTEGER DEFAULT 0, n INTEGER DEFAULT 0, info TEXT DEFAULT '{}', data TEXT DEFAULT '{}', lost INTEGER DEFAULT 0, gone INTEGER DEFAULT 0, created INTEGER, seen INTEGER DEFAULT 0);
  CREATE UNIQUE INDEX IF NOT EXISTS projects_key ON projects(src, device, key);`);
  add('tasks', [['project', "TEXT DEFAULT ''"]]);
  // SQLite сменя главни с малки само на латиница. lc прави същото и на български. Не влиза в индекси: старата версия я няма.
  raw.function('lc', { deterministic: true }, s => String(s ?? '').toLowerCase());

  const cache = new Map(); let inTx = false;
  const st = q => { let s = cache.get(q); if (!s) cache.set(q, s = raw.prepare(q)); return s; };
  const db = {
    raw,
    all: (q, ...a) => st(q).all(...a),
    get: (q, ...a) => st(q).get(...a),
    run: (q, ...a) => st(q).run(...a),
    set: (k, v) => st('INSERT INTO settings(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').run(k, JSON.stringify(v)),
    cfg: (k, d = null) => { const r = st('SELECT v FROM settings WHERE k=?').get(k); return r ? JSON.parse(r.v) : d; },
    // Имената на колоните идват само от кода, никога от заявка.
    update: (t, rowId, o) => { const k = Object.keys(o); st(`UPDATE ${t} SET ${k.map(x => x + '=?').join(',')} WHERE id=?`).run(...k.map(x => o[x]), rowId); },
    // Всичко в f или става цялото, или нищо от него. Вложено извикване влиза в същата транзакция.
    tx: f => { if (inTx) return f(); raw.exec('BEGIN IMMEDIATE'); inTx = true; try { const r = f(); raw.exec('COMMIT'); return r; } catch (e) { try { raw.exec('ROLLBACK'); } catch { /* вече е върната */ } throw e; } finally { inTx = false; } },
    insert: (t, o) => { const k = Object.keys(o); return st(`INSERT INTO ${t}(${k.join(',')}) VALUES(${k.map(() => '?').join(',')})`).run(...k.map(x => o[x])); },
  };
  if (!db.cfg('seeded')) {
    raw.exec('BEGIN');
    BOTS.forEach(([bid, n, d, provider, tier, kind, grp, instr], pos) => db.insert('bots', { id: bid, n, d, provider, tier, kind, grp, instr, pos }));
    for (const text of ROUTES) db.insert('rules', { id: id(), type: 'route', text });
    for (const text of MEMORY) db.insert('memory', { id: id(), text, source: 'Командният център', at: Date.now() });
    for (const [day, time, title, brief, bot] of WEEK) db.insert('schedules', { id: id(), day, time, title, brief, bot });
    db.set('seeded', 1);
    raw.exec('COMMIT');
  }
  return db;
}
