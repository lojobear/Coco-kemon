import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSpritePrompt } from '../server/emoji.js';
import { compactSchnellImagePrompt } from '../server/gemini.js';
import { SPRITE_ART_STYLES, DEFAULT_SPRITE_ART_STYLE, isSpriteArtStyle, isPixelSpriteStyle, spriteStyleSize, readPromptArtStyle, type SpriteArtStyle } from '../src/lib/spriteArtStyles.js';
test('explicit styles keep subject and survive compact fallback', () => {
  for (const style of Object.keys(SPRITE_ART_STYLES) as SpriteArtStyle[]) {
    const prompt = buildSpritePrompt('Treasure Chest', 'style-test', false, style);
    assert.match(prompt, /Treasure Chest/);
    if (isPixelSpriteStyle(style)) {
      assert.match(prompt, style === 'monstermenu' ? /readable handheld roster pixel icon/ : /highly detailed 2\.5D pixel sprite/);
      assert.match(prompt, new RegExp(`${spriteStyleSize(style)}x${spriteStyleSize(style)}-style pixel grid`));
      assert.match(prompt, /Square transparent PNG/);
      assert.match(prompt, /nearest-neighbour scaling/);
    }
    assert.equal(readPromptArtStyle(prompt), style);
    const compact = compactSchnellImagePrompt(prompt);
    assert.match(compact, /Treasure Chest/);
    assert.match(compact, /#FF00FF/);
    if (style !== 'classic') {
      assert.ok(compact.includes(SPRITE_ART_STYLES[style].prompt));
      assert.doesNotMatch(prompt, /BOOP v19 COMPACT ISOMETRIC/);
    }
  }
});
test('default generation uses the Toybox Isometric reference style and unknown styles are rejected', () => {
  assert.equal(DEFAULT_SPRITE_ART_STYLE,'toybox');
  assert.equal(buildSpritePrompt('Water'), buildSpritePrompt('Water', '', false, 'toybox'));
  assert.equal(readPromptArtStyle(buildSpritePrompt('Water')),'toybox');
  assert.equal(readPromptArtStyle(buildSpritePrompt('Water','',true)),'toybox');
  const full = buildSpritePrompt('Fire Truck', 'side-view', true);
  const compact = compactSchnellImagePrompt(full);
  for (const prompt of [full, compact]) {
    assert.match(prompt, /elevated three-quarter view/);
    assert.match(prompt, /bold near-black stepped outline/);
    assert.match(prompt, /bright saturated local colours/);
    assert.match(prompt, /3–5 clean stepped shades per material/);
    assert.match(prompt, /small subject-specific details crisp/);
    assert.match(prompt, /#FF00FF/);
  }
  assert.match(compact, /SHINY: change/);
  assert.match(compact, /side-view/);
  assert.ok(compact.length <= 2048);
  assert.equal(spriteStyleSize(DEFAULT_SPRITE_ART_STYLE),192);
  assert.equal(spriteStyleSize('classic'),112);
  assert.equal(spriteStyleSize('boop'),32);
  assert.equal(isSpriteArtStyle('glossy'), false);
  assert.equal(isSpriteArtStyle('porcelain'), true);
  assert.equal(Object.keys(SPRITE_ART_STYLES).length,26);
  assert.equal(isSpriteArtStyle('__proto__'), false);
  assert.equal(isSpriteArtStyle('arbitrary prompt'), false);
});

test('pixel-first menu has twenty-three pixel styles and three smooth experiments',()=>{
 const styles=Object.keys(SPRITE_ART_STYLES) as SpriteArtStyle[];
 assert.equal(styles.filter(isPixelSpriteStyle).length,23);
 assert.equal(styles.filter(s=>!isPixelSpriteStyle(s)).length,3);
 assert.equal(spriteStyleSize('micro'),32);assert.equal(spriteStyleSize('gameboy'),48);assert.equal(spriteStyleSize('hd'),192);assert.equal(spriteStyleSize('glass'),512);
});

test('subject shape takes precedence in full and fallback image prompts', () => {
  for (const name of ['Mushroom', 'Power Drill', 'Gold Ingot']) {
    const full = buildSpritePrompt(name);
    for (const prompt of [full, compactSchnellImagePrompt(full)]) {
      assert.match(prompt, /SHAPE PRIORITY: Build the silhouette from the named subject/);
      assert.match(prompt, /Keep the same natural material across adjoining faces/);
      assert.match(prompt, /real outline and proportions on every side/);
      assert.match(prompt, /foods edible surfaces|edible surfaces for foods/);
      assert.ok(prompt.indexOf('SHAPE PRIORITY:') < prompt.indexOf('ART DIRECTION:'));
    }
  }

  const fruit = buildSpritePrompt('Pear Slice');
  assert.match(fruit, /natural flesh, peel and seed colours/);
  assert.match(compactSchnellImagePrompt(fruit), /flesh and peel around the sides/);

  const longName = `Glassblowing ${'x'.repeat(147)}`;
  for (const style of ['tactics', 'classic', 'furni', 'original', 'monstermenu', 'sticker', 'blueprint', 'stamp', 'toybox'] as const) {
    const compact = compactSchnellImagePrompt(buildSpritePrompt(longName, 'a'.repeat(64), true, style));
    assert.ok(compact.length <= 2048);
    assert.match(compact, /#FF00FF/);
    assert.match(compact, /metal blowpipe/);
    assert.match(compact, /SHINY: change/);
    assert.match(compact, /Reroll variant/);
  }
});
