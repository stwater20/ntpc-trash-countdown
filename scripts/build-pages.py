#!/usr/bin/env python3
"""由 data/*.json 產生各行政區、各里的靜態查詢頁、今天有垃圾車嗎、en/vi/id 語系頁與 sitemap.xml（只用標準函式庫）。

讓搜尋引擎直接索引「新北市板橋區九如里垃圾車時間」這類長尾關鍵字；
每個清運點連回首頁的可分享網址（#行政區~里~stopKey），開啟即顯示倒數、路線順序與日曆。

用法：python3 scripts/build-pages.py
"""
import json
import re
import shutil
from collections import Counter
from html import escape
from pathlib import Path
from urllib.parse import quote

ROOT = Path(__file__).resolve().parent.parent
SITE = "https://ntpc-trash-countdown.sectools.tw/"
NAME = "新北倒垃圾"
DISTRICT_DIR = re.compile(r"^[一-鿿]+區$")
DATASET = "https://data.ntpc.gov.tw/datasets/edc3ad26-8ae7-4916-a00b-bc6048d19bf8"
DATASET_NAME = "新北市資料開放平臺「新北市垃圾車路線」"
NOTICE = "https://crd-rubbish.epd.ntpc.gov.tw/dispPageBox/Ntpcepd/NtpIndex.aspx?ddsPageID=EPDNEWS"
TPE = "https://tpe-trash-countdown.sectools.tw/?utm_source=ntpc-trash&utm_medium=referral&utm_campaign=crosslink"
ADSENSE = '<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-1946121873919285" crossorigin="anonymous"></script>'
TODAY_DIR = "今天有垃圾車嗎"
ROMAN = {"板橋區": "Banqiao", "新莊區": "Xinzhuang", "土城區": "Tucheng", "永和區": "Yonghe", "新店區": "Xindian", "中和區": "Zhonghe",
         "樹林區": "Shulin", "三重區": "Sanchong", "淡水區": "Tamsui", "五股區": "Wugu", "泰山區": "Taishan", "蘆洲區": "Luzhou",
         "汐止區": "Xizhi", "林口區": "Linkou", "三峽區": "Sanxia", "瑞芳區": "Ruifang", "金山區": "Jinshan", "萬里區": "Wanli",
         "鶯歌區": "Yingge", "八里區": "Bali", "深坑區": "Shenkeng", "石碇區": "Shiding", "坪林區": "Pinglin", "三芝區": "Sanzhi",
         "雙溪區": "Shuangxi", "貢寮區": "Gongliao", "烏來區": "Wulai", "石門區": "Shimen", "平溪區": "Pingxi"}
WD = "日一二三四五六"
WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0]
_ICONS = {
    "truck": '<path d="M2.5 6.5h11v10h-11zM13.5 9.5h4.2l3.3 3.8v3.2h-7.5"/><circle cx="7" cy="17.5" r="2"/><circle cx="17" cy="17.5" r="2"/>',
    "calendar": '<rect x="3" y="4.5" width="18" height="16" rx="2.5"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/>',
    "recycle": '<path d="M19.5 12a7.5 7.5 0 0 1-13.4 4.6M4.5 12a7.5 7.5 0 0 1 13.4-4.6"/><path d="M18.4 3.5v4.3h-4.3M5.6 20.5v-4.3h4.3"/>',
    "leaf": '<path d="M5 19.5C5 11 10 5 20 4.5c0 10-6 15-14 15"/><path d="M5 19.5c3-4.5 6.5-7.5 10.5-9.5"/>',
}


def icon(name):
    return f'<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" focusable="false">{_ICONS[name]}</svg>'


def esc(value):
    return escape(str(value), quote=True)


def app_hash(city, stop):
    # 與 index.html 的 stopKey / history.replaceState 格式一致
    key = f"{stop[0]}|{stop[2]}|{stop[8]}"
    return "#" + quote(f"{city}~{stop[1]}~{key}", safe="")


