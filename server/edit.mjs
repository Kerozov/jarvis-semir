// Поправяне на място и връщане от архива: „Седмица“, „Памет“, правила, автоматизации и ботове. Нищо не се трие.
import { id } from './db.mjs';
import { namer } from './clients.mjs';
import { same as sameText } from './find.mjs';

const line = s => String(s ?? '').replace(/\s+/g, ' ').trim();
const DAYS = ['понеделник', 'вторник', 'сряда', 'четвъртък', 'петък', 'събота', 'неделя', 'всеки ден', 'делнични дни'];
const OFF = 'Върнато е, но е спряно. Пусни го, когато решиш.';

export function makeEdit(db, { changed, createTask, bot, local, addSchedule, same = sameText }) {
  const row = (t, i) => db.get(`SELECT * FROM ${t} WHERE id=?`, String(i ?? ''));
  const client = c => namer(db)(c).slice(0, 60);

  function weekSave(b) {
    if (!b.id) return addSchedule({ ...b, client: client(b.client), on: b.on ?? 1 });
    const s = row('schedules', b.id); if (!s || s.gone) return 'Този ред вече не е в „Седмица“.';
    const day = String(b.day ?? s.day).trim() === '' ? NaN : Number(b.day ?? s.day), time = String(b.time ?? s.time), title = line(b.title ?? s.title).slice(0, 120), n = local();
    if (!(Number.isInteger(day) && day >= 0 && day <= 8) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time) || !title) return 'За редовна задача ми трябват ден, час и какво да се прави.';
    const x = { day, time, title, brief: String(b.brief ?? s.brief).trim().slice(0, 6000) || title, bot: bot(b.bot)?.id || s.bot, client: b.client === undefined ? s.client : client(b.client) };
    // Час, който днес вече е минал, не тръгва веднага. По-късен час тръгва, освен ако графикът вече я е пускал днес.
    const ran = () => { const l = db.get("SELECT max(created) at FROM tasks WHERE sched=? AND by='График'", s.id).at; return !!l && local(l).date === n.date; };
    if (day !== s.day || time !== s.time) x.last = n.time >= time || ran() ? n.date : '';
    db.update('schedules', s.id, x); changed(); return '';
  }
  // „Пусни сега“ не пречи на редовното пускане. Второ натискане в същата минута не прави втора задача.
  function weekRun(i) {
    const s = row('schedules', i); if (!s || s.gone) return 'Този ред вече не е в „Седмица“.';
    if (db.get("SELECT 1 FROM tasks WHERE sched=? AND by='Семир' AND created>? AND status IN('queue','run')", s.id, Date.now() - 60e3)) return '';
    createTask({ title: s.title, brief: s.brief, bot: s.bot, client: s.client, by: 'Семир', sched: s.id }); return '';
  }
  // Старата редакция остава в архива.
  function memSave(b) {
    const m = row('memory', b.id), text = String(b.text ?? '').trim(); if (!m) return 'Няма такъв запис.';
    if (!text) return 'Напиши какво да помня.'; if (text.length > 600) return `Записът е ${text.length} знака, а се събират 600. Раздели го на два.`;
    const c = b.client === undefined ? m.client : client(b.client), twin = db.all('SELECT id,text,client FROM memory WHERE archived=0').find(x => x.id !== m.id && same(x.text, text) && same(x.client, c));
    if (m.archived) return twin ? '' : 'Този запис вече е сменен. Отвори го пак от Памет.';
    if (m.text === text && m.client === c) return '';
    if (twin) return 'Това вече е в паметта.';
    db.tx(() => { db.update('memory', m.id, { archived: 1, at: Date.now() }); db.insert('memory', { id: id(), text, client: c, source: 'Семир', at: Date.now() }); });
    changed(); return '';
  }
  function ruleSave(b) {
    const r = row('rules', b.id), text = line(b.text); if (!r || r.gone) return 'Няма такова правило.';
    if (r.type !== 'route') return 'Това правило не се пише на ръка. Премести го в архива и направи ново.';
    if (!text) return 'Напиши правилото.'; if (text.length > 200) return 'Правилото е до 200 знака.';
    if (db.all("SELECT id,text FROM rules WHERE type='route' AND gone=0").some(x => x.id !== r.id && same(x.text, text))) return 'Такова правило вече има.';
    db.update('rules', r.id, { text }); changed(); return '';
  }
  // on_=0 пази правилото изключено и ако се върне старата версия, която не знае за архива.
  function ruleArchive(i) { const r = row('rules', i); if (!r) return 'Няма такова правило.'; db.update('rules', r.id, { gone: 1, on_: 0 }); changed(); return ''; }
  function botSave(b) {
    const o = bot(b.id); if (!o) return 'Няма такъв бот.';
    const instr = String(b.instr ?? o.instr).trim().slice(0, 20000), n = line(b.n ?? o.n), d = line(b.d ?? o.d);
    if (!instr) return 'Инструкциите не може да са празни.'; if (!n) return 'Дай му име.'; if (n.length > 40) return 'Името е до 40 знака.'; if (!d) return 'Кажи с едно изречение какво прави.';
    if (n !== o.n && (['Семир', 'Jarvis', 'Поправка', 'Командният център'].some(x => same(x, n)) || db.all('SELECT id,n FROM bots').some(x => x.id !== o.id && same(x.n, n)))) return 'Това име вече е заето.';
    const provider = ['claude', 'codex'].includes(b.provider) ? b.provider : o.provider;
    // Смени ли се ИИ-то, точният модел на стария вече не важи.
    db.update('bots', o.id, { n, d: d.slice(0, 90), instr, tier: ['light', 'normal', 'strong'].includes(b.tier) ? b.tier : o.tier, provider, model: provider === o.provider ? o.model : '', kind: ['pro', 'win', 'air'].includes(b.kind) ? b.kind : o.kind });
    changed(); return '';
  }

  /* ---------- архивът ---------- */
  const ARCHIVE = {
    mem: () => db.all('SELECT id,text,client,at FROM memory WHERE archived=1 ORDER BY at DESC LIMIT 100').map(m => ({ id: m.id, t: m.text, d: m.client, at: m.at || 0 })),
    week: () => db.all('SELECT * FROM schedules WHERE gone=1 ORDER BY rowid DESC LIMIT 100').map(s => ({ id: s.id, t: s.title, d: [`${DAYS[s.day]} в ${s.time}`, s.client].filter(Boolean).join(', '), at: 0 })),
    autos: () => db.all('SELECT id,name,created FROM autos WHERE gone=1 ORDER BY created DESC LIMIT 100').map(a => ({ id: a.id, t: a.name, d: '', at: a.created || 0 })),
    rules: () => db.all('SELECT * FROM rules WHERE gone=1 ORDER BY rowid DESC LIMIT 100').map(r => ({ id: r.id, t: r.text, d: r.type === 'auto' ? 'Без да ме питаш' : 'Кое къде отива', at: 0 })),
  };
  const archive = k => Object.hasOwn(ARCHIVE, k) ? ARCHIVE[k]() : [];
  // Връща се спряно, за да не тръгне нещо само. Вече върнатото не се пипа: може той вече да го е пуснал.
  function restore(k, i) {
    const t = Object.hasOwn(ARCHIVE, k) && { mem: 'memory', week: 'schedules', autos: 'autos', rules: 'rules' }[k], r = t && row(t, i); if (!r) return { e: 'Няма такъв запис в архива.' };
    if (!(k === 'mem' ? r.archived : r.gone)) return { text: 'Вече е върнато.' };
    if (k === 'mem') {
      if (db.all('SELECT text,client FROM memory WHERE archived=0').some(m => same(m.text, r.text) && same(m.client, r.client))) return { e: 'Това вече е в паметта.' };
      db.update('memory', r.id, { archived: 0 }); changed(); return { text: 'Върнато е в паметта.' };
    }
    if (k === 'rules' && db.all('SELECT * FROM rules WHERE gone=0').some(x => x.type === r.type && (r.type === 'auto' ? x.kind === r.kind && same(x.client, r.client) : same(x.text, r.text)))) return { e: 'Такова правило вече има.' };
    const lost = k === 'week' && !bot(r.bot);
    db.update(t, r.id, { gone: 0, on_: 0, ...(lost ? { bot: 'strat' } : {}) }); changed();
    return { text: lost ? `Върнато е, но е спряно. Неговият бот вече го няма, затова го дадох на „${bot('strat')?.n}“.` : OFF };
  }
  return { weekSave, weekRun, memSave, ruleSave, ruleArchive, botSave, archive, restore };
}
