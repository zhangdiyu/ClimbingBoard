'use strict';
const assert=require('node:assert/strict');
const {setup,one,start,end}=require('./ui');
const a=setup(),m=a.ctx.Routes.model;
const all=new Set();
let n=0;
for(const l of a.ctx.CATALOG.layouts){
  const p={brand:l.brand,layout:l.id,angle:40},w=a.ctx.WALLS[l.id];
  const seed=m.seed(p);
  assert.ok(seed.length);
  for(const r of seed){
    const h=w.parse(r.frames),packet=m.payload(w,h);
    assert.equal(packet.length,h.length);
    assert.equal(new Set(packet.map(x=>x.led)).size,h.length);
    assert.ok(packet.every((x,i)=>x.led===h[i].led&&x.role===h[i].role));
    assert.equal(w.parse(r.frames+'p99999999r1'),null);
    assert.equal(m.payload(w,h.filter(x=>x.role!=='finish')),null);
    assert.equal(m.payload(w,h.filter(x=>x.role!=='start')),null);
    if(l.id==='tm'){
      const rev=m.mirroredPicks(w,h);
      assert.equal(m.frame(w,m.mirroredPicks(w,rev)),m.frame(w,h));
    }
    all.add(r.id);n++;
  }
}
assert.equal(n,84);assert.equal(all.size,55);
const getLog=x=>JSON.parse(x.storage.get('climbingboard.logbook.v1'));
const light=x=>x.calls.filter(v=>v[0]==='light');
a.click('tab','routes');a.click('r-view','0');a.click('r-fav');
assert.match(a.fields.main.html,/取消收藏/);
a.click('r-try');a.click('r-finish');
let entries=getLog(a);assert.equal(entries.length,1);
assert.deepEqual(entries[0].tries.map(t=>t.sent),[false,true]);
a.click('tab','log');assert.match(a.fields.main.html,/查看线路/);
a.click('log-route',entries[0].id);assert.match(a.fields.main.html,/Floats Your Boat/);
a.ctx.goBack();a.click('r-section','fav');assert.match(a.fields.main.html,/Floats Your Boat/);
a.click('r-new');a.fields.rname.value='试一试';a.click('r-save');
assert.doesNotMatch(a.fields.main.html,/删除自定线路/);
const w=a.ctx.WALLS.ko;
m.mark(w.holds[0].id);a.click('r-brush','finish');m.mark(w.holds.at(-1).id);
a.click('r-undo');a.click('r-save');assert.match(a.fields.main.html,/保存线路/);
m.mark(w.holds.at(-1).id);a.click('r-save');assert.match(a.fields.main.html,/试一试/);
a.click('r-edit');a.fields.rname.value='第二版';a.click('r-save');a.ctx.goBack();
assert.match(a.fields.main.html,/第二版/);assert.doesNotMatch(a.fields.main.html,/试一试/);
assert.equal(light(a).length,0);
for(const [brand,layout] of [['kilter','ko'],['tension','tm'],['moon','m16']]){
  const b=setup(),R=b.ctx.Routes;
  R.enter({brand,layout,angle:40});b.click('r-view','0');
  if(brand==='tension'){
    b.click('r-mirror');b.click('r-try');const e=getLog(b)[0];
    assert.ok(e.route.mirrored);b.click('tab','log');b.click('log-route',e.id);
    assert.match(b.fields.main.html,/恢复原版/);
  }
  b.click('r-light');b.send(start);b.send({...one,brand,id:'abc'});
  b.send({...one,brand:brand==='moon'?'tension':'moon',id:'wrong'});b.send(end);
  b.click('r-connect','wrong');assert.equal(b.calls.filter(v=>v[0]==='connect').length,0);
  b.click('r-connect','abc');b.send({type:'link',state:'connected',id:'abc'});
  b.click('r-send','abc');assert.equal(light(b).length,0);
  b.click('r-light');assert.match(b.fields.sheet.html,/点亮这条线/);
  b.click('r-send','wrong');assert.equal(light(b).length,0);
  b.click('r-send','abc');b.click('r-send','abc');assert.equal(light(b).length,1);
  const [,id,family,seq]=light(b)[0];assert.equal(id,'abc');assert.equal(family,brand);
  assert.ok(seq.every(x=>Number.isInteger(x.led)&&x.led>=0));
  if(brand==='moon')assert.ok(seq.every(x=>x.rows===18));
  b.send({type:'light',id:'abc',state:'sent',message:'OK'});
  b.click('r-light');b.ctx.paused();b.click('r-send','abc');assert.equal(light(b).length,1);
  assert.equal(b.calls.filter(v=>v[0]==='url').length,0);
}
const c=setup(),event=(e)=>c.ctx.catalogEvent(JSON.stringify({requestId:c.calls.at(-1)[1].requestId,...e}));
c.click('tab','routes');event({type:'status',ready:false});c.click('r-sync');
event({type:'status',ready:true});assert.equal(c.calls.at(-1)[1].op,'list');
const row=m.seed({layout:'ko',brand:'kilter',angle:40})[0];
event({type:'list',ready:true,more:true,rows:[{...row,name:'<a>OK'}, {...row,frames:row.frames+'p99999999r1'}]});
assert.match(c.fields.routeRows.html,/&lt;a&gt;OK/);assert.match(c.fields.routeRows.html,/略过本页 1 条/);
c.click('r-more');assert.equal(c.calls.at(-1)[1].offset,30);
c.click('r-section','mine');event({type:'list',ready:true,rows:[row]});
assert.doesNotMatch(c.fields.routeRows.html,/Floats Your Boat/);
const demo=setup([],true);
demo.click('tab','routes');demo.click('r-view','0');demo.click('r-light');demo.advance();
demo.click('r-connect','demo1001');demo.click('r-send','demo1001');assert.equal(demo.calls.length,0);
console.log('Routes OK: 55 climbs, 84 layout matches, logs, editor, favorites, paging and 3 gated light flows');
