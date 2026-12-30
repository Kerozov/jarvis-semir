// Търсене, памет, досиета на клиенти, поправки и редакция. Без модели и без мрежа.   node --no-warnings test/znanie.mjs
import { mkdtempSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
import { openDb, id } from '../server/db.mjs';
import { makeFind, same, stems } from '../server/find.mjs';
import { makeClients, clientKey } from '../server/clients.mjs';
import { makeLessons } from '../server/lessons.mjs';
import { makeEdit } from '../server/edit.mjs';

let bad = 0, n = 0; const ok = (c, t, x) => { n++; if (!c) { bad++; console.log('✗ ПРОВАЛ', t, x === undefined ? '' : JSON.stringify(x)); } };
const D = mkdtempSync(join(tmpdir(), 'znanie-')); process.on('exit', () => rmSync(D, { recursive: true, force: true })); let k = 0; const fresh = () => openDb(join(D, String(++k)));
const DAY = 864e5, T0 = Date.now() - 20 * DAY; let clock = 0; const tickAt = () => T0 + ++clock * 1000;
const kit = db => {
  const made = [], core = { changed: () => { core.ch++; }, ch: 0, createTask: o => { made.push(o); return task(db, { title: o.title, brief: o.brief, client: o.client, bot: o.bot, by: o.by || 'Семир', sched: o.sched || '', status: 'queue' }); } };
  return { db, made, core, find: makeFind(db), clients: makeClients(db, core), lessons: makeLessons(db) };
};
const task = (db, o) => { const at = tickAt(), t = { id: id(6), title: 'Задача', brief: 'Бриф', client: '', bot: 'copy', status: 'done', summary: '', safe: 0, chat: '', created: at, finished: at, ...o }; db.insert('tasks', t); return db.get('SELECT * FROM tasks WHERE id=?', t.id); };
const fixed = (db, t, answer, o = {}) => { const a = { id: id(6), task: t.id, kind: 'copy', title: 'Текст за преглед', status: 'changes', answer, created: tickAt(), decided: tickAt(), ...o }; db.insert('approvals', a); return a.id; };
const mem = (db, text, o = {}) => { const m = { id: id(), text, client: '', source: 'Копирайтър', at: tickAt(), ...o }; db.insert('memory', m); return m.id; };
const has = (s, ...w) => w.every(x => s.includes(x)), none = (s, ...w) => !w.some(x => s.includes(x));

/* ---------- 1. Клиент не вижда клиент, затворена задача не дава и не взима чуждо ---------- */
{
  const { db, find, clients, lessons } = kit(fresh());
  clients.save({ name: 'Липа Мебели', alias: 'Липа', about: 'Мебели от масив', rules: 'Говорим на вие. ТАЙНА-ЛИПА' }); clients.save({ name: 'Бор Дизайн', about: 'Кухни по поръчка', rules: 'Говорим на ти. ТАЙНА-БОР' });
  const lipa = task(db, { title: 'Лендинг за дивана', client: 'Липа Мебели', summary: 'Готова страница за дивана ЛИПА-РАБОТА' }), bor = task(db, { title: 'Лендинг за кухни', client: 'Бор Дизайн', summary: 'Готова страница за кухнята БОР-РАБОТА' });
  const chatL = task(db, { title: 'Отговор за дивана', client: 'Липа Мебели', safe: 1, chat: 'c1', summary: 'Чатът за дивана ЧАТ-ЛИПА' }), chatB = task(db, { title: 'Отговор за дивана', client: 'Бор Дизайн', safe: 1, chat: 'c2', summary: 'Чатът за дивана ЧАТ-БОР' });
  task(db, { title: 'Отговор за дивана', safe: 1, chat: 'c3', summary: 'Чатът за дивана ЧАТ-НЕПОЗНАТ' });
  mem(db, 'Диванът на Липа струва ПАМЕТ-ЛИПА', { client: 'Липа Мебели' }); mem(db, 'Диванът на Бор струва ПАМЕТ-БОР', { client: 'Бор Дизайн' }); mem(db, 'Диван се пише с главна буква ПАМЕТ-ОБЩА'); mem(db, 'За дивана Бор Дизайн ни дължи пари ПАМЕТ-СМЕСЕНА');
  const now = task(db, { title: 'Нова реклама за дивана', client: 'липа', status: 'run' }), closed = task(db, { title: 'Отговор до Иван за дивана', client: 'Липа Мебели', safe: 1, chat: 'c9', status: 'run' }), anon = task(db, { title: 'Отговор за дивана', safe: 1, chat: 'c3', status: 'run' });

  let r = find.recall(now, 'дивана'); ok(has(r, 'ЛИПА-РАБОТА', 'ПАМЕТ-ЛИПА', 'ПАМЕТ-ОБЩА'), 'обикновена задача намира своето и общото, и с другото име на клиента', r); ok(none(r, 'ЧАТ-'), 'текст от чат не стига до обикновена задача', r); ok(none(r, 'ПАМЕТ-БОР'), 'паметта на друг клиент не се дава', r);
  ok(has(find.recall(now, 'кухни на Бор'), 'БОР-РАБОТА'), 'готова работа на друг клиент се намира, когато се търси по име („като на Бор“)');
  r = find.recall(closed, 'дивана кухни страница'); ok(has(r, 'ЧАТ-ЛИПА', 'ЛИПА-РАБОТА', 'ПАМЕТ-ЛИПА'), 'затворената задача вижда своя клиент', r); ok(none(r, 'БОР', 'НЕПОЗНАТ', 'ПАМЕТ-СМЕСЕНА'), 'затворената задача не вижда друг клиент и чужд чат', r);
  r = find.recall(anon, 'дивана'); ok(has(r, 'ЧАТ-НЕПОЗНАТ') && none(r, 'ЧАТ-ЛИПА', 'ЧАТ-БОР', 'РАБОТА', 'ПАМЕТ-ЛИПА', 'ПАМЕТ-БОР'), 'затворена задача без клиент вижда само своя чат', r);

  r = find.similar(task(db, { title: 'Лендинг за масата', client: 'Липа', status: 'run' })); ok(has(r, 'Лендинг за дивана') && none(r, 'БОР', 'ЧАТ-'), 'подобната работа е само на същия клиент', r);
  ok(find.similar(closed) === '' && find.similar(task(db, { title: 'Лендинг за масата', status: 'run' })) === '', 'затворена задача и задача без клиент не получават подобна работа');

  ok(has(clients.block('липа'), 'ТАЙНА-ЛИПА') && none(clients.block('липа'), 'БОР'), 'досието е само на клиента на задачата'); ok(clients.block('') === '' && clients.block('Непознат') === '', 'без клиент няма досие'); ok(none(clients.promptLine(), 'ТАЙНА', 'Кухни'), 'в общия списък са само имената', clients.promptLine());

  fixed(db, lipa, 'По-кратко, без възклицателни П-ЛИПА'); fixed(db, bor, 'Повече снимки на кухнята П-БОР'); fixed(db, chatL, 'Пиши по-топло на човека П-ЧАТ-ЛИПА', { kind: 'reply', title: 'ЧУЖД ТЕКСТ' }); fixed(db, chatB, 'Пиши по-строго на човека П-ЧАТ-БОР', { kind: 'reply' });
  const free = task(db, { title: 'Общ текст' }), freeChat = task(db, { title: 'Чат', safe: 1, chat: 'c5' }); fixed(db, free, 'Без английски думи в текста П-ОБЩА'); fixed(db, free, 'Направи го като на Бор Дизайн П-ИМЕ'); fixed(db, freeChat, 'Кажи му, че ще звънна П-ЧАТ-ОБЩА');
  r = lessons.block(now); ok(has(r, 'П-ЛИПА', 'П-ЧАТ-ЛИПА', 'П-ОБЩА'), 'поправките на клиента и общите на бота стигат', r); ok(none(r, 'П-БОР', 'П-ЧАТ-БОР', 'П-ИМЕ', 'Бор', 'П-ЧАТ-ОБЩА', 'ЧУЖД ТЕКСТ', 'Текст за преглед'), 'чужд клиент, име на чужд клиент, общ чат и заглавия не минават', r);
  ok(lessons.block(closed) === '' && lessons.block(anon) === '', 'затворена задача не получава поправки');
  r = lessons.block(task(db, { title: 'Текст', status: 'run' })); ok(has(r, 'П-ОБЩА') && none(r, 'ЛИПА', 'БОР', 'Бор', 'ЧАТ'), 'задача без клиент получава само общите поправки', r);
  r = lessons.block(task(db, { title: 'Текст', bot: 'meta', client: 'Бор Дизайн', status: 'run' })); ok(has(r, 'П-БОР', 'П-ЧАТ-БОР') && none(r, 'ЛИПА', 'П-ОБЩА', 'П-ИМЕ'), 'друг бот вижда поправките само по клиента', r);
}

/* ---------- 1а. Клиенти с близки имена ---------- */
{
  const { db, lessons, clients } = kit(fresh()); clients.save({ name: 'Бор' }); clients.save({ name: 'Бор Дизайн', alias: 'БД' }); const a = task(db, { client: 'Бор' }), b = task(db, { client: 'Бор Дизайн' });
  fixed(db, b, 'Бор Дизайн не ползва черно в банерите'); fixed(db, a, 'Бор Дизайн е друга фирма, не ги смесвай'); fixed(db, a, 'При Бор винаги пиши за гаранцията');
  const x = lessons.block(task(db, { client: 'БД' })), y = lessons.block(task(db, { client: 'бор' })); ok(has(x, 'не ползва черно') && none(x, 'гаранцията', 'смесвай'), 'своето име не е чуждо, дори да съдържа друг клиент', x); ok(has(y, 'гаранцията') && none(y, 'черно', 'Бор Дизайн'), 'и обратно', y);
}

/* ---------- 2. Търсене на български ---------- */
{
  const { db, find, lessons } = kit(fresh());
  for (const [title, summary, client] of [['Лендинг за Липа', 'Страница за ъглов диван, оранжев бутон', 'Липа Мебели'], ['Оферта за Горски мед', 'Оферта с три пакета', 'Горски мед'], ['Реклами за събитието', 'Пет хука за Meta', 'Липа Мебели'], ['Имейл след уебинар', 'Поредица от три имейла', ''], ['Анализ на конкурентите', 'Цени на дивани и матраци', '']]) task(db, { title, summary, client });
  const me = task(db, { title: 'Нова', status: 'run' }), first = q => (find.recall(me, q).split('\n').find(l => l.startsWith('- [')) || '').replace(/^- \[[^\]]*\] /, '').split(':')[0];
  for (const [q, want] of [['лендинга на липа', 'Лендинг за Липа'], ['ЛЕНДИНГ', 'Лендинг за Липа'], ['landing lipa', 'Лендинг за Липа'], ['lipa mebeli', 'Реклами за събитието'], ['офертата за меда', 'Оферта за Горски мед'], ['диваните', 'Анализ на конкурентите'], ['имейлите от уебинара', 'Имейл след уебинар'], ['реклама', 'Реклами за събитието'], ['Цената', 'Анализ на конкурентите'], ['конкурентен', 'Анализ на конкурентите'], ['Липа', 'Реклами за събитието']]) ok(first(q) === want, `recall „${q}“`, first(q));
  for (const q of ['квантова физика', '', 'и на за от', '%', '_']) ok(find.recall(me, q) === 'Няма нищо записано за това.', `recall „${q}“ не намира нищо`, find.recall(me, q));
  const t = db.get("SELECT * FROM tasks WHERE title='Лендинг за Липа'"); for (const name of ['index.html', 'index.html', 'Банер.png']) db.insert('files', { id: id(), task: t.id, name, mime: 'text/html', size: 10, at: tickAt() });
  let r = find.recall(me, 'лендинг'); ok(/- \[\d\d\.\d\d\.\d{4}, Липа Мебели\] Лендинг за Липа: .* Файлове: Банер\.png, index\.html/.test(r), 'дата, клиент и файлове без повторения', r);
  task(db, { title: 'Проверка на лендинга', quiet: 1 }); task(db, { title: 'Прибран лендинг', status: 'off' }); r = find.recall(me, 'лендинг'); ok(none(r, 'Проверка', 'Прибран'), 'тихите проверки и прибраните не влизат', r);
  ok(!find.recall(me, 'лендинг').includes('Нова'), 'задачата не намира себе си');

  ok(same('Липа иска СИН цвят.', '  липа  иска син цвят') && !same('син', 'синьо') && same('й', 'й') && same(null, ''), 'еднакви записи'); ok(stems('цената цените ЦЕНИ').every((s, i, a) => a.indexOf(s) === i) && stems('цената').some(s => stems('цени').includes(s)), 'общ корен', stems('цената'));
  ok(!stems('липсва').some(s => stems('Липа').includes(s)) && !stems('страна').some(s => stems('страница').includes(s)) && !stems('медия').some(s => stems('мед').includes(s)), 'близки, но различни думи не се бъркат');

  /* търсачката на екрана */
  db.set('feeds', { wa: { dev: 'x' } }); for (const [name, src, phone] of [['Иван Липов', 'wa', '359888111222'], ['Липа Вайбър', 'vib', '']]) db.insert('chats', { id: id(6), src, ext: name, name, phone, watch: 1 }); const ch = db.get("SELECT id FROM chats WHERE src='wa'").id; db.insert('chat_msgs', { chat: ch, ext: '1', out: 0, who: '', text: 'таенчат лендинг', at: 1 });
  mem(db, 'Липа доставя за 21 дни'); mem(db, 'Липа работи и в неделя', { archived: 1 }); db.insert('schedules', { id: 'w1', day: 0, time: '09:00', title: 'Отчет за Липа', brief: 'x', bot: 'meta' }); db.insert('autos', { id: 'a1', name: 'Пази Липа', trig: '{}', act: JSON.stringify({ type: 'task', brief: 'x', next: [{ type: 'notify', text: 'фойерверк' }] }) });
  task(db, { title: 'Отговор до Иван', safe: 1, chat: ch, brief: 'РАЗГОВОРЪТ таенчат', status: 'error', last: 'Спря' });
  let f = find.find('ли'); ok(f.tasks.length >= 2 && f.files.length === 2 && f.mem.filter(m => m.text.startsWith('Липа')).length === 2 && f.week.length === 1 && f.autos.length === 1, 'две букви стигат', f); ok(f.mem.length === 3 && f.mem[2].off && !f.mem[0].off, 'архивът е отбелязан и е последен', f.mem); ok(f.chats.length === 1 && f.chats[0].src === 'wa', 'само чатове от включен източник', f.chats);
  ok(f.files.map(x => x.name).join() === 'Банер.png,index.html' && f.files[0].t === 'Лендинг за Липа' && f.files[0].c === 'Липа Мебели', 'файловете носят задачата си, по един за име', f.files);
  ok(Object.keys(f.tasks[0]).join() === 'id,t,c,a,s,fin,x', 'полетата на задача', f.tasks[0]);
  ok(find.find('фойерв').autos.length === 1, 'търси и в следващите стъпки'); ok(find.find('88811').chats.length === 0 && find.find('35988').chats.length === 1, 'телефон от началото'); ok(!JSON.stringify(find.find('таенчат')).includes('Иван'), 'в текста на чатовете не се търси', find.find('таенчат'));
  for (const q of ['', '  ', 'и на за', '%', '_', "'; DROP TABLE tasks", 'л']) { const x = find.find(q); ok(Object.values(x).every(l => !l.length), `„${q}“ е празно`, x); }
  ok(find.find('лендинг родоп').tasks.length === 0 && find.find('lending lipa').tasks[0].t === 'Лендинг за Липа', 'две думи: трябват и двете, и на латиница'); ok(find.find('лендинг за липа с оранжев бутон самолет').tasks[0]?.t === 'Лендинг за Липа', 'дълъг въпрос: стигат повечето думи');
  ok(find.find('спря').tasks[0]?.s === 'error' || find.find('Отговор').tasks[0]?.s === 'error', 'намират се и спрели задачи'); ok(find.find(null).tasks.length === 0, 'липсващ въпрос');

  /* подобна работа */
  r = find.similar(task(db, { title: 'Лендинг за Липа Мебели, Черен петък', client: 'липа мебели', status: 'run' })); ok(r.startsWith('ПОДОБНА СВЪРШЕНА РАБОТА\n- [') && has(r, 'Лендинг за Липа') && none(r, 'Реклами'), 'подобна е по работата, а не по името на клиента', r);
  ok(find.similar(task(db, { title: 'Липа Мебели', client: 'Липа Мебели', status: 'run' })) === '' && find.similar(task(db, { title: 'Снимки от склада', client: 'Липа Мебели', status: 'run' })) === '', 'без сходство няма блок');

  /* какво остава в указанията */
  const rows = [{ text: 'Във всички текстове се обръщаме на ти', client: '', source: 'Семир', at: 1 }, { text: 'Без възклицателни', client: '', source: 'Поправка', at: 2 }, { text: 'Диванът е от дъб', client: '', source: 'Копирайтър', at: 3 }, ...Array.from({ length: 60 }, (_, i) => ({ text: `Бележка ${i} на бот`, client: '', source: 'Meta бот', at: 10 + i }))];
  r = find.relevant(rows, 'текст за дивани', 25); ok(r.length === 25 && r[0] === rows[0] && r[1] === rows[1], 'казаното от Семир остава и след 60 по-нови бележки', r.slice(0, 3)); ok(r[2] === rows[2] && r[3].text === 'Бележка 59 на бот', 'после нужното за задачата, после новото', r.slice(2, 4));
  ok(find.relevant(rows, '', 1).length === 2 && find.relevant([], 'x', 5).length === 0 && find.relevant(rows, null, 25).length === 25, 'неговите не се режат, празното не гърми');
  ok(lessons.block(me) === '', 'без поправки няма блок');

  /* скорост */
  const d2 = fresh(), f2 = makeFind(d2), long = 'готова страница с оферта, снимки и бутон за поръчка '.repeat(25); d2.tx(() => { for (let i = 0; i < 5000; i++) task(d2, { title: `Задача ${i} за клиент${i % 40}`, client: `Клиент${i % 40}`, summary: long + i, brief: long }); });
  f2.find('загрявка'); let a = performance.now(); f2.find('страница клиент7'); const slow = performance.now() - a; a = performance.now(); f2.recall({ id: 'x', client: 'Клиент7', safe: 0 }, 'страница за клиент7'); const slow2 = performance.now() - a; ok(slow < 1500 && slow2 < 1500, 'търсенето в 5000 задачи е бързо', [slow, slow2]); if (process.env.TIMES) console.log('find', slow | 0, 'recall', slow2 | 0);
}
/* ---------- 3. Досиета ---------- */
{
  const { db, clients: c, core, made } = kit(fresh()), get = n => c.state().find(x => x.n === n);
  ok(c.save({ name: ' Липа  Мебели ', alias: 'Липа, Мебели Липа,  ', about: 'Мебели от масив\r\n\r\n\r\n\r\nВарна', rules: 'На вие.', links: 'Сайт, https://lipa.primer.bg/\nhttps://lipa.primer.bg/promo\n\nПапка: https://drive.primer.bg/a?b=1,', rivals: 'Ела' }) === '', 'ново досие'); const l = get('Липа Мебели');
  ok(l.alias === 'Липа, Мебели Липа' && l.about === 'Мебели от масив\n\nВарна' && JSON.stringify(l.links) === JSON.stringify([{ name: 'Сайт', url: 'https://lipa.primer.bg/' }, { name: 'lipa.primer.bg', url: 'https://lipa.primer.bg/promo' }, { name: 'Папка', url: 'https://drive.primer.bg/a?b=1' }]) && l.gone === false, 'изчистени полета', l);
  for (const s of ['липа мебели', 'ЛИПА МЕБЕЛИ', '„Липа Мебели“ ООД', 'Липа Мебели ЕООД.', ' липа ', 'мебели  липа', 'Липа Мебели, ООД']) ok(c.name(s) === 'Липа Мебели', 'познато име ' + s, c.name(s)); for (const s of ['Липа Мебел', 'Липи', 'Липа Мебели Варна', 'Мебели']) ok(c.name(s) === s, 'подобно, но друго име остава друго: ' + s, c.name(s)); ok(c.name('  Нов   клиент ') === 'Нов клиент' && c.name('') === '' && c.name(null) === '' && c.name('ООД') === 'ООД', 'непознато име се връща изчистено');
  ok(c.save({ name: 'ЛИПА' }) === 'Вече има клиент с това име: Липа Мебели.' && c.save({ name: 'Друг', alias: 'липа' }) && c.state().length === 1, 'заето име или друго име'); ok(c.save({ name: ' Липа  Мебели ', alias: 'Липа, Мебели Липа', about: 'Мебели от масив\n\nВарна' }) === '' && c.state().length === 1, 'второ натискане на „Запази“ не е грешка');
  for (const [b, re] of [[{ name: ' ' }, /Напиши името/], [{ name: '„“' }, /Напиши името/], [{ name: 'я'.repeat(61) }, /60 знака/], [{ name: 'Х1', links: 'lipa.bg' }, /https:\/\/. Виж „lipa.bg“/], [{ name: 'Х2', links: [{ name: 'Лоша', url: 'javascript:alert(1)' }] }, /https/], [{ name: 'Х3', links: [{ name: 'Празна', url: '' }] }, /https/], [{ name: 'Х4', rules: 'я'.repeat(3001) }, /Правила на марката“ е 3001 знака, а се събират 3000/], [{ name: 'Х5', links: Array.from({ length: 21 }, (_, i) => 'https://a.bg/' + i) }, /до 20/], [{ id: 'няма', name: 'Х6' }, /Няма такъв/]]) ok(re.test(c.save(b)), 'грешка: ' + re, c.save(b)); ok(c.state().length === 1, 'нищо не е записано при грешка');
  ok(c.save({ id: l.id, name: 'Липа Хоум', about: 'Мебели' }) === '' && get('Липа Хоум').alias.endsWith('Липа Мебели') && c.name('липа мебели') === 'Липа Хоум' && get('Липа Хоум').rules === 'На вие.' && get('Липа Хоум').links.length === 3, 'смяна на името пази старото като друго име и неподадените полета', c.state()); ok(c.save({ id: l.id, name: 'Липа Мебели' }) === '' && get('Липа Мебели').alias.includes('Липа Хоум') && !get('Липа Мебели').alias.includes('Липа Мебели'), 'връщане на старото име', c.state());
  c.save({ id: l.id, name: 'Иванов, Петров и Ко' }); c.save({ id: l.id, name: 'Ипико' }); ok(c.name('Иванов, Петров и Ко') === 'Ипико', 'старо име със запетая също се познава', c.state()); c.save({ id: l.id, name: 'Липа Мебели' });
  let b = c.block('липа'); ok(b.startsWith('КЛИЕНТЪТ: Липа Мебели\nЗа какво е: ') && has(b, 'ПРАВИЛА НА МАРКАТА (спазвай ги)\nНа вие.', '- Сайт: https://lipa.primer.bg/', 'КОНКУРЕНТИ\nЕла'), 'блокът за бота', b); c.save({ name: 'Празен' }); ok(c.block('Празен') === '', 'празно досие не дава блок');
  ok(/^КЛИЕНТИ \(пиши името точно така\): Липа Мебели \(още: .*Липа.*\); Празен$/.test(c.promptLine()), 'имената за Jarvis', c.promptLine()); ok(core.ch > 0, 'екранът се обновява');
  ok(c.off(l.id, false) === '' && get('Липа Мебели').gone && c.block('липа') === '' && !c.promptLine().includes('Липа') && c.name('липа') === 'Липа Мебели', 'в архива: не се ползва, но името се помни'); ok(/Той е в архива/.test(c.save({ name: 'Липа' })), 'не се прави втори със същото име'); ok(c.off(l.id, true) === '' && !get('Липа Мебели').gone && c.off('няма', true), 'връщане');

  /* предложение от бот */
  const t = task(db, { client: 'липа', status: 'run', bot: 'strat' }), s0 = JSON.stringify(c.state()); let r = c.card(t, { about: 'Мебели\nДоставка до 21 дни', rules: 'на ВИЕ', links: [{ name: 'Сайт', url: 'https://lipa.primer.bg/' }, { name: 'Акаунт', url: 'https://ads.primer.bg/1' }], rivals: '' });
  ok(r.title === 'Досието на Липа Мебели' && /Написаното досега остава/.test(r.body) && has(r.body, 'Доставка до 21 дни', 'https://ads.primer.bg/1') && none(r.body, 'lipa.primer.bg', 'на ВИЕ') && typeof r.patch === 'string', 'показва само новото, с целите адреси', r); ok(JSON.stringify(c.state()) === s0, 'без „да“ нищо не се записва');
  c.save({ id: l.id, rules: 'На вие.\nБез жаргон.' }); ok(c.apply(r.patch, 'липа') === true && get('Липа Мебели').about === 'Мебели\nДоставка до 21 дни' && get('Липа Мебели').rules === 'На вие.\nБез жаргон.' && get('Липа Мебели').links.length === 4 && get('Липа Мебели').rivals === 'Ела', 'добавя под написаното, празното не трие', c.state()); const s1 = JSON.stringify(c.state()); ok(c.apply(JSON.parse(r.patch), 'Липа Мебели') === true && JSON.stringify(c.state()) === s1, 'второ прилагане не повтаря');
  ok(c.card(t, { about: 'Мебели', rivals: 'ела' }).e === 'Няма нищо ново за досието.' && c.card(t, {}).e && c.card(t, null).e, 'без нищо ново'); ok(/чужд текст/.test(c.card({ ...t, safe: 1 }, { about: 'x' }).e) && /без клиент/.test(c.card({ ...t, client: '' }, { about: 'x' }).e), 'затворена задача и задача без клиент'); ok(/https/.test(c.card(t, { links: [{ name: 'X', url: 'file:///x' }] }).e) && /Заедно с това/.test(c.card(t, { about: 'я'.repeat(1990) }).e), 'лоша връзка и твърде дълго');
  ok(c.apply('{лошо', 'липа') === false && c.apply(JSON.stringify({ links: [{ name: 'x', url: 'javascript:1' }] }), 'липа') === false && c.apply('{"about":"x"}', '') === false && JSON.stringify(c.state()) === s1, 'повредена промяна не минава');
  r = c.card(task(db, { client: 'Чисто нов' }), { about: 'Кафе' }); ok(/всички ботове/.test(r.body) && c.apply(r.patch, 'Чисто нов') && get('Чисто нов').about === 'Кафе', 'клиент без досие получава ново');
  ok(c.fill(l.id) === '' && made[0].client === 'Липа Мебели' && made[0].bot === 'strat' && /client_card/.test(made[0].brief) && /Вече се попълва/.test(c.fill(l.id)) && made.length === 1, 'попълване от Drive, без втора задача'); ok(c.fill('Само име') === '' && made[1].client === 'Само име' && c.fill('') !== '', 'и за клиент без досие');
  const key = clientKey(db); ok(key('ЛИПА ООД') === key('Липа Мебели') && key('Липа') !== key('Празен') && key('') === '' && key(null) === '', 'един ключ за един клиент');
}

