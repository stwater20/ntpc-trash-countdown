// 新北倒垃圾 — 前端（無外部套件）
// 清運點資料格式：[name, village, time, lon, lat, garbage7, recycling7, food7, linename]
// 新北每個清運點的收運日不同，所有「今天收什麼」都依該清運點自己的星期旗標計算
(() => {
// ===== 多語系：/en/ /vi/ /id/ 由 build-pages.py 產生並內嵌該語言字典；中文頁沒有字典 =====
const LANG = (document.documentElement.lang || "zh").slice(0, 2);
const I18N = (window.I18N_DICT && window.I18N_DICT[LANG]) || {};
const t = (zh, vars = {}) => (I18N[zh] || zh).replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? "");
const WD = I18N.__wd || ["日", "一", "二", "三", "四", "五", "六"];
const ICS_DAY = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];
const KINDS = [
  { id: "g", fi: 5, label: t("垃圾"), long: t("一般垃圾"), icon: "trash", emoji: "🗑️" },
  { id: "r", fi: 6, label: t("資源回收"), long: t("資源回收"), icon: "recycle", emoji: "♻️" },
  { id: "f", fi: 7, label: t("廚餘"), long: t("廚餘"), icon: "leaf", emoji: "🥬" }
];
const LS_LAST = "ntpc-trash", LS_FAVS = "ntpc-trash-favs", LS_THEME = "theme", LS_CAL = "ntpc-trash-cal", LS_ALARM = "ntpc-trash-alarm";
const GRACE_MS = 15 * 60000, SOON_MS = 10 * 60000;
const SITE = "https://ntpc-trash-countdown.sectools.tw/";

const $ = id => document.getElementById(id);
const esc = v => String(v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
// 固定台北時間：把 UTC 平移 8 小時後一律用 getUTC* 讀取
const tpeNow = () => new Date(Date.now() + 8 * 3600000);
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  del(k) { try { localStorage.removeItem(k); } catch {} },
  raw(k) { try { return localStorage.getItem(k); } catch { return null; } },
  setRaw(k, v) { try { localStorage.setItem(k, v); } catch {} }
};
const stopKey = s => s[0] + "|" + s[2] + "|" + s[8];
const ROMAN = window.DISTRICT_ROMAN || {};
const cityLabel = c => LANG === "zh" || !ROMAN[c] ? c : `${ROMAN[c]} ${c}`;
const page = document.body.dataset;            // data-city / data-village：分區頁預設

// ===== 線條 icon（配合主題，深淺色都用 currentColor）=====
const ICONS = {
  calendar: '<rect x="3" y="4.5" width="18" height="16" rx="2.5"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4M12 12.5v5M9.5 15h5"/>',
  gcal: '<rect x="3" y="4.5" width="18" height="16" rx="2.5"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4M8 14h2M14 14h2M8 17h2"/>',
  star: '<path d="M12 3.2l2.7 5.5 6 .9-4.35 4.2 1 6L12 17l-5.35 2.8 1-6L3.3 9.6l6-.9z"/>',
  "star-fill": '<path fill="currentColor" d="M12 3.2l2.7 5.5 6 .9-4.35 4.2 1 6L12 17l-5.35 2.8 1-6L3.3 9.6l6-.9z"/>',
  nav: '<path d="M3.5 11L20.5 3.5 13 20.5l-2-7.5z"/>',
  share: '<circle cx="18" cy="5.5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="18.5" r="2.5"/><path d="M8.2 10.8l7.6-4.1M8.2 13.2l7.6 4.1"/>',
  bell: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
  "bell-off": '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0M3.5 3.5l17 17"/>',
  sliders: '<path d="M4 6.5h9M17 6.5h3M4 12h3M11 12h9M4 17.5h11M19 17.5h1"/><circle cx="15" cy="6.5" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="17.5" r="2"/>',
  pin: '<path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
  trash: '<path d="M4 7h16M9.5 7V4.5h5V7M6 7l1 13h10l1-13M10 11v5M14 11v5"/>',
  recycle: '<path d="M19.5 12a7.5 7.5 0 0 1-13.4 4.6M4.5 12a7.5 7.5 0 0 1 13.4-4.6"/><path d="M18.4 3.5v4.3h-4.3M5.6 20.5v-4.3h4.3"/>',
  leaf: '<path d="M5 19.5C5 11 10 5 20 4.5c0 10-6 15-14 15"/><path d="M5 19.5c3-4.5 6.5-7.5 10.5-9.5"/>',
  pencil: '<path d="M15.5 4.5l4 4L8 20H4v-4z"/><path d="M13 7l4 4"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  offline: '<path d="M3 3l18 18M8.5 16.5a5 5 0 0 1 7 0M5 13a10 10 0 0 1 4.5-2.6M14.6 10.5A10 10 0 0 1 19 13M2 9.5a15 15 0 0 1 4.3-2.8M10.5 5.1A15 15 0 0 1 22 9.5"/><path d="M12 20h.01"/>',
  alert: '<path d="M12 3.5l9.5 16.5h-19z"/><path d="M12 10v4.5M12 17.5h.01"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>'
};
const icon = (name, cls = "") => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ICONS[name]}</svg>`;

// ===== 小通知（ms = 0 時常駐，點一下關閉）=====
function toast(msg, ms = 2600) {
  let el = $("toast");
  if (!el) {
    el = document.createElement("div"); el.id = "toast"; el.className = "toast"; el.setAttribute("role", "status");
    el.addEventListener("click", () => el.classList.remove("show"));
    document.body.appendChild(el);
  }
  el.textContent = msg; el.classList.add("show");
  clearTimeout(el._h);
  if (ms) el._h = setTimeout(() => el.classList.remove("show"), ms);
}

// ===== 深淺色 =====
const sysDark = () => matchMedia("(prefers-color-scheme: dark)").matches;
function applyTheme(th) {
  if (th) document.documentElement.dataset.theme = th; else delete document.documentElement.dataset.theme;
  const dark = th ? th === "dark" : sysDark();
  const b = $("themeBtn");
  if (b) { b.innerHTML = icon(dark ? "sun" : "moon"); b.setAttribute("aria-label", dark ? t("切換為淺色") : t("切換為深色")); }
}
const savedTheme = () => { const th = store.raw(LS_THEME); return th === "dark" || th === "light" ? th : null; };
applyTheme(savedTheme());
$("themeBtn")?.addEventListener("click", () => {
  const cur = document.documentElement.dataset.theme || (sysDark() ? "dark" : "light");
  const next = cur === "dark" ? "light" : "dark";
  store.setRaw(LS_THEME, next); applyTheme(next);
});
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { if (!savedTheme()) applyTheme(null); });

// ===== 分享網站 =====
document.querySelectorAll("[data-share]").forEach(b => b.addEventListener("click", async () => {
  const url = location.origin + location.pathname;
  const raw = t("🚛 {name}：查你家垃圾車幾點到，即時倒數＋手機日曆提醒", { name: document.title.split("｜")[0] });
  const u = encodeURIComponent(url), tx = encodeURIComponent(raw);
  const links = {
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${u}`,
    line: `https://social-plugins.line.me/lineit/share?url=${u}&text=${tx}`,
    threads: `https://www.threads.net/intent/post?text=${tx}%0A${u}`,
    x: `https://twitter.com/intent/tweet?text=${tx}&url=${u}`
  };
  if (b.dataset.share === "copy") { await copy(url); return; }
  window.open(links[b.dataset.share], "_blank", "noopener,width=600,height=560");
}));
async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast(t("連結已複製！可以貼給家人了")); }
  catch { prompt(t("請複製以下連結"), text); }
}

