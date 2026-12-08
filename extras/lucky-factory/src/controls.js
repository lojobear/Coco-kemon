import { NUDGE_LIMIT,canNudge,nudgeCapsule } from './physics.js';

const instances=new WeakMap();
/** Bind once per document so switching from WebGL to Canvas never installs duplicate listeners. */
export function installNudges(doc=document){
 if(instances.has(doc))return instances.get(doc);
 const left=doc.getElementById('nudgeLeft'),right=doc.getElementById('nudgeRight'),readout=doc.getElementById('nudgeCount');
 let body=null,remaining=NUDGE_LIMIT,previous='';
 function update(){
  const ready=canNudge(body)&&remaining>0;
  const text=body?remaining+' / '+NUDGE_LIMIT+' left':NUDGE_LIMIT+' per drop';
  const state=(ready?'ready':body&&remaining>0?'wait':'off')+' '+text;
  if(state===previous)return;
  previous=state;
  if(left)left.disabled=!ready;
  if(right)right.disabled=!ready;
  if(readout){readout.textContent=text;readout.dataset.ready=String(ready);}
 }
 function nudge(dir){
  if(remaining<=0||!nudgeCapsule(body,dir))return false;
  remaining--;update();return true;
 }
 left?.addEventListener('click',()=>nudge(-1));
 right?.addEventListener('click',()=>nudge(1));
 doc.addEventListener('keydown',event=>{
  if(event.repeat||event.defaultPrevented||event.ctrlKey||event.metaKey||event.altKey)return;
  const focused=event.target;
  if(focused?.isContentEditable||focused?.matches?.('input,select,textarea')||focused?.closest?.('dialog'))return;
  const side=event.key==='ArrowLeft'?-1:event.key==='ArrowRight'?1:0;
  if(side&&nudge(side))event.preventDefault();
 });
 const api={
  start(activeBody){body=activeBody;remaining=NUDGE_LIMIT;update();},
  end(){body=null;remaining=NUDGE_LIMIT;update();},
  update,
 };
 instances.set(doc,api);update();return api;
}
