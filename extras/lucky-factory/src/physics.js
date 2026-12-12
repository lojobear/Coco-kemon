import { Body, Box, ContactMaterial, ConvexPolyhedron, GSSolver, Material, Quaternion, SAPBroadphase, Vec3, World } from 'cannon-es';

export const STEP=1/240;
export const CHAMBER={halfWidth:2.40,depth:.77,floor:.43,releaseY:8.26};
export const RINGS=[
 [-.23,0],[-.206,.113],[-.172,.169],[-.123,.213],[-.065,.242],
 [0,.249],[.069,.248],[.128,.224],[.185,.177],[.226,.116],[.247,0],
];
// All obstacle positions are shared by the collision solver and both renderers.
export const PEGS=[
 ...Array.from({length:3},(_,row)=>Array.from({length:5-(row%2)},(_,col)=>({
   x:(col-(row%2?1.5:2))*.87,y:7.63-row*.58,r:.083,depth:.71,kind:'peg'
 }))).flat(),
 ...[[-1.72,3.67],[-.86,3.38],[.87,3.38],[1.74,3.69],[-1.55,2.79],[-.62,2.55],[.56,2.72],[1.60,2.67]]
 .map(([x,y],i)=>({x,y,r:i<4?.143:.083,depth:.71,kind:i<4?'bumper':'peg'})),
];
export const GUIDES=[
 {x:-.99,y:5.69,w:2.95,h:.12,a:-.27,kind:'rail'},
 {x:1.00,y:4.61,w:2.92,h:.12,a:.28,kind:'rail'},
 {x:-1.55,y:1.66,w:1.78,h:.14,a:-.48,kind:'chute'},
 {x:1.55,y:1.66,w:1.78,h:.14,a:.48,kind:'chute'},
 {x:-.87,y:1.13,w:.72,h:.12,a:-.30,kind:'chute'},
 {x:.87,y:1.13,w:.72,h:.12,a:.30,kind:'chute'},
];
// A kinematic motor turns a real collision body through the middle of the bumper bank.
export const ROTORS=[{id:'rotor',x:0,y:3.57,w:.69,h:.11,d:.72,omega:1.54}];
export const NUDGE_LIMIT=2;
export function canNudge(body){
 return !!body&&body.position.y<CHAMBER.releaseY-.39&&body.position.y>2.16;
}
export function nudgeCapsule(body,dir){
 if(!canNudge(body)||Math.abs(dir)!==1)return false;
 const shove=new Vec3(dir*body.mass*2.22,body.mass*.63,0);
 body.wakeUp();
 body.applyImpulse(shove,new Vec3(0,.106,0));
 return true;
}
export const STAGES=['Release gate','Peg cascade','Switchback ramps','Rotor & bumpers','Catch chute'];
export function stageAt(y){return y>7.91?0:y>6.15?1:y>3.97?2:y>2.10?3:4;}
export const CLOCK=.66, DROP_LIMIT=24;

function hull(rings,sides){
 const vertices=[],faces=[],indices=[];
 for(const [y,r] of rings){
   if(!r){indices.push([vertices.length]);vertices.push(new Vec3(0,y,0));continue;}
   const ids=[];
   for(let s=0;s<sides;s++){const a=2*Math.PI*s/sides;ids.push(vertices.length);vertices.push(new Vec3(r*Math.cos(a),y,r*Math.sin(a)));}
   indices.push(ids);
 }
 for(let i=0;i<indices.length-1;i++){
   const l=indices[i],u=indices[i+1];
   for(let s=0;s<sides;s++){
     const n=(s+1)%sides;
     if(l.length===1)faces.push([l[0],u[s],u[n]]);
     else if(u.length===1)faces.push([l[s],u[0],l[n]]);
     else faces.push([l[s],u[s],u[n],l[n]]);
   }
 }
 return new ConvexPolyhedron({vertices,faces});
}
const shell=hull(RINGS,16);
// A peg is a short cylinder whose axis points out of the board.
const pegShapes=new Map([...new Set(PEGS.map(p=>p.r))].map(r=>[r,hull([[-.355,0],[-.355,r],[.355,r],[.355,0]],16)]));
const axis=new Quaternion().setFromAxisAngle(new Vec3(1,0,0),Math.PI/2);
export const speed=(b)=>b.velocity.length();
export const spin=(b)=>b.angularVelocity.length();

