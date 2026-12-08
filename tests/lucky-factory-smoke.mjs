import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';

const { chromium } = await import(process.env.BOOP_PLAYWRIGHT_MODULE || 'playwright');
const args = ['--no-sandbox'];
if (process.env.BOOP_LUCKY_WEBGL === '1') args.push('--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader');
const browser = await chromium.launch({
  headless: true, args,
  ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
});
const out = process.env.BOOP_AUDIT_OUTPUT || '/tmp/boop-viewport/lucky-factory';
await mkdir(out,{recursive:true});
const key = 'lucky-factory.rewards.v1';
try {
  const page = await browser.newPage({viewport:{width:412,height:852}, isMobile:true, hasTouch:true});
  const base = process.env.BOOP_BASE_URL || 'http://127.0.0.1:3000';
  await page.goto(base,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:'Lucky Factory',exact:true}).click({timeout:15_000});
  const dlg = page.getByRole('dialog',{name:'Lucky Factory',exact:true});
  const frame = dlg.frameLocator('iframe');
  await frame.getByText('Machine ready',{exact:true}).waitFor({timeout:15_000});
  const renderer=await frame.locator('#machine').getAttribute('data-renderer');
  assert.ok(['canvas','webgl'].includes(renderer));
  if (process.env.BOOP_LUCKY_WEBGL === '1') assert.equal(renderer,'webgl');
  assert.equal(await frame.getByText('0 finds',{exact:true}).count(),1);
  const before = await page.evaluate(key => localStorage.getItem(key),key);
  assert.equal(before,null);
  await frame.getByRole('button',{name:'Switchback',exact:true}).click();
  await frame.getByRole('button',{name:'Pull the crank'}).click();
  await frame.getByRole('button',{name:'Corkscrew',exact:true}).click({timeout:12_000});
  await frame.getByText('1 find',{exact:true}).waitFor({timeout:37_000});
  await frame.getByRole('button',{name:'Inspect',exact:true}).click();
  await frame.getByText('Build recipe',{exact:true}).click();
  assert.ok(await frame.locator('#buildParts li').count()>=2);
  await frame.getByRole('button',{name:'Close',exact:true}).click();
  const saved = await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
  assert.equal(saved.records.length,1);
  assert.equal(saved.records[0].edition,3);
  assert.equal(saved.records[0].inspiration,'');
  if(await dlg.getByRole('checkbox',{name:'Mix in finds'}).isEnabled()){
    await dlg.getByRole('checkbox',{name:'Mix in finds'}).check();
    await frame.getByText(/Mix mode: some new prizes/).waitFor();
    await dlg.getByRole('checkbox',{name:'Mix in finds'}).uncheck();
    await frame.getByText(/Surprise mode: prizes/).waitFor();
  }
  await page.screenshot({path:out+'/play.png'});
  await page.evaluate(()=>window.dispatchEvent(new Event('boop-native-back')));
  assert.equal(await dlg.count(),0);
  await page.getByRole('button',{name:'Lucky Factory',exact:true}).click();
  await frame.getByText('1 find',{exact:true}).waitFor({timeout:8_000});
  await dlg.getByRole('button',{name:'Close',exact:true}).click();
  console.log('Lucky Factory embedded smoke passed on '+renderer+': two track switches, build recipe, saved prize, and native back.');
} finally {await browser.close();}
