// ابزارهای مشترک همه‌ی صفحه‌ها
const $ = (selector, root = document) => root.querySelector(selector);

// ساخت عنصر؛ متن‌ها همیشه به صورت متن درج می‌شوند (امن در برابر تزریق کد)
function h(tag, props, ...children) {
  const el = document.createElement(tag);
  const { value, ...rest } = props || {};
  for (const [key, v] of Object.entries(rest)) {
    if (v === undefined || v === null || v === false) continue;
    if (key.startsWith('on')) el.addEventListener(key.slice(2), v);
    else if (key === 'class') el.className = v;
    else el.setAttribute(key, v === true ? '' : v);
  }
  el.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false && c !== ''));
  if (value !== undefined && value !== null) el.value = value;
  return el;
}

async function api(url, method = 'GET', body) {
  const options = { method };
  if (method !== 'GET') {
    options.headers = { 'Content-Type': 'application/json' };
    options.body = JSON.stringify(body || {});
  }
  let res;
  try { res = await fetch(url, options); } catch { throw new Error('ارتباط با سرور برقرار نشد. سرور روشن است؟'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const error = new Error(data.error || 'ارتباط با سرور برقرار نشد.');
    error.status = res.status;
    throw error;
  }
  return data;
}

const fa = (n) => Number(n).toLocaleString('fa-IR');
const faId = (n) => Number(n).toLocaleString('fa-IR', { useGrouping: false });
const toman = (n) => `${fa(n)} تومان`;
const faDate = (t) => new Date(t).toLocaleDateString('fa-IR', { year: 'numeric', month: 'long', day: 'numeric' });
const ltr = (s) => h('span', { class: 'ltr' }, s);

const ICONS = {
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z"/>',
  cart: '<circle cx="9" cy="20" r="1.4"/><circle cx="17" cy="20" r="1.4"/><path d="M3 4h2l2.2 11h10.6L20 8H6"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2 20c.8-3.5 3.5-5.5 7-5.500s6.200 2 7 5.500M16 4.500a3.5 3.5 0 0 1 0 7M18 14.800c2.200.700 3.500 2.500 4 5.200"/>',
  drop: '<path d="M12 3s-6.500 7-6.500 11.500a6.500 6.500 0 0 0 13 0C18.500 10 12 3 12 3Z"/><path d="M9 15a3 3 0 0 0 3 3"/>',
  leaf: '<path d="M5 19C4 10 10 5 20 4c0 10-6 16-15 15Z"/><path d="M5 19c3-5 6-7 10-9"/>',
  bottle: '<path d="M10 2h4v4l2 3v11a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2V9l2-3Z"/><path d="M8 12h8M8 17h8"/>',
  alert: '<path d="M12 3 2 20h20Z"/><path d="M12 10v4M12 17.200v.1"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  box: '<path d="m3 7 9-4 9 4v10l-9 4-9-4Z"/><path d="m3 7 9 4 9-4M12 11v10"/>',
  pin: '<path d="M12 21s7-6 7-11a7 7 0 1 0-14 0c0 5 7 11 7 11Z"/><circle cx="12" cy="10" r="2.500"/>',
  phone: '<path d="M5 4h4l2 5-2.500 1.500a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A15 15 0 0 1 3 6a2 2 0 0 1 2-2Z"/>',
  logout: '<path d="M14 4H5v16h9M10 12h11M18 8l4 4-4 4"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.500"/><rect x="14" y="3" width="7" height="7" rx="1.500"/><rect x="3" y="14" width="7" height="7" rx="1.500"/><rect x="14" y="14" width="7" height="7" rx="1.500"/>',
  card: '<rect x="2.500" y="5" width="19" height="14" rx="2.500"/><path d="M2.500 10h19M6 15h4"/>',
  tag: '<path d="M3 12V3h9l9 9-9 9Z"/><circle cx="7.500" cy="7.500" r="1.200"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.7.300-1 .900-1 1.700M12 17v.1"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.900 4.900 7 7M17 17l2.100 2.100M2 12h3M19 12h3M4.900 19.100 7 17M17 7l2.100-2.100"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  external: '<path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/>',
};

function icon(name) {
  const t = document.createElement('template');
  t.innerHTML = `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
  return t.content.firstChild;
}

// لوگوی vssm: قطره و دو برگ به شکل V، به همراه نوشته‌ی دست‌ساز
function brand(href = './') {
  const word = document.createElement('template');
  word.innerHTML = '<svg class="word" viewBox="-3 -3 72 25" fill="none" stroke="currentColor" stroke-width="4.200" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
    + '<path d="M0 1l6.500 17L13 1"/>'
    + '<path d="M29 3c-3-3.500-10-2.500-10 2s10 3.500 10 8.500-8 6-11 2"/>'
    + '<path d="M44 3c-3-3.500-10-2.500-10 2s10 3.500 10 8.500-8 6-11 2"/>'
    + '<path d="M50 18V1m0 5c1-6 8-7 8 0v12m0-12c1-7 8-6 8 0v12"/></svg>';
  return h('a', { class: 'brand', href, 'aria-label': 'vssm' },
    h('img', { class: 'mark', src: 'img/logo.svg', alt: '', width: 42, height: 42 }),
    word.content.firstChild);
}

// رنگ تازه به شکل دایره از دور دکمه شروع می‌شود و تا گوشه‌ی دور صفحه می‌رسد
function switchTheme(button) {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  const apply = () => {
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem('vssm-theme', next); } catch { /* بدون ذخیره */ }
  };
  // مرورگر قدیمی یا «کاهش حرکت» در سیستم: تغییر فوری
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) { apply(); return; }
  const box = button.getBoundingClientRect();
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  document.startViewTransition(apply).ready.then(() => {
    document.documentElement.animate(
      { clipPath: [`circle(${box.width / 2}px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
      { duration: 700, easing: 'ease-in-out', pseudoElement: '::view-transition-new(root)' },
    );
  }).catch(() => { /* مرورگر انیمیشن را رد کرد؛ رنگ عوض شده است */ });
}