// ===== 時間計算 =====
const dayNum = d => Math.floor(d.getTime() / 86400000);
function nextOccur(s, fi, grace = 0) {
  const flags = s[fi];
  const [hh, mm] = s[2].split(":").map(Number);
  const now = tpeNow();
  for (let d = -1; d < 14; d++) {
    const c = new Date(now); c.setUTCDate(now.getUTCDate() + d); c.setUTCHours(hh, mm, 0, 0);
    if (flags[c.getUTCDay()] === "1" && c.getTime() > now.getTime() - grace) return c;
  }
  return null;
}
// 下一班：取垃圾、回收、廚餘中最早的一班（表定過後 15 分鐘內仍算這一班）
function describeNext(s) {
  let best = null;
  for (const k of KINDS) {
    const tt = nextOccur(s, k.fi, GRACE_MS);
    if (tt && (!best || tt < best)) best = tt;
  }
  if (!best) return null;
  const diff = best - tpeNow();
  return { t: best, diff, passed: diff <= 0, passedMin: Math.max(1, Math.ceil(-diff / 60000)), soon: diff <= SOON_MS };
}
function dayLabel(d) {
  const n = dayNum(d) - dayNum(tpeNow()), wd = WD[d.getUTCDay()];
  return n === 0 ? t("今天") : n === 1 ? t("明天") : n === 2 ? t("後天（週{wd}）", { wd }) : t("{m}/{d}（週{wd}）", { m: d.getUTCMonth() + 1, d: d.getUTCDate(), wd });
}
const p2 = n => String(n).padStart(2, "0");
function bigCountdown(diff) {
  const d = Math.floor(diff / 86400000), h = Math.floor(diff % 86400000 / 3600000), m = Math.floor(diff % 3600000 / 60000), sec = Math.floor(diff % 60000 / 1000);
  const u = w => `<small>${esc(w)}</small>`;
  if (diff < 3600000) return `${m}${u(t("分"))}${p2(sec)}${u(t("秒"))}`;
  if (diff < 86400000) return `${h}${u(t("小時"))}${p2(m)}${u(t("分"))}${p2(sec)}${u(t("秒"))}`;
  return `${d}${u(t("天"))}${h}${u(t("小時"))}${p2(m)}${u(t("分"))}`;
}
function shortCountdown(diff) {
  const h = Math.floor(diff / 3600000), m = Math.floor(diff % 3600000 / 60000);
  if (diff < 3600000) return t("還有 {m} 分", { m: Math.max(1, Math.ceil(diff / 60000)) });
  if (diff < 86400000) return t("還有 {h} 小時 {m} 分", { h, m });
  return t("{d} 天後", { d: Math.ceil(diff / 86400000) });
}

// ===== 一點溫柔的話 =====
function greeting() {
  const h = tpeNow().getUTCHours();
  if (h >= 5 && h < 11) return t("早安！今天也慢慢來就好，倒垃圾的時間我幫你記著 🌤");
  if (h >= 11 && h < 17) return t("午安，忙了半天，記得喝口水、伸個懶腰 🍵");
  if (h >= 17 && h < 23) return t("晚上好，辛苦一天了。倒完垃圾，就好好休息吧 🌙");
  return t("夜深了，早點休息。明天的事，明天再說就好 ✨");
}
const CHEERS = {
  soon: [t("快到了！穿上拖鞋慢慢走，來得及的 🩴"), t("車快到囉，記得帶鑰匙再出門 🔑"), t("準備出發！今天也把家照顧得很好 👍")],
  passed: [t("別急，車常常晚幾分鐘，深呼吸慢慢來 🌿"), t("就算這班錯過了也沒關係，下一班還在，不用自責。")],
  today: [t("今天也辛苦了，倒完垃圾就好好放鬆吧 🛋"), t("一件小事做好，也是很棒的一天。"), t("照顧好家，也別忘了照顧自己 💚"), t("時間到了會提醒你，現在先去做喜歡的事吧。")],
  rest: [t("今天垃圾車休息，你也好好休息吧 ☕"), t("停收日，把時間留給自己和家人。")],
  later: [t("今天的份已經結束了，明天再一起加油 🌙"), t("不用一直惦記著，交給日曆提醒就好。"), t("生活的小事慢慢來，你已經做得很好了。")]
};
function cheerFor(s, n) {
  const now = tpeNow(), w = now.getUTCDay();
  const collectsToday = KINDS.some(k => s[k.fi][w] === "1");
  const pool = !n ? CHEERS.later : n.passed ? CHEERS.passed : n.soon ? CHEERS.soon
    : dayNum(n.t) === dayNum(now) ? CHEERS.today : !collectsToday ? CHEERS.rest : CHEERS.later;
  let seed = dayNum(now);
  for (const ch of s[0]) seed = (seed * 31 + ch.charCodeAt(0)) % 9973;
  return pool[seed % pool.length];
}
function updateGreeting() {
  document.querySelectorAll("[data-greeting]").forEach(el => { const g = greeting(); if (el.textContent !== g) el.textContent = g; });
}

// ===== 「今天有垃圾車嗎」頁：依每個星期的清運點數計算（新北各點收運日不同）=====
(function todayPage() {
  const box = $("todayStatus");
  if (!box) return;
  let week;
  try { week = JSON.parse(box.dataset.week); } catch { return; }
  const total = +box.dataset.total, w = tpeNow().getUTCDay(), x = (w + 1) % 7;
  const pct = n => Math.round(n / total * 100);
  const line = (d, label) => {
    const [g, r, f] = week.map(arr => arr[d]);
    return g === 0 && r === 0 && f === 0
      ? `<b>${label}（週${WD[d]}）全市停收。</b>`
      : `<b>${label}（週${WD[d]}）</b>：${t("全市 {total} 個清運點中，{g} 個收一般垃圾（{gp}%）、{r} 個收資源回收、{f} 個收廚餘。", { total: total.toLocaleString(), g: g.toLocaleString(), gp: pct(g), r: r.toLocaleString(), f: f.toLocaleString() })}`;
  };
  box.innerHTML = line(w, t("今天"));
  box.hidden = false;
  const tm = $("tomorrowStatus");
  if (tm) { tm.innerHTML = line(x, t("明天")); tm.hidden = false; }
  document.querySelector(`table.week tr[data-wd="${w}"]`)?.classList.add("now");
})();

