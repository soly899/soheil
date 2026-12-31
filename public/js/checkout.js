// مراحل خرید: سبد ← آدرس ← پرداخت
(async function () {
  const main = $('#main');
  let user;
  try { ({ user } = await initLayout()); } catch (e) { main.append(h('p', { class: 'empty' }, e.message)); return; }

  const state = { step: 1, quote: null, addresses: [], addressId: null, adding: false, method: null, coupon: '', ref: '', note: '' };
  await render();

  async function loadQuote() {
    state.quote = await api('/api/checkout/quote', 'POST', { items: cart.items(), coupon: state.coupon });
  }

  async function goTo(step) {
    if (step > 1 && !user) { location.href = 'account?next=checkout'; return; }
    state.step = step;
    await render();
    scrollTo(0, 0);
  }

  async function render() {
    if (!cart.items().length) {
      main.replaceChildren(h('div', { class: 'panel empty' }, h('h2', null, 'سبد خرید خالی است'), h('a', { class: 'btn', href: './' }, 'رفتن به فروشگاه')));
      return;
    }
    try {
      await loadQuote();
      if (state.step === 2) ({ addresses: state.addresses } = await api('/api/addresses'));
    } catch (e) {
      if (e.status === 401) { location.href = 'account?next=checkout'; return; }
      renderProblem(e);
      return;
    }
    const views = [cartStep, addressStep, paymentStep];
    main.replaceChildren(
      h('h1', null, 'ادامه خرید'),
      h('ol', { class: 'checkout-steps' }, ['سبد خرید', 'آدرس', 'پرداخت'].map((label, i) => h('li', {
        class: i + 1 === state.step ? 'current' : i + 1 < state.step ? 'done' : '',
        'aria-current': i + 1 === state.step ? 'step' : null,
      }, label))),
      h('div', { class: 'checkout' }, views[state.step - 1](), summary()));
  }

  // وقتی محصولی تمام یا حذف شده است
  async function renderProblem(error) {
    const { products } = await api('/api/products');
    main.replaceChildren(h('div', { class: 'panel stack' },
      h('p', { class: 'form-error' }, error.message),
      cart.items().map(({ productId, qty }) => {
        const p = products.find((x) => x.id === productId);
        return h('div', { class: 'row-between' },
          h('span', null, `${p ? p.name : 'محصول حذف‌شده'} × ${fa(qty)}`),
          h('button', { class: 'btn danger small', type: 'button', onclick() { cart.set(productId, 0); state.step = 1; render(); } }, 'حذف از سبد'));
      }),
      state.coupon ? h('button', { class: 'btn ghost', type: 'button', onclick() { state.coupon = ''; render(); } }, 'برداشتن کد تخفیف') : null));
  }

  function summary() {
    const q = state.quote;
    const row = (label, value, cls) => h('div', { class: cls || '' }, h('dt', null, label), h('dd', null, value));
    const next = {
      1: ['ادامه خرید', () => goTo(2)],
      2: ['ادامه به پرداخت', () => (state.addressId ? goTo(3) : toast('یک آدرس انتخاب یا ثبت کنید.', 'error'))],
      3: ['ثبت سفارش', placeOrder],
    }[state.step];
    return h('aside', { class: 'panel summary' },
      h('h3', null, 'خلاصه‌ی سفارش'),
      h('dl', null,
        row('جمع محصولات', toman(q.subtotal)),
        q.discount ? row(`تخفیف (${q.coupon})`, `− ${toman(q.discount)}`) : null,
        row('ارسال', q.shipping ? toman(q.shipping) : 'رایگان'),
        row('مبلغ قابل پرداخت', toman(q.total), 'total')),
      h('button', { class: 'btn block', type: 'button', async onclick(e) { e.target.disabled = true; await next[1](); e.target.disabled = false; } }, next[0]),
      state.step > 1
        ? h('button', { class: 'btn ghost block small', type: 'button', onclick: () => goTo(state.step - 1) }, 'برگشت به مرحله‌ی قبل')
        : h('p', null, h('a', { href: './' }, 'برگشت به فروشگاه')));
  }

  function cartStep() {
    return h('section', { class: 'panel' }, state.quote.items.map((l) => h('div', { class: 'cart-line' },
      h('img', { src: l.image, alt: '', width: 76, height: 95 }),
      h('div', null, h('strong', null, l.name), h('div', { class: 'muted' }, toman(l.price))),
      stepper(l.qty, (v) => { cart.set(l.productId, v); render(); }),
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': `حذف ${l.name}`, onclick() { cart.set(l.productId, 0); render(); } }, icon('trash')))));
  }

  function addressStep() {
    const list = state.addresses;
    if (!list.some((a) => a.id === state.addressId)) state.addressId = list[0]?.id || null;
    const showForm = state.adding || !list.length;
    return h('section', { class: 'stack' },
      list.map((a) => h('label', { class: 'choice' },
        h('input', { type: 'radio', name: 'address', checked: a.id === state.addressId, onchange() { state.addressId = a.id; } }),
        h('span', null, h('strong', null, a.title), h('br'), `${a.receiver} | `, ltr(a.phone), h('br'), h('span', { class: 'muted' }, addressText(a))))),
      showForm
        ? h('div', { class: 'panel' }, h('h3', null, 'آدرس تازه'), addressForm(null, async (saved) => {
          state.addressId = saved.id;
          state.adding = false;
          await render();
          toast('آدرس ذخیره و انتخاب شد.');
        }, list.length ? () => { state.adding = false; render(); } : null))
        : h('div', null, h('button', { class: 'btn ghost', type: 'button', onclick() { state.adding = true; render(); } }, icon('plus'), 'افزودن آدرس تازه')));
  }

  function paymentStep() {
    const q = state.quote;
    const methods = [];
    if (q.codEnabled) methods.push(['cod', 'پرداخت در محل', 'مبلغ را هنگام تحویل بپردازید.']);
    if (q.card) methods.push(['card', 'کارت به کارت', 'واریز کنید و کد پیگیری را ثبت کنید.']);
    if (!methods.some(([m]) => m === state.method)) state.method = methods[0]?.[0] || null;

    const cardBox = q.card ? h('div', { class: 'card-box stack', hidden: state.method !== 'card' },
      h('div', null, `مبلغ ${toman(q.total)} را به این کارت واریز کنید${q.card.holder ? ` (به نام ${q.card.holder})` : ''}:`,
        h('div', { class: 'card-number' }, ltr(q.card.number.replace(/(\d{4})(?=\d)/g, '$1 ')))),
      field('کد پیگیری واریز', { name: 'ref', dir: 'ltr', inputmode: 'numeric', value: state.ref, oninput(e) { state.ref = e.target.value; } }, 'اگر هنوز واریز نکرده‌اید، بعداً از «سفارش‌های من» ثبت کنید.')) : null;

    const coupon = field('کد تخفیف', { name: 'coupon', dir: 'ltr', value: state.coupon });
    return h('section', { class: 'stack' },
      methods.map(([id, title, text]) => h('label', { class: 'choice' },
        h('input', { type: 'radio', name: 'method', checked: id === state.method, onchange() { state.method = id; if (cardBox) cardBox.hidden = id !== 'card'; } }),
        h('span', null, h('strong', null, title), h('br'), h('span', { class: 'muted' }, text)))),
      methods.length ? null : h('p', { class: 'form-error' }, 'فعلاً روش پرداختی فعال نیست.'),
      cardBox,
      h('div', { class: 'panel stack' },
        h('div', { class: 'coupon-row' }, coupon, h('button', {
          class: 'btn ghost', type: 'button',
          async onclick() {
            const code = coupon.querySelector('input').value.trim();
            const previous = state.coupon;
            state.coupon = code;
            try { await loadQuote(); await render(); if (code) toast('کد تخفیف اعمال شد.'); } catch (e) { state.coupon = previous; toast(e.message, 'error'); }
          },
        }, 'اعمال کد')),
        field('توضیح سفارش (اختیاری)', { tag: 'textarea', name: 'note', rows: 2, maxlength: 300, value: state.note, oninput(e) { state.note = e.target.value; } })));
  }

  async function placeOrder() {
    try {
      const { order } = await api('/api/orders', 'POST', {
        items: cart.items(), addressId: state.addressId, paymentMethod: state.method,
        coupon: state.coupon, ref: state.ref, note: state.note,
      });
      cart.clear();
      main.replaceChildren(h('div', { class: 'panel empty' },
        h('h1', null, 'سفارش شما ثبت شد'),
        h('p', null, `شماره‌ی سفارش: ${faId(order.number)} | مبلغ: ${toman(order.total)}`),
        order.payment.status === 'unpaid' && order.payment.method === 'card' ? h('p', null, 'پس از واریز، کد پیگیری را در «سفارش‌های من» ثبت کنید.') : null,
        h('a', { class: 'btn', href: 'account#orders' }, 'دیدن سفارش‌های من')));
      scrollTo(0, 0);
    } catch (e) {
      toast(e.message, 'error');
    }
  }
})();
