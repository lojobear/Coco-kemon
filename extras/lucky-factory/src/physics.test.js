import assert from 'node:assert/strict';
import {capsuleWorld,CHAMBER,STEP,DROP_LIMIT,stageAt,speed,spin,finishStep,canNudge,nudgeCapsule} from './physics.js';

const layouts=new Set(),totals=[];
function runCase(caseNo,direction=0){
 const sim=capsuleWorld();
 const b=sim.release({x:-.22+caseNo*.014,vx:-.83+caseNo*.052,omega:-1.9+caseNo*.12,z:(caseNo%7-3)*.02});
 let pegs=0,rotorHits=0,first,settledAt;
 const finish={quiet:0,nudges:0},samples=[],stages=new Set();
 const initialRotorAngle=sim.rotors[0].body.quaternion.z;
 let pushes=0;
 assert.equal(nudgeCapsule(b,1),false,'nudge unavailable at release gate');
 b.addEventListener('collide',e=>{
  if(e.body.isPeg){pegs++;first??=sim.world.time;}
  if(e.body.obstacle==='rotor')rotorHits++;
 });
 for(let i=0;i<240*DROP_LIMIT;i++){
   sim.world.step(STEP);stages.add(stageAt(b.position.y));
   if(direction&&pushes<2&&b.position.y<(pushes===0?7.70:4.90)&&canNudge(b)){
     const before=b.velocity.x;
     assert.ok(nudgeCapsule(b,direction));
     assert.ok((b.velocity.x-before)*direction>2,'impulse changes horizontal velocity');
     pushes++;
   }
   assert.ok(Number.isFinite(b.position.x+b.position.y+b.position.z+spin(b)));
   assert.ok(Math.abs(b.position.x)<CHAMBER.halfWidth+.06 && Math.abs(b.position.z)<CHAMBER.depth/2+.04,'capsule stayed in its chamber');
   assert.ok(b.position.y>=CHAMBER.floor-.018,'capsule did not tunnel through tray');
   if(i%83===0&&samples.length<14)samples.push(Math.round(b.position.x*30));
   if(finishStep(b,finish)){settledAt=sim.world.time;break;}
 }
 assert.equal(stages.size,5,'capsule passed all stages');
 assert.ok(pegs>=1,'drop contacts a peg or bumper');assert.ok(first<1.5);
 assert.ok(settledAt&&settledAt>1&&settledAt<DROP_LIMIT,'capsule settled in tray: '+caseNo+' / '+direction);
 assert.ok(speed(b)<.31);assert.equal(nudgeCapsule(b,1),false,'nudge unavailable in catch tray');
 assert.notEqual(sim.rotors[0].body.quaternion.z,initialRotorAngle,'motor rotated');
 assert.equal(pushes,direction?2:0);
 return {pegs,rotorHits,settledAt,path:samples.join(',')};
}
for(let i=0;i<32;i++){const run=runCase(i);totals.push(run);layouts.add(run.path);}
assert.ok(layouts.size>=28,'different releases followed distinct trajectories');
let deflected=0,steeredRotor=0;
for(const i of [0,5,9,14,18,24,30]){
 const left=runCase(i,-1),right=runCase(i,1);steeredRotor+=left.rotorHits+right.rotorHits;
 if(left.path!==right.path&&left.path!==totals[i].path&&right.path!==totals[i].path)deflected++;
}
assert.ok(deflected>=6,'nudges created three different paths from the same release');
const rotorHits=totals.reduce((a,row)=>a+row.rotorHits,0)+steeredRotor;
assert.ok(rotorHits>0,'capsules hit real motor-driven geometry');
const range=k=>[Math.min(...totals.map(r=>r[k])),Math.max(...totals.map(r=>r[k]))];
console.log(JSON.stringify({drops:totals.length,uniquePaths:layouts.size,pegContacts:range('pegs'),settleSeconds:range('settledAt'),steeredDrops:14,deflected,rotorHits}));
// Replay one cabinet, retaining motor phase across drops, rather than constructing
// a fresh world each time. This catches intermittent tray chatter after wall contact.
const shared=capsuleWorld(),replay=[];
for(let a=0;a<7;a++){
 const b=shared.release({x:.21*Math.cos(a*4.119),vx:.83*Math.sin(a*5.112),z:.06*Math.cos(a*1.23),roll:.52*Math.sin(a*.702),omega:1.75*Math.cos(a*4.78)});
 const r={};let pushes=0,done=false;
 for(let step=0;step<DROP_LIMIT/STEP;step++){
  shared.world.step(STEP);
  if(a%3!==0&&pushes<2&&b.position.y<(pushes===0?6.3:3.48)&&canNudge(b)){
   assert.ok(nudgeCapsule(b,(a+pushes)%2?1:-1));pushes++;
  }
  if(finishStep(b,r)){done=true;replay.push(step*STEP);break;}
 }
 assert.ok(done,'Capsule on replay '+a+' settles with persistent motor phase');
 shared.remove(b);
}
console.log(JSON.stringify({continuousCabinetReplays:replay.length,maxReplaySeconds:Math.max(...replay)}));

// Renders share a single interaction binding per document. Canvas fallback must
// not add another handler or consume a second nudge from the same click.
const {installNudges}=await import('./controls.js');
const controls=Object.fromEntries(['nudgeLeft','nudgeRight','nudgeCount'].map(id=>[id,{
 disabled:false,textContent:'',dataset:{},events:{},addEventListener(name,fn){this.events[name]??=[];this.events[name].push(fn);}
}]));
const keyEvents={};
const doc={getElementById:id=>controls[id],addEventListener(name,fn){keyEvents[name]??=[];keyEvents[name].push(fn);}};
const binding=installNudges(doc);
assert.equal(binding,installNudges(doc));
assert.equal(controls.nudgeLeft.events.click.length,1);
assert.ok(controls.nudgeLeft.disabled);
const launch=shared.release();binding.start(launch);
launch.position.y=6;binding.update();
assert.ok(!controls.nudgeLeft.disabled);
controls.nudgeLeft.events.click[0]();
assert.match(controls.nudgeCount.textContent,/^1/);
const input={matches:()=>true};keyEvents.keydown[0]({key:'ArrowRight',target:input});
assert.match(controls.nudgeCount.textContent,/^1/);
let prevented=false;keyEvents.keydown[0]({key:'ArrowRight',target:{},preventDefault(){prevented=true;}});
assert.ok(prevented&&controls.nudgeLeft.disabled&&controls.nudgeRight.disabled);
assert.match(controls.nudgeCount.textContent,/^0/);
binding.end();shared.remove(launch);
assert.ok(controls.nudgeLeft.disabled);
console.log('Single-bound controls, state gating, click budget, and safe keyboard navigation verified.');
