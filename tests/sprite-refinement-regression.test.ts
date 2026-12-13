import assert from 'node:assert/strict';
import test from 'node:test';
import { refineGeneratedSprite, scoreSprite, snapToMasterPalette, MASTER_PALETTE } from '../src/lib/spriteRefine';

test('refinement preserves per-pixel alpha and the centre while adding one outline', () => {
  const w=28;
  const frame=new Uint8ClampedArray(w*w*4);
  for (let y=5;y<23;y++) for (let x=5;x<23;x++) frame.set([240,190,90,255],(y*w+x)*4);
  frame.set([86,10,90,63],0);
  const alpha=frame.filter((_,i)=>i%4===3);
  assert.ok(refineGeneratedSprite(frame,w,w).outlined>0);
  assert.deepEqual(frame.filter((_,i)=>i%4===3),alpha);
  assert.deepEqual([...frame.slice(0,4)],[86,10,90,63]);
  const centre=(14*w+14)*4;
  assert.ok(frame[centre]>200);
  assert.equal(refineGeneratedSprite(frame,w,w).outlined,0);
});

test('palette snap is deterministic and preserves distinct nearby shades', () => {
  const [r,g,b]=MASTER_PALETTE[31];
  const rgb=new Uint8ClampedArray([r+2,g,b,255,r-2,g,b,255,255,0,255,0]);
  snapToMasterPalette(rgb);
  assert.notDeepEqual(rgb.slice(0,3),rgb.slice(4,7));
  assert.deepEqual([...rgb.slice(8)],[255,0,255,0]);
  assert.equal(snapToMasterPalette(rgb).snapped,0);
});

test('quality score flags empty and disconnected sprites',()=>{
  const f=new Uint8ClampedArray(48*48*4);
  assert.equal(scoreSprite(f,48,48).score,0);
  for(let k=0;k<4;k++) for(let y=0;y<8;y++) for(let x=0;x<8;x++) {
    f.set([100+k*20,130+x*4,160,255],((y+2+24*Math.floor(k/2))*48+x+2+24*(k%2))*4);
  }
  assert.ok(scoreSprite(f,48,48).reasons.includes('scattered fragments'));
});