/* ---------- 4. Поправките ---------- */
{
  const { db, lessons, clients } = kit(fresh()), t = task(db, { client: 'Липа Мебели' }), now = () => lessons.block(task(db, { client: 'липа мебели', status: 'run' })), lines = s => s.split('\n').filter(l => l.startsWith('- '));
  for (const x of ['не', 'ок', 'друго', 'Не ми харесва.', 'Опитай пак', 'Виж новите файлове.', 'Задачата е прибрана', '890', 'сложи цена 890', 'Сложи цена 890 лв вместо 980 лв', 'до 25.12', 'Паролата е котка123', 'Обади се на 0888 123 456', '+359 888 123 456 е верният', 'пиши на ivan@primer.bg', 'ключът е sk-ab12cd34ef56gh78ij90', '???????????']) fixed(db, t, x); ok(now() === '', 'празни, еднократни и тайни бележки не се помнят', now());
  fixed(db, t, 'Не го пускай сега изобщо', { tool: 'mcp__meta__publish', kind: 'publish' }); fixed(db, t, 'Бюджетът ми се вижда голям', { kind: 'budget', status: 'rejected' }); fixed(db, t, 'Одобрено с бележка към текста', { status: 'approved' }); fixed(db, t, 'Прибрана по друг повод вчера', { mute: 1, status: 'rejected' }); ok(now() === '', 'действия, бюджети и одобрени не са поправки', now());
  const old = fixed(db, t, 'По-кратко, до 90 думи и без възклицателни.'); fixed(db, t, 'По-кратко, до 60 думи и без възклицателни'); fixed(db, t, 'Ключовите думи да са в заглавието', { kind: 'offer', status: 'rejected' }); lessons.add({ task: t.id, client: 'Липа Мебели', bot: 'copy', text: 'Включи и\nдоставката   в текста', safe: 0 });
  let r = now(); ok(r.startsWith('КАКВО Е ПОПРАВЯЛ СЕМИР ДОСЕГА') && /не е разрешение за публикуване/.test(r) && lines(r).length === 3, 'три различни поправки', r); ok(has(r, '- Текстове: „По-кратко, до 60 думи', '- Оферти, отказано: „Ключовите думи', '- Готова работа: „Включи и доставката в текста“') && none(r, '90 думи'), 'повторената е една, най-новата', r);
  let l = lessons.list('ЛИПА МЕБЕЛИ'); ok(l.length === 3 && l.every(x => 'k,id,text,at' === Object.keys(x).join()) && l.some(x => x.k === 'f') && !lessons.list('').length && !lessons.list('Друг').length, 'списъкът за екрана', l);
  const a = l.find(x => /60 думи/.test(x.text)); ok(lessons.mute(a.k, a.id) === '' && !/думи и без/.test(now()) && db.get('SELECT mute FROM approvals WHERE id=?', old).mute === 1, '„Не го помни“ маха и по-старите повторения', now()); const f = l.find(x => x.k === 'f'); lessons.mute('f', f.id); ok(lessons.list('Липа Мебели').length === 1 && lessons.mute('f', f.id) && lessons.mute('x', 'y'), 'и бележките по готова работа', lessons.list('Липа Мебели'));
  for (let i = 0; i < 9; i++) fixed(db, t, `Поправка с различни думи ${'абвгдежзи'[i].repeat(4)} ${'много '.repeat(60)}`); r = now(); ok(lines(r).length === 6 && lines(r).every(x => x.length < 260) && r.length < 1900, 'най-много шест, скъсени', lines(r).length);
  const g = task(db, { client: '' }); for (let i = 0; i < 8; i++) fixed(db, g, `Обща бележка ${'абвгдежзи'[i].repeat(5)} за всички`); ok(lines(now()).every(x => !x.includes('Обща')), 'поправките на клиента са преди общите');
  clients.save({ name: 'Липа', alias: 'Липа Мебели' }); ok(lessons.list('Липа').length > 0, 'след друго име в досието поправките остават'); lessons.add({ task: '', text: '  ' }); ok(!db.get("SELECT 1 FROM fixes WHERE trim(text)=''"), 'празна бележка не се пише');
}

