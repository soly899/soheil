// ورود، ثبت‌نام و پنل کاربری
const ORDER_LABELS = { new: ['ثبت شده', 'info'], processing: ['در حال آماده‌سازی', 'warn'], shipped: ['ارسال شده', 'info'], delivered: ['تحویل شده', 'ok'], cancelled: ['لغو شده', 'bad'] };
const PAY_LABELS = { unpaid: ['پرداخت نشده', ''], pending: ['در انتظار تأیید', 'warn'], paid: ['پرداخت شده', 'ok'], rejected: ['رد شده', 'bad'], refunded: ['برگشت داده شده', ''] };
const tag = ([text, type]) => h('span', { class: `tag ${type}` }, text);

(async function () {
  const main = $('#main');
  let user;
  try { ({ user } = await initLayout()); } catch (e) { main.append(h('p', { class: 'empty' }, e.message)); return; }

  // فقط آدرس‌های داخلی سایت برای بازگشت پذیرفته می‌شوند
  const next = new URLSearchParams(location.search).get('next') === 'checkout' ? 'checkout' : 'account';
  if (!user) renderAuth('login');
  else renderPanel();

  function renderAuth(mode) {
    const isLogin = mode === 'login';
    const tabButton = (id, label) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(mode === id), onclick: () => renderAuth(id) }, label);
    main.replaceChildren(h('div', { class: 'auth-box' },
      h('h1', null, isLogin ? 'ورود به حساب' : 'ساخت حساب'),
      next === 'checkout' ? h('p', { class: 'muted' }, 'برای ادامه‌ی خرید وارد شوید یا حساب بسازید. سبد شما حفظ می‌شود.') : null,
      h('div', { class: 'panel' },
        h('div', { class: 'tabs', role: 'tablist' }, tabButton('login', 'ورود'), tabButton('register', 'ساخت حساب')),
        form([
          isLogin ? null : field('نام و نام خانوادگی', { name: 'name', required: true, autocomplete: 'name' }),
          field('شماره موبایل', { name: 'phone', type: 'tel', inputmode: 'tel', required: true, dir: 'ltr', autocomplete: 'username', placeholder: '09123456789' }),
          passwordField('رمز', 'password', isLogin ? 'current-password' : 'new-password', isLogin ? null : 'دست‌کم ۶ نویسه'),
        ].filter(Boolean), isLogin ? 'ورود' : 'ساخت حساب', async (data) => {
          await api(isLogin ? '/api/auth/login' : '/api/auth/register', 'POST', data);
          location.href = next;
        }))));
  }

  function renderPanel() {
    const content = h('div', { class: 'stack' });
    const views = { orders: ['سفارش‌های من', 'box', ordersView], addresses: ['آدرس‌ها', 'pin', addressesView], profile: ['مشخصات و رمز', 'user', profileView] };
    const links = Object.entries(views).map(([key, [label, ic]]) => h('a', { href: `#${key}`, 'data-view': key }, icon(ic), label));
    const logout = h('button', { type: 'button', async onclick() { await api('/api/auth/logout', 'POST'); location.href = './'; } }, icon('logout'), 'خروج');
    main.replaceChildren(
      h('h1', null, `سلام ${user.name}`),
      h('div', { class: 'account' }, h('nav', { class: 'side-menu panel', 'aria-label': 'منوی حساب' }, links, logout), content));

    async function show() {
      const key = views[location.hash.slice(1)] ? location.hash.slice(1) : 'orders';
      links.forEach((a) => a.classList.toggle('active', a.dataset.view === key));
      try { await views[key][2](content); } catch (e) {
        if (e.status === 401) location.reload();
        else content.replaceChildren(h('p', { class: 'form-error' }, e.message));
      }
    }
    addEventListener('hashchange', show);
    show();
  }

  async function ordersView(box) {
    const { orders, card } = await api('/api/orders');
    if (!orders.length) {
      box.replaceChildren(h('div', { class: 'panel empty' }, h('p', null, 'هنوز سفارشی ثبت نکرده‌اید.'), h('a', { class: 'btn', href: './' }, 'دیدن محصول')));
      return;
    }
    const reload = () => ordersView(box);
    const stages = ['new', 'processing', 'shipped', 'delivered'];
    box.replaceChildren(...orders.map((o) => {
      const reached = stages.indexOf(o.status);
      const canPay = o.status !== 'cancelled' && o.payment.method === 'card' && ['unpaid', 'rejected'].includes(o.payment.status);
      const canCancel = o.status === 'new' && ['unpaid', 'rejected'].includes(o.payment.status);
      return h('article', { class: 'panel stack' },
        h('div', { class: 'row-between' },
          h('div', null, h('h3', null, `سفارش ${faId(o.number)}`), h('span', { class: 'muted' }, faDate(o.createdAt))),
          h('div', { class: 'actions' }, tag(ORDER_LABELS[o.status]), tag(PAY_LABELS[o.payment.status]))),
        o.status === 'cancelled' ? null : h('ol', { class: 'track', 'aria-label': 'مرحله‌ی سفارش' },
          stages.map((s, i) => h('li', { class: i <= reached ? 'done' : '' }, ORDER_LABELS[s][0]))),
        h('ul', { class: 'order-lines' },
          o.items.map((l) => h('li', null, h('span', null, `${l.name} × ${fa(l.qty)}`), h('span', null, toman(l.price * l.qty)))),
          h('li', null, h('strong', null, 'مبلغ کل'), h('strong', null, toman(o.total)))),
        h('div', { class: 'muted' }, `${o.payment.method === 'cod' ? 'پرداخت در محل' : 'کارت به کارت'} | ارسال به ${o.address.receiver}: ${addressText(o.address)}`),
        canPay && card ? h('div', { class: 'card-box stack' },
          h('div', null, `مبلغ ${toman(o.total)} را به این کارت واریز کنید${card.holder ? ` (به نام ${card.holder})` : ''}:`,
            h('div', { class: 'card-number' }, ltr(card.number.replace(/(\d{4})(?=\d)/g, '$1 ')))),
          form([field('کد پیگیری واریز', { name: 'ref', required: true, dir: 'ltr', inputmode: 'numeric' })], 'ثبت کد پیگیری', async (data) => {
            await api(`/api/orders/${o.id}/payment`, 'POST', data);
            toast('کد پیگیری ثبت شد.');
            await reload();
          })) : null,
        canCancel ? h('div', null, h('button', {
          type: 'button', class: 'btn danger small',
          async onclick() {
            if (!confirm(`سفارش ${faId(o.number)} لغو شود؟`)) return;
            try { await api(`/api/orders/${o.id}/cancel`, 'POST'); toast('سفارش لغو شد.'); await reload(); } catch (e) { toast(e.message, 'error'); }
          },
        }, 'لغو سفارش')) : null);
    }));
  }

  async function addressesView(box, editing) {
    const { addresses } = await api('/api/addresses');
    const reload = () => addressesView(box);
    if (editing !== undefined || !addresses.length) {
      const current = addresses.find((a) => a.id === editing);
      box.replaceChildren(h('div', { class: 'panel' },
        h('h3', null, current ? 'ویرایش آدرس' : 'آدرس تازه'),
        addressForm(current, async () => { toast('آدرس ذخیره شد.'); await reload(); }, addresses.length ? reload : null)));
      return;
    }
    box.replaceChildren(
      ...addresses.map((a) => h('article', { class: 'panel row-between' },
        h('div', null, h('h3', null, a.title), h('div', null, `${a.receiver} | `, ltr(a.phone)), h('div', { class: 'muted' }, addressText(a))),
        h('div', { class: 'actions' },
          h('button', { type: 'button', class: 'btn ghost small', onclick: () => addressesView(box, a.id) }, 'ویرایش'),
          h('button', {
            type: 'button', class: 'btn danger small',
            async onclick() { if (confirm(`آدرس «${a.title}» حذف شود؟`)) { await api(`/api/addresses/${a.id}`, 'DELETE'); await reload(); } },
          }, 'حذف')))),
      h('div', null, h('button', { type: 'button', class: 'btn', onclick: () => addressesView(box, null) }, icon('plus'), 'آدرس تازه')));
  }

  function profileView(box) {
    const passwords = [passwordField('رمز فعلی', 'currentPassword', 'current-password'), passwordField('رمز تازه', 'password', 'new-password', 'دست‌کم ۶ نویسه')];
    passwords.forEach((p) => { p.querySelector('input').required = false; });
    box.replaceChildren(h('div', { class: 'panel' },
      h('h3', null, 'مشخصات و رمز'),
      h('p', { class: 'muted' }, 'موبایل حساب: ', ltr(user.phone)),
      form([field('نام و نام خانوادگی', { name: 'name', required: true, value: user.name }), h('p', { class: 'muted' }, 'رمز را فقط اگر می‌خواهید عوض کنید پر کنید.'), ...passwords],
        'ذخیره‌ی تغییرات', async (data, el) => {
          ({ user } = await api('/api/me', 'PUT', data));
          el.querySelectorAll('[name$="assword"]').forEach((i) => { i.value = ''; });
          toast('تغییرات ذخیره شد.');
        })));
  }
})();
