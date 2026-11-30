// 瀏覽器回歸測試：node tests/smoke.cjs（需要 playwright；預設攔截請求讀本機檔案，不需啟動伺服器）
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const ROOT = path.join(__dirname, '..');

async function newPage(browser, opts = {}) {
  const page = await browser.newPage({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, timezoneId: 'America/Los_Angeles', ...opts });
  page.errors = [];
  page.on('pageerror', e => page.errors.push(e.message));
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.hostname !== 'localhost') return route.abort();
    let file = decodeURIComponent(url.pathname);
    if (file.endsWith('/')) file += 'index.html';
    file = path.join(ROOT, file);
    if (!fs.existsSync(file)) return route.fulfill({ status: 404, body: 'not found' });
    await route.fulfill({ path: file });
  });
  return page;
}

(async () => {
  const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
  const page = await newPage(browser);
  await page.addInitScript(() => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('ntpc-trash-favs', 'broken json'); sessionStorage.setItem('seeded', '1'); } });
  await page.goto('http://localhost/');
  await page.locator('#city option[value="板橋區"]').waitFor({ state: 'attached' });

  // 不選行政區直接搜尋全市；國字數字與阿拉伯數字互通
  await page.fill('#q', '三民路2段');
  await page.locator('#status', { hasText: '全新北市找到' }).waitFor({ timeout: 60000 });
  assert((await page.locator('button.stop-item').count()) > 0);
  await page.fill('#q', '');

  // 選區、同地址多班合併、詳細資訊
  await page.selectOption('#city', '板橋區');
  await page.locator('button.stop-item').first().waitFor();
  await page.locator('button.stop-item').first().click();
  await page.locator('.result').waitFor();
  assert.match(await page.locator('.today-box').innerText(), /可以丟|無收運/);
  assert.match(await page.locator('.cheer').innerText(), /.+/);
  assert.match(await page.title(), /新北倒垃圾/);

  // 收藏卡片、命名、倒數
  await page.getByRole('button', { name: '加入常用', exact: true }).click();
  assert.equal(await page.locator('.fav-item').count(), 1);
  await page.locator('.fav-item', { hasText: /還有|天後|已過|無收運/ }).waitFor();
  page.once('dialog', d => d.accept('家'));
  await page.getByRole('button', { name: /重新命名/ }).click();
  assert.match(await page.locator('.fav-name').innerText(), /家/);

  // 日曆：預設 3 個事件、提前 10 分鐘；改設定後生效；Google 日曆連結
  const cal = page.getByRole('button', { name: '加入日曆（每週提醒）' });
  const downloadICS = async () => { const p = page.waitForEvent('download'); await cal.click(); return fs.readFileSync(await (await p).path(), 'utf8'); };
  let ics = await downloadICS();
  assert(ics.includes('TZID=Asia/Taipei') && ics.includes('TRIGGER:-PT10M'));
  for (const line of ics.split('\r\n')) assert(Buffer.byteLength(line) <= 75);
  await page.locator('.cal-opts summary').click();
  await page.selectOption('#calLead', '30');
  ics = await downloadICS();
  assert(ics.includes('TRIGGER:-PT30M'));
  await page.selectOption('#calLead', '10');
  assert.match(decodeURIComponent(await page.locator('#gcal a').first().getAttribute('href')), /recur=RRULE:FREQ=WEEKLY;BYDAY=/);

  // 焦點在每秒更新後不會跳走
  await cal.focus(); await page.waitForTimeout(1200);
  assert(await cal.evaluate(e => e === document.activeElement));

  // 本頁提醒
  await page.getByRole('button', { name: '開著本頁時提醒' }).click();
  await page.getByRole('button', { name: '取消本頁提醒' }).waitFor();

  // 定位：跨區最近 20 個地點
  await page.evaluate(() => { navigator.geolocation.getCurrentPosition = ok => ok({ coords: { latitude: 25.0136, longitude: 121.4627 } }); });
  await page.click('#geoBtn');
  await page.locator('#status', { hasText: '離你最近' }).waitFor();
  assert.equal(await page.locator('button.stop-item').count(), 20);
  assert.equal(await page.locator('#city').inputValue(), '板橋區', 'district is filled in from the nearest stop');
  assert.notEqual(await page.locator('#village').inputValue(), '', 'village is filled in from the nearest stop');

  // 離線提示
  await page.context().setOffline(true);
  await page.locator('#offline').waitFor();
  await page.context().setOffline(false);

  // 深色模式切換
  await page.click('#themeBtn');
  assert(['dark', 'light'].includes(await page.evaluate(() => document.documentElement.dataset.theme)));
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await page.screenshot({ path: '/tmp/ntpc-mobile.png', fullPage: true });

  // 今天有垃圾車嗎頁
  await page.goto('http://localhost/' + encodeURIComponent('今天有垃圾車嗎') + '/');
  await page.locator('#todayStatus').waitFor();
  assert.match(await page.locator('#todayStatus').innerText(), /今天/);
  assert.equal(await page.locator('table.week tr.now').count(), 1);

  // 里頁深連結
  await page.goto('http://localhost/' + encodeURIComponent('板橋區') + '/');
  await page.locator('.vlist a').first().click();
  await page.locator('.sched tbody a').first().click();
  await page.locator('.result').waitFor();

  // 語系頁
  for (const [lang, cal2] of [['en', 'Add to calendar'], ['vi', 'Thêm vào lịch'], ['id', 'Tambah ke kalender']]) {
    if (!fs.existsSync(path.join(ROOT, lang, 'index.html'))) continue;
    await page.goto(`http://localhost/${lang}/`);
    assert.equal(await page.getAttribute('html', 'lang'), lang);
    await page.selectOption('#city', '板橋區');
    await page.locator('button.stop-item').first().click();
    await page.locator('.result').waitFor();
    assert.match(await page.locator('[data-act="ics"]').innerText(), new RegExp(cal2));
    for (const sel of ['.countdown .lbl', '.today-box b', '.actions', '.cal-opts', '.fine', '.kinds'])
      assert(!/[一-鿿]/.test(await page.locator(sel).innerText()), `${lang} ${sel} has untranslated text`);
  }

  // LINE 內建瀏覽器提示
  const line = await newPage(browser, { userAgent: 'Mozilla/5.0 (iPhone) AppleWebKit Mobile Line/14.0.0' });
  await line.goto('http://localhost/');
  await line.selectOption('#city', '板橋區');
  await line.locator('button.stop-item').first().click();
  assert.match(await line.locator('.inapp a').getAttribute('href'), /openExternalBrowser=1/);

  assert.deepEqual(page.errors, []);
  assert.deepEqual(line.errors, []);
  await browser.close();
  console.log('PASS: citywide search, grouping, favorites, calendar, Google Calendar, focus, page alert, geolocation, offline, theme, today page, deep links, languages, LINE hint');
})().catch(e => { console.error(e); process.exit(1); });
