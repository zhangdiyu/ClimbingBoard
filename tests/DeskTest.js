'use strict';
const assert=require('node:assert/strict');
const {setup}=require('./ui');
const fs=require('node:fs'),path=require('node:path');
const app=setup(), {ctx,fields,run,calls,click}=app;
for(const file of ['wallart','gyms','beta','room','training','spray']){
  run(fs.readFileSync(path.join(__dirname,'../assets/'+file+'.js'),'utf8'));
}
const locks=[];
ctx.Board.lockQueue=data=>locks.push(JSON.parse(data));
ctx.Board.stopLock=()=>locks.push(null);
const r=ctx.Routes,m=r.model;
const p={brand:'kilter',layout:'ko',angle:40};
r.enter(p);
const choices=r.roomState().choices;
assert(choices.length>1);
const [first,second]=choices;
const step=(op,v='')=>r.action(op,String(v));
step('view',0);
assert(fields.main.innerHTML.includes('problemMap'));
step('collect');
fields.groupName.value='<周六>';
step('createWith');
step('groups');
assert(fields.sheet.innerHTML.includes('&lt;周六&gt;'));
step('groupOpen',0);
step('enqueueAll',0);
assert.equal(r.trainingQueue()[0].id,first.id);
assert.equal(r.trainingQueue()[0].layout,'ko');
assert(!r.roomAction('add','foreign'));
assert(!r.roomAction('add',first.id));
assert(r.roomAction('add',second.id));
assert(r.roomAction('up',second.id));
assert.equal(r.trainingQueue()[0].id,second.id);
step('play',second.id);
step('next');
assert(fields.main.innerHTML.includes(first.name));
step('queue');step('lock');
assert.equal(locks.at(-1).index,1);
ctx.lockChanged(second.id);
assert.equal(locks.at(-1).index,0);
step('flipView');step('light');
assert(!calls.some(c=>c[0]==='light'));
assert(fields.main.innerHTML.includes('恢复原图'));
step('flipView');step('beta');
assert(fields.sheet.innerHTML.includes('Boardsesh'));
assert(ctx.Beta.climb(p,m.seed(p)[0]).includes('/40/view/floats-your-boat-'));
assert.equal(ctx.Beta.valid('https://youtube.com.bad.test/z'),'');
assert.equal(ctx.Beta.valid('http://www.youtube.com/'),'');
assert(ctx.Beta.valid('https://www.bilibili.com/video/av1'));
click('close');
r.enter({...p,angle:35});
assert.equal(locks.at(-1),null);
assert.equal(r.trainingQueue().length,0);
r.enter(p);
assert.equal(r.trainingQueue().length,2);
step('filter');
assert(fields.filterMap.innerHTML.includes('filterSvg'));
fields.sendState.value='unsent';
step('applyRules');
assert(fields.main.innerHTML.includes('排除已完攀'));
const included={id:'1',frames:'p123r2p9r5'};
const f={include:['123'],exclude:['12'],area:['9','8'],inside:false,state:'unsent'};
assert(m.passes(included,f,new Set()));
assert(!m.passes(included,f,new Set(['1'])));
assert(!m.passes(included,{...f,inside:true},new Set()));
assert(!m.passes(included,{...f,include:['12']},new Set()));
assert(m.matchesArea({x:5,y:4},[7,3,3,6]));
assert(!m.matchesArea({x:5,y:4},[7,3,6,6]));
assert(!calls.some(c=>c[0]==='light'));
console.log('Desk integration OK: groups, local room, queue, lock controls, mirrors, Beta links and filters');

