'use strict';
const $=s=>document.querySelector(s);
const native=!!window.Board, {layouts,gyms}=window.CATALOG;
const names={kilter:'Kilter Board',tension:'Tension Board',moon:'MoonBoard',aurora:'Aurora · 品牌待确认'};
const hints={kilter:'岩点边缘透光，点位密集',tension:'木质岩点较多，部分布局左右对称',moon:'字母数字坐标，岩点下方有独立灯孔'};
const brands=['kilter','tension','moon'];
const layoutBy=id=>layouts.find(x=>x.id===id);
const esc=v=>String(v==null?'':v).replace(/[<>&"']/g,x=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[x]));
const paths={
  refresh:'M20 10a8 8 0 0 0-13-4L4 9M4 4v5h5 M4 14a8 8 0 0 0 13 4l3-3m0 5v-5h-5',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4.5 2.6Q12 12.5 12 14M12 17v.2',
  scan:'M8 3H5Q3 3 3 5V8 M16 3h3q2 0 2 2v3M3 16v3q0 2 2 2h3m8 0h3q2 0 2-2v-3 M2 12h20',
  bluetooth:'M6 6l12 11-6 5V2l6 5L6 18',
  pin:'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 0 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  book:'M6 3h13v18H6q-2 0-2-2V5q0-2 2-2zM4 19q0-2 2-2h13M8 7h7m-7 4h4',
  arrow:'M9 5l7 7-7 7',back:'M15 5l-7 7 7 7',x:'M6 6l12 12M18 6L6 18',check:'M4 12l5 5L20 6',
  plus:'M5 12h14M12 5v14',search:'M17 10A7 7 0 1 1 3 10a7 7 0 1 1 14 0m-2 5 6 6',
  external:'M14 3h7v7M21 3L10 14M10 5H5q-2 0-2 2v12q0 2 2 2h12q2 0 2-2v-5',
  more:'M5 12h.5m6 0h.5m6 0h.5', edit:'M4 16L17 3l4 4L8 20l-5 1zM14 6l4 4',
  trash:'M3 6h18M6 6l1 15h10l1-15M9 6V3h6v3M10 10v7m4-7v7',
  clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',undo:'M9 5l-6 6 6 6M4 11h10q7 0 7 8',
  signal:'M4 19v-2m5 2v-6m5 6V9m5 10V5',wall:'M2 19L11 4l4 6-6 9zM12 19l5-7 5 7z'
};
function ico(name,size=22){return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${name==='more'?3.6:1.85}" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]||paths.wall}"/></svg>`;}
const button=(a,content,c='minor',v='')=>`<button type="button" class="${c}" data-act="${a}" data-arg="${esc(v)}">${content}</button>`;
function wall(brand,hero=false) {
  const k=brand==='kilter',t=brand==='tension';
  const fills=k?['#8ba596','#b1c6b2','#c1d0bb','#89a594']:t?['#e3b87d','#c29560','#383d37','#f4d69d']:['#e9c448','#e6eff0','#252f33','#e0aa49'];
  let holds='';
  for(let r=0;r<9;r++)for(let x=0;x<7;x++){
    const i=r*7+x, n=(r*11+(t?Math.min(6-x,x):x)*17+7*r*x*x)%19;
    const lit=[4,16,24,32,43,47,53,57].includes(i);
    const color=hero&&lit?(i===4?'#f19d86':i>50?'#d6ff6d':'#96ddff'):fills[n%4];
    const xx=x*14+10+(k&&r%2?3:0), yy=r*13+11;
    if(brand==='moon'&&i%5===0)continue;
    const shape=['M-5 0Q-2-5 4-3Q7-1 4 3L-3 3Q-6 2-5 0','M-4-2Q1-5 4 0Q5 4 0 4L-4 2Z','M-5 1L-3-2L2-3L6 0L3 3L-5 3Z'][n%3];
    holds+=`<g transform="translate(${xx} ${yy}) rotate(${(n*13)%110-55}) scale(${(hero&&lit)?1.02:(.55+(n%4)*.09)})"><path d="${shape}" transform="translate(0,1.6)" fill="#0a1f1b" opacity=".64"/><path d="${shape}" fill="${color}" ${hero&&lit?'stroke="#f5ffe2" stroke-width=".9"':''}/><circle r=".9" fill="#273b36" opacity=".62"/></g>`;
    if(!k)holds+=`<circle cx="${xx}" cy="${yy+4.9}" r=".78" fill="#fff9dd"/>`;
  }
  let frame=`<rect width="109" height="124" x="0" y="1" rx="5" fill="${hero?'#0b1a18':'#707365'}"/><rect width="104" height="121" rx="4" fill="${k?'#406459':t?'#85806b':'#73878c'}"/><path d="M52 0v121M0 58h104" stroke="#172e27" opacity=".25"/>${holds}`;
  if(!hero)return `<svg aria-hidden="true" class="boardmini" viewBox="0 0 109 125" preserveAspectRatio="xMidYMid slice">${frame}</svg>`;
  return `<svg aria-hidden="true" class="art" viewBox="0 0 172 175"><g fill="none" stroke="#c7fb7a" opacity=".16"><circle cx="91" cy="85" r="73"/><circle cx="91" cy="85" r="62"/><circle cx="91" cy="85" r="89"/></g><g transform="matrix(.94 -.2 -.13 .99 47 36)"><path d="M104 0L111 9L112 126L106 132L1 132L0 120Z" fill="#081b15"/><path d="M104 0L111 9L112 126L104 122Z" fill="#729484"/>${frame}<path d="M1 121h103l3 8H3Z" fill="#517364"/><path d="M3 121h101" stroke="#adbea2"/></g></svg>`;
}
const icons=Object.fromEntries(brands.map(b=>[b,wall(b)]));
let tab='home', filter='', query='', draft=null, scanState='', scanMessage='', devices={}, link={}, canAuto=false;
let demo=!native, testTimers=[], toastTimer, modal='', selected=null;
function loadProfiles(){try{let p=JSON.parse(localStorage.getItem('cb.walls.v1'));if(Array.isArray(p))return p.filter(x=>x&&layoutBy(x.layout)?.brand===x.brand&&layoutBy(x.layout).angles.includes(x.angle));}catch(e){}return [];}
let saved=loadProfiles();
function storeProfiles(next){
  try{localStorage.setItem('cb.walls.v1',JSON.stringify(next));saved=next;return true;}
  catch(e){toast('此环境无法保存，请在安卓应用中重试');return false;}
}
window.currentProfile=()=>[selected,...saved].find(x=>x&&(!x.device||!!x.demo===demo))||null;
function toast(text){
  clearTimeout(toastTimer);$('#toast').textContent=text;$('#toast').hidden=false;
  toastTimer=setTimeout(()=>$('#toast').hidden=true,2700);
}
function sheet(title,body,kind='generic'){
  cancelMeter();
  modal=kind;
  $('#sheet').innerHTML=`<div class="spread modalhead"><h2>${esc(title)}</h2><button class="circle" aria-label="关闭" data-act="close">${ico('x',19)}</button></div>${body}`;
  $('#overlay').hidden=false;$('#sheet').scrollTop=0;document.body.style.overflow='hidden';
}
function closeSheet(){cancelMeter();modal='';$('#overlay').hidden=true;document.body.style.overflow='';$('#sheet').innerHTML='';}
function openUrl(url){
  let u;
  try{u=new URL(url);}catch(e){return toast('链接不完整');}
  if(u.protocol!=='https:'||u.username||u.password||u.port||!/(^|\.)(boardsesh\.com|kilterboard\.io|kiltergrips\.com|tensionboardapp2?\.com|tensionclimbing\.com|moonboard\.com|moonclimbing\.com|boardlordz\.com|kilterboardapp\.com|play\.google\.com|strava\.com|youtube\.com|youtu\.be|bilibili\.com|b23\.tv|instagram\.com)$/.test(u.hostname))return toast('仅支持已知的攀岩板链接');
  stopAll();
  if(native)Board.open(u.href);else window.open(u.href,'_blank','noopener,noreferrer');
}
function listRow(a,arg,art,title,note,tail=ico('arrow',17)){
  return button(a,`${art}<span><strong>${esc(title)}</strong><small>${esc(note)}</small></span>${tail}`,'item',arg);
}
function render(){
  $('#top').innerHTML=`<div class="logo"><svg width="33" height="33" viewBox="0 0 34 34"><rect width="34" height="34" rx="10" fill="#172d26"/><path fill="#d3fa6a" d="M5 25L15 8Q16 6 18 8L21 13L14 25ZM17 25L23 15L29 25Z"/><circle cx="25" cy="8" r="2.3" fill="white"/></svg>岩见<small>ClimbingBoard</small></div><button aria-label="使用帮助" data-act="help" class="circle">${ico('help',20)}</button>`;
  $('#nav').innerHTML=[['home','scan','找板'],['routes','wall','线路'],['gyms','pin','岩馆'],['log','book','训练']].map(([k,i,t])=>`<button data-act="tab" data-arg="${k}" ${tab===k?'aria-current="page"':''}><i>${ico(i,21)}</i>${t}</button>`).join('');
  $('#main').innerHTML=tab==='home'?home():tab==='gyms'?gymPage():tab==='routes'?Routes.view():window.Logbook.render();
}
function home(){
  const busy=scanState==='started', count=Object.keys(devices).length;
  return `<section class="panel ${busy?'scan':''}">${wall('kilter',true)}
  <div class="caption"><div class="label">${demo?'模拟体验  /  DEMO':'BLUETOOTH  LE'}</div><h1>${busy?'正在找板…':count?'发现 '+count+' 块板':'这是哪块板？'}</h1><p>${busy?'正在识别附近的灯控盒':demo?'用模拟信号体验选板流程':'站到墙边，识别附近的<br>训练板和灯控盒。'}</p></div>
  ${button(busy?'stop':'scan',ico(busy?'x':'bluetooth')+(busy?'停止扫描':demo?'模拟扫描':count?'重新扫描':'扫描附近的板'),'cta')}${busy?'<div class="tick"></div>':''}</section>
  <div id="results">${results()}</div>
  ${saved.length?`<div class="bar"><h2>常用训练板</h2>${button('manage','管理','text')}</div><div class="list">${saved.slice(0,3).map((p,i)=>profileRow(p,i)).join('')}</div>`:''}
  <div class="bar"><h2>看岩点选板</h2>${button('guide','辨认技巧'+ico('arrow',15),'text')}</div>
  <div class="list">${brands.map(b=>listRow('brand',b,icons[b],names[b],hints[b])).join('')}</div>
  <div class="spread gap">${button('tab',ico('pin',17)+'按岩馆找板','text','gyms')}${native?button('demo',demo?'退出模拟':'体验模拟扫描','text'):button('help','安卓使用说明','text')}</div>${button("spray","拍照创建自己的岩墙","minor")}`;
}
function profileRow(p,i,a='saved'){
  const l=layoutBy(p.layout);
  return listRow(a,i,icons[p.brand],p.name||names[p.brand],l.title+' · '+p.angle+'°'+(p.demo?' · 模拟':p.device?(p.auto?' · 可自动连':' · 已关联'):''));
}
// A model advertised by the controller narrows the possibilities but does not
// prove the hold sets on the actual wall. Never use a protocol number as a model.
function boardHints(d){
  return d&&Array.isArray(d.layouts)?[...new Set(d.layouts.filter(k=>layoutBy(k)?.brand===d.brand))]:[];
}
function acceptsLayout(d,id){
  const ids=boardHints(d);
  return !ids.length||ids.includes(id);
}
function sameController(d){
  return saved.find(p=>p.device===d.id&&p.brand===d.brand&&Boolean(p.demo)===demo&&(!p.serial||p.serial===d.serial));
}
function findSaved(d){
  const p=sameController(d);
  return p&&acceptsLayout(d,p.layout)?p:null;
}
function modelHint(d){
  if(!d||d.brand==='aurora')return null;
  const ids=boardHints(d),savedWall=findSaved(d);
  if(savedWall)return {layout:savedWall.layout,known:true,source:'上次确认的墙面',note:'请核对今天的实际角度。'};
  if(sameController(d))return {conflict:true,source:'与已保存的墙面不一致',note:'自动连接已暂停，请核对控制盒和墙面后重新保存。'};
  if(ids.length===1)return {layout:ids[0],source:'蓝牙名称匹配',note:'请对照实物确认尺寸和岩点组。'};
  // A serial can be reused. A different Bluetooth address is never eligible
  // for auto-connect and does not inherit a previous angle or auto setting.
  if(d.serial){
    const candidate=saved.filter(p=>p.device&&p.brand===d.brand&&!!p.demo===demo&&p.serial===d.serial&&acceptsLayout(d,p.layout));
    if(candidate.length===1)return {layout:candidate[0].layout,source:'同品牌、同编号的历史记录',note:'设备标识已改变，仅供参考。请核对后重新记住这块板。'};
  }
  if(ids.length){
    const group=ids.every(k=>k.startsWith('mm'))?'MoonBoard Mini':ids.every(k=>k.startsWith('tm'))?'TB2 Mirror':
      ids.every(k=>k.startsWith('ts'))?'TB2 Spray':d.brand==='tension'&&ids.every(k=>k!=='t1')?'Tension TB2':
      d.brand==='kilter'&&ids.every(k=>k!=='kh')?'Kilter Original':'蓝牙名称';
    return {source:group+' · '+ids.length+' 种匹配布局',note:'只显示匹配的款式，请核对现场岩点。'};
  }
  return {source:'灯控未标明款式',note:'按实物选择一次，记住后下次自动识别。'};
}
const clues={
 ko:'宽约 3.66 m · 正方形主板',k16:'宽约 4.88 m · 加宽',k8:'宽约 2.44 m · 窄版',
 k14:'宽约 3.66 m · 加高',kh:'宽约 3.05 m · Full Ride',
 t1:'全木点 · 左右对称',tm:'对称 · 宽约 3.66 m',tm8:'对称 · 宽约 2.44 m',
 tm16:'对称 · 宽约 4.88 m',ts:'不对称 · 宽约 3.66 m',ts16:'不对称 · 宽约 4.88 m',
 m16:'黄黑白 · 无木点',m17:'红点和木点',m19:'三组木点 · 无红点',m24:'蓝色和原木色',
 mm20:'矮板 · 没有蓝点',mm25:'矮板 · 有天蓝点'
};
function identifyBox(hint,options){
  if(!hint)return '';
  const title=hint.layout?hint.source+' · '+layoutBy(hint.layout).title:hint.source;
  const choices=options.map(l=>button('quickLayout','<b>'+esc(l.title)+'</b><small>'+clues[l.id]+'</small>','model-option',l.id)).join('');
  return `<div class="${hint.conflict?'hint':'note'}"><strong>${esc(title)}</strong><br>${esc(hint.note)}</div>
    ${!hint.layout?'<details class="model-guide" '+(options.length<=3?'open':'')+'><summary>看岩点和宽度选款式</summary><div>'+choices+'</div></details>':''}`;
}
function results(){
  let all=Object.values(devices).sort((a,b)=>Number(!!findSaved(b))-Number(!!findSaved(a))||b.rssi-a.rssi);
  if(!all.length){
    if(!scanMessage||scanState==='started')return '';
    const ctl=native&&!demo?button('settings','权限设置','text','app')+button('settings','蓝牙设置','text','bt')+(Board.api()<31?button('settings','定位设置','text','location'):''):'';
    return `<div class="hint gap">${esc(scanMessage)}${ctl?'<div class="row">'+ctl+'</div>':''}</div>`;
  }
  return `<div class="bar"><h2>${demo?'模拟设备':'附近的板'}</h2><small>${all.length>1?'请核对编号，信号仅供参考':'点击查看'}</small></div><div class="list">${all.map(d=>{
    const p=findSaved(d);
    let label=p?.name||names[d.brand];
    const hint=modelHint(d);
    const model=hint?.layout?layoutBy(hint.layout).title:hint?.source;
    const text=[p?.name?names[d.brand]:null,model,d.serial?'#'+d.serial:'本机标识 '+d.id.slice(-4),d.rssi+' dBm'].filter(Boolean).join(' · ');
    const state=link.id===d.id?link.state:'';
    const chip=state==='connected'?(demo?'模拟连接':'已连接'):state==='connecting'?'连接中':p?'已记住':'';
    return listRow('device',d.id,icons[d.brand]||ico('bluetooth'),label,text,chip?`<span class="pill">${chip}</span>`:ico('arrow',17));
  }).join('')}</div>${link.message?`<div class="note gap">${esc(link.message)}</div>`:''}`;
}
function gymPage(){
  return `<div class="spread"><h1>岩馆</h1>${button("directory","全球目录","compact")}</div><p class="gap">按馆名或区域查找。公开目录可能滞后，请对照实物。</p><div class="search">${ico('search',19)}<input id="gymQ" type="search" value="${esc(query)}" placeholder="搜馆名、商场或区名" aria-label="搜索岩馆"></div>
  <div class="chips gap">${['',...brands].map(b=>button('filter',({kilter:'Kilter',moon:'Moon',tension:'Tension'})[b]||'全部',filter===b?'on':'',b)).join('')}</div>
  <div id="gymRows" class="gap">${gymRows()}</div><div class="gap">${button('custom',ico('plus',18)+'保存自己的岩馆','minor')}</div>`;
}
function gymRows(){
  const test=(b,s)=>(!filter||filter===b)&&s.toLowerCase().includes(query.toLowerCase().trim());
  let rows=gyms.map((g,i)=>test(g.brand,g.name+g.area+names[g.brand])?listRow('gym',i,icons[g.brand],g.name,g.area+' · '+names[g.brand]):'').join('');
  let mine=saved.map((p,i)=>test(p.brand,p.name+names[p.brand])?profileRow(p,i):'').join('');
  return (mine?`<div class="bar"><h2>我保存的</h2></div><div class="list">${mine}</div>`:'')+(rows?`<div class="bar"><h2>公开目录</h2></div><div class="list">${rows}</div>`:mine?'':'<div class="empty card">没有匹配的岩馆<p>可以自己添加一块板。</p></div>');
}
function selectBrand(d){
  sheet('选择训练板',`<div class="list">${brands.filter(b=>!d||b!=='moon').map(b=>listRow(d?'matchBrand':'brand',b,icons[b],names[b],hints[b])).join('')}</div>${d?'<p class="gap">检测到共用的 Aurora 控制盒，不能凭它判断品牌。请先检查墙上标识。此类设备不会自动连接。</p>':''}`);
}
function editBoard(brand,opts={}){
  const d=opts.device, g=opts.gym,hint=modelHint(d),p=opts.profile||null;
  const def=p?.layout||g?.layout||hint?.layout||'';
  const match=layouts.filter(l=>l.brand===brand&&acceptsLayout(d,l.id));
  draft={brand,device:d||null,gym:g||null,profile:p,def};
  let canLink=d?d.brand!=='aurora':!!p?.device&&!p?.ambiguous;
  const candidates=[...saved.filter(x=>!x.device&&x.brand===brand),...gyms.filter(x=>x.brand===brand)].filter(x=>!x.layout||acceptsLayout(d,x.layout));
  draft.choices=candidates;
  let src=g?`<div class="note"><strong>${esc(g.name)}</strong>${esc(g.note)}<br>${gyms.includes(g)?button('source','查看资料'+ico('external',14),'text',gyms.indexOf(g)):''}</div>`:'';
  sheet(names[brand],`<div class="stack">${src}
    ${d?`<div class="card"><div class="spread"><strong>${esc(d.name||'Aurora')}</strong><span class="pill">${demo?'模拟':d.rssi+' dBm'}</span></div><div id="linkInfo" class="gap">${linkInfo(d)}</div></div>`:''}
    ${identifyBox(hint,match)}
    ${d&&candidates.length?`<label>用岩馆资料预填<select id="matchGym"><option value="">选填，请现场核对</option>${candidates.map((x,i)=>`<option value="${i}">${esc(x.name||layoutBy(x.layout)?.title||names[brand])}</option>`).join('')}</select></label><small id="placeNote"></small>`:''}
    <label>墙面布局<select id="layout"><option value="">按岩点和尺寸选择</option>${match.map(l=>`<option value="${l.id}" ${def===l.id?'selected':''}>${l.title}</option>`).join('')}</select></label>
    <p id="layoutHint"></p>
    <div class="row"><label>墙面角度<select id="angle"></select></label>
    <label>岩馆或昵称<input id="alias" maxlength="32" placeholder="选填，例如左侧板" value="${esc(p?.name||g?.name||'')}"></label></div>
    ${native&&!demo?'<div class="note" id="meter"></div>':''}
    ${canLink?`<label class="row card"><input type="checkbox" id="auto" ${p?.auto?'checked':''}><span>启动时找板，仅有这一块时自动连接<small>保存后生效。只在前台验证接口，不会点灯。</small></span></label>`:''}
    <div class="row">${button('remember',p?'保存修改':'记住这块板')+button('routes','进入线路库'+ico('arrow',16),'btn')}</div>
    <small>进入后可以筛选社区线路、编辑岩点和点灯。请先确认实际墙面布局。</small>
    ${p?button('forgetAsk',ico('trash',17)+'移除这块板','danger',p.key):''}
  </div>`,'board');
  syncLayout(p?.angle);
}
let measuring=false, proposal=null;
function cancelMeter(){
  if(measuring&&native)Board.cancelMeasure();
  measuring=false;proposal=null;
}
function meterUI(text=''){
  const el=$('#meter');if(!el)return;
  const l=layoutBy($('#layout').value);
  el.hidden=!l||l.angles.length<2;
  el.innerHTML=esc(text||'手机背面贴平与墙面平行的平整处，避开岩点和镜头凸起，静止 1 秒。竖直为 0°。')+
    '<div class="row">'+button(measuring?'cancelMeter':'measure',measuring?'取消测量':'手机测角','text')+
    (proposal!==null?button('applyAngle','采用 '+proposal+'°','text'):'')+'</div>';
}
function nearestAngle(n,angles){
  if(!Number.isFinite(n)||!angles.length)return null;
  const sorted=angles.slice().sort((a,b)=>Math.abs(a-n)-Math.abs(b-n));
  return Math.abs(n-sorted[0])<=2.4?sorted[0]:null;
}
window.measurement=raw=>{
  if(!measuring||modal!=='board')return;
  measuring=false;
  const e=JSON.parse(raw),l=layoutBy($('#layout').value);
  if(!l)return;
  if(e.error)return meterUI(e.error);
  proposal=nearestAngle(e.angle,l.angles);
  meterUI('测得约 '+e.angle+'°。'+(proposal===null?'与可选角度差异较大，请核对墙面读数。':'请核对后采用相近角度。'));
};
window.meterCancelled=()=>{if(measuring){cancelMeter();meterUI();}};
function syncLayout(angle){
  cancelMeter();meterUI();
  const l=layoutBy($('#layout').value);
  $('#layoutHint').textContent=l?l.note+' 角度以墙上读数为准。':'如果没有合适的尺寸，请勿使用其他布局点灯。';
  $('#angle').innerHTML=l?l.angles.map(x=>`<option value="${x}" ${x===(angle??40)?'selected':''}>${x}°</option>`).join(''):'<option value="">待确认</option>';
  $('#angle').disabled=!l||l.angles.length===1;
}
function useBoard(save){
  const l=layoutBy($('#layout').value),angle=Number($('#angle').value);
  if(!l||!l.angles.includes(angle)||l.brand!==draft.brand){toast('请先核对墙面布局');$('#layout').focus();return;}
  const {profile:p,device:d,brand}=draft;
  if(!acceptsLayout(d,l.id))return toast('这款墙面与蓝牙提示不一致，请重新选板');
  const obj={brand,angle,layout:l.id,name:$('#alias').value.trim().slice(0,32),device:d?.id||p?.device||'',serial:d?.serial||p?.serial||'',ambiguous:d?d.brand==='aurora':!!p?.ambiguous,demo:d?demo:!!p?.demo,auto:$('#auto')?$('#auto').checked:!!p?.auto,key:p?.key||String(Date.now())};
  selected=obj;
  if(!save){Routes.enter(obj);return;}
  const same=x=>x.key===obj.key||(obj.device?x.device===obj.device&&Boolean(x.demo)===Boolean(obj.demo):!x.device&&x.name===obj.name&&x.layout===obj.layout);
  if(!storeProfiles([obj,...saved.filter(x=>!same(x))]))return;
  closeSheet();render();toast('已保存到常用训练板');
}
function linkInfo(d){
  const cur=link.id===d.id?link:null, busy=cur&&['connecting','connected'].includes(cur.state);
  return `<p aria-live="polite">${esc(cur?.message||'先连接设备。只有在线路详情确认点灯后才会发送线路。')}</p>${button(busy?'release':'connect',busy?'断开连接':demo?'模拟连接':'连接并检查灯控','minor gap',d.id)}`;
}
function updateLink(){
  const area=$('#linkInfo');
  if(area&&draft?.device)area.innerHTML=linkInfo(draft.device);
  if(tab==='home'&&$('#results'))$('#results').innerHTML=results();
}
function cancelTimers(){testTimers.forEach(clearTimeout);testTimers=[];}
function stop(){
  canAuto=false;
  if(scanState==='started'||scanState==='requesting'){
    scanState='finished';scanMessage=Object.keys(devices).length?'':'已停止扫描';
    if(demo)cancelTimers();else Board.stop();
  }
}
function release(){
  if(window.Routes)Routes.detach();
  if(!demo)Board.release();else cancelTimers();
  if(link.id)link={id:link.id,state:'released',message:demo?'模拟连接已结束':'已断开蓝牙连接'};
  updateLink();
}
function stopAll(){stop();release();if(tab==='home')render();}
function chooseDevice(id){
  const d=devices[id];
  if(!d)return;
  stop();render();draft={device:d};
  if(d.brand==='aurora')return selectBrand(d);
  editBoard(d.brand,{device:d,profile:findSaved(d)});
}
function connect(id){
  if(!devices[id])return toast('请重新扫描');
  stop();
  if(!demo)Board.connect(id);
  else {
    cancelTimers();
    handleEvent({type:'link',state:'connecting',id,message:'正在模拟连接…'});
    testTimers.push(setTimeout(()=>handleEvent({type:'link',state:'connected',id,message:'模拟连接成功，未操作真实设备。'}),450));
    testTimers.push(setTimeout(()=>handleEvent({type:'link',state:'released',id,message:'模拟连接已释放'}),20500));
  }
}
function scan(){
  stopAll();devices={};scanState='requesting';scanMessage='';link={};canAuto=true;
  render();
  if(native&&!demo)return Board.scan();
  handleEvent({type:'scan',state:'started'});
  [['kilter','751737',-47,'Kilter Board#751737@3'],['tension','480221',-61,'Tension Board 2 Mirror#480221@3',['tm','tm8','tm16']],['moon','',-68,'MoonBoard Mini 2025',['mm25']]].forEach(([brand,serial,rssi,name,layouts],i)=>{
    testTimers.push(setTimeout(()=>handleEvent({type:'device',id:'demo'+(1001+i),brand,serial,rssi,name,layouts}),270+420*i));
  });
  testTimers.push(setTimeout(()=>handleEvent({type:'scan',state:'finished',complete:true,message:'扫描完成'}),1650));
}
function autoCandidate(list,allowed){
  if(!allowed||list.length!==1||list[0].brand==='aurora')return '';
  const p=findSaved(list[0]);
  if(!p?.auto||p.ambiguous)return '';
  return list[0].id;
}
function handleEvent(e){
  if(e.type==='deviceConflict'){
    delete devices[e.id];canAuto=false;
    if(tab==='home')render();
    if(tab==='routes')Routes.onRadio(e);
    return;
  }
  if(e.type==='light')return Routes.onRadio(e);
  if(e.type==='device'){
    if(scanState!=='started'||!e.id||!Object.hasOwnProperty.call(names,e.brand))return;
    devices[e.id]=e;if(tab==='home'&&$('#results'))$('#results').innerHTML=results();
  }else if(e.type==='scan'){
    if(e.state==='started'&&scanState!=='requesting'){if(native&&!demo)Board.stop();return;}
    if(e.state==='finished'&&scanState!=='started')return;
    scanState=e.state;scanMessage=e.message||'';
    if(e.state==='error'){canAuto=false;devices={};}
    if(tab==='home')render();
    if(e.state==='finished'){
      const id=autoCandidate(Object.values(devices),canAuto&&tab==='home'&&!modal&&e.complete===true&&!document.hidden);
      canAuto=false;
      if(id){chooseDevice(id);connect(id);}
    }
  }else if(e.type==='link'&&devices[e.id]){
    link=e;updateLink();
  }
  if(tab==='routes')Routes.onRadio(e);
}
let didStart=false;
window.coldStart=()=>{
  if(didStart)return;
  didStart=true;
  if(native&&!demo&&tab==='home'&&!modal&&!scanState&&saved.some(p=>p.auto&&p.device&&!p.demo&&!p.ambiguous)){
    scan();
  }
};
window.boardEvent=text=>{if(!demo)handleEvent(JSON.parse(text));};
window.paused=()=>{canAuto=false;stopAll();if(tab==='routes')Routes.onRadio({type:'paused'});};
window.goBack=()=>{
  if(window.Spray?.back())return true;
  if(modal){closeSheet();return true;}
  if(tab==='routes'&&Routes.back())return true;
  if(tab!=='home'){goto('home');return true;}
  if(scanState==='started'){stop();render();return true;}
  return false;
};
function goto(t){
  if(tab==='routes'&&t!=='routes'&&Routes.holdNavigation(t))return;
  if(t==='routes')return Routes.resume();
  stop();closeSheet();tab=t;render();window.scrollTo(0,0);
}
window.sharedClimb=text=>{goto('log');window.Logbook.share(text);};
function help(){
  sheet('在岩馆怎么用',`<div class="stack">
    <div class="note">${native?'前台扫描 8 秒。'+(Board.api()<31?'此版本安卓要求定位权限和定位开关。':'扫描需要附近设备权限。'):'当前是离线预览，模拟设备仅展示操作流程。安卓安装包支持实际蓝牙扫描。'}</div>
    <h3>01　找到灯控盒</h3><p>靠近通电的板，点扫描。多块板时核对编号，信号强弱只用于排序。搜不到时可根据岩点辨认，或按馆名查找。</p>
    <h3>02　记住眼前这块板</h3><p>已记住的灯控会恢复款式和上次角度。新灯控若在蓝牙名称里标明版本或尺寸，会自动预选或缩小范围。只有品牌和编号时，请按实物确认一次。在该页勾选自动连接再保存。下次从图标冷启动时自动扫描，只有这一块已确认的设备在列表中时才会连接。设备地址变化后需要重新关联。打开常用板可以关闭自动连接。</p>
    <h3>03　离线选线</h3><p>${native?'安卓完整版内置三种板的 11 个线路包。第一次选墙面时自动解压，之后可离线搜索线路名或定线员，按难度和角度筛选。点「在线更新」可更新当前墙面或一键检查全部线路包。':'网页预览提供 55 条 40° 示例线路。安卓完整版内置 11 个线路包，可离线选线、联网检查更新。'}</p>
    <h3>04　点灯</h3><p>打开线路，选中同一品牌的灯控设备，核对布局和角度，确认墙上无人后再点灯。切换线路和重连不会自动换灯。闲置两分钟或退到后台时断开连接。</p>
    <h3>05　自定义与训练</h3><p>可直接点岩点定线，也可把社区线路复制成自己的版本。先选角色，再点岩点。保存的线路、收藏、设备和训练记录仅存本机，卸载后清除。</p>
    <h3>06　一起练</h3><p>线路库 → 多人。房主和队友连同一个可信 Wi-Fi 或热点。队友用系统相机扫码，房主同意后即可一起排队。房主退到后台时房间结束。</p><h3>07　筛选与训练</h3><p>点「岩点筛选」指定必含、避开的点或框选范围。打开线路加入待爬后，在训练页按队列开始计划。只有主动开启锁屏切线才会申请通知权限。</p><small>岩见 0.4.2　·　独立工具。Climb data from Boardsesh。板型及蓝牙协议参考 Boardsesh，遵循 Apache 2.0，版权和变更说明随应用附带。</small></div>`);
}
window.trainingFile=json=>{const file=JSON.parse(json);window.Training.onFile(file.text,file.name);};
window.wallPhoto=data=>window.Spray.onPhoto(data);
function action(a,v){
  if(a.startsWith('beta-'))return window.Beta.action(a,v);
  if(a.startsWith('r-'))return Routes.action(a.slice(2),v);
  if(a.startsWith('log-'))return window.Logbook.action(a,v);
  switch(a){
    case 'spray':stopAll();return window.Spray?.open();
    case 'directory':return window.GymDirectory?.open();
    case 'tab':return goto(v);
    case 'close':return closeSheet();
    case 'help':stop();render();return help();
    case 'guide':stop();render();return sheet('看哪里最好认',`<div class="stack">${brands.map((b,i)=>`<div class="card"><div class="row">${icons[b]}<h3>${names[b]}</h3></div><p class="gap">${['亮灯时看岩点本身，周围常有一圈透光边。再看宽度和底部踢脚板，确认是 Original 还是 Homewall。','一代以木点为主。二代混合木点和树脂点，左右对称选 Mirror，非对称选 Spray。','先看边缘的字母与数字。标准板常为 A 至 K、1 至 18。黄黑白、红点、木点和蓝点组合可辅助判断年份。'][i]}</p>${button('brand','查看布局'+ico('arrow',15),'text',b)}</div>`).join('')}<small>图案仅用于区分品牌，最终以墙边的标牌或场馆说明为准。</small></div>`);
    case 'scan':return scan();
    case 'stop':stop();return render();
    case 'demo':stopAll();demo=!demo;devices={};link={};scanState=scanMessage='';render();if(demo)scan();return;
    case 'measure':proposal=null;measuring=true;meterUI('请保持手机静止，等待测量完成…');return Board.measure();
    case 'cancelMeter':cancelMeter();return meterUI();
    case 'applyAngle':if(proposal!==null){$('#angle').value=String(proposal);proposal=null;meterUI('已填入 '+$('#angle').value+'°。实际角度以现场为准。');}return;
    case 'settings':return Board.settings(v);
    case 'device':return chooseDevice(v);
    case 'connect':return connect(v);
    case 'release':return release();
    case 'brand':stop();render();return editBoard(v);
    case 'matchBrand':return editBoard(v,{device:draft.device});
    case 'custom':return selectBrand();
    case 'quickLayout':{
      if(modal!=='board'||!draft||!acceptsLayout(draft.device,v)||layoutBy(v)?.brand!==draft.brand)return;
      $('#layout').value=v;
      syncLayout(Number($('#angle').value||40));
      const guide=$('.model-guide');if(guide)guide.open=false;
      return;
    }
    case 'remember':return useBoard(true);
    case 'routes':return useBoard(false);

    case 'filter':filter=v;return render();
    case 'gym':return editBoard(gyms[v].brand,{gym:gyms[v]});
    case 'source':return openUrl(gyms[v].source);
    case 'manage':return sheet('管理常用训练板','<div class="list">'+saved.map((p,i)=>profileRow(p,i)).join('')+'</div>');
    case 'saved':{
      stop();render();
      const p=saved[v],d=devices[p.device];
      return editBoard(p.brand,{profile:p,device:d&&findSaved(d)===p?d:null});
    }
    case 'forgetAsk':return sheet('移除这块板？',`<div class="stack"><p>将忘记这块板的布局和蓝牙关联，保留训练记录。</p>${button('forget','确定移除','danger',v)+button('close','取消')}</div>`);
    case 'forget':if(storeProfiles(saved.filter(p=>p.key!==v))){if(selected?.key===v)selected=null;stopAll();closeSheet();render();toast('已移除');}return;
  }
}
document.addEventListener('click',e=>{
  if(e.target===$('#overlay')){closeSheet();return;}
  const b=e.target.closest('[data-act]');if(b&&!b.disabled)action(b.dataset.act,b.dataset.arg||'');
});
document.addEventListener('input',e=>{if(e.target.id==='gymQ'){query=e.target.value;$('#gymRows').innerHTML=gymRows();}});
document.addEventListener('change',e=>{
  if(e.target.id==='layout')syncLayout(Number($('#angle').value||40));
  if(e.target.id==='matchGym'){
    const chosen=draft.choices[e.target.value];
    $('#layout').value=chosen?.layout||draft.def||'';
    if(chosen&&!chosen.layout)$('#layout').value='';
    $('#alias').value=chosen?.name||draft.profile?.name||'';
    $('#placeNote').textContent=chosen?.note||'';
    syncLayout(chosen?.angle??draft.profile?.angle);
  }
});
document.addEventListener('keydown',e=>{if(e.key==='Escape')window.goBack();});
window.addEventListener('DOMContentLoaded',render);