/* ---------- 5. Редакция и архив ---------- */
{
  const db = fresh(), { core, made } = kit(db); let now = { date: '2026-12-28', time: '08:00', day: 0 }; const local = at => at === undefined ? now : { date: new Date(at).toISOString().slice(0, 10), time: '09:00', day: 0 }, added = [];
  const e = makeEdit(db, { ...core, createTask: o => { made.push(o); return task(db, { title: o.title, by: o.by, sched: o.sched, status: 'queue', created: Date.now() }); }, bot: i => db.get('SELECT * FROM bots WHERE id=?', i ?? ''), local, addSchedule: o => { added.push(o); return ''; }, same });
  db.insert('schedules', { id: 'w', day: 0, time: '09:00', title: 'Отчет', brief: 'Старият бриф', bot: 'meta', client: 'Липа', on_: 1, last: '' }); const w = () => db.get("SELECT * FROM schedules WHERE id='w'");
  ok(e.weekSave({ id: 'w', day: 0, time: '09:00', title: 'Отчет за Липа', brief: 'Нов бриф', bot: 'copy', client: '' }) === '' && w().title === 'Отчет за Липа' && w().brief === 'Нов бриф' && w().bot === 'copy' && w().client === '' && w().last === '' && w().on_ === 1, 'смяна на текста не мести графика', w());
  ok(e.weekSave({ id: 'w', time: '07:30' }) === '' && w().last === now.date && w().brief === 'Нов бриф' && w().day === 0, 'по-ранен час днес не тръгва веднага', w()); ok(e.weekSave({ id: 'w', time: '10:00' }) === '' && w().last === '', 'по-късен час тръгва днес', w());
  db.update('schedules', 'w', { last: now.date }); now = { ...now, time: '10:05' }; const by = task(db, { by: 'График', sched: 'w', created: Date.parse('2026-12-28T10:00:00Z') }); e.weekSave({ id: 'w', time: '12:00' }); ok(w().last === now.date, 'ако графикът вече я е пускал днес, не тръгва втори път', w()); db.update('tasks', by.id, { created: Date.parse('2026-12-27T10:00:00Z') }); e.weekSave({ id: 'w', time: '13:00' }); ok(w().last === '', 'вчерашното пускане не пречи', w());
  for (const b of [{ time: '25:00' }, { day: 9 }, { day: '' }, { title: ' ' }]) ok(/ден, час/.test(e.weekSave({ id: 'w', ...b })), 'грешен ред', b); ok(e.weekSave({ id: 'няма', time: '09:00' }) && w().time === '13:00', 'липсващ ред'); e.weekSave({ day: 1, time: '09:00', title: 'Нов', brief: 'x', client: 'Липа' }); ok(added.length === 1 && added[0].on === 1, 'без номер е нов ред', added);
  const last = w().last; ok(e.weekRun('w') === '' && e.weekRun('w') === '' && made.length === 1 && made[0].sched === 'w' && made[0].brief === 'Нов бриф' && w().last === last, '„Пусни сега“ веднъж и без да пречи на графика', made); ok(e.weekRun('няма') !== '', 'няма какво да пусне');

  const m = mem(db, 'Доставката е 21 дни', { client: 'Липа' }); ok(e.memSave({ id: m, text: ' Доставката е 14 дни ' }) === '', 'поправен запис'); const act = db.all("SELECT * FROM memory WHERE text LIKE 'Доставката%' AND archived=0"); ok(act.length === 1 && act[0].text === 'Доставката е 14 дни' && act[0].client === 'Липа' && act[0].source === 'Семир' && db.get('SELECT archived FROM memory WHERE id=?', m).archived === 1, 'един действащ и един в архива', act);
  ok(e.memSave({ id: m, text: 'Доставката е 14 дни' }) === '' && e.memSave({ id: m, text: 'Доставката е 7 дни' }).includes('вече е сменен') && db.all("SELECT 1 FROM memory WHERE text LIKE 'Доставката%'").length === 2, 'второ натискане и стар екран'); const m2 = mem(db, 'Друго нещо'); ok(e.memSave({ id: m2, text: 'доставката Е 14 дни.', client: 'липа' }) === 'Това вече е в паметта.' && e.memSave({ id: m2, text: '' }) && e.memSave({ id: m2, text: 'я'.repeat(601) }).includes('601') && e.memSave({ id: 'x', text: 'y' }) && e.memSave({ id: m2, text: 'Друго нещо' }) === '', 'повторено, празно и дълго');

  const route = db.get("SELECT * FROM rules WHERE type='route'").id; db.insert('rules', { id: 'au', type: 'auto', kind: 'copy', text: 'Текстове за всички клиенти' }); ok(e.ruleSave({ id: route, text: 'Видеото отива на Настолния' }) === '' && db.get('SELECT text FROM rules WHERE id=?', route).text === 'Видеото отива на Настолния', 'правило'); ok(e.ruleSave({ id: 'au', text: 'x' }) && e.ruleSave({ id: route, text: '' }) && e.ruleSave({ id: route, text: 'я'.repeat(201) }) && e.ruleSave({ id: 'няма', text: 'x' }), 'какво не става');
  ok(e.ruleArchive('au') === '' && db.get("SELECT * FROM rules WHERE id='au'").on_ === 0 && e.archive('rules').length === 1 && e.archive('rules')[0].d === 'Без да ме питаш', 'правило в архива е и спряно'); let r = e.restore('rules', 'au'); ok(/спряно/.test(r.text) && db.get("SELECT gone,on_ FROM rules WHERE id='au'").on_ === 0 && !e.archive('rules').length, 'връща се спряно', r); db.update('rules', 'au', { on_: 1 }); ok(e.restore('rules', 'au').text === 'Вече е върнато.' && db.get("SELECT on_ FROM rules WHERE id='au'").on_ === 1, 'второ натискане не спира вече пуснатото'); e.ruleArchive('au'); db.insert('rules', { id: 'au2', type: 'auto', kind: 'copy', text: 'ново' }); ok(e.restore('rules', 'au').e === 'Такова правило вече има.', 'вече има такова');

  ok(e.archive('mem').some(x => x.id === m && x.t === 'Доставката е 21 дни' && x.d === 'Липа' && x.at > 0) && e.restore('mem', m).text === 'Върнато е в паметта.' && !e.archive('mem').some(x => x.id === m), 'памет от архива'); db.update('memory', m, { archived: 1 }); mem(db, 'доставката е 21 дни', { client: 'Липа' }); ok(e.restore('mem', m).e === 'Това вече е в паметта.', 'същото вече го има');
  db.update('schedules', 'w', { gone: 1, on_: 0, bot: 'изчезнал' }); ok(e.archive('week')[0].d === 'понеделник в 13:00' && e.weekSave({ id: 'w', time: '09:00' }) && e.weekRun('w'), 'архивиран ред', e.archive('week')); r = e.restore('week', 'w'); ok(/Бизнес стратег/.test(r.text) && w().bot === 'strat' && w().gone === 0 && w().on_ === 0, 'редът се връща спрян и с бот, който го има', r); db.insert('autos', { id: 'a', name: 'Сигнал', trig: '{"type":"hook","key":"таен"}', act: '{}', gone: 1, on_: 0, created: 5 }); ok(e.archive('autos')[0].t === 'Сигнал' && /спряно/.test(e.restore('autos', 'a').text) && /таен/.test(db.get("SELECT trig FROM autos WHERE id='a'").trig), 'автоматизацията пази адреса си'); ok(e.restore('users', 'a').e && e.restore('mem', 'няма').e && !e.archive('users').length && !e.archive('constructor').length && e.restore('constructor', 'a').e, 'непознат архив');

  const bots = () => db.get("SELECT * FROM bots WHERE id='copy'"); db.update('bots', 'copy', { model: 'opus' }); ok(e.botSave({ id: 'copy', instr: 'Пиши кратко', tier: 'light', provider: 'claude', kind: 'air' }) === '' && bots().model === 'opus' && bots().tier === 'light' && bots().n === 'Копирайтър', 'старият вид на заявката работи'); ok(e.botSave({ id: 'copy', n: ' Автор ', d: 'Пише всичко.', provider: 'codex' }) === '' && bots().n === 'Автор' && bots().d === 'Пише всичко.' && bots().model === '' && bots().instr === 'Пиши кратко', 'име, описание и нов ИИ', bots());
  for (const b of [{ n: ' ' }, { n: 'я'.repeat(41) }, { n: 'META БОТ' }, { n: 'Семир' }, { d: '' }, { instr: ' ' }]) ok(e.botSave({ id: 'copy', ...b }) !== '', 'не става: ' + JSON.stringify(b)); ok(e.botSave({ id: 'няма' }) === 'Няма такъв бот.' && bots().n === 'Автор', 'и нищо не е сменено');
}

console.log(bad ? `✗ ${bad} от ${n} не минаха` : `✓ Знание: ${n} проверки минаха`); process.exit(bad ? 1 : 0);
