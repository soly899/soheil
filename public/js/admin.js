// پنل مدیریت
const STATUS = { new: 'ثبت شده', processing: 'در حال آماده‌سازی', shipped: 'ارسال شده', delivered: 'تحویل شده', cancelled: 'لغو شده' };
const PAY = { unpaid: 'پرداخت نشده', pending: 'در انتظار تأیید', paid: 'پرداخت شده', rejected: 'رد شده', refunded: 'برگشت داده شده' };
const PAY_TYPE = { unpaid: '', pending: 'warn', paid: 'ok', rejected: 'bad', refunded: '' };
const STATUS_TYPE = { new: 'info', processing: 'warn', shipped: 'info', delivered: 'ok', cancelled: 'bad' };
const METHOD = { cod: 'در محل', card: 'کارت به کارت' };

const root = $('#root');
const tag = (text, type) => h('span', { class: `tag ${type || ''}` }, text);
const smallButton = (label, onclick, cls = 'ghost') => h('button', { type: 'button', class: `btn small ${cls}`, onclick }, label);

async function run(action, message) {
  try {
    await action();
    if (message) toast(message);
  } catch (e) {
    if (e.status === 401) { showLogin(); return; }
    toast(e.message, 'error');
  }
}

function table(headers, rows, empty = 'چیزی برای نمایش نیست.') {
  if (!rows.length) return h('div', { class: 'panel empty muted' }, empty);
  return h('div', { class: 'table-wrap' }, h('table', null,
    h('thead', null, h('tr', null, headers.map((t) => h('th', { scope: 'col' }, t)))),
    h('tbody', null, rows.map((cells) => h('tr', null, cells.map((c) => (c && c.tagName === 'TD' ? c : h('td', null, c))))))));
}

const options = (map, value, onchange, label, disabled) => h('select', { 'aria-label': label, disabled, value, onchange },
  Object.entries(map).map(([v, t]) => h('option', { value: v }, t)));

function modal(title, content) {
  const dialog = h('dialog', null,
    h('div', { class: 'row-between' }, h('h2', null, title), smallButton('بستن', () => dialog.close())),
    content);
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}

// ---------- ورود ----------
function showLogin() {
  document.querySelectorAll('dialog').forEach((d) => d.remove());
  root.replaceChildren(h('main', { class: 'admin-login' },
    brand('./'),
    h('div', { class: 'panel' },
      h('h2', null, 'ورود به پنل مدیریت'),
      form([
        field('نام کاربری', { name: 'username', required: true, autocomplete: 'username', dir: 'ltr' }),
        passwordField('رمز', 'password', 'current-password'),
      ], 'ورود', async (data) => {
        const me = await api('/api/admin/login', 'POST', data);
        start(me);
      })),
    themeButton()));
}

function credentialsForm(me, onDone) {
  return form([
    field('نام کاربری', { name: 'username', required: true, value: me.username, dir: 'ltr' }),
    passwordField('رمز فعلی', 'currentPassword', 'current-password'),
    passwordField('رمز تازه', 'newPassword', 'new-password', 'دست‌کم ۸ نویسه'),
  ], 'تغییر رمز', async (data) => onDone(await api('/api/admin/credentials', 'PUT', data)));
}

function start(me) {
  if (!me.mustChange) { showPanel(me); return; }
  root.replaceChildren(h('main', { class: 'admin-login' },
    brand('./'),
    h('div', { class: 'panel' },
      h('h2', null, 'رمز تازه انتخاب کنید'),
      h('p', { class: 'muted' }, 'رمز پیش‌فرض در فایل‌های پروژه نوشته شده است و هر کسی آن فایل‌ها را ببیند می‌داند. برای ادامه، آن را عوض کنید.'),
      credentialsForm(me, (next) => { toast('رمز عوض شد.'); showPanel(next); }))));
}

// ---------- چارچوب پنل ----------
let currentView = null;

