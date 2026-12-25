// node tests/TrainingTest.js — offline clock, file bridge and queue integration.
'use strict';
const assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path'), vm=require('node:vm');
let now=Date.parse('2026-01-21T09:00:00Z');
const store=new Map(), messages=[], written=[], opened=[], fields={}, listeners={};
const wall={brand:'kilter',layout:'ko',angle:40};
const read=f=>fs.readFileSync(path.join(__dirname,'../assets/'+f+'.js'),'utf8');
function load() {
  const ctx={
    URL,TextEncoder,
    Date:class Clock extends Date { static now(){return now;} },
    localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)},
    document:{getElementById:id=>fields[id],addEventListener:(k,f)=>{listeners[k]=f;},
      createElement:()=>({dataset:{}}),body:{classList:{toggle(){}},appendChild:el=>{fields[el.id]=el;}}},
    sheet(title,html){ctx.title=title;ctx.html=html;}, closeSheet(){ctx.html='';},
    render(){ctx.page=ctx.Logbook.render();},
    esc:x=>String(x).replaceAll('<','&lt;'),ico:()=>'',
    button:(a,label,c,arg)=>`<button class="${c}" data-act="${a}" data-arg="${arg}">${label}</button>`,
    toast:t=>messages.push(t),
    openUrl:url=>opened.push(url),
    Board:{readDoc:x=>messages.push(x),saveDoc:(...args)=>written.push(args),shareDoc:(...args)=>written.push(args)}
  };
  ctx.window=ctx;
  vm.createContext(ctx);
  for(const f of ['examples','holds','log','training']) vm.runInContext(read(f),ctx);
  ctx.Routes={
    model:{gradeV:n=>n===16?3:undefined},
    trainingQueue:()=>ctx.EXAMPLES['kilter:1'].slice(0,2).map(r=>({...r,...wall})),
    trainingOpen:id=>{opened.push(id);return true;}
  };
  ctx.render();
  return ctx;
}
let app=load();
const run=(act,arg='')=>app.Logbook.action('log-training-'+act,String(arg));
const state=()=>JSON.parse(store.get('cb.training.v1'));
const data=()=>app.Logbook.entries();
const [one,two]=app.Routes.trainingQueue();
const model=app.Training.model;
assert.match(app.page,/log-training-stats/);
run('stats'); assert.match(app.html,/没有尝试记录/);
run('files'); run('read'); assert.equal(messages.pop(),'training');
assert.equal(model.parseDate('2026-01-20 03:04:05.556000Z'),Date.parse('2026-01-20T03:04:05.556Z'));
assert.ok(Number.isNaN(model.parseDate('2026-02-30')));
const csv='\ufeffname,brand,angle,date,grade,attempts,sent\r\n"Up, ""again""",Tension,40,2026-01-10,V4,3,true\r\n<beta>,MoonBoard,25,2026-01-11,6C,2,no\r\nbad,moon,0,2026-02-30,V0,20,false';
app.Training.onFile(csv,'<test>.csv');
assert.match(app.html,/已跳过 1 条/);assert.match(app.html,/&lt;beta>/);assert.doesNotMatch(app.html,/<test>/);
assert.equal(data().length,0);
run('merge');
assert.equal(data()[0].name,'Up, "again"');
assert.equal(data()[0].tries.length,3);
app.Training.onFile(csv); run('merge'); assert.equal(data().length,2);
assert.equal(data()[0].tries.length,3);
const sum=model.stats(data(),0,now);
assert.equal(sum.attempts,5);assert.equal(sum.sends,1);assert.equal(sum.rate,20);
assert.equal(sum.grades.get('V4').sends,1);assert.equal(sum.angles.get('25°').attempts,2);
assert.equal(sum.best,4);
run('stats','30|tension'); assert.match(app.html,/33%/);
const ascent={climb_uuid:one.id.toLowerCase(),angle:40,bid_count:2,difficulty:16,climbed_at:'2026-01-15 14:16:22.515000'};
app.Training.onFile(JSON.stringify({ascents:[ascent],bids:[{...ascent,climb_uuid:two.id,is_mirror:1}]}));
run('merge');
const progress=(r,mirror=false)=>app.Logbook.progress(r.brand,r.layout,r.angle,r.id,mirror);
assert.equal(progress(one),'sent'); assert.equal(progress(two,true),'tried');
assert.equal(progress(two),'');assert.equal(progress({...one,angle:35}),'');
assert.equal(progress({...one,brand:'tension'}),'');
assert.equal(app.Logbook.progressIds('kilter','ko',40).sent[0],one.id);
assert.throws(()=>model.parseFile('[{]'));
assert.throws(()=>model.parseFile('name,date,angle\nhello,2026-01-01'));
assert.throws(()=>model.parseFile('name,date,angle\n"hello,2026-01-01,40'));
assert.throws(()=>model.parseFile('[{"name":"hello","date":"2026-01-01","angle":40,"attempts":9999999}]'));
run('plan');run('edit');assert.match(app.html,/待爬队列的 2 条线/);
for (const [k,v] of Object.entries({name:'Interval',sets:2,reps:2,rest:60,break:180})) fields['tr-'+k]={value:String(v)};
fields['tr-queue']={checked:true};
run('start');assert.equal(state().active.step,0);
run('open');assert.equal(opened.pop(),one.id);
now+=5000;
app.Logbook.record(two,'V4',false);assert.equal(state().active.step,0);
app.Logbook.record(one,'V3',true);assert.equal(state().active.step,1);
assert.equal(model.left(state().timer),60000); now+=5000;
run('pause');now+=10000;assert.equal(model.left(state().timer),55000);
app=load();run('pause');now+=5000;assert.equal(model.left(state().timer),50000);
run('extend');assert.equal(model.left(state().timer),80000);
now+=80000;listeners.visibilitychange();assert.equal(fields['tr-float'].textContent,'休息结束');
run('clear');run('open');assert.equal(opened.pop(),two.id);
app.Logbook.record(two,'V4',true);assert.equal(state().active.step,2);
assert.equal(model.left(state().timer),180000);
now+=180000;run('clear');run('advance');now+=60000;run('clear');run('advance');
assert.equal(state().timer,null);assert.equal(state().active.step,4);
run('end');assert.equal(state().sessions.length,1);assert.equal(state().active,null);
run('tcx',0);
const [name,mime,tcx]=written.pop();
assert.match(name,/\.tcx$/);assert.match(mime,/tcx/);
assert.match(tcx,/<TotalTimeSeconds>345<\/TotalTimeSeconds>/);
assert.match(tcx,/<Time>2026-01-21T09:00:00\.000Z<\/Time>/);assert.doesNotMatch(tcx,/Latitude|HeartRate/);
run('share',0);assert.equal(written.pop()[2],tcx);
run('upload');assert.equal(opened.pop(),'https://www.strava.com/upload/select');
run('backup');const backup=written.pop()[2], original=JSON.parse(backup);
const bad=JSON.parse(backup);bad.records[0].url='javascript:alert(1)';
assert.throws(()=>model.parseFile(JSON.stringify(bad)));
assert.ok(model.parseFile(backup).backup);
store.clear();app=load();app.Training.onFile(backup);run('merge');
assert.equal(data().length,original.records.length);assert.equal(state().sessions.length,1);assert.equal(state().plans.length,1);
app.Training.onFile(backup);run('merge');
assert.equal(state().sessions.length,1);assert.equal(state().plans.length,1);
assert.equal(data().length,original.records.length);
run('timer',60);assert.equal(state().timer.end,now+60000);
app=load();now+=10000;assert.equal(model.left(state().timer),50000);
run('clear');assert.equal(state().timer,null);
assert.equal(fields['tr-float'].hidden,true);
console.log('Training OK: stats, history, filters, queue plans, persisted rest, TCX and backup restore');

