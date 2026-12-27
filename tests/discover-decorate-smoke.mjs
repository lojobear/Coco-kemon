const {chromium}=await import(process.env.BOOP_PLAYWRIGHT_MODULE||'playwright');
import assert from 'node:assert/strict';import {mkdir,readFile} from 'node:fs/promises';
const output=process.env.BOOP_AUDIT_OUTPUT||'/tmp/boop-viewport/discover-decorate';await mkdir(output,{recursive:true});
const browser=await chromium.launch({...process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{},headless:true,args:['--no-sandbox']});
try{for(const width of [320,412,1440]){
 const page=await browser.newPage({viewport:{width,height:width===1440?1024:915}}),errors=[];page.setDefaultTimeout(14000);page.on('pageerror',e=>errors.push(e.message));
 await page.goto(process.env.BOOP_BASE_URL||'http://127.0.0.1:3000',{waitUntil:'networkidle'});const nav=page.getByRole('navigation',{name:'Main navigation'}),room=page.getByRole('region',{name:'My room',exact:true});await room.waitFor();assert.ok(await nav.getByRole('button',{name:'Rooms',exact:true}).getAttribute('aria-current'));
 const camera = page.getByRole('region', { name: 'Room view', exact: true });
 assert.ok(await camera.evaluate(element => Math.abs(element.clientHeight - element.closest('main').clientHeight) <= 1));
 if (width < 500) {
  assert.ok(await camera.evaluate(element => element.scrollLeft > 0 && element.scrollWidth > element.clientWidth));
  assert.ok(await camera.evaluate(element => {
   const viewport=element.getBoundingClientRect();
   const scene=element.querySelector('.room-scene').getBoundingClientRect();
   return scene.left+scene.width*.196>=viewport.left-1 && scene.left+scene.width*.804<=viewport.right+1;
  }),'the whole floor should fit at the default phone framing');

 }
 await page.getByRole('button', { name: 'Fit room', exact: true }).click();
 assert.ok(await camera.locator('.room-scene').evaluate(scene => {
  const bounds = scene.getBoundingClientRect();
  const view = scene.parentElement.getBoundingClientRect();
  return bounds.width <= view.width + 1 && bounds.height <= view.height + 1;
 }));
 await page.getByRole('button', { name: 'Fill screen', exact: true }).click();
 await page.screenshot({path:`${output}/home-${width}.png`});
 const save=async()=>{if(width<900)await page.getByRole('button',{name:'Save room from editor',exact:true}).click();else await page.getByRole('button',{name:'Save room',exact:true}).click();await page.getByText('Room saved with your game progress.',{exact:true}).waitFor();};
 await page.getByRole('button',{name:'Choose room style',exact:true}).click();assert.ok(await page.getByRole('button',{name:'Use Sunlit conservatory, unlocks at 5 discoveries',exact:true}).isDisabled());await page.getByRole('button',{name:'Cancel',exact:true}).click();
 for(let i=0;i<5;i++){
  await page.getByRole('button',{name:'Discover something new',exact:true}).click();await page.locator('.toybox-combine[aria-label^="Combine "]').waitFor();if(i===0)assert.equal(await page.locator('.boop-board-item').count(),6);
  const target=(await page.locator('.craft-feedback-row >p').innerText()).match(/^Discover (.+) for your room\.$/)[1];await page.locator('.toybox-combine').click();
  const decorate=page.getByRole('button',{name:`Place ${target} in room`,exact:true});await decorate.waitFor();const modal=page.getByRole('button',{name:'Continue Crafting',exact:true});if(await modal.isVisible())await modal.click();await decorate.click();await page.getByRole('button',{name:`Select ${target}`,exact:true}).waitFor();
  if(i===0){assert.equal(await page.getByLabel('Piece size',{exact:true}).inputValue(),'1.2');await page.getByLabel('Piece surface',{exact:true}).selectOption('display');await page.getByLabel('Piece nickname',{exact:true}).fill('First little find');}
  else {await page.getByRole('button',{name:'Undo room change',exact:true}).click();assert.equal(await page.locator('.room-piece').count(),1);}
  await save();
 }
 await page.getByRole('button',{name:'Choose room style',exact:true}).click();await page.getByRole('button',{name:'Use Sunlit conservatory',exact:true}).click();await page.waitForFunction(()=>document.querySelector('.room-backdrop')?.getAttribute('src')==='/room/sunlit-studio.webp');assert.ok(await page.locator('.room-backdrop').evaluate(img=>img.complete&&img.naturalWidth>0));await save();await page.screenshot({path:`${output}/sunlit-${width}.png`});
 await page.getByRole('button',{name:'Edit room',exact:true}).click();await page.getByRole('button',{name:'Select First little find',exact:true}).click();const selected=page.locator('.room-piece[aria-pressed=true]');const old=await selected.evaluate(e=>({left:e.style.left,top:e.style.top}));await page.getByLabel('Piece surface',{exact:true}).selectOption('left-shelf');await page.getByRole('button',{name:'Undo room change',exact:true}).click();assert.deepEqual(await page.getByRole('button',{name:'Select First little find',exact:true}).evaluate(e=>({left:e.style.left,top:e.style.top})),old);await page.getByRole('button',{name:'Redo room change',exact:true}).click();await page.getByRole('button',{name:'Select First little find',exact:true}).click();await page.getByRole('button',{name:'Decorations',exact:true}).click();await page.getByRole('button',{name:'Place Glass terrarium',exact:true}).click();
 if(width===1440){const item=page.locator('.room-piece[aria-pressed=true]');await item.scrollIntoViewIfNeeded();const before=await item.evaluate(e=>({left:e.style.left,top:e.style.top})),b=await item.boundingBox();await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();await page.mouse.move(2,2,{steps:8});await page.locator('.room-piece.is-dragging').waitFor();await page.mouse.up();assert.deepEqual(await item.evaluate(e=>({left:e.style.left,top:e.style.top})),before);await page.getByRole('alert').filter({hasText:'Choose an open spot'}).waitFor();}
 await page.getByRole('button',{name:'Tidy room',exact:true}).click();await save();
 const downloadEvent=page.waitForEvent('download');await page.getByRole('button',{name:'Share room',exact:true}).click();const download=await downloadEvent;assert.equal((await readFile(await download.path())).subarray(1,4).toString(),'PNG');await download.saveAs(`${output}/room-export-${width}.png`);
 await page.reload({waitUntil:'networkidle'});await room.waitFor();await page.waitForFunction(()=>document.querySelector('.room-backdrop')?.getAttribute('src')==='/room/sunlit-studio.webp');assert.equal(await page.locator('.room-piece').count(),2);
 await page.getByRole('button',{name:'Settings and tools',exact:true}).click();const backupEvent=page.waitForEvent('download');await page.getByRole('button',{name:'Export JSON',exact:true}).click();const backupDownload=await backupEvent,backup=JSON.parse(await readFile(await backupDownload.path(),'utf8'));assert.equal(backup.personalRooms.rooms[0].style,'sunlit');assert.ok(backup.personalRooms.rooms[0].pieces.some(p=>p.surface==='left-shelf'));
 await page.locator('.boop-settings-dialog input[type=file]').setInputFiles({name:'room-progression-backup.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(backup))});await page.waitForFunction(()=>!document.querySelector('.boop-settings-dialog')?.hasAttribute('open'));await room.waitFor();assert.equal(await page.locator('.room-piece').count(),2);
 await page.getByRole('button',{name:'Settings and tools',exact:true}).click();await page.getByRole('button',{name:'Kitchen',exact:true}).click();await nav.getByRole('button',{name:'Rooms',exact:true}).click();await room.waitFor();
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1));assert.deepEqual(errors,[]);console.log(`${width}px: Rooms home, five real discoveries, board preservation, return-to-decorate, style unlock/persistence, placement Undo/Redo, Tidy, PNG and backup restore passed`);await page.close();
}
 const orbital=await browser.newPage({viewport:{width:412,height:915}});
 await orbital.addInitScript(()=>{
  const discoveries=['Steam','Mud','Wave','Lava','Stone','Tree','Ocean','Fish','Crystal','Bread','Cake','Sand','Glass','Light','Rainbow'].map((name,i)=>({id:`earned-${i}`,name,emoji:'x',discoveredAt:i+1,recipe:{first:'Water',second:'Fire'}}));
  const starters=['Water','Fire','Wind','Earth'].map(name=>({id:name.toLowerCase(),name,emoji:'x'}));
  const make=(id,name,surface,slot,x=4,y=4)=>({id,kind:'sprite',name,surface,slot,x,y,variant:'normal',nickname:'',size:1,flipped:false});
  const personalRooms={version:1,activeId:'studio',rooms:[{id:'studio',name:'Nebula studio',style:'orbital',pieces:[make('water','Water','left-shelf',0),make('fire','Fire','left-shelf',1),make('earth','Earth','floor',undefined),make('wind','Wind','right-shelf',0)]}]};
  localStorage.setItem('coco_kemon_save_v2',JSON.stringify({version:3,savedAt:1,foundry:{materials:[],oddkinCollection:[],processes:[],experiments:[],habitats:[]},crafting:[...starters,...discoveries],economy:{version:1,coins:0,sold:{}},personalRooms}));
 });
 await orbital.goto(process.env.BOOP_BASE_URL||'http://127.0.0.1:3000',{waitUntil:'networkidle'});await orbital.waitForFunction(()=>{const img=document.querySelector('.room-backdrop');return img?.getAttribute('src')==='/room/orbital-studio.webp'&&img.complete&&img.naturalWidth>0;});
 await orbital.getByRole('button',{name:'Edit room',exact:true}).click();await orbital.getByRole('button',{name:'Select Earth',exact:true}).click();const before=await orbital.locator('[data-piece-id=earth]').evaluate(e=>({left:e.style.left,top:e.style.top}));const fullShelf=orbital.getByLabel('Piece surface',{exact:true}).locator('option[value="left-shelf"]');assert.ok(await fullShelf.evaluate(option => option.disabled));assert.match(await fullShelf.textContent(),/\(full\)/);assert.deepEqual(await orbital.locator('[data-piece-id=earth]').evaluate(e=>({left:e.style.left,top:e.style.top})),before);
 await orbital.getByRole('button',{name:'Decorations',exact:true}).click();for(const name of ['Mini aquarium','Crystal centerpiece']){await orbital.getByRole('button',{name:`Place ${name}`,exact:true}).click();}
 await orbital.getByRole('button',{name:'Save room from editor',exact:true}).click();await orbital.getByText('Room saved with your game progress.',{exact:true}).waitFor();await orbital.screenshot({path:`${output}/orbital-412.png`});await orbital.setViewportSize({width:1440,height:1024});await orbital.screenshot({path:`${output}/orbital-1440.png`});await orbital.close();console.log('Orbital style, discovery-specific decorations and occupied shelf protection passed');
}finally{await browser.close();}