function showPanel(me) {
  const views = {
    dashboard: ['داشبورد', 'grid', dashboard],
    sales: ['فروش‌ها', 'box', sales],
    payments: ['پرداخت‌ها', 'card', payments],
    users: ['کاربران', 'users', users],
    products: ['محصولات', 'bottle', products],
    coupons: ['کد تخفیف', 'tag', coupons],
    messages: ['پیام‌ها', 'mail', messages],
    faqs: ['پرسش‌ها', 'help', faqs],
    settings: ['تنظیمات', 'gear', settings],
  };
  const links = Object.entries(views).map(([key, [label, ic]]) => h('a', { href: `#${key}`, 'data-view': key }, icon(ic), label));
  const title = h('h1');
  const content = h('div', { class: 'stack' });

  root.replaceChildren(h('div', { class: 'admin' },
    h('nav', { class: 'sidebar', 'aria-label': 'منوی مدیریت' },
      brand('./'), links, h('span', { class: 'spacer' }),
      h('a', { href: './', target: '_blank', rel: 'noopener' }, icon('external'), 'دیدن سایت'),
      h('a', { href: '#logout', onclick(e) { e.preventDefault(); run(async () => { await api('/api/admin/logout', 'POST'); showLogin(); }); } }, icon('logout'), 'خروج')),
    h('main', { class: 'admin-main' }, h('div', { class: 'admin-top' }, title, themeButton()), content)));

  function setCount(key, n) {
    const link = links.find((a) => a.dataset.view === key);
    link.querySelector('.count')?.remove();
    if (n) link.append(h('span', { class: 'count' }, fa(n)));
  }

  async function refreshCounts() {
    const s = await api('/api/admin/stats');
    setCount('sales', s.newOrders);
    setCount('payments', s.pendingPayments);
    setCount('messages', s.unreadMessages);
  }

  let requested = 0;
  async function show() {
    const key = views[location.hash.slice(1)] ? location.hash.slice(1) : 'dashboard';
    const ticket = (requested += 1);
    links.forEach((a) => a.classList.toggle('active', a.dataset.view === key));
    title.textContent = views[key][0];
    await run(async () => {
      const nodes = await views[key][2](me);
      if (ticket !== requested) return;
      content.replaceChildren(...[nodes].flat().filter(Boolean));
      await refreshCounts();
    });
  }
  currentView = show;
  show();
}

addEventListener('hashchange', () => { if (document.querySelector('.admin')) currentView(); });
const refresh = () => currentView();

// ---------- داشبورد ----------
async function dashboard() {
  const s = await api('/api/admin/stats');
  const stat = (label, value) => h('div', { class: 'stat' }, h('span', null, label), h('strong', null, value));
  const max = Math.max(1, ...s.chart.map((d) => d.total));
  return [
    h('div', { class: 'stats' },
      stat('مبلغ سفارش‌ها', toman(s.sales)), stat('پول دریافت‌شده', toman(s.collected)),
      stat('سفارش‌ها', fa(s.orders)), stat('سفارش تازه', fa(s.newOrders)),
      stat('پرداخت منتظر تأیید', fa(s.pendingPayments)), stat('کاربران', fa(s.users))),
    h('div', { class: 'two' },
      h('section', { class: 'panel' },
        h('h3', null, 'فروش ۱۴ روز اخیر'),
        h('div', { class: 'chart', role: 'img', 'aria-label': `فروش روزانه، بیشترین ${toman(max === 1 ? 0 : max)}` },
          s.chart.map((d) => h('div', { title: `${faDate(d.time)}: ${toman(d.total)}` }, h('span', { style: `height:${(d.total / max) * 100}%` })))),
        h('div', { class: 'chart-labels' }, s.chart.map((d) => h('span', null, new Date(d.time).toLocaleDateString('fa-IR', { day: 'numeric' }))))),
      h('section', { class: 'panel' },
        h('h3', null, 'پرفروش‌ها'),
        s.top.length ? h('ul', { class: 'order-lines' }, s.top.map((p) => h('li', null, h('span', null, p.name), h('strong', null, `${fa(p.qty)} عدد`)))) : h('p', { class: 'muted' }, 'هنوز فروشی ثبت نشده.'),
        s.lowStock.length ? [h('h3', null, 'رو به اتمام'), h('ul', { class: 'order-lines' }, s.lowStock.map((p) => h('li', null, h('span', null, p.name), tag(`${fa(p.stock)} عدد`, 'warn'))))] : null)),
    h('h3', null, 'آخرین سفارش‌ها'),
    table(['شماره', 'تاریخ', 'مشتری', 'مبلغ', 'وضعیت'],
      s.recent.map((o) => [faId(o.number), faDate(o.createdAt), o.customer.name, toman(o.total), tag(STATUS[o.status], STATUS_TYPE[o.status])]),
      'هنوز سفارشی ثبت نشده است.'),
  ];
}

