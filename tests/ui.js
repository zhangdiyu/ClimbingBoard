// Integration tests use a fake DOM and a recording bridge. No Bluetooth is accessed.
'use strict';
const fs=require('node:fs'), vm=require('node:vm'), path=require('node:path');
const assert=require('node:assert/strict');
function setup(rows=[],simulate=false){
 const fields={},calls=[],events={},timers=new Map(),storage=new Map([['cb.walls.v1',JSON.stringify(rows)]]);
 let tid=0;
 function el(id){
   return fields[id]={id,html:'',value:'',checked:false,focus(){},style:{},hidden:false,
     set innerHTML(h){
       this.html=h;
       if(id==='sheet')for(const key of ['meter','layout','angle','alias','auto','linkInfo'])delete fields[key];
       for(const m of h.matchAll(/<(input|div|select|p|small) [^>]*?id="([-a-zA-Z0-9]+)"[^>]*>/g)){
         const obj=el(m[2]);
         if(m[1]==='select')obj.innerHTML=h.slice(m.index+m[0].length).split('</select>')[0];
         if(m[1]==='input'){obj.value=(m[0].match(/value="([^"]*)"/)||[])[1]||'';obj.checked=m[0].includes('checked');}
       }
       const opts=Array.from(h.matchAll(/<option value="([^"]*)"([^>]*)>/g));
       if(opts.length)this.value=(opts.find(x=>x[2].includes('selected'))||opts[0])[1];
     },get innerHTML(){return this.html;}
   };
 }
 for(const id of ['main','nav','top','overlay','sheet','toast'])el(id);
 const on=(name,fn)=>(events[name]??=[]).push(fn);
 const doc={body:{style:{}},addEventListener:on,getElementById:id=>fields[id],querySelector:s=>fields[s.slice(1)],hidden:false};
 const ctx={console,URL,document:doc,addEventListener:on,localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)},
  setTimeout:(fn,ms)=>{timers.set(++tid,{fn,ms});return tid;},clearTimeout:i=>timers.delete(i),
  scrollTo(){},open:u=>calls.push(['url',u])};
 if(!simulate)ctx.Board={installed:()=>true,api:()=>35,scan:()=>calls.push(['scan']),stop:()=>calls.push(['stop']),connect:d=>calls.push(['connect',d]),release:()=>calls.push(['release']),open:u=>calls.push(['url',u]),catalog:s=>calls.push(['catalog',JSON.parse(s)]),light:(id,brand,s)=>calls.push(['light',id,brand,JSON.parse(s)]),measure:()=>calls.push(['measure']),cancelMeasure:()=>calls.push(['cancel'])};
 ctx.window=ctx;
 vm.createContext(ctx);
 for(const f of ['catalog','holds','examples','app','log','routes'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../assets/'+f+'.js'),'utf8'),ctx);
 const fire=(n,e)=>(events[n]||[]).forEach(f=>f(e));
 fire('DOMContentLoaded');
 const run=s=>vm.runInContext(s,ctx);
 const click=(act,arg='')=>fire('click',{target:{closest:sel=>sel==='[data-act]'?{dataset:{act,arg}}:null}});
 const send=e=>ctx.boardEvent(JSON.stringify(e));
 return {run,click,send,fields,calls,storage,ctx,fire,advance:()=>Array.from(timers.values()).sort((a,b)=>a.ms-b.ms).forEach(o=>o.fn())};
}
const profile={brand:'kilter',name:'Test',key:'1',device:'abc',serial:'751737',layout:'ko',angle:35,auto:true};
const one={type:'device',id:'abc',brand:'kilter',serial:'751737',rssi:-49,name:'Kilter Board#751737@3'};
const start={type:'scan',state:'started'},end={type:'scan',state:'finished',complete:true,message:'扫描完成'};
module.exports={setup,profile,start,one,end};
if(require.main===module){
const b=setup();
assert.match(b.fields.main.html,/扫描附近的板/);
b.ctx.coldStart();assert.equal(b.calls.length,0);
b.click('scan');b.send(start);b.send(one);b.send(end);assert.equal(b.calls.filter(a=>a[0]==='connect').length,0);
b.click('device','abc');assert.equal(b.fields.layout.value,'');
b.fields.matchGym.value='0';b.fire('change',{target:b.fields.matchGym});assert.equal(b.fields.layout.value,'ko');
b.fields.matchGym.value='1';b.fire('change',{target:b.fields.matchGym});assert.equal(b.fields.layout.value,'');
b.fields.layout.value='ko';b.fire('change',{target:b.fields.layout});
assert.equal(b.fields.angle.value,'40');
b.click('measure');b.ctx.measurement('{"angle":34.7}');b.click('applyAngle');
assert.equal(b.fields.angle.value,'35');
b.fields.auto.checked=true;b.fields.alias.value='Test';
b.click('remember');const records=JSON.parse(b.storage.get('cb.walls.v1'));
assert.equal(records[0].auto,true);assert.equal(records[0].angle,35);
const a=setup(records);
a.ctx.coldStart();a.ctx.coldStart();assert.equal(a.calls.filter(x=>x[0]==='scan').length,1);
a.send(start);a.send(one);a.send({...one,rssi:-48});a.send(end);
assert.equal(a.calls.filter(x=>x[0]==='connect').length,1);
assert.equal(a.fields.angle.value,'35');
a.send({type:'link',state:'connected',id:'abc',message:'确认连接'});assert.match(a.fields.linkInfo.html,/确认连接/);
a.click('routes');assert.equal(a.run("tab"),'routes');assert.match(a.fields.main.html,/线路库/);
assert.equal(a.calls.at(-1)[1].angle,35);assert.equal(a.run('link.state'),'connected');
a.click('close');a.click('tab','gyms');
for(let i=0;i<8;i++){
  a.click('gym',String(i));
  assert.equal(a.fields.layout.value,a.ctx.CATALOG.gyms[i].layout);
  a.click('close');
}
assert.equal(a.ctx.CATALOG.layouts.length,17);
for(const l of a.ctx.CATALOG.layouts){
  a.click('brand',l.brand);
  a.fields.layout.value=l.id;a.fire('change',{target:a.fields.layout});
  a.click('routes');assert.equal(a.run('tab'),'routes');assert.match(a.fields.main.html,/线路库/);
  assert.equal(a.calls.at(-1)[1].layoutId,a.ctx.WALLS[l.id].layoutId);
  assert.equal(a.calls.at(-1)[1].angle,40);
  assert.equal(a.calls.filter(c=>c[0]==='url').length,0);
  a.click('close');
}
for(const batch of [[one,{...one,id:'def'}],[{...one,serial:'999'}],[{...one,brand:'moon'}],[{...one,brand:'aurora'}],[]]){
 const c=setup([profile]);c.ctx.coldStart();c.send(start);batch.forEach(c.send);c.send(end);
 assert.equal(c.calls.filter(x=>x[0]==='connect').length,0);
}
for(const act of ['stop','tab','device','help']){
 const c=setup([profile]);c.ctx.coldStart();c.send(start);c.send(one);c.click(act,act==='tab'?'log':'abc');c.send(end);
 assert.equal(c.calls.filter(x=>x[0]==='connect').length,0);
}
const d=setup([profile]);d.ctx.coldStart();d.send(start);d.send(one);d.ctx.paused();d.send(end);
assert.equal(d.calls.filter(x=>x[0]==='connect').length,0);
assert.equal(d.run('nearestAngle(32,[25,40])'),null);
assert.equal(d.run('nearestAngle(0.3,[0,5,10])'),0);
d.ctx.sharedClimb('Test V4 @ 35° https://tensionboardapp2.com/climbs/1234');
assert.match(d.fields.sheet.html,/确认分享的线路/);
assert.equal(d.calls.filter(x=>x[0]==='url').length,0);
assert.equal(d.storage.has('climbingboard.logbook.v1'),false);
const e=setup([],true);e.click('scan');e.advance();assert.match(e.fields.main.html,/发现 3 块板/);
assert.equal(e.calls.length,0);
console.log('UI integration OK: demo, 17 layouts, 8 gyms, opt-in, auto-connect guards, in-app catalog, angle and sharing');
}
