import { installGates } from './gates.js';
import { mountCollection } from './collection.js';
import { followDrop } from './follow.js';
import { boot2D } from './fallback.js';
import * as T from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RINGS } from './physics.js';
import { ROUTES, COLORS as TRACK_COLORS, marbleWorld, STEP, CLOCK, DROP_LIMIT, finishStep, spin } from './marble.js';

const $=s=>document.querySelector(s);
const mount=$('#machine'),pull=$('#pull'),status=$('#status'),counter=$('#counter'),motion=$('#motion'),sound=$('#sound');
const collection=mountCollection();
const COLORS=[
 {base:0x33b69b,tint:0xbdfce1,ink:'#174641'},
 {base:0xaf53d9,tint:0xe7ccfb,ink:'#56227e'},
 {base:0xef648a,tint:0xffcad8,ink:'#7f1d45'},
 {base:0xf39b45,tint:0xffddb0,ink:'#7f4022'},
].map(c=>({...c,pattern:['........','..yyyy..','.....y..','...yy...','...y....','........','...y....'],colors:{y:'#fff1b7'}}));
function boot3D(){
const renderer=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'low-power'});
renderer.setPixelRatio(Math.min(1.66,devicePixelRatio||1));
renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.12;
renderer.outputColorSpace=T.SRGBColorSpace;
renderer.domElement.setAttribute('aria-label','Three-dimensional Lucky Factory capsule machine');
renderer.domElement.setAttribute('role','img');mount.append(renderer.domElement);

const scene=new T.Scene();
const camera=new T.OrthographicCamera(-4,4,5.2,-5.2,.1,90);
camera.position.set(3.15,6.48,19);camera.lookAt(0,4.78,0);
const pmrem=new T.PMREMGenerator(renderer);
const room=new RoomEnvironment();
scene.environment=pmrem.fromScene(room,.065).texture;room.dispose();pmrem.dispose();
// Focused warm key and cool rear spot shape the cabinet without underexposing its well.
scene.add(new T.HemisphereLight(0xdbebff,0x332237,.72));
function theaterSpot(color,intensity,x,y,z,tx,ty,tz,angle){
 const spot=new T.SpotLight(color,intensity,38,angle,.75,2);
 spot.position.set(x,y,z);spot.target.position.set(tx,ty,tz);
 scene.add(spot,spot.target);return spot;
}
theaterSpot(0xffd6a1,465,-4.6,11.9,6.4,0,4.5,.1,.44);
theaterSpot(0x86beff,355,5.4,10.1,-1.95,.9,4.3,.1,.43);
const faceFill=new T.DirectionalLight(0xe5efff,.76);
faceFill.position.set(.2,4.8,11);scene.add(faceFill);
scene.environmentIntensity=.86;