// ---------- فروش‌ها ----------
function orderDetails(o) {
  const note = field('یادداشت مدیر (مشتری نمی‌بیند)', { tag: 'textarea', name: 'adminNote', rows: 2, value: o.adminNote });
  const dialog = modal(`سفارش ${faId(o.number)}`, h('div', { class: 'stack' },
    h('div', null, h('strong', null, 'حساب: '), `${o.customer.name} | `, ltr(o.customer.phone)),
    h('div', null, h('strong', null, 'گیرنده: '), `${o.address.receiver} | `, ltr(o.address.phone)),
    h('div', null, h('strong', null, 'نشانی: '), addressText(o.address), o.address.postal ? [' | کد پستی: ', ltr(o.address.postal)] : null),
    h('ul', { class: 'order-lines' },
      o.items.map((l) => h('li', null, h('span', null, `${l.name} × ${fa(l.qty)}`), h('span', null, toman(l.price * l.qty)))),
      o.discount ? h('li', null, h('span', null, `تخفیف ${o.coupon}`), h('span', null, `− ${toman(o.discount)}`)) : null,
      h('li', null, h('span', null, 'ارسال'), h('span', null, toman(o.shipping))),
      h('li', null, h('strong', null, 'مبلغ کل'), h('strong', null, toman(o.total)))),
    h('div', null, h('strong', null, 'پرداخت: '), `${METHOD[o.payment.method]} | ${PAY[o.payment.status]}`, o.payment.ref ? [' | کد پیگیری: ', ltr(o.payment.ref)] : null),
    o.note ? h('div', null, h('strong', null, 'توضیح مشتری: '), o.note) : null,
    note,
    h('div', { class: 'actions' },
      h('button', {
        type: 'button', class: 'btn',
        onclick: () => run(async () => {
          await api(`/api/admin/orders/${o.id}`, 'PUT', { adminNote: note.querySelector('textarea').value });
          dialog.close();
          await refresh();
        }, 'یادداشت ذخیره شد.'),
      }, 'ذخیره‌ی یادداشت'))));
}

function changeOrder(o, patch) {
  return run(async () => { await api(`/api/admin/orders/${o.id}`, 'PUT', patch); await refresh(); }, 'ذخیره شد.');
}

function filtered(list, placeholder, matches, draw, filterMap, filterKey) {
  const box = h('div');
  const search = h('input', { type: 'search', placeholder, 'aria-label': placeholder, oninput: apply });
  const select = filterMap ? h('select', { 'aria-label': 'فیلتر', onchange: apply },
    h('option', { value: '' }, 'همه'), Object.entries(filterMap).map(([v, t]) => h('option', { value: v }, t))) : null;
  function apply() {
    const q = search.value.trim().replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).toLowerCase();
    box.replaceChildren(draw(list.filter((item) => (!q || matches(item).toLowerCase().includes(q)) && (!select || !select.value || filterKey(item) === select.value))));
  }
  apply();
  return { controls: [search, select], box };
}

