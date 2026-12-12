import assert from 'node:assert/strict';
import test from 'node:test';
import { buildSpriteRelief } from '../src/lib/spriteRelief';

const rgba = (w:number,h:number,on:(x:number,y:number)=>boolean) =>
  Uint8Array.from(Array.from({length:w*h},(_,i)=>[255,100,20,on(i%w,Math.floor(i/w))?255:0]).flat());
test('transparent pixels do not create faces and one pixel creates six sides',()=>{
  const m=buildSpriteRelief(rgba(3,3,(x,y)=>x===1&&y===1),3,3);
  assert.equal(m.length,6*6*9);
  const normals=new Set<string>();
  for(let i=0;i<m.length;i+=9){normals.add(m.slice(i+6,i+9).join(','));assert.ok(m.slice(i,i+9).every(Number.isFinite));}
  assert.equal(normals.size,6);
  assert.equal(m[3],1);
});
test('wider silhouettes gain faceted thickness but remain centred',()=>{
  const m=buildSpriteRelief(rgba(9,9,(x,y)=>x>1&&x<7&&y>1&&y<7),9,9);
  const coords=Array.from(m).filter((_,i)=>i%9===2);
  assert.ok(Math.max(...coords)>.1);
  assert.equal(Math.max(...coords),-Math.min(...coords));
  assert.ok(Math.max(...coords)<.22);
});
test('unreadable and opaque artwork fail cleanly',()=>{
  assert.throws(()=>buildSpriteRelief(new Uint8Array(3),1,1),/size/);
  assert.throws(()=>buildSpriteRelief(rgba(2,2,()=>false),2,2),/visible/);
  assert.throws(()=>buildSpriteRelief(rgba(2,2,()=>true),2,2),/transparent/);
});
