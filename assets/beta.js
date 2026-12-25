(function(){
'use strict';
let key='',items=[],urls=[];
const hosts=/(^|\.)(boardsesh\.com|youtube\.com|youtu\.be|instagram\.com|bilibili\.com|b23\.tv)$/;
function valid(str){
  try{
    const u=new URL(str);
    return u.protocol==='https:'&&!u.port&&!u.username&&!u.password&&hosts.test(u.hostname)&&u.href.length<1800?u.href:'';
  }catch(_){return '';}
}
function climb(profile,r){
  if(r.custom||!/^[A-Za-z0-9-]{8,128}$/.test(r.id))return '';
  const slug=r.name.toLowerCase().replace(/['’]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'climb';
  return `https://www.boardsesh.com/${layoutBy(profile.layout).path}/${profile.angle}/view/${slug}-${r.id}`;
}
function open(p,r){
  key=`cb.video.v1.${p.layout}.${p.angle}.${r.id}`;
  try{items=JSON.parse(localStorage.getItem(key)||'[]').filter(valid);}catch(_){items=[];}
  const query=encodeURIComponent([names[p.brand],r.name,p.angle+'°','beta'].join(' '));
  urls=[climb(p,r),'https://search.bilibili.com/all?keyword='+query,'https://www.youtube.com/results?search_query='+query];
  const show=()=>{
    sheet('Beta 视频',`<div class="stack"><h3 class="break">${esc(r.name)} · ${p.angle}°</h3>
      ${urls[0]?button('beta-open','查看这条线的 Boardsesh 页面','btn','0')+'<small>在页面中查找 Beta videos。部分线路还没有视频，播放可能需要登录视频平台。</small>':''}
      <div class="row">${button('beta-open','搜哔哩哔哩','minor','1')+button('beta-open','搜 YouTube','minor','2')}</div>
      <small>点开才联网。搜索会将线路名、品牌和角度发给所选平台。关闭页面即可继续训练。</small>
      <div class="row"><input id="betaUrl" type="url" maxlength="1799" placeholder="粘贴视频 https 链接" aria-label="视频链接">${button('beta-save','存到本机','compact')}</div>
      ${items.map((u,i)=>`<div class="spread">${button('beta-open',esc(new URL(u).hostname)+' · '+(i+1),'text',String(i+3))}${button('beta-remove','移除','text',i)}</div>`).join('')}
      <small>支持 Boardsesh、哔哩哔哩、YouTube 和 Instagram。</small></div>`,'video');
  };
  show();
  window.Beta.action=(a,v)=>{
    if(modal!=='video')return;
    if(a==='beta-open'){
      const url=valid(urls.concat(items)[Number(v)]);if(!url)return;
      if(window.Board?.video){stopAll();Board.video(url);}else openUrl(url);
      return;
    }
    const next=items.slice();
    if(a==='beta-save'){
      const u=valid($('#betaUrl').value.trim());
      if(!u)return toast('请填写受支持的视频网址');
      if(next.includes(u))return toast('已收藏该视频');
      next.push(u);
    }else if(a==='beta-remove')next.splice(Number(v),1);
    else return;
    try{localStorage.setItem(key,JSON.stringify(next));items=next;show();}catch(_){toast('没有足够的本机空间');}
  };
}
window.Beta={open,climb,valid};
})();
