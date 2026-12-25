'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('assert');
let markup='',listener,commands=[],actions=[],sheetNode={innerHTML:''},open=false;
const source={title:'MoonBoard 40°',queue:[{name:'Climb',id:'q:1_x',grade:'V3',angle:40}],choices:[{name:'Test',id:'c:8_1',grade:'V4'}]};
const context={
  window:{Board:{room:s=>commands.push(s)},Routes:{roomState:()=>source,roomAction:(op,id)=>{actions.push([op,id]);return true;}}},
  document:{getElementById:()=>open?sheetNode:null,addEventListener:(event,fn)=>{listener=fn;}},
  toast:()=>{},sheet:(title,body)=>{markup=body;open=true;},closeSheet:()=>{open=false;},esc:String
};
vm.runInNewContext(fs.readFileSync('assets/room.js','utf8'),context);
const click=room=>listener({target:{closest:()=>({dataset:{room}})}});
const {Room,roomEvent}=context.window;
Room.open();assert(markup.includes('创建本地房间'));
click('start');
assert(commands[0].startsWith('start:<!doctype html>'));
const client=commands[0].split('<script>')[1].split('</script>')[0];
new vm.Script(client);
roomEvent('started|http://192.168.10.1:41358/|12345678');
assert(Room.active());
const path=sheetNode.innerHTML.match(/<path d="([^"]+)"/)[1];
const matrix=Array.from({length:37},()=>Array(37).fill(0));
for(const match of path.matchAll(/M(\d+) (\d+)h1v1h-1z/g))matrix[Number(match[2])+4][Number(match[1])+4]=1;
assert.deepStrictEqual(matrix[4].slice(4,11),Array(7).fill(1));
if(process.argv[2])fs.writeFileSync(process.argv[2],matrix.map(row=>row.join('')).join('\n'));
const state=JSON.parse(commands[1].slice(6));
assert.deepStrictEqual(state.queue[0],{name:'Climb',grade:'V3'});
assert(!commands[1].includes('q:1'));
roomEvent('members|1:wait:Jack');
roomEvent('action|1|1|remove|0');
assert.strictEqual(actions.length,0);
click('allow:1');
assert.strictEqual(commands[2],'allow:1');
roomEvent('members|1:ok:Jack');
roomEvent('action|1|1|light|0');
roomEvent('action|1|1|add|999');
assert.strictEqual(actions.length,0);
roomEvent('action|1|1|add|0');
assert.deepStrictEqual(actions,[['add','c:8_1']]);
roomEvent('action|1|1|view|0');
assert.strictEqual(actions.length,1);
click('preview');
assert.deepStrictEqual(actions[1],['view','q:1_x']);
source.title='New'; Room.sync();
roomEvent('action|1|1|down|0');
assert.strictEqual(actions.length,2);
roomEvent('action|1|2|up|0');
assert.deepStrictEqual(actions[2],['up','q:1_x']);
roomEvent('closed|');
assert(!Room.active());
console.log('LAN QR, guest page, revision and host approval checks OK');

// Reference encoding independently checked against QR version 3-L/mask 0.
assert.equal(require('node:crypto').createHash('sha256').update(matrix.map(row=>row.join('')).join('\n')).digest('hex'),
  'e6ec4d865106bcf8097c360db9b0fc662b0ba920e47f2c2ef41e41b7a7f86bf3');