function themeButton() {
  const moon = icon('moon'); moon.classList.add('moon');
  const sun = icon('sun'); sun.classList.add('sun');
  return h('button', {
    class: 'icon-btn theme-toggle', type: 'button', title: 'حالت روشن و تاریک', 'aria-label': 'تغییر حالت روشن و تاریک',
    onclick: (event) => switchTheme(event.currentTarget),
  }, moon, sun);
}

function toast(message, type = '') {
  document.querySelectorAll('.toast').forEach((t) => t.remove());
  const el = h('div', { class: `toast ${type}`, role: 'status' }, message);
  (document.querySelector('dialog[open]') || document.body).append(el);
  setTimeout(() => el.remove(), 3500);
}

const cart = {
  read() {
    try { return JSON.parse(localStorage.getItem('vssm-cart')) || {}; } catch { return {}; }
  },
  write(data) {
    try { localStorage.setItem('vssm-cart', JSON.stringify(data)); } catch { toast('مرورگر اجازه‌ی ذخیره‌ی سبد را نمی‌دهد.', 'error'); }
    updateBadge();
  },
  set(id, qty) {
    const data = this.read();
    if (qty > 0) data[id] = Math.min(50, qty); else delete data[id];
    this.write(data);
  },
  add(id, qty) { this.set(id, (this.read()[id] || 0) + qty); },
  clear() { this.write({}); },
  items() { return Object.entries(this.read()).map(([productId, qty]) => ({ productId, qty })); },
  count() { return Object.values(this.read()).reduce((s, q) => s + q, 0); },
};

function updateBadge() {
  const badge = $('.badge-count');
  if (!badge) return;
  const n = cart.count();
  badge.textContent = fa(n);
  badge.hidden = !n;
}

function stepper(value, onChange, max = 50) {
  let qty = value;
  const out = h('output', null, fa(qty));
  const change = (d) => {
    const next = Math.min(max, Math.max(1, qty + d));
    if (next === qty) return;
    qty = next;
    out.textContent = fa(qty);
    onChange(qty);
  };
  return h('div', { class: 'stepper', role: 'group', 'aria-label': 'تعداد' },
    h('button', { type: 'button', 'aria-label': 'بیشتر', onclick: () => change(1) }, icon('plus')),
    out,
    h('button', { type: 'button', 'aria-label': 'کمتر', onclick: () => change(-1) }, icon('minus')));
}

function field(label, attrs = {}, hint) {
  const tag = attrs.tag || 'input';
  const { tag: _, full, options, ...rest } = attrs;
  const control = h(tag, rest, options ? options.map(([v, t]) => h('option', { value: v }, t)) : null);
  if (options && rest.value !== undefined) control.value = rest.value;
  return h('label', { class: `field${full ? ' full' : ''}` }, label, control, hint ? h('small', null, hint) : null);
}

function passwordField(label, name, autocomplete, hint) {
  const input = h('input', { name, type: 'password', required: true, autocomplete, dir: 'ltr' });
  const toggle = h('button', {
    type: 'button', class: 'btn ghost small',
    onclick() {
      input.type = input.type === 'password' ? 'text' : 'password';
      toggle.textContent = input.type === 'password' ? 'نمایش' : 'پنهان';
    },
  }, 'نمایش');
  return h('label', { class: 'field' }, label, h('span', { class: 'password-wrap' }, input, toggle), hint ? h('small', null, hint) : null);
}

