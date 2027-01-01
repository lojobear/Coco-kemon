import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { arcadeOriginal } from '../src/lib/arcadeOriginals';
import { finishArcadePixels, alphaBounds } from '../src/lib/miniSpriteStyle';
import { spriteStyleSize } from '../src/lib/spriteArtStyles';
import { assertTransparentSprite } from '../src/lib/spritePixelCleanup';

test('original artwork is transparent, distinct per meaning and small enough for local saves', () => {
  const names = ['  MENTOS  GEYSER ', 'Crush (drink)', 'Crush (action)', 'Crush (romance)', 'Crush (compaction)'];
  const paths = names.map(arcadeOriginal);
  assert.equal(new Set(paths).size, names.length);
  assert.equal(arcadeOriginal('Crush'), undefined);
  assert.equal(arcadeOriginal('Mentos'), undefined);
  assert.equal(arcadeOriginal('constructor'), undefined);
  for (const path of paths) {
    assert.ok(path);
    const png = readFileSync(new URL('../public' + path, import.meta.url));
    assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
    assert.equal(png.readUInt32BE(16),512);
    assert.equal(png.readUInt32BE(20),512);
    assert.ok(png.includes(Buffer.from('tRNS')));
    assert.ok(('data:image/png;base64,'+png.toString('base64')).length <= 100000);
  }
});

test('Arcade preserves fine highlights, inked edges and openings at its final resolution', () => {
  const size = spriteStyleSize('arcade');
  assert.equal(size,192);
  const pixels = new Uint8ClampedArray(size*size*4);
  const at = (x:number,y:number) => (y*size+x)*4;
  for(let y = 10; y < 180; y++) for(let x = 10; x < 180; x++) {
    if (x === 40) continue;
    pixels.set(x===10 ? [30,8,30,255] : [x,165,y,255], at(x,y));
  }
  pixels.set([255,255,255,255],at(100,100));
  finishArcadePixels(pixels,size);
  assertTransparentSprite(pixels,size,size);
  assert.equal(alphaBounds(pixels,size,size)?.left,10);
  assert.equal(pixels[at(40,60)+3],0);
  assert.ok(pixels[at(100,100)]>240);
  assert.deepEqual(Array.from(pixels.slice(at(180,60),at(180,60)+4)),[38,13,45,255]);
  assert.equal(pixels[at(181,60)+3],0);
  assert.ok(new Set(new Uint32Array(pixels.buffer)).size<=98);
});
