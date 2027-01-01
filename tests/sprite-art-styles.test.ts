import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSpritePrompt } from '../server/emoji.js';
import { SPRITE_ART_STYLES, DEFAULT_SPRITE_ART_STYLE, isSpriteArtStyle, isPixelSpriteStyle, spriteStyleSize, readPromptArtStyle, type SpriteArtStyle } from '../src/lib/spriteArtStyles.js';
test('explicit styles keep the subject and their own art direction', () => {
  for (const style of Object.keys(SPRITE_ART_STYLES) as SpriteArtStyle[]) {
    const prompt = buildSpritePrompt('Treasure Chest', 'style-test', false, style);
    assert.match(prompt, /Treasure Chest/);
    if (style === 'party') continue;
    if (isPixelSpriteStyle(style)) {
      assert.match(prompt, style === 'monstermenu' ? /readable handheld roster pixel icon/ : /highly detailed 2\.5D pixel sprite/);
      assert.match(prompt, new RegExp(`${spriteStyleSize(style)}x${spriteStyleSize(style)}-style pixel grid`));
      assert.match(prompt, /Square transparent PNG/);
      assert.match(prompt, /nearest-neighbour scaling/);
    }
    assert.equal(readPromptArtStyle(prompt), style);
    assert.match(prompt, /#FF00FF/);
    if (style !== 'classic') {
      assert.ok(prompt.includes(SPRITE_ART_STYLES[style].prompt));
      assert.doesNotMatch(prompt, /BOOP v19 COMPACT ISOMETRIC/);
    }
  }
});
test('the default uses the Arcade 32-bit preset and grid', () => {
  assert.equal(DEFAULT_SPRITE_ART_STYLE, 'arcade');
  const prompt = buildSpritePrompt('Fire Truck', 'reroll', true);
  assert.equal(readPromptArtStyle(prompt), 'arcade');
  assert.match(prompt, /Detailed 32-bit arcade game inventory sprite/);
  assert.match(prompt, /192x192-style pixel grid/);
  assert.match(prompt, /punchy contrast/);
  assert.match(prompt, /clean stepped pixel clusters/);
  assert.match(prompt, /Square transparent PNG/);
  assert.match(prompt, /SHINY \/ ALTERNATE COLORWAY/);
  assert.match(prompt, /reroll/);
  assert.equal(isPixelSpriteStyle('overworld'), true);
  assert.equal(isPixelSpriteStyle('bdsp'), false);
});

test('Arcade carries the geyser lighting and composition across subjects without copying its props', () => {
  const geyser = buildSpritePrompt('mentos geyser');
  assert.match(geyser, /cola bottle/);
  assert.match(geyser, /Three round mint discs/);
  assert.match(geyser, /amber spray/);
  for (const prompt of [geyser, buildSpritePrompt('Clock Tower'), buildSpritePrompt('Fox', 'fresh', true)]) {
    assert.match(prompt, /inky aubergine outline/);
    assert.match(prompt, /Warm upper-left light/);
    assert.match(prompt, /tiny square highlights/);
    assert.match(prompt, /92%/);
    assert.doesNotMatch(prompt, /generous margins|160x160/);
  }
  assert.doesNotMatch(buildSpritePrompt('Clock Tower'), /cola bottle|mint discs|amber spray/i);
  assert.doesNotMatch(buildSpritePrompt('Mentos Geyser', '', true), /cherry-red label/);
  assert.match(buildSpritePrompt('Steam'), /curl of water vapor/);
});

test('Boop Collectible is selectable with an outlined isometric 112-pixel prompt', () => {
  const prompt = buildSpritePrompt('Fire Truck', 'reroll', true, 'collectible');
  assert.equal(readPromptArtStyle(prompt), 'collectible');
  assert.match(prompt, /elevated three-quarter orthographic view/i);
  assert.match(prompt, /112x112-style pixel grid/);
  assert.match(prompt, /continuous bold near-black outer outline/);
  assert.match(prompt, /handheld menu size/);
});

test('Classic Boop and Party Menu remain selectable', () => {
  const classic = buildSpritePrompt('Fire Truck', '', true, 'classic');
  assert.equal(readPromptArtStyle(classic),'classic');
  assert.match(classic, /BOOP v19 COMPACT ISOMETRIC/);
  assert.match(classic, /MENU ICON READABILITY: Keep the Classic Boop isometric depth/);
  assert.match(classic, /three or four broad, crisp colour steps/);
  assert.match(classic, /SHINY \/ ALTERNATE COLORWAY/);
  const full = buildSpritePrompt('Fire Truck', 'side-view', true, 'party');
  assert.equal(readPromptArtStyle(full),'party');
  assert.match(full, /Miniature pixel art party menu icon of "Fire Truck"/);
  assert.match(full, /32x32 pixel grid/);
  assert.match(full, /1-pixel dark outer outline/);
  assert.match(full, /10–15 colors/);
  assert.match(full, /pure solid white \(#FFFFFF\)/);
  assert.doesNotMatch(full, /#FF00FF|BOOP v19/);
  assert.match(full, /SHINY \/ ALTERNATE COLORWAY/);
  assert.match(full, /side-view/);
  assert.equal(spriteStyleSize(DEFAULT_SPRITE_ART_STYLE),192);
  assert.equal(spriteStyleSize('party'),32);
  assert.equal(spriteStyleSize('boop'),32);
  assert.equal(isSpriteArtStyle('glossy'), false);
  assert.equal(isSpriteArtStyle('porcelain'), true);
  assert.equal(Object.keys(SPRITE_ART_STYLES).length,30);
  assert.equal(isSpriteArtStyle('__proto__'), false);
  assert.equal(isSpriteArtStyle('arbitrary prompt'), false);
});

test('style menu has twenty-six pixel styles and four smooth styles',()=>{
 const styles=Object.keys(SPRITE_ART_STYLES) as SpriteArtStyle[];
 assert.equal(styles.filter(isPixelSpriteStyle).length,26);
 assert.equal(styles.filter(s=>!isPixelSpriteStyle(s)).length,4);
 assert.equal(spriteStyleSize('micro'),32);assert.equal(spriteStyleSize('gameboy'),48);assert.equal(spriteStyleSize('hd'),192);assert.equal(spriteStyleSize('glass'),512);
});

test('subject shape takes precedence in image prompts', () => {
  for (const name of ['Mushroom', 'Power Drill', 'Gold Ingot']) {
    const prompt = buildSpritePrompt(name, '', false, 'classic');
    assert.match(prompt, /SHAPE PRIORITY: Build the silhouette from the named subject/);
    assert.match(prompt, /Keep the same natural material across adjoining faces/);
    assert.match(prompt, /real outline and proportions on every side/);
    assert.match(prompt, /edible surfaces for foods/);
    assert.ok(prompt.indexOf('SHAPE PRIORITY:') < prompt.indexOf('BOOP v19'));
  }
  const fruit = buildSpritePrompt('Pear Slice', '', false, 'classic');
  assert.match(fruit, /natural flesh, peel and seed colours/);
  assert.match(fruit, /flesh and peel around the sides/);
});