// Exercise real tab dispatch, queue/profile routing, and the Android file callback.
const ui=require('./ui').setup();
if(!ui.ctx.Training) vm.runInContext(read('training'),ui.ctx);
ui.click('tab','routes');ui.click('r-view','0');ui.click('r-enqueue');
ui.click('tab','log');
assert.match(ui.fields.main.html,/log-training-plan/);
ui.click('log-training-plan');ui.click('log-training-edit');
assert.ok(ui.fields['tr-queue'].checked);
ui.click('log-training-start');
ui.click('log-training-open');
assert.equal(ui.run('tab'),'routes');
ui.click('r-finish');
assert.equal(JSON.parse(ui.storage.get('cb.training.v1')).active.step,1);
ui.click('tab','log');ui.click('log-training-stats');
assert.match(ui.fields.sheet.html,/100%/);
ui.click('close');ui.click('log-training-files');
ui.ctx.trainingFile(JSON.stringify({text:csv,name:'sample.csv'}));
assert.match(ui.fields.sheet.html,/确认导入/);
assert.equal(ui.ctx.Logbook.entries().length,1);
ui.click('log-training-merge');
assert.equal(ui.ctx.Logbook.entries().length,3);
assert.equal(ui.calls.filter(c=>c[0]==='light').length,0);
console.log('Training UI OK: route queue, log dispatch, Android import callback, no implicit lights');

