// Rebuild with Node 18+: node tools/wallart.js [path-to-board-art-geometry/src/generated]
// A source checkout is optional. Without one, read the pinned public geometry.
// Parse only numeric outline rows. Never execute downloaded JavaScript.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const rev = 'f017a53f4d2adc3beb682074f941fc68c409c410';
const source = 'https://raw.githubusercontent.com/boardsesh/boardsesh/' + rev +
  '/packages/shared/board-art-geometry/src/generated/';
const out = path.resolve(__dirname, '../assets/wallart.js');
global.window = {};
require('../assets/holds.js');

// Radius in hundredths of one cell, expressed independently on the two axes.
// In Aurora board-render/src/board-details.ts, r = 4 * horizontal px/in.
// In MoonBoard the grid has margins, but r is based on the full artwork.
const pixels = {
  ko:[1080,1170], k16:[1477,1200], k8:[1080,1755], k14:[1080,1350], kh:[1080,1504],
  tm:[1080,1144], ts:[1080,1144], t1:[1080,1755], tm8:[1080,1767], tm16:[1461,1144], ts16:[1461,1144]
};
function scale(key, w) {
  if (!w.rows) {
    const [width, height] = pixels[key];
    return [50, 50 * width / w.width * w.height / height];
  }
  const [height, gridX, gridY] = w.rows === 12 ? [694, .8445, .8636] : [1000, .85, .90];
  const r = .525 * Math.min(650 / 11, height / w.rows);
  return [100 * r * 11 / (650 * gridX), 100 * r * w.rows / (height * gridY)];
}
async function read(file) {
  if (process.argv[2]) return fs.readFileSync(path.join(process.argv[2], file), 'utf8');
  const res = await fetch(source + file);
  if (!res.ok) throw Error(file + ' ' + res.status);
  return res.text();
}
async function build() {
  const lines = [];
  for (const [key, w] of Object.entries(window.WALLS)) {
    const brand = {k:'kilter', t:'tension', m:'moonboard'}[key[0]];
    const file = brand + '/' + w.layoutId + '-' + w.sizeId + '.cjs';
    const src = await read(file);
    const rows = src.split('  outlines: {')[1].split('  },')[0];
    const shapes = new Map();
    for (const [, id, points] of rows.matchAll(/^\s*(\d+): (\[[0-9.,-]+\]),$/gm)) {
      if (shapes.has(id)) throw Error('Duplicate ID in ' + file);
      shapes.set(id, JSON.parse(points));
    }
    const s = scale(key, w);
    const bytes = [];
    let count = 0;
    for (const h of w.holds) {
      if (!shapes.has(h.id)) {
        if (key === 'k14' && +h.id >= 1396 && +h.id <= 1446) continue;
        throw Error('Missing outline ' + file + ' #' + h.id);
      }
      const points = shapes.get(h.id);
      if (+h.id > 65535 || points.length > 254 || points.length < 6 || points.length % 2)
        throw Error('Invalid record ' + file + ' #' + h.id);
      bytes.push(h.id >> 8, h.id & 255, points.length);
      for (const [i, value] of points.entries()) {
        const n = Math.round(value * s[i % 2]) + 128;
        if (!Number.isInteger(n) || n < 0 || n > 255) throw Error('Offset out of range ' + file);
        bytes.push(n);
      }
      count++;
    }
    console.log(file, count, '/', w.holds.length);
    lines.push('  ' + key + ': [' + w.layoutId + ',' + w.sizeId + ',"' + Buffer.from(bytes).toString('base64') + '"],');
  }
  const original = fs.readFileSync(out, 'utf8');
  const marker = /\/\* BEGIN OUTLINES \*\/[\s\S]*?\/\* END OUTLINES \*\//;
  if (!marker.test(original)) throw Error('Cannot find outline table');
  fs.writeFileSync(out, original.replace(marker, ['/* BEGIN OUTLINES */', ...lines, '/* END OUTLINES */'].join('\n')));
}
build().catch(err => { console.error(err); process.exitCode = 1; });
