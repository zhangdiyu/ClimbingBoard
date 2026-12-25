'use strict';
const assert=require('node:assert/strict');
global.window=global;
const {position,mark,issue,updated,store}=require('../assets/spray.js');
const mid=position({left:5,top:11,width:270,height:326},140,174);
assert.deepEqual(mid,{x:.5,y:.5});
assert.deepEqual(position({left:-130,top:-152,width:540,height:652},140,174),mid);
assert.equal(position({left:0,top:0,width:0,height:3},0,2),null);
assert.equal(position({left:0,top:0,width:20,height:20},22,2),null);
let p=mark([],mid,'start');
assert.equal(mark(p,mid,'erase'),p);
assert.equal(mark(p,mid,'constructor'),p);
assert.equal(mark(p,{x:1.1,y:0},'foot'),p);
assert.deepEqual(mark(p,mid,'start',0),[]);
assert.deepEqual(mark(p,mid,'erase',0),[]);
assert.deepEqual(mark(p,{x:.6,y:.6},'hand',0),[{...mid,role:'hand'}]);
assert.equal(p[0].role,'start'); // earlier undo snapshot remains intact
assert.ok(issue({name:'第一条',points:p}));
p=mark(p,{x:.5,y:.18},'finish');
assert.ok(issue({name:'  ',points:p}));
assert.equal(issue({name:'第一条',points:p}),'');
const route={id:'a',name:'  新线路  ',grade:'V4',points:p};
const wall={id:'one',name:'岩墙一',routes:[]};
const first=updated(wall,route);
const second=updated(first,{...route,id:'b',name:'第二条'});
assert.equal(wall.routes.length,0);
assert.equal(first.routes[0].name,'新线路');
assert.deepEqual(second.routes.map(r=>r.id),['b','a']);
assert.deepEqual(updated(second,route).routes.map(r=>r.id),['a','b']);
assert.deepEqual(updated(second,route,true).routes.map(r=>r.id),['b']);

// Lightweight transactional test double. Trigger a failed photo write after
// metadata insertion to ensure both stores participate in a single abort.
const tables={};
let quota=false;
const db={
  createObjectStore(name){tables[name]=new Map();},
  transaction(names,mode){
    const local=new Map(names.map(k=>[k,structuredClone(tables[k])]));
    let aborted=false;
    const tx={
      abort(){aborted=true;},
      objectStore(k){
        const data=local.get(k);
        return {
          add(v,id=v.id){if (quota && k==='photos') throw Error('quota'); data.set(id,v);},
          put(v){data.set(v.id,v);},
          delete:id=>data.delete(id),
          get:id=>({result:data.get(id)}),
          getAll:()=>({result:Array.from(data.values())})
        };
      }
    };
    queueMicrotask(()=>{
      if (aborted) {tx.onabort(); return;}
      if (mode==='readwrite') for (const [key,value] of local) tables[key]=value;
      tx.oncomplete();
    });
    return tx;
  }
};
global.indexedDB={open(){
  const r={result:db};
  queueMicrotask(()=>{r.onupgradeneeded(); r.onsuccess();});
  return r;
}};
(async()=>{
  quota=true;
  await assert.rejects(store.add(wall,'test'),/quota/);
  assert.deepEqual(await store.list(),[]);
  quota=false;
  await store.add(wall,'image-a');
  await store.add({...wall,id:'two',name:'另一面'},'image-b');
  await store.save(second);
  const reloaded=await store.list();
  assert.deepEqual(reloaded[0],second);
  assert.equal(reloaded[1].routes.length,0);
  assert.equal(await store.image('one'),'image-a');
  await store.remove('one');
  assert.equal((await store.list()).length,1);
  assert.equal(await store.image('one'),undefined);
  assert.equal(await store.image('two'),'image-b');
  assert.equal(Spray.back(),false);
  console.log('Spray coordinate mapping, roles, route edits, two walls and transactional photo storage passed.');
})().catch(err=>{console.error(err);process.exitCode=1;});