async function sales() {
  const { orders } = await api('/api/admin/orders');
  const view = filtered(orders, 'شماره، نام یا موبایل',
    (o) => `${o.number} ${o.customer.name} ${o.customer.phone} ${o.address.receiver} ${o.address.phone}`,
    (list) => table(['شماره', 'تاریخ', 'مشتری', 'مبلغ', 'پرداخت', 'وضعیت سفارش', ''], list.map((o) => [
      faId(o.number), faDate(o.createdAt),
      h('div', null, o.customer.name, h('div', { class: 'muted' }, ltr(o.customer.phone))),
      toman(o.total),
      tag(PAY[o.payment.status], PAY_TYPE[o.payment.status]),
      options(STATUS, o.status, (e) => {
        if (e.target.value === 'cancelled' && !confirm(`سفارش ${faId(o.number)} لغو شود؟ لغو برگشت ندارد.`)) { e.target.value = o.status; return; }
        changeOrder(o, { status: e.target.value });
      }, 'وضعیت سفارش', o.status === 'cancelled'),
      smallButton('جزئیات', () => orderDetails(o)),
    ]), 'سفارشی پیدا نشد.'),
    STATUS, (o) => o.status);
  return [h('div', { class: 'toolbar' }, view.controls, h('a', { class: 'btn ghost small', href: '/api/admin/export/orders.csv' }, 'خروجی اکسل')), view.box];
}

async function payments() {
  const { orders } = await api('/api/admin/orders');
  const total = (status) => orders.filter((o) => o.payment.status === status && o.status !== 'cancelled').reduce((s, o) => s + o.total, 0);
  const view = filtered(orders, 'شماره سفارش، نام یا کد پیگیری',
    (o) => `${o.number} ${o.customer.name} ${o.payment.ref}`,
    (list) => table(['سفارش', 'مشتری', 'روش', 'کد پیگیری', 'مبلغ', 'وضعیت', 'عملیات'], list.map((o) => [
      faId(o.number), o.customer.name, METHOD[o.payment.method], o.payment.ref ? ltr(o.payment.ref) : 'ندارد', toman(o.total),
      tag(PAY[o.payment.status], PAY_TYPE[o.payment.status]),
      h('div', { class: 'actions' },
        o.payment.status === 'pending' ? [smallButton('تأیید', () => changeOrder(o, { paymentStatus: 'paid' }), ''), smallButton('رد', () => changeOrder(o, { paymentStatus: 'rejected' }), 'danger')] : null,
        options(PAY, o.payment.status, (e) => changeOrder(o, { paymentStatus: e.target.value }), 'وضعیت پرداخت')),
    ]), 'پرداختی پیدا نشد.'),
    PAY, (o) => o.payment.status);
  return [
    h('div', { class: 'stats' },
      h('div', { class: 'stat' }, h('span', null, 'دریافت‌شده'), h('strong', null, toman(total('paid')))),
      h('div', { class: 'stat' }, h('span', null, 'منتظر تأیید'), h('strong', null, toman(total('pending')))),
      h('div', { class: 'stat' }, h('span', null, 'پرداخت‌نشده'), h('strong', null, toman(total('unpaid'))))),
    h('p', { class: 'muted' }, 'پیش از تأیید، واریز را در صورت‌حساب بانک خودتان پیدا کنید. کد پیگیری را مشتری تایپ می‌کند.'),
    h('div', { class: 'toolbar' }, view.controls),
    view.box,
  ];
}

