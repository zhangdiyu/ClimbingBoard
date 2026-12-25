'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const file=fs.readFileSync('assets/gyms.js','utf8');
assert(!/<\/script/i.test(file));
const rows=JSON.parse(file.match(/^const records=(.+);$/m)[1]);
const listeners={},elements={},stored={};
let markup='',selected;
const context={
  window:{},document:{addEventListener:(name,fn)=>{listeners[name]=fn;}},
  localStorage:{getItem:k=>stored[k],setItem:(k,v)=>{stored[k]=v;}},
  esc:s=>String(s).replace(/</g,'&lt;'),ico:()=>'',sheet:(title,body)=>{markup=body;},
  $:id=>elements[id]||(elements[id]={}),editBoard:(brand,{gym})=>{selected=gym;}
};
vm.runInNewContext(fs.readFileSync('assets/catalog.js','utf8'),context);
context.layoutBy=id=>context.window.CATALOG.layouts.find(v=>v.id===id);
assert(rows.length>2000);
for (const [brand,name,code,area,layout,approx,metro] of rows){
  assert(['kilter','tension','moon'].includes(brand));
  assert(name && area && !/[<>]/.test(name+area+metro));
  assert(!code||/^[A-Z]{2}$/.test(code));
  if(layout)assert.equal(context.layoutBy(layout).brand,brand);
  assert([0,1].includes(approx));
}
vm.runInNewContext(file,context);
context.window.GymDirectory.open();
assert(markup.includes('全球岩馆') && markup.includes('hangtime-climbing-boards'));
const search=value=>listeners.input({target:{id:'globalSearch',value}});
const click=(gym,value='')=>listeners.click({target:{closest:()=>({dataset:{gym,value}})}});
const html=()=>elements['#globalRows'].innerHTML;
search('上海');
assert(html().includes('Beta Boulders'));
click('brand','tension');
assert(!html().includes('Kilter') && html().includes('PINK BOULDERING'));
click('reset');search('shanghai beta jingan');
const entry=html().match(/data-gym="pick" data-value="(\d+)"/)[1];
click('star',entry);
click('saved');
assert(html().includes('取消收藏'));
click('pick',entry);
assert.equal(selected.layout,'k8');
assert.equal(selected.brand,'kilter');
click('star',entry);
assert(html().includes('没有匹配的收藏'));

// The generator discards non-commercial MoonBoards and irrelevant metadata.
const generate=require('../tools/gyms.js');
const venue={type:'Feature',geometry:{coordinates:[121.5,31.22]},properties:{
  title:'Example Climbing',IsCommercial:false,'marker-color':'#FEB91E',description:'test',serial_number:'not-for-export'
}};
const cities='123\tShanghai\tShanghai\t\t31.22\t121.5\tP\tPPLA\tCN\t\t\t\t\t\t12345678';
assert.equal(generate({features:[venue]},cities).length,0);
venue.properties.IsCommercial=true;
assert.deepEqual(generate({features:[venue,venue]},cities),[['moon','Example Climbing','CN','Shanghai','',1,'']]);
console.log('Offline gym directory, filters, favorites and layout suggestions OK');

