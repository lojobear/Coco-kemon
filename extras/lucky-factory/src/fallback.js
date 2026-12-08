import {followDrop} from './follow.js';
import {installNudges} from './controls.js';
import {capsuleWorld,PEGS,GUIDES,STEP,CLOCK,DROP_LIMIT,finishStep,spin} from './physics.js';

export function boot2D(colors,collection){
 const $=s=>document.querySelector(s),m=$('#machine'),pull=$('#pull'),motion=$('#motion'),sound=$('#sound'),status=$('#status'),counter=$('#counter');
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
 if(!ctx){status.textContent='Graphics aren’t available in this browser.';return;}
 canvas.setAttribute('role','img');canvas.setAttribute('aria-label','Lucky Factory capsule machine');m.append(canvas);
 const trace=followDrop(m),steering=installNudges();let hold=0;
 const sim=capsuleWorld();let width,height,active=false,body,t=0,acc=0,prior=0,index=-1,hit=0,maxSpin=0,progressState={},crank=0;
 let slow=matchMedia('(prefers-reduced-motion: reduce)').matches,muted=true,audio,last=0;
 const icon=(i)=>{
   const c=document.createElement('canvas');c.width=c.height=52;const g=c.getContext('2d');
   const s=colors[i];s.pattern.forEach((r,y)=>[...r].forEach((p,x)=>{if(s.colors[p]){g.fillStyle=s.colors[p];g.fillRect(2+x*6,5+y*6,6,6);}}));return c;
 };
 const icons=colors.map((_,i)=>icon(i)),hex=c=>'#'+c.toString(16).padStart(6,'0');
 function size(){width=m.clientWidth;height=m.clientHeight;const d=Math.min(1.7,devicePixelRatio||1);canvas.width=width*d;canvas.height=height*d;ctx.setTransform(d,0,0,d,0,0);}
 new ResizeObserver(size).observe(m);size();
 const color=(x1,y1,x2,y2,stops)=>{const g=ctx.createLinearGradient(x1,y1,x2,y2);stops.forEach(([v,c])=>g.addColorStop(v,c));return g;};
 const rad=(x,y,r,stops)=>{const g=ctx.createRadialGradient(x-r*.29,y-r*.35,r*.12,x,y,r);stops.forEach(([v,c])=>g.addColorStop(v,c));return g;};
 const box=(x,y,w,h,r,fill)=>{ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fillStyle=fill;ctx.fill();};
 const dot=(x,y,r,c)=>{ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=c;ctx.fill();};
 function capsule(x,y,i,a=0,tilt=0){
   ctx.save();ctx.translate(x,y);ctx.rotate(a);ctx.scale(1-.085*Math.abs(tilt),1);
   const s=colors[i],base=hex(s.base),tint=hex(s.tint),r=.25;
   ctx.shadowBlur=.12;ctx.shadowColor='#49263460';ctx.shadowOffsetY=.04;
   ctx.beginPath();ctx.ellipse(0,0,r,.243,0,0,Math.PI*2);
   ctx.fillStyle=rad(0,0,r,[[0,'#ffffffd9'],[.27,tint+'b2'],[.8,tint+'89'],[1,'#8f56859e']]);ctx.fill();ctx.shadowBlur=0;ctx.shadowOffsetY=0;
   ctx.save();ctx.beginPath();ctx.ellipse(0,0,r,.243,0,0,Math.PI*2);ctx.clip();
   ctx.imageSmoothingEnabled=false;ctx.drawImage(icons[i],-.108,-.172,.216,.216);
   ctx.fillStyle=rad(.01,.067,.27,[[0,tint],[.39,base],[.90,s.ink],[1,s.ink]]);
   ctx.beginPath();ctx.moveTo(-r,.012);ctx.quadraticCurveTo(0,.1,r,.012);ctx.ellipse(0,0,r,.243,0,.05,Math.PI-.05);ctx.closePath();ctx.fill();
   ctx.strokeStyle='#ffffff84';ctx.lineWidth=.017;ctx.beginPath();ctx.moveTo(-.24,.000);ctx.quadraticCurveTo(0,.062,.245,.0);ctx.stroke();
   ctx.strokeStyle='#fffffff0';ctx.lineWidth=.024;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(-.153,-.149);ctx.quadraticCurveTo(-.093,-.205,-.02,-.194);ctx.stroke();
   ctx.restore();ctx.strokeStyle='#65283b75';ctx.lineWidth=.009;ctx.beginPath();ctx.ellipse(0,0,r,.243,0,0,Math.PI*2);ctx.stroke();ctx.restore();
 }
 function render(now){
   const unit=Math.min(width/5.92,height/9.87),Y=y=>9.80-y,origin=(height-9.75*unit)*.47;
   ctx.clearRect(0,0,width,height);
   const dark=rad(width*.50,height*.48,Math.max(width,height)*.68,[[0,'#312744'],[.73,'#151325'],[1,'#100d18']]);
   ctx.fillStyle=dark;ctx.fillRect(0,0,width,height);
   ctx.save();
   // A cool key and a warm rim light give compatibility mode the same theater palette.
   for(const [sx,ex,sh] of [[.15,.65,'#94b5ff'],[.84,.36,'#e67b95']]){
    ctx.beginPath();ctx.moveTo(width*sx,0);ctx.lineTo(width*(ex-.32),height*.93);ctx.lineTo(width*(ex+.32),height*.93);ctx.closePath();
    ctx.fillStyle=color(width*sx,0,width*ex,height*.95,[[0,sh+'58'],[.56,sh+'17'],[1,sh+'00']]);ctx.fill();
   }
   const glow=ctx.createRadialGradient(width*.5,height*.93,0,width*.5,height*.93,width*.52);
   glow.addColorStop(0,'#ffb86b30');glow.addColorStop(1,'#ffb86b00');ctx.fillStyle=glow;
   ctx.save();ctx.translate(0,height*.93);ctx.scale(1,.35);ctx.translate(0,-height*.93);ctx.fillRect(0,height*.55,width,height);ctx.restore();
   ctx.restore();
   ctx.save();ctx.translate(width*.5,origin);ctx.scale(unit,unit);
   ctx.scale(1,1);
   box(-2.86,.29,5.72,9.42,.36,color(-2.86,0,2.86,0,[[0,'#46182d'],[.10,'#b95d81'],[.27,'#8e294e'],[.80,'#7c284b'],[.94,'#cb4f67'],[1,'#632037']]));
   box(-2.68,.45,5.36,8.94,.27,'#882b48');
   box(-2.50,1.10,5,8.05,.20,color(-2.5,1.1,2.5,8,[[0,'#8b6258'],[.09,'#d5af87'],[.27,'#fff1cb'],[.70,'#ebc998'],[1,'#b88465']]));
   box(-2.30,1.24,4.6,7.69,.13,color(-2.3,1.24,1.9,8,[[0,'#e4c29b'],[.16,'#f7e1b4'],[.59,'#f8dfb8'],[1,'#d6ac8a']]));
   for(const [y,h,fill] of [[1.82,1.81,'#33273c'],[3.64,2.17,'#23494b'],[5.82,1.91,'#33273c']])
     box(-2.29,y,4.58,h,.07,color(-2.29,0,2.29,0,[[0,'#212232'],[.17,fill],[.85,fill],[1,'#262030']]));
   ctx.save();ctx.globalAlpha=.21;ctx.strokeStyle='#e2c3a0';ctx.lineWidth=.008;
   for(let i=0;i<44;i++){const yy=1.32+i*.172;ctx.beginPath();ctx.moveTo(-2.24,yy);ctx.lineTo(2.24,yy);ctx.stroke();}
   ctx.restore();
   box(-2.49,1.14,.105,7.89,.045,'#f8dca0');box(2.384,1.14,.105,7.89,.045,'#f6d59c');
   box(-2.52,.38,5.04,.79,.16,color(0,.38,0,1.17,[[0,'#f7d398'],[.22,'#a67957'],[.57,'#fce8b8'],[1,'#ac7956']]));
   box(-2.40,.47,4.80,.58,.13,'#6d2345');ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#fff0cc';ctx.font='900 .33px system-ui';ctx.fillText('LUCKY FACTORY',0,.77);
   for(const sx of [-1,1]){
    for(const y of [.77,1.32,3.03,5.1,7.3,8.67]){dot(sx*2.49,y,.063,rad(sx*2.49,y,.07,[[0,'#fff'],[.55,'#b3a08d'],[1,'#543440']]));ctx.strokeStyle='#67534b';ctx.lineWidth=.011;ctx.beginPath();ctx.moveTo(sx*2.49-.027,y-.010);ctx.lineTo(sx*2.49+.027,y+.01);ctx.stroke();}
    }
   for(const g of GUIDES){ctx.save();ctx.translate(g.x,Y(g.y));ctx.rotate(-g.a);box(-g.w/2,-g.h/2,g.w,g.h,.031,color(0,-.07,0,.075,[[0,'#fff1cd'],[.29,'#bd9a60'],[.46,g.kind==='rail'?'#549e92':'#a3877e'],[1,'#51405d']]));ctx.restore();}
   for(const p of PEGS){const yy=Y(p.y);dot(p.x+.035,yy+.045,p.r*1.20,'#7d5a63a1');if(p.kind==='bumper'){dot(p.x,yy,p.r+.075,'#ffb15720');dot(p.x,yy,p.r+.044,'#f9b872');}dot(p.x,yy,p.r,rad(p.x,yy,p.r,[[0,'#fffdf0'],[.24,'#ead4be'],[.60,'#9a887f'],[.88,'#52485a'],[1,'#2c243b']]));}
   for(const rotor of sim.rotors){
    const q=rotor.body.quaternion;
    const a=2*Math.atan2(q.z,q.w);
    ctx.save();ctx.translate(rotor.x,Y(rotor.y));
    dot(0,0,.18,rad(0,0,.19,[[0,'#342638'],[.67,'#68364d'],[1,'#211b30']]));
    ctx.rotate(-a);
    box(-rotor.w/2-.018,-rotor.h*.58,rotor.w+.036,rotor.h*1.15,.035,'#532d48');
    box(-rotor.w/2,-rotor.h*.43,rotor.w,rotor.h*.85,.025,color(0,-.08,0,.075,[[0,'#ffedc4'],[.28,'#d79a62'],[.70,'#805466'],[1,'#533047']]));
    for(const x of [-.24,.24]){dot(x,0,.052,'#fcbb72');dot(x-.010,-.012,.019,'#fff2c3');}
    dot(0,0,.080,rad(0,0,.081,[[0,'#fff6d6'],[.54,'#a88b8d'],[1,'#483a51']]));
    ctx.restore();
   }
   box(-2.20,Y(8.05),1.79,.081,.03,'#9e6662');box(.41,Y(8.05),1.81,.081,.03,'#9e6662');
   [[-1.84,.22,0],[-1.34,-.27,1],[-.83,.33,2],[.83,.4,3],[1.34,-.21,1],[1.85,.21,0]].forEach(([x,a,i])=>{ctx.save();ctx.translate(x,Y(8.33));ctx.scale(.81,.81);capsule(0,0,i,a,a);ctx.restore();});
   box(-2.56,Y(.72),5.12,.70,.16,color(-2.56,0,2.56,0,[[0,'#57162f'],[.15,'#c54462'],[.63,'#b13757'],[1,'#6d213b']]));
   box(-1.08,Y(.86),2.16,.52,.10,'#261e32');
   box(-1.10,Y(.49),2.20,.10,.045,color(0,Y(.49),0,Y(.34),[[0,'#e0cea9'],[.47,'#98787e'],[1,'#4d3748']]));
   box(-2.84,9.57,5.68,.13,.055,color(0,9.57,0,9.70,[[0,'#e8cbae'],[1,'#5b3745']]));
   let projected;
   if(body){
     const q=body.quaternion;const principal=Math.atan2(2*(q.w*q.z+q.x*q.y),1-2*(q.y*q.y+q.z*q.z));
     const x=body.position.x+body.position.z*.16,y=Y(body.position.y)-body.position.z*.095;
     capsule(x,y,index,-principal,q.x);projected=[width*.5+x*unit,origin+y*unit,.25*unit,body.position.y];
   }
   ctx.save();ctx.translate(1.92,Y(.72));ctx.rotate(-Math.sin(Math.min(1,crank)*Math.PI)*1.27);
   dot(0,0,.27,rad(0,0,.27,[[0,'#f3eece'],[.57,'#c1aa8f'],[.89,'#76585f'],[1,'#583449']]));
   dot(0,0,.183,'#752740');box(-.055,-.075,.49,.14,.052,color(0,-.075,0,.07,[[0,'#fff6d5'],[.40,'#cfbfa7'],[1,'#947781']]));
   dot(.384,-.002,.11,'#412b40');dot(.356,-.027,.054,'#80556a');ctx.restore();
   box(-2.14,Y(.76),.45,.27,.064,'#bda69c');box(-2.027,Y(.68),.21,.034,.016,'#593646');
   ctx.beginPath();ctx.moveTo(-2.21,1.23);ctx.lineTo(-1.96,1.23);ctx.lineTo(-.03,8.05);ctx.lineTo(-.24,8.05);ctx.closePath();ctx.fillStyle='#fffaf122';ctx.fill();
   ctx.restore();
   if(projected)trace.draw(...projected,now,active);
 }
 function switchSlow(v){slow=v;motion.textContent=v?'Slow motion on':'Slow motion';motion.setAttribute('aria-pressed',String(v));}
 switchSlow(slow);motion.onclick=()=>switchSlow(!slow);
 sound.onclick=()=>{try{audio??=new (window.AudioContext||window.webkitAudioContext)();muted=!muted;if(!muted)void audio.resume().catch(()=>{});sound.textContent=muted?'Sound off':'Sound on';sound.setAttribute('aria-pressed',String(!muted));}catch{status.textContent='Sound isn’t available here.';}};
 function tick(v){
   if(muted||!audio||audio.state!=='running'||audio.currentTime-last<.072)return;last=audio.currentTime;
   const o=audio.createOscillator(),g=audio.createGain();o.type='triangle';o.frequency.setValueAtTime(420+Math.min(730,v*17),last);o.frequency.exponentialRampToValueAtTime(260,last+.066);
   g.gain.setValueAtTime(Math.min(.050,.006+v*.001),last);g.gain.exponentialRampToValueAtTime(.0001,last+.072);o.connect(g);g.connect(audio.destination);o.start(last);o.stop(last+.075);
 }
 function start(){
   if(active)return; if(body)sim.remove(body);
   active=true;hold=.52;trace.reset();acc=0;t=0;hit=0;maxSpin=0;progressState={};crank=.002;index=Math.floor(Math.random()*colors.length);
   body=sim.release({x:(Math.random()-.5)*.44,vx:(Math.random()-.5)*1.7,z:(Math.random()-.5)*.125,roll:(Math.random()-.5)*.55,omega:(Math.random()-.5)*3.8});
   steering.start(body);
   body.addEventListener('collide',e=>{if(!active)return;const v=Math.abs(e.contact.getImpactVelocityAlongNormal());if(v<1.10)return;if(e.body.isPeg){hit++;counter.textContent=String(hit);}tick(v);});
   counter.textContent='0';status.textContent='Capsule in motion';pull.textContent='Capsule rolling…';pull.disabled=true;collection.rolling();m.dataset.drop='rolling';m.dataset.hits='0';
 }
 function settled(){
   if(!active)return;active=false;steering.end();trace.land();pull.disabled=false;pull.textContent='Pull again';m.dataset.drop='settled';m.dataset.hits=String(hit);m.dataset.elapsed=t.toFixed(2);m.dataset.spin=maxSpin.toFixed(2);
   const item=collection.award();status.textContent=`${item.name} discovered after ${hit} hits`;
 }
 pull.onclick=start;status.textContent='Machine ready';pull.disabled=false;m.dataset.drop='ready';m.dataset.renderer='canvas';
 requestAnimationFrame(function frame(now){
   requestAnimationFrame(frame);const dt=prior?Math.min(.061,(now-prior)/1000):0;prior=now;
   if(document.hidden)return;
   if(active){hold=Math.max(0,hold-dt);acc+=hold?0:dt*CLOCK*(slow?.55:1);while(acc>=STEP&&active){sim.world.step(STEP);maxSpin=Math.max(maxSpin,spin(body));acc-=STEP;t+=STEP;if(finishStep(body,progressState))settled();if(active&&t>DROP_LIMIT){active=false;steering.end();trace.clear();collection.stopped();m.dataset.drop='jammed';status.textContent='Capsule caught in the mechanism. Try another drop.';pull.textContent='Try another drop';pull.disabled=false;}}}
   if(crank>.0&&crank<1)crank+=dt*4.5;
   steering.update();render(now);
 });
}
