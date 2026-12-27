const {chromium}=await import(process.env.BOOP_PLAYWRIGHT_MODULE||'playwright');
import assert from 'node:assert/strict';
import {mkdir,readFile} from 'node:fs/promises';
const output=process.env.BOOP_AUDIT_OUTPUT||'/tmp/boop-viewport/rooms';await mkdir(output,{recursive:true});
const browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),headless:true,args:['--no-sandbox']});
try{for(const width of [320,412,1440]){
 const page=await browser.newPage({viewport:{width,height:width===1440?1024:915},hasTouch:width<900}),errors=[];page.setDefaultTimeout(10000);page.on('pageerror',e=>errors.push(e.message));
 await page.goto(process.env.BOOP_BASE_URL||'http://127.0.0.1:3000',{waitUntil:'networkidle'});
 const room=page.getByRole('region',{name:'My room',exact:true});
 await page.locator('.boop-navigation').getByRole('button',{name:'Profile',exact:true}).click();await page.getByRole('button',{name:'My room',exact:true}).click();await room.waitFor();await room.waitFor();
 const edit=()=>page.getByRole('button',{name:'Edit room',exact:true}).click();const save=async()=>{await page.getByRole('button',{name:width<=900?'Save room from editor':'Save room',exact:true}).click();await page.getByText('Room saved with your game progress.',{exact:true}).waitFor();};
 await edit();
 assert.equal(await page.locator('.room-piece').count(),0,'new rooms should start empty');
 await page.getByRole('button',{name:'Add discovery',exact:true}).press('Enter');
 await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='Search room discoveries');
 await page.getByRole('button',{name:'Place Water',exact:true}).click();
 assert.equal(await page.getByLabel('Piece size',{exact:true}).inputValue(),'1.2');
 await page.getByLabel('Piece surface',{exact:true}).selectOption('left-shelf');await page.getByLabel('Surface position',{exact:true}).selectOption('0');assert.equal(await page.locator('.room-piece.sprite').evaluate(e=>e.style.top),'29.8%');await page.getByLabel('Piece surface',{exact:true}).selectOption('floor');await page.getByLabel('Piece nickname',{exact:true}).fill('Little ripple');await page.getByLabel('Piece size',{exact:true}).fill('1.2');await page.getByRole('button',{name:'Flip',exact:true}).click();await page.getByLabel('Floor column',{exact:true}).fill('5');await page.getByLabel('Floor row',{exact:true}).fill('4');
 await page.getByRole('button',{name:'Decorations',exact:true}).click();assert.ok(await page.getByRole('button',{name:'Place Potted fern, 3 discoveries or discover Tree or 9 reputation',exact:true}).isDisabled());await page.getByRole('button',{name:'Place Display stand',exact:true}).click();await page.getByLabel('Floor column',{exact:true}).fill('2');await page.getByLabel('Floor row',{exact:true}).fill('4');await save();
 await page.waitForFunction(()=>document.querySelectorAll('.room-piece').length===2);assert.equal(await page.locator('.room-piece').count(),2);
 const sprite=page.locator('.room-piece.sprite');assert.equal(await sprite.evaluate(e=>getComputedStyle(e).backgroundColor),'rgba(0, 0, 0, 0)');
 await page.reload({waitUntil:'networkidle'});await page.locator('.boop-navigation').getByRole('button',{name:'Profile',exact:true}).click();await page.getByRole('button',{name:'My room',exact:true}).click();await room.waitFor();await page.waitForFunction(()=>document.querySelectorAll('.room-piece').length===2);assert.equal(await page.locator('.room-piece').count(),2);await page.screenshot({path:`${output}/room-${width}.png`});
 await edit();await page.getByRole('button',{name:'Select Little ripple',exact:true}).click();assert.equal(await page.getByLabel('Piece nickname',{exact:true}).inputValue(),'Little ripple');assert.equal(await page.getByLabel('Piece size',{exact:true}).inputValue(),'1.2');
 const stage=page.locator('.room-scene');await stage.scrollIntoViewIfNeeded();const bounds=await stage.boundingBox();await stage.click({position:{x:bounds.width*.54,y:bounds.height*.77}});assert.notEqual(await page.getByLabel('Floor column',{exact:true}).inputValue(),'5','tap floor moves selected item');
 if(width>=412){
  const coordinates=locator=>locator.evaluate(e=>({left:e.style.left,top:e.style.top}));
  const before=await coordinates(sprite);
  const b=await sprite.boundingBox();
  const start={x:b.x+b.width/2,y:b.y+b.height/2};
  const end={x:bounds.x+bounds.width*.46,y:bounds.y+bounds.height*.72};
  const touch=width===412?await page.context().newCDPSession(page):null;
  if(touch){
   await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[start]});
   for(let step=1;step<=8;step++){
    await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{
     x:start.x+(end.x-start.x)*step/8,y:start.y+(end.y-start.y)*step/8,
    }]});
   }
  }else{
   await page.mouse.move(start.x,start.y);
   await page.mouse.down();
   await page.mouse.move(end.x,end.y,{steps:8});
  }
  const marker=page.locator('.room-drop-marker');
  await marker.waitFor();
  const landing=await coordinates(marker);
  assert.deepEqual(await coordinates(sprite),landing,'the sprite previews its snapped destination');
  if(touch){
   await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   await touch.detach();
  }else await page.mouse.up();
  assert.deepEqual(await coordinates(sprite),landing,'the drop matches its preview');
  assert.notDeepEqual(landing,before);
  await page.getByRole('button',{name:'Undo room change'}).click();
  assert.deepEqual(await coordinates(sprite),before,'one undo restores the entire drag');
  await page.getByRole('button',{name:'Redo room change'}).click();
  assert.deepEqual(await coordinates(sprite),landing);
 }
 await page.screenshot({path:`${output}/editor-${width}.png`});await save();
 await page.getByRole('button',{name:'New room',exact:true}).click();await page.getByLabel('Room name',{exact:true}).fill('My little jungle');await page.getByRole('button',{name:'Place Fire',exact:true}).click();await save();assert.equal(await page.locator('.room-piece').count(),1);
 await page.getByLabel('Choose room',{exact:true}).selectOption({label:'Moonlit nook'});await page.getByText('Room saved with your game progress.',{exact:true}).waitFor();await page.waitForFunction(()=>document.querySelectorAll('.room-piece').length===2);assert.equal(await page.locator('.room-piece').count(),2);
 const downloading=page.waitForEvent('download');await page.getByRole('button',{name:'Share room',exact:true}).click();const download=await downloading;const png=await readFile(await download.path());assert.ok(png.length>10000);assert.equal(png.subarray(1,4).toString(),'PNG');await download.saveAs(`${output}/export-${width}.png`);
 await page.getByRole('button',{name:'Craft',exact:true}).click();await page.locator('.boop-navigation').getByRole('button',{name:'Profile',exact:true}).click();await page.getByRole('button',{name:'My room',exact:true}).click();await room.waitFor();await page.waitForFunction(()=>document.querySelectorAll('.room-piece').length===2);assert.equal(await page.locator('.room-piece').count(),2);
 await page.getByRole('button',{name:'Settings and tools',exact:true}).click();const backupEvent=page.waitForEvent('download');await page.getByRole('button',{name:'Export JSON',exact:true}).click();const backupDownload=await backupEvent;const backup=JSON.parse(await readFile(await backupDownload.path(),'utf8'));assert.equal(backup.personalRooms.rooms.length,2);assert.equal(backup.personalRooms.rooms[0].pieces.find(p=>p.kind==='sprite').nickname,'Little ripple');
 await page.locator('.boop-settings-dialog input[type=file]').setInputFiles({name:'room-backup.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(backup))});await page.waitForFunction(()=>!document.querySelector('.boop-settings-dialog')?.hasAttribute('open'));await page.waitForFunction(()=>document.querySelectorAll('.room-piece').length===2);assert.equal(await page.locator('.room-piece').count(),2);
 await page.getByRole('button',{name:'New room',exact:true}).click();await page.getByLabel('Room name',{exact:true}).fill('Third room');await save();assert.ok(await page.getByRole('button',{name:'New room',exact:true}).isDisabled());
 await edit();page.once('dialog',dialog=>dialog.accept());await page.getByRole('button',{name:'Delete room',exact:true}).click();await save();assert.equal(await page.getByLabel('Choose room',{exact:true}).locator('option').count(),2);
 await page.locator('.boop-navigation').getByRole('button',{name:'Profile',exact:true}).click();await page.getByText('Your personal room',{exact:true}).waitFor();await page.getByRole('button',{name:'My room',exact:true}).click();await room.waitFor();
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1));assert.deepEqual(errors,[]);console.log(`${width}px: placement, tap/drag preview with Undo and Redo, nickname/size/flip, locked rewards, save/reload, independent rooms, PNG export, navigation and backup restore passed`);await page.close();
}
 const native=await browser.newPage({viewport:{width:412,height:915},userAgent:'Mozilla/5.0 BoopAndroid/4'});await native.addInitScript(()=>{window.BoopNative={postMessage:raw=>{window.lastRoomMessage=JSON.parse(raw);}};});
 await native.goto((process.env.BOOP_BASE_URL||'http://127.0.0.1:3000')+'/?boop_android=1&boop_web_chrome=1',{waitUntil:'networkidle'});await native.locator('.boop-navigation').getByRole('button',{name:'Profile',exact:true}).click();await native.getByRole('button',{name:'My room',exact:true}).click();await native.getByRole('button',{name:'Share room',exact:true}).click();await native.getByText('Choose where to save your room image.',{exact:true}).waitFor();const message=await native.evaluate(()=>({type:window.lastRoomMessage.type,png:window.lastRoomMessage.url.startsWith('data:image/png;base64,')}));assert.deepEqual(message,{type:'exportRoomImage',png:true});await native.locator('.personal-room .boop-orders-trigger').click();await native.locator('.personal-room dialog[open]').waitFor();await native.evaluate(()=>window.dispatchEvent(new Event('boop-native-back')));assert.equal(await native.locator('.personal-room dialog[open]').count(),0);assert.ok(await native.getByRole('region',{name:'My room',exact:true}).isVisible());console.log('Android PNG export uses the native file-save bridge; Back closes Orders while keeping the room open');await native.close();
 const library = await browser.newPage({viewport:{width:412,height:915}});
 await library.addInitScript(()=>{
  const crafting=Array.from({length:65},(_,index)=>({
   id:`room-find-${index}`,name:`Room Find ${String(index).padStart(2,'0')}`,emoji:'✨',discoveredAt:1700000000000+index,
  }));
  crafting.push({id:'cafe-planter',name:'Café Planter',emoji:'🪴',discoveredAt:1699999999999});
  localStorage.setItem('coco_kemon_save_v2',JSON.stringify({
   version:3,savedAt:1,foundry:{materials:[],oddkinCollection:[],processes:[],experiments:[],habitats:[]},
   crafting,economy:{version:1,coins:0,sold:{}},
  }));
 });
 await library.goto(process.env.BOOP_BASE_URL||'http://127.0.0.1:3000',{waitUntil:'networkidle'});
 await library.locator('.boop-navigation').getByRole('button',{name:'Profile',exact:true}).click();
 await library.getByRole('button',{name:'My room',exact:true}).click();
 await library.getByRole('button',{name:'Edit room',exact:true}).click();
 const loadMore=library.getByRole('button',{name:'Show more discoveries',exact:true});
 const older=library.getByRole('button',{name:'Place Room Find 00',exact:true});
 await loadMore.waitFor();
 assert.equal(await older.count(),0);
 await loadMore.press('Enter');
 await older.waitFor();
 assert.equal(await loadMore.count(),0);
 const search=library.getByRole('textbox',{name:'Search room discoveries'});
 await search.fill('Room Find 00');
 await older.waitFor();
 assert.equal(await library.getByRole('button',{name:/^Place Room Find/}).count(),1);
 await search.fill('  CAFE PLANTER  ');
 const accented=library.getByRole('button',{name:'Place Café Planter',exact:true});
 await accented.waitFor();
 assert.equal(await older.count(),0);
 await search.clear();
 await loadMore.waitFor();
 assert.equal(await older.count(),0);
 console.log('412px: room library reveals older discoveries, matches accented names and resets pagination after search');
 await library.close();
}finally{await browser.close();}
