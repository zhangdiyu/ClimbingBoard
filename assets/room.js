/* LAN room. Only the host has access to Board and the local route catalogue. */
(function () {
'use strict';

// Fixed-size QR version 3, byte mode, level L with mask 0. One 55-byte
// data block and 15 error-correction bytes fit our local IPv4 invitation.
function qr(text) {
  if (text.length > 53 || /[^\x20-\x7e]/.test(text)) throw Error('Unexpected invitation');
  const stream = [];
  function emit(n, bits) { for (let i = bits-1; i >= 0; i--) stream.push((n >> i) & 1); }
  emit(4,4);
  emit(text.length,8);
  for (const c of text) emit(c.charCodeAt(0),8);
  emit(0,4);
  for (let i=0; stream.length < 55*8; i++) emit(i%2 ? 17 : 236,8);

  // Polynomial arithmetic over GF(256) for QR Reed-Solomon parity.
  function product(a,b) {
    let n=0;
    while (b) {
      if (b & 1) n ^= a;
      a = (a << 1) ^ (a & 128 ? 0x11d : 0);
      b >>= 1;
    }
    return n;
  }
  const generator=[1], parity=Array(15).fill(0);
  for (let i=0,power=1; i<15; i++,power=product(power,2)) {
    generator.push(0);
    for (let j=i+1; j>0; j--) generator[j] ^= product(generator[j-1], power);
  }
  for (let offset=0; offset<440; offset+=8) {
    const data = stream.slice(offset,offset+8).reduce((v,b)=>v*2+b,0);
    const first = parity.shift() ^ data;
    parity.push(0);
    for (let i=0; i<15; i++) parity[i] ^= product(generator[i+1],first);
  }
  parity.forEach(value=>emit(value,8));

  const m=Array.from({length:29},()=>Array(29));
  function square(x,y,r) {
    for(let i=-r;i<=r;i++) for(let j=-r;j<=r;j++) {
      const d=Math.max(Math.abs(i),Math.abs(j));
      if(x+i>=0 && x+i<29 && y+j>=0 && y+j<29)
        m[y+j][x+i]=r===4 ? d!==2 && d!==4 : d!==1;
    }
  }
  square(3,3,4); square(25,3,4); square(3,25,4); square(22,22,2);
  for(let i=8;i<=20;i++) m[i][6]=m[6][i]=i%2===0;
  for(let i=0;i<15;i++) {
    const dark=!!(0x77c4 & (1<<i));
    if (i<=7) m[i<6?i:i+1][8]=m[8][28-i]=dark;
    else m[8][i===8?7:14-i]=m[14+i][8]=dark;
  }
  m[21][8]=true;
  let up=true,pos=0;
  for(let right=28;right>0;right-=2){
    if(right===6) right--;
    for(let i=0;i<29;i++){
      const y=up?28-i:i;
      for (const x of [right,right-1]) {
        if(m[y][x]==null) m[y][x]=!!stream[pos++] !== ((x+y)%2===0);
      }
    }
    up=!up;
  }
  let d='';
  m.forEach((row,y)=>row.forEach((on,x)=>{if(on)d+=`M${x} ${y}h1v1h-1z`;}));
  return `<svg role="img" aria-label="扫码加入本地房间" style="width:min(222px,100%);margin:auto;background:white" viewBox="-4 -4 37 37" shape-rendering="crispEdges"><path d="${d}" fill="#000"/></svg>`;
}

// Self-contained client sent to the guest's system browser. Route names and
// grades are rendered as text. An index always refers to the revision shown.
function guest() {
  const byId=id=>document.getElementById(id);
  const messages={busy:'操作太快，请稍后再试',pin:'房间码不正确',name:'昵称仅限文字、数字、空格、点、短横线和下划线',full:'房间已满，请联系房主',wait:'请等待房主同意'};
  let ticket='',guestNumber='',data=null,polling=false,submitting=false;
  let lastSeen=0,lastConflict='',noticeUntil=0;
  const status=text=>{byId('status').textContent=text;};
  if(/^#\d{8}$/.test(location.hash)) {
    byId('code').value=location.hash.slice(1);
    history.replaceState(null,'',location.pathname);
  }
  async function send(parts) {
    const controller = new AbortController();
    const timer=setTimeout(()=>controller.abort(),6000);
    try {
      const response=await fetch('/',{method:'POST',headers:{'X-Board-Room':'1'},body:parts.join('|'),signal:controller.signal});
      if(!response.ok) throw Error('Connection refused');
      return await response.text();
    } finally {clearTimeout(timer);}
  }
  function leave(message) {
    ticket='';data=null;lastConflict='';noticeUntil=0;
    byId('join').hidden=false;
    byId('leave').hidden=byId('contents').hidden=true;
    byId('queue').textContent=byId('choices').textContent='';
    byId('search').value='';
    byId('title').textContent='加入训练房间';
    status(message);
  }
  function renderList(id) {
    const group=byId(id),queue=id==='queue';
    const q=byId('search').value.trim().toLowerCase();
    group.textContent='';
    const rev=data.rev;
    data[id].forEach((item,i)=>{
      const label=(queue?(i+1)+'.  ':'')+item.name+' · '+item.grade;
      if (!queue && !label.toLowerCase().includes(q)) return;
      const row=document.createElement('div'),name=document.createElement('strong');
      row.className='item';name.textContent=label;row.append(name);
      const controls=document.createElement('div');
      row.append(controls);
      function action(op,text,disabled=false){
        const button=document.createElement('button');
        button.type='button';button.disabled=disabled;button.textContent=text;
        button.onclick=()=>submit(rev,op,i);
        controls.append(button);
      }
      if(queue) {
        action('view','推荐给房主');
        action('up','上移',i===0);
        action('down','下移',i===data.queue.length-1);
        action('remove','移出');
      } else action('add','加入队列');
      group.append(row);
    });
    if(!group.childElementCount)group.textContent=queue?'队列为空，试着加条线路吧':q?'没有匹配的线路':'请房主在岩见中浏览更多线路';
  }
  async function poll(){
    if(!ticket || polling)return;
    const active=ticket;
    polling=true;
    try {
      const result=await send(['poll',ticket]);
      if(ticket!==active)return;
      if(result==='ended')return leave('已离开房间，重新加入需房主同意');
      if(messages[result]){
        if(result==='wait')lastSeen=Date.now();
        return status('访客 #'+guestNumber+' · '+messages[result]);
      }
      const next=JSON.parse(result);
      lastSeen=Date.now();
      const conflict=next.conflicts?.[guestNumber];
      if(conflict && conflict!==lastConflict){
        lastConflict=conflict;
        noticeUntil=lastSeen+6500;
      }
      status('访客 #'+guestNumber+' · '+(lastSeen<noticeUntil?'队列已变化，上次操作未生效，请重新选择':'已连接，点灯由房主操作'));
      byId('contents').hidden=false;
      if(!data || next.rev!==data.rev){
        data=next;
        byId('title').textContent=data.title;
        renderList('queue');renderList('choices');
      }
    }catch(_){
      if(ticket!==active)return;
      byId('contents').hidden=true;
      if(Date.now()-lastSeen>=90000)return leave('房间已关闭或连接已超时，请重新扫码');
      status('连接中断，正在重试。请检查网络并请房主保持应用在前台。');
    }
    finally {polling=false;}
  }
  async function submit(rev,op,i) {
    if(!ticket || submitting || byId('contents').hidden)return;
    noticeUntil=0;
    submitting=true;
    const active=ticket;
    try {
      const result=await send(['do',ticket,rev,op,i]);
      if(ticket!==active)return;
      if(result==='ended')return leave('已离开房间');
      status(result==='sent'?(op==='view'?'已发给房主，请等待确认':'请求已发送，请以更新后的队列为准'):messages[result]||'请刷新重试');
      setTimeout(poll,500);
    }catch(_){if(ticket===active)status('发送失败，请检查网络');}
    finally{submitting=false;}
  }
  byId('search').oninput=()=>{if(data) renderList('choices');};
  byId('leave').onclick=()=>{
    send(['leave',ticket]).catch(()=>{});
    leave('已离开房间');
  };
  byId('join').onsubmit=async e=>{
    e.preventDefault();
    if(ticket||byId('enter').disabled)return;
    byId('enter').disabled=true;
    try{
      const result=await send(['join',byId('code').value.trim(),byId('name').value.trim()]);
      if(!result.startsWith('ok|'))return status(messages[result]||'请检查房间码和昵称');
      [,ticket,guestNumber]=result.split('|');
      lastSeen=Date.now();
      byId('join').hidden=true;
      byId('leave').hidden=false;
      status('访客 #'+guestNumber+' · 请等待房主同意');
      poll();
    }catch(_){status('无法连接，请确认与房主在同一局域网');}
    finally{byId('enter').disabled=false;}
  };
  setInterval(poll,2500);
}

function clientPage() {
  return `<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>岩见 · 训练房间</title><style>
*{box-sizing:border-box}body{font:16px/1.5 system-ui,sans-serif;color:#172d26;background:#f6f7f2;max-width:540px;margin:auto;padding:22px}
header,.line,.item>div{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap}
header{font-weight:750;letter-spacing:1px;color:#3a604c;height:50px}
input,button{color:inherit;font:inherit;padding:10px 12px;border:0;border-radius:12px;min-height:44px}
input{width:100%;display:block;margin:6px 0 16px;border:1px solid #ced9cf;background:white}
button{cursor:pointer;font-size:14px;background:#e8eee4;font-weight:650}
button:disabled{opacity:.45}#enter,.line button{background:#d3fa6a}#enter{font-size:16px;width:100%;min-height:50px}
.item,form{background:white;border-radius:18px;border:1px solid #e1e6db;padding:16px;margin:10px 0}
strong{overflow-wrap:anywhere;min-width:0;flex:1}.item>div{justify-content:start}#queue strong{display:block;margin-bottom:10px}
h1{font-size:24px;margin:10px 0 0}h2{font-size:18px;margin:24px 0 6px}
p{font-size:14px;color:#476554}#status{margin:4px 0 18px}
</style><body><header>岩见 · 本地组队<button id="leave" hidden>离开房间</button></header>
<h1 id="title">加入训练房间</h1><p id="status" role="status">连接房主所在的 Wi-Fi 或热点</p>
<form id="join"><label>房间码<input required id="code" inputmode="numeric" pattern="[0-9]{8}" maxlength="8" autocomplete="off" placeholder="8 位数字"></label>
<label>昵称<input required id="name" maxlength="16" placeholder="例如 小岩" autocomplete="off"></label>
<button id="enter" type="submit">申请加入</button><p>加入后可查看和调整共享队列。仅在可信网络使用，房间内的信息以明文传输。</p></form>
<section id="contents" hidden><h2>待爬队列</h2><div id="queue"></div><h2>房主分享的候选线路</h2>
<input type="search" id="search" placeholder="按线路名或难度查找" aria-label="查找候选线路"><div id="choices"></div></section>
<script>(${guest.toString()})();<${'/script'}></body></html>`;
}

let pending=false, address='', code='', members=[], share=null, revision=0, preview=null, conflicts={};
const send=command=>window.Board.room(command);
const active=()=>!!address;
function publish(){
  // Send only numeric guest/revision pairs for rejected edits. Never include
  // member names, tickets or route IDs in conflict notifications.
  send('state:'+JSON.stringify({...share,rev:revision,conflicts},(key,value)=>key==='id'?undefined:value));
}
function sync() {
  if (!active()) return;
  const source=window.Routes.roomState()||{};
  function summarize(list,limit) {
    return (list||[]).slice(0,limit).map(r=>({
      id:String(r.id),name:String(r.name||'未命名').slice(0,80),grade:String(r.grade||'未定级').slice(0,24)
    }));
  }
  const next={title:String(source.title||'待爬队列').slice(0,90),queue:summarize(source.queue,120),choices:summarize(source.choices,120)};
  if (JSON.stringify(share)===JSON.stringify(next)) return;
  share=next;
  preview=null;
  // IDs, board configurations, holds, logs and all other fields stay on the host.
  revision++;
  publish();
  redraw();
}
const control=(action,title,type='minor')=>`<button class="${type}" type="button" data-room="${action}">${title}</button>`;
function body() {
  if (pending) return '<p>正在查找本机局域网地址…</p>'+control('stop','取消');
  if (!active()) return `<div class="card stack"><h3>一起选线，轮流攀爬</h3>
<p>连接同一个 Wi-Fi 或手机热点，伙伴用系统相机扫码，或在浏览器输入房间地址和房间码。每位访客都需你同意，最多 8 人。</p>
<p>访客能看到当前板型、角度、队列和候选线路的名称与难度，可增删、调整队列。只有你能手动确认点灯。</p></div>
<div class="hint">仅在可信局域网使用，信息明文传输。房主请保持岩见在前台，切至后台或满 3 小时房间会关闭。</div>
${window.Board && typeof window.Board.room==='function'?control('start','创建本地房间','cta'):'<p>请在 Android 版岩见中创建房间。</p>'}`;
  return `<div class="card stack" style="text-align:center">
<strong>${esc(share?.title)} · 待爬 ${share?.queue.length||0} 条</strong>
${qr(address+'#'+code)}
<div><small>伙伴用系统相机扫码，或用浏览器打开</small>
<strong style="user-select:text;overflow-wrap:anywhere">${esc(address)}</strong>
房间码 <b style="letter-spacing:2px">${esc(code)}</b></div></div>
${preview?`<div class="card stack"><strong>${esc(preview.name)} 推荐了「${esc(preview.item.name)}」</strong>
<div class="row" style="gap:8px">${control('dismiss','忽略')}${control('preview','查看线路','btn')}</div></div>`:''}
<div><h3>房间成员 · ${members.length}/8</h3>
${members.map(g=>`<div class="spread"><span class="grow">#${g.id} ${esc(g.name)}<small>${g.ok?'可编辑队列':'申请加入，请当面核对编号'}</small></span>
${g.ok?'':control('allow:'+g.id,'同意','text')}${control('kick:'+g.id,g.ok?'移出':'拒绝','text')}</div>`).join('')||'<p>等待伙伴加入…</p>'}</div>
<p>保持岩见在前台。访客断开 90 秒后自动离开。若连接失败，请检查网络是否禁止设备互访，或改用手机热点。</p>
${control('stop','结束房间','danger')}`;
}
function redraw() {
  const content=document.getElementById('roomContent');
  if (content) content.innerHTML=body();
}
function open() {
  sync();
  sheet('本地组队',`<div class="stack" id="roomContent">${body()}</div>`,'room');
}
window.roomEvent=function(message) {
  const [type,...fields]=String(message).split('|');
  if (type==='closed') {
    pending=false;address=code='';members=[];preview=share=null;conflicts={};
    redraw();
    toast(fields[0]||'本地房间已关闭');
  } else if (type==='started') {
    if(!pending)return;
    pending=false;
    [address,code]=fields;
    sync();
  } else if (active() && type==='members') {
    const previous=members;
    members=fields.map(text=>{
      const [id,state,name]=text.split(':');
      return {id,ok:state==='ok',name};
    }).filter(g=>/^\d+$/.test(g.id));
    for(const id of Object.keys(conflicts))if(!members.some(g=>g.id===id))delete conflicts[id];
    const newGuest=members.find(g=>!previous.some(old=>old.id===g.id));
    if(newGuest)toast(newGuest.name+' 申请加入，请在本地组队中确认');
    if(preview && !members.some(g=>g.id===preview.id && g.ok))preview=null;
    redraw();
  } else if (active() && type==='action') {
    const [id,rev,op,index]=fields;
    const guest=members.find(g=>g.id===id && g.ok);
    if(!guest || !/^(add|remove|up|down|view)$/.test(op) || !/^\d+$/.test(index))return;
    sync();
    if(String(revision)!==rev){
      conflicts[id]=rev;
      publish();
      return;
    }
    const item=(op==='add'?share.choices:share.queue)[Number(index)];
    if(!item)return;
    if(op==='view') {
      preview={id,name:guest.name,item};
      redraw();
      toast(guest.name+' 推荐了「'+item.name+'」，在本地组队中查看');
    } else if(window.Routes.roomAction(op,item.id)) {
      sync();
      toast(guest.name+' 已调整队列');
    }
  }
};
document.addEventListener('click',event=>{
  const button=event.target.closest('[data-room]');
  if(!button || button.disabled)return;
  const command=button.dataset.room;
  if(command==='start' && !pending && !active()){
    pending=true;
    redraw();
    send('start:'+clientPage());
  } else if (command==='stop' || /^(kick|allow):\d+$/.test(command)) {
    send(command);
  } else if(command==='dismiss'){
    preview=null;
    redraw();
  } else if(command==='preview' && preview) {
    sync();
    if(!preview)return;
    const {item}=preview;
    preview=null;
    closeSheet();
    if(!window.Routes.roomAction('view',item.id))toast('队列已变更，请重新查看');
  }
});
window.Room={open,sync,active};
})();

