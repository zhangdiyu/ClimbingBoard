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
function loadLocal(){
  const src=section==='public'?seed(p):stored.filter(r=>same(r,p)&&(section==='mine'?r.custom:!r.custom));
  const search=q.trim().toLowerCase();
  pool=src.filter(r=>(!search||(r.name+' '+r.setter).toLowerCase().includes(search))&&(!grade||fmtGrade(r,p.brand)===grade));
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
  p={...profile};w=WALLS[p.layout];selected=p;write(lastKey,{layout:p.layout,angle:p.angle,brand:p.brand});
  tab='routes';stage='list';section='public';focus=edit=null;offline=more=false;err=flight=stamp=q=grade='';sort='popular';offset=count=0;
  packs={};notice=null;deferredSearch=false;
  closeSheet();stop();loadLocal();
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
    const marks=w.parse(r.frames);
    return btn('view',`${diagram(marks,false,true)}<span class="grow"><strong>${esc(r.name)}</strong><small>${esc(r.setter||'未署名')} · ${marks?.length||0} 点</small><small>${r.custom?'自定义 · '+p.angle+'°':'★ '+(Number(r.rating)>0?Number(r.rating).toFixed(1):'—')+'　'+Number(r.ascents||0).toLocaleString()+' 人完攀'}</small></span><span class="vgrade">${esc(fmtGrade(r,p.brand))}</span>`,'route-card',i);
  }).join('')||`<div class="card empty">${ico('search',25)}<h3>${empty}</h3>${q||grade?btn('reset','清除筛选','text'):''}</div>`}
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
  return `<div class="map-area"><div class="map-frame"><div class="map-size" style="width:${zoom*100}%">${diagram(picks,!!edit)}</div></div><div class="spread"><small id="holdSummary">${summary()}</small>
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
    <div id="roleBar" class="gap">${legend(!!edit)}</div>${mapHtml()}
    ${edit?`<div class="stack"><div class="row"><label class="rname">线路名<input id="rname" maxlength="50" placeholder="给线路起个名字" value="${esc(edit.name)}"></label><label>难度<select id="rgrade">${gradeOptions(edit.grade,false)}</select></label></div>
    ${btn('save','保存线路','btn')}${edit.source?btn('delete','删除自定线路','danger'):''}</div>`:
    `<div id="lamp">${statusHtml()}</div>
    <div class="row">${!mine?btn('fav',isFav()?'取消收藏':'收藏','text'):''}
    ${canMirror()?btn('mirror',mirrored?'恢复原版':'左右镜像','text'):''}
    ${btn('edit',mine?'编辑':'复制定线','text')}</div><div class="row">${btn('try','尝试 +1')+btn('finish',ico('check',17)+'完攀','btn')}</div>
    <div class="row gap">${btn('prev','上一条','text')+btn('next','下一条','text')}</div>`}`;
}
function redraw(){render();window.scrollTo(0,0);}
function openItem(r){
  if(!r||!w.parse(r.frames))return toast('无法完整识别岩点，已停止');
  if(stage==='list')listY=window.scrollY||0;
  stage='detail';edit=null;focus=r;picks=w.parse(r.frames);mirrored=false;zoom=1;sentMsg='';redraw();
}
function toList(){
  stage='list';edit=null;focus=null;history=[];sentMsg='';mirrored=false;
  if(section!=='public')loadLocal();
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
  brush=copy?'hand':'start';stage='edit';zoom=1;history=[];redraw();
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
  section='mine';q=grade='';offset=0;loadLocal();listY=0;openItem(r);toast('已保存到我的线路');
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
  const el=$('#lamp');if(tab==='routes'&&stage==='detail'&&el)el.innerHTML=statusHtml();
}
function onRadio(e){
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
    case 'reset':q=grade='';search();return render();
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
    case 'remove':if(edit?.source&&remember(stored.filter(r=>r.id!==edit.source)))toList();return;
    case 'discard':closeSheet();if(edit)edit.dirty=false;back();if(v!=='back')goto(v);return;
    case 'fav':return toggleFav();
    case 'mirror':{
      const flipped=mirroredPicks(w,picks);
      if(!flipped)return toast('这条线路缺少镜像点位');
      picks=flipped;mirrored=!mirrored;sentMsg='';render();return;
    }
    case 'prev':case 'next':{
      const ix=rows.findIndex(r=>r.id===focus.id)+(a==='next'?1:-1);
      if(!rows[ix])return toast(ix<0?'已经是第一条':more?'请返回列表加载更多':'已经是最后一条');
      return openItem(rows[ix]);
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
  if(!valid(r)||!WALLS[r.layout].parse(r.frames))return toast('记录的布局或点位不可用');
  enter({brand:r.brand,layout:r.layout,angle:r.angle});
  const {mirrored:flip,...original}=r;
  openItem(original);
  if(flip&&canMirror())action('mirror');
}
document.addEventListener('click',e=>{
  if(!edit||tab!=='routes'||modal||!e.target.closest('#problemMap'))return;
  const svg=$('#problemMap'),pt=svg.createSVGPoint();pt.x=e.clientX;pt.y=e.clientY;
  const hit=pt.matrixTransform(svg.getScreenCTM().inverse());
  let best=null,distance=w.rows ? .59 : 4.8;
  for(const h of w.holds){const d=Math.hypot(hit.x-h.x,hit.y-h.y);if(d<distance){best=h;distance=d;}}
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
window.Routes={view,enter,resume,action,back,holdNavigation,onRadio,detach,reopen,
  model:{seed,payload,frame,mirroredPicks,gradeV,mark}};
})();
