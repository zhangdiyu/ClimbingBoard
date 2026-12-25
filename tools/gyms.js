'use strict';
/*
 * Regenerate the offline directory:
 * node tools/gyms.js path/to/combined.geojson path/to/cities15000.txt
 * Source snapshots and licenses are documented in licenses/GYMS.txt.
 * Never publish the source files. The directory retains only venue names,
 * coarse place names, country codes, board brands and supported layout hints.
 */
function directory(geojson, citiesText) {
  const grid=new Map();
  const key=(x,y)=>Math.floor(x)+':'+Math.floor(y);
  for (const line of citiesText.split('\n')) {
    const f=line.split('\t');
    if(f.length<15)continue;
    const y=Number(f[4]),x=Number(f[5]),code=f[8],cell=key(x,y);
    if(!Number.isFinite(x+y) || !/^[A-Z]{2}$/.test(code))continue;
    if(!grid.has(cell))grid.set(cell,[]);
    grid.get(cell).push({y,x,code,city:f[2]||f[1],people:Number(f[14])});
  }
  function places(x,y) {
    const results=[];
    const scale=Math.cos(y*Math.PI/180);
    for(let i=-2;i<=2;i++)for(let j=-1;j<=1;j++) {
      for(const p of grid.get(key(x+i,y+j))||[]) {
        const dist=Math.hypot((x-p.x)*scale,y-p.y)*111.2;
        if(dist<=40)results.push({...p,dist});
      }
    }
    results.sort((a,b)=>a.dist-b.dist);
    const near=results.find(p=>p.dist<=25);
    // Nearby large-city alias for search, never claim an administrative boundary.
    const score=p=>p.people/(15+p.dist);
    const metro=near && results.filter(p=>p.code===near.code && p.people>=250000)
      .sort((a,b)=>score(b)-score(a))[0];
    return {near,metro};
  }
  function clean(s,limit) {
    const value=String(s||'').normalize('NFC').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g,' ')
      .replace(/\s+/g,' ').trim().replace(/^"(.*)"$/,'$1');
    return value.length>limit || /[<>]|https?:|www\.|(^|\w)@\w|[0-9]{7}/i.test(value)?'':value;
  }
  const records=new Map();
  for(const feature of geojson.features) {
    const p=feature.properties;
    const name=clean(p.title,112);
    if(name.length<2 || /\b(private|garage|test|homewall|residential)\b|私人|家庭|私宅|家的|^moon ?board( left| right)?$|^tension ?board$/i.test(name))continue;
    let brand,layouts=[''];
    if(p.IsCommercial===true && p['marker-color']==='#FEB91E')brand='moon';
    else if(p.description?.startsWith('Tension Board at '))brand='tension';
    else if(p.description?.startsWith('Kilter Board at ') && p.is_listed!==0 && p.is_listed!==false) {
      const walls=(p.walls||[]).filter(w=>w.is_listed===1 && /^Kilter Board (Original|Homewall)$/.test(w.product_name));
      if(!walls.length)continue;
      brand='kilter';
      // Match product, wall size and complete hold set. See HOLDS.md.
      layouts=walls.map(w=>{
        if(w.product_name==='Kilter Board Homewall')return w.product_layout_uuid==='25'&&w.accumulated_hold_set_value===15?'kh':'';
        return w.accumulated_hold_set_value===3?({10:'ko',28:'k16',8:'k8',7:'k14'})[w.product_layout_uuid]||'':'';
      });
    } else continue;
    const [x,y]=feature.geometry.coordinates;
    if(!Number.isFinite(x+y)||Math.abs(x)>180||Math.abs(y)>90)continue;
    const {near,metro}=places(x,y);
    const city=clean(p.city,72);
    const code=near?.code||(/^[A-Z]{2}$/.test(p.country)?p.country:'');
    if(!city&&!near)continue;
    const area=city||near.city;
    const alias=metro && !city && !area.toLowerCase().includes(metro.city.toLowerCase())?metro.city:'';
    for(const layout of new Set(layouts)){
      const row=[brand,name,code,area,layout,city?0:1,alias];
      records.set(JSON.stringify(row).toLowerCase(),row);
    }
  }
  const keyFor=r=>[r[2]==='CN'?'0':r[2],r[3],r[1],r[0],r[4]].join('\n').toLowerCase();
  return [...records.values()].sort((a,b)=>keyFor(a)<keyFor(b)?-1:keyFor(a)>keyFor(b)?1:0);
}

if (typeof module!=='undefined') {
  module.exports=directory;
  if(require.main===module) {
    const fs=require('node:fs'),path=require('node:path');
    if(process.argv.length!==4)throw Error('Usage: node tools/gyms.js combined.geojson cities15000.txt');
    const rows=directory(JSON.parse(fs.readFileSync(process.argv[2],'utf8')),fs.readFileSync(process.argv[3],'utf8'));
    if(rows.length<1500 || !['kilter','moon','tension'].every(b=>rows.some(r=>r[0]===b)))throw Error('Unexpected directory format');
    const file=path.join(__dirname,'../assets/gyms.js');
    const text=fs.readFileSync(file,'utf8');
    const data=JSON.stringify(rows).replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');
    if(!/^const records=.*;$/m.test(text))throw Error('No records marker');
    fs.writeFileSync(file,text.replace(/^const records=.*;$/m,()=>'const records='+data+';'));
    console.log(rows.length,'entries,',new Set(rows.map(r=>r[2]).filter(Boolean)).size,'region codes');
  }
}
