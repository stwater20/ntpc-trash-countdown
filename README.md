# 🚛 新北倒垃圾｜新北垃圾車幾點到？即時倒數＋路線順序＋日曆提醒

選你家附近的清運點，即時倒數垃圾車抵達時間，一鍵把每週收運時間加進手機日曆。純靜態網站，跑在 GitHub Pages 上，資料由 GitHub Actions 每月自動更新。

**🔗 線上使用：<https://ntpc-trash-countdown.sectools.tw/>**　｜　台北市版本：[tpe-trash-countdown.sectools.tw](https://tpe-trash-countdown.sectools.tw/)

## ✨ 功能

- **🧭 路線停靠順序（新北限定）**：新北資料有路線代碼，點清運點就列出同一台車在你之前、之後會停的地方與表定時間
- **🛰️ 垃圾車即時位置（新北限定，需部署 `worker/`）**：串接新北市「垃圾清運車輛所在位置」（約 2 分鐘更新），顯示車子在哪一站、距你還有幾站、比表定早或晚幾分，並推估到你這站的時間
- **📆 每個清運點自己的收運日**：新北各路線收運日不同（有的只收一、四），垃圾／回收／廚餘分開顯示，靜態頁也列出每個清運點的收運日
- **下一班倒數**：以台灣時間計算下一次收運（垃圾／回收／廚餘分開計），一小時內顯示分秒倒數
- **三種找清運點方式**：區→里瀏覽、關鍵字搜尋（路名／地標）、📍 GPS 定位找最近 20 個清運點（含距離）
- **每週時刻表**：一眼看懂週幾收垃圾 🗑️、回收 ♻️、廚餘 🥬
- **📅 加入日曆**：產生 .ics 檔（每週重複事件＋提前 10 分鐘提醒），iPhone／Android／Google 日曆都能匯入
- **⭐ 常用清運點**：收藏多個清運點（例如家裡＋公司），一鍵切換
- **🔗 可分享網址**：選好的清運點會寫進網址 hash，貼給家人直接開
- **記住上次選擇**：下次打開直接顯示你的清運點
- **📍 跨區定位**：GPS 自動判斷你在哪一區，找出最近 20 個清運點（不用先選區）
- **🔎 SEO 落地頁**：29 個行政區＋1,000+ 個里各有獨立頁面（例如 `/板橋區/九如里/`），含完整時刻表、FAQ 與結構化資料，搜「XX里垃圾車時間」就找得到
- **⏱️ 寬限時間與快到提醒**：表定過後 15 分鐘內顯示「可能還在路上」，10 分鐘內醒目提示
- **今天可以丟什麼**：依每個清運點自己的收運日列出當天可丟的一般垃圾、資源回收、廚餘
- **聰明搜尋**：不選行政區直接搜全新北市；國字數字與阿拉伯數字（二段／2段）、全形半形、臺／台互通；同地址多班合併
- **提醒設定＋Google 日曆**：提前 5／10／15／30 分鐘、選擇提醒項目；Android 可一鍵加到 Google 日曆
- **🔔 開著本頁時提醒**：到達前跳通知、震動與提示音；分頁標題顯示倒數；LINE 等內建瀏覽器提示改用外部瀏覽器
- **⭐ 收藏卡片**：常用清運點可命名，直接顯示下一班時間與倒數
- **今天有垃圾車嗎**：`/今天有垃圾車嗎/` 依台灣時間顯示今天、明天全市有多少清運點收運，附一週統計
- **🌏 多語系**：`/en/`、`/vi/`、`/id/` 英文、越南文、印尼文介面（翻譯在 `scripts/i18n.json`，缺翻譯時建置失敗）
- **🚛 插畫與溫柔的話**：清新青綠色的垃圾車插畫、依時段問候與打氣話；全站改用一致的線條 icon
- **📱 可安裝成 App**：支援加到主畫面（Web App Manifest），離線也能看

## 🆚 為什麼不用官方網站就好？

