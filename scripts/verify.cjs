const { createRequire } = require('node:module');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const runtimeRequire = process.env.WHALE_TEST_NODE_MODULES
  ? createRequire(require('node:path').join(process.env.WHALE_TEST_NODE_MODULES, 'runtime.cjs'))
  : require;
const { chromium } = runtimeRequire('playwright');

(async () => {
  const browser = await chromium.launch({ headless: true, channel: 'msedge' });
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const url = pathToFileURL(require('node:path').resolve('preview.html')).href;
  await page.goto(url + '?reset=1&snap=1&open=1');
  await page.locator('.wm-panel[aria-hidden="false"]').waitFor();
  await page.evaluate(() => document.fonts.ready);
  assert(await page.locator('.wm-avatar .wm-character').evaluate(im => im.complete && im.naturalWidth > 0));
  const inside = async () => {
    const b = await page.locator('.wm-panel').boundingBox();
    const v = page.viewportSize();
    assert(b.x >= 0 && b.y >= 0 && b.x + b.width <= v.width && b.y + b.height <= v.height, JSON.stringify({b,v}));
  };
  await inside();
  await page.screenshot({ path: 'docs/deep.png' });
  await page.locator('.wm-close').click();
  await page.screenshot({ path: 'docs/chat.png' });
  const avatarStyles = await page.locator('[data-chat-flow-kind="user"]').first().evaluate(el => {
    const css = getComputedStyle(el,'::before');
    return { background: css.backgroundImage, width: css.width };
  });
  assert(avatarStyles.background.includes('svg+xml') && avatarStyles.width === '34px');
  const think = page.locator('[data-variant="think"]');
  assert((await think.evaluate(el => getComputedStyle(el, '::before').content)).includes('正在想办法'));
  const thinkingText = await think.locator('p').allTextContents();
  await think.locator('summary').click();
  assert.equal(await think.locator('details').getAttribute('open'), null);
  await think.locator('summary').click();
  assert.deepEqual(await think.locator('p').allTextContents(), thinkingText);
  await think.evaluate(el => el.dataset.state = 'ok');
  assert((await think.evaluate(el => getComputedStyle(el, '::before').content)).includes('碎碎念'));
  await page.locator('.wm-ledger-trigger').click();
  await page.locator('.wm-settings-open').click();
  for (const key of ['bubbles', 'glow']) {
    const toggle = page.locator(`[data-toggle="${key}"]`);
    const before = await toggle.getAttribute('aria-checked');
    await toggle.click();
    assert.notEqual(await toggle.getAttribute('aria-checked'), before);
    await toggle.click();
  }
  await page.locator('[data-tide="shallow"]').click();
  assert.equal(await page.locator('.wm-root').getAttribute('data-palette'), 'dark');
  await page.screenshot({ path: 'docs/shallow.png' });
  await page.locator('[data-tide="deep"]').click();
  await page.locator('.wm-avatar-file').setInputFiles({
    name:'avatar.png', mimeType:'image/png',
    buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aD1sAAAAASUVORK5CYII=','base64')
  });
  await page.waitForFunction(() => document.documentElement.style.getPropertyValue('--wm-user-avatar').includes('data:image/png'));
  await page.goto(url + '?snap=1&open=1');
  await page.locator('.wm-panel[aria-hidden="false"]').waitFor();
  assert(await page.evaluate(() => document.documentElement.style.getPropertyValue('--wm-user-avatar').includes('data:image/png')));
  await page.locator('.wm-settings-open').click();
  await page.locator('.wm-reset-avatar').click();
  assert(await page.evaluate(() => document.documentElement.style.getPropertyValue('--wm-user-avatar').includes('svg+xml')));
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.wm-ledger-trigger').getAttribute('aria-expanded'), 'false');
  await page.keyboard.press('Alt+Shift+w');
  assert.equal(await page.locator('.wm-ledger-trigger').getAttribute('aria-expanded'), 'true');
  await page.locator('.wm-close').click();
  const a = await page.locator('.wm-avatar').boundingBox();
  await page.mouse.move(a.x + 30,a.y + 30);
  await page.mouse.down();
  await page.mouse.move(45,45,{steps:10});
  await page.mouse.up();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('dsh.whale-maid.v1')).pos);
  await page.goto(url + '?snap=1');
  const restored = await page.locator('.wm-anchor').boundingBox();
  assert(Math.abs(restored.x - saved.x * 1440) <= 1);
  await page.locator('.wm-ledger-trigger').click();
  await inside();
  await page.setViewportSize({width:390,height:844});
  await page.goto(url + '?reset=1&open=1&snap=1');
  await page.locator('.wm-panel[aria-hidden="false"]').waitFor();
  await inside();
  await page.screenshot({path:'docs/mobile.png'});
  await page.setViewportSize({width:320,height:568});
  await inside();
  await page.locator('.wm-close').click();
  await page.screenshot({path:'docs/mobile-chat.png'});
  assert.equal(errors.length,0,errors.join('\n'));
  console.log('PASS: flat palettes, dual avatars, custom avatar persistence/reset, thinking states/collapse, responsive bounds, switches, keyboard, drag persistence.');
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