def page(title, description, canonical, depth, body, ld, attrs="", robots="index,follow,max-image-preview:large"):
    up = "../" * depth
    return f"""<!DOCTYPE html>
<html lang="zh-Hant-TW">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>{esc(title)}</title>
<meta name="description" content="{esc(description)}">
<meta name="robots" content="{robots}">
<link rel="canonical" href="{esc(canonical)}">
<meta name="theme-color" content="#1b6a70">
<meta property="og:type" content="website">
<meta property="og:url" content="{esc(canonical)}">
<meta property="og:title" content="{esc(title)}">
<meta property="og:description" content="{esc(description)}">
<meta property="og:image" content="{SITE}assets/og-image.png">
<meta property="og:locale" content="zh_TW">
<meta property="og:site_name" content="{NAME}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="{up}assets/icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="{up}assets/apple-touch-icon.png">
<link rel="manifest" href="{up}manifest.webmanifest">
<link rel="stylesheet" href="{up}assets/page.css">
{ADSENSE}
<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script>
<script src="{up}assets/page.js" defer></script>
</head>
<body>
<main class="wrap"{attrs}>
<nav class="top" aria-label="網站導覽"><a href="{up or './'}"><img class="mark" src="{up}assets/icon.svg" alt="" width="30" height="30"> {NAME}<small>新北垃圾車時間查詢</small></a></nav>
{body}
<footer>資料來源：<a href="{DATASET}" rel="noopener">{DATASET_NAME}</a>（新北市政府環境保護局），每月自動更新。表定時間僅供參考，實際以現場為準；颱風、節慶停收請看<a href="{NOTICE}" rel="noopener">環保局公告</a>。<br>由 <a href="https://sectools.tw/tools">sectools.tw</a> 製作的生活小工具・姊妹站：<a href="{TPE}">台北倒垃圾</a>・<a href="{up}privacy.html">隱私權政策</a></footer>
</main>
</body>
</html>
"""


RULES = f"""<div class="rules">
<div><b>{icon("calendar")}收運日依清運點而定</b>新北多數清運點週三、週日停收，也有只收週一、四或週二、五、六的路線，請看下表每個清運點的收運日。</div>
<div><b>{icon("recycle")}資源回收</b>大多與垃圾車同時段、同一天收運，少數清運點不收回收；收運日不同時會另外標示。</div>
<div><b>{icon("leaf")}廚餘</b>隨垃圾車收運，生廚餘、熟廚餘分開投入。</div>
</div>"""


def breadcrumbs(items):
    return {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        "itemListElement": [
            {"@type": "ListItem", "position": i + 1, "name": name, "item": url}
            for i, (name, url) in enumerate(items)
        ],
    }


def days(flags):
    d = [WD[i] for i in WEEK_ORDER if flags[i] == "1"]
    return "週" + "".join(d) if d else "不收"


def days_cell(s):
    text = esc(days(s[5]))
    if s[6] != s[5]:
        text += f'<small>回收：{esc(days(s[6]))}</small>'
    return text


def stop_rows(city, stops, depth):
    up = "../" * depth
    rows = []
    for s in sorted(stops, key=lambda s: (s[2], s[0])):
        rows.append(
            f'<tr data-g="{s[5]}"><td class="t">{esc(s[2])}</td><td>{esc(s[0])}<span class="m">{esc(s[8])}</span></td>'
            f'<td class="d">{days_cell(s)}</td>'
            f'<td><a href="{up}{app_hash(city, s)}">倒數＋日曆 →</a></td></tr>'
        )
    return (
        '<table class="stops"><thead><tr><th>抵達</th><th>清運點／路線</th><th>收運日</th><th>提醒</th></tr></thead><tbody>'
        + "".join(rows)
        + "</tbody></table>"
    )


def week_counts(stops):
    """每個星期幾有幾個清運點收垃圾（給 page.js 算今天、明天狀態）。"""
    return ",".join(str(sum(1 for s in stops if s[5][d] == "1")) for d in range(7))


def page_attrs(stops):
    first, last = time_range(stops)
    return f' data-week="{week_counts(stops)}" data-total="{len(stops)}" data-first="{esc(first)}" data-last="{esc(last)}"'


TODAY = '<p id="today" class="today" role="status" hidden></p>'