// فرم با نمایش خطا زیر آن و قفل دکمه هنگام ارسال
function form(fields, submitLabel, onSubmit, extraActions) {
  const error = h('p', { class: 'form-error', role: 'alert', hidden: true });
  const button = h('button', { class: 'btn', type: 'submit' }, submitLabel);
  return h('form', {
    class: 'form',
    async onsubmit(event) {
      event.preventDefault();
      error.hidden = true;
      button.disabled = true;
      try {
        await onSubmit(Object.fromEntries(new FormData(event.target)), event.target);
      } catch (e) {
        error.textContent = e.message;
        error.hidden = false;
      }
      button.disabled = false;
    },
  }, fields, error, h('div', { class: 'actions' }, button, extraActions));
}

const PROVINCES = ['آذربایجان شرقی', 'آذربایجان غربی', 'اردبیل', 'اصفهان', 'البرز', 'ایلام', 'بوشهر', 'تهران', 'چهارمحال و بختیاری', 'خراسان جنوبی', 'خراسان رضوی', 'خراسان شمالی', 'خوزستان', 'زنجان', 'سمنان', 'سیستان و بلوچستان', 'فارس', 'قزوین', 'قم', 'کردستان', 'کرمان', 'کرمانشاه', 'کهگیلویه و بویراحمد', 'گلستان', 'گیلان', 'لرستان', 'مازندران', 'مرکزی', 'هرمزگان', 'همدان', 'یزد'];

function addressForm(address, onSaved, onCancel) {
  const a = address || {};
  return form(h('div', { class: 'form-grid' },
    field('نام گیرنده', { name: 'receiver', required: true, value: a.receiver, autocomplete: 'name' }),
    field('موبایل گیرنده', { name: 'phone', required: true, type: 'tel', inputmode: 'tel', dir: 'ltr', value: a.phone }),
    field('استان', { tag: 'select', name: 'province', required: true, value: a.province || '', options: [['', 'انتخاب کنید'], ...PROVINCES.map((p) => [p, p])] }),
    field('شهر', { name: 'city', required: true, value: a.city }),
    field('نشانی کامل', { tag: 'textarea', name: 'line', rows: 2, required: true, value: a.line, full: true }),
    field('کد پستی (اختیاری)', { name: 'postal', inputmode: 'numeric', dir: 'ltr', value: a.postal }),
    field('اسم این آدرس', { name: 'title', value: a.title, placeholder: 'خانه، محل کار' })),
  'ذخیره‌ی آدرس',
  async (data) => {
    const res = a.id ? await api(`/api/addresses/${a.id}`, 'PUT', data) : await api('/api/addresses', 'POST', data);
    await onSaved(res.address);
  },
  onCancel ? h('button', { type: 'button', class: 'btn ghost', onclick: onCancel }, 'انصراف') : null);
}

const addressText = (a) => `${a.province}، ${a.city}، ${a.line}`;

async function initLayout() {
  if (location.protocol === 'file:') {
    document.body.prepend(h('p', { class: 'announce' }, 'برای کار کردن سایت، در پوشه‌ی پروژه دستور node server.js را اجرا کنید و آدرس http://127.0.0.1:3000 را باز کنید.'));
    throw new Error('file protocol');
  }
  const [config, me] = await Promise.all([api('/api/config'), api('/api/me')]);
  const s = config.settings;
  const home = location.pathname === '/';
  const link = (hash, label) => h('a', { href: home ? hash : `./${hash}` }, label);

  const header = h('header', { class: 'site-header' },
    h('div', { class: 'wrap' },
      brand(),
      h('nav', { class: 'site-nav', 'aria-label': 'منوی اصلی' },
        link('#product', 'محصول'), link('#features', 'ویژگی‌ها'), link('#faq', 'پرسش‌ها'), link('#contact', 'تماس')),
      h('div', { class: 'header-actions' },
        themeButton(),
        h('a', { class: 'icon-btn', href: 'checkout', 'aria-label': 'سبد خرید', title: 'سبد خرید' }, icon('cart'), h('span', { class: 'badge-count' })),
        h('a', { class: 'btn', href: 'account' }, icon('user'), me.user ? 'پنل کاربری' : 'ورود / ثبت‌نام'))));
  document.body.prepend(header);
  if (s.announcement) document.body.prepend(h('div', { class: 'announce' }, s.announcement));

  document.body.append(h('footer', { class: 'site-footer' },
    h('div', { class: 'wrap' },
      brand(),
      h('p', null, 'اطلاعات این سایت جای تشخیص و درمان پزشک را نمی‌گیرد.'))));
  updateBadge();
  return { config, user: me.user };
}
