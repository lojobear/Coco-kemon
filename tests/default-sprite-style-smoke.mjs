function craftEntryURL(value){const url=new URL(value);url.searchParams.set('view','craft');return url.href;}
import {chromium} from 'playwright';import assert from 'node:assert/strict';
const browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),headless:true,args:['--no-sandbox']});
try{for(const width of [320,412,1440]){
 const page=await browser.newPage({viewport:{width,height:900}});const errors=[];page.on('pageerror',e=>errors.push(e.message));let requests=0;
 await page.route('**/api/element-emoji',async route=>{requests++;await route.abort();});
 await page.goto(craftEntryURL(process.env.BOOP_BASE_URL||'http://127.0.0.1:3000'),{waitUntil:'networkidle'});
 const app = page.locator('#boop-app');
 assert.equal(await app.getAttribute('data-palette'), 'workshop');
 await page.getByRole('button', { name: 'Settings and tools' }).click();
 const appearance = page.getByLabel('Appearance', { exact: true });
 assert.equal(await appearance.inputValue(), 'workshop');
 await appearance.selectOption('light');
 assert.equal(await app.evaluate(element => getComputedStyle(element).backgroundColor), 'rgb(255, 255, 255)');
 const boardSprite = page.locator('.boop-board-item img[data-boop-sprite-art]').first();
 await boardSprite.waitFor();
 const spriteFilter = image => image.evaluate(element => getComputedStyle(element).filter);
 assert.match(await spriteFilter(boardSprite), /drop-shadow\(rgb\(0, 0, 0\)/);
 await appearance.selectOption('dark');
 assert.equal(await app.evaluate(element => getComputedStyle(element).backgroundColor), 'rgb(21, 23, 27)');
 assert.equal(await spriteFilter(boardSprite), 'none');
 await page.reload();
 await page.getByRole('button', { name: 'Settings and tools' }).click();
 assert.equal(await appearance.inputValue(), 'dark');
 await appearance.selectOption('light');
 await page.getByRole('button', { name: 'Close settings' }).click();
 await page.getByRole('navigation',{name:'Main navigation'}).getByRole('button',{name:'Sprites',exact:true}).click();
 const style=page.getByLabel('Change art style',{exact:true});await style.waitFor();assert.equal(await style.inputValue(),'collectible');assert.equal(await style.locator('option:checked').innerText(),'Boop Collectible');
 const spriteLab = page.locator('.boop-sprite-lab');
 assert.equal(await spriteLab.evaluate(element => getComputedStyle(element).getPropertyValue('--sprite-lab-display-scale').trim()), '.44');
 const stage = spriteLab.locator('.boop-preview-viewport');
 assert.match(await spriteFilter(stage.locator('img[data-boop-sprite-art]').first()), /drop-shadow\(rgb\(0, 0, 0\)/);
 assert.equal((await stage.boundingBox()).height, 128);
 assert.equal(await spriteLab.locator('.boop-sprite-preview').evaluate(element => getComputedStyle(element).backgroundColor), 'rgba(0, 0, 0, 0)');
 for(const id of ['arcade','overworld','bdsp','party','monstermenu','sticker','blueprint','stamp']){await style.selectOption(id);assert.equal(await style.inputValue(),id);}
 await style.selectOption('boop');assert.equal(await style.inputValue(),'boop');await style.selectOption('classic');assert.equal(requests,0,'opening the style menu must not generate artwork');assert.deepEqual(errors,[]);
 console.log(`${width}px: Boop Collectible defaults, Arcade 32-bit is selectable, the sprite preview is compact, and browsing triggers no generation`);await page.close();
}}finally{await browser.close();}