updateGreeting();
if (!$("city")) { setInterval(updateGreeting, 60000); return; }   // 沒有查詢工具的頁面到此為止

// ===== 搜尋正規化：全形/半形、臺/台、國字數字（二段 ↔ 2段）=====
const CN_DIGIT = { "〇": 0, "零": 0, "一": 1, "二": 2, "兩": 2, "三": 3, "四": 4, "五": 5, "六": 6, "七": 7, "八": 8, "九": 9 };
function cnToNumber(text) {
  let total = 0, current = 0;
  for (const ch of text) {
    if (ch === "百") { total += (current || 1) * 100; current = 0; }
    else if (ch === "十") { total += (current || 1) * 10; current = 0; }
    else current = CN_DIGIT[ch];
  }
  return String(total + current);
}
const normalize = text => String(text).normalize("NFKC").toLowerCase()
  .replace(/臺/g, "台").replace(/\s+/g, "")
  .replace(/[〇零一二兩三四五六七八九十百]+(?=[段巷弄號樓鄰])/g, cnToNumber);

// ===== 資料 =====
const cache = new Map(), loaded = new Map();
let cityNames = [], city = "", cityData = null, selStop = null, selCity = "", listShown = [], searchVersion = 0, loadVersion = 0;
function getJSON(path) {
  if (cache.has(path)) return cache.get(path);
  const p = fetch(path).then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); });
  cache.set(path, p);
  p.catch(() => cache.delete(path));
  return p;
}
function getCity(name) {
  return getJSON(`/data/${encodeURIComponent(name)}.json`).then(data => {
    if (loaded.has(name)) return loaded.get(name);
    const byAddr = new Map();
    for (const s of data.stops) {
      s.k = normalize(`${s[0]}|${s[1]}|${s[8]}`);
      if (!byAddr.has(s[0])) byAddr.set(s[0], []);
      byAddr.get(s[0]).push(s);
    }
    for (const list of byAddr.values()) list.sort((a, b) => a[2].localeCompare(b[2]));
    const prepared = { name, stops: data.stops, byAddr };
    loaded.set(name, prepared);
    return prepared;
  });
}
// 同一地址的多個時段合併成一筆
function groupStops(list, data) {
  const seen = new Set(), groups = [];
  for (const s of list) {
    if (seen.has(s[0])) continue;
    seen.add(s[0]);
    groups.push(data.byAddr.get(s[0]) || [s]);
  }
  return groups;
}
function soonest(group) {
  let best = group[0], bestT = Infinity;
  for (const s of group) { const n = describeNext(s); if (n && n.t.getTime() < bestT) { best = s; bestT = n.t.getTime(); } }
  return best;
}

function parseHash() {
  try {
    const h = decodeURIComponent(location.hash.slice(1));
    if (!h || !h.includes("~")) return null;
    const [c, village, key] = h.split("~");
    return c ? { city: c, village, stopKey: key } : null;
  } catch { return null; }
}

const DEFAULT_STATUS = t("按「定位」、輸入路名，或選擇行政區開始查詢。");
async function init() {
  const idx = await getJSON("/data/index.json");
  cityNames = idx.cities.map(c => c.name);
  $("city").innerHTML = `<option value="">${esc(t("選擇行政區"))}</option>` +
    idx.cities.map(c => `<option value="${esc(c.name)}">${esc(cityLabel(c.name))}</option>`).join("");
  $("q").disabled = false;
  renderFavs();
  const pageCtx = page.city ? { city: page.city, village: page.village || "" } : null;
  const start = parseHash() || pageCtx || store.get(LS_LAST, {});
  if (start && cityNames.includes(start.city)) await loadCity(start.city, start);
  else { emptyState(); setStatus(DEFAULT_STATUS); }
  $("city").addEventListener("change", () => { $("q").value = ""; loadCity($("city").value, {}); });
  $("village").addEventListener("change", renderStops);
  $("q").addEventListener("input", renderStops);
  $("geoBtn").addEventListener("click", geoLocate);
  $("stops").addEventListener("click", e => {
    if (e.target.closest("#searchAllBtn")) { searchCitywide(); return; }
    const el = e.target.closest(".stop-item");
    if (!el) return;
    const [group, c] = listShown[+el.dataset.i];
    pick(soonest(group), c);
  });
  window.addEventListener("hashchange", async () => {
    const h = parseHash();
    if (!h || !cityNames.includes(h.city)) return;
    if (selStop && h.city === selCity && h.stopKey === stopKey(selStop)) return;
    await loadCity(h.city, h);
    $(matchMedia("(max-width: 860px)").matches ? "detail" : "tool")?.scrollIntoView({ behavior: "smooth", block: "start" });
  });
}
function setStatus(text) {
  let el = $("status");
  if (!el) { el = document.createElement("p"); el.id = "status"; el.className = "status"; el.setAttribute("role", "status"); $("stops").before(el); }
  el.textContent = text;
}

async function loadCity(name, opts = {}, render = true) {
  const version = ++loadVersion;
  if (!name) {
    cityData = null; city = ""; $("city").value = "";
    $("village").disabled = true; $("village").innerHTML = `<option value="">${esc(t("先選行政區"))}</option>`;
    if (render) { $("stops").innerHTML = ""; setStatus(DEFAULT_STATUS); }
    return;
  }
  $("city").value = name;
  if (render) { $("stops").innerHTML = ""; setStatus(t("正在載入清運點…")); }
  let data;
  try { data = await getCity(name); }
  catch {
    if (version !== loadVersion) return;
    setStatus(t("資料載入失敗，請檢查網路後重試。"));
    $("stops").innerHTML = `<div class="hint"><button type="button" class="btn btn-ghost" id="retryBtn">${esc(t("重新載入"))}</button></div>`;
    $("retryBtn").onclick = () => loadCity(name, opts, render);
    return;
  }
  if (version !== loadVersion) return;
  city = name; cityData = data;
  const villages = [...new Set(data.stops.map(s => s[1]))];
  const vSel = $("village");
  vSel.disabled = false;
  vSel.innerHTML = `<option value="">${esc(t("全部里"))}</option>` + villages.map(v => `<option>${esc(v)}</option>`).join("");
  if (opts.village && villages.includes(opts.village)) vSel.value = opts.village;
  if (render) renderStops();
  if (opts.stopKey) {
    const s = data.stops.find(s => stopKey(s) === opts.stopKey);
    if (s) { selectStop(s, name, false); markSel(); }
  }
}

