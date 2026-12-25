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

async function exerciseGuest(){
  let refresh, response='wait';
  const requests=[], nodes={};
  function node(){
    const children=[];
    return {children,hidden:true,value:'',append(c){children.push(c);},
      get childElementCount(){return children.length;},
      set textContent(text){this.label=text;children.length=0;},get textContent(){return this.label;}};
  }
  const element=id=>nodes[id]||(nodes[id]=node());
  vm.runInNewContext(client,{
    document:{getElementById:element,createElement:node},
    location:{hash:'#12345678',pathname:'/'}, history:{replaceState(){}},
    setInterval:fn=>{refresh=fn;},setTimeout:()=>1,clearTimeout(){},AbortController,
    fetch:async(url,options)=>{
      assert.equal(url,'/');assert.equal(options.method,'POST');
      assert.equal(options.headers['X-Board-Room'],'1');
      requests.push(options.body);
      const result=options.body.startsWith('join|')?'ok|ticket|1':options.body.startsWith('do|')?'sent':response;
      return {ok:true,text:async()=>result};
    }
  });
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
exerciseGuest().catch(error=>{console.error(error);process.exitCode=1;});
