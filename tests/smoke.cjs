// 瀏覽器回歸測試：node tests/smoke.cjs（需要 playwright；攔截請求讀本機檔案，不需啟動伺服器，也不連外部網站）
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const ROOT = path.join(__dirname, '..');

const serveLocalFile = async route => {
  const pathname = decodeURIComponent(new URL(route.request().url()).pathname);
  const file = path.join(ROOT, pathname.endsWith('/') ? pathname + 'index.html' : pathname);
  if (!fs.existsSync(file)) return route.fulfill({ status: 404, body: 'not found' });
  await route.fulfill({ path: file });
};
async function newPage(browser, opts = {}) {
  const page = await browser.newPage({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, timezoneId: 'America/Los_Angeles', ...opts });
  page.errors = [];
  page.on('pageerror', e => page.errors.push(e.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.hostname === 'localhost') return serveLocalFile(route);
    return route.abort();
  });
  return page;
}

(async () => {
  const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
  const page = await newPage(browser);
  await page.addInitScript(() => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('ntpc-trash-favs', 'broken json'); sessionStorage.setItem('seeded', '1'); } });
  // 姊妹站（台北）的資料用假資料，不連正式網站
  await page.route('https://tpe-trash-countdown.sectools.tw/**', route => {
    const p = decodeURIComponent(new URL(route.request().url()).pathname);
    if (p === '/data/大安區.json') return route.fulfill({ json: { stops: [['測試路1號', '測試里', '20:00', 121.543, 25.026, '0110111', '0110111', '0110111', '新生-1 第2車']] } });
    return route.fulfill({ json: { stops: [] } });
  });
  await page.goto('http://localhost/');
  await page.locator('#city option[value="板橋區"]').waitFor({ state: 'attached' });
  assert(await page.evaluate(() => Math.abs(tpeNow().getTime() - Date.now() - 8 * 3600000) < 1000));
  assert.match(await page.title(), /新北垃圾車/);
  assert.match(await page.locator('h1').innerText(), /新北垃圾車/);

  // 定位錯誤訊息
  for (const code of [1, 2, 3]) {
    await page.evaluate(code => { navigator.geolocation.getCurrentPosition = (_, fail) => fail({ code, message: 'English error' }); }, code);
    await page.click('#geoBtn');
    const message = await page.locator('#geoMessage').innerText();
    assert(!message.includes('English error'));
    assert.match(message, /權限|無法取得位置|逾時/);
    assert(await page.locator('#geoBtn').isEnabled());
  }
  // 定位：跨區最近 20 個地點，並自動帶入行政區與里別
  await page.evaluate(() => { navigator.geolocation.getCurrentPosition = ok => ok({ coords: { latitude: 25.0136, longitude: 121.4627 } }); });
  await page.click('#geoBtn');
  await page.locator('#status', { hasText: '離你最近' }).waitFor();
  assert.equal(await page.locator('button.stop-item').count(), 20);
  assert.equal(await page.locator('#city').inputValue(), '板橋區');
  assert.notEqual(await page.locator('#village').inputValue(), '');
  assert(await page.locator('#geoMessage').isHidden());
  // 人在台北市：推薦姊妹站並帶清運點深層連結
  await page.evaluate(() => { navigator.geolocation.getCurrentPosition = ok => ok({ coords: { latitude: 25.026, longitude: 121.543 } }); });
  await page.click('#geoBtn');
  await page.locator('#geoMessage a.jump').waitFor();
  assert.match(await page.locator('#geoMessage').innerText(), /台北市大安區/);
  assert.match(decodeURIComponent(await page.locator('#geoMessage a.jump').getAttribute('href')), /tpe-trash-countdown\.sectools\.tw\/.*#大安區~測試里~測試路1號\|20:00\|新生-1 第2車/);
  await page.getByRole('button', { name: '繼續看新北的清運點' }).click();
  assert(await page.locator('#geoMessage').isHidden());

  // 不選行政區直接搜尋全市；國字數字與阿拉伯數字互通
  await page.selectOption('#city', '');
  await page.fill('#q', '三民路二段');
  await page.locator('#status', { hasText: '全新北市找到' }).waitFor({ timeout: 60000 });
  assert((await page.locator('button.stop-item').count()) > 0);
  await page.fill('#q', '');

  // 同地址多班合併、詳細資訊、路線停靠順序
  await page.selectOption('#city', '永和區');
  await page.locator('button.stop-item').first().waitFor();
  await page.fill('#q', '竹林路75巷33弄35號');
  assert.equal(await page.locator('button.stop-item').count(), 1);
  await page.locator('button.stop-item').first().click();
  await page.locator('.result').waitFor();
  assert.equal(await page.locator('.slot').count(), 2);
  await page.locator('.slot', { hasText: '12:59' }).click();
  assert.match(await page.locator('.route').innerText(), /12:59/);
  assert.match(await page.locator('.today-box').innerText(), /可以丟|無收運/);
  assert.match(await page.locator('.line-box summary').innerText(), /路線停靠順序[\s\S]*一區午2[\s\S]*你是第 \d+ 站/);
  assert.equal(await page.locator('.line-list li.me').count(), 1);
  assert.match(await page.locator('.line-list li.me').innerText(), /竹林路75巷33弄35號/);
  assert(await page.locator('.live').isHidden(), 'no live box without a live API');
  assert.match(await page.locator('.cheer').innerText(), /.+/);
  assert.match(await page.title(), /新北倒垃圾/);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);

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
  assert.equal((ics.match(/BEGIN:VEVENT/g) || []).length, 3);
  for (const line of ics.split('\r\n')) assert(Buffer.byteLength(line) <= 75);
  await page.locator('.cal-opts summary').click();
  await page.selectOption('#calLead', '30');
  await page.locator('[data-type="f"]').uncheck();
  ics = await downloadICS();
  assert(ics.includes('TRIGGER:-PT30M'));
  assert.equal((ics.match(/BEGIN:VEVENT/g) || []).length, 2);
  await page.locator('[data-type="f"]').check();
  await page.selectOption('#calLead', '10');
  const gcal = await page.locator('a.gcal').first().getAttribute('href');
  assert.match(decodeURIComponent(gcal), /recur=RRULE:FREQ=WEEKLY;BYDAY=MO,TU,TH,FR,SA/);
  assert.match(gcal, /ctz=Asia%2FTaipei/);

  // 焦點在每秒更新後不會跳走
  await cal.focus(); await page.waitForTimeout(1200);
  assert(await cal.evaluate(e => e === document.activeElement));

  // 寬限時間：表定 3 分鐘前的班次仍顯示「可能還在路上」
  assert(await page.evaluate(() => {
    const t = new Date(tpeNow().getTime() - 3 * 60000);
    const hm = `${String(t.getUTCHours()).padStart(2, '0')}:${String(t.getUTCMinutes()).padStart(2, '0')}`;
    const n = describeNext(['x', 'v', hm, 0, 0, '1111111', '1111111', '1111111', 'r']);
    return n.passed && n.passedMin >= 3 && n.passedMin <= 4 && n.soon;
  }));
  assert.equal(await page.evaluate(() => normalize('臺北市中山路二段１２號')), '台北市中山路2段12號');

  // 本頁提醒
  await page.getByRole('button', { name: '開著本頁時提醒' }).click();
  await page.getByRole('button', { name: '取消本頁提醒' }).waitFor();
  await page.evaluate(() => { window._describeNext = describeNext; window.describeNext = () => ({ t: new Date(Date.now() + 3e5), diff: 3e5, passed: false, passedMin: 1, soon: true }); });
  await page.locator('#toast', { hasText: '分鐘後到' }).waitFor();
  await page.evaluate(() => { window.describeNext = window._describeNext; });
  await page.locator('#toast button').click();

  // 離線提示
  await page.context().setOffline(true);
  await page.locator('#offline').waitFor();
  await page.context().setOffline(false);
  assert(await page.locator('#offline').isHidden());

  // 讀取失敗可重試
  await page.evaluate(() => cityCache.clear());
  await page.route('**/data/' + encodeURIComponent('三重區') + '.json', r => r.fulfill({ status: 503, body: 'unavailable' }));
  await page.selectOption('#city', '三重區');
  await page.getByRole('button', { name: '重新載入', exact: true }).waitFor();
  await page.unroute('**/data/' + encodeURIComponent('三重區') + '.json');
  await page.getByRole('button', { name: '重新載入', exact: true }).click();
  await page.locator('button.stop-item').first().waitFor();
  await page.fill('#q', '不存在的清運地點');
  assert.equal(await page.locator('button.stop-item').count(), 0);
  await page.setViewportSize({ width: 1440, height: 1000 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  assert.deepEqual(page.errors, []);

  // 即時位置：模擬代理回傳一台在「前兩站」的車
  const live = await newPage(browser, { viewport: { width: 1280, height: 900 } });
  const yonghe = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/永和區.json'), 'utf8')).stops;
  const me = yonghe.find(s => s[0] === '竹林路75巷33弄35號' && s[2] === '12:59');
  const route = yonghe.filter(s => s[9] === me[9] && s[8] === me[8]).sort((a, b) => a[2].localeCompare(b[2]) || a[0].localeCompare(b[0], 'zh-Hant'));
  const truckAt = route[route.indexOf(me) - 2];
  await live.route('https://live.test/**', r => r.fulfill({ json: { updated: Date.now(), trucks: [{ l: me[9], c: 'ABC-123', t: Date.now() - 60000, a: '新北市永和區' + truckAt[0], x: truckAt[3], y: truckAt[4] }] }, headers: { 'Access-Control-Allow-Origin': '*' } }));
  await live.addInitScript(() => { window.LIVE_API_URL = 'https://live.test/'; });
  await live.goto('http://localhost/#' + encodeURIComponent(`永和區~${me[1]}~${me[0]}|${me[2]}|${me[8]}`));
  await live.locator('.live:not([hidden])').waitFor();
  assert.match(await live.locator('.live').innerText(), /距你還有 2 站[\s\S]*ABC-123/);
  assert.equal(await live.locator('.line-list li.truck').count(), 1);
  assert.match(await live.locator('.line-list li.truck').innerText(), new RegExp(truckAt[0]));
  assert.deepEqual(live.errors, []);
  await live.close();

  // 靜態行政區／里頁：今天狀態、篩選、深層連結回查詢工具
  await page.goto('http://localhost/' + encodeURIComponent('永和區') + '/');
  assert.match(await page.locator('h1').innerText(), /新北市永和區垃圾車時間查詢/);
  assert(await page.locator('#today').isVisible());
  await page.locator('#villages a').first().click();
  assert.match(await page.locator('h1').innerText(), /新北市永和區.+里垃圾車時間/);
  assert.match(await page.locator('#today').innerText(), /今天/);
  assert.match(await page.locator('tbody td.d').first().innerText(), /^週|不收/);
  await page.fill('#filter', '不存在的清運地點');
  assert.equal(await page.locator('tbody tr:visible').count(), 0);
  assert(await page.locator('#filterEmpty').isVisible());
  await page.fill('#filter', '');
  const stopName = (await page.locator('tbody tr td').nth(1).innerText()).split('\n')[0];
  await page.locator('tbody a').first().click();
  await page.locator('.result').waitFor();
  assert((await page.locator('.sname').innerText()).includes(stopName));
  // 今天有垃圾車嗎
  await page.goto('http://localhost/' + encodeURIComponent('今天有垃圾車嗎') + '/');
  assert(await page.locator('#today').isVisible());
  assert(await page.locator('#tomorrow').isVisible());
  assert.equal(await page.locator('table.week tr.now').count(), 1);
  // 404、隱私權
  await page.goto('http://localhost/404.html');
  assert.match(await page.locator('h1').innerText(), /垃圾車開走了/);
  await page.goto('http://localhost/privacy.html');
  assert.match(await page.locator('h1').innerText(), /隱私權政策/);

  // 語系頁：靜態文字建置時翻譯，動態文字經 t()
  for (const [lang, h1, calText] of [['en', 'garbage truck', 'Add to calendar'], ['vi', 'Xe rác', 'Thêm vào lịch'], ['id', 'truk sampah', 'Tambah ke kalender']]) {
    await page.goto(`http://localhost/${lang}/`);
    assert.equal(await page.getAttribute('html', 'lang'), lang);
    assert.match(await page.locator('h1').innerText(), new RegExp(h1, 'i'));
    await page.selectOption('#city', '永和區');
    await page.locator('button.stop-item').first().click();
    await page.locator('.result').waitFor();
    assert.match(await page.locator('.btn.cal').innerText(), new RegExp(calText));
    for (const sel of ['.next-label', '.today-box b', '.btns', '.cal-opts', '.legend', '.sub'])
      assert(!/[\u4e00-\u9fff]/.test(await page.locator(sel).innerText()), `${lang} ${sel} has untranslated text`);
  }
  assert.deepEqual(page.errors, []);

  // LINE 內建瀏覽器提示改用手機瀏覽器
  const line = await newPage(browser, { userAgent: 'Mozilla/5.0 (iPhone) AppleWebKit Mobile Line/14.0.0' });
  await line.goto('http://localhost/#' + encodeURIComponent('永和區'));
  await line.locator('button.stop-item').first().click();
  assert.match(await line.locator('.inapp a').getAttribute('href'), /openExternalBrowser=1/);

  await browser.close();
  console.log('PASS: geolocation, Taipei suggestion, citywide search, grouped stops, route order, live position, favorites, calendar, Google Calendar, focus, grace period, page alert, offline banner, retry, static pages, today page, 404/privacy, translated pages, LINE hint');
})().catch(e => { console.error(e); process.exit(1); });
