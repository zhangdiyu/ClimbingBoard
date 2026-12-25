'use strict';
// Run with node tests/HoldsTest.js. No browser, Bluetooth or network access.
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
global.window = {};
require('../assets/catalog.js');
require('../assets/holds.js');
const walls = window.WALLS;

// Computed from the unpacked source tuples before packing holds.js.
const reference = {
  "ko": "ae64775767f15e15126b5a72ea40f8a77382483d7bb10676d87026387fdb050f",
  "k16": "17fd221b01c26e41e7decd0618688d3c326e509b5f537de021d89a77dbc2dc9a",
  "k8": "cc0832dfc308ff583b91ed6b49960faf5ddce72f9a239db6c9de74e8fa375368",
  "k14": "10e4e5d4e672493279d5e12e34e2786d14d64a40a8a21b94a75e3c3fb4ab8d1e",
  "kh": "a35effe971dc697da199611579b4365c108b17fddccdaca7b8e9ed73c50e9bc9",
  "tm": "01a9f40645d3fd70aa7e58ccb9088556418ba4c9e7da85ec865fe58deda2ac53",
  "ts": "8913ecf8d242214f33016084cecd179e7bce9eaedd214dee6831470bfd017411",
  "t1": "1e7d7413698a225b2c0d367b4042584ea826fd73b108363e15a0bf04990b0c1e",
  "tm8": "b239988616c3c780985f7db01176d78cb7bb4baecf9078f02981bc52bbebc8a4",
  "tm16": "72ff31be322a4c056b6ecc9ecf6a6648aa4295decf556825e02d7f8040209061",
  "ts16": "bdbda2c07d258572a94d4b2425d8f71dd1fd5360fe31aad070ff9f07bd969dd7",
  "m16": "3bc9f24632b987f2ab338b96829c97c1c283d4020832c452cf0cf6961b6cb0cd",
  "m17": "c190363e58959d33114e6c40dd10a4499c68666427b3c70189e2e018f9a26de7",
  "m19": "61be73b9a5bcaea0f749875ad043a67dcced4cf5baad519cfc6d8d117e4aad50",
  "m24": "544272f5f3e8738441aeada847078a8dfe26c843ee17ae7a360282ae6c2d6469",
  "mm20": "d51c9635f0e641005e0790bf7689375ef90da6b87c86f33cffe036a045474d17",
  "mm25": "11844c62536dfeec621b588794d2078bb64b22dde84cd26b64998f3689372b45"
};
assert.deepEqual(Object.keys(walls).sort(), window.CATALOG.layouts.map(l => l.id).sort());
assert.deepEqual(Object.keys(walls).sort(), Object.keys(reference).sort());
let total = 0;
for (const [key, w] of Object.entries(walls)) {
  const canonical = [w.layoutId, w.sizeId, w.width, w.height, w.sets,
    w.holds.map(h => [+h.id, h.x, h.y, h.led, h.set, h.mirror && +h.mirror, h.coord || null])];
  assert.equal(createHash('sha256').update(JSON.stringify(canonical)).digest('hex'), reference[key], key);
  const byId = new Map(w.holds.map(h => [h.id, h]));
  const start = Object.keys(w.roles).find(r => w.roles[r] === 'start');
  assert.equal(byId.size, w.holds.length, key + ' unique placement IDs');
  assert.equal(new Set(w.holds.map(h => h.led)).size, byId.size, key + ' unique LED addresses');
  assert.equal(new Set(w.holds.map(h => [h.x,h.y].join(','))).size, byId.size, key + ' unique coordinates');
  for (const h of w.holds) {
    assert.match(h.id, /^[1-9]\d*$/);
    assert.ok(w.sets.includes(h.set));
    assert.ok(h.x > 0 && h.x < w.width && h.y > 0 && h.y < w.height);
    assert.ok(Number.isInteger(h.led) && h.led >= 0 && h.led < (w.rows ? w.rows * 11 : 1024));
    if (h.mirror != null) {
      const twin = byId.get(h.mirror);
      assert.equal(twin.mirror, h.id);
      assert.equal(twin.x + h.x, w.width);
      assert.equal(twin.y, h.y);
    }
    if (['t1','tm','tm8','tm16'].includes(key)) assert.ok(h.mirror);
    assert.deepEqual(w.parse('p'+h.id+'r'+start), [{...h, role:'start'}]);
  }
  const token = 'p' + w.holds[0].id + 'r' + start;
  for (const bad of ['', null, {}, undefined, 'p99999999r'+start, 'p'+w.holds[0].id+'r999',
    token+' ', 'x'+token, token+token, token+'p', token+'|'+token, token+'p99999999r1'])
    assert.equal(w.parse(bad), null, 'reject incomplete or ambiguous frame on '+key);
  total += w.holds.length;
}
const decode = (key, text) => walls[key].parse(text).map(h => [h.led,h.role]);
assert.deepEqual(decode('ko','p1447r12p1073r13p1395r14'), [[0,'start'],[1,'hand'],[476,'finish']]);
assert.deepEqual(decode('tm','p672r5p794r7'), [[0,'start'],[560,'finish']]);
assert.deepEqual(decode('ts','p802r1p1299r3'), [[0,'start'],[577,'finish']]);
assert.deepEqual(decode('ts16','p802r1p1299r3'), [[105,'start'],[682,'finish']]);
assert.equal(walls.tm.parse('p1340r5'), null); // expansion-only hold
assert.ok(walls.tm16.parse('p1340r5'));
assert.deepEqual(decode('m16','p18r42p198r44'), [[109,'start'],[197,'finish']]);
assert.equal(walls.m16.parse('p1r42'), null); // A1 is empty on 2016
assert.equal(walls.m17.parse('p1r45'), null); // no separate illuminated feet
assert.deepEqual(decode('m24','p1r42p2r43p189r44'), [[0,'start'],[35,'hand'],[18,'finish']]);
assert.deepEqual(decode('mm25','p1r42p2r43p132r44'), [[0,'start'],[23,'hand'],[131,'finish']]);
assert.equal(walls.mm20.parse('p123r44')[0].coord, 'B12');
assert.equal(walls.mm20.parse('p123r44')[0].led, 12);
assert.equal(total, 6251);
console.log('Verified '+Object.keys(walls).length+' layouts and '+total+' placement-to-LED mappings.');

