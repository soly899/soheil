// پیش از نمایش صفحه اجرا می‌شود تا رنگ‌ها پرش نداشته باشند
(function () {
  var theme = null;
  try { theme = localStorage.getItem('vssm-theme'); } catch (e) { /* ذخیره‌سازی در دسترس نیست */ }
  if (!theme) theme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  document.documentElement.dataset.theme = theme;
})();