// A UUID-only history row acquires a replayable diagram, never an unrelated
// one at a different angle or on the other side of a mirrored board.
store.clear();app=load();
const imported=JSON.stringify({ascents:[ascent]});
app.Training.onFile(imported);run('merge');
const importedId=data()[0].id;
run('backup');const beforeReplay=app.Training.model.parseFile(written.pop()[2]);
app.Logbook.record(one,'V3',true);
assert.equal(model.combine(data(),beforeReplay).added,0);
assert.equal(model.combine(beforeReplay.records,{records:data(),backup:true}).records[0].route.id,one.id);
assert.equal(data().length,1);assert.equal(data()[0].id,importedId);
assert.equal(data()[0].name,one.name);assert.equal(data()[0].route.frames,one.frames);
assert.equal(data()[0].tries.length,3);
assert.equal(model.stats(data(),0,now+1).routes,1);
app.Training.onFile(imported);run('merge');
assert.equal(data()[0].tries.length,3);
app.Logbook.record({...one,angle:35},'V3',false);
app.Logbook.record({...one,mirrored:true},'V3',false);
assert.equal(data().length,3);
assert.equal(progress({...one,angle:35}),'tried');assert.equal(progress(one,true),'tried');
run('start');now+=1000;app.Logbook.record(one,'V3',false);
assert.equal(state().active.step,1);run('pause');
app=load();app.Logbook.action('log-undo',importedId);
assert.equal(state().active.step,0);assert.equal(state().timer,null);
app.Logbook.action('log-send',importedId);
assert.equal(state().active.step,1);
now+=1000;app.Logbook.record(two,'V4',true);
const twoId=data()[0].id,secondTimer=state().timer.end;
assert.equal(state().active.step,2);
app.Logbook.action('log-undo',importedId);
assert.equal(state().active.step,2);assert.equal(state().timer.end,secondTimer);
run('timer',90);
app.Logbook.action('log-undo',twoId);
assert.equal(state().active.step,1);assert.equal(state().timer.end,now+90000);
app.Logbook.action('log-try',twoId);run('advance');assert.equal(state().active.step,3);
app.Logbook.action('log-undo',twoId);assert.equal(state().active.step,3);
assert.equal(state().timer.end,now+60000);
run('clear');run('discardConfirm');
assert.equal(state().active,null);assert.equal(state().sessions.length,0);

// Recreate the complete app with the previous page's persisted state. The
// route tab hasn't been opened. Reading/opening the queue must never light.
const cold=require('./ui').setup();
for(const [k,v] of ui.storage)cold.storage.set(k,v);
if(!cold.ctx.Training)vm.runInContext(read('training'),cold.ctx);
cold.fire('visibilitychange');cold.click('tab','log');cold.click('log-training-plan');
assert.equal(cold.run('tab'),'log');assert.equal(cold.ctx.Routes.trainingQueue()[0].id,one.id);
cold.click('log-training-open');assert.equal(cold.run('tab'),'routes');
assert.match(cold.fields.main.html,/Floats Your Boat/);
assert.equal(cold.calls.filter(c=>['light','connect'].includes(c[0])).length,0);
cold.ctx.Routes.enter({...wall,angle:35});
assert.equal(cold.ctx.Routes.trainingOpen(one.id,wall),false);

// Merge must reject stale previews and revert plan changes if saving records fails.
store.clear();app=load();app.Training.onFile(backup);
app.Logbook.record(two,'V4',true);run('merge');
assert.equal(data().length,1);assert.match(messages.pop(),/重新导入/);
const before=store.get('climbingboard.logbook.v1');
const put=app.localStorage.setItem;
app.localStorage.setItem=(k,v)=>{if(k==='climbingboard.logbook.v1')throw Error('quota');put(k,v);};
app.Training.onFile(backup);run('merge');
assert.equal(store.get('climbingboard.logbook.v1'),before);
assert.equal(state().plans.length,0);assert.equal(state().sessions.length,0);
assert.match(messages.pop(),/导入未完成/);
app.localStorage.setItem=put;
const merged=model.parseFile('线路名;角度;日期;尝试次数;完攀\n"line\nbreak";0;2024-02-29;2;是','tension');
assert.equal(merged.records[0].name,'line\nbreak');assert.equal(merged.records[0].angle,0);
assert.deepEqual(Array.from(merged.records[0].tries,t=>t.sent),[false,true]);
assert.equal(model.parseDate('2026-01-21T17:00:00+08:00'),Date.parse('2026-01-21T09:00:00Z'));
const track=Array.from(tcx.matchAll(/<Trackpoint><Time>([^<]+)<\/Time><\/Trackpoint>/g),m=>Date.parse(m[1]));
assert.ok(track.every((n,i)=>Number.isFinite(n) && (!i || n>track[i-1])));
assert.equal(track[track.length-1]-track[0],345000);
console.log('Training regressions OK: UUID replay, scoped undo, cold queue, rollback and ordered TCX');