export function capsuleWorld({bounce=.46}={}){
 const world=new World({gravity:new Vec3(0,-98.1,0),allowSleep:true});
 const solver=new GSSolver();solver.iterations=20;solver.tolerance=1e-6;world.solver=solver;
 world.broadphase=new SAPBroadphase(world);
 world.quatNormalizeFast=false;world.quatNormalizeSkip=0;
 const capsule=new Material('plastic shell'),metal=new Material('nickel-plated peg'),
  wall=new Material('acrylic pane'),tray=new Material('rubber-lined catch tray'),bumper=new Material('spring bumper'),motor=new Material('motor-driven rotor');
 function contact(a,b,restitution,friction){
   world.addContactMaterial(new ContactMaterial(a,b,{friction,restitution,
       contactEquationStiffness:1e8,contactEquationRelaxation:3,frictionEquationStiffness:1e8,frictionEquationRelaxation:3}));
 }
 contact(capsule,metal,bounce,.21);contact(capsule,wall,.29,.17);
 contact(capsule,tray,.24,.48);contact(capsule,capsule,.39,.19);
 contact(capsule,bumper,.58,.19);contact(capsule,motor,.48,.18);
 function put(shape,mat,x,y,z,q){
   const b=new Body({mass:0,shape,material:mat,position:new Vec3(x,y,z)});
   if(q)b.quaternion.copy(q);world.addBody(b);return b;
 }
 const block=(x,y,z,w,h,d,material=wall,angle=0)=>put(new Box(new Vec3(w/2,h/2,d/2)),material,x,y,z,
      new Quaternion().setFromAxisAngle(new Vec3(0,0,1),angle));
 block(0,4.6,-CHAMBER.depth/2-.11,5.0,9.65,.22);
 block(0,4.6,CHAMBER.depth/2+.08,5.0,9.65,.16);
 block(-CHAMBER.halfWidth-.07,4.5,0,.14,9.5,CHAMBER.depth);
 block(CHAMBER.halfWidth+.07,4.5,0,.14,9.5,CHAMBER.depth);
 block(0,CHAMBER.floor-.10,0,5.0,.2,CHAMBER.depth,tray);
 block(0,9.4,0,5.0,.1,CHAMBER.depth,wall);
 for(const p of PEGS){const b=put(pegShapes.get(p.r),p.kind==='bumper'?bumper:metal,p.x,p.y,0,axis);b.isPeg=true;b.obstacle=p.kind;}
 const rotors=ROTORS.map(r=>{
   const body=new Body({type:Body.KINEMATIC,mass:0,shape:new Box(new Vec3(r.w/2,r.h/2,r.d/2)),material:motor,
      position:new Vec3(r.x,r.y,0),angularVelocity:new Vec3(0,0,r.omega),linearDamping:0,angularDamping:0,allowSleep:false});
   body.quaternion.setFromAxisAngle(new Vec3(0,0,1),.46);body.obstacle='rotor';body.isPeg=true;world.addBody(body);
   return {...r,body};
 });
 for(const g of GUIDES)block(g.x,g.y,0,g.w,g.h,CHAMBER.depth,g.kind==='rail'?metal:tray,g.a);

 function release({x=.06,z=.055,vx=.83,vy=-.32,vz=.15,roll=.19,omega=1.75}={}){
  const b=new Body({mass:.012,shape:shell,material:capsule,
    position:new Vec3(x,CHAMBER.releaseY,z), velocity:new Vec3(vx,vy,vz),
    angularVelocity:new Vec3(omega*.63,-omega*.45,omega),
    linearDamping:.061,angularDamping:.066,allowSleep:true,sleepSpeedLimit:.23,sleepTimeLimit:.52});
  b.quaternion.setFromEuler(roll*.71,roll*.2,roll);
  world.addBody(b);return b;
 }
 return {world,release,rotors,remove:b=>world.removeBody(b)};
}

/** A tray-lined cabinet dissipates the last bit of rolling energy at contact.
 * If a capsule happens to balance on a peg, the cabinet gives it a small shake. */
export function finishStep(body,run,dt=STEP){
 const below=body.position.y<CHAMBER.floor+.30;
 if(below&&Math.abs(body.velocity.y)<.32){
   const rolling=Math.exp(-dt*2.0);
   body.velocity.x*=rolling;body.velocity.z*=rolling;
   body.angularVelocity.scale(Math.exp(-dt*2.7),body.angularVelocity);
 }
 // One solver spike (e.g. a plastic lip rocking on the rubber tray) shouldn't
 // invalidate an otherwise stationary landing, but continuous motion drains credit.
 const calm=below&&(body.sleepState===2||(speed(body)<.30&&spin(body)<.46));
 run.quiet=below?Math.max(0,(run.quiet||0)+(calm?dt:-2*dt)):0;
 if(!below){
   if(run.progressY===undefined||body.position.y<run.progressY-.11){
     run.progressY=body.position.y;run.stalled=0;
   }else run.stalled=(run.stalled||0)+dt;
   if(body.sleepState===2||run.stalled>2.65){
     run.stalled=0;run.nudges=(run.nudges||0)+1;
     const outward=Math.abs(body.position.x)<1?(run.nudges%2?1:-1):-Math.sign(body.position.x);
     body.wakeUp();body.applyImpulse(new Vec3(outward*(.031+Math.min(run.nudges,5)*.003),.019,(run.nudges%2?.009:-.009)),
        new Vec3(0,.09,0));
   }
 }
 return calm&&run.quiet>.54;
}
