import test from 'node:test';
import assert from 'node:assert/strict';
import { chooseSpriteCandidate, SPRITE_BEST_OF } from '../src/lib/spriteRefine';

test('a passing first render and the default single-render path spend no extra calls', async () => {
  let extras=0;
  const alternate=async()=>{ extras++; return {data:'alternate',score:90}; };
  assert.equal(await chooseSpriteCandidate(async()=>({data:'first',score:90}),alternate),'first');
  assert.equal(await chooseSpriteCandidate(async()=>({data:'first',score:20})),'first');
  assert.equal(extras,0);
});

test('a weak render can be improved, with at most two extra candidate calls', async () => {
  const calls:number[]=[];
  const result=await chooseSpriteCandidate(async()=>({data:'first',score:40}),async index=>{
    calls.push(index);
    return {data:`option-${index}`,score:index===1 ? 70 : 55};
  });
  assert.deepEqual(calls,[1,2]);
  assert.equal(calls.length,SPRITE_BEST_OF.extraCandidates);
  assert.equal(result,'option-1');
});

test('provider failure stops further calls and preserves any completed render',async()=>{
  let calls=0;
  const tryExtra=async()=>{ calls++; throw new Error('rate limit'); };
  assert.equal(await chooseSpriteCandidate(async()=>({data:'first',score:35}),tryExtra),'first');
  assert.equal(calls,1);
  await assert.rejects(chooseSpriteCandidate(async()=>{ throw new Error('rate limit'); },tryExtra),/rate limit/);
  assert.equal(calls,1);
});

test('a rejected optional candidate never erases a previous valid result', async () => {
  const attempts:number[]=[];
  const result=await chooseSpriteCandidate(async()=>({data:'',score:0}),async n=>{
    attempts.push(n);
    if (n===2) throw new Error('quota exhausted');
    return {data:'usable',score:25};
  });
  assert.deepEqual(attempts,[1,2]);
  assert.equal(result,'usable');
});
