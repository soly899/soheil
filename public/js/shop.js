// صفحه‌ی اصلی فروشگاه
(async function () {
  const main = $('#main');
  let config;
  let products;
  try {
    ({ config } = await initLayout());
    ({ products } = await api('/api/products'));
  } catch (e) {
    main.append(h('p', { class: 'wrap empty' }, e.message));
    return;
  }

  const wanted = new URLSearchParams(location.search).get('p');
  const product = products.find((p) => p.id === wanted) || products.find((p) => p.featured) || products[0];

  if (product) main.append(...productSections(product));
  else main.append(h('p', { class: 'wrap empty' }, 'فعلاً محصولی برای فروش نیست.'));

  const others = products.filter((p) => p !== product);
  if (others.length) {
    main.append(h('section', { class: 'wrap section' },
      h('h2', null, 'محصولات دیگر'),
      h('div', { class: 'product-grid' }, others.map(productCard))));
  }

  main.append(
    h('section', { class: 'wrap section', id: 'faq' },
      h('h2', null, 'پرسش‌های پرتکرار'),
      h('div', { class: 'faq' }, config.faqs.map((f) => h('details', null, h('summary', null, f.q), h('p', null, f.a))))),
    contactSection(config.settings));

  if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();

  function productSections(p) {
    let qty = 1;
    const soldOut = p.stock !== null && p.stock < 1;
    const notices = p.notice.split('\n').filter((line) => line.trim());
    const featureIcons = ['drop', 'bottle', 'leaf'];
    document.title = `vssm | ${p.name}`;

    return [
      h('section', { class: 'wrap hero', id: 'product' },
        h('div', null,
          h('h1', null, p.name),
          h('p', { class: 'tagline' }, p.tagline),
          h('div', { class: 'price-row' },
            h('span', { class: 'price' }, fa(p.price), h('small', null, ' تومان')),
            p.oldPrice ? h('del', null, toman(p.oldPrice)) : null),
          soldOut ? h('p', { class: 'tag bad' }, 'ناموجود') : h('div', { class: 'buy-row' },
            stepper(qty, (v) => { qty = v; }, p.stock ?? 50),
            h('button', { class: 'btn main', type: 'button', onclick() { cart.set(p.id, qty); location.href = 'checkout'; } }, 'ادامه خرید'),
            h('button', { class: 'btn ghost', type: 'button', onclick() { cart.add(p.id, qty); toast('به سبد خرید اضافه شد.'); } }, 'افزودن به سبد')),
          p.stock !== null && p.stock > 0 && p.stock <= 5 ? h('p', { class: 'stock-note' }, `فقط ${fa(p.stock)} عدد در انبار مانده است.`) : null,
          notices.length ? h('p', { class: 'safety-line' }, icon('alert'), h('span', null, notices[0])) : null),
        h('div', { class: `hero-photo${/\.(webp|png)$/.test(p.image) ? ' cutout' : ''}` }, h('img', { src: p.image, alt: p.name, width: 1200, height: 1500 }))),

      p.features.length ? h('section', { class: 'band', id: 'features' },
        h('div', { class: 'wrap features' }, p.features.map((f, i) => h('div', { class: 'feature' },
          h('span', { class: 'seal' }, icon(featureIcons[i % 3])),
          h('div', null, h('h3', null, f.title), h('p', null, f.text)))))) : null,

      h('section', { class: 'wrap section about' },
        h('div', null, h('h2', null, 'درباره‌ی محصول'), h('p', null, p.description)),
        notices.length ? h('aside', { class: 'notice' },
          h('h3', null, icon('alert'), 'پیش از مصرف بخوانید'),
          h('ul', null, notices.map((n) => h('li', null, n)))) : null),

      h('section', { class: 'wrap section' },
        h('h2', null, 'خرید در سه قدم'),
        h('ol', { class: 'steps' },
          h('li', null, h('h3', null, 'ساخت حساب'), h('p', { class: 'muted' }, 'با شماره‌ی موبایل و یک رمز.')),
          h('li', null, h('h3', null, 'انتخاب آدرس'), h('p', { class: 'muted' }, 'آدرس را یک بار ثبت کنید و دفعه‌های بعد انتخابش کنید.')),
          h('li', null, h('h3', null, 'پرداخت و پیگیری'), h('p', { class: 'muted' }, 'سفارش را ثبت کنید و مرحله‌ی آن را در پنل ببینید.')))),
    ].filter(Boolean);
  }

  function productCard(p) {
    const url = `./?p=${encodeURIComponent(p.id)}`;
    return h('article', { class: 'product-card' },
      h('a', { href: url }, h('img', { src: p.image, alt: p.name, loading: 'lazy', width: 400, height: 500 })),
      h('div', { class: 'body' },
        h('a', { class: 'title', href: url }, h('h3', null, p.name)),
        h('strong', null, toman(p.price)),
        p.stock !== null && p.stock < 1
          ? h('button', { class: 'btn', disabled: true }, 'ناموجود')
          : h('button', { class: 'btn', type: 'button', onclick() { cart.add(p.id, 1); toast('به سبد خرید اضافه شد.'); } }, 'افزودن به سبد')));
  }

  function contactSection(s) {
    return h('section', { class: 'wrap section contact', id: 'contact' },
      h('div', { class: 'contact-list' },
        h('h2', null, 'تماس با ما'),
        h('p', { class: 'muted' }, 'پرسشی دارید؟ پیام بگذارید تا با شما تماس بگیریم.'),
        s.contactPhone ? h('p', null, icon('phone'), ltr(s.contactPhone)) : null,
        s.contactAddress ? h('p', null, icon('pin'), s.contactAddress) : null),
      h('div', { class: 'panel' }, form([
        h('div', { class: 'form-grid' },
          field('نام', { name: 'name', required: true, autocomplete: 'name' }),
          field('موبایل', { name: 'phone', required: true, type: 'tel', dir: 'ltr', autocomplete: 'tel' }),
          field('پیام', { tag: 'textarea', name: 'text', rows: 4, required: true, maxlength: 1000, full: true }))],
      'ارسال پیام',
      async (data, el) => {
        await api('/api/contact', 'POST', data);
        el.reset();
        toast('پیام شما رسید.');
      })));
  }
})();