// Read all Kilter alias groups (including mixed snapshots), but always write
// the layout's native codes. Check the actual editor and light packet paths.
const model=require('./ui').setup().ctx.Routes.model;
const names=['start','hand','finish','foot'];
for (const [key,w] of Object.entries(walls)) {
  const kilter=key.startsWith('k');
  const preferred=w.rows || key==='kh' ? 42 : kilter ? 12 : 1;
  const first=w.holds.slice(0,w.rows ? 3 : 4);
  const encode=bases=>first.map((h,i)=>'p'+h.id+'r'+(bases[i%bases.length]+i)).join('');
  const canonical=encode([preferred]);
  const samples=kilter ? [[12],[20],[24],[28],[32],[42],[12,20,42],[24,28,32,42]] : w.rows ? [[42]] : [[1],[5]];
  for (const bases of samples) {
    const seq=w.parse(encode(bases));
    assert.deepEqual(seq,first.map((h,i)=>({...h,role:names[i]})),key+' '+bases);
    assert.equal(model.frame(w,seq),canonical,key+' preferred encoding');
    const packet=JSON.parse(JSON.stringify(model.payload(w,seq)));
    assert.deepEqual(packet,first.map((h,i)=>({led:h.led,role:names[i],...(w.rows?{rows:w.rows}:{})})));
  }
  const prefix='p'+first[0].id+'r';
  const invalid=kilter ? [1,5,11,16,19,36,37,38,39,40,41,46] : w.rows ? [1,5,12,15,20,23,45] : [12,15,20,23,42,45];
  for(const code of invalid) assert.equal(w.parse(prefix+code),null,key+' unexpected role '+code);
  if(kilter) assert.equal(w.parse(prefix+'12'+prefix+'22'),null,'a repeated hold stays invalid across aliases');
}
console.log('Kilter aliases verified: all 6 groups, mixed roles, preferred frame encoding and unchanged LED payloads.');