def filter_box(placeholder):
    return (
        f'<input type="search" id="filter" class="filter" placeholder="{esc(placeholder)}" aria-label="{esc(placeholder)}" hidden>'
        '<p id="filterEmpty" class="lead" hidden>沒有符合的項目，試試只輸入路名。</p>'
    )


def source_line(updated):
    return (
        f'<p class="source">資料來源：<a href="{DATASET}" rel="noopener">{DATASET_NAME}</a>'
        f'（新北市政府環境保護局提供）・資料更新：{esc(updated)}・本站每月自動同步</p>'
    )


def webpage_ld(name, url, updated):
    return {"@context": "https://schema.org", "@type": "WebPage", "name": name, "url": url,
            "inLanguage": "zh-Hant-TW", "dateModified": updated, "isBasedOn": DATASET}


def time_range(stops):
    times = sorted(s[2] for s in stops)
    return times[0], times[-1]


def common_days(stops):
    """最常見的垃圾收運日（給描述用）。"""
    flags, n = Counter(s[5] for s in stops).most_common(1)[0]
    return days(flags), n / len(stops)


def rest_text(stops):
    top, share = common_days(stops)
    off = [WD[i] for i in WEEK_ORDER if WD[i] not in top[1:]]
    if top == "不收":
        return "收運日依清運點而定"
    if share > 0.9:
        return f"每{top}收運" + (f"，週{'、'.join(off)}停收" if off else "")
    return f"多數清運點每{top}收運，部分路線收運日不同"


def write(rel, html):
    p = ROOT / rel
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(html, "utf-8")