// ---------- کاربران ----------
async function users() {
  const { users: list } = await api('/api/admin/users');
  const change = (u, patch, message) => run(async () => { await api(`/api/admin/users/${u.id}`, 'PUT', patch); await refresh(); }, message);
  function resetPassword(u) {
    const dialog = modal(`رمز تازه برای ${u.name}`, form([
      h('p', { class: 'muted' }, 'پیش از تغییر رمز، مطمئن شوید درخواست از خود صاحب شماره است.'),
      field('رمز تازه', { name: 'newPassword', required: true, dir: 'ltr', autocomplete: 'off' }, 'دست‌کم ۶ نویسه'),
    ], 'تنظیم رمز', async (data) => {
      await api(`/api/admin/users/${u.id}`, 'PUT', data);
      dialog.close();
      toast('رمز کاربر عوض شد.');
    }));
  }
  const view = filtered(list, 'نام یا موبایل', (u) => `${u.name} ${u.phone}`,
    (items) => table(['نام', 'موبایل', 'عضویت', 'سفارش', 'خرید', 'وضعیت', 'عملیات'], items.map((u) => [
      u.name, ltr(u.phone), faDate(u.createdAt), fa(u.orderCount), toman(u.spent),
      u.blocked ? tag('مسدود', 'bad') : tag('فعال', 'ok'),
      h('div', { class: 'actions' },
        smallButton('آدرس‌ها', () => modal(`آدرس‌های ${u.name}`, u.addresses.length
          ? h('ul', { class: 'order-lines' }, u.addresses.map((a) => h('li', null, `${a.title}: ${a.receiver}، ${addressText(a)}`)))
          : h('p', { class: 'muted' }, 'آدرسی ثبت نشده است.'))),
        smallButton('رمز تازه', () => resetPassword(u)),
        smallButton(u.blocked ? 'رفع مسدودی' : 'مسدود کردن', () => change(u, { blocked: !u.blocked }, 'ذخیره شد.'), u.blocked ? 'ghost' : 'danger')),
    ]), 'کاربری پیدا نشد.'));
  return [h('div', { class: 'toolbar' }, view.controls, h('a', { class: 'btn ghost small', href: '/api/admin/export/users.csv' }, 'خروجی اکسل')), view.box];
}

// ---------- محصولات ----------
// عکس بزرگ پیش از ارسال کوچک می‌شود
async function resizeImage(file) {
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error('این فایل عکس خوانا نیست.'); });
  const scale = Math.min(1, 1400 / Math.max(bitmap.width, bitmap.height));
  const canvas = h('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext('2d');
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.86);
}

function productForm(p) {
  const item = p || { active: true, featured: false, features: [], image: 'img/placeholder.svg' };
  let imageData = null;
  const preview = h('img', { class: 'preview', src: item.image, alt: 'پیش‌نمایش عکس محصول' });
  const file = h('input', {
    type: 'file', accept: 'image/jpeg,image/png,image/webp',
    onchange: () => run(async () => {
      if (!file.files[0]) return;
      imageData = await resizeImage(file.files[0]);
      preview.src = imageData;
    }),
  });
  const rows = [0, 1, 2].map((i) => h('div', { class: 'feature-row' },
    h('input', { 'aria-label': `عنوان ویژگی ${fa(i + 1)}`, placeholder: `ویژگی ${fa(i + 1)}`, value: item.features[i]?.title || '', maxlength: 60 }),
    h('input', { 'aria-label': `توضیح ویژگی ${fa(i + 1)}`, placeholder: 'توضیح کوتاه', value: item.features[i]?.text || '', maxlength: 200 })));
  const check = (name, label, checked) => h('label', { class: 'check' }, h('input', { type: 'checkbox', name, checked }), label);

  const dialog = modal(p ? 'ویرایش محصول' : 'محصول تازه', form([
    h('div', { class: 'form-grid' },
      field('نام محصول', { name: 'name', required: true, value: item.name, full: true }),
      field('جمله‌ی معرفی', { name: 'tagline', value: item.tagline, full: true }),
      field('قیمت (تومان)', { name: 'price', required: true, inputmode: 'numeric', dir: 'ltr', value: item.price }),
      field('قیمت قبلی (اختیاری)', { name: 'oldPrice', inputmode: 'numeric', dir: 'ltr', value: item.oldPrice ?? '' }, 'فقط اگر واقعاً گران‌تر فروخته‌اید'),
      field('موجودی', { name: 'stock', inputmode: 'numeric', dir: 'ltr', value: item.stock ?? '' }, 'خالی یعنی نامحدود'),
      h('div', { class: 'field' }, 'عکس محصول', h('div', { class: 'actions' }, preview, h('div', null, file))),
      field('توضیح کامل', { tag: 'textarea', name: 'description', rows: 4, value: item.description, full: true }),
      field('هشدارها و نکته‌های مصرف', { tag: 'textarea', name: 'notice', rows: 4, value: item.notice, full: true }, 'هر نکته در یک خط')),
    h('div', { class: 'stack' }, h('strong', null, 'سه ویژگی'), rows),
    check('active', 'در سایت نمایش داده شود', item.active),
    check('featured', 'محصول اصلی صفحه‌ی اول باشد', item.featured),
  ], 'ذخیره‌ی محصول', async (data) => {
    const body = {
      ...data,
      active: 'active' in data,
      featured: 'featured' in data,
      features: rows.map((r) => { const [a, b] = r.querySelectorAll('input'); return { title: a.value, text: b.value }; }),
      imageData,
    };
    if (p) await api(`/api/admin/products/${p.id}`, 'PUT', body);
    else await api('/api/admin/products', 'POST', body);
    dialog.close();
    toast('محصول ذخیره شد.');
    await refresh();
  }));
}

