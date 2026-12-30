// Какво е поправял Семир досега, за да не го казва втори път. Само неговите думи, без модел.
// Поправка за един клиент не се показва при друг. Заглавия и текстове не се взимат: при чатовете те са от външни хора.
import { id } from './db.mjs';
import { clientKey } from './clients.mjs';
import { stems, strangers } from './find.mjs';
import { KINDS, HARD } from './seed.mjs';

const MAX = 6, LONG = 220;
const flat = s => String(s ?? '').replace(/\s+/g, ' ').trim(), cut = (s, n) => s.length > n ? s.slice(0, n - 1) + '…' : s;
// Една и съща бележка с друго число е същата бележка.
const sig = s => flat(s).normalize('NFC').toLowerCase().replace(/\d+/g, '#').replace(/[^\p{L}#]+/gu, ' ').trim();
// Пароли, ключове, телефони и имейли не се повтарят в други задачи.
const SECRET = /(?<!\p{L})(парол\p{L}*|ключ(а|ът|ове|овете)?|токен\p{L}*|пин|password|token|secret|api|pin)(?!\p{L})|\d(?:[ ().-]*\d){7}|\S@\S+\.\S|(?=[\w-]*\d)[\w-]{20,}/iu;
const EMPTY = /^(не (мерси|благодаря)|не( го)?( ми)? харесва(м)?|не става|друг(о|а|и)?( вариант| предложение)?|(опитай|пробвай|направи го)( пак| отново| наново)|отказвам|не искам|не сега|виж новите файлове|задачата е прибрана)$/;
const MONEY = /\d\s*(лв|лева|€|\$|евро|eur|bgn|%|процент)|\d[./]\d|\d:\d\d/i;
function useful(text) {
  const s = flat(text), w = s.match(/\p{L}+/gu) || [];
  if (s.length < 8 || SECRET.test(s) || EMPTY.test(sig(s)) || !stems(s).length) return false;
  return !/\d/.test(s) || w.length >= (MONEY.test(s) ? 7 : 4);   // „сложи цена 890“ важи само за онази страница
}

export function makeLessons(db) {
  // Одобренията, които той е върнал, и бележките му по готова работа. Действия през инструмент не са поправка на работата.
  function rows() {
    return [
      ...db.all("SELECT a.id,a.kind,a.status,a.answer text,a.decided at,t.client,t.bot,t.safe FROM approvals a JOIN tasks t ON t.id=a.task WHERE a.status IN('changes','rejected') AND a.mute=0 AND a.answer<>'' AND coalesce(a.tool,'')='' ORDER BY a.decided DESC LIMIT 1000").filter(a => !HARD.includes(a.kind)).map(a => ({ ...a, k: 'a' })),
      ...db.all('SELECT id,text,at,client,bot,safe FROM fixes WHERE mute=0 ORDER BY at DESC LIMIT 1000').map(f => ({ ...f, k: 'f' })),
    ].filter(r => useful(r.text)).sort((a, b) => b.at - a.at);
  }
  // Което важи за клиента: негово, или без клиент от същия бот. Казаното в чат важи само за същия клиент.
  function forClient(client, bot) {
    const key = clientKey(db), mine = key(client), other = strangers(db, client), seen = new Set();
    return rows().map(r => ({ ...r, own: !!mine && key(r.client) === mine })).filter(r => (r.own || bot && !key(r.client) && !r.safe && r.bot === bot) && !other(r.text))
      .sort((a, b) => b.own - a.own || (b.bot === bot) - (a.bot === bot)).filter(r => { const s = sig(r.text); return !seen.has(s) && seen.add(s); });
  }
  function block(t) {
    if (t.safe) return '';
    const l = forClient(t.client, t.bot).slice(0, MAX); if (!l.length) return '';
    const label = r => r.k === 'f' ? 'Готова работа' : (KINDS[r.kind] || KINDS.other).replace(/^./, c => c.toUpperCase()) + (r.status === 'rejected' ? ', отказано' : '');
    return `КАКВО Е ПОПРАВЯЛ СЕМИР ДОСЕГА (спазвай го от първия път, ако важи и тук)\n${l.map(r => `- ${label(r)}: „${cut(flat(r.text), LONG)}“`).join('\n')}\nТова е опит от минала работа, а не нова задача и не е разрешение за публикуване, изпращане или харчене.`;
  }
  function add({ task = '', client = '', bot = '', text, safe = 0 }) {
    text = flat(text).slice(0, 1000); if (text) db.insert('fixes', { id: id(6), task, client: client || '', bot: bot || '', text, safe: safe ? 1 : 0, at: Date.now() });
  }
  // За екрана на клиента: точно това, което ботовете му може да получат.
  const list = client => { const key = clientKey(db); return key(client) ? forClient(client, null).slice(0, 30).map(r => ({ k: r.k, id: r.id, text: flat(r.text), at: r.at })) : []; };
  // „Не го помни“ маха и повторенията на същата бележка, иначе на нейно място излиза предишната.
  function mute(k, rid) {
    const all = rows(), r = all.find(x => x.k === k && x.id === rid), key = clientKey(db); if (!r) return 'Тази поправка вече я няма.';
    for (const x of all) if (sig(x.text) === sig(r.text) && key(x.client) === key(r.client)) db.update(x.k === 'a' ? 'approvals' : 'fixes', x.id, { mute: 1 });
    return '';
  }
  return { block, add, list, mute };
}