def main():
    index = json.loads((ROOT / "data/index.json").read_text("utf-8"))
    updated = index["updated"]

    # 先清掉舊的產生頁（只刪「XX區」資料夾），避免里別異動後留下過期頁面
    for child in ROOT.iterdir():
        if child.is_dir() and DISTRICT_DIR.match(child.name):
            shutil.rmtree(child)

    urls, geo, all_stops, per_city = [SITE], [], [], []
    for c in index["cities"]:
        city = c["name"]
        stops = json.loads((ROOT / f"data/{city}.json").read_text("utf-8"))["stops"]
        all_stops.extend(stops)
        per_city.append((city, stops))
        geo.append({"name": city, "lon": round(sum(s[3] for s in stops) / len(stops), 5),
                    "lat": round(sum(s[4] for s in stops) / len(stops), 5)})
        villages = {}
        for s in stops:
            villages.setdefault(s[1] or "其他", []).append(s)
        city_url = f"{SITE}{quote(city)}/"
        urls.append(city_url)
        names = sorted(villages)

        # ---- 各里頁 ----
        for v in names:
            vstops = villages[v]
            first, last = time_range(vstops)
            v_url = f"{city_url}{quote(v)}/"
            urls.append(v_url)
            lines = sorted({s[8] for s in vstops})
            title = f"新北市{city}{v}垃圾車時間表｜{len(vstops)} 個清運點幾點到？｜{NAME}"
            desc = (
                f"新北垃圾車時間：新北市{city}{v}共 {len(vstops)} 個清運點，表定 {first}～{last} 抵達，{rest_text(vstops)}。"
                f"點選清運點即可看下一班倒數、路線停靠順序，一鍵加入手機日曆提醒。"
            )
            others = [o for o in names if o != v]
            body = f"""<p class="crumb"><a href="../../">新北市</a> › <a href="../">{esc(city)}</a> › {esc(v)}</p>
<h1>新北市{esc(city)}{esc(v)}垃圾車時間</h1>
<p class="lead">共 {len(vstops)} 個清運點、{len(lines)} 條路線，表定 {esc(first)}～{esc(last)} 抵達，{esc(rest_text(vstops))}。點「倒數＋日曆」可看下一班倒數、整條路線的停靠順序，並加入每週提醒。資料更新：{esc(updated)}</p>
{TODAY}
<a class="cta" href="../../#{quote(f'{city}~{v}', safe='')}">{icon("truck")}開啟即時倒數</a>
{RULES}
<h2>{esc(v)}清運點與抵達時間</h2>
{filter_box("篩選路名、地標，例如：公園、二段")}
{stop_rows(city, vstops, 2)}
{source_line(updated)}
<h2>{esc(city)}其他里</h2>
<div class="links">{"".join(f'<a href="../{quote(o)}/">{esc(o)}</a>' for o in others)}</div>"""
            ld = [breadcrumbs([("新北垃圾車時間查詢", SITE), (city, city_url), (v, v_url)]), webpage_ld(title, v_url, updated)]
            write(f"{city}/{v}/index.html", page(title, desc, v_url, 2, body, ld, page_attrs(vstops)))

        # ---- 行政區頁 ----
        first, last = time_range(stops)
        title = f"新北市{city}垃圾車時間查詢｜{len(names)} 個里、{len(stops):,} 個清運點｜{NAME}"
        desc = (
            f"新北市{city}垃圾車幾點到？{len(names)} 個里、{len(stops):,} 個清運點的表定抵達時間（{first}～{last}）與收運日，"
            f"下一班倒數、GPS 找最近清運點、路線停靠順序，一鍵加入手機日曆提醒。"
        )
        body = f"""<p class="crumb"><a href="../">新北市</a> › {esc(city)}</p>
<h1>新北市{esc(city)}垃圾車時間查詢</h1>
<p class="lead">{len(names)} 個里、{len(stops):,} 個清運點，表定 {esc(first)}～{esc(last)} 收運，{esc(rest_text(stops))}。選你家的里，看每個清運點幾點到、哪幾天收。資料更新：{esc(updated)}</p>
{TODAY}
<a class="cta" href="../#{quote(city, safe='')}">{icon("truck")}開啟即時倒數與定位</a>
{RULES}
<h2>選擇里別</h2>
{filter_box("篩選里名")}
<div class="links" id="villages">{"".join(f'<a href="{quote(v)}/">{esc(v)}<span>{len(villages[v])} 點</span></a>' for v in names)}</div>
{source_line(updated)}
<h2>其他行政區</h2>
<div class="links">{"".join(f'<a href="../{quote(o["name"])}/">{esc(o["name"])}</a>' for o in index["cities"] if o["name"] != city)}</div>"""
        faq = {
            "@context": "https://schema.org",
            "@type": "FAQPage",
            "mainEntity": [
                {"@type": "Question", "name": f"新北市{city}垃圾車幾點來？",
                 "acceptedAnswer": {"@type": "Answer", "text": f"{city}共 {len(stops):,} 個清運點，表定抵達時間介於 {first} 到 {last}，各清運點時間不同，可在本頁選里查詢。"}},
                {"@type": "Question", "name": f"{city}垃圾車哪幾天停收？",
                 "acceptedAnswer": {"@type": "Answer", "text": f"{rest_text(stops)}。每個清運點收垃圾、資源回收、廚餘的星期可在各里頁面查看。"}},
            ],
        }
        ld = [breadcrumbs([("新北垃圾車時間查詢", SITE), (city, city_url)]), faq, webpage_ld(title, city_url, updated)]
        write(f"{city}/index.html", page(title, desc, city_url, 1, body, ld, page_attrs(stops)))

    urls.append(build_today(per_city, all_stops, updated))
    urls.extend(build_lang_pages())
    urls.append(build_static(index))

    (ROOT / "data/geo.json").write_text(json.dumps(geo, ensure_ascii=False, separators=(",", ":")), "utf-8")
    sitemap = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    for u in urls:
        sitemap.append(f"  <url><loc>{esc(u)}</loc><lastmod>{updated}</lastmod></url>")
    sitemap.append("</urlset>")
    (ROOT / "sitemap.xml").write_text("\n".join(sitemap) + "\n", "utf-8")
    print(f"built {len(urls) - 1} pages")


