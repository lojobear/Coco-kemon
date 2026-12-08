import {STAGES,stageAt} from './physics.js';

// Screen-space cue sits above the acrylic and matches the projected capsule center.
export function followDrop(mount){
 const stagebar=document.querySelector('#stages'),stageLabel=document.querySelector('#section');
 const names=Array.from(stagebar.children);let step=-1,points=[],prior=0,visible=false;
 const layer=document.createElement('canvas');
 const ctx=layer.getContext('2d');
 if(!ctx) return {draw(){},reset(){},clear(){},land(){}};
 layer.className='trace';layer.setAttribute('aria-hidden','true');mount.append(layer);
 function resize(){
   const d=Math.min(2,devicePixelRatio||1);layer.width=Math.round(mount.clientWidth*d);layer.height=Math.round(mount.clientHeight*d);ctx.setTransform(d,0,0,d,0,0);
 }
 new ResizeObserver(resize).observe(mount);resize();
 function section(i){
   if(i===step)return;
   step=i;stageLabel.textContent=i<0?'Ready at the gate':STAGES[i];
   for(const [j,n] of names.entries()){
     n.dataset.state=j===i?'current':j<i?'passed':'waiting';
     if(j===i)n.setAttribute('aria-current','step');else n.removeAttribute('aria-current');
   }
 }
 function erase(){ctx.clearRect(0,0,mount.clientWidth,mount.clientHeight);}
 return {
   reset(){points=[];prior=-1000;visible=true;section(0);},
   clear(){visible=false;erase();},
   land(){section(4);visible=false;points=[];erase();stageLabel.textContent='In the tray';},
   draw(x,y,r,height,now,active){
     erase();
     if(visible&&active){
       section(Math.max(step,stageAt(height)));
       if(now-prior>=37){points.push({x,y,time:now});prior=now;}
       points=points.filter(p=>now-p.time<285);
       for(const p of points){const opacity=(1-(now-p.time)/285)*.74;
         ctx.beginPath();ctx.arc(p.x,p.y,1.65+opacity,0,Math.PI*2);ctx.fillStyle='rgba(255,245,203,'+opacity+')';ctx.fill();
       }
     }
     // Small double outline with a light rim and dark separation, readable on any shell.
     ctx.beginPath();ctx.arc(x,y,r+2.5,0,Math.PI*2);ctx.lineWidth=4;ctx.strokeStyle='#1d1525de';ctx.stroke();
     ctx.lineWidth=1.7;ctx.strokeStyle='#fff1b7';ctx.stroke();
   }
 };
}
