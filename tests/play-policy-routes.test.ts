import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import express from 'express';
import { registerAccountDeletion } from '../server/accountDeletion';
import { registerPlayerReports } from '../server/playerReports';
import { setPersistentCacheBinding } from '../server/cacheBinding';
import { generateGeminiImage, publicFailure } from '../server/gemini';
import { setWorkersAiBinding } from '../server/workersAi';

test('reports persist privately and deletion requests require the verified session owner', async () => {
  const userId = '27bcc496-7290-4b24-8a01-ce2cbec433ff';
  const records = new Map<string, any>();
  setPersistentCacheBinding({
    get: async key => records.get(key),
    put: async (key, value) => { records.set(key, JSON.parse(value)); },
  });
  const app = express();
  app.use(express.json());
  registerPlayerReports(app);
  registerAccountDeletion(app, async token => token === 'valid-session' ? userId : undefined);
  const server = app.listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    const post = (path: string, body: unknown, token?: string) => fetch(`http://127.0.0.1:${address.port}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body),
    });
    const report = await post('/api/player-report', { kind: 'ai-content', subject: 'Sprite', details: 'Unsafe sample', userId });
    assert.equal(report.status, 201);
    const { id } = await report.json();
    const saved = [...records.values()].find(entry => entry.id === id);
    assert.equal(saved.subject, 'Sprite');
    assert.equal(saved.userId, undefined);
    const rejected = await post('/api/player-report', { kind: 'ai-content', subject: 'Sprite', details: '' });
    assert.equal(rejected.status, 400);

    const unauthenticated = await post('/api/account-deletion', { confirm: 'DELETE', userId }, 'other-session');
    assert.equal(unauthenticated.status, 401);
    const unconfirmed = await post('/api/account-deletion', { confirm: 'NO' }, 'valid-session');
    assert.equal(unconfirmed.status, 400);
    const deletion = await post('/api/account-deletion', { confirm: 'DELETE', userId: 'someone-else' }, 'valid-session');
    assert.equal(deletion.status, 202);
    const receipt = await deletion.json();
    const duplicate = await post('/api/account-deletion', { confirm: 'DELETE' }, 'valid-session');
    assert.deepEqual(await duplicate.json(), receipt);
    assert.equal(records.get('boop:account-deletion:v1:' + userId)?.userId, userId);
    assert.equal(records.size, 2);
  } finally {
    setPersistentCacheBinding(undefined);
    server.close();
  }
});

test('a provider safety rejection stops sprite generation before fallback', async () => {
  const original = process.env.BOOP_SAFE_SPENDING;
  delete process.env.BOOP_SAFE_SPENDING;
  const models: string[] = [];
  setWorkersAiBinding({ run: async model => {
    models.push(model);
    throw new Error('Cloudflare Workers AI error 3030');
  } });
  try {
    await assert.rejects(generateGeminiImage('A crafting sprite'), error => publicFailure(error).status === 422);
    assert.deepEqual(models, ['@cf/black-forest-labs/flux-2-klein-4b']);
  } finally {
    if (original !== undefined) process.env.BOOP_SAFE_SPENDING = original;
    setWorkersAiBinding(undefined);
  }
});
