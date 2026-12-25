// Controller names, unique saved identity and partial model hints are separate
// sources. Only a previously trusted identity can auto-connect.
'use strict';
const assert=require('node:assert/strict');
const {setup,one,profile,start,end}=require('./ui');
function scan(d,walls=[]){
 const a=setup(walls);a.click('scan');a.send(start);a.send(d);a.send(end);
 return a;
}
function select(d,walls=[]){
 const a=scan(d,walls);a.click('device',d.id);return a;
}
const plain=select(one);
assert.equal(plain.fields.layout.value,'');
assert.match(plain.fields.sheet.html,/按实物选择/);
plain.click('quickLayout','k8');
assert.equal(plain.fields.layout.value,'k8');
plain.click('quickLayout','mm20');
assert.equal(plain.fields.layout.value,'k8');
const partial={...one,brand:'tension',name:'Tension Board 2 Mirror',layouts:['tm','tm8','tm16']};
const b=select(partial);
assert.equal(b.fields.layout.value,'');
assert.match(b.fields.layout.html,/TB2 Mirror 8×12/);
assert.doesNotMatch(b.fields.layout.html,/Spray|TB1/);
b.click('quickLayout','tm16');assert.equal(b.fields.layout.value,'tm16');
b.click('quickLayout','ts');assert.equal(b.fields.layout.value,'tm16');
const exact={...one,brand:'moon',serial:'',name:'MoonBoard Mini 2025',layouts:['mm25']};
const c=select(exact);
assert.equal(c.fields.layout.value,'mm25');assert.equal(c.fields.angle.value,'40');
assert.equal(c.calls.filter(x=>x[0]==='connect').length,0);
const other=select({...one,id:'def'},[profile]);
assert.equal(other.fields.layout.value,'ko');
assert.equal(other.fields.angle.value,'40');
assert.equal(other.fields.auto.checked,false);
assert.equal(other.calls.filter(x=>x[0]==='connect').length,0);
const collision=select({...one,id:'ghi'},[profile,{...profile,device:'def',key:'2',layout:'k8'}]);
assert.equal(collision.fields.layout.value,'');
assert.equal(select({...one,brand:'tension',id:'xyz'},[profile]).fields.layout.value,'');
const changed={...one,layouts:['k8']};
const mismatch=scan(changed,[profile]);
assert.equal(mismatch.calls.filter(x=>x[0]==='connect').length,0);
mismatch.click('device',one.id);
assert.match(mismatch.fields.sheet.html,/自动连接已暂停/);
assert.equal(mismatch.fields.layout.value,'');
const guard=setup();
guard.ctx.Routes.enter({brand:'kilter',layout:'ko',angle:40});
guard.click('r-view','0');guard.click('r-light');guard.send(start);guard.send(changed);guard.send(end);
guard.click('r-connect',changed.id);
assert.equal(guard.calls.filter(x=>x[0]==='connect').length,0);
assert.match(guard.fields.sheet.html,/款式不符/);
const paired=scan({...one,layouts:['ko','k8']},[profile]);
assert.equal(paired.fields.layout.value,'ko');assert.equal(paired.fields.angle.value,'35');
assert.equal(paired.calls.filter(x=>x[0]==='connect').length,1);
for (const app of [plain,b,c,other,collision,mismatch,guard,paired]){
  assert.equal(app.calls.filter(x=>x[0]==='light').length,0);
}
console.log('Recognition OK: exact, partial, unknown, local pairing, reused serial, conflict and lamp guards');

// A supplied, exact controller hint must select that size's table, not just
// the brand. Confirm the bridge receives its LED addresses and Moon row count.
// This exercises the JS half of the flow, not a physical Bluetooth radio.
let tested=0;
for(const l of plain.ctx.CATALOG.layouts){
  const d={...one,brand:l.brand,name:l.title,layouts:[l.id]};
  const a=select(d);
  const ids=()=>a.calls.filter(x=>x[0]==='light');
  assert.equal(a.fields.layout.value,l.id);
  a.click('connect',d.id);
  a.send({type:'link',state:'connected',id:d.id});
  a.click('routes');
  const query=a.calls.filter(x=>x[0]==='catalog').at(-1)[1];
  const w=a.ctx.WALLS[l.id];
  assert.equal(query.layoutId,w.layoutId);assert.equal(query.sizeId,w.sizeId);
  assert.deepEqual(query.sets,Array.from(w.sets));
  const line=a.ctx.Routes.model.seed({brand:l.brand,layout:l.id,angle:40})[0];
  a.click('r-view','0');
  const realMirror=['t1','tm','tm8','tm16'].includes(l.id);
  if(realMirror){
    a.click('r-mirror');
    assert.match(a.fields.main.innerHTML,/恢复原版/);
  }else{
    a.click('r-flipView');a.click('r-light');a.click('r-send',d.id);
    assert.equal(ids().length,0,'preview must never light '+l.id);
    a.click('r-flipView');
  }
  a.click('r-light');
  assert.equal(ids().length,0);
  assert.equal(a.run('modal'),'confirmLight');
  a.click('r-send',d.id);
  assert.equal(ids().length,1);
  const expected=Array.from(w.parse(line.frames),h=>{
    const placement=realMirror?w.holds.find(t=>t.id===h.mirror):h;
    const point={led:placement.led,role:h.role};
    if(l.brand==='moon')point.rows=l.id.startsWith('mm')?12:18;
    return point;
  });
  assert.deepEqual(ids()[0],['light',d.id,l.brand,expected],l.id);
  tested++;
}
assert.equal(tested,17);

// If a conflicting device is reported after the user sees the confirmation,
// a late button tap and a stale link callback must not reuse the old target.
const conflict=select({...one,layouts:['ko']});
conflict.click('connect',one.id);
conflict.send({type:'link',id:one.id,state:'connected'});
conflict.click('routes');conflict.click('r-view','0');conflict.click('r-light');
assert.equal(conflict.run('modal'),'confirmLight');
conflict.send({type:'deviceConflict',id:one.id});
assert.equal(conflict.run('modal'),'');
conflict.send({type:'link',id:one.id,state:'connected'});
conflict.click('r-send',one.id);
assert(!conflict.calls.some(x=>x[0]==='light'));
console.log('Recognition → recorded LED packets verified across 17 exact layouts and mid-confirmation conflicts.');
