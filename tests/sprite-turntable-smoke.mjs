import { chromium } from 'playwright';
import assert from 'node:assert/strict';

const browser = await chromium.launch({
  ...(process.env.CHROMIUM_PATH ? {executablePath:process.env.CHROMIUM_PATH} : {}),
  headless:true,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage({
    viewport:{width:412,height:915}, deviceScaleFactor:2, hasTouch:true,isMobile:true,reducedMotion:'reduce',
  });
  const errors=[];page.on('pageerror', error=>errors.push(error.message));
  // Observe the real renderer instead of comparing potentially stale screenshots.
  await page.addInitScript(()=>{
    window.turntablePose={angles:null,scale:null};
    const proto=WebGLRenderingContext.prototype, locations=new WeakMap();
    const locate=proto.getUniformLocation, set=proto.uniform2f;
    proto.getUniformLocation=function(program,name){
      const location=locate.call(this,program,name);
      if(location)locations.set(location,name);
      return location;
    };
    proto.uniform2f=function(location,x,y){
      const name=locations.get(location);
      if(name==='angles'||name==='scale')window.turntablePose[name]=[x,y];
      return set.call(this,location,x,y);
    };
  });
  const cdp = await page.context().newCDPSession(page);
  const pose = () => page.evaluate(()=>window.turntablePose);
  const app = new URL(process.env.BOOP_BASE_URL||'http://127.0.0.1:3000');
  app.searchParams.set('view','craft');
  await page.goto(app.href);
  await page.getByRole('navigation',{name:'Main navigation'}).getByRole('button',{name:'Collection',exact:true}).tap();
  const open = async name => {
    await page.getByRole('button',{name:'Inspect collectible '+name,exact:true}).tap();
    const details=page.getByRole('dialog',{name:name+' collectible details'});
    const image=details.locator('.boop-album-detail-hero img').first();
    await image.waitFor();
    await page.waitForFunction(()=>document.querySelector('.boop-album-detail-hero img')?.naturalWidth>0);
    await details.getByRole('button',{name:'Spin in 3D',exact:true}).tap();
    await details.getByRole('button',{name:'Zoom in',exact:true}).waitFor();
    return details;
  };
  const details = await open('Water'), canvas = details.locator('canvas');
  const autoSpin = details.getByRole('button',{name:'Auto-spin',exact:true});
  assert.equal(await autoSpin.getAttribute('aria-pressed'),'false');
  await page.waitForFunction(()=>window.turntablePose.scale!==null);
  const initial=await pose();
  await autoSpin.tap();
  assert.equal(await autoSpin.getAttribute('aria-pressed'),'true','touch activates the control exactly once');
  await canvas.scrollIntoViewIfNeeded();
  await page.waitForFunction(old=>window.turntablePose.angles?.[0]!==old,initial.angles[0]);
  await page.setViewportSize({width:412,height:500});
  await details.evaluate(dialog=>{dialog.scrollTop=dialog.scrollHeight;});
  await page.waitForFunction(()=>document.querySelector('.boop-turntable canvas').getBoundingClientRect().bottom
    <= document.querySelector('.boop-album-detail').getBoundingClientRect().top);
  const nextFrames=()=>page.evaluate(()=>new Promise(resolve=>{
    let remaining=5;
    const tick=()=>{if(--remaining===0)resolve();else requestAnimationFrame(tick);};
    requestAnimationFrame(tick);
  }));
  await nextFrames();
  const offscreen=await pose();
  await nextFrames();
  assert.deepEqual(await pose(),offscreen,'auto-spin pauses when the canvas is clipped out of the dialog');
  assert.equal(await autoSpin.getAttribute('aria-pressed'),'true','offscreen pause preserves the auto-spin setting');
  await page.setViewportSize({width:412,height:915});
  await canvas.scrollIntoViewIfNeeded();
  await page.waitForFunction(old=>window.turntablePose.angles?.[0]!==old,offscreen.angles[0]);
  const box=await canvas.boundingBox();
  const x=Math.round(box.x+box.width*.27), y=Math.round(box.y+box.height*.46);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+90,y:y-17}]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await page.waitForFunction(old=>window.turntablePose.angles?.[1]!==old,initial.angles[1]);
  assert.equal(await autoSpin.getAttribute('aria-pressed'),'false');
  const dragged=await pose();
  await details.getByRole('button',{name:'Zoom in',exact:true}).tap();
  await page.waitForFunction(old=>window.turntablePose.scale?.[0]>old,dragged.scale[0],{timeout:5000});
  assert.ok(Math.abs((await pose()).scale[0]-dragged.scale[0]-.16)<1e-5,'first tap after drag zooms exactly once');
  const reset=details.getByRole('button',{name:'Reset view',exact:true});
  await reset.press('Enter');
  await page.waitForFunction(old=>JSON.stringify(window.turntablePose)===JSON.stringify(old),initial);
  await details.getByRole('button',{name:'Close 3D preview',exact:true}).tap();
  assert.equal(await canvas.count(),0);
  await details.getByRole('button',{name:'Close details',exact:true}).tap();
  await open('Fire');
  assert.equal(await page.getByRole('region',{name:'Water 3D preview'}).count(),0);
  assert.deepEqual(errors,[]);
  console.log('412px: touch drag and post-drag zoom, keyboard reset, offscreen pause and resume, reduced motion, close and reopen passed.');
} finally {await browser.close();}