def build_today(per_city, all_stops, updated):
    """「今天有垃圾車嗎」：每天有多少清運點收運由資料算出，今天／明天的狀態由 page.js 依台灣時間顯示。"""
    first, last = time_range(all_stops)
    total = len(all_stops)
    pct = lambda n: f"{n * 100 / total:.0f}%" if n * 100 >= total or n == 0 else "不到 1%"
    rows = []
    for d in WEEK_ORDER:
        g = sum(1 for s in all_stops if s[5][d] == "1")
        r = sum(1 for s in all_stops if s[6][d] == "1")
        f = sum(1 for s in all_stops if s[7][d] == "1")
        cls = ' class="off"' if g < total * 0.5 else ""
        rows.append(f'<tr data-wd="{d}"{cls}><th>週{WD[d]}</th><td>{g:,}（{pct(g)}）</td><td>{f:,}（{pct(f)}）</td><td>{r:,}（{pct(r)}）</td></tr>')
    city_rows = "".join(
        f'<tr><td><a href="../{quote(name)}/">{esc(name)}</a></td><td>{len(stops):,}</td><td class="t">{esc(time_range(stops)[0])}～{esc(time_range(stops)[1])}</td><td class="d">{esc(rest_text(stops))}</td></tr>'
        for name, stops in sorted(per_city, key=lambda x: -len(x[1]))
    )
    url = f"{SITE}{quote(TODAY_DIR)}/"
    title = f"新北市今天有垃圾車嗎？今天、明天收運狀態與時間｜{NAME}"
    desc = (f"新北市今天有垃圾車嗎？依台灣時間自動顯示今天、明天有多少清運點收垃圾、廚餘與資源回收，"
            f"全市 29 區 {total:,} 個清運點表定 {first}～{last}，各區收運日一次看。")
    body = f"""<p class="crumb"><a href="../">新北市</a> › 今天有垃圾車嗎</p>
<h1>新北市今天有垃圾車嗎？</h1>
<p class="lead">新北市多數清運點每週一、二、四、五、六收運，週三、週日停收；但各路線收運日不同，也有只收週一、四或週二、五、六的地方。下方依台灣時間自動顯示今天和明天的狀態；全市 29 區 {total:,} 個清運點，表定 {esc(first)}～{esc(last)}。</p>
{TODAY}
<p id="tomorrow" class="today" role="status" hidden></p>
<a class="cta" href="../">{icon("truck")}查我家清運點的下一班倒數</a>
<h2>一週收運表（有收運的清運點數）</h2>
<table class="week"><thead><tr><th>星期</th><th>一般垃圾</th><th>廚餘</th><th>資源回收</th></tr></thead><tbody>{"".join(rows)}</tbody></table>
<h2>各區表定收運時間</h2>
<table><thead><tr><th>行政區</th><th>清運點</th><th>表定時間</th><th>收運日</th></tr></thead><tbody>{city_rows}</tbody></table>
<h2>颱風、連假也會收嗎？</h2>
<p class="lead">颱風、春節、國定假日等特殊情況可能調整收運，請以<a href="{NOTICE}" rel="noopener">新北市政府環境保護局公告</a>為準。本站顯示的是表定時間。</p>
{source_line(updated)}"""
    faq = {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        "mainEntity": [
            {"@type": "Question", "name": "新北市今天有垃圾車嗎？",
             "acceptedAnswer": {"@type": "Answer", "text": f"新北市多數清運點每週一、二、四、五、六收運，週三、週日停收，但各路線收運日不同；全市清運點表定 {first}～{last} 抵達。"}},
            {"@type": "Question", "name": "新北市星期三、星期日有收垃圾嗎？",
             "acceptedAnswer": {"@type": "Answer", "text": "大多數清運點週三、週日停收，少數路線週三或週日也會收運。可點選清運點查看它每週哪幾天收垃圾、資源回收與廚餘。"}},
            {"@type": "Question", "name": "颱風天或連假新北市有垃圾車嗎？",
             "acceptedAnswer": {"@type": "Answer", "text": "颱風、春節、國定假日等特殊情況可能調整收運，請以新北市政府環境保護局公告為準。"}},
        ],
    }
    ld = [breadcrumbs([("新北垃圾車時間查詢", SITE), ("今天有垃圾車嗎", url)]), faq, webpage_ld(title, url, updated)]
    write(f"{TODAY_DIR}/index.html", page(title, desc, url, 1, body, ld, page_attrs(all_stops)))
    return url


