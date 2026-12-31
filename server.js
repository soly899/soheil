'use strict';
// سرور فروشگاه vssm — بدون نیاز به npm install. اجرا: node server.js
const http = require('http');
const fs = require('fs');
const path = require('path');
const openDb = require('./lib/db');
const seed = require('./lib/seed');
const { createSessions, createLimiter } = require('./lib/auth');
const { HttpError, fail } = require('./lib/util');

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '127.0.0.1';
const PUBLIC = path.join(__dirname, 'public');
const DATA = process.env.DATA_DIR || path.join(__dirname, 'data');

const db = openDb(DATA, seed);
const routes = [];
const route = (method, pattern, handler) => routes.push({
  method,
  re: new RegExp('^' + pattern.replace(/\./g, '\\.').replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$'),
  handler,
});
const app = {
  db,
  route,
  uploads: path.join(DATA, 'uploads'),
  sessions: createSessions(db),
  loginLimit: createLimiter(8, 5 * 60e3),
  contactLimit: createLimiter(5, 10 * 60e3),
  signupLimit: createLimiter(10, 60 * 60e3),
};
require('./lib/shop-routes')(app);
require('./lib/admin-routes')(app);

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp',
  '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8',
};
const PAGES = { '/': '/index.html', '/account': '/account.html', '/checkout': '/checkout.html', '/admin': '/admin.html' };

function sendJson(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
}

function sendFile(res, root, rel) {
  const base = path.resolve(root);
  const file = path.resolve(base, '.' + rel);
  const type = TYPES[path.extname(file).toLowerCase()];
  const notFound = () => { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('صفحه پیدا نشد'); };
  if (!file.startsWith(base + path.sep) || !type) return notFound();
  fs.readFile(file, (err, content) => {
    if (err) return notFound();
    const cache = /\.(woff2|jpg|png|webp)$/.test(file) ? 'public, max-age=86400' : 'no-cache';
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': cache });
    res.end(content);
  });
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 4 * 1024 * 1024) { reject(new HttpError(413, 'حجم اطلاعات زیاد است.')); req.destroy(); return; }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {};
        resolve(body && typeof body === 'object' ? body : {});
      } catch { reject(new HttpError(400, 'اطلاعات ارسالی خوانا نیست.')); }
    });
    req.on('error', reject);
  });
}

const parseCookies = (header = '') => Object.fromEntries(
  header.split(';').map((part) => part.trim().split('=')).filter((p) => p.length === 2),
);

async function handleApi(req, res, pathname) {
  const match = routes.find((r) => r.method === req.method && r.re.test(pathname));
  if (!match) fail(404, 'پیدا نشد.');
  let body = {};
  if (req.method !== 'GET') {
    const origin = req.headers.origin;
    if (origin && new URL(origin).host !== req.headers.host) fail(403, 'درخواست نامعتبر است.');
    if (!String(req.headers['content-type']).startsWith('application/json')) fail(415, 'درخواست نامعتبر است.');
    body = await readBody(req);
  }
  const cookies = parseCookies(req.headers.cookie);
  const context = {
    body,
    cookies,
    params: pathname.match(match.re).groups || {},
    ip: req.socket.remoteAddress,
    setCookie(name, value, days) {
      const secure = process.env.SECURE_COOKIE ? '; Secure' : '';
      res.setHeader('Set-Cookie', `${name}=${value}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${days * 86400}${secure}`);
    },
  };
  const result = await match.handler(context);
  if (result && result.csv !== undefined) {
    res.writeHead(200, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${result.name}"`,
      'Cache-Control': 'no-store',
    });
    res.end(result.csv);
    return;
  }
  sendJson(res, 200, result || { ok: true });
}

const server = http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('Content-Security-Policy',
    "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
  try {
    const pathname = decodeURIComponent(req.url.split('?')[0]);
    if (pathname.startsWith('/api/')) await handleApi(req, res, pathname);
    else if (req.method !== 'GET' && req.method !== 'HEAD') sendJson(res, 405, { error: 'مجاز نیست.' });
    else if (pathname.startsWith('/uploads/')) sendFile(res, app.uploads, pathname.slice('/uploads'.length));
    else sendFile(res, PUBLIC, PAGES[pathname] || pathname);
  } catch (err) {
    if (!(err instanceof HttpError)) console.error(err);
    if (!res.headersSent) sendJson(res, err.status || 500, { error: err instanceof HttpError ? err.message : 'خطایی در سرور رخ داد.' });
  }
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') console.error(`پورت ${PORT} مشغول است. سرور قبلی را ببندید یا پورت دیگری بدهید.`);
  else console.error(err.message);
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  console.log(`\n  vssm is running`);
  console.log(`  Shop:  http://127.0.0.1:${PORT}`);
  console.log(`  Admin: http://127.0.0.1:${PORT}/admin\n`);
});
