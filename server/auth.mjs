// Вход: парола + код от приложение (TOTP). Кодът за първо настройване се вижда само на сървъра.
import { randomBytes, scryptSync, timingSafeEqual, createHash, createHmac } from 'node:crypto';
import { writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

export const sha = s => createHash('sha256').update(s).digest('hex');
const same = (a, b) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const b32 = buf => { let bits = '', out = ''; for (const b of buf) bits += b.toString(2).padStart(8, '0'); for (let i = 0; i < bits.length; i += 5) out += B32[parseInt(bits.slice(i, i + 5).padEnd(5, '0'), 2)]; return out; };
const unb32 = s => { let bits = ''; for (const c of s) bits += B32.indexOf(c).toString(2).padStart(5, '0'); return Buffer.from(bits.match(/.{8}/g).map(x => parseInt(x, 2))); };
export function totpAt(secret, step) {
  const c = Buffer.alloc(8); c.writeBigUInt64BE(BigInt(step));
  const h = createHmac('sha1', unb32(secret)).update(c).digest(), o = h[19] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, '0');
}

export function makeAuth(db, dir) {
  const fails = new Map(), codeFile = join(dir, 'KOD-ZA-NASTROIVANE.txt');
  if (!db.cfg('auth')) {
    let code = db.cfg('setup_code');
    if (!code) { code = randomBytes(8).toString('hex').match(/.{4}/g).join('-'); db.set('setup_code', code); }
    writeFileSync(codeFile, code + '\n', { mode: 0o600 });
  }
  const pwHash = (pw, salt) => scryptSync(pw, Buffer.from(salt, 'hex'), 32, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }).toString('hex');
  function blocked(ip) { const f = fails.get(ip); if (f && f.t < Date.now()) fails.delete(ip); return (fails.get(ip)?.n || 0) >= 8; }
  function fail(ip) { const f = fails.get(ip) || { n: 0 }; f.n++; f.t = Date.now() + 15 * 60e3; fails.set(ip, f); if (fails.size > 5000) fails.clear(); }
  // Един код важи само веднъж. 'used': верен е, но вече е ползван, например на другото устройство преди секунди.
  function checkTotp(secret, code) {
    const now = Math.floor(Date.now() / 30e3), last = db.cfg('totp_last', 0), hit = [now, now - 1, now + 1].filter(s => same(totpAt(secret, s), String(code || '').replace(/\D/g, ''))), s = hit.find(s => s > last);
    if (s) db.set('totp_last', s); return s ? 'ok' : hit.length ? 'used' : '';
  }
  function session() { const t = randomBytes(32).toString('base64url'); db.run('DELETE FROM sessions WHERE exp<?', Date.now()); db.run('INSERT INTO sessions(hash,exp) VALUES(?,?)', sha(t), Date.now() + 30 * 864e5); return t; }
  return {
    ready: () => !!db.cfg('auth'),
    blocked, fail,
    start(ip, code, pw) {
      if (db.cfg('auth')) return { e: 'Вече е настроено.' };
      if (!same(String(code || '').trim().toLowerCase(), db.cfg('setup_code'))) { fail(ip); return { e: 'Кодът за настройване не е верен.' }; }
      if (String(pw || '').length < 10) return { e: 'Паролата трябва да е поне 10 знака.' };
      const salt = randomBytes(16).toString('hex'), secret = b32(randomBytes(20));
      db.set('auth_new', { salt, hash: pwHash(pw, salt), secret });
      return { secret, uri: `otpauth://totp/Jarvis:Semir?secret=${secret}&issuer=Jarvis` };
    },
    confirm(ip, code, totp) {
      if (db.cfg('auth')) return { e: 'Вече е настроено. Влез с паролата си и със следващия код.' };   // второ натискане: не е грешен опит
      const a = db.cfg('auth_new');
      if (!a || !same(String(code || '').trim().toLowerCase(), db.cfg('setup_code'))) { fail(ip); return { e: 'Започни настройването отначало.' }; }
      if (checkTotp(a.secret, totp) !== 'ok') { fail(ip); return { e: 'Кодът от приложението не съвпада. Изчакай следващия и опитай пак.' }; }
      db.set('auth', a); db.run("DELETE FROM settings WHERE k IN('auth_new','setup_code')"); rmSync(codeFile, { force: true });
      return { token: session() };
    },
    login(ip, pw, totp) {
      const a = db.cfg('auth');
      if (!a) return { e: 'Още не е настроено.' };
      const ok = same(pwHash(String(pw || ''), a.salt), a.hash) && checkTotp(a.secret, totp);
      if (ok === 'used') return { e: 'Този код вече е използван. Изчакай следващия (до 30 секунди) и опитай пак.' };
      if (!ok) { fail(ip); return { e: 'Паролата или кодът не са верни.' }; }
      fails.delete(ip); return { token: session() };
    },
    valid: t => !!t && !!db.get('SELECT 1 FROM sessions WHERE hash=? AND exp>?', sha(t), Date.now()),
    logout: t => db.run('DELETE FROM sessions WHERE hash=?', sha(t || '')),
  };
}
