const toman = n => n.toLocaleString("fa-IR") + " تومان";
const $ = id => document.getElementById(id);
function el(tag, text) { const e = document.createElement(tag); e.textContent = text; return e; }

document.title = `${CONFIG.productName} | ${CONFIG.storeName}`;
document.querySelectorAll("[data-text]").forEach(e => e.textContent = CONFIG[e.dataset.text]);
$("price").textContent = toman(CONFIG.price);
if (CONFIG.oldPrice) { $("oldPrice").textContent = toman(CONFIG.oldPrice); $("oldPrice").hidden = false; }
$("productImage").src = CONFIG.image;
$("productImage").alt = CONFIG.productName;

CONFIG.features.forEach(f => {
  const a = document.createElement("article");
  a.append(el("h3", f.title), el("p", f.text));
  $("features").append(a);
});
CONFIG.faq.forEach(f => {
  const d = document.createElement("details");
  d.append(el("summary", f.q), el("p", f.a));
  $("faq").append(d);
});

const form = $("orderForm");
const quantity = () => Math.min(20, Math.max(1, parseInt(form.qty.value, 10) || 1));
const updateTotal = () => $("total").textContent = toman(quantity() * CONFIG.price);
form.qty.addEventListener("input", updateTotal);
updateTotal();

form.addEventListener("submit", e => {
  e.preventDefault();
  if (!CONFIG.whatsapp) {
    $("status").textContent = "ثبت سفارش هنوز فعال نشده است.";
    return;
  }
  const message = [
    `سفارش جدید: ${CONFIG.productName}`,
    `نام: ${form.elements.name.value}`,
    `موبایل: ${form.phone.value}`,
    `تعداد: ${quantity()}`,
    `جمع: ${toman(quantity() * CONFIG.price)}`,
    `نشانی: ${form.address.value}`
  ].join("\n");
  $("status").textContent = "برای تکمیل سفارش، پیام را در واتساپ ارسال کنید.";
  location.href = `https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(message)}`;
});
