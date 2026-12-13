import assert from 'node:assert/strict';
import test from 'node:test';
import express from 'express';
import { cloudflareNeuronUsage, meteringWindow, parseNeuronTotal, queryMeteredNeurons } from '../server/cloudflareNeuronUsage.js';

const answer = (rows: unknown[]) => ({ data: { viewer: { accounts: [{ aiInferenceAdaptiveGroups: rows }] } } });
const usage = { sum: { totalNeurons: 3083.257482147217 } };
const now = Date.parse('2026-12-12T20:36:00Z');

test('accepts Cloudflare usage, not a reservation estimate', async () => {
  const fakeFetch: typeof fetch = async (url, options) => {
    assert.equal(url, 'https://api.cloudflare.com/client/v4/graphql');
    assert.equal(new Headers(options?.headers).get('Authorization'), 'Bearer test-secret');
    const { query, variables } = JSON.parse(String(options?.body));
    assert.match(query, /sum \{ totalNeurons \}/);
    assert.deepEqual(variables, { account: 'test-account', start: '2026-12-12T00:00:00Z', end: '2026-12-12T20:36:00.000Z' });
    return Response.json(answer([usage]));
  };
  const result = await queryMeteredNeurons('test-account', 'test-secret', now, fakeFetch);
  assert.equal(result.used, usage.sum.totalNeurons);
  assert.equal(result.freeAllowance, 10000);
  assert.equal(result.checkedAt, now);
  assert.equal(result.resetAt, Date.parse('2026-12-13T00:00:00Z'));
  assert.ok(!JSON.stringify(result).includes('test-secret'));
});

test('distinguishes a valid empty day from missing data or an API error', async () => {
  assert.equal(parseNeuronTotal(answer([])), 0);
  assert.throws(() => parseNeuronTotal({ ...answer([usage]), errors: [{ message: 'denied' }] }));
  assert.throws(() => parseNeuronTotal({ data: { viewer: { accounts: [] } } }));
  assert.throws(() => parseNeuronTotal(answer([{ sum: { totalNeurons: null } }])));
  await assert.rejects(queryMeteredNeurons('test-account', 'test-secret', now, async () => new Response(null, { status: 403 })));
});

test('switches metering days at midnight UTC', () => {
  const reset = Date.parse('2026-12-13T00:00:00Z');
  assert.equal(meteringWindow(reset - 1).resetAt, reset);
  assert.equal(meteringWindow(reset).start, '2026-12-13T00:00:00Z');
  assert.equal(meteringWindow(reset).resetAt, reset + 86_400_000);
});

test('serves private non-cacheable responses and hides the meter from guests', async t => {
  const app = express();
  app.get('/api/sprite-recovery/metered-usage', cloudflareNeuronUsage);
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>(resolve => server.once('listening', resolve));
  t.after(() => { server.close(); });
  const addr = server.address();
  assert.ok(addr && typeof addr !== 'string');
  const result = await fetch(`http://127.0.0.1:${addr.port}/api/sprite-recovery/metered-usage`);
  assert.equal(result.status, 404);
  assert.equal(result.headers.get('Cache-Control'), 'private, no-store');
});
