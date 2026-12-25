/* Personal photo walls live in IndexedDB. A photo point has no device or LED address. */
(function () {
'use strict';
const roles = {start:['起点','S'], hand:['手点','H'], foot:['脚点','F'], finish:['终点','E']};
const hasRole = role=>Object.prototype.hasOwnProperty.call(roles,role);
const uid = () => Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
const MAX_POINTS = 150;
const MAX_UNDO = 40;
function position(rect, cx, cy) {
  const x=(cx-rect.left)/rect.width, y=(cy-rect.top)/rect.height;
  return x>=0 && x<=1 && y>=0 && y<=1 ? {x,y} : null;
}
function mark(points, pos, brush, index=-1) {
  if (!pos || !(pos.x>=0 && pos.x<=1 && pos.y>=0 && pos.y<=1)) return points;
  if (index>=0 && points[index]) {
    if (brush==='erase' || points[index].role===brush) return points.filter((_,i)=>i!==index);
    if (hasRole(brush)) return points.map((h,i)=>i===index ? {...h,role:brush} : h);
  }
  if (!hasRole(brush) || points.length>=MAX_POINTS) return points;
  return points.concat({x:pos.x,y:pos.y,role:brush});
}
function issue(r) {
  if (!r.name.trim()) return '给线路起个名字';
  if (!r.points.some(h=>h.role==='start') || !r.points.some(h=>h.role==='finish')) return '至少标一个起点和一个终点';
  return '';
}
function updated(w, route, remove=false) {
  const routes=w.routes.filter(r=>r.id!==route.id);
  if (!remove) routes.unshift({...route,name:route.name.trim(),grade:route.grade.trim()});
  return {...w,routes,updated:Date.now()};
}

// Keep the JPEG separate so route edits don't rewrite it. A wall and its
// photo are inserted/deleted in one transaction, including on quota errors.
let db;
function database() {
  if (db) return Promise.resolve(db);
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open('climbingboard.photo-walls',1);
    req.onupgradeneeded=()=>{
      req.result.createObjectStore('walls',{keyPath:'id'});
      req.result.createObjectStore('photos');
    };
    req.onerror=()=>reject(req.error);
    req.onblocked=()=>reject(new Error('blocked'));
    req.onsuccess=()=>{
      db=req.result;
      db.onversionchange=()=>{db.close(); db=null;};
      db.onclose=()=>{db=null;};
      resolve(db);
    };
  });
}
async function transaction(stores, mode, start) {
  const d=await database();
  return new Promise((resolve,reject)=>{
    const tx=d.transaction(stores,mode);
    tx.onabort=()=>reject(tx.error || new Error('aborted'));
    try {
      const request=start(...stores.map(s=>tx.objectStore(s)));
      tx.oncomplete=()=>resolve(request && request.result);
    } catch (err) {
      tx.abort();
      reject(err);
    }
  });
}
const store = {
  list:()=>transaction(['walls'],'readonly',t=>t.getAll()),
  image:id=>transaction(['photos'],'readonly',t=>t.get(id)),
  add:(w,data)=>transaction(['walls','photos'],'readwrite',(a,b)=>{a.add(w); b.add(data,w.id);}),
  save:w=>transaction(['walls'],'readwrite',t=>t.put(w)),
  remove:id=>transaction(['walls','photos'],'readwrite',(a,b)=>{a.delete(id); b.delete(id);})
};

