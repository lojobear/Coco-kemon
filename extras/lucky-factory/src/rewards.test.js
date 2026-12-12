import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {mintToken,assembly,reward,readSeeds,readRecords,TRAIT_COMBINATIONS,FORMS,ORIGINS,MATERIALS,MARKS} from './rewards.js';
const ids=new Set(),combinations=new Set(),bins=[0,0,0,0],forms=new Set(),origins=new Set(),mats=new Set(),marks=new Set();
const n=4096;
for(let i=0;i<n;i++){
 const seed=mintToken(webcrypto),x=reward(seed);
 assert.deepEqual(reward(seed),x);assert.ok(!ids.has(seed));ids.add(seed);
 combinations.add([x.f,x.m,x.o,x.k].join('.'));bins[x.r]++;forms.add(x.f);origins.add(x.o);mats.add(x.m);marks.add(x.k);
}
assert.ok(combinations.size>3900);
assert.deepEqual([forms.size,origins.size,mats.size,marks.size],[FORMS.length,ORIGINS.length,MATERIALS.length,MARKS.length]);
assert.equal(TRAIT_COMBINATIONS,147456);
const sample=[...ids].slice(0,4);
assert.deepEqual(readSeeds(JSON.stringify({v:1,seeds:[sample[0],null,...sample]})),sample);
assert.deepEqual(readSeeds(JSON.stringify({v:2,seeds:sample})),[]);
assert.throws(()=>reward('fake'),RangeError);
const normal=reward(sample[0],2),mixed=reward(sample[0],2,'Rain Drizzle');
assert.deepEqual(reward(sample[0],2,'Rain Drizzle'),mixed);
assert.equal(normal.inspiration,'');assert.equal(mixed.inspiration,'Rain Drizzle');assert.notEqual(mixed.sourceHue,null);
assert.deepEqual(readRecords(JSON.stringify({v:1,seeds:sample})).map(x=>x.edition),[1,1,1,1]);
assert.deepEqual(readRecords(JSON.stringify({v:2,records:[{seed:sample[0],edition:2,inspiration:'Rain Drizzle'}]})),[{seed:sample[0],edition:2,inspiration:'Rain Drizzle'}]);
const large=String(16n**100n);assert.equal(assembly(sample[0],large).filter(x=>x.kind==='serial').length,101);
const encode=x=>assembly(sample[0],String(x)).filter(c=>c.kind==='serial').map(c=>c.part).join('/');
const recipes=new Set(Array.from({length:256},(_,i)=>encode(i+1)));
assert.equal(recipes.size,256);
const built=reward(sample[0],3,'Rain Drizzle',large);assert.deepEqual(built,reward(sample[0],3,'Rain Drizzle',large));assert.ok(built.build.length>101);
assert.deepEqual(readRecords(JSON.stringify({v:2,records:[{seed:sample[0],edition:3,inspiration:'Rain Drizzle',serial:large}]}))[0].serial,large);
console.log({verifiedSeeds:n,distinctTraitCombinations:combinations.size,raritySamples:bins,availableTraitCombinations:TRAIT_COMBINATIONS});