def build_static(index):
    url = f"{SITE}privacy.html"
    body = f"""<h1>隱私權政策</h1>
<p class="lead">{NAME}（以下稱「本站」）由 <a href="https://sectools.tw/">sectools.tw</a> 製作與維護。本站不需要註冊，也不收集姓名、電話等個人資料。</p>
<h2>瀏覽器本機儲存</h2><p class="lead">你選擇的清運點、收藏清單與提醒設定只存在你自己瀏覽器的 localStorage，不會傳到我們的伺服器。清除瀏覽器資料即可刪除。</p>
<h2>定位資訊</h2><p class="lead">只有在你按下「用目前位置找最近的清運點」並同意授權時，瀏覽器才會提供位置。位置只在你的裝置上用來計算最近的清運點，不會上傳或保存。</p>
<h2>日曆檔案</h2><p class="lead">「加入日曆」產生的 .ics 檔在你的瀏覽器中即時生成，不經過任何伺服器。</p>
<h2>第三方服務與廣告</h2><p class="lead">本站使用 Google AdSense 顯示廣告。Google 等第三方供應商會使用 Cookie，依據使用者先前造訪本站或其他網站的紀錄放送廣告。你可以前往 <a href="https://adssettings.google.com/" rel="noopener">Google 廣告設定</a> 停用個人化廣告。網站託管於 GitHub Pages，GitHub 可能為安全與營運目的記錄存取紀錄（如 IP 位址）。</p>
<h2>資料來源與免責聲明</h2><p class="lead">垃圾車資料來自<a href="{DATASET}" rel="noopener">{DATASET_NAME}</a>，依政府資料開放授權條款使用。本站非新北市政府官方網站，表定時間僅供參考，實際以現場及環保局公告為準。</p>
<h2>聯絡我們</h2><p class="lead">有任何問題或建議，歡迎到 <a href="https://github.com/stwater20/ntpc-trash-countdown/issues" rel="noopener">GitHub Issues</a> 回報。</p>"""
    write("privacy.html", page(f"隱私權政策｜{NAME}", f"{NAME}的隱私權政策：說明本站如何使用瀏覽器儲存、定位與第三方廣告服務。", url, 0, body,
                               [webpage_ld(f"隱私權政策｜{NAME}", url, index["updated"])], robots="index,follow"))
    # 404 頁由 GitHub Pages 套用在任何深度的網址，因此用絕對路徑
    links = "".join(f'<a href="/{quote(c["name"])}/">{esc(c["name"])}</a>' for c in index["cities"])
    nf = page(f"找不到頁面｜{NAME}", "找不到這個頁面，回到新北垃圾車時間查詢首頁。", f"{SITE}404.html", 0,
              f"""<h1>垃圾車開走了⋯⋯</h1>
<p class="lead">找不到這個頁面，可能網址打錯或資料已更新。</p>
<a class="cta" href="/">{icon("truck")}回首頁查垃圾車時間</a>
<h2>直接選行政區</h2>
<div class="links">{links}</div>""", [], robots="noindex")
    nf = nf.replace('href="assets/', 'href="/assets/').replace('src="assets/', 'src="/assets/').replace('href="manifest', 'href="/manifest').replace('<a href="./"><img', '<a href="/"><img').replace('href="privacy.html"', 'href="/privacy.html"')
    write("404.html", nf)
    return url