我們實測了官方「[垃圾清運資訊查詢網](https://crd-rubbish.epd.ntpc.gov.tw/)」，痛點如下（本站逐一解決）：

| 官網痛點 | 本站做法 |
| --- | --- |
| 進站先彈全螢幕公告視窗，每次都要手動關 | 公告改為一行提示＋連結，不擋操作 |
| 以地圖為核心，地圖載入慢（實測 4 秒仍空白）、手機吃行動數據 | 純文字清單為主，全站不到 100KB（不含資料），地圖需要才開 Google Maps |
| 查詢入口藏在角落小按鈕，動線不直覺 | 打開就是選單，三步內看到結果 |
| 查詢邏輯是「選星期＋時段」，使用者要自己換算「下一班是什麼時候」 | 直接告訴你「下一班還有多久」，倒數計時 |
| 沒有提醒功能，要提醒得另外裝 App | 一鍵匯出 .ics，用手機內建日曆就能每週提醒 |
| 查詢結果沒有固定網址，無法分享 | 清運點寫進 URL hash，可直接分享連結 |
| 「之前查過」只存查詢條件，不能收藏清運點 | ⭐ 常用清運點收藏，家裡＋公司一鍵切換 |

## 🏗️ 架構

```
index.html                              ← 網站本體（無外部套件、單檔；語系頁由它產生）
<行政區>/, <行政區>/<里>/, 今天有垃圾車嗎/, en/ vi/ id/ ← 由 scripts/build-pages.py 產生（勿手改）
privacy.html, 404.html, sitemap.xml     ← 同上
assets/page.js, assets/page.css         ← 靜態頁的今日狀態、下一班標示與篩選
sw.js, manifest.webmanifest             ← PWA 與離線快取
worker/                                 ← 垃圾車即時位置代理（Cloudflare Worker，見 worker/README.md）
assets/icon.svg, og-image.png ...       ← 圖示與社群分享圖
data/index.json, data/<行政區>.json      ← 清運點資料（scripts/fetch-data.mjs 產生）
data/geo.json                           ← 各區中心點，給跨區定位用（build-pages.py 產生）
scripts/i18n.json                       ← 英文、越南文、印尼文翻譯
tests/smoke.cjs, tests/offline.cjs     ← 瀏覽器回歸測試（需要 playwright）
.github/workflows/update-data.yml       ← 每月 1 號抓資料 → 重建頁面 → commit
```

前端不直接呼叫政府 API（該 API 不支援 CORS），改由 GitHub Actions 在伺服器端抓資料、切成每區 JSON commit 進 repo，網站讀同源檔案：快、穩、離線可快取，也不怕 API 掛掉。

改首頁：直接改 `index.html`，再執行 `python3 scripts/build-pages.py` 重建語系頁與各區頁（新增的 `t("...")` 文字要在 `scripts/i18n.json` 補上英、越、印尼文翻譯，缺了建置會失敗）。

垃圾車即時位置：官方 API 不開放跨網域，網頁需經過 `worker/` 的小代理。部署後把網址填進 `index.html` 的 `LIVE_API`；沒填時不顯示即時位置，其他功能照常。

## 🚀 部署

1. Fork 或推這個 repo 到 GitHub
2. Actions 頁籤 → 「Update garbage truck data」→ Run workflow（第一次手動跑，之後每月自動）
3. Settings → Pages → Deploy from a branch → `main` / root
4. 完成，網址在 `https://<帳號>.github.io/<repo名>/`

## 📅 資料來源與授權

- 資料：[新北市資料開放平臺「新北市垃圾車路線」](https://data.ntpc.gov.tw/datasets/edc3ad26-8ae7-4916-a00b-bc6048d19bf8)（新北市政府環境保護局，政府資料開放授權條款）
- 共 26,000+ 個清運點、29 個行政區，含表定時間、路線代碼與垃圾／回收／廚餘週別
- 即時位置：[新北市資料開放平臺「垃圾清運車輛所在位置」](https://data.ntpc.gov.tw/datasets/28ab4122-60e1-4065-98e5-abccb69aaca6)（約 2 分鐘更新）
- ⚠️ 表定時間僅供參考，實際以現場為準；颱風等天災停收請看[環保局公告](https://crd-rubbish.epd.ntpc.gov.tw/)

## 🗺️ Roadmap

- [x] 垃圾車即時 GPS（`worker/` 代理，部署後啟用）
- [ ] 停收公告自動顯示
- [ ] 其他縣市（台北市、桃園市⋯）

## 🧰 更多工具

本站由 [Sectools.tw](https://sectools.tw/?utm_source=ntpc-trash&utm_medium=referral&utm_campaign=github) 製作與維護，更多免費實用小工具：[sectools.tw/tools](https://sectools.tw/tools?utm_source=ntpc-trash&utm_medium=referral&utm_campaign=github)

## License

MIT（程式碼）。資料依政府資料開放授權條款。
