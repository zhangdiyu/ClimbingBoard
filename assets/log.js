// 训练记录只存当前浏览器或 WebView。分享文本只预填表单，确认后才写入。
(function () {
  'use strict';
  const KEY = 'climbingboard.logbook.v1';
  const brands = {kilter: 'Kilter', tension: 'Tension', moon: 'MoonBoard'};
  const filters = {all: '全部', saved: '待爬', trying: '在练', sent: '已完攀'};
  const hosts = {
    kilter: ['kilterboard.io', 'kiltergrips.com', 'kilterboardapp.com'],
    tension: ['tensionboardapp2.com', 'tensionboardapp.com', 'tensionclimbing.com'],
    moon: ['moonboard.com', 'moonclimbing.com'],
    other: ['boardsesh.com', 'boardlordz.com']
  };
  const own = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
  const byId = id => document.getElementById('log-' + id);
  const profile = () => typeof window.currentProfile === 'function' ? window.currentProfile() : null;
  let items = [], filter = 'all', query = '', snapshot = null, warning = '', moved = '';
  let pageSize = 40, progressIndex = null;

  function link(raw) {
    if (!/^https:\/\/[a-z0-9.-]+(?:[/?#]|$)/i.test(raw) || /[\\\s\u0000-\u001f]/.test(raw)) return null;
    try {
      const url = new URL(raw);
      if (url.href.length > 1800 || url.username || url.password || url.port) return null;
      const key = Object.keys(hosts).find(k => hosts[k].some(host =>
        url.hostname === host || url.hostname.endsWith('.' + host)));
      if (!key) return null;
      const match = url.pathname.match(/^\/(kilter|tension|moonboard)\//i);
      const brand = key !== 'other' ? key : match ? match[1].toLowerCase().replace('moonboard', 'moon') : '';
      const angle = url.pathname.match(/\/(\d{1,2})\/(?:view|list)(?:\/|$)/);
      const slug = url.pathname.match(/\/view\/([^/]+?)-(?:[a-f0-9]{32}|[a-f0-9-]{36})\/?$/i);
      return {url: url.href, brand, angle: angle ? +angle[1] : null,
        name: slug ? decodeURIComponent(slug[1]).replace(/-/g, ' ') : ''};
    } catch (_) { return null; }
  }

  function validAngle(brand, n) {
    return Number.isInteger(n) && (brand === 'moon' ? n === 25 || n === 40 : n >= 0 && n <= 70);
  }
  function validItem(r) {
    return r && typeof r.id === 'string' && /^[a-z0-9-]+$/.test(r.id) &&
      own(brands, r.brand) && validAngle(r.brand, r.angle) &&
      typeof r.name === 'string' && r.name.trim() && typeof r.grade === 'string' &&
      typeof r.url === 'string' && (!r.url || link(r.url)) && Array.isArray(r.tries) &&
      r.tries.every(t => Number.isSafeInteger(t.at) && t.at > 0 && typeof t.sent === 'boolean');
  }
  function refresh() {
    try {
      const raw = window.localStorage.getItem(KEY);
      if (progressIndex && !warning && raw === snapshot) return;
      const data = raw === null ? [] : JSON.parse(raw);
      if (!Array.isArray(data) || !data.every(validItem) || new Set(data.map(r => r.id)).size !== data.length) {
        throw new Error('invalid');
      }
      items = data;
      progressIndex = null;
      snapshot = raw;
      warning = '';
    } catch (_) {
      warning = '无法读取本机记录。请检查存储权限或空间，已有数据不会被覆盖。';
    }
  }
  function write(next) {
    if (warning) { toast(warning); return false; }
    try {
      if (window.localStorage.getItem(KEY) !== snapshot) {
        refresh();
        toast('记录已在其他页面更新，请刷新后再试。');
        return false;
      }
      const raw = JSON.stringify(next);
      window.localStorage.setItem(KEY, raw);
      items = next;
      progressIndex = null;
      snapshot = raw;
      return true;
    } catch (_) {
      toast('未保存，请检查本机存储空间和权限。');
      return false;
    }
  }

  const status = r => !r.tries.length ? 'saved' : r.tries.some(t => t.sent) ? 'sent' : 'trying';
  // Scope completions to a wall, angle and side. Imported UUIDs without a
  // layout identify the same catalog climb at compatible sizes of that board.
  const scope = (b,l,a,m) => JSON.stringify([b,l,+a,!!m]);
  function indexProgress() {
    if (progressIndex) return;
    refresh();
    progressIndex = new Map();
    if (warning) return;
    for (const r of items) {
      const ref = r.route || r.source;
      if (!ref?.id || !r.tries.length) continue;
      const key = scope(r.brand,ref.layout||'',r.angle,ref.mirrored);
      const map = progressIndex.get(key) || new Map();
      const id = String(ref.id);
      if (map.get(id)!=='sent') map.set(id,status(r)==='sent'?'sent':'tried');
      progressIndex.set(key,map);
    }
  }
  function progressIds(brand,layout,angle,mirrored=false) {
    indexProgress();
    const ids = {tried:[],sent:[]};
    const merged = new Map();
    for (const key of [scope(brand,'',angle,mirrored),scope(brand,layout,angle,mirrored)]) {
      for (const [id,v] of progressIndex.get(key)||[]) if (merged.get(id)!=='sent') merged.set(id,v);
    }
    for (const [id,v] of merged) ids[v].push(id);
    return ids;
  }
  function progress(brand,layout,angle,routeId,mirrored=false) {
    indexProgress();
    const get = l => progressIndex.get(scope(brand,l,angle,mirrored))?.get(String(routeId));
    const local = get(layout), external = get('');
    return local==='sent'||external==='sent' ? 'sent' : local||external||'';
  }
  function replaceRecords(records) {
    if (!Array.isArray(records) || !records.every(validItem) ||
        new Set(records.map(r=>r.id)).size!==records.length) return false;
    if (!write(records)) return false;
    filter='all'; query=moved=''; pageSize=40;
    return true;
  }
  const dateKey = ms => {
    const d = new Date(ms);
    return [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-');
  };
  const caption = r => [brands[r.brand], r.angle + '°', r.grade].filter(Boolean).join(' · ');
  const row = id => items.find(r => r.id === id);
  function btn(act, arg, cls, body, label = '') {
    return `<button type="button" class="${cls}" data-act="log-${act}" data-arg="${esc(arg)}"${label ? ` aria-label="${esc(label)}"` : ''}>${body}</button>`;
  }
  const add = () => btn('add', '', 'cta', ico('plus',19)+'添加线路');
  function card(r) {
    const state = status(r);
    const n = r.tries.length;
    const count = r.tries.filter(t => t.sent).length;
    const last = n ? dateKey(r.tries[n-1].at) : '';
    const day = last === dateKey(Date.now()) ? '今天' : last.slice(5).replace('-', '/');
    return `<article class="card project">
      <div class="spread">
        <span class="grow"><strong>${esc(r.name)}</strong><small>${esc(caption(r))}</small></span>
        <span class="pill${state === 'trying' ? ' orange' : ''}">${filters[state]}</span>
        ${btn('edit',r.id,'circle',ico('edit',17),'编辑线路')}
      </div>
      ${n ? `<div class="spread">
        ${btn('history',r.id,'text',ico('clock',15)+` ${day} · ${n} 次尝试${count ? ` · ${count} 次完攀` : ''}`,'查看训练记录')}
        ${btn('undo',r.id,'text',ico('undo',15)+'撤销','撤销最近一次尝试')}
      </div>` : ''}
      <div class="row${n ? '' : ' gap'}">
        ${btn('try',r.id,'minor','尝试 +1')}
        ${btn('send',r.id,'btn',ico('check',17)+(count ? '再攀一次' : '完攀'))}
      </div>
      ${r.route ? btn('route',r.id,'text',ico('wall',16)+'查看线路') : ''}
      ${r.url ? btn('open',r.id,'text',ico('external',15)+'打开原链接') : ''}
    </article>`;
  }
  function list() {
    const q = query.trim().toLowerCase();
    const selected = items.filter(r => (filter === 'all' || status(r) === filter) &&
      (!q || (r.name+' '+caption(r)).toLowerCase().includes(q)));
    const changed = row(moved);
    const undo = changed && !selected.includes(changed) ?
      `<div class="note spread"><span class="grow">${esc(changed.name)} 已移至「${filters[status(changed)]}」</span>
       ${btn('undo',changed.id,'text',ico('undo',15)+'撤销')}</div>` : '';
    return undo + (selected.length ? selected.slice(0,pageSize).map(card).join('') +
      (selected.length>pageSize ? btn('more','','minor','显示更多 · 还有 '+(selected.length-pageSize)+' 条') : '') :
      `<div class="card empty">${ico('book',29)}<h3>${q ? '没找到匹配的线路' : '暂无' + filters[filter] + '线路'}</h3>
       ${btn('reset','','text','查看全部线路')}</div>`);
  }
  function page() {
    refresh();
    if (warning) return `<div class="stack"><div class="hint">${warning}</div>${btn('retry','','minor','重新读取')}</div>`;
    if (!items.length) {
      return `<section class="panel"><div class="label">本机记录</div>
        <h1>我的线路</h1><p>把想爬的线路放在一起。上墙之后，点一下就能记录尝试和完攀。</p>
        <div class="space">${add()}</div></section>
        <section class="card empty gap">${ico('book',34)}<h3>从第一条线路开始</h3>
        <p>可以只填线路名、板型和角度。也可以从爬板应用分享链接到岩见，下次直接打开原线路。</p></section>`;
    }
    const today = dateKey(Date.now());
    let attempts=0, sends=0;
    for (const r of items) for (const t of r.tries) {
      if (dateKey(t.at) === today) { attempts++; if (t.sent) sends++; }
    }
    return `<section class="panel"><div class="spread"><h2>我的线路</h2><span class="label">仅存本机</span></div>
      <div class="stats"><div><b>${items.length}</b><small>收藏线路</small></div>
      <div><b>${attempts}</b><small>今日尝试</small></div><div><b>${sends}</b><small>今日完攀</small></div></div>
      <div class="gap">${add()}</div></section>
      ${items.length >= 5 || query ? `<div class="search">${ico('search',20)}<input type="search" id="log-search" placeholder="搜线路名、品牌或难度" aria-label="搜索线路" value="${esc(query)}"></div>` : ''}
      <div class="chips gap">${Object.keys(filters).map(k => btn('filter',k,filter===k?'on':'',filters[k])).join('')}</div>
      <small class="gap">未过点「尝试 +1」，完攀也算一次尝试。</small>
      <div id="log-list" class="stack gap">${list()}</div>`;
  }

  function options(brand, angle) {
    const nums = brand === 'moon' ? [25,40] : Array.from({length:15}, (_,i)=>i*5);
    if (validAngle(brand,angle) && !nums.includes(angle)) nums.push(angle);
    return '<option value="">选角度</option>'+nums.sort((a,b)=>a-b).map(n =>
      `<option value="${n}"${n===angle?' selected':''}>${n}°</option>`).join('');
  }
  function editor(data, imported = false, note = '') {
    const id = data.id || '';
    const p = profile();
    const brand = data.brand || (p && p.brand) || '';
    const angle = data.angle != null ? data.angle : p && p.brand===brand ? p.angle : null;
    const title = id ? '编辑线路' : imported ? '确认分享的线路' : '添加线路';
    sheet(title, `<div class="stack">
      ${imported ? `<p class="${note?'hint':'note'}">${note || '请核对线路名、板型和角度。保存前不会打开链接。'}</p>` : ''}
      <label>线路名<input id="log-name" maxlength="100" autocomplete="off" placeholder="输入墙上的线路名" value="${esc(data.name||'')}"></label>
      <div class="row">
        <label>板型<select id="log-brand"><option value="">选品牌</option>${Object.keys(brands).map(k =>
         `<option value="${k}"${brand===k?' selected':''}>${brands[k]}</option>`).join('')}</select></label>
        <label>角度<select id="log-angle">${options(brand,angle)}</select></label>
      </div>
      <label>难度（选填）<input id="log-grade" maxlength="18" placeholder="V4 或 6B+" value="${esc(data.grade||'')}"></label>
      <label>分享链接（选填）<input id="log-url" type="url" maxlength="1800" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="粘贴原线路的 https 链接" value="${esc(data.url||'')}"></label>
      <small>支持三款官方应用、Boardsesh 和 Boardlordz 的 HTTPS 链接。</small>
      ${btn('save',id,'btn',ico('check',18)+(id?'保存修改':'保存到我的线路'))}
      ${id ? btn('delete',id,'text',ico('trash',16)+'删除线路和记录') : ''}
      </div>`);
  }
  function save(id) {
    const old = id ? row(id) : null;
    if (id && !old) return toast('找不到这条线路，请刷新后再试。');
    const value = k => byId(k).value.trim();
    const name=value('name'), brand=value('brand'), grade=value('grade'), raw=value('url');
    const angle=Number(value('angle'));
    if (!name || name.length>100) return toast('请填写不超过 100 字的线路名。');
    if (!own(brands,brand)) return toast('请选择板型。');
    if (!value('angle') || !validAngle(brand,angle)) return toast('请选择角度。');
    if (grade.length>18) return toast('请缩短难度标记。');
    const parsed = raw ? link(raw) : null;
    if (raw && !parsed) return toast('链接不支持。请粘贴完整的攀岩板 HTTPS 链接，或留空。');
    if (parsed && parsed.brand && parsed.brand !== brand) return toast('分享链接与板型不一致，请核对。');
    const url = parsed ? parsed.url : '';
    const dup = url && items.find(r => r.id!==id && r.brand===brand && r.angle===angle && r.url===url);
    if (dup) return toast('此角度的链接已存为「'+dup.name+'」。');
    const entry = {id: id || Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10),
                   name, brand, grade, angle, url, tries: old ? old.tries : []};
    if (old?.source && old.brand===brand && old.angle===angle) entry.source=old.source;
    if (old?.route) {
      if (old.brand!==brand || old.angle!==angle) return toast('已有岩点图的记录不能更换板型或角度');
      entry.route=old.route;
    }
    if (!write(old ? items.map(r=>r===old ? entry : r) : [entry,...items])) return;
    if (!old) filter='all';
    query=''; moved='';
    closeSheet(); render(); toast(old ? '已保存修改' : '已添加线路');
  }
  function share(text) {
    refresh();
    const source=String(text||'').slice(0,2400);
    const urls=source.match(/https?:\/\/[^\s，。；、<>“”"‘’]+/ig) || [];
    const parsed=urls.map(u=>link(u.replace(/[.,;:!?)\]）】]+$/g,''))).find(Boolean);
    const plain=source.replace(/https?:\/\/[^\s，。；、<>“”"‘’]+/ig,' ').trim();
    const angleText=plain.match(/(?:^|[^\d])(\d{1,2})\s*[°度]/);
    const grade=plain.match(/\b(?:V(?:B|\d{1,2})|\d[abc])\b[+-]?/i);
    let name=plain.replace(/@?\s*\b\d{1,2}\s*[°度]/,'').replace(grade ? grade[0] : '', '')
      .replace(/\s+/g,' ').replace(/^[\s\-·|，。:]+|[\s\-·|，。:]+$/g,'');
    const brand=(parsed && parsed.brand) || (/kilter/i.test(plain)?'kilter':/tension|\bTB[12]\b/i.test(plain)?'tension':/moon\s?board/i.test(plain)?'moon':'');
    const angle=parsed && parsed.angle!=null ? parsed.angle : angleText ? +angleText[1] : null;
    const url=parsed ? parsed.url : '';
    if (url) {
      const existing=items.find(r=>r.url===url && (angle===null || angle===r.angle));
      if (existing) {
        sheet('线路已收藏',`<div class="stack"><div class="card project"><strong>${esc(existing.name)}</strong><small>${esc(caption(existing))}</small></div>
          ${btn('open',existing.id,'btn',ico('external',18)+'打开原链接')}
          ${btn('edit',existing.id,'minor','查看或编辑记录')}</div>`);
        return;
      }
    }
    editor({name:(name || parsed && parsed.name || '').slice(0,100), url, brand, angle,
      grade:grade ? grade[0] : ''}, true, urls.length && !parsed ?
      '已忽略不支持的链接。仍可核对文字，手动保存线路。' : '');
  }

  function history(r) {
    const days = new Map();
    for (const t of r.tries.slice().reverse()) {
      const day = dateKey(t.at);
      const group = days.get(day) || {attempts:0,sends:0};
      group.attempts++;
      if (t.sent) group.sends++;
      days.set(day,group);
    }
    sheet('训练记录', `<div class="stack"><div class="project"><strong>${esc(r.name)}</strong>
      <small>${esc(caption(r))}</small></div><div class="list">${Array.from(days, ([date,g]) =>
        `<div class="item"><span>${date}</span><small>${g.attempts} 次尝试 · ${g.sends} 次完攀</small></div>`).join('')}</div></div>`);
  }
  function action(act,arg='') {
    if (act.startsWith('log-training-')) return window.Training?.action(act.slice(13),arg);
    if (act==='log-more') { pageSize+=40; return render(); }
    if (act==='log-filter'||act==='log-reset') pageSize=40;
    if (act==='log-add') return editor({});
    if (act==='log-filter' && own(filters,arg)) { filter=arg; moved=''; return render(); }
    if (act==='log-reset' || act==='log-retry') { filter='all'; query=''; moved=''; return render(); }
    if (act==='log-save') return save(arg);
    const r=row(arg);
    if (!r) return;
    if (act==='log-route' && r.route) return window.Routes.reopen(r.route);
    if (act==='log-edit') return editor(r);
    if (act==='log-history') return history(r);
    if (act==='log-open') {
      const target=link(r.url);
      if (target) openUrl(target.url); else toast('链接不可用，请编辑线路。');
      return;
    }
    if (act==='log-delete') {
      sheet('删除线路？',`<div class="stack"><p class="hint" style="overflow-wrap:anywhere">「${esc(r.name)}」及其 ${r.tries.length} 次尝试将从本机删除，无法撤销。</p>
        ${btn('remove',arg,'danger','确认删除')}${btn('cancel',arg,'minor','取消')}</div>`);
      return;
    }
    if (act==='log-cancel') return closeSheet();
    if (act==='log-remove') {
      if (!write(items.filter(x=>x!==r))) return;
      moved=''; if (!items.length) { filter='all'; query=''; }
      closeSheet(); render(); toast('已删除线路'); return;
    }
    if (!['log-try','log-send','log-undo'].includes(act)) return;
    const tries = r.tries.slice();
    if (act==='log-undo') {
      if (!tries.length) return;
      tries.pop();
    } else tries.push({at:Date.now(),sent:act==='log-send'});
    if (!write(items.map(x=>x===r ? {...r,tries} : x))) return;
    if (act==='log-undo') window.Training?.afterUndo(r);
    else window.Training?.afterAttempt({...r,tries});
    moved = act==='log-undo' ? '' : r.id;
    render();
    toast(act==='log-undo' ? '已撤销最近一次' : act==='log-send' ? '已记一次完攀' : '已记一次尝试');
  }

  document.addEventListener('input', e => {
    if (e.target.id!=='log-search') return;
    query=e.target.value;
    pageSize=40;
    moved='';
    const el=byId('list');
    if (el) el.innerHTML=list();
  });
  document.addEventListener('change', e => {
    if (e.target.id!=='log-brand') return;
    const select=byId('angle');
    if (select) select.innerHTML=options(e.target.value,select.value==='' ? null : Number(select.value));
  });
  // Keep the exact problem version, including mirror state, for offline replay.
  function record(route,grade,sent) {
    refresh();
    const matches=x=>x.brand===route.brand && x.angle===route.angle &&
      !!(x.route||x.source)?.mirrored===!!route.mirrored;
    const saved=items.find(x=>matches(x) && x.route && x.route.id===route.id &&
      x.route.layout===route.layout && x.route.frames===route.frames);
    // An imported ascent may only have a catalog UUID. Attach the diagram
    // on first replay without matching unrelated climbs by name.
    const old=saved || items.find(x=>matches(x) && !x.route && x.source?.id && x.source.id===route.id);
    const title=route.name.slice(0,90)+(route.mirrored?' · 镜像':'');
    const entry=old ? {...old,route:old.route||route,grade:old.grade||grade,
      name:old.name===old.source?.id?title:old.name} : {id:Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10),
      brand:route.brand,angle:route.angle,route,grade,url:'',tries:[],
      name:title};
    const updated={...entry,tries:[...entry.tries,{at:Date.now(),sent}]};
    if(!validItem(updated))return toast('线路记录信息不完整，未保存');
    if(!write([updated,...items.filter(i=>i!==old)]))return;
    window.Training?.afterAttempt(updated);
    filter='all';query=moved='';
    toast(sent?'已记录完攀':'已记录尝试');
  }
  window.addEventListener?.('storage', e=>{ if(e.key===KEY||e.key===null)progressIndex=null; });
  window.Logbook={
    render:()=> (window.Training?.toolbar()||'')+page(),action,share,refresh,record,
    progress,progressIds,replaceRecords,validItem,
    entries(){ refresh(); if(warning) throw Error(warning); return items; }
  };
}());
