import test from 'node:test';
import assert from 'node:assert/strict';
import { qualifiedConceptName, displayConceptName } from '../src/lib/conceptMeaning';
import { resolveSharedPair, applySharedPairDiscovery } from '../src/lib/sharedCraftingEngine';
import { type InfiniteElement, makePairKey } from '../src/lib/infiniteCraftData';
import { spriteVariantKey, spriteProfileKey } from '../src/lib/spriteVariant';
import { validateCraft } from '../src/lib/saveData';
import { buildSpriteCatalog } from '../src/lib/spriteCatalog';
import { collectKitchenStep, runKitchenStep } from '../src/lib/kitchen/engine';
import { buildSpritePrompt } from '../server/emoji';
import { normalizeDiscoveryCandidates, chooseConcept, conceptDNAFor } from '../server/discovery';
import { categoryForDiscovery } from '../src/lib/collectionCategories';

const cases = [
  ['Orange', 'Soda', 'drink', 'Food & Drink', /orange soda bottle/],
  ['Hammer', 'Rock', 'action', 'Language & Ideas', /hammer striking a rock/],
  ['Love', 'Attraction', 'romance', 'Language & Ideas', /blushing heart/],
  ['Pressure', 'Car', 'compaction', 'Vehicles', /crumpled car/],
] as const;
const common = {shiny:false, glitch:false, celestial:false, holo:false, tier:'common'} as const;

test('four meanings survive reversed recipes, repeated crafts, artwork lookups and saves', async () => {
  let items: InfiniteElement[] = [];
  for (const [first,second,sense,category,visual] of cases) {
    const name = 'Crush (' + sense + ')';
    assert.equal(qualifiedConceptName('Crush', {recipe:{first,second}}), name);
    const forward = await resolveSharedPair(first,second);
    const reverse = await resolveSharedPair(second,first);
    assert.equal(forward.result,name);
    assert.equal(reverse.result,name);
    const added = applySharedPairDiscovery(items,forward,first,second,common);
    assert.equal(added.isNew,true);
    assert.equal(added.main.category,category);
    const again = applySharedPairDiscovery(added.elements,{...reverse,result:'Crush'},second,first,common);
    assert.equal(again.isNew,false);
    assert.equal(again.main.id,added.main.id);
    assert.equal(again.main.craftCount,2);
    items = again.elements;
    for (const style of ['arcade','party','classic','bdsp'] as const) {
      const prompt = buildSpritePrompt(name.toLowerCase(),'reroll',true,style);
      assert.match(prompt,visual);
      for (const other of cases) if (other[2] !== sense) assert.doesNotMatch(prompt,other[4]);
    }
  }
  const saved = JSON.parse(JSON.stringify(items));
  assert.ok(validateCraft(saved));
  assert.equal(saved.length,4);
  assert.equal(buildSpriteCatalog(saved,[],[]).length,4);
  assert.equal(new Set(saved.map(item=>item.id)).size,4);
  assert.equal(new Set(saved.map(item=>makePairKey(item.name,'Ice'))).size,4);
  assert.equal(new Set(saved.flatMap(item=>[spriteVariantKey(item.name),spriteVariantKey(item.name,true)])).size,8);
  assert.equal(new Set(saved.map(item=>spriteProfileKey(item.name))).size,4);
  assert.equal((await resolveSharedPair('Ice','Crush (drink)')).result,'Orange Slush');
  assert.equal((await resolveSharedPair('Ice','Crush (action)')).result,'Crushed Ice');
});

test('aliases converge, explicit senses win, unclear evidence leaves old saves alone', () => {
  assert.equal(qualifiedConceptName('Crush (verb)','orange soda'),'Crush (action)');
  assert.equal(qualifiedConceptName('Crush (soda)'),'Crush (drink)');
  assert.equal(qualifiedConceptName('Crush',{category:'Food & Drink'}),'Crush (drink)');
  assert.equal(qualifiedConceptName('Crush','Soda and romance'),'Crush');
  assert.equal(qualifiedConceptName('Jam','strawberry preserve'),'Jam (fruit)');
  assert.equal(qualifiedConceptName('Jam','cars on a highway'),'Jam (traffic)');
  assert.equal(qualifiedConceptName('Pitch','pitcher and batter'),'Pitch (baseball)');
  assert.equal(qualifiedConceptName('Spring','flowers bloom'),'Spring (season)');
  assert.match(buildSpritePrompt('Pitch (music)'),/only the "music" meaning/);
  const old = {name:'Crush',recipe:{first:'Orange',second:'Soda'},category:'Brands',customSpriteUrl:'old'};
  assert.equal(displayConceptName(old),'Crush (drink)');
  assert.equal(categoryForDiscovery(old),'Food & Drink');
  assert.equal(old.name,'Crush');
  assert.equal(old.customSpriteUrl,'old');
  assert.equal(displayConceptName({name:'Crush'}),'Crush (unspecified)');
});

test('provider results acquire the intended meaning before trait registration', () => {
  for (const [first,second,sense] of cases.slice(0,2)) {
    const explanation = sense === 'drink' ? 'Orange flavour makes Soda into a fizzy beverage.' : 'A Hammer can shatter a Rock into pieces.';
    const raw = {result:'Crush',emoji:'✨',explanation,connection:'function',coherence:5,inputFit:5,recognizability:5};
    const normalized = normalizeDiscoveryCandidates(raw,first,second);
    const name = 'Crush (' + sense + ')';
    assert.equal(normalized?.candidates[0]?.result,name);
    assert.equal(chooseConcept(normalized,first,second)?.result,name);
    assert.deepEqual(conceptDNAFor(name)?.parents,[first,second]);
  }
  assert.deepEqual(conceptDNAFor('Crush (drink)')?.parents,['Orange','Soda']);
});

test('Kitchen uses the sense for collection identity while original step dependencies stay executable', () => {
  const step = {toolName:'mix', inputs:['Orange','Soda'], outputName:'Crush',outputEmoji:'🥤',category:'Drink',explanation:'A citrus soda.'};
  const stored = collectKitchenStep([],step);
  assert.equal(stored[0].name,'Crush (drink)');
  assert.equal(step.outputName,'Crush');
  assert.ok(runKitchenStep(step,new Set(['orange','soda'])).has('crush'));
});
