import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ARCADE_SPRITE_ENGINE_VERSION } from '../server/emoji';
import { setPersistentCacheBinding } from '../server/cacheBinding';
import { normalizeRecoveryInput, recoveryKey, serverSpriteKey, lookupRecoveryBatch } from '../server/spriteRecovery';

test('old recovery requests can find cached art without queueing missing sprites', async () => {
  const reads: string[] = [];
  const valid = { data: 'A'.repeat(180), mimeType: 'image/png' };
  const key = 'element-sprite-v9:' + serverSpriteKey('Glassblowing', false);
  const legacyKey = `element-sprite-v9:${ARCADE_SPRITE_ENGINE_VERSION}:wooden wagon`;
  setPersistentCacheBinding({
    get: async name => { reads.push(name); return name === key || name === legacyKey ? valid : null; },
    put: async () => assert.fail('sprite lookup wrote to KV'),
  });
  try {
    const input = [
      { name: ' Glassblowing ', shiny: false },
      { name: 'Glassblowing', shiny: false },
      { name: 'Glassblowing', shiny: true },
      { name: 'Space Rations', shiny: false },
      { name: 'Wooden Wagon', shiny: false },
    ];
    assert.deepEqual(await lookupRecoveryBatch(input), ['glassblowing', 'wooden wagon']);
    assert.equal(reads.filter(read => read === key).length, 1);
    assert.deepEqual(normalizeRecoveryInput({ name: ' Space  Rations ', shiny: false }), { name: 'Space Rations', shiny: false });
    assert.notEqual(recoveryKey('Tree', false), recoveryKey('Tree', true));
  } finally {
    setPersistentCacheBinding(undefined);
  }
});

test('production starts no sprite recovery worker or browser retry loop', () => {
  const worker = readFileSync(new URL('../worker.ts', import.meta.url), 'utf8');
  const config = JSON.parse(readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8'));
  const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(worker, /scheduled\(|runRecoveryPass/);
  assert.deepEqual(config.triggers?.crons ?? [], []);
  assert.equal(config.vars.BOOP_SAFE_SPENDING, '1');
  assert.doesNotMatch(app, /startSpriteRecovery|startArtworkQueue/);
});
