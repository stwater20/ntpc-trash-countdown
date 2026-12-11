# 垃圾車即時位置代理（Cloudflare Worker）

新北市開放資料「垃圾清運車輛所在位置」約每 2 分鐘更新，但官方 API 只允許 `data.ntpc.gov.tw` 自己讀取（CORS），
網頁無法直接呼叫。這個 Worker 每 60 秒抓一次官方資料、整理成精簡 JSON，並允許本站讀取。

## 部署（免費方案即可）

```bash
cd worker
npx wrangler login
npx wrangler deploy
```

部署完會得到網址，例如 `https://ntpc-trash-live.<你的帳號>.workers.dev/`（也可以在 Cloudflare 綁 `live.sectools.tw` 之類的自訂網域）。

把網址填進 `index.html` 的 `const LIVE_API = window.LIVE_API_URL || "";`（改成 `|| "https://…/"`），
再執行 `python3 scripts/build-pages.py` 重建語系頁。沒填網址時，網站不會顯示即時位置區塊，其他功能照常。

## 本機測試

```bash
node --input-type=module -e "import('./worker/live.js').then(async m => { const d = await m.loadTrucks(); console.log(d.trucks.length, d.trucks[0]); })"
```
