import assert from 'node:assert/strict';
import test from 'node:test';
import { buildSpriteVolume } from '../src/lib/spriteRelief';

const rgba = (w:number,h:number,on:(x:number,y:number)=>boolean) =>
  Uint8Array.from(Array.from({length:w*h},(_,i)=>[255,100,20,on(i%w,Math.floor(i/w))?255:0]).flat());
test('transparent pixels do not create faces and one pixel creates six sides',()=>{
  const m=buildSpriteVolume(rgba(3,3,(x,y)=>x===1&&y===1),3,3);
  assert.equal(m.length,6*6*9);
  const normals=new Set<string>();
  for(let i=0;i<m.length;i+=9){normals.add(m.slice(i+6,i+9).join(','));assert.ok(m.slice(i,i+9).every(Number.isFinite));}
  assert.equal(normals.size,6);
  assert.equal(m[3],1);
});
test('a round body has substantial side depth and tapers toward its ends',()=>{
  const mesh=buildSpriteVolume(rgba(33,33,(x,y)=>Math.hypot(x-16,y-16)<14),33,33);
  let centerDepth=0, tipDepth=0, backDepth=0;
  for(let i=0;i<mesh.length;i+=9){
    const y=mesh[i+1], z=mesh[i+2];
    if(Math.abs(y)<.1) centerDepth=Math.max(centerDepth,z);
    if(Math.abs(y)>.75) tipDepth=Math.max(tipDepth,z);
    backDepth=Math.min(backDepth,z);
  }
  assert.ok(centerDepth>.65,'the side view is nearly as full as the front');
  assert.ok(tipDepth>0 && tipDepth<centerDepth*.6);
  assert.equal(centerDepth,-backDepth);
});
test('a broad body keeps a narrow handle and a transparent opening in its silhouette',()=>{
  const mesh=buildSpriteVolume(rgba(15,13,(x,y)=>
    (x>=1&&x<=8&&y>=2&&y<=10) || (x>=9&&x<=13&&(y===3||y===8||x===13&&y>=3&&y<=8))
  ),15,13);
  let bodyDepth=0, handleDepth=0;
  for(let i=0;i<mesh.length;i+=9){
    const x=mesh[i], z=mesh[i+2];
    if(x<-.18) bodyDepth=Math.max(bodyDepth,z);
    if(x>.55 && Math.abs(mesh[i+1])<.12) handleDepth=Math.max(handleDepth,z);
    if(mesh[i+6]===0 && mesh[i+7]===0 && mesh[i+8]===1){
      assert.ok(x<.25 || x>.71 || mesh[i+1]<-.17 || mesh[i+1]>.24,
        'front-facing faces leave the center of the handle opening clear');
    }
  }
  assert.ok(handleDepth>0 && handleDepth<bodyDepth*.3);
});
test('unreadable and opaque artwork fail cleanly',()=>{
  assert.throws(()=>buildSpriteVolume(new Uint8Array(3),1,1),/size/);
  assert.throws(()=>buildSpriteVolume(rgba(2,2,()=>false),2,2),/visible/);
  assert.throws(()=>buildSpriteVolume(rgba(2,2,()=>true),2,2),/transparent/);
});
