// 各區／各里靜態頁的小功能：今天有沒有收、下一班標示、清單篩選（固定台灣時間）
// 新北每個清運點的收運日不同：表格每列帶 data-g（日～六的收運旗標），main 帶每週各天的收運點數 data-week
(function () {
  const main = document.querySelector("main[data-week]");
  if (!main) return;
  const WD = "日一二三四五六";
  const GRACE = 15;
  const toMin = t => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
  const now = new Date(Date.now() + 8 * 3600000);
  const w = now.getUTCDay(), nowMin = now.getUTCHours() * 60 + now.getUTCMinutes();
  const week = main.dataset.week.split(",").map(Number), total = Number(main.dataset.total);
  const first = main.dataset.first, last = main.dataset.last;
  const lastMin = toMin(last);
  const dayName = d => d === 0 ? "今天" : d === 1 ? "明天" : d === 2 ? "後天" : "";

  // ---- 今天有沒有收 ----
  const status = (x, label) => {
    const n = week[x];
    if (!n) return `<b>${label}（週${WD[x]}）停收。</b>`;
    if (n === total) return `<b>${label}（週${WD[x]}）有收運</b>：全部 ${total.toLocaleString()} 個清運點都收。`;
    return `<b>${label}（週${WD[x]}）有 ${n.toLocaleString()} 個清運點收運</b>，另 ${(total - n).toLocaleString()} 個停收，請看各清運點的收運日。`;
  };
  const today = document.getElementById("today");
  if (today && week.length === 7) {
    let next = null;
    for (let d = 1; d <= 7; d++) { const x = (w + d) % 7; if (week[x]) { next = { d, x }; break; } }
    const nextText = !next ? "" : `下一次：${dayName(next.d)}（週${WD[next.x]}）。`;
    let html;
    if (week[w] && nowMin <= lastMin + GRACE) {
      html = status(w, "今天") + ` 表定 ${first}～${last}。<span class="cheer">今天也辛苦了，倒完垃圾就好好休息吧 💚</span>`;
    } else if (week[w]) {
      html = `<b>今天的收運已結束。</b>${nextText}<span class="cheer">今天的份完成了，好好休息 🌙</span>`;
    } else {
      html = `<b>今天（週${WD[w]}）停收。</b>${nextText}<span class="cheer">垃圾車休息，你也放鬆一下吧 ☕</span>`;
    }
    today.innerHTML = html;
    today.hidden = false;
  }

  // ---- 「今天有垃圾車嗎」頁：明天狀態與一週表標示今天 ----
  const tomorrow = document.getElementById("tomorrow");
  if (tomorrow && week.length === 7) {
    tomorrow.innerHTML = status((w + 1) % 7, "明天");
    tomorrow.hidden = false;
  }
  const weekRow = document.querySelector(`table.week tr[data-wd="${w}"]`);
  if (weekRow) weekRow.classList.add("now");

  // ---- 里頁：今天不收的列淡化，標示今天的下一班 ----
  const rows = [...document.querySelectorAll("table.stops tbody tr")];
  rows.forEach(tr => { if ((tr.dataset.g || "")[w] !== "1") tr.classList.add("off-today"); });
  const next = rows.find(tr => tr.dataset.g[w] === "1" && toMin(tr.querySelector("td.t").textContent) >= nowMin - GRACE);
  if (next) {
    next.classList.add("next");
    next.querySelector("td.t").insertAdjacentHTML("beforeend", '<span class="badge">下一班</span>');
  }

  // ---- 篩選（路名、地標、里名、路線；國字數字與臺/台皆可）----
  const filter = document.getElementById("filter");
  if (!filter) return;
  const CN = { "〇":0, "零":0, "一":1, "二":2, "兩":2, "三":3, "四":4, "五":5, "六":6, "七":7, "八":8, "九":9 };
  const cnNum = s => { let total = 0, cur = 0; for (const c of s) { if (c === "百") { total += (cur || 1) * 100; cur = 0; } else if (c === "十") { total += (cur || 1) * 10; cur = 0; } else cur = CN[c]; } return String(total + cur); };
  const norm = s => String(s).normalize("NFKC").toLowerCase().replace(/臺/g, "台").replace(/\s+/g, "")
    .replace(/[〇零一二兩三四五六七八九十百]+(?=[段巷弄號樓鄰])/g, cnNum);
  const items = rows.length ? rows : [...document.querySelectorAll("#villages a")];
  const keys = items.map(el => norm(el.textContent));
  const empty = document.getElementById("filterEmpty");
  filter.hidden = false;
  filter.addEventListener("input", () => {
    const terms = filter.value.split(/\s+/).map(norm).filter(Boolean);
    let shown = 0;
    items.forEach((el, i) => {
      const ok = terms.every(t => keys[i].includes(t));
      el.hidden = !ok;
      if (ok) shown++;
    });
    if (empty) empty.hidden = shown > 0;
  });
})();
