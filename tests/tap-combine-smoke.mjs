function craftEntryURL(value){const url=new URL(value);url.searchParams.set('view','craft');return url.href;}
import {chromium} from 'playwright';import assert from 'node:assert/strict';import {mkdir} from 'node:fs/promises';
const output=process.env.BOOP_AUDIT_OUTPUT||'/tmp/boop-tap-combine';await mkdir(output,{recursive:true});
const browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),headless:true,args:['--no-sandbox']});
try{
 for(const width of [320,412,1440]){
  const page=await browser.newPage({viewport:{width,height:width===1440?900:867},hasTouch:width<700,isMobile:width<700});const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto(craftEntryURL(process.env.BOOP_BASE_URL||'http://127.0.0.1:3000'),{waitUntil:'networkidle'});await page.getByRole('button',{name:'Select Water to combine',exact:true}).waitFor();
  assert.equal(await page.getByRole('button',{name:/Arena/}).count(),0);assert.equal(await page.locator('.craft-procedure-drawer').getAttribute('open'),null);
  const board=await page.locator('.boop-board-layout').boundingBox();const composer=await page.getByRole('region',{name:'Tap to combine'}).boundingBox();
  assert.ok(board.y<180,'board should be near the top');assert.ok(board.height>=270);assert.ok(board.y+board.height<=composer.y+1);assert.ok(composer.y+composer.height<(width===1440?900:867),'composer should fit without scrolling');
  await page.screenshot({path:`${output}/initial-${width}.png`});
  const initialCount=await page.locator('.boop-board-item').count();
  await page.getByRole('button',{name:'Choose first element',exact:true}).click();
  await page.getByRole('complementary',{name:'Your element library'}).locator('.boop-board-library-item > button:first-child').filter({hasText:'Water'}).first().click();
  assert.equal(await page.locator('.boop-board-item').count(),initialCount,'slot picker should reuse a matching board piece');
  await page.getByRole('button',{name:'Clear first ingredient',exact:true}).click();

  for(const name of ['Water','Fire']){const tile=page.getByRole('button',{name:`Select ${name} to combine`,exact:true});if(width<700)await tile.tap();else await tile.click();}
  assert.ok(await page.getByRole('button',{name:'Choose first element: Water',exact:true}).isVisible());assert.ok(await page.getByRole('button',{name:'Choose second element: Fire',exact:true}).isVisible());
  const boardGeometry = () => page.locator('.boop-board-layout').evaluate(element => ({
   top: element.offsetTop, height: element.clientHeight,
   composerTop: document.querySelector('.craft-composer').offsetTop,
  }));
  const beforeCombine = await boardGeometry();
  await page.getByRole('button',{name:'Combine Water + Fire',exact:true}).click();
  const result = page.locator('.boop-board-result');
  await result.locator('strong').filter({hasText:'Steam'}).waitFor();
  assert.deepEqual(await boardGeometry(), beforeCombine, 'craft feedback does not move the board or composer');
  assert.ok(await result.evaluate(element => element.getBoundingClientRect().bottom <=
   document.querySelector('.boop-board-layout').getBoundingClientRect().top), 'feedback stays above the board');
  const resultArt = result.getByRole('button', { name: 'Inspect Steam sprite', exact: true });
  await resultArt.press('Enter');
  const details = page.getByRole('dialog', { name: 'Steam', exact: true });
  await details.waitFor();
  await details.getByText('Category: Elements & Energy', {exact:true}).waitFor();
  assert.ok((await details.locator('.boop-discovery-portrait').boundingBox()).width >= 132);
  const closeDetails = details.getByLabel('Close', { exact: true });
  assert.ok(await closeDetails.evaluate(button => document.activeElement === button));
  await resultArt.focus();
  assert.ok(await closeDetails.evaluate(button => document.activeElement === button), 'the board must stay inert while details are open');
  await page.keyboard.press('Escape');
  await details.waitFor({state:'hidden'});
  assert.ok(await resultArt.evaluate(button => document.activeElement === button));
  await resultArt.press('Enter');
  await details.waitFor();
  await page.evaluate(() => window.dispatchEvent(new Event('boop-native-back')));
  await details.waitFor({state:'hidden'});
  assert.ok(await resultArt.evaluate(button => document.activeElement === button));
  await page.getByRole('button',{name:'Select Steam to combine',exact:true}).click();
  await page.getByRole('button',{name:'Clear first ingredient',exact:true}).click();
  for(const slot of ['first','second']){
   await page.getByRole('button',{name:`Choose ${slot} element`,exact:true}).click();
   const library=page.getByRole('complementary',{name:'Your element library'});await library.waitFor();
   await library.getByRole('textbox',{name:'Search ingredients'}).fill('Water');
   await library.locator('.boop-board-library-item > button:first-child').filter({hasText:'Water'}).first().click();
  }
  assert.equal(await page.locator('.boop-board-item.is-selected').count(),2);const same=page.getByRole('button',{name:'Combine Water + Water',exact:true});assert.ok(await same.isEnabled());
  await page.waitForFunction(()=>document.activeElement?.classList.contains('toybox-combine'));await page.keyboard.press('Enter');await page.locator('.boop-board-result strong').filter({hasText:'Lake'}).waitFor();await page.getByRole('button',{name:'Dismiss result',exact:true}).click();
  await page.getByLabel('Open procedures',{exact:true}).click();await page.getByRole('region',{name:'Board procedures'}).getByRole('button',{name:'Melt',exact:true}).click();assert.equal(await page.locator('.craft-procedure-drawer').getAttribute('open'),null);
  await page.getByRole('button',{name:'Select Earth to combine',exact:true}).click();assert.ok(await page.getByRole('button',{name:'Apply Melt',exact:true}).isEnabled());
  await page.getByRole('button',{name:'Clear first ingredient',exact:true}).click();assert.ok(await page.getByRole('button',{name:'Apply Melt',exact:true}).isDisabled());
  const randomProcess=page.getByRole('button',{name:'Random process',exact:true});
  assert.ok(await randomProcess.isVisible());const randomBounds=await randomProcess.boundingBox();assert.ok(randomBounds.height>=44);assert.ok(randomBounds.y+randomBounds.height<(width===1440?900:867),'random process should fit beside the board controls');
  const countBeforeRandom=await page.locator('.boop-board-item').count();let synthesisRequests=0;
  await page.route('**/api/synthesize',async route=>{synthesisRequests++;await route.abort();});
  let previous=await page.getByLabel('Open procedures',{exact:true}).innerText();
  for(let i=0;i<3;i++){
   if(width<700)await randomProcess.tap();else await randomProcess.click();
   const current=await page.getByLabel('Open procedures',{exact:true}).innerText();assert.notEqual(current,previous);previous=current;
   assert.equal(await page.locator('.craft-procedure-drawer').getAttribute('open'),null);
  }
  assert.equal(synthesisRequests,0);assert.equal(await page.locator('.boop-board-item').count(),countBeforeRandom);
  const navigation=page.getByRole('navigation',{name:'Main navigation'});await navigation.getByRole('button',{name:'Profile',exact:true}).click();await navigation.getByRole('button',{name:'Craft',exact:true}).click();
  assert.equal((await page.getByLabel('Open procedures',{exact:true}).innerText()).replace(/\s+/g,' '),previous.replace(/\s+/g,' '),'random process selection should persist across pages');
  assert.deepEqual(errors,[]);const size=await page.evaluate(()=>({width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}));assert.ok(size.scroll<=size.width+1);
  console.log(`${width}px: board-first screen, tap two pieces, library ingredient slots, same-element pair, keyboard Combine, collapsed procedures and visible Random process selection/persistence passed`);await page.close();
 }
}finally{await browser.close();}
