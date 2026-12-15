import test from 'node:test';
import assert from 'node:assert/strict';
import { compressedCloudSave } from '../server/compressedCloudSave';

test('compressed cloud save forwards exact JSON and caller authorization', async () => {
  const original = globalThis.fetch;
  const payload = {save_payload:{version:3,crafting:[{name:'冰',description:'x'.repeat(10000)}],foundry:{},economy:{coins:52684}},expected_revision:7};
  const body = await new Response(new Blob([JSON.stringify(payload)]).stream().pipeThrough(new CompressionStream('gzip'))).blob();
  assert.ok(body.size < 1000);
  try {
    globalThis.fetch = async (_url, init) => {
      assert.equal(new Headers(init?.headers).get('Authorization'),'Bearer test-token');
      assert.deepEqual(JSON.parse(String(init?.body)),payload);
      return Response.json({payload:payload.save_payload,revision:8});
    };
    const response = await compressedCloudSave(new Request('https://example.com/api/cloud-save',{method:'POST',headers:{Authorization:'Bearer test-token','Content-Type':'application/gzip'},body}));
    assert.equal(response.status,200);
    assert.deepEqual(await response.json(),{payload:payload.save_payload,revision:8});
    const unauthorized = await compressedCloudSave(new Request('https://example.com/api/cloud-save',{method:'POST',headers:{'Content-Type':'application/gzip'},body}));
    assert.equal(unauthorized.status,401);
  } finally { globalThis.fetch = original; }
});
