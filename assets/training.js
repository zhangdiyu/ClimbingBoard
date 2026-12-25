// Local training. Only the user-initiated file picker and save/share actions
// cross the native bridge. Plan steps never send lights or invent attempts.
(function () {
  'use strict';
  const KEY = 'cb.training.v1', FORMAT = 'climbingboard-training-v1';
  const brands = {kilter:'Kilter',tension:'Tension',moon:'MoonBoard'};
  const byId = id => document.getElementById('tr-'+id);
  const btn = (act,label,cls='minor',arg='') => button('log-training-'+act,label,cls,arg);
  const sheetOf = (title,body) => sheet(title,'<div class="stack tr-panel">'+body+'</div>');
  const book = window.Logbook;
  const pad = n => String(n).padStart(2,'0');
  const clock = s => pad(Math.floor(s/60))+':'+pad(s%60);
  const date = ms => {
    const d = new Date(ms);
    return [d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-');
  };
  const day = (ms,delta=0) => {
    const d = new Date(ms);
    return new Date(d.getFullYear(),d.getMonth(),d.getDate()+delta).getTime();
  };
  const between = (n,min,max) => Number.isInteger(n) && n>=min && n<=max;
  const validDate = n => between(n,1,8640000000000000);
  const validPlan = p => p && typeof p.name==='string' && p.name.trim() && p.name.length<=40 &&
    between(p.sets,1,50) && between(p.reps,1,100) && between(p.rest,0,3600) && between(p.break,0,3600);
  const validSession = s => s && validDate(s.start) && validDate(s.end) && s.end>s.start &&
    validPlan(s.plan) && between(s.step,0,s.plan.sets*s.plan.reps);
  const validSaved = s => s && Array.isArray(s.plans) && s.plans.every(validPlan) &&
    Array.isArray(s.sessions) && s.sessions.every(validSession);
  const validData = s => validSaved(s) &&
    (!s.timer || (validDate(s.timer.end) && between(s.timer.pause,0,3600000))) &&
    (!s.active || (validPlan(s.active.plan) && validDate(s.active.start) &&
      between(s.active.step,0,s.active.plan.sets*s.active.plan.reps) && Array.isArray(s.active.queue) &&
      s.active.queue.every(q=>q && typeof q.id==='string' && typeof q.name==='string')));
  let state = {plans:[],sessions:[]}, snapshot = null, broken = false, ticker = null;
  let pending = null, notified = 0;
  function load() {
    try {
      const raw = window.localStorage.getItem(KEY);
      const next = raw===null ? {plans:[],sessions:[]} : JSON.parse(raw);
      if (!validData(next)) throw Error();
      state = next; snapshot = raw; broken = false;
    } catch (_) { broken = true; }
  }
  function save(next) {
    if (broken || !validData(next)) return toast('训练计划有误，未覆盖原数据。'), false;
    try {
      if (window.localStorage.getItem(KEY)!==snapshot) {
        load(); tick(); toast('训练已在其他页面更新，请重新打开。'); return false;
      }
      const raw = JSON.stringify(next);
      window.localStorage.setItem(KEY,raw);
      snapshot = raw; state = next;
    } catch (_) { toast('训练未保存，请检查存储空间和权限。'); return false; }
    tick();
    return true;
  }

  // Aggregate actual attempts, including repeat sends, by local calendar day.
  function stats(records,from,to,brand='') {
    const days = new Set(), routes = new Set(), grades = new Map(), angles = new Map();
    let attempts = 0, sends = 0, best = null;
    function count(map,key,success) {
      const v = map.get(key)||{attempts:0,sends:0};
      v.attempts++; if (success) v.sends++;
      map.set(key,v);
    }
    for (const r of records) {
      if (brand && brand!==r.brand) continue;
      const grade = (r.grade||'未定级').toUpperCase();
      for (const t of r.tries) {
        if (t.at<from || t.at>=to) continue;
        attempts++; days.add(date(t.at));
        if (t.sent) {
          sends++; routes.add(r.id);
          if (/^V\d{1,2}$/.test(grade)) best = Math.max(best??0,Number(grade.slice(1)));
        }
        count(grades,grade,t.sent); count(angles,r.angle+'°',t.sent);
      }
    }
    return {attempts,sends,best,grades,angles,days:days.size,routes:routes.size,
      rate:attempts?Math.round(100*sends/attempts):null};
  }
  function bars(title,pairs) {
    const max = pairs.reduce((n,[,v])=>Math.max(n,v.attempts),1);
    return `<section class="card"><div class="spread"><h3>${title}</h3><small>完攀 / 尝试</small></div>
      ${pairs.map(([k,v])=>`<div class="tr-bar"><small>${esc(k)}</small><i style="width:${100*v.attempts/max}%"><b style="width:${v.attempts?100*v.sends/v.attempts:0}%"></b></i><span>${v.sends} / ${v.attempts}</span></div>`).join('')}</section>`;
  }
  function showStats(period=30,brand='') {
    const rows = book.entries(), now = Date.now(), end = day(now,1);
    const start = period?day(now,1-period):0;
    const cur = stats(rows,start,end,brand);
    const prev = period && stats(rows,day(now,1-2*period),start,brand);
    const delta = n => (n>0?'+':'')+n;
    const compare = !prev ? '' : `<small>比前 ${period} 天，尝试 ${delta(cur.attempts-prev.attempts)} 次，完攀 ${delta(cur.sends-prev.sends)} 次${prev.rate!==null && cur.rate!==null?'，完攀率 '+delta(cur.rate-prev.rate)+' 个百分点':''}。</small>`;
    const recent = Array.from({length:6},(_,i)=>{
      const d = (5-i)*7, a=day(now,-d-6), b=day(now,-d);
      return [date(a).slice(5)+' 至 '+date(b).slice(5),stats(rows,a,day(b,1),brand)];
    });
    const ranking = map => Array.from(map).sort(([a],[b])=>a.localeCompare(b,'zh',{numeric:true}));
    const chips = list => '<div class="chips">'+list.join('')+'</div>';
    sheetOf('训练走势',
      chips([[7,'近 7 天'],[30,'近 30 天'],[90,'近 90 天'],[0,'全部']].map(([n,l])=>btn('stats',l,n===period?'on':'',n+'|'+brand)))+
      chips(Object.entries({'':'所有板',...brands}).map(([k,n])=>btn('stats',n,k===brand?'on':'',period+'|'+k)))+
      `<section class="panel"><div class="label">${cur.days} 个训练日 · 完攀 ${cur.routes} 条线</div>
      <div class="stats"><div><b>${cur.attempts}</b><small>尝试</small></div><div><b>${cur.sends}</b><small>完攀</small></div><div><b>${cur.rate===null?'—':cur.rate+'%'}</b><small>完攀率</small></div></div>
      ${cur.best===null?'':'<p class="gap">最高完攀 V 级 · V'+cur.best+'</p>'}</section>${compare}
      <small>深绿为完攀，浅绿为未完攀。重复完攀按次计，每次完攀也算一次尝试。</small>`+
      (cur.attempts ? bars('按难度',ranking(cur.grades))+bars('按角度',ranking(cur.angles)) : '<p class="note">这段时间没有尝试记录。</p>')+
      bars('近六周 · 每七天',recent));
  }

  const timerAt = (seconds,now=Date.now()) => seconds ? {end:now+seconds*1000,pause:0} : null;
  const left = (timer,now=Date.now()) => timer ? timer.pause || Math.max(0,timer.end-now) : 0;
  const seconds = () => Math.ceil(left(state.timer)/1000);
  const total = a => a.plan.sets*a.plan.reps;
  const target = a => a.queue.length && a.step<total(a) ? a.queue[a.step%a.queue.length] : null;
  function current(a) {
    return a.step>=total(a) ? '已完成全部轮次' :
      `第 ${Math.floor(a.step/a.plan.reps)+1}/${a.plan.sets} 组 · 第 ${a.step%a.plan.reps+1}/${a.plan.reps} 次`;
  }
  function tick() {
    const a=state.active, t=state.timer, n=seconds();
    let pill=byId('float');
    if ((t||a) && !pill && document.createElement) {
      pill = document.createElement('button');
      pill.id='tr-float'; pill.type='button';
      document.body.appendChild(pill);
    }
    const message = t ? n ? (t.pause?'暂停 ':'休息 ')+clock(n) : '休息结束' : '';
    if (pill) {
      pill.hidden=!(t||a);
      pill.dataset.act = t ? 'log-training-rest' : 'log-training-plan';
      pill.textContent = message || (a?current(a):'');
      document.body.classList.toggle('tr-live',!pill.hidden);
    }
    if (byId('time')) byId('time').textContent = n?clock(n):'休息结束';
    if (byId('pause')) byId('pause').hidden = !n;
    if (a && byId('elapsed')) byId('elapsed').textContent = clock(Math.floor(Math.max(0,Date.now()-a.start)/1000));
    if (t && !n && notified!==t.end && !document.hidden) {
      notified=t.end;
      if (Date.now()-t.end<30000) window.navigator?.vibrate?.([140,100,140]);
      toast('休息结束');
    }
    const running = a || (n && !t.pause);
    if (running && !ticker && typeof setInterval==='function') ticker=setInterval(tick,500);
    if (!running && ticker) { clearInterval(ticker); ticker=null; }
  }
  function rest() {
    const t=state.timer;
    sheetOf('休息计时', (t ? `<section class="panel tr-clock"><div class="label">${t.pause?'已暂停':'组间休息'}</div>
      <b id="tr-time"></b></section>
      <div class="row" id="tr-pause">${btn('pause',t.pause?'继续':'暂停')+btn('extend','加 30 秒')}</div>
      ${btn('clear',state.active?'回到训练':'结束计时','btn')}` : '')+
      `<div class="row">${[60,120,180].map(n=>btn('timer',n/60+' 分钟','minor',n)).join('')}</div>
       <label>自定义秒数<input type="number" inputmode="numeric" id="tr-seconds" min="1" max="3600" value="90"></label>
       ${btn('timer',t?'重新计时':'开始休息','btn')}
       <small>切换页面或重新打开应用会按实际时间继续。应用在前台时提示结束。</small>`);
    tick();
  }
  function advance(a,now=Date.now()) {
    const next={...a,step:Math.min(a.step+1,total(a)),undo:null};
    const delay=next.step===total(next)?0:next.step%a.plan.reps===0?a.plan.break:a.plan.rest;
    return {active:next,timer:timerAt(delay,now)};
  }
  function afterAttempt(record) {
    const a=state.active;
    if (!a || a.step>=total(a)) return;
    const q = target(a), ref=record.route||record.source;
    if (q && (!ref || q.id!==String(ref.id) ||
        (a.profile && (a.profile.brand!==record.brand || a.profile.angle!==record.angle ||
          (ref.layout && a.profile.layout!==ref.layout))))) return;
    const next=advance(a);
    const last=record.tries[record.tries.length-1];
    next.active.undo={id:record.id,count:record.tries.length,at:last.at,sent:last.sent};
    if (next.timer) next.timer.fromAttempt=true;
    save({...state,...next});
  }
  // Undo only the attempt responsible for the latest automatic step. A
  // later manual advance or a separate rest timer has its own lifetime.
  function afterUndo(previous) {
    const a=state.active, marker=a?.undo;
    const last=previous.tries[previous.tries.length-1];
    if (!marker || !last || marker.id!==previous.id || marker.count!==previous.tries.length ||
        marker.at!==last.at || marker.sent!==last.sent || !a.step) return;
    save({...state,active:{...a,step:a.step-1,undo:null},
      timer:state.timer?.fromAttempt ? null : state.timer});
  }
  function plan() {
    const a=state.active;
    if (a) {
      const q=target(a), finished=a.step===total(a);
      return sheetOf(a.plan.name,`<section class="panel"><div class="label">训练中 · <span id="tr-elapsed">${clock(Math.floor(Math.max(0,Date.now()-a.start)/1000))}</span></div>
        <h1>${current(a)}</h1><progress value="${a.step}" max="${total(a)}"></progress>
        <p class="gap">次间 ${a.plan.rest} 秒 · 组间 ${a.plan.break} 秒</p></section>`+
        (q ? `<div class="card"><small>待爬队列 · 第 ${a.step%a.queue.length+1} 条</small><h3>${esc(q.name)}</h3></div>${btn('open','查看本次线路','btn')}` : '')+
        (!finished ? `<small>记录${q?'本次线路':'任意线路'}的尝试或完攀会自动前进。手动前进不写入攀爬记录。</small>
          <div class="row">${btn('advance','手动前进')+btn('rest','休息计时')}</div>` : '')+
        btn('end','结束并保存训练',finished?'btn':'minor')+btn('discard','放弃本次计时','text'));
    }
    const presets=state.plans.map((p,i)=>`<div class="card"><strong>${esc(p.name)}</strong>
      <small>${describe(p)}</small><div class="spread">${btn('edit','使用或编辑','text',i)+btn('remove','删除','text',i)}</div></div>`).join('');
    sheetOf('训练计划',btn('edit','新建训练计划','btn')+btn('sessions','已结束的训练 · '+state.sessions.length,'minor')+
      (presets||'<p class="note">设置组数、次数和休息时间，训练时可以依次打开待爬队列的线路。</p>'));
  }
  const describe = p => `${p.sets} 组 × ${p.reps} 次 · 次间 ${p.rest} 秒 · 组间 ${p.break} 秒`;
  const queue = profile => (window.Routes?.trainingQueue?.(profile)||[]).map(q=>({
    id:String(q.id),name:String(q.name),brand:q.brand,layout:q.layout,angle:q.angle
  }));
  function editor(id) {
    const p = state.plans[id] || {name:'循环训练',sets:4,reps:4,rest:0,break:180};
    const count=queue().length;
    const field=(k,label,min,max)=>`<label>${label}<input type="number" inputmode="numeric" min="${min}" max="${max}" id="tr-${k}" value="${p[k]}"></label>`;
    sheetOf('设置训练',`<label>计划名<input id="tr-name" maxlength="40" value="${esc(p.name)}"></label>
      <div class="row">${field('sets','组数',1,50)+field('reps','每组次数',1,100)}</div>
      <div class="row">${field('rest','次间休息（秒）',0,3600)+field('break','组间休息（秒）',0,3600)}</div>
      ${count?`<label class="row"><input type="checkbox" id="tr-queue" checked>循环当前待爬队列的 ${count} 条线</label>`:
        '<small>先把线路加入待爬队列，即可跟随队列训练。现在可自由选线。</small>'}
      ${btn('start','保存并开始','btn',id)+btn('save','只保存计划','minor',id)}
      <small>每次尝试消耗一个次数。休息填 0 即跳过。开始后会记录实际训练时长，结束后可导出 TCX。</small>`);
  }
  function savePlan(id,start) {
    const v = k=>byId(k).value.trim(), num=k=>v(k)===''?NaN:Number(v(k));
    const p={name:v('name'),sets:num('sets'),reps:num('reps'),rest:num('rest'),break:num('break')};
    if (!validPlan(p)) return toast('请输入计划名、1–50 组、每组 1–100 次，休息 0–3600 秒。');
    const plans=state.plans.slice();
    if (plans[id]) plans[id]=p; else plans.unshift(p);
    const next={...state,plans};
    if (start) {
      const chosen = byId('queue')?.checked ? queue() : [];
      const prof=chosen[0]?.brand ? chosen[0] : window.currentProfile?.();
      const profile = prof ? {brand:prof.brand,layout:prof.layout,angle:prof.angle} : null;
      next.active={plan:p,start:Date.now(),step:0,queue:chosen,profile};
      next.timer=null;
    }
    if (save(next)) plan();
  }
  function finish() {
    const a=state.active, end=Date.now();
    if (!a || end-a.start<1000) return toast('训练时长不足一秒。');
    const session={start:a.start,end,plan:a.plan,step:a.step};
    if (save({...state,active:null,timer:null,sessions:[session,...state.sessions]})) sessions();
  }
  function sessions() {
    sheetOf('训练与 Strava 导出',`<p class="note">TCX 包含实际起止时间和时长。请手动将文件上传到 Strava，再将活动类型设为攀岩。不会上传位置或关联账号。</p>`+
      (state.sessions.length ? state.sessions.map((s,i)=>`<div class="card"><small>${date(s.start)} · ${clock(Math.floor((s.end-s.start)/1000))}</small>
        <h3>${esc(s.plan.name)}</h3><p>完成 ${s.step} / ${total(s)} 次</p>
        <div class="spread">${btn('tcx','导出 TCX','text',i)}${window.Board?.shareDoc?btn('share','分享文件','text',i):''}${btn('deleteSession','删除','text',i)}</div></div>`).join('') :
       '<p>还没有计时训练。请先开始一项计划，结束后保存。</p>')+
      btn('upload','打开 Strava 上传页'+ico('external',16),'text')+btn('plan','训练计划'));
  }
  // Garmin TCX v2. Each trackpoint is a measured time. Zero-valued mandatory
  // distance and calories convey no GPS, HR, or energy estimates.
  function tcx(s,records) {
    const times = new Set([s.start,s.end]);
    for (const r of records) for (const t of r.tries) if (t.at>s.start && t.at<s.end) times.add(t.at);
    const iso = t=>new Date(t).toISOString(), start=iso(s.start);
    return `<?xml version="1.0" encoding="UTF-8"?>
<TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2">
<Activities><Activity Sport="Other"><Id>${start}</Id><Lap StartTime="${start}">
<TotalTimeSeconds>${(s.end-s.start)/1000}</TotalTimeSeconds><DistanceMeters>0</DistanceMeters>
<Calories>0</Calories><Intensity>Active</Intensity><TriggerMethod>Manual</TriggerMethod>
<Track>${Array.from(times).sort((a,b)=>a-b).map(t=>'<Trackpoint><Time>'+iso(t)+'</Time></Trackpoint>').join('')}</Track>
</Lap><Notes>ClimbingBoard · ${s.step}/${total(s)} steps</Notes></Activity></Activities></TrainingCenterDatabase>`;
  }


  // CSV importer accepts quoted commas, line breaks and doubled quotes.
  const norm = x=>String(x??'').trim().toLowerCase().replace(/[\s_\-()°]/g,'');
  function csv(raw) {
    const head=raw.split(/\r?\n/,1)[0];
    const sep=head.includes('\t')?'\t':head.includes(';')&&!head.includes(',')?';':',';
    const rows=[];
    let field='', quoted=false, line=[], header;
    for (let i=0;i<=raw.length;i++) {
      const c=raw[i]??'\n';
      if (quoted) {
        if (c!=='"') field+=c;
        else if (raw[i+1]==='"') { field+='"'; i++; }
        else quoted=false;
      } else if (c==='"' && !field) quoted=true;
      else if (c===sep || c==='\n' || c==='\r') {
        line.push(field.trim()); field='';
        if (c===sep) continue;
        if (line.some(Boolean)) {
          if (!header) header=line.map(norm);
          else if (header.length!==line.length) throw Error('CSV 列数不一致，请检查第 '+(rows.length+2)+' 行。');
          else rows.push(Object.fromEntries(header.map((k,j)=>[k,line[j]])));
        }
        line=[];
      } else field+=c;
    }
    if (quoted) throw Error('CSV 引号没有闭合。');
    return rows;
  }
  function parseDate(value) {
    if (/^\d{10}(\d{3})?$/.test(value)) return +value*(value.length===10?1000:1);
    const m=value.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[ T](\d\d?):(\d\d)(?::(\d\d)(\.\d+)?)?(Z|[+-]\d\d:?\d\d)?)?$/i);
    if (!m) return NaN;
    const [,y,month,d,h=0,min='00',s='00',ms='',zone='']=m;
    const key=`${y}-${pad(month)}-${pad(d)}`;
    if (date(new Date(+y,+month-1,+d))!==key || +h>23) return NaN;
    return Date.parse(`${key}T${pad(h)}:${min}:${s}${ms.slice(0,4)}${zone}`);
  }
  function brandId(value) {
    if (/^(kilter(board)?|kb)$/.test(norm(value))) return 'kilter';
    if (/^(tension(board)?[12]?|tb[12]?)$/.test(norm(value))) return 'tension';
    if (/^(moon(board)?|mb)$/.test(norm(value))) return 'moon';
    return '';
  }
  const uuid = (s,b) => {
    const clean=s.replace(/-/g,'');
    if (!/^[\da-f]{32}$/i.test(clean)) return '';
    return b==='moon'?clean.toLowerCase().replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/,'$1-$2-$3-$4-$5'):clean.toUpperCase();
  };
  const id = ()=>Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10);
  function fromRow(row,brand,fallback) {
    if (!row || typeof row!=='object') return;
    const fields=Object.fromEntries(Object.entries(row).map(([k,v])=>[norm(k),String(v??'').trim()]));
    const get=(...keys)=>keys.map(k=>fields[k]).find(Boolean)||'';
    const rawBrand=get('brand','boardtype','board','品牌','板型');
    const b=rawBrand?brandId(rawBrand):brand;
    const rawAngle=get('angle','angledegrees','wallangle','角度').replace(/[°度]/g,'');
    const at=parseDate(get('climbedat','bidat','attemptedat','ascentdate','timestamp','datetime','date','at','日期','时间'));
    const mirror=get('ismirror','ismirrored','mirrored','mirror','镜像').toLowerCase();
    const mirrored=/^(true|yes|1|是)$/.test(mirror);
    const routeId=uuid(get('climbuuid','climbid','routeid','problemid'),b);
    const name=get('climbname','routename','problemname','name','climb','problem','线路名','线路')||routeId;
    let grade=get('grade','climbgrade','vgrade','难度');
    const difficulty=get('difficulty','difficultyid');
    if (!grade && difficulty) {
      const v=window.Routes?.model?.gradeV?.(+difficulty,b);
      grade=v===undefined?difficulty:'V'+v;
    }
    const count=Number(get('attempts','tries','bidcount','attemptcount','尝试次数')||1);
    const result=norm(get('sent','issend','isascent','success','outcome','result','status','完攀','结果')||fallback);
    const sent=/^(true|1|yes|y|ascent|flash|send|sent|repeat|redpoint|完攀|是|成功)$/.test(result);
    if (!sent && !/^(false|0|no|n|bid|attempt|tried|try|failed|fail|project|尝试|否|未完攀)$/.test(result)) return;
    if (!b || !/^\d{1,2}$/.test(rawAngle) || !validDate(at) || !name || name.length>200 ||
        grade.length>40 || !between(count,1,1000) || (mirror && !mirrored && !/^(0|false|no|否)$/.test(mirror))) return;
    const r={id:id(),name,grade,angle:+rawAngle,brand:b,url:'',tries:[]};
    if (routeId || mirrored) r.source={id:routeId,mirrored};
    if (!book.validItem(r)) return;
    return {r,count,sent,at};
  }
  function identity(r) {
    const ref=r.route||r.source;
    return JSON.stringify([r.brand,r.angle,ref?.id||r.name,!!ref?.mirrored]);
  }
  function parseFile(raw,brand='kilter',fallback='sent') {
    if (typeof raw!=='string' || raw.length>4194304) throw Error('请选择 4 MB 以内的 UTF-8 文件。');
    const text=raw.replace(/^\ufeff/,'').trim();
    let data;
    try { data=/^[{[]/.test(text)?JSON.parse(text):csv(text); }
    catch (e) { throw Error(e instanceof SyntaxError?'JSON 格式错误，请检查文件。':e.message); }
    if (data?.format===FORMAT) {
      if (!validSaved(data) || !Array.isArray(data.records) || !data.records.every(validRecord) ||
          new Set(data.records.map(r=>r.id)).size!==data.records.length) throw Error('备份内容不完整，请检查文件。');
      return {records:data.records,plans:data.plans,sessions:data.sessions,backup:true,skipped:0};
    }
    const groups=new Map();
    let skipped=0, attempts=0;
    const input=Array.isArray(data)?[[data,fallback]]:[
      [data?.ascents,'sent'],[data?.bids,'tried'],[data?.attempts,'tried'],[data?.records,fallback],
      [data?.data,fallback],[data?.logbook,fallback]];
    for (const [rows,result] of input) if (Array.isArray(rows)) for (const row of rows) {
      const value=fromRow(row,brand,result);
      if (!value) { skipped++; continue; }
      const {r,count,at,sent}=value;
      attempts+=count;
      if (attempts>50000) throw Error('一次最多导入 50,000 次尝试，请分批导入。');
      const key=identity(r), rec=groups.get(key)||r;
      for (let i=1;i<=count;i++) rec.tries.push({at,sent:sent && i===count});
      groups.set(key,rec);
    }
    if (!groups.size) throw Error('没有可导入的记录。请核对线路、角度、日期与结果列。');
    return {records:[...groups.values()],plans:[],sessions:[],backup:false,skipped};
  }
  function validRecord(r) {
    if (!book.validItem(r) || r.id.length>100 || r.name.length>500 || r.grade.length>100 ||
        !r.tries.every(t=>validDate(t.at))) return false;
    if (r.source && (typeof r.source.id!=='string' || r.source.id!==uuid(r.source.id,r.brand) ||
        typeof r.source.mirrored!=='boolean')) return false;
    const x=r.route;
    if (x===undefined) return true;
    if (!x || x.brand!==r.brand || x.angle!==r.angle || typeof x.id!=='string' ||
        !/^[a-zA-Z0-9_-]{1,120}$/.test(x.id) || typeof x.layout!=='string' || !/^[a-z0-9]+$/.test(x.layout) ||
        typeof x.frames!=='string' || x.frames.length>50000 || typeof x.name!=='string' || x.name.length>500 ||
        (x.setter!=null && typeof x.setter!=='string') ||
        (x.grade!=null && typeof x.grade!=='string' && !Number.isFinite(x.grade))) return false;
    return !window.WALLS || !!window.WALLS[x.layout]?.parse?.(x.frames);
  }
  // Multiset union preserves multi-try ascents with one source timestamp.
  // Importing the same file again never multiplies the attempt count.
  function combine(old,imported) {
    const records=old.slice();
    const lookup=new Map(old.map((r,i)=>[r.id,i]));
    const routes=new Map(), sources=new Map();
    for (const [i,r] of old.entries()) {
      const key=identity(r);
      routes.set(key,routes.has(key)?-1:i);
      if (!r.route) sources.set(key,i);
    }
    let added=0,newLines=0,duplicates=0;
    for (const r of imported.records) {
      const i=imported.backup?lookup.get(r.id):sources.get(identity(r))??routes.get(identity(r));
      if (i==null || i<0) {
        records.push({...r,tries:r.tries.slice().sort((a,b)=>a.at-b.at)});
        added+=r.tries.length; newLines++;
        continue;
      }
      const local=records[i];
      const left=local.route||local.source, right=r.route||r.source;
      if (imported.backup && (local.brand!==r.brand || local.angle!==r.angle ||
          left?.id!==right?.id || !!left?.mirrored!==!!right?.mirrored ||
          (local.route && r.route && local.route.layout!==r.route.layout))) {
        throw Error('同一记录的板型或角度有冲突，未合并。');
      }
      const tries=local.tries.slice(), remaining=new Map();
      const key=t=>String(t.at)+(t.sent?'s':'a');
      for(const t of tries) remaining.set(key(t),(remaining.get(key(t))||0)+1);
      for(const t of r.tries) {
        const n=remaining.get(key(t))||0;
        if (n) { remaining.set(key(t),n-1); duplicates++; }
        else { tries.push(t); added++; }
      }
      records[i]={...local,tries:tries.sort((a,b)=>a.at-b.at)};
      if (imported.backup && !local.route && r.route) records[i].route=r.route;
    }
    return {records,newLines,added,duplicates};
  }
  function union(old,rows,key) {
    const seen=new Set(old.map(key));
    return old.concat(rows.filter(r=>{ const k=key(r); if(seen.has(k))return false; seen.add(k); return true; }));
  }
  function onFile(raw,name='') {
    try {
      const brand=byId('brand')?.value||'kilter', fallback=byId('result')?.value||'sent';
      const imported=parseFile(raw,brand,fallback);
      const old=book.entries();
      const merged=combine(old,imported);
      const plans=union(state.plans,imported.plans,p=>JSON.stringify(p));
      const sessions=union(state.sessions,imported.sessions,s=>s.start).sort((a,b)=>b.start-a.start);
      const rows=imported.records;
      pending={old,records:merged.records,plans,sessions,snapshot};
      sheetOf('确认合并',`<p>${esc(String(name).slice(0,120))}</p>
        <div class="note">新增 ${merged.newLines} 条线路、${merged.added} 次尝试，重复 ${merged.duplicates} 次。
        ${imported.backup?'新增 '+(plans.length-state.plans.length)+' 个计划、'+(sessions.length-state.sessions.length)+' 次计时训练。':''}</div>
        ${imported.skipped?'<p class="hint">已跳过 '+imported.skipped+' 条格式不符的记录。</p>':''}
        ${rows.slice(0,3).map(r=>`<div><strong>${esc(r.name)}</strong><small>${brands[r.brand]} · ${r.angle}° · ${esc(r.grade)} · ${r.tries.length} 次尝试 · ${r.tries.filter(t=>t.sent).length} 次完攀</small></div>`).join('')}
        <small>保留现有内容。同一条线按时间和结果去重，请先核对预览。</small>`+
        btn('merge','确认导入','btn')+btn('files','取消'));
    } catch (e) { pending=null; toast(e.message||'无法读取文件。'); }
  }
  function applyImport() {
    if (!pending) return;
    const p=pending; pending=null;
    if (snapshot!==p.snapshot || JSON.stringify(book.entries())!==JSON.stringify(p.old)) {
      return toast('数据已更新，请重新导入。');
    }
    const previous=state;
    if (!save({...state,plans:p.plans,sessions:p.sessions})) return;
    if (!book.replaceRecords(p.records)) {
      save(previous); toast('导入未完成，请检查存储空间和文件格式。'); return;
    }
    closeSheet(); render(); toast('已合并训练记录');
  }
  function files() {
    pending=null;
    sheetOf('导入与备份',`<h3>导入 CSV 或 JSON</h3>
      <p>可读取 Kilter、Tension 等导出的兼容字段。每行需含线路名或 climb_uuid、角度和日期。时间支持 ISO、YYYY-MM-DD 和 Unix 时间戳。</p>
      <code>name,angle,date,grade,attempts,sent<br>Orbit,40,2026-01-20,V4,3,true</code>
      <div class="row"><label>缺省品牌<select id="tr-brand">${Object.entries(brands).map(([b,n])=>'<option value="'+b+'">'+n+'</option>').join('')}</select></label>
      <label>缺省结果<select id="tr-result"><option value="sent">完攀</option><option value="tried">尝试</option></select></label></div>
      <small>JSON 可用数组或 ascents、bids 列表。climbed_at 为日期，attempts 或 bid_count 为总次数，含最后一次完攀。先预览再保存。</small>
      ${btn('read','选择历史或备份文件','btn')}
      <h3>本机训练备份</h3><small>JSON 包含我的线路、尝试、训练计划和已结束的计时训练。请妥善保管。恢复时选择上面的文件入口。</small>
      ${btn('backup','导出训练备份')+btn('sessions','训练记录与 Strava 导出')}`);
  }
  function read() {
    if (window.Board?.readDoc) return window.Board.readDoc('training');
    const input=document.createElement('input');
    input.type='file'; input.accept='.csv,.json,.txt,.tsv';
    input.onchange=async()=>{
      const file=input.files[0];
      if (!file) return;
      if (file.size>4194304) return toast('请选择 4 MB 以内的文件。');
      try { onFile(await file.text(),file.name); } catch (_) { toast('无法打开文件。'); }
    };
    input.click();
  }
  function download(name,mime,text,share=false) {
    if (typeof TextEncoder==='function' && new TextEncoder().encode(text).length>4194304) return toast('文件超过 4 MB，无法导出。');
    if (share && window.Board?.shareDoc) return window.Board.shareDoc(name,mime,text);
    if (window.Board?.saveDoc) return window.Board.saveDoc(name,mime,text);
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([text],{type:mime}));
    a.download=name; a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  }
  function toolbar() {
    if (broken) return '<div class="hint tr-tools">本机训练计划读取失败，已有计划不会被覆盖。</div>';
    const tools=[['stats','signal','进步'],['plan','wall','计划'],['rest','clock','休息'],['files','book','数据']];
    return '<div class="tr-tools">'+tools.map(([act,icon,label])=>btn(act,ico(icon,19)+label,'')).join('')+'</div>';
  }
  function action(act,arg='') {
    const a=state.active, t=state.timer;
    try {
      switch (act) {
        case 'stats': {
          const [period,brand]=arg.split('|');
          return showStats(period?+period:30,brand);
        }
        case 'plan':return plan();
        case 'edit':return editor(arg);
        case 'save':case 'start':return savePlan(arg,act==='start');
        case 'remove':case 'deleteSession':
          return sheetOf(act==='remove'?'删除训练计划？':'删除计时训练？',
            '<p>已记录的尝试与完攀会保留。</p>'+
            btn(act==='remove'?'removePlan':'removeSession','确认删除','danger',arg)+
            btn(act==='remove'?'plan':'sessions','取消'));
        case 'removePlan':case 'removeSession': {
          const list=act==='removePlan'?'plans':'sessions';
          if (save({...state,[list]:state[list].filter((_,i)=>i!==+arg)})) list==='plans'?plan():sessions();
          return;
        }
        case 'advance':if (a && save({...state,...advance(a)})) state.timer?rest():plan(); return;
        case 'open': {
          const q=a && target(a);
          closeSheet();
          const match=q && queue(a.profile).some(r=>r.id===q.id && r.brand===q.brand && r.layout===q.layout && r.angle===q.angle);
          if (!match || !window.Routes?.trainingOpen?.(q.id,a.profile)) toast('队列或板型已变更，请重新选线。');
          return;
        }
        case 'end':return finish();
        case 'discard':return sheetOf('放弃这次计时？','<p>已记录的尝试和完攀会保留。</p>'+
          btn('discardConfirm','确认放弃','danger')+btn('plan','继续训练'));
        case 'discardConfirm':if (save({...state,active:null,timer:null})) plan(); return;
        case 'rest':return rest();
        case 'timer': {
          const n=Number(arg||byId('seconds').value);
          if (!between(n,1,3600)) return toast('请输入 1–3600 秒。');
          if (save({...state,timer:timerAt(n)})) rest();
          return;
        }
        case 'pause': {
          const ms=left(t);
          if (ms && save({...state,timer:t.pause?{...t,end:Date.now()+ms,pause:0}:{...t,pause:ms}})) rest();
          return;
        }
        case 'extend': {
          const ms=Math.min(3600000,left(t)+30000);
          if (t && save({...state,timer:{...t,pause:t.pause?ms:0,end:Date.now()+ms}})) rest();
          return;
        }
        case 'clear':if (save({...state,timer:null})) a?plan():closeSheet(); return;
        case 'sessions':return sessions();
        case 'upload':return openUrl('https://www.strava.com/upload/select');
        case 'tcx':case 'share': {
          const s=state.sessions[arg];
          return download('climbing-'+s.start+'.tcx','application/vnd.garmin.tcx+xml',tcx(s,book.entries()),act==='share');
        }
        case 'files':return files();
        case 'read':return read();
        case 'merge':return applyImport();
        case 'backup':
          return download('training-'+date(Date.now())+'.json','application/json',
            JSON.stringify({format:FORMAT,records:book.entries(),plans:state.plans,sessions:state.sessions}));
      }
    } catch (e) { toast(e.message||'无法处理训练数据，请重新打开。'); }
  }
  window.Training={toolbar,action,afterAttempt,afterUndo,onFile,
    model:{stats,advance,left,tcx,parseFile,combine,parseDate,validRecord}};
  window.addEventListener?.('storage',e=>{if (e.key===KEY || e.key===null) { load(); tick(); }});
  document.addEventListener('visibilitychange',()=>{ if (!document.hidden) { load(); tick(); } });
  load(); tick();
}());
