// Копията на данните: всяка нощ и преди всяко обновяване.
// Пише се встрани, отваря се и се брои. Истинското си име получава само цяло копие, затова половин файл никога не минава за добър.
import { DatabaseSync } from 'node:sqlite';
import { chmodSync, closeSync, existsSync, fsyncSync, mkdirSync, openSync, readdirSync, renameSync, rmSync, statSync, statfsSync, utimesSync } from 'node:fs';
import { join } from 'node:path';

const HOUR = 36e5, DAY = 24 * HOUR, KEEP = 14 * DAY;
const J = s => { try { return JSON.parse(s) || {}; } catch { return {}; } };
const rows = d => ['tasks', 'messages', 'memory'].map(t => d.prepare(`SELECT count(*) c FROM ${t}`).get().c);
// Причината, както се казва на Семир. Подробностите остават в дневника на сървъра.
const why = e => e.why || (/ENOSPC|disk is full/i.test(e.code + e.message) ? 'на сървъра няма място' : /EACCES|EPERM|EROFS|readonly|unable to open/i.test(e.code + e.message) ? 'папката за копия не може да се пише' : 'техническа грешка на сървъра');

export function makeBackup(db, { data, local, disk }) {
  const dir = join(data, 'backups'); let next = 0, bad = db.cfg('backup_bad');
  // Ако системата не каже колко място има, се приема, че стига: по-добре опит, отколкото измислен проблем.
  const space = disk || (() => { try { const s = statfsSync(data); return { free: s.bavail * s.bsize, total: s.blocks * s.bsize }; } catch { return { free: Infinity, total: 0 }; } });
  const side = f => { for (const x of ['-journal', '-wal', '-shm']) rmSync(f + x, { force: true }); }, drop = f => { side(f); rmSync(f, { force: true }); };
  function good(f, min = []) {
    let c; try { c = new DatabaseSync(f, { readOnly: true }); return c.prepare('PRAGMA quick_check').get().quick_check === 'ok' && rows(c).every((n, i) => n >= (min[i] || 0)); }
    catch { return false; } finally { c?.close(); }
  }
  function copy(name) {
    const f = join(dir, name + '.db'), t = f + '.tmp', one = k => db.raw.prepare('PRAGMA ' + k).get()[k];
    if (space().free < one('page_count') * one('page_size') * 1.2) throw Object.assign(new Error('Няма място за копие.'), { why: 'на сървъра няма място' });
    mkdirSync(dir, { recursive: true }); for (const x of readdirSync(dir)) if (/\.db\.tmp$/.test(x)) drop(join(dir, x));   // останало от прекъснато копиране
    try {
      const min = rows(db.raw); db.raw.exec(`VACUUM INTO '${t.replaceAll("'", "''")}'`);
      if (!good(t, min)) throw Object.assign(new Error('Копието не мина проверката.'), { why: 'копието излезе повредено' });
      try { chmodSync(t, 0o600); } catch { /* Windows */ }
      const h = openSync(t, 'r+'); try { fsyncSync(h); } finally { closeSync(h); }
      side(f); renameSync(t, f); return f;   // стар -journal до новия файл би го развалил при отваряне
    } catch (e) { try { drop(t); } catch { /* остава за следващия път */ } throw e; }
  }
  // Старото си отива чак когато има ново и проверено.
  function trim(now) {
    const l = readdirSync(dir), at = x => statSync(join(dir, x)).mtimeMs;
    for (const x of l.filter(x => /^jarvis-\d{4}-\d\d-\d\d\.db$/.test(x)).sort().slice(0, -14)) drop(join(dir, x));
    const p = l.filter(x => /^predi-[\w-]+\.db$/.test(x)).sort((a, b) => at(b) - at(a)); p.forEach((x, i) => { if (i > 2 || (i && now - at(x) > KEEP)) drop(join(dir, x)); });
    // Най-новото копие преди обновяване остава, но без чуждите съобщения: за тях е обещано, че си отиват до 14 дни.
    if (!p[0] || now - at(p[0]) <= KEEP) return;
    const f = join(dir, p[0]), s = statSync(f), c = new DatabaseSync(f); try { if (c.prepare('SELECT 1 FROM chat_msgs LIMIT 1').get()) { c.exec('DELETE FROM chat_msgs; VACUUM'); utimesSync(f, s.atime, s.mtime); } } finally { c.close(); }
  }
  const tidy = now => { try { trim(now); } catch (e) { console.error('Стари копия:', e); } };

  function nightly(now = Date.now()) {
    try {
      const n = local(now), day = n.date; if (n.time < '03:00' || (now < next && next - now <= HOUR)) return;
      if (db.cfg('backup_last') === day && db.cfg('backup_ok')?.day === day) return;
      next = now + HOUR;   // не стане ли, пак след час, а не след пет секунди
      if (!good(join(dir, `jarvis-${day}.db`))) copy(`jarvis-${day}`);
      db.set('backup_ok', { day, at: now }); db.set('backup_last', day); bad = null; db.run("DELETE FROM settings WHERE k='backup_bad'"); tidy(now);
    } catch (e) {
      console.error('Нощно копие:', e); bad = { at: bad?.at || now, err: why(e) };
      try { db.set('backup_bad', bad); } catch { /* пълен диск: помни се до рестарт */ }
    }
  }
  function before(name) {
    if (!/^predi-[\w-]{1,40}$/.test(name)) throw new Error('Невалидно име на копие.');
    let f; try { f = copy(name); } catch (e) { console.error('Копие преди обновяване:', e); throw new Error(`Не можах да направя копие на данните: ${why(e)}. Нищо не е променено.`); }
    tidy(Date.now()); return f;
  }
  const file = () => { const d = db.cfg('backup_ok')?.day, f = d && join(dir, `jarvis-${d}.db`); return f && existsSync(f) ? f : ''; };
  // Къде го има: компютрите сами казват кое е последното при тях. Старите програми не казват и за тях се мълчи.
  function text(last) {
    if (!last) return bad ? `Още няма копие: ${bad.err}.` : 'Първото копие става тази нощ.';
    const dm = d => `${+d.slice(8)}.${d.slice(5, 7)}`, the = n => ({ 'Настолен': 'Настолния', 'Другият лаптоп': 'Другия лаптоп' })[n] || n, l = db.all('SELECT name,info FROM devices WHERE gone=0 ORDER BY kind DESC').map(d => ({ n: the(d.name), h: J(d.info).have })).filter(d => /^\d{4}-\d\d-\d\d$/.test(d.h));
    const has = l.filter(d => d.h >= last).map(d => d.n), old = l.filter(d => d.h < last), and = a => a.length > 1 ? `${a.slice(0, -1).join(', ')} и ${a.at(-1)}` : a[0];
    return [`Последно копие: ${dm(last)}, проверено.`, has.length && `Има го и на ${and(has)}.`, ...old.map(d => `На ${d.n} последното е от ${dm(d.h)}.`), bad && `Следващото още не е станало: ${bad.err}. Опитвам пак на всеки час.`].filter(Boolean).join(' ');
  }
  // ok пада чак след два дни без добро копие: една пропаднала нощ не е новина.
  function view(now = Date.now()) {
    const g = db.cfg('backup_ok'), last = file() ? g.day : '', at = g?.at || bad?.at || 0;
    return { last, ok: !bad || now - at < 2 * DAY, err: bad?.err || '', at, text: text(last) };
  }
  return { nightly, before, file, view, space };
}
