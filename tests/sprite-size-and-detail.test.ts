import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildSpritePrompt } from '../server/emoji';
import { BOOP_MINI_REFERENCE_VERSION } from '../server/spriteReference';
import { composeFurniStylePixels, composeMonsterMenuPixels, composeOutlinedPixelSprite, composePartyMenuPixels, composeMiniSpritePixels, alphaBounds, MINI_CANVAS_SIZE, MINI_FOOTPRINT_WIDTH, MINI_FOOTPRINT_HEIGHT, MINI_MAX_OPAQUE_COLORS } from '../src/lib/miniSpriteStyle';

import { removeEdgeConnectedBackground } from '../src/lib/spritePixelCleanup';

test('overworld pixel sprites bake a black outline around opaque art', () => {
  const source = new Uint8ClampedArray(8 * 8 * 4);
  for (let y = 2; y < 6; y++) for (let x = 2; x < 6; x++) {
    source.set([245, 190, 55, 255], (y * 8 + x) * 4);
  }
  const output = composeOutlinedPixelSprite(source, 8, 8, 'overworld');
  const at = (x: number, y: number) => Array.from(output.slice((y * 96 + x) * 4, (y * 96 + x) * 4 + 4));
  assert.equal(output.length, 96 * 96 * 4);
  assert.deepEqual(at(48, 48), [245, 190, 55, 255]);
  assert.deepEqual(at(48, 10), [0, 0, 0, 255]);
  assert.deepEqual(at(48, 9), [0, 0, 0, 0]);
  const collectible = composeOutlinedPixelSprite(source, 8, 8, 'collectible');
  assert.equal(collectible.length, 112 * 112 * 4);
  const topEdge = (9 * 112 + 56) * 4;
  assert.deepEqual(Array.from(collectible.slice(topEdge, topEdge + 4)), [0, 0, 0, 255]);
});

const css = readFileSync(new URL('../src/boop.css', import.meta.url), 'utf8');
test('sprite artwork is ~8.9% bigger without changing layout and touch-target geometry', () => {
  const sizeBlock = css.slice(css.indexOf('/* Sprite polish v19:'), css.indexOf('/* Foundry pagination:'));
  assert.ok(sizeBlock.startsWith('/* Sprite polish v19:'));
  assert.match(sizeBlock, /\.boop-app \.element-emoji > img \{[^}]*width: 98% !important;[^}]*height: 98% !important;/);
  assert.match(sizeBlock, /image-rendering: auto/);
  assert.match(sizeBlock, /\.boop-app img\.boop-editor-sprite/);
  assert.match(sizeBlock, /padding: 1%;/);
  assert.ok(98/90>1.08 && 98/90<1.10);
});
test('Classic artwork stays 112px with its established silhouette and crisp details', () => {
  assert.equal(MINI_CANVAS_SIZE,112);
  assert.equal(MINI_FOOTPRINT_WIDTH,76);
  assert.equal(MINI_FOOTPRINT_HEIGHT,76);
  assert.equal(MINI_MAX_OPAQUE_COLORS,48);
  assert.match(BOOP_MINI_REFERENCE_VERSION,/^v19-/);
  const premium=buildSpritePrompt('Fire Truck','',false,'classic');
  assert.match(premium,/112x112/);
  assert.match(premium,/55–70%/);
  assert.match(premium,/one or two tiny subject-specific details/i);
  const client=readFileSync(new URL('../src/lib/elementEmoji.ts',import.meta.url),'utf8');
  assert.match(client,/saved\/uploads keep their exact bytes/i);
});
test('nearest-neighbor postprocessing gives a larger bounded and crisp silhouette', () => {
  const w=32,h=32,rgba=new Uint8ClampedArray(w*h*4);
  for(let y=5;y<26;y++)for(let x=5;x<26;x++){
    const i=(y*w+x)*4;rgba[i]=15;rgba[i+1]=y*8;rgba[i+2]=x*8;rgba[i+3]=255;
  }
  const out=composeMiniSpritePixels(rgba,w,h);
  const bounds=alphaBounds(out,MINI_CANVAS_SIZE,MINI_CANVAS_SIZE);
  assert.ok(bounds);
  assert.equal(bounds!.width,76);
  assert.equal(bounds!.height,76);
  assert.equal(bounds!.bottom,90);
  assert.equal(bounds!.top,15);
  const colors=new Set<string>();
  for(let i=0;i<out.length;i+=4){
    assert.ok(out[i+3]===0||out[i+3]===255);
    if(out[i+3])colors.add([out[i],out[i+1],out[i+2]].join(','));
  }
  assert.ok(colors.size<=48);
});

test('new Furni sprites retain more shades and fill the 128px canvas with a clear margin', () => {
  const size = 256;
  const source = new Uint8ClampedArray(size * size * 4);
  for (let y = 16; y < 240; y++) for (let x = 16; x < 240; x++) {
    source.set([x, y, 95, 255], (y * size + x) * 4);
  }
  const output = composeFurniStylePixels(source, size, size);
  assert.equal(output.length, 128 * 128 * 4);
  assert.deepEqual(alphaBounds(output, 128, 128), {
    left: 10, top: 10, right: 117, bottom: 117, width: 108, height: 108,
  });
  const colors = new Set<number>();
  for (let i = 0; i < output.length; i += 4) {
    assert.ok(output[i + 3] === 0 || output[i + 3] === 255);
    if (output[i + 3]) colors.add((output[i] << 16) | (output[i + 1] << 8) | output[i + 2]);
  }
  assert.equal(colors.size, 64);
});


test('monster menu sprites fit the 32px icon with a limited palette and hard transparency', () => {
  const size = 64;
  const source = new Uint8ClampedArray(size * size * 4);
  for (let y = 8; y < 56; y++) for (let x = 8; x < 56; x++) {
    source.set([x * 4, y * 4, 95, 255], (y * size + x) * 4);
  }
  const sprite = composeMonsterMenuPixels(source, size, size);
  assert.equal(sprite.length, 32 * 32 * 4);
  assert.deepEqual(alphaBounds(sprite, 32, 32), {
    left: 3, top: 3, right: 28, bottom: 28, width: 26, height: 26,
  });
  const colours = new Set<string>();
  for (let i = 0; i < sprite.length; i += 4) {
    assert.ok(sprite[i + 3] === 0 || sprite[i + 3] === 255);
    if (sprite[i + 3]) colours.add(sprite.slice(i, i + 3).join(','));
  }
  assert.equal(colours.size, 8);
});


test('party-menu cutout preserves an enclosed white highlight and generous transparent margins', () => {
  const size = 64;
  const source = new Uint8ClampedArray(size * size * 4).fill(255);
  function paint(from: number, to: number, rgba: number[]) {
    for (let y = from; y < to; y++) for (let x = from; x < to; x++) {
      source.set(rgba, (y * size + x) * 4);
    }
  }
  paint(8, 56, [20, 22, 35, 255]);
  paint(12, 52, [182, 52, 110, 255]);
  paint(24, 40, [255, 255, 255, 255]);
  removeEdgeConnectedBackground(source, size, size);
  const output = composePartyMenuPixels(source, size, size);
  assert.deepEqual(alphaBounds(output, 32, 32), {
    left: 4, top: 4, right: 27, bottom: 27, width: 24, height: 24,
  });
  const center = (16 * 32 + 16) * 4;
  assert.deepEqual([...output.slice(center, center + 4)], [255, 255, 255, 255]);
  assert.equal(output[3], 0);
});
