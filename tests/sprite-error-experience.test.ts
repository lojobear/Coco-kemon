import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('Discover persists pending artwork and does not show repeated provider quota errors', () => {
  const source=readFileSync(new URL('../src/components/InfiniteCraftView.tsx',import.meta.url),'utf8');
  const queue=readFileSync(new URL('../src/lib/artworkQueue.ts',import.meta.url),'utf8');
  const app=readFileSync(new URL('../src/App.tsx',import.meta.url),'utf8');
  const studio=readFileSync(new URL('../src/components/SpriteLabModal.tsx',import.meta.url),'utf8');
  assert.doesNotMatch(app,/startArtworkQueue|startSpriteRecovery/);
  const missing = readFileSync(new URL('../src/components/MissingSpritesList.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(studio, /need art/);
  assert.match(missing, /need art/);
  assert.match(missing, /activeSpriteRequestKeys/);
  assert.match(source,/enqueueArtwork\(cleanName, false\)/);
  assert.match(queue,/scheduled.clear\(\)/);
  assert.doesNotMatch(source,/\{spriteIssue\.message\} Your discovery is saved and temporary pixel art is available/);
});


test('Sprite Lab rechecks locally recovered art and mounts gallery thumbnails in batches', () => {
  const emoji=readFileSync(new URL('../src/lib/elementEmoji.ts',import.meta.url),'utf8');
  const grid=readFileSync(new URL('../src/components/SpriteLabModal.tsx',import.meta.url),'utf8');
  const element=readFileSync(new URL('../src/components/ElementSprite.tsx',import.meta.url),'utf8');
  const image=readFileSync(new URL('../src/components/SpriteImage.tsx',import.meta.url),'utf8');
  // Local cache/profile reads notify the grid without asking AI to generate anything.
  assert.match(emoji,/rememberArtwork\(key, cached\);\s*return cached;/);
  assert.match(emoji,/await save\(ELEMENT_SPRITE_CACHE_PREFIX \+ key, data\);[\s\S]*?return data;/);
  assert.match(element,/oddkin-emoji-retry/);
  const viewport=readFileSync(new URL('../src/lib/spriteViewport.ts',import.meta.url),'utf8');
  assert.match(element,/observeSpriteViewport/);
  assert.match(viewport,/rootMargin: '240px 0px'/);
  // A failed Android image decoder can recover when the sprite later appears.
  assert.match(image,/hasFailed/);
  assert.match(image,/window\.addEventListener\('online', retryFailed\)/);
  assert.match(image,/Retry loading/);
  // Never mount the entire collection's image decoders into a single mobile view.
  assert.match(grid,/items\.slice\(0, galleryLimit\)\.map/);
  assert.match(grid,/Show more sprites/);
});

test('Craft navigation and combining do not remount hundreds of sprites or block rendering with saves', () => {
  const app=readFileSync(new URL('../src/App.tsx', import.meta.url),'utf8');
  const craft=readFileSync(new URL('../src/components/InfiniteCraftView.tsx',import.meta.url),'utf8');
  const save=readFileSync(new URL('../src/lib/saveData.ts',import.meta.url),'utf8');
  assert.match(app,/Retain Craft's live board and decoded sprites between tabs/);
  assert.match(app,/display: activeTab === 'infinite-craft' \? 'contents' : 'none'/);
  assert.match(craft,/CanvasBoardTile = React\.memo/);
  assert.match(craft,/canvasItems\.map\(item => <CanvasBoardTile/);
  assert.match(craft,/lastCustomSprites\.current/);
  assert.match(craft,/queueCraftElementsSave\(elements, sanitizeElements\)/);
  assert.match(save,/window\.addEventListener\('pagehide', flushQueuedCraftSave\)/);
  assert.match(save,/queuedCraftWrite = null;\s*cancelCraftWriteTimer\(\)/);
  // Stored sprite reads should not fan out a synthetic event to every gallery
  // listener. Only actual newly persisted sprite art should notify.
  const spriteSource=readFileSync(new URL('../src/lib/elementEmoji.ts',import.meta.url),'utf8');
  assert.match(spriteSource, /function announceSpriteReady/);
});
