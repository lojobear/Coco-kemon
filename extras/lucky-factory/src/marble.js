import {CatmullRomCurve3,Vector3,Quaternion} from 'three';

const v=(...xyz)=>new Vector3(...xyz);
export const CLOCK=.82,STEP=1/120,DROP_LIMIT=24;
export const STAGES=['Release gate','Upper switch','Glass crossover','Lower switch','Catch tray'];
export const stageAt=y=>y>7.96?0:y>5.46?1:y>4.42?2:y>1.61?3:4;
export const LABELS=[['Switchback','High bank'],['Corkscrew','Sidewinder']];
const entry=v(0,8.24,.19),top=v(0,7.57,.29),merge=v(0,5.33,.33),fork=v(0,4.36,.30),out=v(0,1.55,.30),tray=v(0,.68,.41);
const p=(x,y,z=.25)=>v(x,y,z);
const curve=(list)=>{const c=new CatmullRomCurve3(list,false,'centripetal');c.arcLengthDivisions=240;c.updateArcLengths();return c};
const coil=[];
for(let i=0;i<=16;i++){
 const t=i/16,a=3.15+Math.PI*4.3*t;
 coil.push(p(-1.02+.71*Math.cos(a),3.94-1.96*t,.40+.31*Math.sin(a)));
}
export const ROUTES={
 entry:curve([entry,p(0,7.88,.22),top]),
 topLeft:curve([top,p(-.72,7.43,.28),p(-1.69,7.16,.08),p(-1.77,6.72,.04),p(-.75,6.54,.24),p(-1.55,6.19,.38),p(-1.4,5.81,.65),p(-.46,5.53,.49),merge]),
 topRight:curve([top,p(.62,7.38,.37),p(1.45,7.12,.67),p(1.72,6.70,.58),p(1.40,6.30,.40),p(1.82,5.94,.11),p(.93,5.64,.1),merge]),
 bridge:curve([merge,p(.36,5.06,.62),p(.42,4.77,.70),p(.22,4.55,.50),fork]),
 bottomLeft:curve([fork,p(-.61,4.19,.48),...coil,p(-1.04,1.78,.46),out]),
 bottomRight:curve([fork,p(.81,4.16,.22),p(1.74,3.93,.14),p(1.61,3.53,.52),p(.76,3.33,.71),p(1.57,3.00,.63),p(1.82,2.73,.30),p(1.42,2.48,.16),p(.65,2.26,.21),p(.85,1.90,.55),out]),
 exit:curve([out,p(-.36,1.33,.36),p(-.34,1.12,.45),p(-.16,.84,.46),tray]),
};
export const COLORS={
 entry:'#fff0be',topLeft:'#8eece6',topRight:'#fca0d2',bridge:'#fff0be',bottomLeft:'#a6b8ff',bottomRight:'#ffc37c',exit:'#f9c98b',
};
const LEN=Object.fromEntries(Object.entries(ROUTES).map(([k,c])=>[k,c.getLength()]));
const tangent=new Vector3(),axis=new Vector3(),up=new Vector3(0,1,0),rot=new Quaternion();
const positioned=(b,u)=>{
 const c=ROUTES[b.segment];c.getPointAt(u,b.position);c.getTangentAt(u,tangent);
 return tangent;
};
export function marbleWorld(random=Math.random){
 let body=null;
 const release=({speed=1.02,onGate}={})=>{
   body={segment:'entry',distance:0,speed,position:entry.clone(),quaternion:new Quaternion(),angularVelocity:new Vector3(),
     choices:[0,0],history:[],onGate,pending:0,complete:false,quiet:0};
   return body;
 };
 function select(b,side,index=b?.pending){
  if(!b||b.complete||index!==b.pending||index>=2||![-1,0,1].includes(side))return false;
  b.choices[index]=side;return true;
 }
 function next(b){
  const old=b.segment;
  if(old==='entry'||old==='bridge'){
   const i=old==='entry'?0:1,choice=b.choices[i]||(random()<.5?-1:1);
   b.pending=i+1;b.history.push(choice);
   b.onGate?.(choice,i);
   return (i===0?'top':'bottom')+(choice<0?'Left':'Right');
  }
  if(old.startsWith('top'))return 'bridge';
  if(old.startsWith('bottom'))return 'exit';
  return null;
 }
 function step(dt){
  const b=body;if(!b||b.complete)return;
  if(b.quiet>0){
   b.quiet+=dt;b.speed=0;b.angularVelocity.set(0,0,0);
   if(b.quiet>=.36)b.complete=true;
   return;
  }
  const u=b.distance/LEN[b.segment];positioned(b,u);
  const drop=Math.max(0,-tangent.y);
  const drag=b.segment==='exit'?2.25:1.14;
  b.speed=Math.min(b.segment==='exit'?2.65:5.35,Math.max(.82,b.speed+(8.3*drop-.23-drag*b.speed*.37)*dt));
  const advance=b.speed*dt;
  b.distance+=advance;
  while(b.distance>=LEN[b.segment]){
   const carry=b.distance-LEN[b.segment],j=next(b);
   if(!j){b.distance=LEN[b.segment];b.position.copy(tray);b.quiet=dt;return;}
   b.segment=j;b.distance=carry;b.speed*=.82;
  }
  positioned(b,b.distance/LEN[b.segment]);
  axis.crossVectors(up,tangent).normalize();if(axis.lengthSq()<.09)axis.set(0,0,1);
  const spin=b.speed/.25;
  b.angularVelocity.copy(axis).multiplyScalar(spin);
  rot.setFromAxisAngle(axis,advance/.25);b.quaternion.premultiply(rot).normalize();
 }
 return {release,select,remove:b=>{if(body===b)body=null},world:{step}};
}
export const spin=b=>b.angularVelocity.length();
export const finishStep=b=>b.complete;
