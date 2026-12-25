// Run with node ClimbingBoard/tests/LogbookTest.js, no WebView or data files needed.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const src = fs.readFileSync(require('node:path').join(__dirname,'../assets/log.js'), 'utf8');
const state = {raw:null, writes:0, block:false, opened:[], fields:{}, events:{}};
function load() {
  const sandbox = {
    URL, window:{
      currentProfile:()=>({brand:'kilter', angle:0, name:'测试板'}),
      localStorage: {
        getItem(){ return state.raw; },
        setItem(key,data){ if (state.block) throw Error('quota'); state.raw=data; state.writes++; }
      }
    },
    document:{
      addEventListener(type,fn){ state.events[type]=fn; },
      getElementById(id){ return state.fields[id]; }
    },
    esc:v=>String(v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;'),
    ico:()=>'', toast:t=>{state.message=t;},
    openUrl:u=>state.opened.push(u),
    render(){state.html=sandbox.window.Logbook.render();},
    closeSheet(){state.body='';},
    sheet(title,body){state.title=title;state.body=body;}
  };
  vm.runInNewContext(src,sandbox);
  sandbox.render();
  return sandbox.window.Logbook;
}
function fields(name,brand,angle,grade='',url='') {
  for(const [key,value] of Object.entries({name,brand,angle,grade,url})) state.fields['log-'+key]={value:String(value)};
}
const stored=()=>JSON.parse(state.raw);
const book=load();
const act=book.action;
assert.equal(state.raw,null);
act('log-add');
assert.match(state.body,/value="0" selected/);
fields('','kilter',40); act('log-save');
assert.equal(state.writes,0);
fields('<test>','kilter',0,'V4'); act('log-save');
assert.equal(stored()[0].angle,0);
assert.match(state.html,/&lt;test/);
const id=stored()[0].id;
act('log-filter','saved'); act('log-try',id);
assert.match(state.html,/log-undo/);
act('log-undo',id);
assert.equal(stored()[0].tries.length,0);
act('log-try',id); act('log-filter','trying'); act('log-send',id);
assert.deepEqual(stored()[0].tries.map(t=>t.sent),[false,true]);
act('log-filter','sent');
assert.match(state.html,/2 次尝试 · 1 次完攀/);
act('log-history',id);
assert.match(state.body,/2 次尝试 · 1 次完攀/);
act('log-undo',id);
assert.equal(stored()[0].tries.length,1);
act('log-edit',id);
fields('线路 A','tension',35,'6B','https://tensionboardapp2.com/climbs/abc');
act('log-save',id);
assert.equal(stored()[0].tries.length,1);
assert.equal(stored()[0].name,'线路 A');
act('log-open',id);
assert.deepEqual(state.opened,['https://tensionboardapp2.com/climbs/abc']);
const before=state.raw;
for (const url of ['https://evilboardsesh.com/a', 'https://boardsesh.com.evil.com/a',
  'http://moonboard.com/a','https://user@moonboard.com/a','https://moonboard.com:123/a',
  'javascript:alert(1)', 'https://moonboard.com/'+'a'.repeat(1800)]) {
  fields('bad','moon',40,'',url); act('log-save',''); assert.equal(state.raw,before);
}
fields('bad','moon',35); act('log-save',''); assert.equal(state.raw,before);
book.share('测试 V3 @ 25° https://www.moonboard.com/problems/123');
assert.match(state.body,/value="moon" selected/);
assert.match(state.body,/value="25" selected/);
assert.match(state.body,/value="V3"/);
book.share('https://www.boardsesh.com/tension/two-mirror/12-high-x-12-wide/wood_plastic/40/view/test-route-6C61A8363D1146129F7EB426733861E8');
assert.match(state.body,/value="test route"/);
assert.match(state.body,/value="tension" selected/);
book.share('https://tensionboardapp2.com/climbs/abc');
assert.match(state.title,/已收藏/);
book.share('test https://boardsesh.com.evil.invalid/a');
assert.match(state.body,/忽略/);
assert.equal(state.opened.length,1);
assert.equal(state.raw,before);
state.block=true;
act('log-try',id);assert.equal(state.raw,before); assert.match(state.message,/未保存/);
state.block=false;
const other=load();
act('log-try',id);other.action('log-send',id);
assert.match(state.message,/其他页面/);
assert.deepEqual(stored()[0].tries.map(t=>t.sent),[false,false]);
act('log-delete',id);assert.equal(stored().length,1);
act('log-remove',id);assert.equal(stored().length,0);
state.raw='{';
assert.match(book.render(),/无法读取/);
fields('新线','moon',25);act('log-save','');assert.equal(state.raw,'{');
console.log('Logbook OK');