let root, savedOverflow, previousFocus, busy=false, mode, confirmAction=null;
let walls, wall, photo, route, brush, history, dirty, scale;
const find=sel=>root.querySelector(sel);
const btn=(action,content,cls='minor',arg='')=>`<button type="button" class="${cls}" data-spray="${action}" data-key="${esc(arg)}">${content}</button>`;
async function run(fn) {
  if (busy || !root) return;
  busy=true;
  root.setAttribute('aria-busy','true');
  try { await fn(); }
  catch (err) {
    toast(err?.name==='QuotaExceededError' ? '本机空间不足，照片或线路未保存' : '无法读写本机岩墙，请确认浏览器允许本地存储');
  } finally {
    busy=false;
    if (root) root.removeAttribute('aria-busy');
  }
}
function show(stage,title,body) {
  mode=stage;
  root.innerHTML=`<div class="sp-page"><div class="sp-head">
    <button type="button" class="circle" aria-label="${stage==='home'?'关闭':'返回'}" data-spray="back">${ico(stage==='home'?'x':'back',20)}</button>
    <h2 id="sp-title">${esc(title)}</h2><span class="pill">仅本机</span></div>
    <div class="stack">${body}</div></div>`;
  root.scrollTop=0;
  root.focus({preventScroll:true});
}
function ask(text, yes, action) {
  confirmAction=action;
  const dialog=document.createElement('div');
  dialog.className='sp-confirm';
  dialog.innerHTML=`<div role="alertdialog" aria-modal="true" aria-labelledby="sp-question" class="card stack">
    <h3 id="sp-question">${esc(text)}</h3><div class="row">${btn('cancel','取消')}${btn('confirm',yes,'danger')}</div></div>`;
  find('.sp-page').setAttribute('inert','');
  root.appendChild(dialog);
  find('[data-spray="cancel"]').focus();
}
function dismiss() {
  confirmAction=null;
  find('.sp-confirm').remove();
  find('.sp-page').removeAttribute('inert');
}
function done() {
  root.remove(); root=null;
  document.body.style.overflow=savedOverflow;
  previousFocus?.focus({preventScroll:true});
  walls=photo=wall=route=history=previousFocus=null;
}
function back() {
  if (!root) return false;
  if (busy) return true;
  if (confirmAction) dismiss();
  else if (mode==='edit' && dirty) ask('放弃本次线路修改？','放弃修改',cancelEdit);
  else if (mode==='edit') cancelEdit();
  else if (mode==='view') detail();
  else if (mode==='add') ask('这张照片还没有保存，要放弃吗？','放弃照片',()=>run(home));
  else if (mode==='wall') run(home);
  else done();
  return true;
}
function open() {
  if (root) return;
  root=document.createElement('section');
  root.id='spray'; root.tabIndex=-1;
  root.setAttribute('role','dialog'); root.setAttribute('aria-modal','true');
  root.setAttribute('aria-labelledby','sp-title');
  previousFocus=document.activeElement;
  savedOverflow=document.body.style.overflow;
  document.body.style.overflow='hidden';
  document.body.appendChild(root);
  root.addEventListener('click',click);
  root.addEventListener('input',e=>{
    if (mode==='edit' && e.target.name) {
      if (e.target.name==='name') route.name=e.target.value;
      if (e.target.name==='grade') route.grade=e.target.value;
      dirty=true;
    }
  });
  show('home','照片岩墙','<p>正在读取本机岩墙…</p>');
  return run(home);
}
async function home() {
  try { walls=await store.list(); }
  catch (_) {
    show('home','照片岩墙','<p>请允许本地存储后重试。浏览器隐私模式可能无法保存照片。</p>'+btn('retry','重新读取'));
    return;
  }
  photo=wall=route=history=null;
  walls.sort((a,b)=>b.updated-a.updated);
  const rows=walls.map(w=>btn('wall',`<img width="56" height="56" alt="" src="${esc(w.thumb)}">
    <span><strong>${esc(w.name)}</strong><small>${w.routes.length} 条线路</small></span>${ico('arrow',17)}`,'item',w.id)).join('');
  show('home','照片岩墙',`<div class="sp-intro stack">
    <h3>在自己的墙上定线</h3><p>正对墙面拍一张完整照片，标出岩点。照片和线路保存在这台设备，清除应用数据后会丢失。照片墙不连接蓝牙。</p>
    <div class="row">${btn('camera','拍摄岩墙','cta')}${btn('gallery','从相册选择','minor')}</div></div>
    ${rows ? '<h3>我的岩墙 · '+walls.length+'</h3><div class="list">'+rows+'</div>' : ''}`);
}
function choose(source) {
  if (typeof window.Board?.photo==='function') { window.Board.photo(source); return; }
  const input=document.createElement('input');
  input.type='file'; input.accept='image/*';
  if (source==='camera') input.setAttribute('capture','environment');
  input.onchange=()=>{
    const file=input.files[0];
    if (!file) return;
    if (file.size>32*1024*1024) return toast('请选择小于 32 MB 的照片');
    const reader=new FileReader();
    reader.onerror=()=>toast('无法读取照片');
    reader.onload=()=>onPhoto(reader.result);
    reader.readAsDataURL(file);
  };
  input.click();
}
function resize(img, max) {
  const canvas=document.createElement('canvas');
  const ratio=Math.min(1,max/Math.max(img.naturalWidth,img.naturalHeight));
  canvas.width=Math.max(1,Math.round(img.naturalWidth*ratio));
  canvas.height=Math.max(1,Math.round(img.naturalHeight*ratio));
  const c=canvas.getContext('2d');
  c.drawImage(img,0,0,canvas.width,canvas.height);
  return canvas.toDataURL('image/jpeg',.87);
}
async function onPhoto(data) {
  if (!root) await open();
  if (!root || mode!=='home') return;
  return run(async ()=>{
    try {
      if (typeof data!=='string' || !/^data:image\/(jpeg|jpg|png|webp|heic|heif|avif);base64,/i.test(data)) throw Error('type');
      const img=new Image();
      await new Promise((resolve,reject)=>{img.onload=resolve; img.onerror=reject; img.src=data;});
      // Android has already compressed and oriented its JPEG. The browser
      // always re-encodes a picked photo and discards embedded metadata.
      const prepared=typeof window.Board?.photo==='function' &&
        data.startsWith('data:image/jpeg;base64,') && Math.max(img.naturalWidth,img.naturalHeight)<=1920;
      photo=prepared ? data : resize(img,1920);
      if (!photo.startsWith('data:image/jpeg;base64,')) throw Error('decode');
      wall={id:uid(),name:'',thumb:resize(img,128),updated:Date.now(),routes:[]};
    } catch (_) { toast('无法读取图片，请换一张 JPG 或 PNG 照片'); return; }
    show('add','新建岩墙',`<img class="sp-preview" alt="新岩墙预览">
      <label>岩墙名称<input id="sp-name" maxlength="36" placeholder="例如，训练区左墙"></label>
      ${btn('create','保存岩墙','btn')}`);
    find('.sp-preview').src=photo;
  });
}
function detail() {
  route=history=null;
  const items=wall.routes.map(r=>btn('view',`<span><strong>${esc(r.name)}</strong>
    <small>${esc(r.grade||'未定级')} · ${r.points.length} 个点</small></span>${ico('arrow',17)}`,'item',r.id)).join('');
  show('wall',wall.name,`<img class="sp-preview" alt="岩墙照片">
    ${btn('new',ico('plus',18)+'新建线路','cta')}
    ${items ? '<div class="list">'+items+'</div>' : '<p>用同一张岩墙照片可以创建多条线路。</p>'}
    ${btn('deleteWall','删除这面岩墙','text sp-remove')}`);
  find('.sp-preview').src=photo;
}
function edit(r) {
  dirty=false; history=[]; brush='start';
  route=r ? {...r} : {id:uid(),name:'',grade:'',points:[]};
  editor(true);
}
function cancelEdit() {
  const saved=wall.routes.find(r=>r.id===route.id);
  if (saved) { route=saved; editor(false); }
  else detail();
}
function editor(editing) {
  scale=1;
  const tools=Object.entries(roles).map(([id,[title,letter]])=>{
    const html=`<i class="sp-${id}">${letter}</i>${title}`;
    return editing ? btn('brush',html,'sp-tool',id) : '<span>'+html+'</span>';
  }).join('');
  show(editing?'edit':'view',editing?'照片定线':route.name,`
    ${editing ? `<div class="sp-fields">
      <label>线路名称<input name="name" maxlength="48" placeholder="给线路命名" value="${esc(route.name)}"></label>
      <label>难度<input name="grade" maxlength="12" placeholder="可选" value="${esc(route.grade)}"></label>
      </div>` : `<small>${esc(wall.name)} · ${esc(route.grade||'未定级')}</small>`}
    <div class="sp-tools">${tools}${editing?btn('brush','擦除','sp-tool','erase'):''}</div>
    <div class="sp-scroll"><div class="sp-canvas"><img draggable="false" alt="岩墙和线路"><div class="sp-pins"></div></div></div>
    <div class="spread"><small id="sp-count"></small>${btn('zoom','放大 2×','text')}${editing?btn('undo',ico('undo',17)+'撤销','text'):''}</div>
    ${editing ? '<small>选择角色后点照片标记。再次点同一标记可取消，换角色再点可以修改。</small>'+btn('save','保存线路','btn') :
      btn('edit','编辑线路','btn')+btn('deleteRoute','删除线路','text sp-remove')}`);
  find('.sp-canvas img').src=photo;
  paint();
}
function paint() {
  const pins=route.points.map(({x,y,role},i)=>`<i data-pin="${i}" aria-label="${roles[role][0]}" class="sp-${role}" style="left:${100*x}%;top:${100*y}%">${roles[role][1]}</i>`).join('');
  find('.sp-pins').innerHTML=pins;
  find('#sp-count').textContent=route.points.length+' 个点';
  if(mode==='edit') {
    root.querySelectorAll('.sp-tool').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.key===brush)));
    find('[data-spray="undo"]').disabled=!history.length;
  }
}
function tap(e) {
  const rect=find('.sp-canvas').getBoundingClientRect();
  const pos=position(rect,e.clientX,e.clientY);
  const index=Number(e.target.closest('[data-pin]')?.dataset.pin ?? -1);
  const points=mark(route.points,pos,brush,index);
  if (points===route.points) {
    if (points.length>=MAX_POINTS && brush!=='erase') toast('每条线路最多 '+MAX_POINTS+' 个点');
    return;
  }
  history.push(route.points);
  if(history.length>MAX_UNDO) history.shift();
  dirty=true; route.points=points;
  paint();
}
function click(e) {
  if (busy) return;
  const button=e.target.closest('[data-spray]');
  if (!button) {
    if (!confirmAction && mode==='edit' && e.target.closest('.sp-canvas')) tap(e);
    return;
  }
  const {spray,key}=button.dataset;
  if (confirmAction && !['confirm','cancel'].includes(spray)) return;
  switch(spray) {
    case 'back': return back();
    case 'cancel': return dismiss();
    case 'confirm': { const fn=confirmAction; dismiss(); return fn(); }
    case 'retry': return run(home);
    case 'camera': case 'gallery': return choose(spray);
    case 'create':
      wall.name=find('#sp-name').value.trim();
      if (!wall.name) return toast('给岩墙起个名字');
      return run(async()=>{ await store.add(wall,photo); detail(); });
    case 'wall': return run(async()=>{
      const data=await store.image(key);
      if (!data) return toast('本机找不到对应照片');
      wall=walls.find(w=>w.id===key);
      photo=data; detail();
    });
    case 'new': return edit();
    case 'view': route=wall.routes.find(r=>r.id===key); return editor(false);
    case 'edit': return edit(route);
    case 'brush': brush=key; return paint();
    case 'undo': if (history.length) {route.points=history.pop(); dirty=true; paint();} return;
    case 'zoom':
      scale=scale===3 ? 1 : scale+1;
      find('.sp-canvas').style.width=scale*100+'%';
      button.textContent=scale===3 ? '还原' : '放大 '+(scale+1)+'×';
      return;
    case 'save':
      if (issue(route)) return toast(issue(route));
      return run(async()=>{
        const next=updated(wall,route);
        await store.save(next); wall=next; route=wall.routes[0]; history=null;
        editor(false); toast('线路已保存到本机');
      });
    case 'deleteRoute':
      return ask('删除线路「'+route.name+'」？','删除线路',()=>run(async()=>{
        const next=updated(wall,route,true);
        await store.save(next); wall=next; detail();
      }));
    case 'deleteWall':
      return ask('删除「'+wall.name+'」的照片和全部 '+wall.routes.length+' 条线路？此操作无法撤销。','删除岩墙',()=>run(async()=>{
        await store.remove(wall.id); await home();
      }));
  }
}
window.Spray={open,back,onPhoto};
if (typeof module!=='undefined' && module.exports) module.exports={position,mark,issue,updated,store};
})();
