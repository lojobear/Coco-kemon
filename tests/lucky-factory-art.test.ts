import assert from 'node:assert/strict';
import test from 'node:test';
import { BoopImageBudgetLedger } from '../server/imageBudgetLedger.js';
import { ImageBudgetExceeded, LuckyArtAlreadyReserved, FLUX2_KLEIN_512_NEURONS } from '../server/imageSpendingGuard.js';
import { createLuckyArtService, luckyArtPrompt, parseLuckyArtInput } from '../server/luckyFactoryArt.js';

const item = { seed: '0123456789abcdef0123456789abcdef', serial: '15' };
const jpeg = Buffer.concat([Buffer.from([255,216,255]), Buffer.alloc(100)]).toString('base64');
const token = 'Bearer verified-user';

function stub(overrides: Partial<NonNullable<Parameters<typeof createLuckyArtService>[0]>> = {}) {
  const cache = new Map<string, string>();
  const calls: string[] = [];
  const request = createLuckyArtService({
    user: async t => t === 'verified-user' ? 'user-id' : null,
    cache: () => ({get: async key => JSON.parse(cache.get(key) ?? 'null'), put: async (key, value) => { cache.set(key, value); }}),
    safe: () => true,
    ai: () => ({ run: async (model, input) => {
      calls.push(model);
      const body = await new Response(input.multipart.body, {headers:{'Content-Type': input.multipart.contentType!}}).formData();
      assert.equal(body.get('width'), '512');
      assert.equal(body.get('height'), '512');
      assert.equal(String(body.get('prompt')).replace(/\r\n/g,'\n'), luckyArtPrompt(item));
      assert.doesNotMatch(String(body.get('prompt')), /verified-user|user-id|0123456789abcdef/);
      return {image: jpeg};
    }}),
    reserve: async (neurons, hash) => { assert.equal(neurons, FLUX2_KLEIN_512_NEURONS); assert.match(hash,/^[0-9a-f]{64}$/); calls.push('reserved'); },
    throttle: () => {},
    ...overrides,
  });
  return { request, calls, cache };
}
test('Lucky Factory authenticates and rejects arbitrary prompt or donor fields', async () => {
  const { request, calls } = stub();
  assert.equal((await request(item)).status,401);
  assert.equal((await request(item,'Bearer expired')).status,401);
  assert.equal((await request({...item,prompt:'not allowed'},token)).status,400);
  assert.equal((await request({...item,inspiration:'Player private seed'},token)).status,400);
  assert.equal(parseLuckyArtInput({...item,serial:'1'.repeat(51)}),null);
  assert.equal(parseLuckyArtInput({...item,serial:'01'}),null);
  assert.deepEqual(calls,[]);
});
test('Lucky Factory uses only one Cloudflare model, caches by signed-in specimen, and coalesces concurrent requests', async () => {
  const { request, calls, cache } = stub();
  const results = await Promise.all([request(item, token),request(item, token)]);
  const expected = {status:200,body:{data:jpeg,mimeType:'image/jpeg',provider:'cloudflare'}};
  assert.deepEqual(results,[expected,expected]);
  assert.deepEqual(await request(item,token),expected);
  assert.deepEqual(calls,['reserved','@cf/black-forest-labs/flux-2-klein-4b']);
  assert.equal(cache.size,1);
});
test('Lucky Factory never calls an image provider when budget, Workers AI, safe mode, or cache are unavailable', async () => {
  const cases = [
    { over:{safe:()=>false}, status:503 },
    { over:{ai:()=>null}, status:503 },
    { over:{cache:()=>null}, status:503 },
    { over:{reserve:async()=>{throw new ImageBudgetExceeded();}}, status:429 },
    { over:{reserve:async()=>{throw new LuckyArtAlreadyReserved();}}, status:409 },
  ];
  for (const {over,status} of cases) {
    const {request,calls}=stub(over);
    assert.equal((await request(item,token)).status,status);
    assert.deepEqual(calls,[]);
  }
});
test('a Cloudflare error or invalid image fails without a second model attempt', async () => {
  for (const output of ['invalid',new Error('provider failure')]) {
    let attempted = 0;
    const { request }=stub({ai:()=>({run:async()=>{
      attempted++;
      if(output instanceof Error)throw output;
      return {image:output};
    }})});
    assert.equal((await request(item,token)).status,503);
    assert.equal(attempted,1);
  }
});
test('Durable Object atomically reserves one Lucky artwork attempt across isolates, without recharging duplicates', async () => {
  const values = new Map<string,unknown>();
  const txn={get:async <T>(key:string)=>values.get(key) as T|undefined, put:async(key:string,value:unknown)=>{values.set(key,value);}};
  let prev:Promise<unknown>=Promise.resolve();
  const state={ storage:{ get:txn.get, transaction<T>(op:(t:typeof txn)=>Promise<T>) {
    const next=prev.then(()=>op(txn));prev=next.catch(()=>{});return next;
  } } };
  const ledger=new BoopImageBudgetLedger(state);
  const reserve=(day:string,key:string)=>ledger.fetch(new Request('https://internal/reserve',{method:'POST',body:JSON.stringify({day,neurons:26.05,floor:0,luckyArtKey:key})})).then(res=>res.json() as Promise<{allowed:boolean;alreadyClaimed?:boolean;used:number}>);
  const x = await Promise.all([reserve('2026-12-08','f'.repeat(64)),reserve('2026-12-08','f'.repeat(64))]);
  assert.equal(x.filter(v=>v.allowed).length,1);
  assert.equal(x.filter(v=>v.alreadyClaimed).length,1);
  assert.equal(x[0].used,26.05);
  assert.equal(x[1].used,26.05);
  assert.equal((await reserve('2026-12-09','f'.repeat(64))).allowed,true);
});
