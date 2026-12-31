'use strict';
// مسیرهای پنل مدیریت
const fs = require('fs');
const path = require('path');
const { hashPassword, checkPassword } = require('./auth');
const { fail, digits, text, required, int, password, newId, restock } = require('./util');
const { DEFAULT_ADMIN_PASSWORD } = require('./seed');

const ORDER_STATUS = ['new', 'processing', 'shipped', 'delivered', 'cancelled'];
const PAY_STATUS = ['unpaid', 'pending', 'paid', 'rejected', 'refunded'];

module.exports = function adminRoutes({ db, route, sessions, loginLimit, uploads }) {
  function requireAdmin(c, { allowDefaultPassword = false } = {}) {
    if (!sessions.get(c.cookies.asid, 'admin')) fail(401, 'وارد پنل مدیریت شوید.');
    if (db.data.admin.mustChange && !allowDefaultPassword) fail(403, 'ابتدا رمز پیش‌فرض را عوض کنید.');
  }
  // همه‌ی مسیرهای زیر به ورود مدیر نیاز دارند
  const admin = (method, url, handler) => route(method, '/api/admin' + url, (c) => { requireAdmin(c); return handler(c); });

  const login = (c) => c.setCookie('asid', sessions.create('admin', 'admin', 1), 1);
  const me = () => ({ username: db.data.admin.username, mustChange: db.data.admin.mustChange });

  route('POST', '/api/admin/login', (c) => {
    const key = `admin:${c.ip}`;
    loginLimit.check(key);
    const ok = checkPassword(digits(c.body.password), db.data.admin);
    if (!ok || text(c.body.username, 40) !== db.data.admin.username) {
      loginLimit.add(key);
      fail(401, 'نام کاربری یا رمز درست نیست.');
    }
    loginLimit.reset(key);
    login(c);
    return me();
  });

  route('POST', '/api/admin/logout', (c) => {
    sessions.destroy(c.cookies.asid);
    c.setCookie('asid', '', 0);
  });

  route('GET', '/api/admin/me', (c) => { requireAdmin(c, { allowDefaultPassword: true }); return me(); });

  route('PUT', '/api/admin/credentials', (c) => {
    requireAdmin(c, { allowDefaultPassword: true });
    const key = `admin:${c.ip}`;
    loginLimit.check(key);
    if (!checkPassword(digits(c.body.currentPassword), db.data.admin)) {
      loginLimit.add(key);
      fail(400, 'رمز فعلی درست نیست.');
    }
    const username = required(c.body.username, 'نام کاربری', 40);
    if (username.length < 3) fail(400, 'نام کاربری دست‌کم ۳ نویسه باشد.');
    const next = password(c.body.newPassword, 8);
    if (next === DEFAULT_ADMIN_PASSWORD) fail(400, 'رمزی متفاوت از رمز پیش‌فرض انتخاب کنید.');
    db.data.admin = { username, ...hashPassword(next), mustChange: false };
    sessions.revoke('admin', 'admin');
    login(c);
    return me();
  });

  // ---------- داشبورد ----------
  const withCustomer = (o) => {
    const u = db.data.users.find((x) => x.id === o.userId);
    return { ...o, customer: u ? { name: u.name, phone: u.phone } : { name: 'حذف‌شده', phone: '' } };
  };
  const sum = (list) => list.reduce((s, o) => s + o.total, 0);
  const day = (time) => new Date(time).toLocaleDateString('en-CA');

  admin('GET', '/stats', () => {
    const { orders, users, messages, products } = db.data;
    const live = orders.filter((o) => o.status !== 'cancelled');
    const chart = [];
    for (let i = 13; i >= 0; i -= 1) {
      const time = Date.now() - i * 86400e3;
      chart.push({ time, total: sum(live.filter((o) => day(o.createdAt) === day(time))) });
    }
    const sold = new Map();
    live.forEach((o) => o.items.forEach((l) => sold.set(l.name, (sold.get(l.name) || 0) + l.qty)));
    return {
      sales: sum(live),
      collected: sum(live.filter((o) => o.payment.status === 'paid')),
      orders: live.length,
      newOrders: orders.filter((o) => o.status === 'new').length,
      pendingPayments: orders.filter((o) => o.payment.status === 'pending').length,
      users: users.length,
      unreadMessages: messages.filter((m) => !m.read).length,
      lowStock: products.filter((p) => p.stock !== null && p.stock <= 5).map((p) => ({ name: p.name, stock: p.stock })),
      top: [...sold].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([name, qty]) => ({ name, qty })),
      chart,
      recent: orders.slice(-6).reverse().map(withCustomer),
    };
  });

  // ---------- فروش و پرداخت ----------
  admin('GET', '/orders', () => ({ orders: db.data.orders.map(withCustomer).reverse() }));

  admin('PUT', '/orders/:id', (c) => {
    const order = db.data.orders.find((o) => o.id === c.params.id) || fail(404, 'سفارش پیدا نشد.');
    const { status, paymentStatus, adminNote } = c.body;
    if (status !== undefined && !ORDER_STATUS.includes(status)) fail(400, 'وضعیت نامعتبر است.');
    if (paymentStatus !== undefined && !PAY_STATUS.includes(paymentStatus)) fail(400, 'وضعیت پرداخت نامعتبر است.');
    if (status !== undefined && status !== order.status) {
      if (order.status === 'cancelled') fail(409, 'سفارش لغوشده دوباره فعال نمی‌شود.');
      if (status === 'cancelled') restock(db.data, order);
      order.status = status;
    }
    if (paymentStatus !== undefined) order.payment.status = paymentStatus;
    if (adminNote !== undefined) order.adminNote = text(adminNote, 500);
    db.save();
    return { order: withCustomer(order) };
  });

  // ---------- کاربران ----------
  admin('GET', '/users', () => ({
    users: db.data.users.map((u) => {
      const live = db.data.orders.filter((o) => o.userId === u.id && o.status !== 'cancelled');
      return {
        id: u.id, name: u.name, phone: u.phone, createdAt: u.createdAt, blocked: u.blocked,
        addresses: u.addresses, orderCount: live.length, spent: sum(live),
      };
    }).reverse(),
  }));

  admin('PUT', '/users/:id', (c) => {
    const user = db.data.users.find((u) => u.id === c.params.id) || fail(404, 'کاربر پیدا نشد.');
    if (typeof c.body.blocked === 'boolean') user.blocked = c.body.blocked;
    if (c.body.newPassword) Object.assign(user, hashPassword(password(c.body.newPassword)));
    if (user.blocked || c.body.newPassword) sessions.revoke('user', user.id);
    db.save();
  });

  // ---------- محصولات ----------
  function saveImage(dataUrl) {
    const match = /^data:image\/(?:jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl));
    if (!match) fail(400, 'عکس باید JPG، PNG یا WEBP باشد.');
    const buffer = Buffer.from(match[1], 'base64');
    if (buffer.length > 2 * 1024 * 1024) fail(400, 'حجم عکس بیشتر از ۲ مگابایت است.');
    let ext = null;
    if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) ext = 'jpg';
    else if (buffer.slice(0, 4).toString('hex') === '89504e47') ext = 'png';
    else if (buffer.slice(0, 4).toString() === 'RIFF' && buffer.slice(8, 12).toString() === 'WEBP') ext = 'webp';
    if (!ext) fail(400, 'فایل انتخاب‌شده عکس نیست.');
    const name = `${newId()}.${ext}`;
    fs.writeFileSync(path.join(uploads, name), buffer);
    return `/uploads/${name}`;
  }

  function readProduct(body) {
    const optional = (value, label) => (value === '' || value === null || value === undefined ? null : int(value, { label }));
    return {
      name: required(body.name, 'نام محصول', 100),
      tagline: text(body.tagline, 160),
      description: text(body.description, 2000),
      notice: text(body.notice, 1000),
      price: int(body.price, { min: 1, label: 'قیمت' }),
      oldPrice: optional(body.oldPrice, 'قیمت قبلی'),
      stock: optional(body.stock, 'موجودی'),
      active: Boolean(body.active),
      featured: Boolean(body.featured),
      features: (Array.isArray(body.features) ? body.features : []).slice(0, 6)
        .map((f) => ({ title: text(f.title, 60), text: text(f.text, 200) }))
        .filter((f) => f.title),
    };
  }

  function applyFeatured(product) {
    if (product.featured) db.data.products.forEach((p) => { if (p !== product) p.featured = false; });
  }

  admin('GET', '/products', () => ({ products: db.data.products }));

  admin('POST', '/products', (c) => {
    const fields = readProduct(c.body);
    const product = { id: newId(), ...fields, image: c.body.imageData ? saveImage(c.body.imageData) : '/img/placeholder.svg' };
    db.data.products.push(product);
    applyFeatured(product);
    db.save();
    return { product };
  });

  admin('PUT', '/products/:id', (c) => {
    const product = db.data.products.find((p) => p.id === c.params.id) || fail(404, 'محصول پیدا نشد.');
    const fields = readProduct(c.body);
    if (c.body.imageData) fields.image = saveImage(c.body.imageData);
    Object.assign(product, fields);
    applyFeatured(product);
    db.save();
    return { product };
  });

  admin('DELETE', '/products/:id', (c) => {
    db.data.products = db.data.products.filter((p) => p.id !== c.params.id);
    db.save();
  });

  // ---------- کد تخفیف ----------
  admin('GET', '/coupons', () => ({ coupons: db.data.coupons }));

  admin('POST', '/coupons', (c) => {
    const code = digits(c.body.code).trim().toUpperCase();
    if (!/^[A-Z0-9_-]{3,20}$/.test(code)) fail(400, 'کد باید ۳ تا ۲۰ حرف انگلیسی یا عدد باشد.');
    if (db.data.coupons.some((x) => x.code === code)) fail(409, 'این کد قبلاً ساخته شده است.');
    db.data.coupons.push({ code, percent: int(c.body.percent, { min: 1, max: 90, label: 'درصد' }), active: true });
    db.save();
  });

  admin('PUT', '/coupons/:code', (c) => {
    const coupon = db.data.coupons.find((x) => x.code === c.params.code) || fail(404, 'کد پیدا نشد.');
    coupon.active = Boolean(c.body.active);
    db.save();
  });

  admin('DELETE', '/coupons/:code', (c) => {
    db.data.coupons = db.data.coupons.filter((x) => x.code !== c.params.code);
    db.save();
  });

  // ---------- پیام‌ها، پرسش‌ها، تنظیمات ----------
  admin('GET', '/messages', () => ({ messages: [...db.data.messages].reverse() }));

  admin('PUT', '/messages/:id', (c) => {
    const message = db.data.messages.find((m) => m.id === c.params.id) || fail(404, 'پیام پیدا نشد.');
    message.read = Boolean(c.body.read);
    db.save();
  });

  admin('DELETE', '/messages/:id', (c) => {
    db.data.messages = db.data.messages.filter((m) => m.id !== c.params.id);
    db.save();
  });

  admin('GET', '/faqs', () => ({ faqs: db.data.faqs }));

  admin('PUT', '/faqs', (c) => {
    db.data.faqs = (Array.isArray(c.body.faqs) ? c.body.faqs : []).slice(0, 30)
      .map((f) => ({ q: text(f.q, 200), a: text(f.a, 1000) }))
      .filter((f) => f.q && f.a);
    db.save();
  });

  admin('GET', '/settings', () => ({ settings: db.data.settings }));

  admin('PUT', '/settings', (c) => {
    const b = c.body;
    const card = digits(b.cardNumber).replace(/[\s-]/g, '');
    if (card && !/^\d{16}$/.test(card)) fail(400, 'شماره‌ی کارت باید ۱۶ رقم باشد.');
    if (!card && !b.codEnabled) fail(400, 'دست‌کم یک روش پرداخت باید فعال باشد.');
    db.data.settings = {
      storeName: required(b.storeName, 'نام فروشگاه', 40),
      announcement: text(b.announcement, 200),
      shippingFee: int(b.shippingFee || 0, { label: 'هزینه‌ی ارسال' }),
      freeShippingFrom: int(b.freeShippingFrom || 0, { label: 'سقف ارسال رایگان' }),
      codEnabled: Boolean(b.codEnabled),
      cardNumber: card,
      cardHolder: text(b.cardHolder, 60),
      contactPhone: text(b.contactPhone, 40),
      contactAddress: text(b.contactAddress, 200),
    };
    db.save();
  });

  // ---------- خروجی اکسل ----------
  const cell = (value) => {
    let s = String(value ?? '');
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // جلوگیری از اجرای فرمول در اکسل
    return `"${s.replace(/"/g, '""')}"`;
  };
  const csv = (name, rows) => ({ name, csv: '\ufeff' + rows.map((r) => r.map(cell).join(',')).join('\r\n') });
  const date = (time) => new Date(time).toLocaleDateString('fa-IR');

  admin('GET', '/export/orders.csv', () => csv('orders.csv', [
    ['شماره سفارش', 'تاریخ', 'مشتری', 'موبایل', 'اقلام', 'مبلغ (تومان)', 'وضعیت', 'پرداخت', 'کد پیگیری', 'استان', 'شهر', 'نشانی', 'کد پستی'],
    ...db.data.orders.map(withCustomer).map((o) => [
      o.number, date(o.createdAt), o.address.receiver, o.address.phone,
      o.items.map((l) => `${l.name} × ${l.qty}`).join(' | '), o.total, o.status, o.payment.status, o.payment.ref,
      o.address.province, o.address.city, o.address.line, o.address.postal,
    ]),
  ]));

  admin('GET', '/export/users.csv', () => csv('users.csv', [
    ['نام', 'موبایل', 'تاریخ عضویت', 'مسدود'],
    ...db.data.users.map((u) => [u.name, u.phone, date(u.createdAt), u.blocked ? 'بله' : 'خیر']),
  ]));
};
