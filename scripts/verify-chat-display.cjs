const assert=require('node:assert/strict');
const path=require('node:path');
const {createRequire}=require('node:module');
const {pathToFileURL}=require('node:url');
const loader=process.env.WHALE_TEST_NODE_MODULES?createRequire(path.join(process.env.WHALE_TEST_NODE_MODULES,'runtime.cjs')):require;
const {chromium}=loader('playwright');
(async()=>{
  const browser=await chromium.launch({headless:true,channel:'msedge'});
  try{
    const page=await browser.newPage({viewport:{width:1440,height:960}});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto(pathToFileURL(path.resolve('preview.html')).href+'?demo=1&reset=1&open=1&tide=auto&snap=1');
    await page.waitForFunction(()=>!document.documentElement.classList.contains('whale-maid-active')&&document.documentElement.classList.contains('whale-thoughts-active'));
    assert(await page.evaluate(()=>document.documentElement.classList.contains('whale-chat-active')));
    assert((await page.locator('[data-variant="think"]').evaluate(el=>getComputedStyle(el,'::before').content)).includes('正在想办法'));
    await page.evaluate(()=>{
      const fixture=document.createElement('section');fixture.id='host-collapse-fixture';
      fixture.innerHTML='<p>宿主折叠结构兼容性验证</p><div data-chat-flow-kind="turn-process"><button type="button" data-turn-process="9" aria-expanded="false" aria-controls="test-turn-body"><span>已处理 12 秒</span></button></div><div id="test-turn-body" data-turn-process-hidden hidden><div data-step-process data-chat-group-key="test"><div><button type="button" data-process-activity="thinking" aria-expanded="false" aria-controls="test-step-body">分析已完成</button></div><div id="test-step-body" data-step-process-body hidden><div data-variant="think" data-state="ok"><details><summary data-disclosure-header>思考内容</summary><p>这是宿主提供的实际内容占位，用于验证原文不会被改写。</p></details></div></div></div></div><p id="ordinary-reply">正常回复保持原来的排版。</p>';
      document.querySelector('.thread-inner').prepend(fixture);
      for(const button of fixture.querySelectorAll('button[aria-controls]'))button.addEventListener('click',()=>{const open=button.getAttribute('aria-expanded')!=='true';button.setAttribute('aria-expanded',String(open));document.getElementById(button.getAttribute('aria-controls')).hidden=!open;});
    });
    const turn=page.locator('#host-collapse-fixture [data-turn-process]');
    assert(await turn.isVisible());
    assert((await turn.evaluate(el=>getComputedStyle(el,'::before').content)).includes('碎碎念'));
    assert.equal(await page.locator('#test-turn-body').isVisible(),false);
    await turn.click();
    assert(await page.locator('#test-turn-body').isVisible());
    const step=page.locator('#host-collapse-fixture [data-step-process] > div:first-child');
    assert((await step.evaluate(el=>getComputedStyle(el,'::before').content)).includes('碎碎念'));
    assert.equal(await page.locator('#test-step-body').isVisible(),false);
    await page.locator('#host-collapse-fixture [data-process-activity]').click();
    await page.locator('#test-step-body summary').click();
    assert(await page.locator('#test-step-body p').isVisible());
    assert.equal(await page.locator('#test-step-body p').textContent(),'这是宿主提供的实际内容占位，用于验证原文不会被改写。');
    assert.equal(await page.locator('#ordinary-reply').evaluate(el=>getComputedStyle(el).backgroundColor),'rgba(0, 0, 0, 0)');
    await page.locator('.wm-ledger-trigger').click();await page.locator('.wm-settings-open').click();
    for(const key of ['chatFaces','showThoughts']){
      const button=page.locator(`[data-chat-display="${key}"]`);
      assert.equal(await button.getAttribute('aria-checked'),'true');await button.click();assert.equal(await button.getAttribute('aria-checked'),'false');
    }
    assert.equal(await page.evaluate(()=>document.documentElement.classList.contains('whale-chat-active')),false);
    assert.equal(await page.evaluate(()=>document.documentElement.classList.contains('whale-thoughts-active')),false);
    await page.goto(pathToFileURL(path.resolve('preview.html')).href+'?demo=1&open=1&tide=auto&snap=1');
    await page.locator('.wm-panel[aria-hidden="false"]').waitFor();
    assert.equal(await page.evaluate(()=>document.documentElement.classList.contains('whale-thoughts-active')),false);
    await page.locator('.wm-settings-open').click();
    await page.locator('[data-chat-display="chatFaces"]').click();await page.locator('[data-chat-display="showThoughts"]').click();
    await page.locator('button[data-tide="auto"]').click();
    assert(await page.evaluate(()=>document.documentElement.classList.contains('whale-thoughts-active')));
    await page.evaluate(()=>window.__previewDispose());
    assert.equal(await page.evaluate(()=>document.documentElement.classList.contains('whale-thoughts-active')),false);
    assert.deepEqual(errors,[]);
    console.log('PASS: thoughts and avatars work in follow mode; native collapsed Turn/Step controls are visible and expandable; hidden content and original text preserved; independent switches persist and clean up.');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exit(1);});
