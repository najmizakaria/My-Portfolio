// Requires Playwright and an installed Microsoft Edge browser; no server needed.
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage({ reducedMotion: 'no-preference' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const url = pathToFileURL(path.resolve(__dirname, '../index.html')).href;
    await page.goto(url);
    await page.evaluate(() => document.fonts.ready);
    for (const width of [320, 375, 768, 1024, 1440, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `Horizontal overflow at ${width}px`);
      assert.ok(await page.locator('h1').isVisible());
      for (const summary of await page.locator('summary').all()) {
        await summary.focus();
        await page.waitForFunction(element => {
          const box = element.getBoundingClientRect();
          return element.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
        }, await summary.elementHandle(), { timeout: 3000 });
        await page.keyboard.press('Enter');
        assert.equal(await summary.evaluate(element => element.parentElement.open), true);
        await page.keyboard.press('Enter');
      }
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(url);
    await page.evaluate(() => document.fonts.ready);
    const scene = await page.locator('.portrait-scene').boundingBox();
    await page.mouse.move(scene.x + scene.width * .8, scene.y + scene.height * .3);
    await page.waitForFunction(() => document.getElementById('portrait-card').style.getPropertyValue('--tilt-y') !== '');
    await page.mouse.move(0, 0);
    assert.equal(await page.locator('#portrait-card').evaluate(element => element.style.getPropertyValue('--tilt-y')), '');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.waitForFunction(() => !document.documentElement.classList.contains('motion-ready'));
    assert.equal(await page.evaluate(() => document.documentElement.classList.contains('motion-ready')), false);
    assert.equal(await page.locator('.project-card').first().evaluate(element => getComputedStyle(element).transform), 'none');
    assert.ok(await page.locator('.reveal').evaluateAll(elements => elements.every(element => getComputedStyle(element).opacity === '1')));
    const noScript = await browser.newContext({ javaScriptEnabled: false });
    const fallback = await noScript.newPage();
    await fallback.goto(url);
    assert.ok(await fallback.locator('.reveal').evaluateAll(elements => elements.every(element => getComputedStyle(element).opacity === '1')));
    assert.deepEqual(errors, []);
    console.log('PASS: six viewport sizes, keyboard disclosures, portrait interaction, reduced motion, and no-JS fallback');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
