import {mintToken,reward,readRecords,cleanInspiration,paintIcon,RARITIES} from './rewards.js';

export function mountCollection(doc=document){
 const el=id=>doc.getElementById(id);
 const display=el('prize'),name=el('prizeName'),image=el('prizeImage'),summary=el('prizeSummary'),grid=el('collectGrid'),filter=el('findCollect'),rarity=el('rarityFilter'),count=el('collectCount'),file=el('specimenPng');
 const noStorage=el('localHint'),dialog=el('specimen'),older=el('older'),newer=el('newer');
 const key='lucky-factory.rewards.v1',pageSize=12,items=new Map(),icons=new Map();
 let page=0,seeds=[],records=new Map(),inspirations=[],serial=0n,latest='',persist=true,urlTimer=0;
 function load(){
  try{return readRecords(localStorage.getItem(key));}
  catch{persist=false;warn();return [];}
 }
 function warn(){noStorage.textContent='This browser could not save new finds. Keep the page open or download the sprites you want to keep.';}

 function importRecords(next){
  for(const x of next)if(!records.has(x.seed)){records.set(x.seed,x);if(x.serial){const n=BigInt(x.serial);if(n>serial)serial=n;}}
  seeds=[...records.keys()];
 }
 function get(seed){if(!items.has(seed)){const r=records.get(seed);items.set(seed,reward(seed,r?.edition,r?.inspiration,r?.serial));}return items.get(seed);}
 const recipe=el('recipeMode');const host=window.parent;
 window.addEventListener('message',e=>{
   if(host===window||e.source!==host||e.origin!==window.location.origin||e.data?.type!=='boop-lucky-inspiration'||!Array.isArray(e.data.names))return;
   inspirations=[...new Set(e.data.names.slice(0,100).map(cleanInspiration).filter(Boolean))];
   recipe.hidden=false;recipe.textContent=inspirations.length?'Mix mode: some new prizes borrow a detail from your finds.':'Surprise mode: prizes come from the whole factory.';
 });

 function art(seed){
  if(!icons.has(seed)){
   if(icons.size>=72)icons.delete(icons.keys().next().value);
   icons.set(seed,paintIcon(get(seed)).toDataURL('image/png'));
  }
  return icons.get(seed);
 }
 function detail(seed){
  const x=get(seed);
  el('specimenImg').src=art(seed);el('specimenTitle').textContent=x.name;el('specimenRarity').textContent=x.rarity;
  el('specimenMeta').textContent=x.origin+' · '+x.mark+' marks'+(x.inspiration?' · Inspired by '+x.inspiration:'');el('specimenId').textContent='Specimen '+x.seed.slice(0,8).toUpperCase();
  const recipe=el('buildRecipe'),list=el('buildParts');recipe.hidden=!x.build.length;list.replaceChildren(...x.build.map((z,i)=>{
   const li=doc.createElement('li');li.textContent=(i===0?'Start with a ':z.join+' a ')+z.part;return li;
  }));
  file.href=paintIcon(x,256).toDataURL('image/png');
  file.download=x.name.toLowerCase().replace(/[^a-z0-9]+/g,'-')+'-'+x.seed.slice(0,8)+'.png';
  if(!dialog.open)dialog.showModal();
 }
 function card(seed){
  const x=get(seed),b=doc.createElement('button');b.type='button';b.className='collect-card';b.dataset.rare=x.rarity;
  const im=doc.createElement('img');im.alt='';im.src=art(seed);im.width=70;im.height=70;
  const text=doc.createElement('b');text.textContent=x.name;
  const subt=doc.createElement('span');subt.textContent=x.rarity+' · '+x.origin;b.append(im,text,subt);
  b.onclick=()=>detail(seed);return b;
 }
 function render(){
  const q=filter.value.trim().toLocaleLowerCase(),r=rarity.value;
  const match=seeds.filter(s=>{
   if(!q&&!r)return true;const x=get(s);
   return (!r||x.rarity===r)&&(!q||[x.name,x.origin,x.mark,x.seed,x.inspiration].some(v=>v.toLocaleLowerCase().includes(q)));
  }).reverse();
  const max=Math.max(0,Math.ceil(match.length/pageSize)-1);page=Math.min(page,max);
  const start=page*pageSize;grid.replaceChildren(...match.slice(start,start+pageSize).map(card));
  if(!match.length){
   const p=doc.createElement('p');p.className='empty-state';p.textContent=seeds.length?'No specimens match those filters.':'Your shelf is empty. One pull will fix that.';grid.append(p);
  }
  count.textContent=seeds.length+' '+(seeds.length===1?'find':'finds');
  el('pageNumber').textContent=match.length?(start+1)+'–'+Math.min(start+pageSize,match.length)+' of '+match.length:'';
  newer.disabled=page<=0;older.disabled=page>=max;el('collectionPages').hidden=max===0;
 }
 function show(seed){
  latest=seed;const item=get(seed);
  image.src=art(seed);name.textContent=item.name;summary.textContent=item.rarity+' · '+item.origin;display.dataset.revealed='true';display.dataset.rare=item.rarity;el('inspectPrize').hidden=false;
  return item;
 }
 importRecords(load());
 if(seeds.length)show(seeds.at(-1));render();
 el('comboCount').textContent='Every pull assembles a specimen. There’s no fixed catalog or maximum recipe size.';
 for(const r of RARITIES){const o=doc.createElement('option');o.value=r;o.textContent=r;rarity.append(o);}
 filter.addEventListener('input',()=>{clearTimeout(urlTimer);urlTimer=setTimeout(()=>{page=0;render();},160);});
 rarity.addEventListener('change',()=>{page=0;render();});
 older.onclick=()=>{page++;render();};newer.onclick=()=>{page--;render();};
 el('inspectPrize').onclick=()=>{if(latest)detail(latest);};
 el('closeSpecimen').onclick=()=>dialog.close();
 window.addEventListener('storage',e=>{if(e.key!==key)return;importRecords(readRecords(e.newValue));render();});
 return {
   rolling(){name.textContent='Sealed capsule';summary.textContent='Opens in the tray';display.dataset.revealed='false';el('inspectPrize').hidden=true;},
   stopped(){if(latest)show(latest);else{name.textContent='Nothing in the tray yet';summary.textContent='';}},
   award(){
    if(persist)importRecords(load());
    let seed;do{seed=mintToken();}while(records.has(seed));
    const inspiration=inspirations.length&&Math.random()<.65?inspirations[Math.floor(Math.random()*inspirations.length)]:'';
    importRecords([{seed,edition:3,inspiration,serial:String(serial+1n)}]);
    if(persist){try{localStorage.setItem(key,JSON.stringify({v:2,records:[...records.values()]}));}catch{persist=false;warn();}}
    const item=show(seed);page=0;render();return item;
   }
 };
}
