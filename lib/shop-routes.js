'use strict';
// مسیرهای فروشگاه و پنل کاربری
const { hashPassword, checkPassword } = require('./auth');
const { fail, digits, text, required, int, phone, password, newId, restock } = require('./util');

const SESSION_DAYS = 30;

module.exports = function shopRoutes({ db, route, sessions, loginLimit, contactLimit, signupLimit }) {
  const publicUser = (u) => ({ id: u.id, name: u.name, phone: u.phone, createdAt: u.createdAt });

  function currentUser(c) {
    const s = sessions.get(c.cookies.sid, 'user');
    const user = s && db.data.users.find((u) => u.id === s.id);
    return user && !user.blocked ? user : null;
  }
  const requireUser = (c) => currentUser(c) || fail(401, 'ابتدا وارد حساب خود شوید.');

  const cardInfo = () => {
    const { cardNumber, cardHolder } = db.data.settings;
    return cardNumber ? { number: cardNumber, holder: cardHolder } : null;
  };

  function quote(items, couponCode) {
    if (!Array.isArray(items) || !items.length || items.length > 30) fail(400, 'سبد خرید خالی است.');
    const merged = new Map();
    for (const item of items) {
      const qty = int(item && item.qty, { min: 1, max: 50, label: 'تعداد' });
      merged.set(String(item.productId), (merged.get(String(item.productId)) || 0) + qty);
    }
    const lines = [...merged].map(([id, qty]) => {
      const p = db.data.products.find((x) => x.id === id && x.active);
      if (!p) fail(400, 'یکی از محصولات سبد دیگر موجود نیست. آن را حذف کنید.');
      if (qty > 50) fail(400, 'حداکثر ۵۰ عدد از هر محصول قابل سفارش است.');
      if (p.stock !== null && qty > p.stock) fail(409, `موجودی «${p.name}» کافی نیست.`);
      return { productId: id, name: p.name, price: p.price, qty, image: p.image };
    });
    const subtotal = lines.reduce((sum, l) => sum + l.price * l.qty, 0);
    let discount = 0;
    let coupon = null;
    const code = text(couponCode, 30).toUpperCase();
    if (code) {
      const found = db.data.coupons.find((x) => x.code === code && x.active);
      if (!found) fail(400, 'این کد تخفیف معتبر نیست.');
      discount = Math.floor((subtotal * found.percent) / 100);
      coupon = found.code;
    }
    const { shippingFee, freeShippingFrom } = db.data.settings;
    const shipping = freeShippingFrom && subtotal >= freeShippingFrom ? 0 : shippingFee;
    return { items: lines, subtotal, discount, coupon, shipping, total: subtotal - discount + shipping };
  }

  route('GET', '/api/config', () => {
    const s = db.data.settings;
    return {
      settings: {
        storeName: s.storeName,
        announcement: s.announcement,
        contactPhone: s.contactPhone,
        contactAddress: s.contactAddress,
        codEnabled: s.codEnabled,
        cardEnabled: Boolean(s.cardNumber),
      },
      faqs: db.data.faqs,
    };
  });

  route('GET', '/api/products', () => ({
    products: db.data.products.filter((p) => p.active).map(({ active, ...p }) => p),
  }));

  // ---------- حساب کاربری ----------
  route('GET', '/api/me', (c) => {
    const user = currentUser(c);
    return { user: user ? publicUser(user) : null };
  });

  route('POST', '/api/auth/register', (c) => {
    signupLimit.check(c.ip);
    const name = required(c.body.name, 'نام', 60);
    const mobile = phone(c.body.phone);
    const pass = password(c.body.password);
    if (db.data.users.some((u) => u.phone === mobile)) fail(409, 'با این شماره قبلاً حساب ساخته شده است. وارد شوید.');
    const user = { id: newId(), name, phone: mobile, ...hashPassword(pass), createdAt: Date.now(), blocked: false, addresses: [] };
    db.data.users.push(user);
    signupLimit.add(c.ip);
    c.setCookie('sid', sessions.create('user', user.id, SESSION_DAYS), SESSION_DAYS);
    return { user: publicUser(user) };
  });

  route('POST', '/api/auth/login', (c) => {
    const mobile = phone(c.body.phone);
    const key = `${c.ip}:${mobile}`;
    loginLimit.check(key);
    const user = db.data.users.find((u) => u.phone === mobile);
    if (!user || !checkPassword(digits(c.body.password), user)) {
      loginLimit.add(key);
      fail(401, 'شماره یا رمز درست نیست.');
    }
    if (user.blocked) fail(403, 'این حساب مسدود شده است. با پشتیبانی تماس بگیرید.');
    loginLimit.reset(key);
    c.setCookie('sid', sessions.create('user', user.id, SESSION_DAYS), SESSION_DAYS);
    return { user: publicUser(user) };
  });

  route('POST', '/api/auth/logout', (c) => {
    sessions.destroy(c.cookies.sid);
    c.setCookie('sid', '', 0);
  });

  route('PUT', '/api/me', (c) => {
    const user = requireUser(c);
    const name = required(c.body.name, 'نام', 60);
    if (c.body.password) {
      const key = `${c.ip}:${user.phone}`;
      loginLimit.check(key);
      if (!checkPassword(digits(c.body.currentPassword), user)) {
        loginLimit.add(key);
        fail(400, 'رمز فعلی درست نیست.');
      }
      Object.assign(user, hashPassword(password(c.body.password)));
      sessions.revoke('user', user.id);
      c.setCookie('sid', sessions.create('user', user.id, SESSION_DAYS), SESSION_DAYS);
    }
    user.name = name;
    db.save();
    return { user: publicUser(user) };
  });

  // ---------- آدرس‌ها ----------
  function readAddress(body) {
    const postal = digits(body.postal).replace(/\D/g, '');
    if (postal && postal.length !== 10) fail(400, 'کد پستی باید ۱۰ رقم باشد.');
    return {
      title: text(body.title, 30) || 'آدرس',
      receiver: required(body.receiver, 'نام گیرنده', 60),
      phone: phone(body.phone),
      province: required(body.province, 'استان', 40),
      city: required(body.city, 'شهر', 40),
      line: required(body.line, 'نشانی', 300),
      postal,
    };
  }

  route('GET', '/api/addresses', (c) => ({ addresses: requireUser(c).addresses }));

  route('POST', '/api/addresses', (c) => {
    const user = requireUser(c);
    if (user.addresses.length >= 10) fail(400, 'حداکثر ۱۰ آدرس می‌توانید ذخیره کنید.');
    const address = { id: newId(), ...readAddress(c.body) };
    user.addresses.push(address);
    db.save();
    return { address };
  });

  route('PUT', '/api/addresses/:id', (c) => {
    const user = requireUser(c);
    const address = user.addresses.find((a) => a.id === c.params.id) || fail(404, 'آدرس پیدا نشد.');
    Object.assign(address, readAddress(c.body));
    db.save();
    return { address };
  });

  route('DELETE', '/api/addresses/:id', (c) => {
    const user = requireUser(c);
    user.addresses = user.addresses.filter((a) => a.id !== c.params.id);
    db.save();
  });

  // ---------- خرید ----------
  route('POST', '/api/checkout/quote', (c) => ({
    ...quote(c.body.items, c.body.coupon),
    card: currentUser(c) ? cardInfo() : null,
    codEnabled: db.data.settings.codEnabled,
  }));

  const readRef = (value) => {
    const ref = digits(value).replace(/\s/g, '');
    if (ref && !/^[0-9A-Za-z-]{4,30}$/.test(ref)) fail(400, 'کد پیگیری معتبر نیست.');
    return ref;
  };

  route('POST', '/api/orders', (c) => {
    const user = requireUser(c);
    const address = user.addresses.find((a) => a.id === c.body.addressId) || fail(400, 'آدرس را انتخاب کنید.');
    const method = c.body.paymentMethod;
    if (!((method === 'cod' && db.data.settings.codEnabled) || (method === 'card' && cardInfo()))) {
      fail(400, 'روش پرداخت را انتخاب کنید.');
    }
    const open = db.data.orders.filter((o) => o.userId === user.id && o.status === 'new' && o.payment.status !== 'paid');
    if (open.length >= 5) fail(429, 'چند سفارش در انتظار بررسی دارید. پس از رسیدگی به آن‌ها دوباره سفارش دهید.');
    const q = quote(c.body.items, c.body.coupon);
    const ref = method === 'card' ? readRef(c.body.ref) : '';
    const order = {
      id: newId(),
      number: db.data.nextOrder++,
      userId: user.id,
      items: q.items,
      address: { ...address },
      subtotal: q.subtotal,
      discount: q.discount,
      coupon: q.coupon,
      shipping: q.shipping,
      total: q.total,
      status: 'new',
      payment: { method, status: ref ? 'pending' : 'unpaid', ref },
      note: text(c.body.note, 300),
      adminNote: '',
      createdAt: Date.now(),
    };
    for (const line of order.items) {
      const product = db.data.products.find((p) => p.id === line.productId);
      if (product.stock !== null) product.stock -= line.qty;
    }
    db.data.orders.push(order);
    db.save();
    return { order };
  });

  route('GET', '/api/orders', (c) => {
    const user = requireUser(c);
    return {
      orders: db.data.orders.filter((o) => o.userId === user.id).reverse().map(({ adminNote, ...o }) => o),
      card: cardInfo(),
    };
  });

  const ownOrder = (c) => {
    const user = requireUser(c);
    return db.data.orders.find((o) => o.id === c.params.id && o.userId === user.id) || fail(404, 'سفارش پیدا نشد.');
  };

  route('POST', '/api/orders/:id/payment', (c) => {
    const order = ownOrder(c);
    if (order.status === 'cancelled' || order.payment.method !== 'card' || !['unpaid', 'rejected'].includes(order.payment.status)) {
      fail(409, 'برای این سفارش نمی‌توان کد پیگیری ثبت کرد.');
    }
    order.payment.ref = readRef(c.body.ref) || fail(400, 'کد پیگیری را وارد کنید.');
    order.payment.status = 'pending';
    db.save();
  });

  route('POST', '/api/orders/:id/cancel', (c) => {
    const order = ownOrder(c);
    if (order.status !== 'new' || !['unpaid', 'rejected'].includes(order.payment.status)) {
      fail(409, 'این سفارش دیگر از اینجا لغو نمی‌شود. با پشتیبانی تماس بگیرید.');
    }
    order.status = 'cancelled';
    restock(db.data, order);
    db.save();
  });

  route('POST', '/api/contact', (c) => {
    contactLimit.check(c.ip);
    const message = {
      id: newId(),
      name: required(c.body.name, 'نام', 60),
      phone: phone(c.body.phone),
      text: required(c.body.text, 'متن پیام', 1000),
      createdAt: Date.now(),
      read: false,
    };
    contactLimit.add(c.ip);
    db.data.messages.push(message);
    if (db.data.messages.length > 500) db.data.messages.shift();
    db.save();
  });
};
