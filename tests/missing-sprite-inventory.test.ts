import test from 'node:test';
import assert from 'node:assert/strict';
import { spriteInventoryItems, spriteInventoryState } from '../src/lib/missingSpriteInventory';
import type { ArtworkTask } from '../src/lib/artworkQueue';
import type { InfiniteElement } from '../src/lib/infiniteCraftData';

const discoveries = [
  { id: 'river', name: 'River', discoveredAt: 10 },
  { id: 'opal', name: ' Opal Dragon ', discoveredAt: 20, unlockedShiny: true },
  { id: 'gem', name: 'Cobalt Gem', discoveredAt: 30, customSpriteUrl: 'data:image/png;base64,AAAA' },
] as any[];

test('inventory includes all Craft variants newest first and distinguishes custom artwork', () => {
  const items = spriteInventoryItems(discoveries as any);
  assert.equal(items.length, 4);
  assert.deepEqual(items.map(x => x.name), ['Cobalt Gem', 'Opal Dragon', 'Opal Dragon', 'River']);
  assert.deepEqual(items.map(x => x.shiny), [false, false, true, false]);
  assert.equal(items[0].customArt, true);
  assert.equal(items[2].key, 'shiny:opal dragon');
});

test('saved images, pending jobs, and missing art have distinct statuses', () => {
  const [custom, regular, shiny, missing] = spriteInventoryItems(discoveries as any);
  const pending: ArtworkTask[] = [
    { name: 'Opal Dragon', shiny: true, lastError: 'Provider unavailable' },
    { name: 'Opal Dragon', shiny: false, scheduled: true },
  ];
  assert.equal(spriteInventoryState(custom, undefined, pending).state, 'ready');
  assert.equal(spriteInventoryState(regular, true, pending).state, 'ready');
  assert.equal(spriteInventoryState(regular, false, pending).state, 'queued');
  assert.equal(spriteInventoryState(shiny, false, pending).state, 'retry');
  assert.equal(spriteInventoryState(missing, false, pending).state, 'missing');
  assert.equal(spriteInventoryState(missing, undefined, pending).state, 'checking');
});

test('list does not generate artwork while checking stored files', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../src/components/MissingSpritesList.tsx', import.meta.url), 'utf8');
  assert.match(src, /getElementEmoji\(name, false, '', false, shiny\)/);
  assert.match(src, /Queue up to 5 missing/);
  assert.match(src, /status.state === 'missing'/);
  const studio = readFileSync(new URL('../src/components/SpriteLabModal.tsx', import.meta.url), 'utf8');
  assert.match(studio, /<MissingSpritesList elements=\{inventoryElements\}/);
});

test('queued, preparing, and actual image requests report distinct states', () => {
  const [sprite] = spriteInventoryItems([{ id: '1', name: 'Paper Castle' } as InfiniteElement]);
  const task = { name: sprite.name, shiny: false, scheduled: true };
  assert.equal(spriteInventoryState(sprite, undefined, [task]).state, 'queued');
  assert.equal(spriteInventoryState(sprite, undefined, [{ ...task, active: true }]).state, 'preparing');
  assert.equal(spriteInventoryState(sprite, false, [task], true).state, 'generating');
  assert.equal(spriteInventoryState(sprite, true, [task], true).state, 'ready');
  assert.equal(spriteInventoryState(sprite, false, [{ ...task, scheduled: false, lastError: 'Timeout' }]).state, 'retry');
});

test('missing sprite status displays the saved failure reason until the item is queued again', () => {
  const [sprite] = spriteInventoryItems([{ id: '1', name: 'Copper Kettle' } as InfiniteElement]);
  const task = { name: sprite.name, shiny: false };
  for (const reason of [
    'The image provider blocked this sprite. You can preview a different art style in Sprites.',
    'The image provider reached a request limit. Try again later.',
  ]) {
    const failed = { ...task, lastError: reason };
    assert.deepEqual(spriteInventoryState(sprite, false, [failed]), { state: 'retry', label: reason });
    assert.equal(spriteInventoryState(sprite, false, [{ ...failed, scheduled: true }]).label, 'Queued for generation');
    assert.equal(spriteInventoryState(sprite, true, [failed]).label, 'Sprite saved');
  }
  assert.equal(spriteInventoryState(sprite, false, [{ ...task, lastError: '  ' }]).label, 'Ready to try again');
});