function browser(script,pin,post,clock=Date){
  let refresh;
  const requests=[],nodes={};
  function node(){
    const children=[];
    return {children,hidden:true,value:'',append(c){children.push(c);},
      get childElementCount(){return children.length;},
      set textContent(text){this.label=text;children.length=0;},get textContent(){return this.label;}};
  }
  const element=id=>nodes[id]||(nodes[id]=node());
  vm.runInNewContext(script,{
    document:{getElementById:element,createElement:node},
    location:{hash:'#'+pin,pathname:'/'}, history:{replaceState(){}},
    setInterval:fn=>{refresh=fn;},setTimeout:()=>1,clearTimeout(){},AbortController,Date:clock,
    fetch:async(url,options)=>{
      assert.equal(url,'/');assert.equal(options.method,'POST');
      assert.equal(options.headers['X-Board-Room'],'1');
      requests.push(options.body);
      const result=await post(options.body);
      return {ok:true,text:async()=>result};
    }
  });
  return {element,refresh,requests};
}
async function exerciseGuest(){
  let response='wait';
  const {element,refresh,requests}=browser(client,'12345678',body=>
    body.startsWith('join|')?'ok|ticket|1':body.startsWith('do|')?'sent':response);
  assert.equal(element('code').value,'12345678');
  element('name').value='Jack';
  await element('join').onsubmit({preventDefault(){}});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(requests[0],'join|12345678|Jack');
  assert(element('status').textContent.includes('同意'));
  assert(element('contents').hidden);
  response=JSON.stringify(state);
  await refresh();
  assert(!element('contents').hidden);
  const controls=id=>element(id).children[0].children[1].children;
  await controls('choices')[0].onclick();
  assert.equal(requests.at(-1),'do|ticket|1|add|0');
  await controls('queue')[0].onclick();
  assert.equal(requests.at(-1),'do|ticket|1|view|0');
  response='ended';await refresh();
  assert(element('contents').hidden);
  assert.equal(element('queue').childElementCount,0);
  assert.equal(element('join').hidden,false);
  console.log('LAN guest join, queue controls and leave OK');
}

async function disconnectTest(){
  let time=100000,offline=false;
  const {element,refresh}=browser(client,'12345678',body=>{
    if(offline)throw Error('Host stopped');
    return body.startsWith('join|')?'ok|ticket|2':JSON.stringify(state);
  },{now:()=>time});
  element('name').value='Guest';
  await element('join').onsubmit({preventDefault(){}});
  await new Promise(resolve=>setImmediate(resolve));
  assert(!element('contents').hidden);
  offline=true;time+=5000;await refresh();
  assert(element('contents').hidden);
  offline=false;time+=5000;await refresh();
  assert(!element('contents').hidden);
  offline=true;time+=89999;await refresh();
  assert(element('contents').hidden && element('join').hidden);
  time++;await refresh();
  assert(!element('join').hidden);
  assert.equal(element('queue').childElementCount,0);
  assert.match(element('status').textContent,/超时/);
  console.log('LAN interrupted connection, recovery and 90s timeout OK');
}