def build_lang_pages():
    """由 index.html 產生 /en/ /vi/ /id/：靜態文字在此翻譯（利於搜尋引擎），動態文字由內嵌字典經 t() 翻譯。"""
    i18n = json.loads((ROOT / "scripts/i18n.json").read_text("utf-8"))
    src = (ROOT / "index.html").read_text("utf-8")
    norm = lambda s: re.sub(r"\s+", " ", s).strip()
    script_at = src.index("<script>\nconst storage")
    # 每個 t("...") 都要有翻譯，缺一個就讓建置失敗
    js_keys = {json.loads('"' + k + '"') for k in re.findall(r'(?<![\w.])t\("((?:[^"\\]|\\.)*)"', src[script_at:])}
    dynamic = [m.group(0) for m in re.finditer(r'(?<![\w.])t\((?!"|zh,)[^)]{0,40}', src[script_at:])]
    if dynamic:
        raise SystemExit(f"t() must be called with a string literal so its key can be checked: {dynamic}")
    urls, problems = [], []
    for lang, meta in i18n["meta"].items():
        d = i18n["strings"][lang]
        missing = sorted(k for k in js_keys if k not in d)
        if missing:
            problems.append(f"[{lang}] missing script translations: {missing}")

        def tr(key):
            k = norm(key)
            if k not in d:
                problems.append(f"[{lang}] missing translation: {k!r}")
                return key
            return d[k]

        head, body, script = src[:src.index("<body>")], src[src.index("<body>"):script_at], src[script_at:]
        if lang == "en":
            body = body.replace("https://sectools.tw/support", "https://sectools.tw/en/support")
        url = f"{SITE}{lang}/"
        head = head.replace('<html lang="zh-Hant-TW">', f'<html lang="{meta["html_lang"]}">', 1)
        head = head.replace('<meta charset="UTF-8">', '<meta charset="UTF-8">\n<base href="../">', 1)
        head = re.sub(r"<title>.*?</title>", lambda m: f"<title>{esc(meta['title'])}</title>", head, count=1, flags=re.S)
        head = re.sub(r'<meta name="keywords"[^>]*>\n', "", head)
        # 中文 FAQ 結構化資料只留在中文頁
        head = re.sub(r'<script type="application/ld\+json">\s*\{\s*"@context": "https://schema.org",\s*"@type": "FAQPage".*?</script>\n', "", head, flags=re.S)
        for attr, value in [('name="description"', meta["description"]), ('property="og:title"', meta["title"]),
                            ('property="og:description"', meta["og_description"]), ('name="twitter:title"', meta["title"]),
                            ('name="twitter:description"', meta["og_description"]), ('property="og:locale"', meta["og_locale"]),
                            ('property="og:url"', url), ('property="og:image:alt"', meta["title"]),
                            ('property="og:site_name"', d["新北倒垃圾"]), ('name="apple-mobile-web-app-title"', d["新北倒垃圾"])]:
            head = re.sub(rf'(<meta {attr} content=")[^"]*(")', lambda m: m.group(1) + esc(value) + m.group(2), head)
        head = head.replace(f'<link rel="canonical" href="{SITE}">', f'<link rel="canonical" href="{url}">', 1)
        head = head.replace('"inLanguage": "zh-Hant-TW"', f'"inLanguage": "{meta["html_lang"]}"').replace(f'"url": "{SITE}"', f'"url": "{url}"')

        body = re.sub(r'(<(\w+)[^>]*?\sdata-i18n[^>]*>)(.*?)(</\2>)', lambda m: m.group(1) + tr(m.group(3)) + m.group(4), body, flags=re.S)
        body = re.sub(r'((?:placeholder|aria-label|title)=")([^"]*[一-鿿][^"]*)(")', lambda m: m.group(1) + esc(tr(m.group(2))) + m.group(3), body)
        body = re.sub(r'<a href="([^"/]+區)/">\1</a>', lambda m: f'<a href="{m.group(1)}/">{ROMAN.get(m.group(1), "")} {m.group(1)}</a>', body)
        body = body.replace('class="on" aria-current="page">中文', '>中文', 1)
        body = body.replace(f'href="{lang}/" lang="{lang}" hreflang="{lang}">', f'href="{lang}/" lang="{lang}" hreflang="{lang}" class="on" aria-current="page">', 1)
        # 殘留中文檢查：只允許地名、官方資料集名稱、語言切換與搜尋範例
        visible = re.sub(r"<svg.*?</svg>|<[^>]+>", " ", body, flags=re.S)
        allowed = [DATASET_NAME, "中文", "中山路", "公園", "三民路二段", "市場", "里"] + list(ROMAN)
        for word in sorted(allowed, key=len, reverse=True):
            visible = visible.replace(word, "")
        leftover = re.findall(r"[一-鿿]+", visible)
        if leftover:
            problems.append(f"[{lang}] untranslated text: {leftover[:10]}")

        dictionary = json.dumps({lang: d}, ensure_ascii=False).replace("</", "<\\/")
        script = f"<script>window.I18N_DICT={dictionary};</script>\n" + script
        write(f"{lang}/index.html", head + body + script)
        urls.append(url)
    if problems:
        raise SystemExit("\n".join(problems))
    return urls


if __name__ == "__main__":
    main()
