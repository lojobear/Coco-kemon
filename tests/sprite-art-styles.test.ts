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
test('Overworld Miniature 3D is the default without any pixel rendering instructions', () => {
  assert.equal(DEFAULT_SPRITE_ART_STYLE, 'bdsp');
  assert.equal(buildSpritePrompt('Water'), buildSpritePrompt('Water', '', false, 'bdsp'));
  const prompt = buildSpritePrompt('Fire Truck', 'reroll', true);
  assert.match(prompt, /Pokémon Brilliant Diamond and Shining Pearl/);
  assert.match(prompt, /slightly elevated front three-quarter orthographic camera/i);
  assert.match(prompt, /matte materials/);
  assert.match(prompt, /Transparent PNG/);
  assert.match(prompt, /78%/);
  assert.match(prompt, /SHINY \/ ALTERNATE COLORWAY/);
  assert.match(prompt, /reroll/);
  assert.doesNotMatch(prompt, /pixel grid|nearest-neighbour|sharp iridescent pixel highlights|BOOP v19/);
  assert.ok(prompt.length < 3950);
  assert.equal(isPixelSpriteStyle('bdsp'), false);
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
  assert.equal(spriteStyleSize(DEFAULT_SPRITE_ART_STYLE),512);
  assert.equal(spriteStyleSize('party'),32);
  assert.equal(spriteStyleSize('boop'),32);
  assert.equal(isSpriteArtStyle('glossy'), false);
  assert.equal(isSpriteArtStyle('porcelain'), true);
  assert.equal(Object.keys(SPRITE_ART_STYLES).length,28);
  assert.equal(isSpriteArtStyle('__proto__'), false);
  assert.equal(isSpriteArtStyle('arbitrary prompt'), false);
});

test('style menu has twenty-four pixel styles and four smooth styles',()=>{
 const styles=Object.keys(SPRITE_ART_STYLES) as SpriteArtStyle[];
 assert.equal(styles.filter(isPixelSpriteStyle).length,24);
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
