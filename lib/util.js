'use strict';
const crypto = require('crypto');

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const fail = (status, message) => { throw new HttpError(status, message); };

// رقم فارسی و عربی را به انگلیسی تبدیل می‌کند
const digits = (value) => String(value ?? '')
  .replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
  .replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));

const text = (value, max = 200) => String(value ?? '')
  .replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, '')
  .trim()
  .slice(0, max);

const required = (value, label, max) => text(value, max) || fail(400, `${label} را وارد کنید.`);

function int(value, { min = 0, max = 1e12, label = 'عدد' } = {}) {
  const raw = digits(value).replace(/[,٬\s]/g, '');
  const n = Number(raw);
  if (raw === '' || !Number.isInteger(n) || n < min || n > max) fail(400, `${label} معتبر نیست.`);
  return n;
}

function phone(value) {
  let p = digits(value).replace(/[\s-]/g, '').replace(/^(\+98|0098|98)(?=9)/, '0');
  if (/^9\d{9}$/.test(p)) p = '0' + p;
  if (!/^09\d{9}$/.test(p)) fail(400, 'شماره‌ی موبایل را به شکل ۰۹۱۲۳۴۵۶۷۸۹ وارد کنید.');
  return p;
}

function password(value, min = 6) {
  const p = digits(value);
  if (p.length < min || p.length > 100) fail(400, `رمز باید دست‌کم ${min} نویسه باشد.`);
  return p;
}

const newId = () => crypto.randomBytes(8).toString('hex');

// موجودی محصولاتِ سفارش لغوشده را برمی‌گرداند
function restock(data, order) {
  for (const line of order.items) {
    const product = data.products.find((p) => p.id === line.productId);
    if (product && product.stock !== null) product.stock += line.qty;
  }
}

module.exports = { HttpError, fail, digits, text, required, int, phone, password, newId, restock };