async function products() {
  const { products: list } = await api('/api/admin/products');
  return [
    h('div', { class: 'toolbar' }, h('button', { type: 'button', class: 'btn', onclick: () => productForm() }, icon('plus'), 'افزودن محصول')),
    table(['عکس', 'نام', 'قیمت', 'موجودی', 'وضعیت', 'عملیات'], list.map((p) => [
      h('img', { src: p.image, alt: '' }),
      h('div', null, p.name, p.featured ? h('div', null, tag('صفحه‌ی اول', 'info')) : null),
      toman(p.price),
      p.stock === null ? 'نامحدود' : fa(p.stock),
      p.active ? tag('فعال', 'ok') : tag('پنهان', ''),
      h('div', { class: 'actions' },
        smallButton('ویرایش', () => productForm(p)),
        smallButton('حذف', () => {
          if (confirm(`«${p.name}» حذف شود؟ سفارش‌های قبلی باقی می‌مانند.`)) run(async () => { await api(`/api/admin/products/${p.id}`, 'DELETE'); await refresh(); }, 'محصول حذف شد.');
        }, 'danger')),
    ]), 'محصولی ندارید. اولین محصول را اضافه کنید.'),
  ];
}

// ---------- کد تخفیف ----------
async function coupons() {
  const { coupons: list } = await api('/api/admin/coupons');
  const change = (action, message) => run(async () => { await action(); await refresh(); }, message);
  return [
    h('div', { class: 'panel' }, h('h3', null, 'کد تازه'), form(h('div', { class: 'form-grid' },
      field('کد', { name: 'code', required: true, dir: 'ltr', placeholder: 'NOROOZ10' }),
      field('درصد تخفیف', { name: 'percent', required: true, inputmode: 'numeric', dir: 'ltr' })),
    'ساخت کد', async (data) => { await api('/api/admin/coupons', 'POST', data); toast('کد ساخته شد.'); await refresh(); })),
    table(['کد', 'درصد', 'وضعیت', 'عملیات'], list.map((c) => [
      ltr(c.code), `${fa(c.percent)}٪`, c.active ? tag('فعال', 'ok') : tag('غیرفعال', ''),
      h('div', { class: 'actions' },
        smallButton(c.active ? 'غیرفعال کردن' : 'فعال کردن', () => change(() => api(`/api/admin/coupons/${c.code}`, 'PUT', { active: !c.active }), 'ذخیره شد.')),
        smallButton('حذف', () => change(() => api(`/api/admin/coupons/${c.code}`, 'DELETE'), 'کد حذف شد.'), 'danger')),
    ]), 'کد تخفیفی ندارید.'),
  ];
}

