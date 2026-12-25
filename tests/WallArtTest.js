'use strict';
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
global.window = global;
require('../assets/holds.js');
require('../assets/wallart.js');
const digest = createHash('sha256');
const colors = {start:'#72fc79',finish:'#ff8bec'}, letters={start:'S',finish:'E'};
let drawn = 0, missing = 0;
for (const [key,w] of Object.entries(WALLS)) {
  const snapshot = JSON.stringify(w.holds);
  const ends=[{...w.holds[0],role:'start'},{...w.holds.at(-1),role:'finish'}];
  const svg=WallArt.diagram(key,w,ends,true,colors,letters);
  assert.match(svg, /id="problemMap"/);
  assert.match(svg, />S<\/text>/);
  assert.match(svg, />E<\/text>/);
  assert.doesNotMatch(svg, /NaN|undefined/);
  if (w.rows) assert.match(svg, />K<\/text>/);
  const present = new Set();
  for (const [,id,transform,d] of svg.matchAll(/data-hold="(\d+)" transform="([^"]*)" fill="[^"]*" d="([^"]*)"/g)) {
    assert.ok(!present.has(id));
    present.add(id);
    digest.update([key,id,transform,d].join('/'));
  }
  drawn += present.size;
  for (const h of w.holds) {
    assert.equal(WallArt.hit(w,h.x,h.y),h);
    if (present.has(h.id)) continue;
    assert.equal(key,'k14');
    assert.ok(+h.id>=1396 && +h.id<=1446);
    assert.ok(svg.includes('data-missing="'+h.id+'"'));
    missing++;
  }
  assert.equal(WallArt.hit(w,-1,-1),null);
  assert.equal(JSON.stringify(w.holds),snapshot);
  if (key==='tm16') assert.equal(WallArt.hit(w,46,77).id,'631'); // off-center poly, nearer another bolt
}
assert.equal(drawn,6200);
assert.equal(missing,51);
assert.equal(digest.digest('hex'),'771a6a6ddda6802b6810c3b04187349807e77d07f3d965faf841112d1f094419');
assert.equal(WallArt.diagram('ko',WALLS.k8,[],false,{},{}),'');
assert.equal(WallArt.hit(WALLS.k8,46,77),null);
console.log('WallArt verified 6,200 traced outlines and 51 fallback positions on 17 layouts.');
