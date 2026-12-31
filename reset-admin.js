'use strict';
// اگر رمز مدیر را فراموش کردید: اول سرور را ببندید (Ctrl+C) و بعد بزنید: node reset-admin.js
const path = require('path');
const openDb = require('./lib/db');
const seed = require('./lib/seed');

const db = openDb(process.env.DATA_DIR || path.join(__dirname, 'data'), seed);
db.data.admin = seed().admin;
for (const [key, s] of Object.entries(db.data.sessions)) if (s.kind === 'admin') delete db.data.sessions[key];
db.save();
console.log('Admin reset. Username: admin  Password: ' + (process.env.ADMIN_PASSWORD || seed.DEFAULT_ADMIN_PASSWORD));