const std=(c,r=.38,m=.0)=>new T.MeshStandardMaterial({color:c,roughness:r,metalness:m});
const enamel=new T.MeshPhysicalMaterial({color:0xa62846,roughness:.28,metalness:.18,clearcoat:.88,clearcoatRoughness:.19});
const oxblood=std(0x6e213a,.39,.2),black=std(0x211521,.59),rubber=std(0x34172a,.73);
const cream=std(0xb5978b,.62),gold=std(0xc4a26d,.29,.7),chrome=std(0xc2d0db,.18,.82);
const softGold=std(0xe6c78f,.34,.44), backmat=std(0x52243a,.67),teal=std(0x226365,.31,.42),navy=std(0x1f253d,.57);
const mesh=(geometry,material,x=0,y=0,z=0,parent=scene)=>{
 const m=new T.Mesh(geometry,material);m.position.set(x,y,z);parent.add(m);return m;
};
const rb=(w,h,d,r,mat,x,y,z,parent=scene)=>mesh(new RoundedBoxGeometry(w,h,d,3,r),mat,x,y,z,parent);
const cyl=(r,h,mat,x,y,z,parent=scene)=>{
 const m=mesh(new T.CylinderGeometry(r,r,h,24),mat,x,y,z,parent);m.rotation.x=Math.PI/2;return m;
};
const tr=(points,mat,z,parent=scene)=>{
 const s=new T.Shape();s.moveTo(...points[0]);for(const p of points.slice(1))s.lineTo(...p);s.closePath();
 return mesh(new T.ShapeGeometry(s),mat,0,0,z,parent);
};
function radialTexture(stops){
 const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d');
 const d=g.createRadialGradient(64,64,0,64,64,64);
 for(const [where,shade] of stops)d.addColorStop(where,shade);
 g.fillStyle=d;g.fillRect(0,0,128,128);const tx=new T.CanvasTexture(c);tx.colorSpace=T.SRGBColorSpace;return tx;
}
const poolMaterial=new T.MeshBasicMaterial({map:radialTexture([[0,'#ca956e'],[.23,'#9f6652'],[.57,'#563c57'],[1,'#38213600']]),transparent:true,depthWrite:false,opacity:.57});
const pool=mesh(new T.PlaneGeometry(12.1,8.35),poolMaterial,-.6,-.090,1.07);
pool.rotation.x=-Math.PI/2;pool.renderOrder=1;
const footprint=mesh(new T.PlaneGeometry(6.9,4.55),new T.MeshBasicMaterial({map:radialTexture([[0,'#090814'],[.4,'#0a0919'],[.74,'#0c091c85'],[1,'#110e2000']]),transparent:true,depthWrite:false}),0,-.081,-.34);
footprint.rotation.x=-Math.PI/2;footprint.renderOrder=2;
const floor=mesh(new T.PlaneGeometry(43,37),std(0x1c1727,.44,.33),0,-.1,-3.5);
floor.rotation.x=-Math.PI/2;
mesh(new T.PlaneGeometry(60,34),new T.MeshBasicMaterial({color:0x100d1d}),0,8,-6);
// Curtains and haze sit well behind the action. Fading across the width avoids a solid veil.
for(const side of [-1,1])for(let j=0;j<16;j++){
 const slat=new T.Mesh(new T.PlaneGeometry(.55,20),new T.MeshBasicMaterial({
 color:[0x1e142a,0x26182e,0x21162a,0x161123][j%4],transparent:true,opacity:.63-(j%4)*.08,depthWrite:false}));
 slat.position.set(side*(3.82+j*.51),6.8,-5.9);scene.add(slat);
}
function haze(x,top,spread,tilt,rgb){
 const geo = new T.PlaneGeometry(spread,11.6);
 const mat = new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{ink:{value:new T.Color(rgb)}},
 vertexShader:`varying vec2 spotUV;
 void main(){spotUV=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
 fragmentShader:`varying vec2 spotUV; uniform vec3 ink;
 void main(){float width=mix(.445,.015,spotUV.y); float across=abs(spotUV.x-.5);
 float core=1.-smoothstep(width*.42,width,across);
 float ends=smoothstep(.01,.33,spotUV.y)*(1.-smoothstep(.88,1.,spotUV.y));
 gl_FragColor=vec4(ink,core*ends*.16);}`});
 const cone=mesh(geo,mat,x,top,-4.92);cone.rotation.z=tilt;
}
haze(-3.15,5.42,7.2,-.42,0xffb77f);haze(3.34,5.28,7.3,.43,0x9d8bfc);

// Full-depth, bevelled rear housing. All bodies stay in front of its back panel.
rb(5.62,9.07,2.38,.25,oxblood,0,4.82,-1.51);
rb(5.7,9.38,.22,.10,enamel,0,4.87,-.66);
for(const x of [-2.64,2.64]){
 rb(.46,8.90,1.31,.20,enamel,x,4.77,-.15);
 rb(.13,8.26,.058,.024,chrome,x,4.74,.517);
 rb(.037,7.88,.03,.013,softGold,Math.sign(x)*2.756,4.74,.428);
}
const darkMetal=std(0x262334,.45,.62);
const warmTrim=new T.MeshBasicMaterial({color:0xffc38f,toneMapped:false});
for(const side of [-1,1]){
 for(let j=0;j<8;j++)rb(.015,.088,.82,.017,darkMetal,side*2.825,1.34+j*.15,-1.49);
 rb(.029,7.30,.035,.012,warmTrim,side*2.303,4.65,-.235);
}
rb(4.86,8.17,.10,.11,backmat,0,4.58,-.46);
rb(4.62,7.93,.045,.1,cream,0,4.67,-.399);
for(const [y,h,c] of [[7.1,1.8,navy],[5.18,2.1,teal],[3.05,2.04,navy]])rb(4.52,h,.012,.006,c,0,y,-.372);
rb(4.90,.39,.28,.10,rubber,0,.28,.12);
rb(5.66,.39,1.38,.15,enamel,0,.22,.03);
rb(5.76,.16,2.96,.066,chrome,0,.15,-.73);
rb(5.58,.23,3.10,.095,darkMetal,0,.005,-.69);
rb(5.25,.035,.035,.013,warmTrim,0,.20,.777);
rb(.19,7.95,.42,.095,gold,-2.43,4.61,.21);
rb(.19,7.95,.42,.095,gold,2.43,4.61,.21);
rb(.13,7.73,.062,.045,oxblood,-2.29,4.62,-.35);
rb(.13,7.73,.062,.045,oxblood,2.29,4.62,-.35);
rb(.05,7.46,.032,.018,softGold,-2.20,4.60,-.32);
rb(.05,7.46,.032,.018,softGold,2.20,4.60,-.32);
for(const side of [-1,1])for(const y of [.84,3.17,5.48,7.73,8.37]){
 cyl(.076,.034,chrome,side*2.43,y,.455);
 rb(.076,.013,.014,.003,black,side*2.43,y,.475).rotation.z=side*.3;
}

rb(5.35,1.02,2.10,.28,enamel,0,9.04,-.38);
rb(4.85,.73,.045,.17,oxblood,0,9.04,.668);
rb(4.67,.56,.042,.14,softGold,0,9.05,.697);
rb(4.72,.047,.049,.017,warmTrim,0,8.756,.729);
function labelTexture(text,sub,w,h){
 const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');
 g.clearRect(0,0,w,h);g.fillStyle='#311224';g.textAlign='center';g.textBaseline='middle';
 g.font='900 67px system-ui';g.fillText(text,w/2,h*.57,w*.86);
 if(sub){g.font='700 21px system-ui';g.fillText(sub,w/2,h*.83,w*.84);}
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return t;
}
mesh(new T.PlaneGeometry(4.48,.54),new T.MeshBasicMaterial({map:labelTexture('LUCKY FACTORY','',900,105),transparent:true}),0,9.065,.722);
for(const x of [-2.32,2.32])cyl(.07,.028,chrome,x,9.05,.718);

const tubeLights=new Map();
const ringGeom=new T.TorusGeometry(.352,.029,10,26);
for(const [id,curve] of Object.entries(ROUTES)){
 const paint=new T.Color(TRACK_COLORS[id]),n=Math.max(15,Math.round(curve.getLength()*19));
 const glass=new T.MeshPhysicalMaterial({color:paint,roughness:.15,metalness:.05,clearcoat:1,
   transparent:true,opacity:.14,depthWrite:false,side:T.DoubleSide});
 mesh(new T.TubeGeometry(curve,n,.343,14,false),glass).renderOrder=2;
 const pipe=mesh(new T.TubeGeometry(curve,n,.016,7,false),new T.MeshBasicMaterial({
   color:paint,transparent:true,opacity:.53,depthWrite:false}));
 // Keep the reflective highlight on the rim rather than laying an opaque strip in front.
 pipe.position.set(-.22,.105,-.03);pipe.renderOrder=3;
 tubeLights.set(id,{glass,trim:pipe.material});
 const intervals=Math.max(2,Math.ceil(curve.getLength()/1.05));
 for(let i=1;i<intervals;i++){
  const u=i/intervals,at=curve.getPointAt(u),axis=curve.getTangentAt(u).normalize();
  const clamp=mesh(ringGeom,i%3===0?warmTrim:chrome,at.x,at.y,at.z);
  clamp.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),axis);
 }
}
for(const id of ['entry','bridge']){
 const at=ROUTES[id].getPointAt(1);
 rb(.66,.15,.08,.044,warmTrim,at.x,at.y-.15,at.z-.31);
}
rb(4.69,.41,.04,.10,black,0,.57,-.36);
rb(1.88,.077,.51,.035,chrome,0,.476,.293);
rb(1.71,.057,.345,.024,rubber,0,.502,.286);
rb(4.88,.076,.14,.03,chrome,0,.41,.44);

const knob=new T.Group();knob.position.set(1.90,.67,.675);scene.add(knob);
cyl(.30,.10,chrome,0,0,0,knob);
cyl(.221,.10,oxblood,0,0,.07,knob);
rb(.43,.13,.14,.055,chrome,.13,0,.15,knob);
cyl(.114,.19,black,.33,0,.195,knob);
rb(.44,.33,.13,.055,chrome,-1.92,.65,.598);
rb(.24,.045,.02,.015,black,-1.92,.694,.675);

// The clear guard uses just two subtle, angled acrylic reflections.
const sheen=new T.MeshBasicMaterial({color:0xfff4e7,transparent:true,opacity:.085,depthWrite:false,side:T.DoubleSide});
const thinSheen=sheen.clone();thinSheen.opacity=.042;
// Barely visible face: bevel highlights sit only outside the moving capsule envelope.
const rimGlint=new T.MeshBasicMaterial({color:0xccedff,transparent:true,opacity:.31,depthWrite:false});
for(const x of [-2.31,2.31])rb(.024,7.40,.025,.009,rimGlint,x,4.72,.408);
tr([[-2.18,8.54],[-1.98,8.54],[-.09,1.97],[-.28,1.97]],sheen,.407);
tr([[-1.86,8.54],[-1.77,8.54],[.14,1.97],[.04,1.97]],thinSheen,.406);
rb(4.75,.075,.035,.017,chrome,0,8.54,.415);

const upper=new T.LatheGeometry(RINGS.filter(r=>r[0]>=0).map(([y,r])=>new T.Vector2(r,y)),40);
const lower=new T.LatheGeometry(RINGS.filter(r=>r[0]<=0).map(([y,r])=>new T.Vector2(r,y)),40);
const seamGeom=new T.TorusGeometry(.247,.009,8,40);
function iconFor(spec){
 const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d');
 spec.pattern.forEach((row,y)=>[...row].forEach((point,x)=>{if(spec.colors[point]){g.fillStyle=spec.colors[point];g.fillRect(6+x*6,7+y*7,6,7);}}));
 const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.magFilter=T.NearestFilter;return {map,data:c.toDataURL()};
}
const icons=COLORS.map(iconFor);
function ballArt(index,stored=false){
 const spec=COLORS[index],g=new T.Group();scene.add(g);
 const lid=new T.MeshPhysicalMaterial({color:spec.tint,roughness:.175,metalness:.03,
    clearcoat:.8,clearcoatRoughness:.105,transparent:true,opacity:stored?.60:.78,side:T.FrontSide,depthWrite:false});
 mesh(upper,lid,0,0,0,g).renderOrder=3;
 const m=new T.MeshPhysicalMaterial({color:spec.base,roughness:.30,metalness:.05,clearcoat:.83,clearcoatRoughness:.12});
 mesh(lower,m,0,0,0,g);
 mesh(seamGeom,std(spec.base,.21,.14),0,0,0,g).rotation.x=Math.PI/2;
 g.userData.materials=[lid,m,g.children[2].material];
 const icon=mesh(new T.PlaneGeometry(.30,.23),new T.MeshBasicMaterial({
   map:icons[index].map,transparent:true,depthWrite:true,side:T.DoubleSide
 }),0,.055,.035,g);
 icon.rotation.y=.18;g.userData.materials.push(icon.material);
 for(const side of [-1,1])rb(.054,.021,.031,.004,m,side*.234,.002,.06,g);
 return g;
}
const displayCaps=[[-1.77,8.31,.12,0],[-1.27,8.35,.09,1],[-.78,8.29,.12,3],[.79,8.30,.08,1],[1.29,8.37,.10,2],[1.77,8.31,.14,0]];
for(const [x,y,z,i] of displayCaps){const g=ballArt(i,true);g.scale.setScalar(.81);g.position.set(x,y,z);g.rotation.set(x*.45,1+x*.73,x*.38);}
for(const x of [-1.35,1.35])rb(1.78,.099,.57,.04,chrome,x,8.08,0);

const sim=marbleWorld(),trace=followDrop(mount),screen=new T.Vector3(),steering=installGates(sim);
let hold=0,body,model,active=false,hits=0,elapsed=0,acc=0,ballIndex=0,maxSpin=0,lit='';
let previous=0,pastPos=new T.Vector3(),pastQuat=new T.Quaternion(),livePos=new T.Vector3(),liveQuat=new T.Quaternion();
let slowed=matchMedia('(prefers-reduced-motion: reduce)').matches,muted=true,audio,lastSound=-10,knobPhase=0;
function setSlow(value){slowed=value;motion.setAttribute('aria-pressed',String(value));motion.textContent=value?'Slow motion on':'Slow motion';}
setSlow(slowed);
motion.onclick=()=>setSlow(!slowed);
sound.onclick=()=>{try{
 audio??=new (window.AudioContext||window.webkitAudioContext)();
 muted=!muted;if(!muted)void audio.resume().catch(()=>{muted=true;});sound.textContent=muted?'Sound off':'Sound on';sound.setAttribute('aria-pressed',String(!muted));
}catch{status.textContent='Audio is not available on this browser.';}};
function tick(intensity){
 if(muted||!audio||audio.state!=='running'||audio.currentTime-lastSound<.065)return;
 lastSound=audio.currentTime; const at=lastSound,osc=audio.createOscillator(),gain=audio.createGain();
 osc.type='triangle';osc.frequency.setValueAtTime(470+Math.min(620,intensity*12),at);osc.frequency.exponentialRampToValueAtTime(290,at+.052);
 gain.gain.setValueAtTime(Math.min(.055,.007+intensity*.0015),at);gain.gain.exponentialRampToValueAtTime(.00012,at+.074);
 osc.connect(gain);gain.connect(audio.destination);osc.start(at);osc.stop(at+.076);
}
function removePrevious(){
 if(body)sim.remove(body);if(!model)return;scene.remove(model);
 for(const m of model.userData.materials)m.dispose();
 for(const part of model.children)if(part.geometry!==upper&&part.geometry!==lower&&part.geometry!==seamGeom)part.geometry.dispose();
 model=null;
}
function start(){
 if(active)return;
 removePrevious();active=true;hold=.52;trace.reset();elapsed=0;counter.textContent='0';hits=0;acc=0;maxSpin=0;knobPhase=.001;
 ballIndex=Math.floor(Math.random()*COLORS.length);
 model=ballArt(ballIndex);
 const noise=crypto.getRandomValues(new Uint32Array(3)).map(v=>v%1000);
 const n=i=>noise[i]/1000;
 body=sim.release({speed:.95+n(0)*.48,onGate:()=>{hits++;counter.textContent=String(hits);tick(8+hits*2);}});
 steering.start(body);
 pastPos.copy(body.position);pastQuat.copy(body.quaternion);
 model.position.copy(body.position);model.quaternion.copy(body.quaternion);
 status.textContent='Capsule in motion';pull.textContent='Capsule rolling…';pull.disabled=true;
 collection.rolling();mount.dataset.drop='rolling';mount.dataset.hits='0';
}
pull.onclick=start;
function settle(){
 if(!active)return;active=false;steering.end();trace.land();mount.dataset.drop='settled';mount.dataset.hits=String(hits);
 mount.dataset.elapsed=elapsed.toFixed(2);mount.dataset.spin=maxSpin.toFixed(2);
 const item=collection.award();
 status.textContent=`${item.name} discovered in the tray`;
 pull.disabled=false;pull.textContent='Pull again';
}
function resize(){
 const w=mount.clientWidth,h=mount.clientHeight;if(!w||!h)return;
 const aspect=w/h,halfH=Math.max(5.22,3.45/aspect);camera.left=-halfH*aspect;camera.right=halfH*aspect;camera.top=halfH;camera.bottom=-halfH;
 camera.updateProjectionMatrix();renderer.setSize(w,h,false);
}
new ResizeObserver(resize).observe(mount);resize();
let rendererLost=false;
renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();if(rendererLost)return;rendererLost=true;steering.end();collection.stopped();mount.replaceChildren();boot2D(COLORS,collection);status.textContent='Machine ready in compatibility mode';});
function frame(now){
 if(rendererLost)return;requestAnimationFrame(frame);
 const delta=previous?Math.min(.061,(now-previous)/1000):0;previous=now;
 if(!document.hidden&&active){
   hold=Math.max(0,hold-delta);
   acc+=hold?0:delta*CLOCK*(slowed?.55:1);
   while(acc>=STEP&&active){
     pastPos.copy(body.position);pastQuat.copy(body.quaternion);
     sim.world.step(STEP);elapsed+=STEP;acc-=STEP;
     maxSpin=Math.max(maxSpin,spin(body));
     if(finishStep(body))settle();
     if(active&&elapsed>DROP_LIMIT){
       active=false;steering.end();trace.clear();collection.stopped();mount.dataset.drop='jammed';status.textContent='Capsule caught in the mechanism. Pull again to retry.';pull.disabled=false;pull.textContent='Try another drop';
     }
   }
   livePos.copy(body.position);liveQuat.copy(body.quaternion);
   model.position.copy(pastPos).lerp(livePos,Math.min(1,acc/STEP));
   model.quaternion.copy(pastQuat).slerp(liveQuat,Math.min(1,acc/STEP));
 }else if(body&&model){model.position.copy(body.position);model.quaternion.copy(body.quaternion);}
 if(knobPhase){knobPhase+=delta*4.5;knob.rotation.z=-Math.sin(Math.min(1,knobPhase)*Math.PI)*1.1;if(knobPhase>=1)knobPhase=0;}
 steering.update();
 const segment=active?body?.segment:'';
 if(segment!==lit){lit=segment;for(const [id,t] of tubeLights){t.glass.opacity=id===lit?.27:.14;t.trim.opacity=id===lit?.96:.43;}mount.dataset.route=segment||'';}
 renderer.render(scene,camera);
 if(model){screen.copy(model.position).project(camera);trace.draw((screen.x+1)*mount.clientWidth/2,(1-screen.y)*mount.clientHeight/2,.25*mount.clientHeight/(camera.top-camera.bottom),body.position.y,now,active);}
}
scene.background=null;
status.textContent='Machine ready';mount.dataset.drop='ready';mount.dataset.renderer='webgl';pull.disabled=false;
requestAnimationFrame(frame);

}
try{boot3D();}catch(error){mount.replaceChildren();boot2D(COLORS,collection);}