// Run actual App + Routes event handlers with the board SVG decoder enabled.
// Simulate a scaled and scrolled SVG by mapping client -> layout coordinates.
function deskHarness(layout,brand='tension'){
  const a=setup();
  a.ctx.atob=data=>Buffer.from(data,'base64').toString('latin1');
  a.run(fs.readFileSync(path.join(__dirname,'../assets/wallart.js'),'utf8'));
  a.notices=[];
  a.ctx.Board.lockQueue=data=>a.notices.push(JSON.parse(data));
  a.ctx.Board.stopLock=()=>a.notices.push(null);
  a.profile={brand,layout,angle:40};
  a.wall=a.ctx.WALLS[layout];
  a.routes=a.ctx.Routes;
  a.step=(op,arg='')=>a.click('r-'+op,String(arg));
  a.catalog=()=>a.calls.filter(c=>c[0]==='catalog').at(-1)[1];
  a.lights=()=>a.calls.filter(c=>c[0]==='light');
  a.routes.enter(a.profile);
  a.sendMeta=(type,rows=[])=>a.ctx.catalogEvent(JSON.stringify({requestId:a.catalog().requestId,type,ready:true,rows}));
  a.sendMeta('status');
  a.sendMeta('list',a.routes.model.seed(a.profile));
  const svg={
    createSVGPoint:()=>({matrixTransform(fn){return fn(this.x,this.y);}}),
    getScreenCTM:()=>({inverse:()=>(x,y)=>({x:(x+17)/2,y:(y-9)/2})})
  };
  a.fields.problemMap=svg;
  a.fields.filterSvg=svg;
  a.point=(target,x,y,event='click',pointerId=17)=>a.fire(event,{
    clientX:2*x-17,clientY:2*y+9,pointerId,
    target:{closest:selector=>selector===target?svg:null}
  });
  a.connect=()=>{
    const {start,one,end}=require('./ui');
    a.step('light');a.send(start);a.send({...one,brand,layouts:[layout]});a.send(end);
    a.step('connect',one.id);
    a.send({type:'link',state:'connected',id:one.id});
  };
  return a;
}
{
  const a=deskHarness('tm16'), {step,fields}=a;
  step('filter');
  assert.match(fields.filterMap.html,/data-hold="631"/);
  // A long TB2 hold extends beyond another placement's nearest-center region.
  const point=(x,y,event,id)=>a.point('#filterMap',x,y,event,id);
  point(46,77);
  assert.match(fields.filterMap.html,/translate\(52 76\)"><circle/);
  step('tool','exclude');point(46,77); // transfer instead of conflicting rules
  step('tool','include');point(52,60);
  step('tool','area');
  let capture,rect={};
  fields.filterMap.setPointerCapture=id=>{capture=id;};
  fields.areaBox={setAttribute:(k,v)=>{rect[k]=v;}};
  point(54,62,'pointerdown');
  assert.equal(capture,17);
  const startMarkup=fields.filterMap.html;
  point(140,100,'pointerdown',18);
  point(120,97,'pointermove',18);
  assert.deepEqual(rect,{});
  point(50,58,'pointermove');
  assert.deepEqual(rect,{x:50,y:58,width:4,height:4});
  assert.equal(fields.filterMap.html,startMarkup,'drag should not rebuild the board');
  point(50,58,'pointerup');
  assert.match(fields.filterHint.textContent,/框内 1 点/);
  point(10,10,'pointerdown');point(155,132,'pointermove');point(0,0,'pointercancel');
  assert.match(fields.filterHint.textContent,/框内 1 点/);
  fields.areaMode.value='any';
  step('applyRules');
  assert.deepEqual(a.catalog().include,['632']);
  assert.deepEqual(a.catalog().exclude,['631']);
  assert.deepEqual(a.catalog().area,['632']);
  // "Entirely inside" passes the complementary list of forbidden placements.
  step('filter');fields.areaMode.value='all';step('applyRules');
  const q=a.catalog();
  assert.equal(q.inside,true);
  assert.equal(q.area.length,a.wall.holds.length-1);
  assert(!q.area.includes('632'));
  assert(q.area.includes('631'));
  assert.equal(a.lights().length,0);
}
{
  const a=deskHarness('tm16'), {routes,step,fields,wall}=a;
  const key='cb.desk.v1.tm16.40', read=()=>JSON.parse(a.storage.get(key));
  const tap=(x,y)=>a.point('#problemMap',x,y);
  step('new');tap(46,77);step('brush','finish');tap(52,60);
  fields.rname.value='队列原版';step('save');
  step('collect');fields.groupName.value='周末';step('createWith');
  step('enqueue');step('queue');step('lock');
  const original=read().queue[0];
  assert.equal(original.name,'队列原版');
  assert.deepEqual(Array.from(wall.parse(original.frames),h=>h.id),['631','632']);
  step('edit');step('brush','hand');tap(88,88);
  fields.rname.value='新版本';step('save');
  const revised=read().queue[0];
  assert.equal(revised.id,original.id);
  assert.equal(revised.name,'新版本');
  assert.deepEqual(Array.from(wall.parse(revised.frames),h=>h.id),['631','632','561']);
  assert.deepEqual(read().groups[0].list,[revised]);
  assert.equal(a.notices.at(-1).items[0].name,'新版本');
  assert.equal(routes.roomState().queue[0].name,'新版本');
  // Reopening a group must use current placements, then mirror the actual LEDs.
  step('groups');step('groupOpen',0);step('groupView','0,0');
  step('mirror');a.connect();
  assert.equal(a.lights().length,0);
  step('light');step('send','abc');
  assert.equal(a.lights().length,1);
  const expected=['753','754','683'].map((id,i)=>({
    led:wall.holds.find(h=>h.id===id).led,role:['start','finish','hand'][i]
  }));
  assert.deepEqual(a.lights()[0][3],expected);
  a.send({type:'light',id:'abc',state:'sent'});
  step('edit');step('delete');step('remove');
  assert.equal(read().queue.length,0);
  assert.equal(read().groups[0].list.length,0);
  assert.equal(a.notices.at(-1),null);
  assert.equal(routes.trainingOpen(original.id),false);
  assert.equal(a.lights().length,1);
}
console.log('Desk gestures OK: scaled SVG hits, cancelled drag, all/any area, custom edit/delete and mirrored LED payload');

// Logbook snapshots are historical evidence, never editable copies under the
// same ID. Opening a modified climb retains the logged mirror flag.
{
  const a=deskHarness('tm16'), {step,fields,storage,click}=a;
  const tap=(x,y)=>a.point('#problemMap',x,y);
  step('new');tap(46,77);step('brush','finish');tap(52,60);
  fields.rname.value='原始记录';step('save');
  step('mirror');step('try');step('mirror');
  const logKey='climbingboard.logbook.v1', frozen=storage.get(logKey);
  const [record]=JSON.parse(frozen);
  assert.equal(record.route.mirrored,true);
  step('edit');step('brush','hand');tap(88,88);
  fields.rname.value='修订线路';step('save');
  click('tab','log');click('log-route',record.id);
  assert.match(fields.main.innerHTML,/修订线路/);
  assert.match(fields.main.innerHTML,/恢复原版/);
  assert.match(fields.toast.textContent,/当前版本/);
  step('collect');fields.groupName.value='日志选线';step('createWith');step('enqueue');
  const desk=JSON.parse(storage.get('cb.desk.v1.tm16.40'));
  assert.equal(desk.queue[0].name,'修订线路');
  assert.deepEqual(desk.queue,desk.groups[0].list);
  assert.deepEqual(Array.from(a.wall.parse(desk.queue[0].frames),h=>h.id),['631','632','561']);
  step('edit');step('delete');step('remove');
  click('tab','log');click('log-route',record.id);
  assert.equal(a.run('tab'),'log');
  assert.match(fields.toast.textContent,/已删除/);
  assert.equal(storage.get(logKey),frozen);
  assert.equal(a.lights().length,0);
}
console.log('Logbook reopen OK: current custom holds, mirror, deletion and immutable historical snapshot');
