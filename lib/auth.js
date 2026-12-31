'use strict';
const crypto = require('crypto');
const { fail } = require('./util');

// رمزها فقط به صورت هش (scrypt) ذخیره می‌شوند
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  return { salt, hash: crypto.scryptSync(password, salt, 64).toString('hex') };
}

function checkPassword(password, record) {
  const actual = crypto.scryptSync(String(password), record.salt, 64);
  const expected = Buffer.from(record.hash, 'hex');
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

function createSessions(db) {
  const key = (token) => crypto.createHash('sha256').update(String(token)).digest('hex');
  return {
    create(kind, id, days) {
      const now = Date.now();
      for (const [k, s] of Object.entries(db.data.sessions)) if (s.expires < now) delete db.data.sessions[k];
      const token = crypto.randomBytes(32).toString('hex');
      db.data.sessions[key(token)] = { kind, id, expires: now + days * 86400e3 };
      db.save();
      return token;
    },
    get(token, kind) {
      const s = token && db.data.sessions[key(token)];
      return s && s.kind === kind && s.expires > Date.now() ? s : null;
    },
    destroy(token) {
      if (!token) return;
      delete db.data.sessions[key(token)];
      db.save();
    },
    revoke(kind, id) {
      for (const [k, s] of Object.entries(db.data.sessions)) if (s.kind === kind && s.id === id) delete db.data.sessions[k];
      db.save();
    },
  };
}

// جلوگیری از حدس زدن پشت‌سرهم رمز
function createLimiter(max, windowMs) {
  const hits = new Map();
  return {
    check(k) {
      const r = hits.get(k);
      if (r && r.until > Date.now() && r.count >= max) fail(429, 'تعداد تلاش‌ها زیاد شد. چند دقیقه بعد دوباره امتحان کنید.');
    },
    add(k) {
      let r = hits.get(k);
      if (!r || r.until < Date.now()) r = { count: 0, until: Date.now() + windowMs };
      r.count += 1;
      hits.set(k, r);
    },
    reset(k) { hits.delete(k); },
  };
}

module.exports = { hashPassword, checkPassword, createSessions, createLimiter };