// Exercise the actual Java HTTP handler, host Room + Routes modules and nine
// isolated guest pages together. No canned responses or queue mutations here.
async function withBridge(classpath,tcp,run){
  const {spawn}=require('node:child_process');
  const args=['-cp',classpath,'cn.climbingboard.RoomTest','--bridge'];
  if(tcp)args.push('--loopback');
  const java=spawn('java',args,{stdio:['pipe','pipe','inherit']});
  const pending=new Map(),events=[];
  let seq=0,failure,receiver;
  const stop=setTimeout(()=>java.kill(),30000);
  const exit=new Promise(resolve=>java.on('close',code=>{
    for(const {reject} of pending.values())reject(Error('Java room bridge exited with status '+code));
    resolve(code);
  }));
  require('node:readline').createInterface({input:java.stdout}).on('line',line=>{
    const [id,data]=line.split(' ');
    const decoded=Buffer.from(data,'base64').toString('utf8');
    if(id==='event'){
      events.push(decoded);
      try{receiver(decoded);}catch(error){failure=error;}
    } else {
      const remote=pending.get(id);
      pending.delete(id);
      if(decoded==='transport-error')failure=Error('Room transport failed');
      remote.resolve(decoded);
    }
  });
  const exchange=(peer,body='')=>{
    const id=String(++seq);
    const result=new Promise((resolve,reject)=>pending.set(id,{resolve,reject}));
    // Host bridge calls are synchronous from the app's perspective. Track
    // their actual completion alongside requests made by the guest pages.
    pending.get(id).result=result;
    java.stdin.write(id+' '+peer+' '+Buffer.from(body).toString('base64')+'\n');
    return result;
  };
  async function idle(){
    do {
      await Promise.all(Array.from(pending.values(),p=>p.result));
      await new Promise(resolve=>setImmediate(resolve));
      if(failure)throw failure;
    } while(pending.size);
  }
  try {
    await run({events,exchange,idle,onEvent:fn=>{receiver=fn;}});
    await idle();
  } finally {
    java.stdin.end();
    const code=await exit;
    clearTimeout(stop);
    assert.equal(code,0,'Java room bridge failed');
  }
}
async function sessionTest({events,exchange,idle,onEvent}){
  const app=require('./ui').setup();
  const {Board,Routes}=app.ctx;
  Board.room=body=>exchange(0,body);
  if(!app.ctx.Room)app.run(fs.readFileSync('assets/room.js','utf8'));
  onEvent(app.ctx.roomEvent);
  const control=room=>app.fire('click',{target:{closest:selector=>
    selector==='[data-room]'?{dataset:{room}}:null}});
  const hostQueue=()=>Array.from(Routes.roomState().queue,r=>r.name);
  const hostPanel=()=>app.fields.roomContent.html;
  app.click('tab','routes');
  app.click('r-room');
  assert.equal(app.run('modal'),'room');
  control('start');await idle();
  assert(app.ctx.Room.active());
  const pin=events.find(e=>e.startsWith('started|')).split('|')[2];
  assert(hostPanel().includes(pin));
  const choices=Array.from(Routes.roomState().choices,r=>r.name);
  assert(choices.length>=3);
  const guests=[];
  for(let i=1;i<=9;i++){
    const page=await exchange(i);
    const script=page.split('<script>')[1].split('</script>')[0];
    const {element,refresh,requests}=browser(script,pin,body=>exchange(i,body));
    const join=async()=>{
      element('name').value='伙伴 '+i;
      assert.equal(element('code').value,pin);
      await element('join').onsubmit({preventDefault(){}});
    };
    const status=()=>element('status').textContent;
    const labels=()=>element('queue').children.map(row=>row.children[0].textContent);
    const press=(list,row,index)=>{
      const button=element(list).children[row].children[1].children[index];
      assert(!button.disabled);
      return button.onclick();
    };
    guests.push({join,element,requests,status,refresh,labels,
      id:()=>status().match(/#(\d+)/)[1],
      add:row=>press('choices',row,0),edit:(row,index)=>press('queue',row,index)});
  }

  const [a,b,c,d,e,f,g,rejected,extra]=guests;
  const firstEight=guests.slice(0,8);
  await Promise.all(firstEight.map(guest=>guest.join()));await idle();
  assert.match(hostPanel(),/8\/8/);
  assert.equal(new Set(firstEight.map(guest=>guest.id())).size,8);
  for(const guest of firstEight){
    assert.match(guest.status(),/等待房主同意/);
    assert(guest.element('contents').hidden);
    assert(hostPanel().includes('data-room="allow:'+guest.id()+'"'));
  }
  await extra.join();await idle();
  assert.match(extra.status(),/房间已满/);
  assert(extra.element('contents').hidden);
  // Approval applies to the selected participant only.
  control('allow:'+a.id());await idle();
  await Promise.all([a.refresh(),b.refresh()]);
  assert(!a.element('contents').hidden && b.element('contents').hidden);
  for(const guest of [b,c,d,e,f,g])control('allow:'+guest.id());
  control('kick:'+rejected.id());await idle();await rejected.refresh();
  assert.match(rejected.status(),/离开房间/);
  assert.match(hostPanel(),/7\/8/);
  await extra.join();await idle();
  assert.match(extra.status(),/等待房主同意/);
  control('allow:'+extra.id());await idle();
  assert.match(hostPanel(),/8\/8/);
  const all=[a,b,c,d,e,f,g,extra];
  async function syncAll(){
    await Promise.all(all.map(guest=>guest.refresh()));await idle();
    for(const guest of all) {
      assert(!guest.element('contents').hidden);
      assert.deepStrictEqual(guest.labels().map(label=>label.split(' · ')[0].replace(/^\d+\. +/,'')),hostQueue());
    }
  }
  await syncAll();
  // Two guests click different items from the same rendered revision.
  // The first operation wins. The losing index must never target a newer list.
  await Promise.all([a.add(0),b.add(1)]);await idle();
  assert.equal(events.filter(e=>e.startsWith('action|')).length,2);
  assert.equal(hostQueue().length,1);
  const winner=hostQueue()[0];
  assert(choices.slice(0,2).includes(winner));
  await syncAll();
  assert.equal([a,b].filter(guest=>guest.status().includes('请重新选择')).length,1);
  await c.add(2);await idle();
  assert.deepStrictEqual(hostQueue(),[winner,choices[2]]);
  await syncAll();
  await d.edit(1,1);await idle(); // move second route up
  assert.deepStrictEqual(hostQueue(),[choices[2],winner]);
  await e.edit(0,3);await idle(); // stale "remove" must not remove new first route
  assert.deepStrictEqual(hostQueue(),[choices[2],winner]);
  await syncAll();
  assert.match(e.status(),/未生效，请重新选择/);
  assert(!d.status().includes('请重新选择'));
  await f.edit(1,3);await idle();
  assert.deepStrictEqual(hostQueue(),[choices[2]]);
  assert.equal(JSON.parse(app.storage.get('cb.desk.v1.ko.40')).queue[0].name,choices[2]);
  await syncAll();

  // Recommendations require explicit host acceptance. Kicking a guest also
  // clears that guest's pending recommendation and invalidates the ticket.
  const gId=g.id();
  await g.edit(0,0);await idle();
  assert.match(hostPanel(),/data-room="preview"/);
  assert.equal(app.run('modal'),'room');
  control('kick:'+gId);await idle();
  assert(!hostPanel().includes('data-room="preview"'));
  await g.refresh();
  assert(g.element('contents').hidden);
  assert.equal(g.labels().length,0);
  const oldTicket=a.requests.find(msg=>msg.startsWith('poll|'));
  a.element('leave').onclick();await idle();
  assert.equal(await exchange(1,oldTicket),'ended');
  assert.match(hostPanel(),/6\/8/);
  assert.deepStrictEqual(hostQueue(),[choices[2]]);
  await extra.edit(0,0);await idle();
  assert.equal(app.run('modal'),'room');
  control('preview');await idle();
  assert.equal(app.run('modal'),'');
  assert(app.fields.main.html.includes(choices[2]));
  assert(!app.calls.some(([op])=>op==='light'||op==='connect'));
  app.ctx.Room.open();
  control('stop');await idle();
  assert(!app.ctx.Room.active());
  assert.deepStrictEqual(hostQueue(),[choices[2]]);
}
async function integration(){
  const dir=fs.mkdtempSync(require('node:path').join(require('node:os').tmpdir(),'room-check-'));
  try{
    require('node:child_process').execFileSync('javac',['--release','8','-Xlint:-options','-encoding','UTF-8','-d',dir,
      'src/cn/climbingboard/LocalRoom.java','tests/RoomTest.java'],{stdio:'inherit'});
    await withBridge(dir,false,sessionTest);
    console.log('LAN end to end OK: Java HTTP + Routes + 9 guest pages, 8 slots, competing revisions, approval, kick and leave');
    // Linux provides the full 127/8 loopback subnet for independent guest IPs.
    if(process.platform==='linux' && (process.env.CI==='true'||process.env.ROOM_TCP==='1')){
      await withBridge(dir,true,sessionTest);
      console.log('LAN end to end over real TCP loopback OK');
    }
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
}
exerciseGuest().then(disconnectTest).then(integration).catch(error=>{console.error(error);process.exitCode=1;});