function stopRow(group, c, i, dist) {
  const s = group[0];
  const sub = group.length > 1 ? t("這裡有 {n} 班", { n: group.length }) : s[8];
  return `<button type="button" class="stop-item" data-i="${i}" data-addr="${esc(c + "|" + s[0])}">
    <span><span class="n">${esc(s[0])}</span><span class="v">${esc(c === city ? "" : cityLabel(c) + " ")}${esc(s[1])}・${esc(sub)}</span></span>
    <span class="t">${group.map(x => `<span>${esc(x[2])}</span>`).join("")}${dist === undefined ? "" : `<span class="d">${fmtDist(dist)}</span>`}</span></button>`;
}
const fmtDist = d => d < 1000 ? Math.round(d) + " m" : (d / 1000).toFixed(1) + " km";
const terms = () => $("q").value.split(/\s+/).map(normalize).filter(Boolean);
const NOT_FOUND = () => t("找不到清運點 😢<br>試試只輸入路名，例如「中山路」或「市場」");

function renderStops() {
  const q = terms();
  if (!cityData) { if (!$("city").value) searchAll(q); return; }
  searchVersion++;
  const v = $("village").value;
  let list = cityData.stops;
  if (v) list = list.filter(s => s[1] === v);
  if (q.length) list = list.filter(s => q.every(x => s.k.includes(x)));
  const groups = groupStops(list, cityData);
  setStatus(groups.length === list.length ? t("找到 {n} 個清運點", { n: list.length.toLocaleString() }) : t("找到 {g} 個地點（共 {n} 個時段）", { g: groups.length.toLocaleString(), n: list.length.toLocaleString() }));
  listShown = groups.slice(0, 200).map(g => [g, city]);
  $("stops").innerHTML = listShown.map(([g, c], i) => stopRow(g, c, i)).join("") +
    (groups.length > 200 ? `<div class="hint">${esc(t("還有 {n} 個地點，請用搜尋縮小範圍", { n: (groups.length - 200).toLocaleString() }))}</div>` : "") +
    (groups.length === 0 ? `<div class="hint">${NOT_FOUND()}${q.length ? `<br><button type="button" class="btn btn-ghost" id="searchAllBtn" style="margin-top:12px">${esc(t("改搜全新北市"))}</button>` : ""}</div>` : "");
  markSel();
}
async function searchCitywide() {
  const q = $("q").value;
  await loadCity("", {}, false);
  $("q").value = q;
  renderStops();
}
// 沒選行政區時直接搜全新北市（第一次會載入 29 區資料）
async function searchAll(q) {
  const version = ++searchVersion;
  if (!q.length) { $("stops").innerHTML = ""; setStatus(DEFAULT_STATUS); return; }
  setStatus(t("正在搜尋全新北市…"));
  const results = await Promise.allSettled(cityNames.map(getCity));
  if (version !== searchVersion || cityData || $("city").value) return;
  const datas = results.filter(r => r.status === "fulfilled").map(r => r.value);
  if (!datas.length) { setStatus(t("資料載入失敗，請檢查網路後重試。")); return; }
  const hits = datas.flatMap(d => groupStops(d.stops.filter(s => q.every(x => s.k.includes(x))), d).map(g => [g, d.name]));
  setStatus(t("全新北市找到 {n} 個地點", { n: hits.length.toLocaleString() }));
  listShown = hits.slice(0, 200);
  $("stops").innerHTML = listShown.map(([g, c], i) => stopRow(g, c, i)).join("") +
    (hits.length > 200 ? `<div class="hint">${esc(t("還有 {n} 個地點，請加上行政區或更多關鍵字", { n: (hits.length - 200).toLocaleString() }))}</div>` : "") +
    (hits.length === 0 ? `<div class="hint">${NOT_FOUND()}</div>` : "");
  markSel();
}
function markSel() {
  const k = selStop && selCity + "|" + selStop[0];
  document.querySelectorAll(".stop-item").forEach(el => el.classList.toggle("sel", !!k && el.dataset.addr === k));
}

