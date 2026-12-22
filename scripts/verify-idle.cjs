const assert=require('node:assert/strict');
const path=require('node:path');
const {createRequire}=require('node:module');
const {pathToFileURL}=require('node:url');
const loader=process.env.WHALE_TEST_NODE_MODULES?createRequire(path.join(process.env.WHALE_TEST_NODE_MODULES,'runtime.cjs')):require;
const {chromium}=loader('playwright');
(async()=>{
 const browser=await chromium.launch({headless:true,channel:'msedge'});
 try {
  const page=await browser.newPage({viewport:{width:1200,height:900},deviceScaleFactor:2});const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.clock.install();await page.addInitScript(()=>{Math.random=()=>.01;});
  await page.goto(pathToFileURL(path.resolve('preview.html')).href+'?demo=1&reset=1');
  await page.locator('.wm-root').waitFor();
  await page.locator('[data-variant="think"]').evaluate(el=>el.dataset.state='ok');
  await page.mouse.move(20,20);await page.clock.runFor(2000);await page.clock.fastForward(15000);
  assert.equal(await page.locator('.wm-root').getAttribute('data-idle-pose'),'prone');
  const atlas=await page.locator('.wm-pose-sprite').evaluate(async el=>{const image=new Image();image.src=getComputedStyle(el).backgroundImage.slice(5,-2);await image.decode();return[image.naturalWidth,image.naturalHeight];});
  assert.deepEqual(atlas,[1536,1024]);
  await page.screenshot({path:'docs/widget-idle-prone.png'});
  await page.locator('.wm-avatar').click({position:{x:80,y:40}});await page.clock.fastForward(300);
  assert.equal(await page.locator('.wm-root').getAttribute('data-idle-pose'),null);
  await page.mouse.move(20,20);await page.clock.fastForward(2000);await page.clock.fastForward(16000);
  assert.equal(await page.locator('.wm-root').getAttribute('data-idle-pose'),'gaze');
  await page.locator('[data-variant="think"]').evaluate(el=>el.dataset.state='running');await page.clock.fastForward(1800);
  assert.equal(await page.locator('.wm-root').getAttribute('data-idle-pose'),null);
  await page.locator('[data-variant="think"]').evaluate(el=>el.dataset.state='ok');await page.clock.fastForward(1800);
  await page.locator('.wm-ledger-trigger').click();await page.locator('.wm-settings-open').click();
  await page.locator('.wm-idle-toggle').click();assert.equal(await page.locator('.wm-idle-toggle').getAttribute('aria-checked'),'false');
  await page.keyboard.press('Escape');await page.mouse.move(20,20);await page.clock.fastForward(60000);
  assert.equal(await page.locator('.wm-root').getAttribute('data-idle-pose'),null);
  await page.locator('.wm-ledger-trigger').click();await page.locator('.wm-settings-open').click();await page.locator('.wm-idle-toggle').click();await page.keyboard.press('Escape');
  await page.emulateMedia({reducedMotion:'reduce'});await page.clock.fastForward(60000);assert.equal(await page.locator('.wm-root').getAttribute('data-idle-pose'),null);
  await page.emulateMedia({reducedMotion:'no-preference'});await page.clock.fastForward(30000);await page.screenshot({path:'docs/widget-idle-gaze.png'});
  await page.evaluate(()=>window.__previewDispose());await page.clock.fastForward(120000);assert.equal(await page.locator('.wm-root').count(),0);assert.deepEqual(errors,[]);
  console.log('PASS: autonomous real pose changes, atlas resolution, mouse interruption, task interruption, idle switch, reduced motion, cleanup.');
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
