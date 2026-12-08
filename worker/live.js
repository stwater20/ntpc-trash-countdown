// Cloudflare Worker：把新北市「垃圾清運車輛所在位置」整理成精簡 JSON，並允許本站跨網域讀取。
// 官方 API（data.ntpc.gov.tw）只允許自己的網域讀取，瀏覽器無法直接呼叫，所以需要這個小代理。
// 部署方式見 worker/README.md；回應格式：{ updated, trucks: [{ l: 路線代碼, c: 車號, t: 回報時間(ms), a: 地址, x: 經度, y: 緯度 }] }
const SRC = "https://data.ntpc.gov.tw/api/datasets/28ab4122-60e1-4065-98e5-abccb69aaca6/json";
const SITE = "https://ntpc-trash-countdown.sectools.tw";
const TTL = 60; // 官方約 2 分鐘更新一次，快取 60 秒即可

function allowOrigin(origin) {
  return origin === SITE || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin) ? origin : SITE;
}

export async function loadTrucks(fetchImpl = fetch) {
  const trucks = [];
  for (let page = 0; page < 5; page++) {
    const res = await fetchImpl(`${SRC}?page=${page}&size=1000`);
    if (!res.ok) throw new Error(`upstream ${res.status}`);
    const rows = await res.json();
    if (!Array.isArray(rows)) throw new Error("upstream format");
    for (const r of rows) {
      // 官方時間為台灣時間「2026/12/08 13:19:47」
      const t = Date.parse(String(r.time).replace(/\//g, "-").replace(" ", "T") + "+08:00");
      const x = Number(r.longitude), y = Number(r.latitude);
      if (!r.lineid || !Number.isFinite(t) || !x || !y) continue;
      trucks.push({ l: String(r.lineid), c: String(r.car || ""), t, a: String(r.location || ""), x, y });
    }
    if (rows.length < 1000) break;
  }
  return { updated: Date.now(), trucks };
}

export default {
  async fetch(request, env, ctx) {
    const headers = {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": allowOrigin(request.headers.get("Origin") || ""),
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Vary": "Origin",
      "Cache-Control": `public, max-age=${TTL}`
    };
    if (request.method === "OPTIONS") return new Response(null, { headers });
    if (request.method !== "GET") return new Response("Method not allowed", { status: 405, headers });
    const cache = caches.default;
    const key = new Request("https://cache.internal/ntpc-trucks");
    let body = await cache.match(key).then(r => r && r.text());
    if (!body) {
      try {
        body = JSON.stringify(await loadTrucks());
      } catch (error) {
        return new Response(JSON.stringify({ error: String(error.message || error) }), { status: 502, headers });
      }
      ctx.waitUntil(cache.put(key, new Response(body, { headers: { "Cache-Control": `public, max-age=${TTL}` } })));
    }
    return new Response(body, { headers });
  }
};
