import assert from 'node:assert/strict';
import {marbleWorld,ROUTES,STEP,stageAt} from './marble.js';
const runs=[];
for(const a of [-1,1])for(const b of [-1,1])for(const speed of [.82,1.4,2]){
 const sim=marbleWorld(()=>0);const routed=[];const x=sim.release({speed,onGate:(side,i)=>routed.push([side,i])});const seen=new Set();
 assert.ok(sim.select(x,a));
 let t=0,prev=x.position.clone();
 while(!x.complete&&t<20){
  if(x.pending===1)sim.select(x,b);
  sim.world.step(STEP);t+=STEP;
  assert.ok(prev.distanceTo(x.position)<.092,'no teleports');
  assert.ok(Math.abs(x.position.x)<2.24&&x.position.z>-.12&&x.position.z<.9,'stays in cabinet');
  seen.add(stageAt(x.position.y));prev.copy(x.position);
 }
 assert.ok(x.complete&&t<12);assert.deepEqual(x.history,[a,b]);assert.deepEqual(routed,[[a,0],[b,1]]);assert.equal(seen.size,5);
 assert.ok(!sim.select(x,1),'cannot change gate after landing');assert.ok(x.position.distanceTo(ROUTES.exit.getPointAt(1))<1e-8);
 runs.push(t);
}
for(const rng of [()=>0,()=>.999]){
 const s=marbleWorld(rng),x=s.release();
 while(!x.complete)s.world.step(STEP);
 const expected=rng()<.5?-1:1; assert.deepEqual(x.history,[expected,expected]);
}
console.log('Four paths, all gates, all five stages, and continuous safe arrival verified:',runs.map(t=>t.toFixed(2)).join(', '));
