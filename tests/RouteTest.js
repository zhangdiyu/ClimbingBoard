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
// On first use the only requests are status and a local query. The status
// operation unpacks the selected snapshot and must not be interrupted by typing.
const lib=setup(),latest=()=>lib.calls.filter(x=>x[0]==='catalog').at(-1)[1];
const meta={bundled:true,builtInDate:'2026-12-24T08:30:00Z',builtAt:'2026-12-24T08:30:00Z',
  ready:true,totalCount:11,installedCount:1};
const emit=(type,e={})=>lib.ctx.catalogEvent(JSON.stringify({type,requestId:latest().requestId,...meta,...e}));
const strip=()=>lib.fields.catalogSync.html;
const shown=()=>lib.fields.routeRows.html;
const sample=Array.from({length:30},(_,i)=>({...row,id:'loaded'+i,name:'已解压的线路 '+i}));
lib.click('tab','routes');
assert.equal(latest().op,'status');
emit('progress',{ready:false,message:'正在展开内置线路包',progress:32});
assert.match(strip(),/正在展开内置线路包 · 32%/);
lib.fields.routeQ.value='abc';lib.fire('input',{target:lib.fields.routeQ});lib.advance();
assert.equal(latest().op,'status');
emit('status');
assert.equal(latest().op,'list');assert.equal(latest().q,'abc');
emit('list',{rows:sample,more:true});
assert.deepEqual(lib.calls.filter(x=>x[0]==='catalog').map(x=>x[1].op),['status','list']);
assert.match(shown(),/已显示 30 条/);assert.match(strip(),/已离线 · 2026-12-24/);
assert.match(strip(),/在线更新/);lib.click('r-updates');
assert.match(lib.fields.sheet.html,/已内置 11 个线路包/);assert.match(lib.fields.sheet.html,/一键更新全部/);
assert.match(lib.fields.sheet.html,/仅更新当前线路包/);
lib.click('r-syncAll');assert.equal(latest().op,'syncAll');
const idAll=latest().requestId;
assert.equal(lib.run('modal'),'');
emit('progress',{message:'正在检查',progress:47});
assert.match(strip(),/正在检查 · 47%/);assert.match(strip(),/取消更新/);
lib.fields.routeQ.value='def';lib.fire('input',{target:lib.fields.routeQ});lib.advance();
assert.equal(latest().op,'syncAll');assert.equal(latest().requestId,idAll);
lib.click('r-cancel');assert.equal(latest().op,'cancel');
emit('status',{requestId:idAll,failedCount:1,message:'过期消息'});assert.doesNotMatch(strip(),/过期消息/);
emit('status',{message:'已取消'});
assert.equal(latest().op,'list');assert.equal(latest().q,'def');
emit('list',{rows:sample});assert.match(shown(),/已显示 30 条/);
lib.click('r-updates');lib.click('r-syncAll');
emit('status',{failedCount:0,message:'11 个线路包均为最新'});assert.equal(latest().op,'list');
emit('list',{rows:sample});lib.advance();assert.match(strip(),/全部检查完成 · 11 个线路包均为最新/);
lib.click('r-dismiss');assert.doesNotMatch(strip(),/全部检查完成/);
lib.click('r-updates');lib.click('r-syncAll');
emit('status',{failedCount:1,failures:['Tension 10 · <err>'],message:'已更新 1 个，未变 9 个，失败 1 个'});
emit('list',{rows:sample});
assert.match(strip(),/部分线路包更新失败/);assert.match(strip(),/Tension 10 · &lt;err&gt;/);
assert.doesNotMatch(strip(),/全部检查完成/);
lib.click('r-updates');lib.click('r-sync');assert.equal(latest().op,'sync');
emit('error',{message:'无法连接线路库'});assert.equal(latest().op,'list');
emit('list',{rows:sample});
assert.match(strip(),/在线更新失败/);assert.match(shown(),/已解压的线路 0/);
lib.click('r-updates');lib.click('r-removeDb');assert.match(lib.fields.sheet.html,/移除已解压的数据/);
lib.click('r-deleteDb');assert.equal(latest().op,'delete');
emit('status',{ready:false,builtAt:'',installedCount:0});assert.equal(latest().op,'delete');
assert.match(strip(),/打开内置包/);assert.doesNotMatch(strip(),/已离线/);
lib.click('r-status');assert.equal(latest().op,'status');
emit('status');emit('list',{rows:sample});assert.match(strip(),/已离线/);
// Two identical walls must never share a device selection.
const twin=setup(),other={...one,id:'def',serial:'005',name:'Kilter Board#005@3'};
twin.click('scan');twin.send(start);twin.send(one);twin.send(other);twin.send(end);
function selectWall(id,action){
  twin.click('device',id);
  twin.fields.layout.value='ko';twin.fire('change',{target:twin.fields.layout});
  twin.click(action);
}
selectWall('abc','routes');
twin.send({type:'link',state:'connected',id:'abc'});
twin.click('r-view','0');twin.click('r-light');assert.equal(twin.run('modal'),'confirmLight');
twin.click('close');twin.click('tab','home');selectWall('def','remember');
twin.click('tab','routes');twin.click('r-view','0');twin.click('r-light');
assert.equal(twin.run('modal'),'lampPicker');assert.match(twin.fields.sheet.html,/#005/);
twin.click('r-send','abc');assert.equal(light(twin).length,0);
const simulatedOnly=setup([{demo:true,brand:'kilter',device:'demo1001',layout:'ko',angle:40}]);
assert.equal(simulatedOnly.ctx.currentProfile(),null);
const paired=setup();paired.click('scan');paired.send(start);paired.send(one);paired.send(end);
paired.click('connect','abc');paired.send({type:'link',state:'connected',id:'abc'});
paired.click('tab','routes');paired.click('r-view','0');paired.click('r-light');paired.click('r-connect','abc');
assert.equal(paired.run('modal'),'');assert.equal(paired.calls.filter(x=>x[0]==='connect').length,1);
assert.equal(light(paired).length,0);
const demo=setup([],true);
demo.click('tab','routes');assert.match(demo.fields.main.html,/55 条 40° 示例线路/);
assert.doesNotMatch(demo.fields.main.html,/data-act="r-updates"/);
demo.click('r-view','0');demo.click('r-light');demo.advance();
demo.click('r-connect','demo1001');demo.click('r-send','demo1001');assert.equal(demo.calls.length,0);
console.log('Routes OK: offline unpack, online update, cancel, recovery, 55 climbs, 84 layout matches, logs, editor, favorites, paging and 3 gated light flows');
