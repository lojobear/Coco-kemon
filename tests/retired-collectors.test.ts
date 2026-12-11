import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BUILT_IN_PAIR_RECIPES, RETIRED_COLLECTOR_RECIPES } from '../src/lib/builtInPairs';
import { makePairKey, STARTER_ELEMENTS } from '../src/lib/infiniteCraftData';
import { qualifiedConceptName } from '../src/lib/conceptMeaning';
import { resolveSharedPair } from '../src/lib/sharedCraftingEngine';

test('former collector exclusives are reachable through the shared recipe table', async () => {
  const owned = new Set(STARTER_ELEMENTS.map(item => item.name.toLowerCase()));
  for (let size = 0; size < owned.size;) {
    size = owned.size;
    for (const [key, recipe] of Object.entries(BUILT_IN_PAIR_RECIPES)) {
      const [first, second] = key.split(':::');
      if (owned.has(first) && owned.has(second)) {
        owned.add(qualifiedConceptName(recipe.result, `${recipe.explanation || ''} ${first} ${second}`).toLowerCase());
      }
    }
  }

  assert.equal(Object.keys(RETIRED_COLLECTOR_RECIPES).length, 7);
  for (const [key, recipe] of Object.entries(RETIRED_COLLECTOR_RECIPES)) {
    const [first, second] = key.split(':::');
    assert.ok(owned.has(recipe.result.toLowerCase()), recipe.result);
    assert.equal(BUILT_IN_PAIR_RECIPES[makePairKey(second, first)].result, recipe.result);
    assert.equal((await resolveSharedPair(second, first)).result, recipe.result);
  }
  assert.equal((await resolveSharedPair('Water', 'Fire')).result, 'Steam');
});

test('the production cron runs sprite recovery without launching collector jobs', () => {
  const config = JSON.parse(readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8'));
  assert.deepEqual(config.triggers.crons, ['*/10 * * * *']);
  const worker = readFileSync(new URL('../worker.ts', import.meta.url), 'utf8');
  assert.match(worker, /runRecoveryPass\(\)/);
  assert.doesNotMatch(worker, /runBloopTick|tickBots|registerBloopRoutes/);
});
