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
