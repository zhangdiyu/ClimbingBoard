/* Independent local catalog, route editor, and explicitly initiated light controls. */
(function(){
'use strict';
const {WALLS,EXAMPLES}=window;
const key='cb.problems.v2',lastKey='cb.recent.v2';
const label={start:'起点',hand:'手点',finish:'终点',foot:'脚点',erase:'擦除'};
const letters={start:'S',hand:'H',finish:'E',foot:'F'};
const lightColors={
 kilter:{start:'#72fc79',hand:'#65e7fa',finish:'#ff8bec',foot:'#ffbf50'},
 tension:{start:'#72fc79',hand:'#67a1ff',finish:'#ff7669',foot:'#ff8bec'},
 moon:{start:'#72fc79',hand:'#67a1ff',finish:'#ff7669'}
};
const vGrades=[0,0,0,1,1,2,3,3,4,4,5,5,6,7,8,8,9,10,11,12,13,14,15,16];
const gradeV=(num,brand)=>brand==='moon'&&Math.round(num)===16?2:vGrades[Math.round(num)-10];
const fmtGrade=(r,b)=>r.custom?(r.grade||'未定级'):gradeV(r.grade,b)!=null?'V'+gradeV(r.grade,b):'未定级';
const btn=(a,c,cl='minor',v='')=>button('r-'+a,c,cl,v);
const option=(v,l,yes)=>`<option value="${esc(v)}" ${yes?'selected':''}>${esc(l)}</option>`;
const same=(a,b)=>a.layout===b.layout&&a.angle===b.angle;
const sameDevice=(a,b)=>(a.device||'')===(b.device||'')&&(a.serial||'')===(b.serial||'')&&!!a.demo===!!b.demo;
const valid=p=>p&&layoutBy(p.layout)?.brand===p.brand&&WALLS[p.layout]&&layoutBy(p.layout).angles.includes(p.angle);
const available=native&&typeof window.Board.catalog==='function';
function read(k,d){try{return JSON.parse(localStorage.getItem(k))??d;}catch(_){return d;}}
function write(k,d){try{localStorage.setItem(k,JSON.stringify(d));return true;}catch(_){toast('未能保存，请检查存储空间');return false;}}
let p=null,w=null,stage='list',section='public',pool=[],rows=[],offline=false,stamp='',flight='',count=0,more=false,err='',syncText='',progress=0,offset=0,requestId=0,filterTimer;
let packs={},notice=null,deferredSearch=false;
const updating=()=>flight==='sync'||flight==='syncAll';
const busy=()=>!!flight&&flight!=='list';
let q='',grade='',sort='popular',focus=null,picks=[],edit=null,history=[],brush='start',zoom=1,mirrored=false,sending=false,sentMsg='',radioId='',listY=0;
let stored=read(key,[]);if(!Array.isArray(stored))stored=[];
function remember(next){if(!write(key,next))return false;stored=next;return true;}
function frame(w,choices){
  const codes={};for(const [id,role] of Object.entries(w.roles))if(!codes[role])codes[role]=id;
  return choices.map(x=>'p'+x.id+'r'+codes[x.role]).join('');
}
function mirroredPicks(w,seq){
  const map=new Map(w.holds.map(h=>[h.id,h]));
  if(seq.some(x=>!x.mirror||!map.has(x.mirror)))return null;
  return seq.map(x=>({...map.get(x.mirror),role:x.role}));
}
function payload(w,seq){
  const verified=w.parse(frame(w,seq));
  if(!verified||verified.length!==seq.length||!verified.some(h=>h.role==='start')||!verified.some(h=>h.role==='finish'))return null;
  return verified.map(({led,role})=>w.rows?{led,role,rows:w.rows}:{led,role});
}
function seed(profile){
  const cfg=WALLS[profile.layout],board=profile.brand==='moon'?'moonboard':profile.brand;
  return (EXAMPLES[board+':'+cfg.layoutId]||[]).filter(r=>r.angle===profile.angle&&
    (!r.sizes||JSON.parse(r.sizes).includes(cfg.sizeId))&&(!r.sets||JSON.parse(r.sets).every(s=>cfg.sets.includes(s)))&&cfg.parse(r.frames));
}
const emptyRules=()=>({include:[],exclude:[],rect:null,inside:false,state:''});
let rules=emptyRules(),trial=null,tool='include',drag=null,filterScale=1;
function matchesArea(h,rect){
  const [x,y,u,v]=rect;
  return h.x>=Math.min(x,u)&&h.x<=Math.max(x,u)&&h.y>=Math.min(y,v)&&h.y<=Math.max(y,v);
}
function criteria(){
  const {include,exclude,rect,inside,state}=rules;
  const ids=state&&window.Logbook?.progressIds?.(p.brand,p.layout,p.angle)||{tried:[],sent:[]};
  const historyIds=state==='tried'?ids.tried:
    state==='new'?[...ids.sent,...ids.tried]:ids.sent;
  return {include,exclude,area:rect?w.holds.filter(h=>matchesArea(h,rect)!==inside).map(h=>h.id):[],
    inside,state,historyIds:historyIds.map(String)};
}
function passes(r,f,ids){
  if(f.state&&ids.has(String(r.id))!==['tried','sent'].includes(f.state))return false;
  const has=id=>r.frames.includes('p'+id+'r');
  return f.include.every(has)&&!f.exclude.some(has)&&(!f.area.length||f.area.some(has)!==f.inside);
}
const stateTitles={'':'全部记录',unsent:'排除已完攀',new:'从未尝试',tried:'尝试未完攀',sent:'已完攀'};
function ruleText(f){
  return [f.include.length?'必含 '+f.include.length:'',f.exclude.length?'避开 '+f.exclude.length:'',
    f.rect?(f.inside?'限框内':'经过框内'):'',f.state?stateTitles[f.state]:''].filter(Boolean).join(' · ');
}
function filterPanel(){
  trial=JSON.parse(JSON.stringify(rules));tool='include';filterScale=1;drag=null;
  sheet('按岩点筛选',`<div class="stack">
    <select id="sendState" aria-label="完攀状态">${Object.entries(stateTitles).map(([v,t])=>option(v,t,trial.state===v)).join('')}</select>
    <div class="spread"><div id="toolSelect" class="chips"></div>${btn('scaleFilter','放大','text')}</div>
    <div class="pick-area"><div id="filterMap"></div></div>
    <div id="filterHint" class="note"></div>
    <div id="boxOptions" class="spread"><select id="areaMode" aria-label="范围规则">${option('any','至少一点在框内',!trial.inside)}${option('all','所有岩点都在框内',trial.inside)}</select>${btn('clearBox','移除框','text')}</div>
    <div class="row">${btn('clearRules','重置条件')+btn('applyRules','应用筛选','btn')}</div></div>`,'filters');
  paintRules();
}
function paintRules(){
  const el=$('#filterMap');if(!el)return;
  $('#toolSelect').innerHTML=[['include','必含'],['exclude','避开'],['area','框选']].map(([k,n])=>btn('tool',n,tool===k?'on':'',k)).join('');
  const r=trial.rect,unit=w.rows?1:8;
  const rings=w.holds.filter(h=>trial.include.includes(h.id)||trial.exclude.includes(h.id)).map(h=>{
    const yes=trial.include.includes(h.id);
    return `<g transform="translate(${h.x} ${h.y})"><circle r="${unit*.39}" fill="${yes?'#006141':'#ab2c2c'}" stroke="#fff" stroke-width="${unit*.06}"/><text y="${unit*.18}" fill="white" text-anchor="middle" font-size="${unit*.55}">${yes?'+':'−'}</text></g>`;
  }).join('');
  const box=r?`<rect id="areaBox" x="${Math.min(r[0],r[2])}" y="${Math.min(r[1],r[3])}" width="${Math.abs(r[0]-r[2])}" height="${Math.abs(r[1]-r[3])}" fill="#36c693" fill-opacity=".22" stroke="#05b47e" stroke-width="${unit*.15}"/>`:'';
  el.style.width=filterScale*100+'%';el.style.touchAction=tool==='area'?'none':'auto';
  el.innerHTML=diagram([],true).replace('problemMap','filterSvg').replace(/<\/svg>\s*$/,rings+box+'</svg>');
  $('#filterHint').textContent=(ruleText(trial)||'不限岩点')+(r?' · 框内 '+w.holds.filter(h=>matchesArea(h,r)).length+' 点':'')+'。'+
    (tool==='area'?'按住斜向拖动框选，切回必含可滚动墙面。':'点一下选中，再点一次取消。');
  $('#boxOptions').hidden=!r;
}
function onMap(e){
  const svg=$('#filterSvg');if(!svg)return null;
  const pt=svg.createSVGPoint();pt.x=e.clientX;pt.y=e.clientY;
  return pt.matrixTransform(svg.getScreenCTM().inverse());
}
function hitHold(hit){
  let best=window.WallArt?.hit?.(w,hit.x,hit.y);
  if(best)return best;
  let distance=w.rows ? .59 : 4.8;
  for(const h of w.holds){const d=Math.hypot(hit.x-h.x,hit.y-h.y);if(d<distance){best=h;distance=d;}}
  return best;
}
document.addEventListener('click',e=>{
  if(modal!=='filters'||tool==='area'||!e.target.closest('#filterMap'))return;
  const pt=onMap(e),h=pt&&hitHold(pt);if(!h)return toast('点在岩点中心，或先放大');
  const remove=trial[tool].includes(h.id);
  if(!remove&&trial[tool].length>=32)return toast('每项最多选择 32 个点');
  for(const k of ['include','exclude'])trial[k]=trial[k].filter(x=>x!==h.id);
  if(!remove)trial[tool].push(h.id);
  paintRules();
});
document.addEventListener('pointerdown',e=>{
  if(modal!=='filters'||tool!=='area'||!e.target.closest('#filterMap'))return;
  const pt=onMap(e);if(!pt)return;
  if(drag)return;
  drag={x:pt.x,y:pt.y,id:e.pointerId,before:trial.rect};
  trial.rect=[pt.x,pt.y,pt.x,pt.y];paintRules();
  $('#filterMap').setPointerCapture(e.pointerId);
});
for(const name of ['pointermove','pointerup','pointercancel'])document.addEventListener(name,e=>{
  if(modal!=='filters'||tool!=='area'||drag?.id!==e.pointerId)return;
  const pt=onMap(e);
  if(name==='pointercancel')trial.rect=drag.before;
  else if(pt)trial.rect=[drag.x,drag.y,pt.x,pt.y];
  if(name!=='pointermove'){drag=null;paintRules();return;}
  const box=$('#areaBox');
  if(box&&pt){
    box.setAttribute('x',Math.min(pt.x,drag.x));box.setAttribute('y',Math.min(pt.y,drag.y));
    box.setAttribute('width',Math.abs(pt.x-drag.x));box.setAttribute('height',Math.abs(pt.y-drag.y));
  }
});

let desk={queue:[],groups:[]},playing=false,locked=false,lockId='';
const deskKey=(profile=p)=>'cb.desk.v1.'+profile.layout+'.'+profile.angle;
const ixOf=(list,id)=>list.findIndex(x=>String(x.id)===String(id));
function savedDesk(profile){
  const data=read(deskKey(profile),{})||{},wall=WALLS[profile.layout];
  const local=new Map(stored.filter(r=>r.custom&&same(r,profile)).map(r=>[r.id,r]));
  const clean=a=>Array.isArray(a)?a.map(r=>r?.custom?local.get(r.id):r).filter(r=>r&&r.id&&wall.parse(r.frames)):[];
  return {queue:clean(data.queue),groups:Array.isArray(data.groups)?data.groups.map(g=>({name:g.name,list:clean(g.list)})):[]};
}
function readDesk(){
  desk=savedDesk(p);
  playing=false;
}
function refreshSavedRoutes(){
  readDesk();write(deskKey(),desk);syncLock();window.Room?.sync();
}
function saveDesk(next){
  if(!write(deskKey(),next))return false;
  desk=next;
  if(playing&&ixOf(desk.queue,focus?.id)<0)playing=false;
  syncLock();window.Room?.sync();
  return true;
}
function deskTools(){
  return `<div class="desk-tools">${btn('filter',ico('search',15)+(ruleText(rules)?'已筛选':'岩点筛选'),ruleText(rules)?'on':'')+
    btn('groups','合集 '+desk.groups.length,'')+btn('queue','待爬 '+desk.queue.length,'')+btn('room','多人','')}</div>`+
    (ruleText(rules)?btn('clearActive',esc(ruleText(rules))+'　×','text'):'');
}
const digest=r=>({id:String(r.id),name:r.name,grade:fmtGrade(r,p.brand)});
function roomState(){
  if(!p)return {queue:[],choices:[],title:'未选板'};
  return {title:names[p.brand]+' · '+layoutBy(p.layout).title+' '+p.angle+'°',queue:desk.queue.map(digest),
    choices:rows.slice(0,120).map(digest),current:focus?String(focus.id):''};
}
function trainingQueue(profile){
  // The training tab can be the first screen opened after a process restart.
  // Read the saved queue without selecting a device or triggering navigation.
  const wall=p||profile||read(lastKey,null);
  if(!valid(wall))return [];
  const list=p?desk.queue:savedDesk(wall).queue;
  return list.map(r=>({id:String(r.id),name:r.name,grade:fmtGrade(r,wall.brand),
    brand:wall.brand,layout:wall.layout,angle:wall.angle}));
}
function trainingOpen(id,profile){
  if(!p && valid(profile) && ixOf(trainingQueue(profile),id)>=0)
    enter({brand:profile.brand,layout:profile.layout,angle:profile.angle});
  if(profile && (!p || !same(profile,p) || profile.brand!==p.brand))return false;
  const r=desk.queue[ixOf(desk.queue,id)];
  if(!r||sending||edit||!p)return false;
  closeSheet();stop();tab='routes';openItem(r,true);return true;
}
function roomAction(op,id){
  if(!p||sending||edit||tab!=='routes')return false;
  const list=desk.queue.slice(),i=ixOf(list,id);
  if(op==='add'){
    const r=rows[ixOf(rows,id)];
    if(!r||i>=0||list.length>=120||!w.parse(r.frames))return false;
    list.push(r);
  }else if(i<0)return false;
  else if(op==='view'){
    if(modal&&!['queue','room'].includes(modal))return false;
    return trainingOpen(id);
  }else if(op==='remove')list.splice(i,1);
  else if(op==='up'&&i>0||op==='down'&&i+1<list.length){
    const j=i+(op==='up'?-1:1);[list[i],list[j]]=[list[j],list[i]];
  }else return false;
  if(!saveDesk({...desk,queue:list}))return false;
  if(modal==='queue')showQueue(true);
  if(!modal)render();
  return true;
}
function queueRow(r,i,group=-1){
  const a=group<0,v=a?r.id:group+','+i;
  return `<div class="queue-entry">${btn(a?'play':'groupView',`<small>${i+1}　${esc(fmtGrade(r,p.brand))}</small><strong>${esc(r.name)}</strong>`,'q-name',v)}
    ${a?btn('up','上移','text',v)+btn('down','下移','text',v):''}${btn(a?'unqueue':'groupRemove','移除','text',v)}</div>`;
}
function showQueue(keep=false){
  const y=keep?$('#sheet').scrollTop:0;
  sheet('待爬队列',`<div class="stack"><small>${esc(layoutBy(p.layout).title)} · ${p.angle}°　${desk.queue.length} / 120</small>
    <div class="row">${btn('room','多人共享','btn')+btn('groups','线路合集')}</div>
    ${desk.queue.length?desk.queue.map((r,i)=>queueRow(r,i)).join(''):'<p class="note">打开线路点「加入待爬」，也可以一次加入整个合集。</p>'}
    ${desk.queue.length&&native?btn('lock',locked?'关闭锁屏切线':'开启锁屏切线')+'<small>通知会显示线路名和难度。切换只改当前线路，解锁后手动点灯。显示与操作权限取决于系统设置。</small>':''}
    ${desk.queue.length?btn('clearQueue','清空队列','text'):''}</div>`,'queue');
  $('#sheet').scrollTop=y;
}
function groups(adding=false){
  const add=adding&&focus;
  sheet(add?'收进合集':'线路合集',`<div class="stack"><small>${esc(layoutBy(p.layout).title)} · ${p.angle}°　仅在本机保存</small>
    <div class="row"><input id="groupName" maxlength="32" placeholder="例如 周三耐力" aria-label="合集名称">${btn(add?'createWith':'createGroup','新建','compact')}</div>
    ${desk.groups.map((g,i)=>btn(add?'groupAdd':'groupOpen',esc(g.name)+' · '+g.list.length+(add&&ixOf(g.list,focus.id)>=0?'　已收录':''),'minor',i)).join('')||
      '<p class="note">按训练目标归类。可从线路详情添加到合集。</p>'}</div>`,'groups');
}
function showGroup(i){
  const g=desk.groups[i];if(!g)return;
  sheet(g.name,`<div class="stack">${btn('groups','返回合集','text')}${g.list.length?btn('enqueueAll','全部加入待爬','btn',i):'<p>打开线路后点「收进合集」添加。</p>'}
    ${g.list.map((r,j)=>queueRow(r,j,i)).join('')}
    <div class="row"><input id="renameGroup" maxlength="32" aria-label="合集名称" value="${esc(g.name)}">${btn('rename','改名','compact',i)}</div>
    ${btn('dropGroup','删除合集','danger',i)}</div>`,'group');
}
function saveGroups(g){return saveDesk({...desk,groups:g});}
function groupAction(a,v){
  const gs=desk.groups.map(g=>({...g,list:g.list.slice()}));
  const [i,j]=String(v).split(',').map(Number),g=gs[i];
  if(a==='createGroup'||a==='createWith'||a==='rename'){
    const name=$(a==='rename'?'#renameGroup':'#groupName').value.trim().slice(0,32);
    if(!name||gs.some(x=>x.name===name))return toast('请输入不重复的名称');
    if(a==='rename')g.name=name;else gs.push({name,list:a==='createWith'?[focus]:[]});
    if(saveGroups(gs)){render();if(a==='createWith'){closeSheet();toast('已加入 '+name);}else groups();}
    return;
  }
  if(!g)return;
  switch(a){
    case 'groupAdd':
      if(ixOf(g.list,focus.id)>=0)return toast('这条线路已在合集中');
      g.list.push(focus);if(saveGroups(gs)){closeSheet();toast('已加入 '+g.name);}return;
    case 'groupView':closeSheet();return openItem(g.list[j]);
    case 'groupRemove':g.list.splice(j,1);if(saveGroups(gs))showGroup(i);return;
    case 'dropGroup':return sheet('确定删除这个合集？',`<p>保留原线路和待爬队列。</p>${btn('dropYes','确定删除','danger',i)}`);
    case 'dropYes':gs.splice(i,1);if(saveGroups(gs)){render();groups();}return;
    case 'enqueueAll':return enqueue(g.list,true);
  }
}
function enqueue(items,show=false){
  const all=desk.queue.slice();
  for(const r of items)if(ixOf(all,r.id)<0)all.push(r);
  if(all.length>120)return toast('待爬最多 120 条，请先整理队列');
  if(saveDesk({...desk,queue:all})){
    playing=stage==='detail'&&ixOf(all,focus?.id)>=0;render();
    if(show)showQueue();else toast('已加入待爬');
  }
}
function syncLock(){
  if(!locked)return;
  if(!desk.queue.length)return endLock();
  let at=ixOf(desk.queue,playing?focus?.id:lockId);
  if(at<0)at=0;
  lockId=String(desk.queue[at].id);
  Board.lockQueue(JSON.stringify({index:at,items:trainingQueue()}));
}
function endLock(){
  if(locked)Board.stopLock();
  locked=false;lockId='';
}
window.lockChanged=id=>{
  if(!locked)return;
  if(!id){endLock();toast('锁屏切线已关闭，请确认已允许通知');if(modal==='queue')showQueue();return;}
  lockId=id;
  if(!edit&&!sending&&(!modal||modal==='queue')&&tab==='routes')trainingOpen(id);
  else toast('已切换待爬线路，打开队列查看');
};

let visualFlip=false;
function loadLocal(){
  const f=criteria(),ids=new Set(f.historyIds);
  const src=section==='public'?seed(p):stored.filter(r=>same(r,p)&&(section==='mine'?r.custom:!r.custom));
  const search=q.trim().toLowerCase();
  pool=src.filter(r=>passes(r,f,ids)&&(!search||(r.name+' '+r.setter).toLowerCase().includes(search))&&(!grade||fmtGrade(r,p.brand)===grade));
  if(sort==='rating')pool.sort((a,b)=>b.rating-a.rating);
  if(sort==='popular')pool.sort((a,b)=>b.ascents-a.ascents);
  rows=pool.slice(0,offset+30);more=pool.length>rows.length;
}
function request(op){
  if(!available)return;
  const req={op,requestId:++requestId,brand:p.brand,layoutId:w.layoutId,sizeId:w.sizeId,sets:w.sets,angle:p.angle,q:q.trim(),offset,sort};
  if(grade){
    const vals=vGrades.map((_,i)=>i+10).filter(n=>'V'+gradeV(n,p.brand)===grade);
    if(vals.length){req.minGrade=vals[0];req.maxGrade=vals[vals.length-1];}
  }
  if(op==='list')Object.assign(req,criteria());
  flight=op;err='';
  Board.catalog(JSON.stringify(req));
}
function search(append=false){
  clearTimeout(filterTimer);
  if(!append)offset=0;
  // Android handles one request at a time. Never let typing cancel a package install.
  deferredSearch=section==='public'&&offline&&busy();
  if(section==='public'&&offline){
    if(deferredSearch){updateList();return;}
    if(!append){rows=[];more=false;}
    request('list');
  }else loadLocal();
  updateList();
}
window.catalogEvent=raw=>{
  const e=JSON.parse(raw);if(e.requestId!==requestId||!p)return;
  const op=flight;
  for(const field of ['bundled','builtInDate','installedCount','totalCount']){
    if(e[field]!=null)packs[field]=e[field];
  }
  if(e.type==='progress'){
    syncText=e.message||syncText;progress=Math.max(0,Math.min(100,Number(e.progress)||0));
    updateHeader();return;
  }
  flight='';
  offline=!!e.ready;stamp=(e.builtAt||'').slice(0,10);
  if(e.type==='error'){
    if(op==='list'){
      err=e.message||'无法查询线路';more=false;
    }else{
      const title=op==='sync'||op==='syncAll'?'在线更新失败':op==='delete'?'清除失败':'无法打开线路包';
      notice={warning:true,title,text:e.message||'请稍后重试'};
      if(section==='public')search();
    }
  }
  if(e.type==='list'&&section==='public'){
    const parsed=e.rows.filter(r=>w.parse(r.frames));
    rows=offset?rows.concat(parsed):parsed;
    more=e.more;
    count=e.rows.length-parsed.length;
  }
  if(e.type==='status'){
    count=0;
    if(op==='syncAll'){
      notice={warning:!!e.failedCount,title:e.failedCount?'部分线路包更新失败':'全部检查完成',
        text:e.message||'',failures:e.failures};
    }else if(op==='sync')notice={title:'当前线路包检查完成',text:e.message||''};
    else if(op==='delete')notice={title:'已清除当前缓存',text:packs.bundled?'仍可离线打开内置包。':'收藏和训练记录已保留。'};
    else if(e.message&&tab==='routes')toast(e.message);
    if(section==='public')search();
  }
  updateHeader();updateList();
};
function topInfo(){
  if(!available)return '<div class="spread sync-strip">网页预览 · 55 条 40° 示例线路 · 不支持在线更新</div>';
  if(busy()){
    const cancel=updating()?'取消更新':flight==='status'?'取消':'';
    return `<div class="spread sync-strip">
      <span class="grow" role="status">${esc(syncText)}${cancel?' · '+progress+'%':''}</span>
      ${cancel?btn('cancel',cancel,'text'):''}</div>
      ${cancel?`<progress max="100" value="${progress}" aria-label="线路包进度"></progress>`:''}`;
  }
  const state=offline?`<span class="ready">已离线${stamp?' · '+esc(stamp):''}</span>`:
    packs.bundled?btn('status','打开内置包','text'):'<span>40° 示例 · 可在线获取线路包</span>';
  return `<div class="spread sync-strip">${state}${btn('updates',ico('refresh',16)+'在线更新','text')}</div>
    ${notice?`<div class="pack-notice ${notice.warning?'hint':'note'}" role="status">
      <div class="grow">${esc(notice.title)}${notice.text?' · '+esc(notice.text):''}
      ${notice.failures?.length?`<details><summary>查看未更新的线路包</summary>${notice.failures.map(f=>`<small>${esc(f)}</small>`).join('')}</details>`:''}</div>
      <button data-act="r-dismiss" aria-label="关闭提示">${ico('x',16)}</button></div>`:''}`;
}
function managePacks(){
  if(!available||busy())return;
  const n=packs.totalCount||11,date=(packs.builtInDate||'').slice(0,10);
  sheet('线路包管理',`<div class="stack">
    <div class="pack-summary">
      <div class="spread"><strong>${packs.bundled?'已内置 '+n+' 个线路包':'共 '+n+' 个线路包'}</strong>
        <span class="pill">已展开 ${packs.installedCount||0} 个</span></div>
      <p>${packs.bundled?'首次打开墙面时自动解压，无需联网。':'可联网获取下方所选墙面的线路包。'}</p>
    </div>
    <div class="pack-current">
      <strong>${esc(names[p.brand])} · ${esc(layoutBy(p.layout).title)}</strong>
      <small>${offline?'当前版本 '+esc(stamp):'当前未展开'}${date?'　内置版本 '+esc(date):''}</small>
    </div>
    <p>从 Boardsesh 检查最新公开线路，只下载有变化的线路包。建议连接 Wi-Fi。</p>
    ${btn('syncAll',ico('refresh',18)+'一键更新全部','btn')}
    ${btn('sync','仅更新当前线路包')}
    ${offline?btn('removeDb','清除当前缓存','text'):''}
  </div>`,'packs');
}
function startPack(op){
  if(!available||(busy()&&op!=='cancel'))return;
  closeSheet();notice=null;progress=0;
  syncText={status:'正在打开本机线路包',sync:'正在检查当前线路包',syncAll:'正在检查全部线路包',
    cancel:'正在取消…',delete:'正在清除缓存…'}[op];
  request(op);updateHeader();
}
function updateHeader(){
  if(tab!=='routes'||stage!=='list')return;
  const bar=$('#catalogSync');if(bar)bar.innerHTML=topInfo();
}
function updateList(){
  window.Room?.sync();
  if(tab!=='routes'||stage!=='list')return;
  const list=$('#routeRows');if(list)list.innerHTML=listHtml();
}
function enter(profile){
  if(!valid(profile))return toast('请先选择支持的训练板和角度');
  if(profile.device&&!!profile.demo!==demo){
    profile={layout:profile.layout,angle:profile.angle,brand:profile.brand};
  }
  if(p&&!same(profile,p)&&sending)return toast('请等待发送完成');
  clearTimeout(filterTimer);
  if(p&&(profile.layout!==p.layout||!sameDevice(profile,p)))radioId='';
  endLock();rules=emptyRules();p={...profile};w=WALLS[p.layout];selected=p;write(lastKey,{layout:p.layout,angle:p.angle,brand:p.brand});
  tab='routes';stage='list';section='public';focus=edit=null;offline=more=false;err=flight=stamp=q=grade='';sort='popular';offset=count=0;
  packs={};notice=null;deferredSearch=false;
  closeSheet();stop();readDesk();loadLocal();window.Room?.sync();
  if(available)startPack('status');
  render();window.scrollTo(0,0);
}
function resume(){
  if(tab==='routes')return;
  const a=window.currentProfile(),b=read(lastKey,null);
  if(p&&(!p.device||!!p.demo===demo)&&(!a||(same(p,a)&&sameDevice(p,a)))){tab='routes';closeSheet();stop();render();return;}
  enter(valid(a)?a:valid(b)?b:{brand:'kilter',layout:'ko',angle:40});
}
function gradeOptions(value,all=true){
  return option('',all?'所有难度':'未定级',!value)+Array.from({length:17},(_,i)=>option('V'+i,'V'+i,'V'+i===value)).join('');
}
function listHtml(){
  if(deferredSearch&&busy())return '<div class="empty">线路包准备好后会自动筛选。</div>';
  const warn=err&&section==='public'?`<div class="hint gap">${esc(err)}${offline?btn('retry','重新查询','text'):''}</div>`:'';
  if(flight==='list'&&rows.length===0&&section==='public')return '<div class="empty">正在本机筛选线路…</div>';
  if(!rows.length&&warn)return warn;
  if(!rows.length&&section==='public'&&busy())return '<div class="empty">正在准备线路…</div>';
  const empty=section==='public'?(!offline&&p.angle!==40?'示例线路仅适用于 40°':'这个条件下没有匹配的线路'):section==='mine'?'还没有自己的线路':'还没有收藏线路';
  const shown=rows.length&&section==='public'&&offline&&flight!=='list'&&!err?
    '<small class="route-total">已显示 '+rows.length+' 条'+(more?' · 滑到底部可加载更多':'')+'</small>':'';
  return warn+shown+`<div class="stack gap">${rows.map((r,i)=>{
    const marks=w.parse(r.frames),progress=window.Logbook?.progress?.(p.brand,p.layout,p.angle,r.id);
    return btn('view',`${diagram(marks,false,true)}<span class="grow"><strong>${esc(r.name)}</strong><small>${esc(r.setter||'未署名')} · ${marks?.length||0} 点${progress==='sent'?' · ✓ 完攀':progress?' · 尝试过':''}</small><small>${r.custom?'自定义 · '+p.angle+'°':'★ '+(Number(r.rating)>0?Number(r.rating).toFixed(1):'—')+'　'+Number(r.ascents||0).toLocaleString()+' 人完攀'}</small></span><span class="vgrade">${esc(fmtGrade(r,p.brand))}</span>`,'route-card',i);
  }).join('')||`<div class="card empty">${ico('search',25)}<h3>${empty}</h3>${q||grade||ruleText(rules)?btn('reset','清除筛选','text'):''}</div>`}
  ${count&&section==='public'?'<small>已略过本页 '+count+' 条与当前点位不一致的线路。</small>':''}
  ${more?btn('more',flight==='list'?'正在载入…':'加载更多'):''}
  <small class="byline">Climb data from Boardsesh · 社区线路保留原定线员署名</small></div>`;
}
function view(){
  if(!p)return '';
  if(stage!=='list')return detail();
  return `<div class="spread"><h1>线路库</h1>${btn('new',ico('plus',17)+'自定义','compact')}</div>
  <button class="board-select gap" data-act="r-pick">${icons[p.brand]}<span class="grow"><strong>${names[p.brand]}</strong><small>${layoutBy(p.layout).title}</small></span><b>${p.angle}°</b>${ico('arrow',16)}</button>
  <div id="catalogSync">${topInfo()}</div>
  <div class="chips">${[['public','社区'],['fav','收藏'],['mine','我的线路']].map(([s,t])=>btn('section',t,section===s?'on':'',s)).join('')}</div>
  <div class="search gap">${ico('search',19)}<input type="search" maxlength="70" id="routeQ" value="${esc(q)}" placeholder="搜线路名或定线员" aria-label="搜线路名或定线员"></div>
  <div class="row routeFilters"><select id="diff" aria-label="难度">${gradeOptions(grade)}</select><select id="ranking" aria-label="排序">${[['popular','最多人爬'],['rating','评分最高'],['new','最近发布']].map(([s,t])=>option(s,t,sort===s)).join('')}</select></div>
  ${deskTools()}
  <div id="routeRows">${listHtml()}</div>`;
}
function pick(){
  sheet('选择墙面',`<div class="stack"><label>品牌<select id="rbrand">${brands.map(b=>option(b,names[b],b===p.brand)).join('')}</select></label>
    <label>布局<select id="rlayout"></select></label><p id="rnote"></p>
    <label>角度<select id="rangle"></select></label>
    ${updating()?'<div class="hint">切换墙面会停止本次更新，已更新的线路包会保留。</div>':''}
    ${btn('set','使用这个布局','btn')}</div>`);
  pickerLayout();
}
function pickerLayout(){
  $('#rlayout').innerHTML=layouts.filter(l=>l.brand===$('#rbrand').value).map(l=>option(l.id,l.title,l.id===p.layout)).join('');pickerAngle();
}
function pickerAngle(){
  const l=layoutBy($('#rlayout').value);
  $('#rangle').innerHTML=l.angles.map(n=>option(n,n+'°',l.angles.includes(p.angle)?n===p.angle:n===40)).join('');
  $('#rnote').textContent=l.note+(l.id==='ts16'?' 只支持中央岩点，扩展区未收录。':'');
}
function diagram(seq,isEdit,mini=false){
  if(!mini&&window.WallArt){
    const svg=window.WallArt.diagram(p.layout,w,seq,isEdit,lightColors[p.brand],letters);
    if(svg)return svg;
  }
  const color=lightColors[p.brand],unit=w.rows?1:8,margin=unit*.5;
  const rad=unit*(mini ? .55 : w.rows ? .33 : .34);
  let ink='';
  if(!mini){
    const dots=w.holds.map(h=>'M'+h.x+','+h.y+'h.01').join('');
    ink=`<path d="${dots}" stroke="${isEdit?'#9fb5ac':'#587166'}" stroke-linecap="round" stroke-width="${unit*(isEdit ? .42 : .28)}"/>`;
    if(w.rows){
      for(let i=0;i<11;i++)ink+=`<text x="${i+.5}" y="-.07">${String.fromCharCode(65+i)}</text>`;
      for(let i=0;i<w.rows;i++)ink+=`<text x="-.23" y="${i+.63}">${w.rows-i}</text>`;
    }
  }
  return `<svg class="${mini?'route-mini':'board-map'}" ${!mini?'id="problemMap"':''} viewBox="${-margin} ${-margin} ${w.width+margin*2} ${w.height+margin*2}" text-anchor="middle" font-size="${unit*.39}" font-family="sans-serif" fill="#b1c5bb" aria-label="${w.holds.length} 个位置，线路选中 ${seq?.length||0} 点">${ink}${(seq||[]).map(h=>`<circle cx="${h.x}" cy="${h.y}" r="${rad}" stroke="#132b23" stroke-width="${unit*.08}" fill="${color[h.role]}"/>${mini?'':`<text x="${h.x}" y="${h.y+unit*.14}" fill="#102921" font-weight="800">${letters[h.role]}</text>`}`).join('')}</svg>`;
}
function legend(editing){
  return `<div class="tools">${Object.entries(lightColors[p.brand]).map(([r,c])=>{
    const tag=`<i style="background:${c}">${letters[r]}</i>${label[r]}`;
    return editing?btn('brush',tag,r===brush?'chosen':'',r):'<span>'+tag+'</span>';
  }).join('')}${editing?btn('brush','擦除',brush==='erase'?'chosen':'','erase'):''}</div>`;
}
function mapHtml(){
  return `<div class="map-area"><div class="map-frame"><div class="map-size ${visualFlip&&!edit?'reverse-wall':''}" style="width:${zoom*100}%">${diagram(picks,!!edit)}</div></div><div class="spread"><small id="holdSummary">${summary()}</small>
  ${btn('zoom',zoom===1?'放大 2×':zoom===2?'放大 3×':'还原','text')}</div></div>`;
}
function summary(){
  return picks.length+' 个点'+(w.rows&&picks.length?' · '+picks.map(h=>h.coord).join(' '):edit&&picks.length?' · 最近选中 #'+picks[picks.length-1].id:'');
}
function statusHtml(){
  const ok=canLight();
  return `<div id="lampBlock" class="stack gap">${btn('light',ico('bluetooth',19)+(sending?'正在发送…':ok?(demo?'模拟点灯':'点灯'):'连接灯控'),'cta')}
    ${sentMsg?`<p role="status" class="note">${esc(sentMsg)}</p>`:''}
    ${ok?`<div class="spread"><small>${demo?'模拟设备':'已连接'} · ${esc(devices[link.id].name)}</small>${btn('disconnect','断开','text')}</div>`:''}</div>`;
}
function detail(){
  const mine=focus?.custom,sub=layoutBy(p.layout).title+' · '+p.angle+'°';
  return `<div class="spread"><button class="text" data-act="r-back">${ico('back',17)}线路库</button><small>${sub}</small></div>
    <div class="spread"><h2 class="break">${edit?(edit.source?'编辑线路':'自定义线路'):esc(focus.name)}</h2>
      ${edit?btn('undo',ico('undo',18)+'撤销','text'):`<b class="vgrade">${esc(fmtGrade(focus,p.brand))}</b>`}</div>
    ${edit?'<p>先选角色再点岩点，再点同一角色即可取消。放大后可拖动。</p>':`<small>${esc(focus.setter||'未署名')} · ${mine?'本机线路':'Climb data from Boardsesh'}</small>`}
    ${p.layout==='ts16'?'<p class="hint">仅覆盖中央岩点，扩展区域未收录。</p>':''}
    ${!edit&&visualFlip?'<div class="hint">仅左右翻转预览。该布局没有对称灯位，恢复原图后才能点灯。</div>':''}
    <div id="roleBar" class="gap">${legend(!!edit)}</div>${mapHtml()}
    ${edit?`<div class="stack"><div class="row"><label class="rname">线路名<input id="rname" maxlength="50" placeholder="给线路起个名字" value="${esc(edit.name)}"></label><label>难度<select id="rgrade">${gradeOptions(edit.grade,false)}</select></label></div>
    ${btn('save','保存线路','btn')}${edit.source?btn('delete','删除自定线路','danger'):''}</div>`:
    `<div id="lamp">${!visualFlip?statusHtml():''}</div>
    <div class="desk-tools">${ixOf(desk.queue,focus.id)<0?btn('enqueue','＋ 待爬',''):btn('queue','待爬 '+(ixOf(desk.queue,focus.id)+1)+'/'+desk.queue.length,'on')}${btn('collect','收进合集','')+btn('beta','Beta 视频','')+btn('queue','队列','')}</div>
    <div class="row">${!mine?btn('fav',isFav()?'取消收藏':'收藏','text'):''}
    ${canMirror()?btn('mirror',mirrored?'恢复原版':'左右镜像','text'):btn('flipView',visualFlip?'恢复原图':'镜像预览','text')}
    ${btn('edit',mine?'编辑':'复制定线','text')}</div><div class="row">${btn('try','尝试 +1')+btn('finish',ico('check',17)+'完攀','btn')}</div>
    <div class="row gap">${btn('prev','上一条','text')+btn('next','下一条','text')}</div>`}`;
}
function redraw(){render();window.scrollTo(0,0);}
function openItem(r,inQueue=false){
  if(!r||!w.parse(r.frames))return toast('无法完整识别岩点，已停止');
  if(stage==='list')listY=window.scrollY||0;
  playing=inQueue;visualFlip=false;stage='detail';edit=null;focus=r;picks=w.parse(r.frames);mirrored=false;zoom=1;sentMsg='';redraw();if(playing)syncLock();window.Room?.sync();
}
function toList(){
  playing=false;visualFlip=false;stage='list';edit=null;focus=null;history=[];sentMsg='';mirrored=false;
  if(section!=='public')loadLocal();else if(rules.state)search();
  window.Room?.sync();
  closeSheet();render();window.scrollTo(0,listY);
}
function canMirror(){return ['t1','tm','tm8','tm16'].includes(p.layout)&&picks.every(h=>h.mirror);}
function isFav(){return !!focus&&stored.some(r=>!r.custom&&same(p,r)&&r.id===focus.id);}
function toggleFav(){
  const remove=isFav();
  const next=remove?stored.filter(r=>r.custom||!same(p,r)||r.id!==focus.id):[{...focus,angle:p.angle,layout:p.layout,brand:p.brand},...stored];
  if(!remember(next))return;
  toast(remove?'已取消收藏':'已保存在本机');render();
}
function editor(copy=false){
  if(!copy){listY=window.scrollY||0;focus=null;picks=[];}
  const own=copy&&focus.custom;
  const suggested=copy?fmtGrade(focus,p.brand):'';
  edit={name:copy?(own?focus.name:(focus.name+' · 改编').slice(0,50)):'',grade:suggested==='未定级'?'':suggested,
    source:own?focus.id:null,parent:copy?(own?focus.parent:focus.setter):'',dirty:false};
  visualFlip=false;brush=copy?'hand':'start';stage='edit';zoom=1;history=[];redraw();
}
function refreshDiagram(){
  const m=$('.map-size'),s=$('#holdSummary');
  if(m)m.innerHTML=diagram(picks,!!edit);
  if(s)s.textContent=summary();
}
function mark(id){
  if(!edit)return;
  const h=w.holds.find(a=>a.id===id);if(!h)return;
  const before=picks.find(a=>a.id===id);
  if(!before&&brush==='erase')return;
  history.push(picks);if(history.length>100)history.shift();
  picks=picks.filter(a=>a.id!==id);
  if(brush!=='erase'&&before?.role!==brush)picks.push({...h,role:brush});
  edit.dirty=true;
  refreshDiagram();
}
function saveCustom(){
  const name=$('#rname').value.trim().slice(0,50);
  if(!name)return toast('请给线路起名');
  if(!payload(w,picks))return toast('至少各选一个起点和终点');
  const r={id:edit.source||'own-'+Date.now().toString(36),custom:true,name,angle:p.angle,brand:p.brand,layout:p.layout,
    grade:$('#rgrade').value,frames:frame(w,picks),setter:edit.parent?'我 · 改编自 '+edit.parent:'我',parent:edit.parent,ascents:0,rating:0};
  if(!remember([r,...stored.filter(t=>t.id!==r.id)]))return;
  refreshSavedRoutes();section='mine';rules=emptyRules();q=grade='';offset=0;loadLocal();listY=0;openItem(r);toast('已保存到我的线路');
}
function back(){
  if(sending){toast('点灯发送中，请稍候');return true;}
  if(stage==='list')return false;
  if(edit?.dirty){holdNavigation('back');return true;}
  if(edit&&focus)openItem(focus);else toList();return true;
}
function holdNavigation(t){
  if(sending){toast('点灯发送中，请稍候');return true;}
  if(!edit?.dirty)return false;
  sheet('放弃这次编辑？',`<div class="stack"><p>还没有保存的岩点和修改将丢失。</p>${btn('discard','放弃编辑','danger',t)+button('close','继续编辑')}</div>`);return true;
}
function radioMatches(d){
  if(!p||!d||d.brand!==p.brand||Boolean(d.id.startsWith('demo'))!==demo)return false;
  if(!acceptsLayout(d,p.layout)||p.device&&p.device!==d.id)return false;
  const storedDevice=saved.find(s=>s.device===d.id&&Boolean(s.demo)===demo);
  if(storedDevice&&(storedDevice.layout!==p.layout||storedDevice.brand!==p.brand||(storedDevice.serial&&storedDevice.serial!==d.serial)))return false;
  return !p.serial||p.serial===d.serial;
}
function canLight(){return link.state==='connected'&&link.id===(radioId||p.device)&&radioMatches(devices[link.id]);}
function candidates(){
  const ds=Object.values(devices).filter(radioMatches);
  const different=Object.values(devices).filter(d=>d.brand===p.brand&&!acceptsLayout(d,p.layout));
  const scanning=['started','requesting'].includes(scanState);
  const status=link.state==='connecting'?'正在连接…':link.state==='error'?link.message:scanning?'扫描中…':scanState==='error'?scanMessage:ds.length?'选择面前的灯控盒，核对设备编号。':'未发现匹配的灯控盒。请核对板型、权限和电源。';
  return `<div class="stack"><div class="note">${esc(names[p.brand])} · ${esc(layoutBy(p.layout).title)} · ${p.angle}°<br>${esc(status)}</div>
    ${ds.map(d=>listRow('r-connect',d.id,ico('bluetooth',20),(demo?'模拟 · ':'')+(d.name||names[d.brand]),d.rssi+' dBm · '+(d.serial||d.id.slice(-4)))).join('')}
    ${different.length&&!ds.length?'<p class="hint">附近灯控与当前款式不符，已暂停点灯。'+esc(different.map(d=>boardHints(d).map(id=>layoutBy(id).title).join(' / ')).join('、'))+'</p>':''}
    ${(p.device||different.length)&&!ds.length&&!scanning?button('tab','返回找板，重新关联设备','minor','home'):''}
    ${!scanning?btn('rescan',demo?'模拟扫描':'重新扫描'):''}${native&&scanState==='error'?button('settings','系统权限设置','minor','app'):''}</div>`;
}
function showRadio(rescan=false){
  if(rescan||!Object.values(devices).some(radioMatches)){scan();canAuto=false;}
  sheet('连接灯控',candidates(),'lampPicker');
}
function refreshLamp(){
  const el=$('#lamp');if(!visualFlip&&tab==='routes'&&stage==='detail'&&el)el.innerHTML=statusHtml();
}
function onRadio(e){
  if(e.type==='deviceConflict'&&modal==='confirmLight')closeSheet();
  if(e.type==='light'){
    if(link.id!==e.id)return;
    sending=e.state==='sending';sentMsg=e.message||'';refreshLamp();
    if(e.state==='error')toast(sentMsg);
    return;
  }
  if(e.type==='link'&&e.state==='connected'&&canLight()){
    if(modal==='lampPicker')closeSheet();
    sentMsg='已连接。确认墙面无人使用后，再点「点灯」。';
  }
  if(e.type==='link'&&e.state!=='connected'&&modal==='confirmLight')closeSheet();
  if(e.type==='link'&&['error','released'].includes(e.state)){sending=false;sentMsg=e.message||'';}
  if(modal==='lampPicker')sheet('连接灯控',candidates(),'lampPicker');
  refreshLamp();
}
function detach(){
  sending=false;radioId='';sentMsg='';
  if(modal==='confirmLight'||modal==='lampPicker')closeSheet();
}
function confirmLight(){
  if(visualFlip)return toast('请先恢复原图');
  if(sending)return;
  if(!canLight())return showRadio();
  if(!payload(w,picks))return toast('无法验证完整线路，已停止点灯');
  const d=devices[link.id];
  sheet(demo?'模拟点灯':'确认点灯',`<div class="stack"><div class="card"><strong class="break">${esc(focus.name)}${mirrored?' · 镜像':''}</strong><p>${esc(names[p.brand])} · ${esc(layoutBy(p.layout).title)} · ${p.angle}°</p><p>${esc(d.name)} · ${picks.length} 个点</p></div><p>${demo?'只演示发送流程，不操作真实训练板。':'请核对板型、设备和角度，确认当前无人使用。发送将切换墙上的线路。'}</p>${btn('send',demo?'确认模拟':'点亮这条线','btn',link.id)+button('close','取消')}</div>`,'confirmLight');
}
function sendLight(id){
  if(modal!=='confirmLight'||stage!=='detail'||sending||!canLight()||link.id!==id)return toast('连接状态已变化，请重新连接');
  const packet=payload(w,picks);if(!packet)return toast('岩点数据有误，未发送');
  closeSheet();
  if(demo){sentMsg='模拟完成 · '+packet.length+' 个灯位，未操作设备';refreshLamp();return;}
  sending=true;sentMsg='正在发送…';refreshLamp();Board.light(id,p.brand,JSON.stringify(packet));
}
function action(a,v){
  if(sending)return toast('请等待点灯指令发送完毕');
  switch(a){
    case 'filter':return filterPanel();
    case 'clearRules':trial=emptyRules();$('#sendState').value='';$('#areaMode').value='any';return paintRules();
    case 'tool':tool=v;drag=null;return paintRules();
    case 'clearBox':trial.rect=null;return paintRules();
    case 'scaleFilter':filterScale=filterScale===1?2:1;$('#sheet [data-act="r-scaleFilter"]').textContent=filterScale===1?'放大':'还原';return paintRules();
    case 'applyRules':
      if(trial.rect&&!w.holds.some(h=>matchesArea(h,trial.rect)))return toast('框内没有岩点，请重新框选');
      trial.inside=$('#areaMode').value==='all';trial.state=$('#sendState').value;
      rules=trial;closeSheet();search();return render();
    case 'clearActive':rules=emptyRules();search();return render();
    case 'room':return window.Room?.open();
    case 'queue':return showQueue();
    case 'enqueue':return enqueue([focus]);
    case 'play':return trainingOpen(v);
    case 'up':case 'down':case 'unqueue':return roomAction(a==='unqueue'?'remove':a,v);
    case 'clearQueue':return sheet('清空待爬队列？',`<div class="stack"><p>不会删除合集和训练记录。</p>${btn('emptyQueue','确认清空','danger')}</div>`);
    case 'emptyQueue':if(saveDesk({...desk,queue:[]})){render();showQueue();}return;
    case 'groups':return groups();
    case 'groupOpen':return showGroup(Number(v));
    case 'collect':return groups(true);
    case 'createWith':case 'createGroup':case 'groupAdd':case 'rename':case 'dropYes':
    case 'groupView':case 'groupRemove':case 'dropGroup':case 'enqueueAll':return groupAction(a,v);
    case 'lock':
      if(locked){endLock();return showQueue();}
      if(!window.Board?.lockQueue)return toast('需要 Android 版本');
      if(!desk.queue.length)return;
      locked=true;closeSheet();trainingOpen(ixOf(desk.queue,focus?.id)<0?desk.queue[0].id:focus.id);
      return;
    case 'beta':return window.Beta?.open(p,focus);
    case 'flipView':visualFlip=!visualFlip;return render();
    case 'pick':return pick();
    case 'set':{
      const id=$('#rlayout').value,brand=$('#rbrand').value;
      if(id!==p.layout)release();
      return enter({...((id===p.layout)?p:{}),brand,layout:id,angle:Number($('#rangle').value)});
    }
    case 'updates':return managePacks();
    case 'dismiss':notice=null;return updateHeader();
    case 'sync':case 'syncAll':case 'status':case 'cancel':return startPack(a);
    case 'deleteDb':return startPack('delete');
    case 'removeDb':return sheet('清除当前缓存？',`<div class="stack">
      <p>同一布局的不同尺寸共用这份缓存。清除后会移除已解压的数据和在线更新，保留收藏、自定线路及训练记录。</p>
      <p class="hint">${packs.bundled?'下次打开时将恢复安装包内的版本。':'再次使用时需要联网下载。'}</p>
      ${btn('deleteDb','确认清除','danger')+button('close','取消')}</div>`);
    case 'section':section=v;offset=count=0;q=grade='';search();return render();
    case 'retry':return search();
    case 'more':if(!flight){offset+=30;search(true);}return;
    case 'reset':rules=emptyRules();q=grade='';search();return render();
    case 'view':return openItem(rows[Number(v)]);
    case 'back':return back();
    case 'new':return editor();
    case 'edit':return editor(true);
    case 'brush':brush=v;$('#roleBar').innerHTML=legend(true);return;
    case 'undo':if(history.length){picks=history.pop();refreshDiagram();}else toast('没有可撤销的更改');return;
    case 'zoom':{
      const el=$('.map-frame'),x=(el.scrollLeft+el.clientWidth/2)/el.scrollWidth,y=(el.scrollTop+el.clientHeight/2)/el.scrollHeight;
      zoom=zoom===3?1:zoom+1;
      $('.map-size').style.width=(zoom*100)+'%';
      el.scrollLeft=x*el.scrollWidth-el.clientWidth/2;el.scrollTop=y*el.scrollHeight-el.clientHeight/2;
      $('.map-area .text').textContent=zoom===1?'放大 2×':zoom===2?'放大 3×':'还原';return;
    }
    case 'save':return saveCustom();
    case 'delete':return sheet('删除这条自定线路？',`<div class="stack">${btn('remove','确认删除','danger')+button('close','保留')}</div>`);
    case 'remove':if(edit?.source&&remember(stored.filter(r=>r.id!==edit.source))){refreshSavedRoutes();toList();}return;
    case 'discard':closeSheet();if(edit)edit.dirty=false;back();if(v!=='back')goto(v);return;
    case 'fav':return toggleFav();
    case 'mirror':{
      const flipped=mirroredPicks(w,picks);
      if(!flipped)return toast('这条线路缺少镜像点位');
      picks=flipped;mirrored=!mirrored;sentMsg='';render();return;
    }
    case 'prev':case 'next':{
      const list=playing?desk.queue:rows;
      const ix=list.findIndex(r=>r.id===focus.id)+(a==='next'?1:-1);
      if(!list[ix])return toast(ix<0?'已经是第一条':more?'请返回列表加载更多':'已经是最后一条');
      return openItem(list[ix],playing);
    }
    case 'try':case 'finish':return Logbook.record({...focus,layout:p.layout,brand:p.brand,angle:p.angle,mirrored},fmtGrade(focus,p.brand),a==='finish');
    case 'light':return confirmLight();
    case 'rescan':return showRadio(true);
    case 'connect':if(radioMatches(devices[v])){radioId=v;if(canLight())return onRadio(link);connect(v);}return;
    case 'disconnect':release();return refreshLamp();
    case 'send':return sendLight(v);
  }
}
function reopen(r){
  if(!valid(r))return toast('记录的布局或点位不可用');
  // A log entry keeps its original snapshot. Reopening must not put stale
  // holds back into a group, the queue or the editor under the same ID.
  const current=r.custom?stored.find(t=>t.custom&&t.id===r.id&&t.brand===r.brand&&same(t,r)):r;
  if(!current)return toast('这条自定义线路已删除或未保存在本机，训练记录仍保留');
  if(!WALLS[r.layout].parse(current.frames))return toast('记录的布局或点位不可用');
  const changed=current.name!==r.name||current.frames!==r.frames||current.grade!==r.grade;
  enter({brand:r.brand,layout:r.layout,angle:r.angle});
  const {mirrored:flip,...original}={...current,mirrored:r.mirrored};
  openItem(original);
  if(flip&&canMirror())action('mirror');
  if(changed)toast('这条自定义线路已修改，现显示当前版本');
}
document.addEventListener('click',e=>{
  if(!edit||tab!=='routes'||modal||!e.target.closest('#problemMap'))return;
  const svg=$('#problemMap'),pt=svg.createSVGPoint();pt.x=e.clientX;pt.y=e.clientY;
  const hit=pt.matrixTransform(svg.getScreenCTM().inverse());
  const best=hitHold(hit);
  if(best)mark(best.id);else toast('请点岩点中心，或放大后再选');
});
document.addEventListener('change',e=>{
  switch(e.target.id){
    case 'rbrand':return pickerLayout();
    case 'rlayout':return pickerAngle();
    case 'diff':grade=e.target.value;return search();
    case 'ranking':sort=e.target.value;return search();
    case 'rgrade':if(edit){edit.grade=e.target.value;edit.dirty=true;}return;
  }
});
document.addEventListener('input',e=>{
  if(e.target.id==='routeQ'){q=e.target.value;clearTimeout(filterTimer);filterTimer=setTimeout(()=>search(),320);}
  if(e.target.id==='rname'&&edit){edit.name=e.target.value;edit.dirty=true;}
});
window.Routes={roomState,roomAction,trainingQueue,trainingOpen,view,enter,resume,action,back,holdNavigation,onRadio,detach,reopen,
  model:{matchesArea,passes,seed,payload,frame,mirroredPicks,gradeV,mark}};
})();