// ---------- پیام‌ها ----------
async function messages() {
  const { messages: list } = await api('/api/admin/messages');
  const change = (action) => run(async () => { await action(); await refresh(); });
  return table(['تاریخ', 'نام', 'موبایل', 'پیام', 'عملیات'], list.map((m) => [
    faDate(m.createdAt), h('div', null, m.name, m.read ? null : h('div', null, tag('تازه', 'warn'))), ltr(m.phone),
    h('td', { class: 'wrap-text' }, m.text),
    h('div', { class: 'actions' },
      smallButton(m.read ? 'خوانده‌نشده' : 'خوانده شد', () => change(() => api(`/api/admin/messages/${m.id}`, 'PUT', { read: !m.read }))),
      smallButton('حذف', () => { if (confirm('این پیام حذف شود؟')) change(() => api(`/api/admin/messages/${m.id}`, 'DELETE')); }, 'danger')),
  ]), 'پیامی نرسیده است.');
}

// ---------- پرسش‌ها ----------
async function faqs() {
  const { faqs: list } = await api('/api/admin/faqs');
  const box = h('div', { class: 'stack' });
  const row = (f = { q: '', a: '' }) => {
    const el = h('div', { class: 'panel faq-edit' },
      h('input', { 'aria-label': 'پرسش', placeholder: 'پرسش', value: f.q }),
      h('textarea', { 'aria-label': 'پاسخ', placeholder: 'پاسخ', rows: 3, value: f.a }),
      h('div', null, smallButton('حذف', () => el.remove(), 'danger')));
    return el;
  };
  box.append(...list.map(row));
  return [
    box,
    h('div', { class: 'actions' },
      h('button', { type: 'button', class: 'btn ghost', onclick: () => box.append(row()) }, icon('plus'), 'پرسش تازه'),
      h('button', {
        type: 'button', class: 'btn',
        onclick: () => run(async () => {
          const data = [...box.children].map((el) => ({ q: el.querySelector('input').value, a: el.querySelector('textarea').value }));
          await api('/api/admin/faqs', 'PUT', { faqs: data });
          await refresh();
        }, 'پرسش‌ها ذخیره شد.'),
      }, 'ذخیره‌ی پرسش‌ها')),
  ];
}

// ---------- تنظیمات ----------
async function settings(me) {
  const { settings: s } = await api('/api/admin/settings');
  return [
    h('div', { class: 'panel' }, h('h3', null, 'فروشگاه و پرداخت'), form([
      h('div', { class: 'form-grid' },
        field('نام فروشگاه', { name: 'storeName', required: true, value: s.storeName }),
        field('پیام بالای سایت', { name: 'announcement', value: s.announcement }),
        field('هزینه‌ی ارسال (تومان)', { name: 'shippingFee', inputmode: 'numeric', dir: 'ltr', value: s.shippingFee }),
        field('ارسال رایگان از مبلغ', { name: 'freeShippingFrom', inputmode: 'numeric', dir: 'ltr', value: s.freeShippingFrom }, 'صفر یعنی غیرفعال'),
        field('شماره‌ی کارت', { name: 'cardNumber', inputmode: 'numeric', dir: 'ltr', value: s.cardNumber }, 'با وارد کردن آن، کارت به کارت فعال می‌شود'),
        field('نام صاحب کارت', { name: 'cardHolder', value: s.cardHolder }),
        field('تلفن تماس', { name: 'contactPhone', dir: 'ltr', value: s.contactPhone }),
        field('نشانی فروشگاه', { name: 'contactAddress', value: s.contactAddress })),
      h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'codEnabled', checked: s.codEnabled }), 'پرداخت در محل فعال باشد'),
    ], 'ذخیره‌ی تنظیمات', async (data) => {
      await api('/api/admin/settings', 'PUT', { ...data, codEnabled: 'codEnabled' in data });
      toast('تنظیمات ذخیره شد.');
    })),
    h('div', { class: 'panel' }, h('h3', null, 'نام کاربری و رمز مدیر'), credentialsForm(me, (next) => {
      Object.assign(me, next);
      toast('رمز عوض شد.');
      refresh();
    })),
  ];
}

// ---------- شروع ----------
(async function () {
  if (location.protocol === 'file:') { root.append(h('p', { class: 'empty' }, 'اول node server.js را اجرا کنید و آدرس http://127.0.0.1:3000/admin را باز کنید.')); return; }
  try { start(await api('/api/admin/me')); } catch { showLogin(); }
})();