// ===== 定位：跨區找最近 20 個地點 =====
function geoLocate() {
  if (!navigator.geolocation) { toast(t("此瀏覽器不支援定位，請改用行政區與路名查詢。")); return; }
  const btn = $("geoBtn"), label = btn.innerHTML;
  btn.disabled = true; btn.textContent = t("正在取得位置…");
  navigator.geolocation.getCurrentPosition(async pos => {
    try {
      const { latitude: la, longitude: lo } = pos.coords;
      const dist = (x, y) => Math.hypot((x - lo) * 101000 * Math.cos(la * Math.PI / 180), (y - la) * 110600);
      const geo = await getJSON("/data/geo.json");
      const near = geo.map(g => [dist(g.lon, g.lat), g.name]).sort((a, b) => a[0] - b[0]);
      if (near[0][0] > 40000) { toast(t("你好像不在新北市，請改用行政區選單")); return; }
      const datas = await Promise.all(near.slice(0, 3).map(n => getCity(n[1])));
      const ranked = datas.flatMap(d => d.stops.map(s => [dist(s[3], s[4]), s, d])).sort((a, b) => a[0] - b[0]);
      const seen = new Set(), top = [];
      for (const [d, s, data] of ranked) {
        const key = data.name + "|" + s[0];
        if (seen.has(key)) continue;
        seen.add(key); top.push([d, data.byAddr.get(s[0]), data.name]);
        if (top.length === 20) break;
      }
      // 自動帶入最近清運點的行政區與里別（清單仍顯示最近 20 個地點）
      await loadCity(top[0][2], { village: top[0][1][0][1] }, false);
      $("q").value = "";
      listShown = top.map(([, g, c]) => [g, c]);
      setStatus(t("離你最近的 {n} 個清運點（直線距離）", { n: top.length }));
      $("stops").innerHTML = top.map(([d, g, c], i) => stopRow(g, c, i, d)).join("");
      markSel();
      // 手機上自動往下捲到行政區、里別與結果清單
      $("stops").scrollTop = 0;
      if (matchMedia("(max-width: 860px)").matches) document.querySelector(".finder .or").scrollIntoView({ behavior: "smooth", block: "start" });
    } catch { toast(t("資料載入失敗，請檢查網路後再試。")); }
    finally { btn.disabled = false; btn.innerHTML = label; }
  }, err => {
    btn.disabled = false; btn.innerHTML = label;
    toast(err.code === 1 ? t("請允許定位權限，或改用行政區選單") : t("定位失敗，請改用行政區選單"));
  }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
}

// ===== 常用清運點（卡片＋倒數＋命名）=====
const getFavs = () => {
  const v = store.get(LS_FAVS, []);
  return Array.isArray(v) ? v.filter(f => f && [f.city, f.name, f.stopKey].every(x => typeof x === "string")) : [];
};
let favs = [];
const isFav = (s, c) => favs.some(f => f.stopKey === stopKey(s) && f.city === c);
function renderFavs() {
  favs = getFavs();
  const box = $("favs");
  if (!box) return;
  box.hidden = !favs.length;
  $("favList").innerHTML = favs.map((f, i) => `
    <div class="fav-item" data-i="${i}">
      <button type="button" class="fav-open" data-open="${i}">
        <span class="fav-name">${esc(f.label || f.name)}</span>
        <span class="fav-addr">${esc(f.label ? f.name : cityLabel(f.city) + (f.village || ""))}</span>
        <span class="fav-when"><span><span class="fav-day">　</span><span class="fav-time">--:--</span></span><span class="fav-next">${esc(t("載入中…"))}</span></span>
      </button>
      <span class="fav-acts">
        <button type="button" class="fav-act" data-rename="${i}" title="${esc(t("重新命名"))}" aria-label="${esc(t("重新命名 {name}", { name: f.label || f.name }))}">${icon("pencil")}</button>
        <button type="button" class="fav-act" data-x="${i}" title="${esc(t("移除"))}" aria-label="${esc(t("移除此常用清運點"))}">${icon("x")}</button>
      </span>
    </div>`).join("");
  for (const c of new Set(favs.map(f => f.city))) if (!loaded.has(c)) getCity(c).then(updateFavTimes, () => {});
  updateFavTimes();
}
$("favList")?.addEventListener("click", async e => {
  const btn = e.target.closest("button");
  if (!btn) return;
  const list = getFavs();
  if (btn.dataset.x !== undefined) {
    list.splice(+btn.dataset.x, 1); store.set(LS_FAVS, list); renderFavs();
    if (selStop) renderDetail();
  } else if (btn.dataset.rename !== undefined) {
    const f = list[+btn.dataset.rename];
    const name = prompt(t("幫這個地點取個名字（例如：家、公司、爸媽家）"), f.label || "");
    if (name === null) return;
    if (name.trim()) f.label = name.trim().slice(0, 20); else delete f.label;
    store.set(LS_FAVS, list); renderFavs();
  } else if (btn.dataset.open !== undefined) {
    const f = list[+btn.dataset.open];
    await loadCity(f.city, f);
  }
});
function updateFavTimes() {
  const set = (el, text) => { if (el && el.textContent !== text) el.textContent = text; };
  document.querySelectorAll("#favList .fav-item").forEach(card => {
    const f = favs[+card.dataset.i], data = f && loaded.get(f.city);
    let day = "　", time = "--:--", next = t("載入中…"), soon = false;
    if (data) {
      const s = data.stops.find(x => stopKey(x) === f.stopKey);
      if (!s) next = t("已不在最新資料中");
      else {
        const n = describeNext(s);
        time = s[2];
        if (!n) next = t("目前無收運資訊");
        else { day = dayLabel(n.t); next = n.passed ? t("已過 {m} 分・可能還在路上", { m: n.passedMin }) : shortCountdown(n.diff); soon = n.soon; }
      }
    }
    set(card.querySelector(".fav-day"), day);
    set(card.querySelector(".fav-time"), time);
    set(card.querySelector(".fav-next"), next);
    card.classList.toggle("soon", soon);
  });
}
function toggleFav() {
  const list = getFavs(), key = stopKey(selStop);
  const i = list.findIndex(f => f.stopKey === key && f.city === selCity);
  if (i >= 0) { list.splice(i, 1); toast(t("已從常用移除")); }
  else { list.push({ city: selCity, village: selStop[1], name: selStop[0], stopKey: key }); toast(t("收好了！之後打開網站，第一眼就會看到它 ⭐")); }
  store.set(LS_FAVS, list); renderFavs(); renderDetail();
}

// ===== App 內建瀏覽器（LINE／FB／IG）常擋檔案下載 =====
const UA = navigator.userAgent;
const IN_APP = /\bLine\//i.test(UA) ? "line" : /FBAN|FBAV|FB_IAB|Instagram|MicroMessenger/i.test(UA) ? "app" : "";
function externalUrl() { const u = new URL(location.href); u.searchParams.set("openExternalBrowser", "1"); return u.href; }

// ===== 提醒設定 =====
function getCalPrefs() {
  const p = store.get(LS_CAL, {});
  const lead = [5, 10, 15, 30].includes(p?.lead) ? p.lead : 10;
  const types = Array.isArray(p?.types) ? p.types.filter(x => KINDS.some(k => k.id === x)) : KINDS.map(k => k.id);
  return { lead, types };
}
const calSummary = p => {
  const names = KINDS.filter(k => p.types.includes(k.id)).map(k => k.label);
  return t("提前 {m} 分鐘・{names}", { m: p.lead, names: names.length ? names.join(t("、")) : t("未選項目") });
};

// ===== 詳細資訊 =====
const EMPTY_TRUCK = `<svg class="truck-art" viewBox="0 0 260 150" aria-hidden="true" focusable="false">
  <circle class="tk-tree" cx="44" cy="84" r="24"/><rect class="tk-trunk" x="42" y="100" width="5" height="30" rx="2"/>
  <circle class="tk-tree" cx="227" cy="94" r="17"/><rect class="tk-trunk" x="225" y="106" width="4" height="24" rx="2"/>
  <line class="road" x1="12" y1="133" x2="248" y2="133" stroke-width="3" stroke-linecap="round" stroke-dasharray="14 10"/>
  <text class="note" x="70" y="48" font-size="20">♪</text><text class="note n2" x="96" y="36" font-size="16">♫</text>
  <g class="truck">
    <rect class="tk-body" x="72" y="58" width="96" height="58" rx="10"/><rect class="tk-stripe" x="72" y="95" width="96" height="7"/>
    <circle class="tk-face" cx="105" cy="75" r="3.3"/><circle class="tk-face" cx="131" cy="75" r="3.3"/>
    <path class="tk-smile" d="M110 83 q8 7 16 0" stroke-width="3" fill="none" stroke-linecap="round"/>
    <circle class="tk-cheek" cx="98" cy="84" r="4"/><circle class="tk-cheek" cx="138" cy="84" r="4"/>
    <path class="tk-cab" d="M168 72 h24 q6 0 9 5 l13 18 v21 h-46 z"/><path class="tk-win" d="M174 78 h17 q3 0 5 3 l9 13 h-31 z"/>
    <rect class="tk-stripe" x="207" y="104" width="8" height="5" rx="2"/>
    <g class="wheel"><circle class="tk-tire" cx="100" cy="119" r="13"/><circle class="tk-hub" cx="100" cy="119" r="5"/><rect class="tk-hub" x="99" y="108" width="2" height="5"/></g>
    <g class="wheel"><circle class="tk-tire" cx="190" cy="119" r="13"/><circle class="tk-hub" cx="190" cy="119" r="5"/><rect class="tk-hub" x="189" y="108" width="2" height="5"/></g>
  </g></svg>`;
function emptyState() {
  $("detail").innerHTML = `<div class="card result-empty">
    <div class="bubble" data-greeting>${esc(greeting())}</div>
    ${EMPTY_TRUCK}
    <h2>${esc(t("選一個清運點，馬上開始倒數"))}</h2>
    <p>${esc(t("從左邊選行政區與里別、輸入路名，或按「找我附近的清運點」用 GPS 自動找。"))}</p>
  </div>`;
}

function selectStop(s, c, scroll = true) {
  selStop = s; selCity = c;
  store.set(LS_LAST, { city: c, village: s[1], stopKey: stopKey(s) });
  history.replaceState(null, "", location.pathname + location.search + "#" + encodeURIComponent(`${c}~${s[1]}~${stopKey(s)}`));
  renderDetail();
  if (scroll && matchMedia("(max-width: 860px)").matches) $("detail").scrollIntoView({ behavior: "smooth", block: "start" });
}
async function pick(s, c) {
  if (c !== city) await loadCity(c, {}, false);
  selectStop(s, c); markSel();
}

function renderDetail() {
  const s = selStop, c = selCity;
  if (!s) return;
  const data = loaded.get(c);
  const siblings = (data && data.byAddr.get(s[0])) || [s];
  const prefs = getCalPrefs(), fav = isFav(s, c), alarm = hasAlarm(s, c);
  const inApp = IN_APP === "line"
    ? icon("alert") + t("LINE 內建瀏覽器可能無法下載日曆檔。<a href=\"{url}\">改用手機瀏覽器開啟 ↗</a>，或使用 Google 日曆按鈕。", { url: esc(externalUrl()) })
    : IN_APP === "app" ? icon("alert") + esc(t("App 內建瀏覽器可能無法下載日曆檔。請點右上角「⋯」選「在瀏覽器中開啟」，或使用 Google 日曆按鈕。")) : "";
  const wd = tpeNow().getUTCDay();
  $("detail").innerHTML = `<article class="card result" aria-live="off">
    <div class="result-head">
      <div><h2>${icon("pin")}${esc(s[0])}</h2><div class="meta">${esc(cityLabel(c))}${esc(s[1])}・${esc(s[8])}</div></div>
      <span class="badge">${esc(t("表定 {time}", { time: s[2] }))}</span>
    </div>
    ${siblings.length > 1 ? `<div class="slots" role="group" aria-label="${esc(t("此地點的收運時段"))}"><span>${esc(t("這裡共有 {n} 班：", { n: siblings.length }))}</span>${siblings.map((x, i) =>
      `<button type="button" class="slot${x === s ? " sel" : ""}" data-slot="${i}" aria-pressed="${x === s}">${esc(x[2])}<small>${esc(x[8])}</small></button>`).join("")}</div>` : ""}
    <div class="countdown">
      <div class="lbl">${esc(t("距下次表定收運"))}</div>
      <div class="big"></div>
      <div class="when"></div>
    </div>
    <p class="cheer"></p>
    <div class="today-box"></div>
    <div class="kinds">${KINDS.map(k => `<div class="kind ${k.id}"><div class="k">${icon(k.icon)}${esc(k.label)}</div><div class="w" data-w="${k.id}"></div><div class="c" data-c="${k.id}"></div></div>`).join("")}</div>
    <div class="week" role="table" aria-label="${esc(t("每週收運時刻表"))}">
      <div class="h" role="columnheader"></div>${WD.map((w, i) => `<div class="h${i === wd ? " today" : ""}" role="columnheader">${esc(w)}</div>`).join("")}
      ${KINDS.map(k => `<div class="lb" role="rowheader">${icon(k.icon)}${esc(k.label)}</div>` +
        WD.map((w, i) => s[k.fi][i] === "1" ? `<div class="on ${k.id}" aria-label="${esc(t("週{wd}有收", { wd: w }))}">✓</div>` : `<div class="off" aria-label="${esc(t("週{wd}不收", { wd: w }))}">·</div>`).join("")).join("")}
    </div>
    <div class="actions">
      <button type="button" class="btn btn-primary" data-act="ics">${icon("calendar")}${esc(t("加入日曆（每週提醒）"))}</button>
      <span class="gcal" id="gcal"></span>
      <button type="button" class="btn btn-ghost${fav ? " on" : ""}" data-act="fav">${fav ? icon("star-fill") + esc(t("移除常用")) : icon("star") + esc(t("加入常用"))}</button>
      <button type="button" class="btn btn-ghost" data-act="map">${icon("nav")}${esc(t("導航"))}</button>
      <button type="button" class="btn btn-ghost" data-act="share">${icon("share")}${esc(t("分享"))}</button>
      <button type="button" class="btn btn-ghost${alarm ? " on" : ""}" data-act="alarm" aria-pressed="${alarm}">${alarm ? icon("bell-off") + esc(t("取消本頁提醒")) : icon("bell") + esc(t("開著本頁時提醒"))}</button>
    </div>
    <details class="cal-opts">
      <summary>${icon("sliders")}${esc(t("提醒設定："))}<span id="calSummary">${esc(calSummary(prefs))}</span></summary>
      <div class="opt-row"><label>${esc(t("提前"))} <select id="calLead">${[5, 10, 15, 30].map(m => `<option value="${m}"${m === prefs.lead ? " selected" : ""}>${m}</option>`).join("")}</select> ${esc(t("分鐘提醒"))}</label></div>
      <div class="opt-row" role="group" aria-label="${esc(t("要提醒的項目"))}">${KINDS.map(k => `<label><input type="checkbox" data-type="${k.id}"${prefs.types.includes(k.id) ? " checked" : ""}> ${icon(k.icon, "ty-" + k.id)}${esc(k.label)}</label>`).join("")}</div>
      <p>${esc(t("設定會套用到「加入日曆」下載的檔案。Google 日曆按鈕會使用你帳號的預設通知時間。"))}</p>
    </details>
    ${inApp ? `<p class="inapp">${inApp}</p>` : ""}
    <p class="fine">${esc(t("非車輛即時位置，倒數依表定時間計算，表定過後 15 分鐘內仍顯示「可能還在路上」。表定時間僅供參考，實際以現場為準。"))}</p>
  </article>`;
  $("detail").querySelectorAll("[data-slot]").forEach(el => { el.onclick = () => { selectStop(siblings[+el.dataset.slot], c, false); markSel(); }; });
  const onPrefs = () => {
    const p = { lead: +$("calLead").value, types: [...$("detail").querySelectorAll("[data-type]")].filter(x => x.checked).map(x => x.dataset.type) };
    store.set(LS_CAL, p);
    $("calSummary").textContent = calSummary(p);
    renderGcal();
  };
  $("calLead").onchange = onPrefs;
  $("detail").querySelectorAll("[data-type]").forEach(x => { x.onchange = onPrefs; });
  renderGcal();
  updateDetail();
}
const BASE_TITLE = document.title;
function updateDetail() {
  const s = selStop, box = $("detail").querySelector(".result");
  if (!s || !box) return;
  const n = describeNext(s);
  const set = (sel, text, html = false) => { const el = box.querySelector(sel); if (!el) return; if (html ? el.innerHTML !== text : el.textContent !== text) html ? (el.innerHTML = text) : (el.textContent = text); };
  set(".big", !n ? "—" : n.passed ? esc(t("表定已過 {m} 分鐘", { m: n.passedMin })) : bigCountdown(n.diff), true);
  set(".when", !n ? t("此清運點目前無收運資訊") : n.passed ? t("車可能還在路上，留意垃圾車音樂。") : n.soon ? t("快到了！現在可以準備出門。") : `${dayLabel(n.t)} ${s[2]}`);
  set(".cheer", cheerFor(s, n));
  box.querySelector(".countdown").classList.toggle("soon", !!n && n.soon);
  const badge = box.querySelector(".badge");
  const live = !!n && (n.passed || n.soon);
  badge.classList.toggle("live", live);
  set(".badge", live ? (n.passed ? t("可能還在路上") : t("垃圾車快到了")) : t("表定 {time}", { time: s[2] }));
  const title = !n ? BASE_TITLE : `${n.passed ? t("可能還在路上") : shortCountdown(n.diff)}・${s[2]}｜${t("新北倒垃圾")}`;
  if (document.title !== title) document.title = title;
  for (const k of KINDS) {
    const tt = nextOccur(s, k.fi, GRACE_MS);
    set(`[data-w="${k.id}"]`, tt ? `${tt.getUTCMonth() + 1}/${tt.getUTCDate()} ${t("週{wd}", { wd: WD[tt.getUTCDay()] })}` : "—");
    set(`[data-c="${k.id}"]`, !tt ? t("不收") : tt - tpeNow() <= 0 ? t("可能還在路上") : shortCountdown(tt - tpeNow()));
  }
  let today = esc(t("此清運點目前無收運資訊"));
  if (n) {
    const w = n.t.getUTCDay(), vars = { day: dayLabel(n.t), time: s[2] };
    const chips = KINDS.filter(k => s[k.fi][w] === "1").map(k => `<span class="chip ${k.id}">${icon(k.icon)}${esc(k.long)}</span>`).join("");
    today = `<b>${esc(n.passed ? t("{day} {time} 這班可能還在路上，可以丟", vars) : t("{day} {time} 可以丟", vars))}</b><div class="chips">${chips}</div>`;
  }
  const tb = box.querySelector(".today-box");
  if (tb.dataset.html !== today) { tb.innerHTML = today; tb.dataset.html = today; }
  const wd = tpeNow().getUTCDay();
  box.querySelectorAll(".week .h").forEach((h, i) => h.classList.toggle("today", i - 1 === wd));
}
$("detail").addEventListener("click", e => {
  const a = e.target.closest("[data-act]")?.dataset.act;
  if (a === "ics") downloadICS();
  else if (a === "fav") toggleFav();
  else if (a === "map") window.open(`https://www.google.com/maps/dir/?api=1&destination=${selStop[4]},${selStop[3]}&travelmode=walking`, "_blank", "noopener");
  else if (a === "share") shareStop();
  else if (a === "alarm") toggleAlarm();
});

async function shareStop() {
  const url = location.href.replace(/[?&]openExternalBrowser=1/, "");
  const title = t("🚛 {addr} 的垃圾車時間表（新北倒垃圾・sectools.tw）", { addr: selStop[0] });
  if (navigator.share) { try { await navigator.share({ title, text: title, url }); } catch {} }
  else copy(url);
}

// ===== .ics（每週重複＋可調提醒）=====
const icsDate = d => `${d.getUTCFullYear()}${p2(d.getUTCMonth() + 1)}${p2(d.getUTCDate())}T${p2(d.getUTCHours())}${p2(d.getUTCMinutes())}00`;
const icsText = v => String(v).replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
function foldICS(line) {
  let out = "", width = 0;
  for (const ch of line) {
    const bytes = new TextEncoder().encode(ch).length;
    if (width + bytes > 75) { out += "\r\n "; width = 1; }
    out += ch; width += bytes;
  }
  return out;
}
const byDay = flags => [...flags].map((f, i) => f === "1" ? ICS_DAY[i] : null).filter(Boolean).join(",");
function makeEvent(s, c, k, lead) {
  const start = nextOccur(s, k.fi);
  if (!start) return "";
  const end = new Date(start.getTime() + 10 * 60000);
  return [
    "BEGIN:VEVENT",
    `UID:${encodeURIComponent(c + stopKey(s)).replace(/%/g, "").slice(0, 60)}-${k.fi}@ntpc-trash-countdown.sectools.tw`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "")}`,
    `DTSTART;TZID=Asia/Taipei:${icsDate(start)}`,
    `DTEND;TZID=Asia/Taipei:${icsDate(end)}`,
    `RRULE:FREQ=WEEKLY;BYDAY=${byDay(s[k.fi])}`,
    `SUMMARY:${icsText(t("{emoji} {label}車來了－{addr}", { emoji: k.emoji, label: k.label, addr: s[0] }))}`,
    `LOCATION:${icsText(c + s[1] + " " + s[0])}`,
    `DESCRIPTION:${icsText(t("表定時間 {time}（{route}）", { time: s[2], route: s[8] }))}\\n${icsText(t("由新北倒垃圾產生"))}：${SITE}`,
    "BEGIN:VALARM", `TRIGGER:-PT${lead}M`, "ACTION:DISPLAY",
    `DESCRIPTION:${icsText(t("{emoji} {label}車 {m} 分鐘後到 {addr}", { emoji: k.emoji, label: k.label, m: lead, addr: s[0] }))}`,
    "END:VALARM", "END:VEVENT"
  ].join("\r\n");
}
function downloadICS() {
  const s = selStop, c = selCity, prefs = getCalPrefs();
  const events = KINDS.filter(k => prefs.types.includes(k.id)).map(k => makeEvent(s, c, k, prefs.lead)).filter(Boolean);
  if (!events.length) { toast(prefs.types.length ? t("此清運點目前無收運資訊") : t("請先在「提醒設定」勾選至少一個項目。")); return; }
  const ics = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//sectools.tw//ntpc-trash-countdown//TW", "CALSCALE:GREGORIAN",
    "BEGIN:VTIMEZONE", "TZID:Asia/Taipei", "BEGIN:STANDARD", "DTSTART:19700101T000000",
    "TZOFFSETFROM:+0800", "TZOFFSETTO:+0800", "TZNAME:CST", "END:STANDARD", "END:VTIMEZONE",
    ...events, "END:VCALENDAR"
  ].join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([ics.split("\r\n").map(foldICS).join("\r\n") + "\r\n"], { type: "text/calendar;charset=utf-8" }));
  a.download = `${t("垃圾車提醒")}-${s[0]}.ics`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast(t("日曆檔下載好了！匯入後，這件事就可以放心交給手機記 📅"), 5000);
}
// Google 日曆：收運日相同的項目合併成一個事件
function renderGcal() {
  const box = $("gcal");
  if (!box) return;
  const s = selStop, c = selCity, prefs = getCalPrefs(), groups = new Map();
  for (const k of KINDS.filter(k => prefs.types.includes(k.id))) {
    if (!s[k.fi].includes("1")) continue;
    if (!groups.has(s[k.fi])) groups.set(s[k.fi], []);
    groups.get(s[k.fi]).push(k);
  }
  box.innerHTML = [...groups].map(([flags, ks]) => {
    const start = nextOccur(s, ks[0].fi), end = new Date(start.getTime() + 10 * 60000);
    const title = ks.length === 1 ? t("{emoji} {label}車來了－{addr}", { emoji: ks[0].emoji, label: ks[0].label, addr: s[0] })
      : t("🚛 垃圾車來了（{labels}）－{addr}", { labels: ks.map(k => k.label).join("・"), addr: s[0] });
    const params = new URLSearchParams({
      action: "TEMPLATE", text: title, dates: `${icsDate(start)}/${icsDate(end)}`, ctz: "Asia/Taipei",
      recur: `RRULE:FREQ=WEEKLY;BYDAY=${byDay(flags)}`, location: `${c}${s[1]} ${s[0]}`,
      details: `${t("表定時間 {time}（{route}）", { time: s[2], route: s[8] })}\n${SITE}`
    });
    const label = ks.length === 1 && groups.size > 1 ? t("（{label}）", { label: ks[0].label }) : "";
    return `<a class="btn btn-ghost" href="https://calendar.google.com/calendar/render?${esc(params.toString())}" target="_blank" rel="noopener">${icon("gcal")}${esc(t("加到 Google 日曆"))}${esc(label)}</a>`;
  }).join("");
}

// ===== 開著本頁時提醒（通知＋震動＋提示音）=====
let audioCtx = null;
const getAlarm = () => { const a = store.get(LS_ALARM, null); return a && typeof a.city === "string" && typeof a.stopKey === "string" ? a : null; };
const hasAlarm = (s, c) => { const a = getAlarm(); return !!a && a.city === c && a.stopKey === stopKey(s); };
async function toggleAlarm() {
  if (hasAlarm(selStop, selCity)) { store.del(LS_ALARM); toast(t("已取消本頁提醒")); }
  else {
    try { audioCtx ||= new (window.AudioContext || window.webkitAudioContext)(); } catch {}
    if ("Notification" in window && Notification.permission === "default") { try { await Notification.requestPermission(); } catch {} }
    store.set(LS_ALARM, { city: selCity, stopKey: stopKey(selStop) });
    toast(t("好的！垃圾車表定到達前 {m} 分鐘會提醒你。請保持本頁開啟；手機鎖定時可能延遲，建議同時加入日曆。", { m: getCalPrefs().lead }), 8000);
  }
  renderDetail();
}
function checkAlarm() {
  const a = getAlarm();
  if (!a) return;
  const data = loaded.get(a.city);
  if (!data) { if (cityNames.includes(a.city)) getCity(a.city).catch(() => {}); return; }
  const s = data.stops.find(x => stopKey(x) === a.stopKey);
  const n = s && describeNext(s);
  if (!n || a.firedFor === n.t.getTime() || n.diff > getCalPrefs().lead * 60000) return;
  store.set(LS_ALARM, { ...a, firedFor: n.t.getTime() });
  if (!n.passed) fireAlarm(s, n);
}
function fireAlarm(s, n) {
  const message = t("🚛 垃圾車約 {m} 分鐘後到 {addr}（表定 {time}），慢慢來，辛苦了！", { m: Math.max(1, Math.ceil(n.diff / 60000)), addr: s[0], time: s[2] });
  toast(message, 0);
  try { navigator.vibrate?.([300, 150, 300, 150, 300]); } catch {}
  try {
    if (audioCtx) {
      audioCtx.resume?.();
      [0, 0.35, 0.7].forEach(o => {
        const osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
        osc.frequency.value = 880; gain.gain.value = 0.15;
        osc.connect(gain).connect(audioCtx.destination);
        osc.start(audioCtx.currentTime + o); osc.stop(audioCtx.currentTime + o + 0.2);
      });
    }
  } catch {}
  if ("Notification" in window && Notification.permission === "granted") {
    try { new Notification(t("新北倒垃圾"), { body: message, icon: "/assets/icon-192.png", tag: "ntpc-trash-alarm" }); } catch {}
  }
}

// ===== 離線提示 =====
function syncOnline() {
  let bar = $("offline");
  if (!bar) {
    bar = document.createElement("div"); bar.id = "offline"; bar.className = "offline"; bar.setAttribute("role", "status");
    bar.innerHTML = icon("offline") + esc(t("目前離線：顯示上次載入的資料，倒數仍依表定時間計算。"));
    $("tool").prepend(bar);
  }
  bar.hidden = navigator.onLine !== false;
}
addEventListener("online", syncOnline);
addEventListener("offline", syncOnline);
syncOnline();

// 每秒更新倒數（只改文字不重建，避免鍵盤焦點跳走）
setInterval(() => { updateDetail(); updateFavTimes(); checkAlarm(); updateGreeting(); }, 1000);

init().catch(e => {
  $("stops").innerHTML = `<div class="hint">${esc(t("資料載入失敗，請檢查網路。"))}（${esc(e.message)}）</div>`;
});
})();
