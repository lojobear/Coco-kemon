import {LABELS} from './marble.js';
const bound=new WeakMap();
export function installGates(sim,doc=document){
 if(bound.has(doc)){const api=bound.get(doc);api.use(sim);return api;}
 const left=doc.getElementById('nudgeLeft'),right=doc.getElementById('nudgeRight'),readout=doc.getElementById('nudgeCount');
 let b=null,preflight=0,gate=sim,old='';
 function update(){
  const i=b?.pending??0,done=i>=2,val=b?b.choices[i]:preflight,labels=LABELS[Math.min(i,1)];
  const text=done?'Both gates passed':i===0?'Upper fork':'Lower fork',summary=done?text:text+' · '+(!val?'Random':labels[val<0?0:1]);
  const key=summary+' '+val+' '+done;
  if(old===key)return;old=key;
  left.disabled=right.disabled=done;
  left.textContent=labels[0];right.textContent=labels[1];
  left.setAttribute('aria-pressed',String(!done&&val===-1));right.setAttribute('aria-pressed',String(!done&&val===1));
  readout.textContent=summary;
 }
 function choose(dir){
  if(!b)preflight=preflight===dir?0:dir;
  else if(!gate.select(b,b.choices[b.pending]===dir?0:dir))return false;
  update();return true;
 }
 left.onclick=()=>choose(-1);right.onclick=()=>choose(1);
 doc.addEventListener('keydown',e=>{
  if(e.repeat||e.defaultPrevented||e.ctrlKey||e.metaKey||e.altKey||e.target?.matches?.('input,textarea,select')||e.target?.isContentEditable||e.target?.closest?.('dialog'))return;
  const dir=e.key==='ArrowLeft'?-1:e.key==='ArrowRight'?1:0;if(dir&&choose(dir))e.preventDefault();
 });
 const api={use(sim){gate=sim;b=null;update();},start(x){b=x;gate.select(b,preflight);preflight=0;update();},end(){b=null;update();},update};
 bound.set(doc,api);update();return api;
}
