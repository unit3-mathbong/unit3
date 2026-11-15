// Run with PLAYWRIGHT_MODULE pointing to an existing Playwright installation.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const fs = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({headless:true});
  try {
    for (const viewport of [{width:1280,height:900}, {width:375,height:812}]) {
    const page = await browser.newPage({viewport});
    console.log(`Viewport: ${viewport.width}x${viewport.height}, production pixel-theme.css`);
    let total = 301, delayed = null, delayNext = false, failExport = false;
    let exportGate = null, holdExport = false;
    const requests = [], exports = [], errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const data = (count, requested = 1, all = false) => {
      const total_pages = Math.max(1, Math.ceil(count / 100));
      const current = Math.min(requested, total_pages);
      const start = all ? 0 : (current - 1) * 100;
      const length = all ? count : Math.min(100, count - start);
      return {visitors:42, visits:50, starts:400, completions:20, registrations:10,
        average_seconds:40, rounds:[], days:[], updated_at:'2026-11-12T12:00:00',
        pagination:{page:current,page_size:100,total:count,total_pages},
        logs:Array.from({length}, (_, i) => ({id:count-start-i, started_at:'2026-11-12T11:00:00',finished_at:null,next_round:1,total:0,duration_ms:1000}))};
    };
    await page.route('http://admin.test/**', async route => {
      const url = new URL(route.request().url());
      if (url.pathname.startsWith('/api/')) {
        assert.equal(route.request().headers().authorization, 'Bearer test-key');
        if (url.pathname === '/api/admin/export') {
          exports.push(url.search);
          const body = data(total, 1, true);
          if (holdExport) await new Promise(resolve => { exportGate = resolve; });
          return route.fulfill({status:failExport?500:200,json:failExport?{detail:'테스트 오류'}:body});
        }
        assert.equal(url.pathname, '/api/admin/stats');
        requests.push(url.search);
        const body = data(total, Number(url.searchParams.get('page')));
        if (delayNext) {
          delayNext = false;
          await new Promise(resolve => { delayed = resolve; });
        }
        return route.fulfill({json:body});
      }
      const file = url.pathname === '/' ? 'index.html' : url.pathname.replace('/admin-page/', '');
      if (file === '/pixel-theme.css' || file === '/school-bg.webp') {
        return route.fulfill({body:await fs.readFile(path.join(__dirname,'..',file.slice(1))),contentType:file.endsWith('.css')?'text/css':'image/webp'});
      }
      // The repository does not contain the font referenced by the shared theme.
      if (file === '/pixel.woff2') return route.fulfill({status:404,body:''});
      return route.fulfill({body:await fs.readFile(path.join(__dirname,file)),contentType:file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html'});
    });
    await page.clock.install();
    await page.goto('http://admin.test/');
    await page.evaluate(() => document.fonts.ready);
    assert(await page.evaluate(() => [...document.styleSheets].some(sheet => sheet.href?.endsWith('/pixel-theme.css') && sheet.cssRules.length > 0)));
    assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor),'rgb(41, 176, 255)');
    await page.locator('#key').fill('test-key');
    await page.locator('#login button').click();
    const waitCount = async count => {
      await page.waitForFunction(count => document.querySelector('#log-count').textContent.includes(`총 ${count}개`) && document.querySelector('#logs').getAttribute('aria-busy') === 'false', count);
    };
    await waitCount(total);
    assert(await page.locator('#hide-stale').isChecked());
    for (const count of [0,100,101,300,301]) {
      total = count;
      await page.locator('#refresh').click();
      await waitCount(count);
      assert.equal(await page.locator('#page-total').textContent(), String(Math.ceil(count/100)));
      assert(await page.locator('#previous').isDisabled());
      assert.equal(await page.locator('#next').isDisabled(), count<=100);
      assert.equal(await page.locator('#page-number').isDisabled(), count===0);
      assert.equal(await page.locator('#logs td:first-child').count(), Math.min(count,100));
      if (!count) assert.match(await page.locator('#logs').textContent(), /표시할 게임 로그가 없습니다/);
    }
    console.log('PASS: 0/100/101/300/301 records, page counts, empty state, boundary controls');
    for (const value of ['', '1.5', 'abc', '0', '-1', '5']) {
      const before = requests.length;
      await page.locator('#page-number').fill(value);
      await page.locator('#page-number').press('Enter');
      assert.match(await page.locator('#page-error').textContent(), /정수 페이지 번호/);
      assert.equal(requests.length, before);
    }
    await page.locator('#page-number').fill('4');
    await page.locator('#page-number').press('Enter');
    await page.waitForFunction(() => document.querySelector('#logs td')?.textContent === '1');
    assert(await page.locator('#next').isDisabled());
    assert.equal(await page.locator('#logs td:first-child').count(),1);
    await page.locator('#previous').click();
    await page.waitForFunction(() => document.querySelector('#page-number').value === '3');
    await page.locator('#page-number').fill('2');
    await page.locator('#page-number').press('Enter');
    await page.waitForFunction(() => document.querySelector('#logs td')?.textContent === '201');
    await page.locator('#refresh').click();
    await waitCount(total);
    assert.equal(await page.locator('#page-number').inputValue(),'2');
    console.log('PASS: Enter navigation, invalid values, previous/next, manual refresh preserves page');
    holdExport = true;
    await page.locator('#export').click();
    await page.waitForFunction(() => document.querySelector('#export').disabled);
    assert.equal(exports.length,1);
    assert.equal(exports[0],'?hide_stale=true');
    await page.locator('#export').evaluate(button => button.click());
    assert.equal(exports.length,1);
    await page.locator('#hide-stale').uncheck();
    await page.waitForFunction(() => document.querySelector('#page-number').value === '1' && document.querySelector('#logs').getAttribute('aria-busy') === 'false');
    assert(requests.at(-1).includes('page=1&hide_stale=false'));
    const downloadPromise = page.waitForEvent('download');
    exportGate();
    const download = await downloadPromise;
    assert.equal(download.suggestedFilename(),'sm-exhibition-stats.json');
    const stream = await download.createReadStream();
    let contents = '';
    for await (const chunk of stream) contents += chunk;
    assert.equal(JSON.parse(contents).logs.length,301);
    holdExport = false;
    failExport = true;
    await page.locator('#export').click();
    await page.waitForFunction(() => document.querySelector('#export-status').textContent.includes('JSON 다운로드 실패'));
    assert(!await page.locator('#export').isDisabled());
    assert.equal(exports.at(-1),'?hide_stale=false');
    assert.equal(await page.locator('#metrics strong').first().textContent(),'42');
    console.log('PASS: page-2 full export, click-time filter, duplicate prevention, export error, filter reset, summary unchanged');
    await page.locator('#page-number').fill('3');
    await page.clock.runFor(30000);
    await waitCount(total);
    assert.equal(await page.locator('#page-number').inputValue(),'3');
    assert.match(requests.at(-1), /page=1&hide_stale=false/);
    delayNext = true;
    await page.locator('#refresh').click();
    while (!delayed) await new Promise(resolve => setTimeout(resolve,10));
    total = 100;
    await page.locator('#hide-stale').check();
    await waitCount(100);
    delayed();
    await page.waitForTimeout(100);
    assert.equal(await page.locator('#page-total').textContent(),'1');
    assert.match(await page.locator('#log-count').textContent(), /총 100개/);
    console.log('PASS: 30-second polling preserves focused draft; superseded response cannot overwrite filter result');
    const lastQuery = list => new URLSearchParams(list.at(-1));
    const until = async check => { while (!check()) await new Promise(resolve => setTimeout(resolve,10)); };
    await page.locator('#log-start').fill('2026-11-12T14:00');
    await until(() => lastQuery(requests).get('start') === '2026-11-12T14:00:00+09:00');
    assert.equal(lastQuery(requests).get('end'),null);
    await page.locator('#log-end').fill('2026-11-12T14:30');
    await until(() => lastQuery(requests).get('end') === '2026-11-12T14:30:00+09:00');
    assert.equal(lastQuery(requests).get('start'),'2026-11-12T14:00:00+09:00');
    assert.equal(lastQuery(requests).get('page'),'1');
    const exportCount = exports.length;
    await page.locator('#export').click();
    await until(() => exports.length > exportCount);
    assert.equal(exports.at(-1),'?hide_stale=true&start=2026-11-12T14%3A00%3A00%2B09%3A00&end=2026-11-12T14%3A30%3A00%2B09%3A00');
    await page.waitForFunction(() => !document.querySelector('#export').disabled);
    const polled = requests.length;
    await page.clock.runFor(30000);
    await until(() => requests.length > polled);
    assert.equal(lastQuery(requests).get('end'),'2026-11-12T14:30:00+09:00');
    await page.locator('#log-start').fill('');
    await page.locator('#log-end').fill('');
    await until(() => requests.at(-1) === '?page=1&hide_stale=true');
    await waitCount(100);
    console.log('PASS: minute-level KST range reaches log list, polling and export; clearing removes it');
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert(await page.locator('#pagination').evaluate(el => el.getBoundingClientRect().bottom > document.querySelector('#logs').getBoundingClientRect().bottom));
    assert.deepEqual(errors,[]);
    console.log(`PASS: ${viewport.width}px width without page overflow, pagination below table, no browser errors`);
    await page.close();
    }
  } finally { await browser.close(); }
})().catch(error => {console.error(error);process.exitCode=1;});
