'use strict';
// پایگاه داده‌ی ساده: یک فایل JSON در پوشه‌ی data
const fs = require('fs');
const path = require('path');

module.exports = function openDb(dir, seed) {
  fs.mkdirSync(path.join(dir, 'uploads'), { recursive: true });
  const file = path.join(dir, 'db.json');
  const db = { data: null, save };

  function save() {
    const json = JSON.stringify(db.data, null, 2);
    const tmp = file + '.tmp';
    fs.writeFileSync(tmp, json);
    try { fs.renameSync(tmp, file); } catch { fs.writeFileSync(file, json); }
  }

  if (fs.existsSync(file)) {
    db.data = JSON.parse(fs.readFileSync(file, 'utf8'));
    // عکس قدیمی محصول با عکس تازه جایگزین می‌شود
    const old = db.data.products.filter((p) => /^\/img\/sharifeh(-v2)?\.jpg$/.test(p.image));
    if (old.length) {
      old.forEach((p) => { p.image = '/img/sharifeh-v3.webp'; });
      save();
    }
  } else {
    db.data = seed();
    save();
  }
  return db;
};
