// Run with Playwright available on NODE_PATH against a local static server.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const url = process.argv[2] || 'http://127.0.0.1:8772/review-template.html';
(async () => {
  const browser = await chromium.launch();
  try {
    await Promise.all(['abort', 'bad', 'empty', 'hang', 'retry', 'cache'].map(async mode => {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
      page.setDefaultTimeout(4500);
      let calls = 0, healthy = mode === 'cache';
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.route('**/review-imports-v2.json*', route => {
        calls++;
        if (healthy || (mode === 'retry' && calls === 2)) return route.continue();
        if (mode === 'empty') return route.fulfill({ json: {schema:'trade-review-import-library',version:2,records:[]} });
        if (mode === 'bad') return route.fulfill({ body: '{"records":[' });
        if (mode === 'hang') return;
        return route.abort();
      });
      await page.goto(url);
      const ready = () => page.waitForSelector('#next-unreviewed:enabled');
      if (mode === 'cache') {
        await ready();
        await page.waitForFunction(async () => !!(await caches.match(new URL('data/review-imports-v2.json', location.href))));
        healthy = false;
        await page.reload();
      }
      if (mode !== 'retry') {
        await page.waitForSelector('#retry-catalog:visible', { timeout: mode === 'hang' ? 30000 : 4500 });
        const label = await page.locator('#current-trade-label').innerText();
        assert.doesNotMatch(label, /正在读取交易/);
        if (mode === 'empty') assert.match(label, /暂无交易/);
        if (mode === 'cache') {
          await ready();
          assert.match(await page.locator('#catalog-message').innerText(), /缓存/);
        }
        healthy = true;
        await page.click('#retry-catalog');
        await page.waitForSelector('#catalog-feedback', { state: 'hidden' });
      }
      await ready();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      assert.deepEqual(errors, []);
      console.log(mode, calls, await page.locator('#current-trade-label').innerText());
      await page.close();
    }));
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
