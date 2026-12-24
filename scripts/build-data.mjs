// 사용법: node scripts/build-data.mjs
// data/tools.csv, data/needs.csv, data/sets.csv 를 읽어 data/data.js 를 다시 만듭니다.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync, unlinkSync } from "node:fs";

function parseCSV(text) {
  text = text.replace(/^\uFEFF/, "");
  const rows = [];
  let row = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n") { row.push(cell.replace(/\r$/, "")); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const head = rows.shift();
  return rows.filter(r => r.some(Boolean)).map(r => Object.fromEntries(head.map((h, i) => [h.trim(), (r[i] || "").trim()])));
}
const read = f => parseCSV(readFileSync(new URL("../data/" + f, import.meta.url), "utf8"));

const tools = read("tools.csv")
  .filter(r => r["상태"] !== "종료")
  .map((r, i) => ({
    id: i + 1, name: r["서비스명"], cat: r["대분류"], feat: r["주요 기능"], when: r["이럴 때 추천"],
    target: r["추천 대상"].split(",").map(s => s.trim()).filter(Boolean),
    price: r["요금"], ko: r["한국어 지원"], level: r["난이도"], region: r["국내/해외"],
    maker: r["운영사"], url: r["URL"], added: r["등록일"], status: r["상태"]
  }));
const needs = read("needs.csv").map(r => ({ group: r["분류"], task: r["하고 싶은 일"], first: r["1순위"], alt: r["대안"], free: r["무료·국내 대안"] }));
const sets = read("sets.csv").map(r => ({ type: r["유형"], set: r["기본 세트"] }));

// AI 소식·팁 칼럼 (data/news.json). 파일이 없거나 비어 있으면 빈 배열로 둡니다.
let news = [];
try {
  const raw = JSON.parse(readFileSync(new URL("../data/news.json", import.meta.url), "utf8"));
  news = Array.isArray(raw) ? raw : (raw.articles || []);
} catch (e) {
  if (e.code !== "ENOENT") console.warn("news.json 읽기 실패:", e.message);
}
news = news
  .filter(a => a && a.id && a.title)
  .map(a => ({
    id: a.id, date: a.date || "", cat: a.cat || "AI 소식", title: a.title, summary: a.summary || "",
    minutes: a.minutes || 0, tools: a.tools || [], body: a.body || []
  }))
  .sort((a, b) => String(b.date).localeCompare(String(a.date)));

// 기준일은 한국 시간 날짜로 적습니다. (예전에는 UTC 기준이라 새벽 2~3시 실행이 전날로 찍혔습니다)
const updated = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
writeFileSync(new URL("../data/data.js", import.meta.url),
  "/* 자동 생성 파일: scripts/build-data.mjs 로 다시 만드세요. */\nwindow.AI_DATA = " + JSON.stringify({ updated, tools, needs, sets, news }, null, 1) + ";\n");

// ---------- RSS 피드(rss.xml) 생성 ----------
// 네이버 서치어드바이저와 구글 모두 rss.xml 이 있으면 콘텐츠 수집·최신화 신호가 좋아집니다.
// data/news.json 을 고치고 이 스크립트를 실행하면 rss.xml 도 함께 갱신됩니다.
const SITE = "https://bookforai.github.io/";
const FEED_TITLE = "AI 대백과사전 소식·팁";
const FEED_DESC = "AI 대백과사전이 정리한 AI 서비스 소식과 실전 활용 팁. 새 글을 이 피드로 받아 보세요.";
const xmlEsc = (s) => String(s == null ? "" : s)
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;").replace(/'/g, "&apos;");
const rfc822 = (date) => {
  const d = /^\d{4}-\d{2}-\d{2}$/.test(String(date || ""))
    ? new Date(String(date) + "T09:00:00+09:00")   // 한국 시간 오전 9시 발행으로 표기
    : new Date(updated + "T09:00:00+09:00");
  return d.toUTCString();
};
/* 칼럼 하나의 정적 주소: https://bookforai.github.io/news/{id}.html */
const newsUrl = (a) => SITE + "news/" + encodeURIComponent(a.id) + ".html";
/* 네이버 서치어드바이저 RSS 제출 안내: "각 item의 본문은 모든 내용(본문 전체)"을 담도록 권장합니다.
   페이지에 보이는 요약(lead)과 본문 블록 전체를 HTML 로 만들어 CDATA 로 넣습니다. */
const rssContentHtml = (a) => {
  const parts = [];
  if (a.summary) parts.push("<p><strong>" + xmlEsc(a.summary) + "</strong></p>");
  (a.body || []).forEach((b) => {
    if (!b) return;
    if (b.type === "h") parts.push("<h2>" + xmlEsc(b.text) + "</h2>");
    else if (b.type === "ul") parts.push("<ul>" + (b.items || []).map((x) => "<li>" + xmlEsc(x) + "</li>").join("") + "</ul>");
    else if (b.type === "tip") parts.push("<blockquote>" + xmlEsc(b.text) + "</blockquote>");
    else if (b.text) parts.push("<p>" + xmlEsc(b.text) + "</p>");
  });
  return parts.join("\n");
};
const cdata = (s) => "<![CDATA[" + String(s == null ? "" : s).replace(/]]>/g, "]]]]><![CDATA[>") + "]]>";
const feedItems = news.map((a) => {
  const url = newsUrl(a);
  return [
    "    <item>",
    "      <title>" + xmlEsc(a.title) + "</title>",
    "      <link>" + xmlEsc(url) + "</link>",
    '      <guid isPermaLink="true">' + xmlEsc(url) + "</guid>",
    "      <pubDate>" + rfc822(a.date) + "</pubDate>",
    "      <category>" + xmlEsc(a.cat) + "</category>",
    "      <description>" + cdata(rssContentHtml(a)) + "</description>",
    "    </item>"
  ].join("\n");
}).join("\n");
const rss = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
  "  <channel>",
  "    <title>" + xmlEsc(FEED_TITLE) + "</title>",
  "    <link>" + SITE + "</link>",
  "    <description>" + xmlEsc(FEED_DESC) + "</description>",
  "    <language>ko-KR</language>",
  "    <lastBuildDate>" + rfc822(news[0] && news[0].date) + "</lastBuildDate>",
  '    <atom:link href="' + SITE + 'rss.xml" rel="self" type="application/rss+xml" />',
  feedItems,
  "  </channel>",
  "</rss>",
  ""
].join("\n");
writeFileSync(new URL("../rss.xml", import.meta.url), rss);


// ---------- 칼럼 정적 페이지(news/{id}.html) 생성 ----------
// 구글·네이버가 칼럼 한 편씩 따로 색인·유입할 수 있도록 data/news.json 의 모든 글을
// https://bookforai.github.io/news/{id}.html 정적 HTML 로 만들어 둡니다.
// 글을 새로 넣거나 지우고 이 스크립트를 실행하면 페이지·sitemap.xml·rss.xml 이 함께 갱신됩니다.
const indexHtml = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const ASSET_V = (indexHtml.match(/\?v=(\d+)/) || [])[1] || "28";
const GA_ID = (indexHtml.match(/googletagmanager\.com\/gtag\/js\?id=([\w-]+)/) || [])[1] || "G-SNBJVCD7XH";
const ADS_CLIENT = (indexHtml.match(/adsbygoogle\.js\?client=([\w-]+)/) || [])[1] || "ca-pub-3098318581184970";
const NAVER_VERIFY = (indexHtml.match(/name="naver-site-verification" content="([^"]+)"/) || [])[1] || "";
const GOOGLE_VERIFY = [...indexHtml.matchAll(/name="google-site-verification" content="([^"]+)"/g)].map((m) => m[1]);

const OG_IMAGE = SITE + "assets/og-cover.png";
// HTML 본문·속성용 이스케이프(따옴표는 속성 구분자인 " 만 막습니다).
const esc = (s) => String(s == null ? "" : s)
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const dotted = (d) => String(d || "").replace(/-/g, ".");
const isoStamp = (d, hh) => (/^\d{4}-\d{2}-\d{2}$/.test(String(d || "")) ? `${d}T${hh}:00:00+09:00` : "");
const metaDesc = (a) => {
  const s = String(a.summary || "").replace(/\s+/g, " ").trim();
  return s.length <= 155 ? s : s.slice(0, 152).replace(/[\s,·—–-]+$/, "") + "…";
};
// 네이버 서치어드바이저 권장(설명 80자 이내): 문장 단위로 끊고, 넘칠 때는 어절 경계에서 자릅니다.
const NAVER_DESC_MAX = 80;
const trimEllipsis = (s, max) => {
  if (s.length <= max) return s;
  const cut = s.slice(0, max - 1);
  const sp = cut.lastIndexOf(" ");
  const body = (sp >= Math.floor(max * 0.6) ? cut.slice(0, sp) : cut).replace(/[\s,·—–-]+$/, "");
  return body + "…";
};
const naverDesc = (a) => {
  const s = String(a.summary || "").replace(/\s+/g, " ").trim();
  if (s.length <= NAVER_DESC_MAX) return s;
  // "V4.1" 같은 소수점은 문장 끝으로 보지 않습니다(마침표 뒤에 숫자가 오면 이어짐).
  const sentences = s.split(/(?<=[.!?。])\s+(?=[^0-9\s])/);
  let out = "";
  for (const sent of sentences) {
    const next = out ? out + " " + sent : sent;
    if (next.length > NAVER_DESC_MAX) break;
    out = next;
  }
  if (out.length >= 40) return out;
  return trimEllipsis(s, NAVER_DESC_MAX);
};
const toolByName = new Map(tools.map((t) => [t.name, t]));
const KO_LABEL = { "O": "한국어 지원", "△": "한국어 일부", "X": "영어 위주" };
const jsonLd = (obj) => JSON.stringify(obj).replace(/</g, "\\u003c");

function bodyHtml(a) {
  return (a.body || []).map((b) => {
    if (!b) return "";
    if (b.type === "h") return "          <h2>" + esc(b.text) + "</h2>";
    if (b.type === "ul") return "          <ul>\n" + (b.items || []).map((x) => "            <li>" + esc(x) + "</li>").join("\n") + "\n          </ul>";
    if (b.type === "tip") return '          <div class="tip">' + esc(b.text) + "</div>";
    return "          <p>" + esc(b.text) + "</p>";
  }).join("\n");
}
function toolCard(t) {
  const price = /무료/.test(t.price || "") ? "free" : "paid";
  return [
    '          <div class="card">',
    '            <div class="tool-head"><a class="tool-name" href="../#/tool/' + t.id + '" data-tool-link="' + t.id + '">' + esc(t.name) + "</a></div>",
    '            <div class="tool-cat">' + esc(t.cat) + " · " + esc(t.region) + " · 난이도 " + esc(t.level) + "</div>",
    '            <p class="tool-when">' + esc(t.when) + "</p>",
    '            <div class="tags"><span class="tag ' + price + '">' + esc(t.price) + '</span><span class="tag">' + esc(KO_LABEL[t.ko] || t.ko || "—") + "</span></div>",
    '            <a class="promo-more" href="' + esc(t.url) + '" target="_blank" rel="noopener nofollow" data-tool-out="' + t.id + '">공식 사이트 →</a>',
    "          </div>"
  ].join("\n");
}
function compareTable(list) {
  const row = (label, fn) => '            <tr><th scope="row">' + label + "</th>" + list.map((t) => '<td data-label="' + esc(t.name) + '">' + fn(t) + "</td>").join("") + "</tr>";
  return [
    '        <div class="table-wrap">',
    '          <table class="tbl tbl-cmp">',
    "            <thead><tr><th>항목</th>" + list.map((t) => '<th scope="col"><a href="../#/tool/' + t.id + '">' + esc(t.name) + "</a></th>").join("") + "</tr></thead>",
    "            <tbody>",
    row("분류", (t) => esc(t.cat)),
    row("요금", (t) => esc(t.price)),
    row("한국어", (t) => esc(KO_LABEL[t.ko] || t.ko || "—")),
    row("난이도", (t) => esc(t.level)),
    row("이럴 때 추천", (t) => esc(t.when)),
    "            </tbody>",
    "          </table>",
    "        </div>"
  ].join("\n");
}
/* 모바일에서 표(.tbl)를 가로 스크롤 없이 카드로 펼치는 규칙 — 칼럼·기능 안내 페이지 공용 */
const TBL_MOBILE_CSS = [
  "  @media (max-width:760px){",
  "  .table-wrap{overflow:visible;border:none;border-radius:0;background:transparent}",
  "  .tbl{display:block;width:100%;min-width:0;border:none;background:transparent;font-size:14px}",
  "  .tbl thead{display:none}",
  "  .tbl tbody{display:flex;flex-direction:column;gap:10px}",
  "  .tbl tr{display:block;background:var(--card);border:1px solid var(--line);border-radius:var(--r);padding:10px 14px}",
  "  .tbl td{display:grid;grid-template-columns:84px minmax(0,1fr);gap:8px;padding:7px 0;border:none;border-top:1px dashed var(--line);font-size:14px;line-height:1.55;overflow-wrap:anywhere}",
  "  .tbl td::before{content:attr(data-label);color:var(--muted);font-size:12px;font-weight:700;line-height:1.75}",
  "  .tbl td:first-child{display:block;padding:0 0 6px;border-top:none;font-size:15px;font-weight:700}",
  "  .tbl td:first-child::before{display:none}",
  "  .tbl.tbl-cmp tr{padding:8px 12px 10px}",
  "  .tbl.tbl-cmp tbody th{display:block;width:auto;padding:0 0 2px;border:none;background:transparent;color:var(--muted);font-size:12px;font-weight:700;white-space:normal}",
  "  .tbl.tbl-cmp td{display:block;padding:8px 0 8px 10px;border:none;border-left:3px solid var(--pri);border-top:1px dashed var(--line);line-height:1.6}",
  "  .tbl.tbl-cmp td::before{display:block;color:var(--pri);font-size:12px;font-weight:800;line-height:1.4;margin-bottom:2px}",
  "  }",
];
/* 다음에 읽을 글: 같은 분류를 먼저, 그다음 최신순 (사이트 안 '다음 읽을 글'과 같은 규칙) */
function otherArticles(a, n) {
  const rest = news.filter((x) => x.id !== a.id);
  const same = rest.filter((x) => x.cat === a.cat);
  const other = rest.filter((x) => x.cat !== a.cat);
  return same.concat(other).slice(0, n || 3);
}

const HEAD_JS = "(function(){try{var k=\"aiwiki:theme\",v=localStorage.getItem(k),t=v?JSON.parse(v):null;if(!t)t=(window.matchMedia&&matchMedia(\"(prefers-color-scheme: dark)\").matches)?\"dark\":\"light\";document.documentElement.setAttribute(\"data-theme\",t);}catch(e){}try{if(!(window.matchMedia&&matchMedia(\"(max-width:900px)\").matches)&&localStorage.getItem(\"aiwiki:side\")!==\"0\")document.documentElement.classList.add(\"side-open\");}catch(e){}})();";

/* 왼쪽 폴딩 메뉴: 모든 페이지가 같은 항목·구조를 씁니다. prefix는 index 기준 상대 경로("../"), active는 현재 화면의 data-nav 값. */
const SIDE_GROUPS = [
  { label: "둘러보기", items: [
    { nav: "home", href: "#/", text: "홈" },
    { nav: "finder", href: "#/finder", text: "AI 추천받기" },
    { nav: "tools", href: "#/tools", text: "전체 목록" },
    { nav: "guide", href: "#/guide", text: "니즈별 가이드" },
    { nav: "sets", href: "#/sets", text: "유형별 세트" }
  ] },
  { label: "진단·도구", items: [
    { nav: "quiz", href: "#/quiz", text: "조합 테스트" },
    { nav: "balance", href: "#/balance", text: "🧠 성향 게임" },
    { nav: "mbti", href: "#/mbti", text: "🧬 MBTI AI" },
    { nav: "saver", href: "#/saver", text: "💸 구독료 절약" },
    { nav: "compare", href: "#/compare", text: "AI 비교" }
  ] },
  { label: "소식·보관", items: [
    { nav: "news", href: "#/news", text: "AI 소식·팁" },
    { nav: "saved", href: "#/saved", text: "⭐ 찜 목록", badge: true }
  ] }
];

function sidePanelHtml(prefix, active) {
  const out = [];
  out.push('<aside class="side-panel" id="sideNav" aria-label="사이트 메뉴">');
  out.push('  <div class="side-top"><span class="side-title">메뉴</span><button class="side-close" type="button" data-side-toggle data-side-label-open="메뉴 열기" data-side-label-close="메뉴 접기" aria-controls="sideNav" aria-expanded="true" aria-label="메뉴 접기" title="메뉴 접기">«</button></div>');
  out.push('  <nav class="nav" aria-label="주 메뉴">');
  SIDE_GROUPS.forEach((g) => {
    out.push('    <p class="side-label">' + g.label + "</p>");
    g.items.forEach((it) => {
      const cur = it.nav === active ? ' class="on" aria-current="page"' : "";
      const badge = it.badge ? '<span class="nav-badge" data-saved-count="nav" hidden></span>' : "";
      out.push('    <a href="' + prefix + it.href + '" data-nav="' + it.nav + '"' + cur + ">" + it.text + badge + "</a>");
    });
  });
  out.push("  </nav>");
  out.push('  <p class="side-foot"><a href="' + prefix + 'privacy.html">개인정보처리방침</a> · <a href="' + prefix + 'rss.xml">RSS</a></p>');
  out.push("</aside>");
  out.push('<div class="side-backdrop" id="sideBackdrop"></div>');
  return out;
}

function topHeaderHtml(prefix) {
  return [
    '<header class="top">',
    '  <div class="top-in">',
    '    <div class="top-brand">',
    '      <button class="icon-btn side-toggle" type="button" id="sideToggle" data-side-toggle data-side-label-open="메뉴 열기" data-side-label-close="메뉴 접기" aria-controls="sideNav" aria-expanded="true" aria-label="메뉴 접기" title="메뉴 접기"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button>',
    '      <a class="logo" href="' + prefix + '"><span class="logo-mark">AI</span><span>대백과사전</span></a>',
    "    </div>",
    '    <div class="top-util">',
    '      <button class="icon-btn" id="themeBtn" aria-label="화면 테마 바꾸기">테마</button>',
    "    </div>",
    "  </div>",
    "</header>"
  ];
}

const BODY_JS = [
  "(function(){",
  "  var root=document.documentElement, KEY=\"aiwiki:theme\";",
  "  function track(name,p){try{if(window.gtag)gtag(\"event\",name,p||{})}catch(e){}}",
  "  var themeBtn=document.getElementById(\"themeBtn\");",
  "  function themeLabel(){themeBtn.textContent=root.getAttribute(\"data-theme\")===\"dark\"?\"밝게\":\"어둡게\";}",
  "  themeBtn.addEventListener(\"click\",function(){var n=root.getAttribute(\"data-theme\")===\"dark\"?\"light\":\"dark\";root.setAttribute(\"data-theme\",n);try{localStorage.setItem(KEY,JSON.stringify(n))}catch(e){}themeLabel();});",
  "  themeLabel();",
  "  var canon=document.querySelector('link[rel=\"canonical\"]').getAttribute(\"href\");",
  "  var ogTitle=document.querySelector('meta[property=\"og:title\"]').getAttribute(\"content\");",
  "  var ogDesc=document.querySelector('meta[property=\"og:description\"]').getAttribute(\"content\");",
  "  var copyBtn=document.getElementById(\"copyBtn\"), shareBtn=document.getElementById(\"shareBtn\");",
  "  function done(msg){copyBtn.textContent=msg;copyBtn.classList.add(\"done\");setTimeout(function(){copyBtn.textContent=\"링크 복사\";copyBtn.classList.remove(\"done\");},1800);}",
  "  function copy(){",
  "    try{",
  "      if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(canon).then(function(){done(\"복사됨\");track(\"share_click\",{share_type:\"news\",target_url:canon,method:\"copy_link\"});},fallback);return;}",
  "    }catch(e){}",
  "    fallback();",
  "  }",
  "  function fallback(){",
  "    var ta=document.createElement(\"textarea\");ta.value=canon;ta.setAttribute(\"readonly\",\"\");ta.style.position=\"fixed\";ta.style.top=\"-1000px\";document.body.appendChild(ta);ta.select();",
  "    var ok=false;try{ok=document.execCommand(\"copy\")}catch(e){}",
  "    document.body.removeChild(ta);done(ok?\"복사됨\":\"주소를 길게 눌러 복사하세요\");if(ok)track(\"share_click\",{share_type:\"news\",target_url:canon,method:\"copy_link\"});",
  "  }",
  "  copyBtn.addEventListener(\"click\",copy);",
  "  if(navigator.share){",
  "    shareBtn.hidden=false;",
  "    shareBtn.addEventListener(\"click\",function(){navigator.share({title:ogTitle,text:ogDesc,url:canon}).then(function(){track(\"share_click\",{share_type:\"news\",target_url:canon,method:\"native\"});}).catch(function(){copy();});});",
  "  }",
  "  Array.prototype.forEach.call(document.querySelectorAll(\"[data-sns]\"),function(a){a.addEventListener(\"click\",function(){track(\"share_click\",{share_type:\"news\",target_url:canon,method:a.getAttribute(\"data-sns\")});});});",
  "  Array.prototype.forEach.call(document.querySelectorAll(\"[data-cmp-link]\"),function(a){a.addEventListener(\"click\",function(){track(\"news_compare_click\",{article_id:a.getAttribute(\"data-cmp-link\")});});});",
  "  Array.prototype.forEach.call(document.querySelectorAll(\"[data-tool-link],[data-tool-out]\"),function(a){a.addEventListener(\"click\",function(){track(\"news_tool_click\",{tool_id:a.getAttribute(\"data-tool-link\")||a.getAttribute(\"data-tool-out\")});});});",
  "})();"
].join("\n");

function renderNewsPage(a) {
  const url = newsUrl(a);
  const desc = metaDesc(a);
  const ndesc = naverDesc(a);
  const related = (a.tools || []).map((n) => toolByName.get(n)).filter(Boolean);
  const cmpIds = related.slice(0, 3).map((t) => t.id);
  const published = isoStamp(a.date, "09");
  const modified = isoStamp(updated >= (a.date || "") ? updated : a.date, "09");
  const keywords = [a.cat, "AI 소식", "AI 활용 팁", "AI 대백과사전"].concat((a.tools || []).slice(0, 4)).join(", ");
  const sns = {
    x: "https://twitter.com/intent/tweet?text=" + encodeURIComponent(a.title) + "&url=" + encodeURIComponent(url),
    naver: "https://share.naver.com/web/shareView?url=" + encodeURIComponent(url) + "&title=" + encodeURIComponent(a.title),
    fb: "https://www.facebook.com/sharer/sharer.php?u=" + encodeURIComponent(url)
  };
  const article = {
    "@context": "https://schema.org",
    "@type": "Article",
    "@id": url + "#article",
    "headline": a.title,
    "description": a.summary,
    "url": url,
    "mainEntityOfPage": { "@type": "WebPage", "@id": url },
    "inLanguage": "ko",
    "articleSection": a.cat,
    "datePublished": published,
    "dateModified": modified,
    "image": { "@type": "ImageObject", "url": OG_IMAGE, "width": 1200, "height": 630 },
    "author": { "@type": "Organization", "name": "AI 대백과사전", "url": SITE },
    "publisher": {
      "@type": "Organization", "name": "AI 대백과사전", "url": SITE,
      "logo": { "@type": "ImageObject", "url": OG_IMAGE, "width": 1200, "height": 630 }
    },
    "isPartOf": { "@id": SITE + "#website" },
    "keywords": [a.cat].concat(a.tools || []).join(", ")
  };
  const breadcrumb = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    "itemListElement": [
      { "@type": "ListItem", "position": 1, "name": "AI 대백과사전", "item": SITE },
      { "@type": "ListItem", "position": 2, "name": "AI 소식·팁", "item": SITE + "#/news" },
      { "@type": "ListItem", "position": 3, "name": a.title, "item": url }
    ]
  };

  const out = [];
  out.push("<!doctype html>");
  out.push('<html lang="ko">');
  out.push("<head>");
  out.push('<meta charset="utf-8">');
  out.push('<meta name="viewport" content="width=device-width, initial-scale=1">');
  out.push("<title>" + esc(a.title) + " | AI 대백과사전</title>");
  out.push('<meta name="description" content="' + esc(ndesc) + '">');
  out.push('<meta name="keywords" content="' + esc(keywords) + '">');
  out.push('<meta name="theme-color" content="#2563eb">');
  out.push('<meta name="robots" content="index, follow, max-image-preview:large">');
  GOOGLE_VERIFY.forEach((v) => out.push('<meta name="google-site-verification" content="' + esc(v) + '" />'));
  if (NAVER_VERIFY) out.push('<meta name="naver-site-verification" content="' + esc(NAVER_VERIFY) + '" />');
  out.push("<!-- Google tag (gtag.js) — GA4 -->");
  out.push('<script async src="https://www.googletagmanager.com/gtag/js?id=' + GA_ID + '"></script>');
  out.push("<script>");
  out.push("  window.dataLayer = window.dataLayer || [];");
  out.push("  function gtag(){dataLayer.push(arguments);}");
  out.push("  gtag('js', new Date());");
  out.push("  gtag('config', '" + GA_ID + "');");
  out.push("</script>");
  out.push('<link rel="alternate" type="application/rss+xml" title="AI 대백과사전 소식·팁" href="' + SITE + 'rss.xml">');
  out.push('<link rel="canonical" href="' + url + '">');
  out.push('<meta property="og:type" content="article">');
  out.push('<meta property="og:site_name" content="AI 대백과사전">');
  out.push('<meta property="og:locale" content="ko_KR">');
  out.push('<meta property="og:title" content="' + esc(a.title) + ' | AI 대백과사전">');
  out.push('<meta property="og:description" content="' + esc(desc) + '">');
  out.push('<meta property="og:url" content="' + url + '">');
  out.push('<meta property="og:image" content="' + OG_IMAGE + '">');
  out.push('<meta property="og:image:width" content="1200">');
  out.push('<meta property="og:image:height" content="630">');
  out.push('<meta property="og:image:alt" content="' + esc(a.title) + ' — AI 대백과사전">');
  if (published) out.push('<meta property="article:published_time" content="' + published + '">');
  if (modified) out.push('<meta property="article:modified_time" content="' + modified + '">');
  out.push('<meta property="article:section" content="' + esc(a.cat) + '">');
  (a.tools || []).forEach((n) => out.push('<meta property="article:tag" content="' + esc(n) + '">'));
  out.push('<meta name="twitter:card" content="summary_large_image">');
  out.push('<meta name="twitter:title" content="' + esc(a.title) + ' | AI 대백과사전">');
  out.push('<meta name="twitter:description" content="' + esc(desc) + '">');
  out.push('<meta name="twitter:image" content="' + OG_IMAGE + '">');
  out.push('<link rel="icon" href="../favicon.ico" sizes="any">');
  out.push('<link rel="icon" href="../assets/favicon.svg" type="image/svg+xml">');
  out.push('<link rel="manifest" href="../manifest.webmanifest">');
  out.push('<link rel="stylesheet" href="../assets/styles.css?v=' + ASSET_V + '">');
  out.push('<script>' + HEAD_JS + "</script>");
  out.push('<script type="application/ld+json">' + jsonLd(article) + "</script>");
  out.push('<script type="application/ld+json">' + jsonLd(breadcrumb) + "</script>");
  out.push('<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + ADS_CLIENT + '"');
  out.push('     crossorigin="anonymous"></script>');
  out.push("<style>");
  out.push("  .crumb{display:flex;flex-wrap:wrap;gap:6px;font-size:13px;color:var(--muted);margin:0 0 14px}");
  out.push("  .crumb a{color:var(--muted)}.crumb a:hover{color:var(--pri)}");
  out.push("  .article .news-meta{font-size:13px}");
  out.push("  .article .lead{font-size:15px}");
  out.push("  .card .tool-name{color:var(--fg)}");
  out.push("  .card .tool-name:hover{color:var(--pri)}");
  out.push("  .table-wrap{overflow-x:auto;margin-top:12px;border:1px solid var(--line);border-radius:var(--r);background:var(--card)}");
  out.push("  .tbl{min-width:560px;border:none;border-radius:0}");
  out.push("  .tbl th{white-space:normal}.tbl tbody th{width:92px;white-space:nowrap;color:var(--muted);font-weight:600}");
  TBL_MOBILE_CSS.forEach((l) => out.push(l));
  out.push("  .share-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:24px;padding-top:16px;border-top:1px solid var(--line)}");
  out.push("  .share-row>b{font-size:13px;color:var(--muted);margin-right:2px}");
  out.push("  .btn.sns{font-weight:700;color:#fff}");
  out.push("  .btn.sns.x{background:#111827;border-color:#111827}");
  out.push("  .btn.sns.naver{background:#03c75a;border-color:#03c75a}");
  out.push("  .btn.sns.fb{background:#1877f2;border-color:#1877f2}");
  out.push("  .btn.sns:hover{filter:brightness(1.07);text-decoration:none}");
  out.push("  .btn.done{background:var(--ok);border-color:var(--ok);color:#fff}");
  out.push("  .src{margin:14px 0 0;font-size:13px;color:var(--muted)}");
  out.push("</style>");
  out.push("</head>");
  out.push("<body>");
  out.push('<a class="skip" href="#main">본문 바로가기</a>');
  topHeaderHtml("../").forEach((line) => out.push(line));
  sidePanelHtml("../", "news").forEach((line) => out.push(line));
  out.push('<main id="main" class="wrap" tabindex="-1">');
  out.push('  <nav class="crumb" aria-label="현재 위치"><a href="../">홈</a><span>›</span><a href="../#/news">AI 소식·팁</a><span>›</span><span aria-current="page">' + esc(a.cat) + "</span></nav>");
  out.push('  <article class="article">');
  out.push('    <div class="news-meta"><span class="tag kr">' + esc(a.cat) + '</span><time datetime="' + esc(a.date) + '">' + dotted(a.date) + "</time>" + (a.minutes ? "<span>· 약 " + a.minutes + "분</span>" : "") + "</div>");
  out.push("    <h1>" + esc(a.title) + "</h1>");
  out.push('    <p class="lead">' + esc(a.summary) + "</p>");
  out.push('    <div class="article-body">');
  out.push(bodyHtml(a));
  out.push("    </div>");
  if (related.length) {
    out.push('    <section class="rel" aria-labelledby="rel-h">');
    out.push('      <h2 id="rel-h">이 글에 나온 AI 서비스</h2>');
    out.push('      <p class="note">이름을 누르면 사이트 안 상세 설명으로 이동합니다. 요금·기능은 바뀔 수 있으니 공식 사이트에서 확인하세요.</p>');
    out.push('      <div class="grid">');
    related.forEach((t) => out.push(toolCard(t)));
    out.push("      </div>");
  }
  if (cmpIds.length >= 2) {
    out.push('      <h2>한 표로 비교하기</h2>');
    out.push(compareTable(related.slice(0, 3)));
    out.push('      <a class="cmp-promo" href="../#/compare?ids=' + cmpIds.join(",") + '" data-cmp-link="' + esc(a.id) + '">');
    out.push('        <span class="cmp-promo-tag">이 글 속 AI 나란히 비교하기</span>');
    out.push('        <span class="cmp-promo-name">' + related.slice(0, 3).map((t) => esc(t.name)).join(' <b class="vs">vs</b> ') + "</span>");
    out.push('        <span class="cmp-promo-note">' + cmpIds.length + "개 서비스의 요금·한국어·난이도·추천 상황을 한 표에서 비교합니다.</span>");
    out.push('        <span class="cmp-promo-go">비교표 바로가기 →</span>');
    out.push("      </a>");
  }
  if (related.length) out.push("    </section>");
  out.push('    <div class="share-row">');
  out.push("      <b>이 글 공유</b>");
  out.push('      <button class="btn pri" id="shareBtn" type="button" hidden>공유하기</button>');
  out.push('      <button class="btn" id="copyBtn" type="button">링크 복사</button>');
  out.push('      <a class="btn sns x" data-sns="x" href="' + sns.x + '" target="_blank" rel="noopener">X</a>');
  out.push('      <a class="btn sns naver" data-sns="naver" href="' + sns.naver + '" target="_blank" rel="noopener">네이버</a>');
  out.push('      <a class="btn sns fb" data-sns="facebook" href="' + sns.fb + '" target="_blank" rel="noopener">페이스북</a>');
  out.push('      <a class="btn" href="../#/news?id=' + encodeURIComponent(a.id) + '">사이트에서 보기</a>');
  out.push("    </div>");
  out.push('    <p class="src">고정 주소: <a href="' + url + '">' + url + "</a> · <a href=\"../#/news\">AI 소식·팁 전체 보기</a> · <a href=\"../\">AI 대백과사전 홈</a></p>");
  out.push("  </article>");
  const others = otherArticles(a, 3);
  if (others.length) {
    out.push('  <section class="next-read" aria-labelledby="next-h">');
    out.push('    <h2 id="next-h">다음 읽을 글</h2>');
    out.push('    <p class="note">이 글에서 이어 읽기 좋은 글을 골랐습니다.</p>');
    out.push('    <div class="next-grid">');
    others.forEach((x) => {
      out.push('      <a class="card next-card" href="' + encodeURIComponent(x.id) + '.html">');
      out.push('        <div class="news-meta"><span class="tag kr">' + esc(x.cat) + "</span><span>" + dotted(x.date) + "</span>" + (x.minutes ? "<span>· 약 " + x.minutes + "분</span>" : "") + "</div>");
      out.push("        <h3>" + esc(x.title) + "</h3>");
      out.push('        <p class="news-sum">' + esc(x.summary) + "</p>");
      out.push('        <span class="promo-more">이어 읽기 →</span>');
      out.push("      </a>");
    });
    out.push("    </div>");
    out.push('    <div class="row"><a class="btn" href="../#/news">AI 소식·팁 전체 보기</a><a class="btn" href="../#/tools">전체 AI 목록</a></div>');
    out.push("  </section>");
  }
  out.push("</main>");
  out.push('<footer class="foot">');
  out.push('  <div class="wrap">');
  out.push("    <p>AI 대백과사전 · 데이터 기준일 " + updated + " · 요금과 기능은 자주 바뀌므로 사용 전에 각 서비스 공식 사이트에서 확인해 주세요.</p>");
  out.push('    <p class="foot-since">Since Dec 14, 2026</p>');
  out.push('    <p class="foot-copy">© 2026 AI 대백과사전. All rights reserved. · <a href="../privacy.html">개인정보처리방침</a></p>');
  out.push("  </div>");
  out.push("</footer>");
  out.push('<script src="../assets/nav.js?v=' + ASSET_V + '"></script>');
  out.push("<script>");
  out.push(BODY_JS);
  out.push("</script>");
  out.push("</body>");
  out.push("</html>");
  return out.join("\n") + "\n";
}

const newsDir = new URL("../news/", import.meta.url);
mkdirSync(newsDir, { recursive: true });
const keep = new Set(news.map((a) => String(a.id) + ".html"));
const removed = [];
for (const f of readdirSync(newsDir)) {
  if (!/\.html$/i.test(f)) continue;
  if (keep.has(f)) continue;
  try {
    if (!statSync(new URL(f, newsDir)).isFile()) continue;
    unlinkSync(new URL(f, newsDir));
    removed.push(f);
  } catch (e) { console.warn("옛 칼럼 페이지 정리 실패:", f, e.message); }
}
news.forEach((a) => writeFileSync(new URL(encodeURIComponent(String(a.id)) + ".html", newsDir), renderNewsPage(a)));

// ---------- 기능 안내 정적 페이지(features/*.html) ----------
// SPA 해시 주소(#/compare·#/mbti·#/saver)는 검색엔진이 따로 색인하기 어려워,
// 검색 유입이 큰 핵심 기능마다 고정 주소의 정적 안내 페이지를 만들어 둡니다.
// 사이트 화면은 해시 주소 그대로 두고, 정적 페이지는 안내·표·링크 역할만 합니다.
let FUN = null;
try {
  const win = {};
  new Function("window", readFileSync(new URL("../assets/fun.js", import.meta.url), "utf8"))(win);
  FUN = win.AI_FUN || null;
} catch (e) { console.warn("fun.js 읽기 실패(기능 페이지):", e.message); }
const featureUrl = (slug) => SITE + "features/" + slug + ".html";
const FEATURE_BODY_JS = [
  "(function(){",
  "  var root=document.documentElement, KEY=\"aiwiki:theme\";",
  "  var themeBtn=document.getElementById(\"themeBtn\");",
  "  function themeLabel(){themeBtn.textContent=root.getAttribute(\"data-theme\")===\"dark\"?\"밝게\":\"어둡게\";}",
  "  themeBtn.addEventListener(\"click\",function(){var n=root.getAttribute(\"data-theme\")===\"dark\"?\"light\":\"dark\";root.setAttribute(\"data-theme\",n);try{localStorage.setItem(KEY,JSON.stringify(n))}catch(e){}themeLabel();});",
  "  themeLabel();",
  "})();"
].join("\n");
const FEATURE_STYLES = [
  "  .crumb{display:flex;flex-wrap:wrap;gap:6px;font-size:13px;color:var(--muted);margin:0 0 14px}",
  "  .crumb a{color:var(--muted)}.crumb a:hover{color:var(--pri)}",
  "  .article .news-meta{font-size:13px}",
  "  .article .lead{font-size:15px}",
  "  .article-body h2{margin-top:28px}",
  "  .table-wrap{overflow-x:auto;margin-top:12px;border:1px solid var(--line);border-radius:var(--r);background:var(--card)}",
  "  .tbl{min-width:620px;border:none;border-radius:0}",
  "  .tbl th{white-space:normal}.tbl tbody th{width:92px;white-space:nowrap;color:var(--muted);font-weight:600}",
  "  .tbl a{font-weight:600}",
  ...TBL_MOBILE_CSS,
  "  .src{margin:14px 0 0;font-size:13px;color:var(--muted)}",
  "  .feat-faq{border:1px solid var(--line);border-radius:var(--r);background:var(--card);padding:14px 16px;margin:10px 0}",
  "  .feat-faq h3{margin:0 0 6px;font-size:16px}",
  "  .feat-faq p{margin:0;font-size:14px}",
  "  .features-nav{margin-top:32px}",
  "  .features-nav .grid{display:grid;gap:12px;grid-template-columns:repeat(auto-fill,minmax(240px,1fr))}",
  "  .feat-card{display:block;border:1px solid var(--line);border-radius:var(--r);background:var(--card);padding:16px;text-decoration:none;color:var(--fg)}",
  "  .feat-card:hover{border-color:var(--pri)}",
  "  .feat-card b{display:block;font-size:16px;margin-bottom:4px}",
  "  .feat-card span{font-size:13px;color:var(--muted)}"
];

function renderFeaturePage(f) {
  const url = featureUrl(f.slug);
  const webPage = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "@id": url + "#webpage",
    "url": url,
    "name": f.title,
    "description": f.desc,
    "inLanguage": "ko",
    "isPartOf": { "@id": SITE + "#website" },
    "about": { "@type": "Thing", "name": f.about }
  };
  if (f.mainEntity) webPage.mainEntity = f.mainEntity;
  const breadcrumb = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    "itemListElement": [
      { "@type": "ListItem", "position": 1, "name": "AI 대백과사전", "item": SITE },
      { "@type": "ListItem", "position": 2, "name": f.crumb, "item": url }
    ]
  };
  const out = [];
  out.push("<!doctype html>");
  out.push('<html lang="ko">');
  out.push("<head>");
  out.push('<meta charset="utf-8">');
  out.push('<meta name="viewport" content="width=device-width, initial-scale=1">');
  out.push("<title>" + esc(f.title) + " | AI 대백과사전</title>");
  out.push('<meta name="description" content="' + esc(f.desc) + '">');
  out.push('<meta name="keywords" content="' + esc(f.keywords.join(", ")) + '">');
  out.push('<meta name="theme-color" content="#2563eb">');
  out.push('<meta name="robots" content="index, follow, max-image-preview:large">');
  GOOGLE_VERIFY.forEach((v) => out.push('<meta name="google-site-verification" content="' + esc(v) + '" />'));
  if (NAVER_VERIFY) out.push('<meta name="naver-site-verification" content="' + esc(NAVER_VERIFY) + '" />');
  out.push("<!-- Google tag (gtag.js) — GA4 -->");
  out.push('<script async src="https://www.googletagmanager.com/gtag/js?id=' + GA_ID + '"></script>');
  out.push("<script>");
  out.push("  window.dataLayer = window.dataLayer || [];");
  out.push("  function gtag(){dataLayer.push(arguments);}");
  out.push("  gtag('js', new Date());");
  out.push("  gtag('config', '" + GA_ID + "');");
  out.push("</script>");
  out.push('<link rel="alternate" type="application/rss+xml" title="AI 대백과사전 소식·팁" href="' + SITE + 'rss.xml">');
  out.push('<link rel="canonical" href="' + url + '">');
  out.push('<meta property="og:type" content="website">');
  out.push('<meta property="og:site_name" content="AI 대백과사전">');
  out.push('<meta property="og:locale" content="ko_KR">');
  out.push('<meta property="og:title" content="' + esc(f.title) + ' | AI 대백과사전">');
  out.push('<meta property="og:description" content="' + esc(f.desc) + '">');
  out.push('<meta property="og:url" content="' + url + '">');
  out.push('<meta property="og:image" content="' + OG_IMAGE + '">');
  out.push('<meta property="og:image:width" content="1200">');
  out.push('<meta property="og:image:height" content="630">');
  out.push('<meta property="og:image:alt" content="' + esc(f.title) + ' — AI 대백과사전">');
  out.push('<meta name="twitter:card" content="summary_large_image">');
  out.push('<meta name="twitter:title" content="' + esc(f.title) + ' | AI 대백과사전">');
  out.push('<meta name="twitter:description" content="' + esc(f.desc) + '">');
  out.push('<meta name="twitter:image" content="' + OG_IMAGE + '">');
  out.push('<link rel="icon" href="../favicon.ico" sizes="any">');
  out.push('<link rel="icon" href="../assets/favicon.svg" type="image/svg+xml">');
  out.push('<link rel="manifest" href="../manifest.webmanifest">');
  out.push('<link rel="stylesheet" href="../assets/styles.css?v=' + ASSET_V + '">');
  out.push('<script>' + HEAD_JS + "</script>");
  out.push('<script type="application/ld+json">' + jsonLd(webPage) + "</script>");
  out.push('<script type="application/ld+json">' + jsonLd(breadcrumb) + "</script>");
  if (f.faq && f.faq.length) {
    const faqLd = {
      "@context": "https://schema.org", "@type": "FAQPage", "@id": url + "#faq",
      "isPartOf": { "@id": url + "#webpage" },
      "mainEntity": f.faq.map((q) => ({
        "@type": "Question", "name": q.q,
        "acceptedAnswer": { "@type": "Answer", "text": q.a }
      }))
    };
    out.push('<script type="application/ld+json">' + jsonLd(faqLd) + "</script>");
  }
  out.push('<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + ADS_CLIENT + '"');
  out.push('     crossorigin="anonymous"></script>');
  out.push("<style>");
  FEATURE_STYLES.forEach((line) => out.push(line));
  out.push("</style>");
  out.push("</head>");
  out.push("<body>");
  out.push('<a class="skip" href="#main">본문 바로가기</a>');
  topHeaderHtml("../").forEach((line) => out.push(line));
  sidePanelHtml("../", FEATURE_NAV[f.slug] || "").forEach((line) => out.push(line));
  out.push('<main id="main" class="wrap" tabindex="-1">');
  out.push('  <nav class="crumb" aria-label="현재 위치"><a href="../">홈</a><span>›</span><span aria-current="page">' + esc(f.crumb) + "</span></nav>");
  out.push('  <article class="article">');
  out.push('    <div class="news-meta"><span class="tag kr">기능 안내</span><time datetime="' + updated + '">' + dotted(updated) + "</time><span>· AI 대백과사전</span></div>");
  out.push("    <h1>" + esc(f.h1) + "</h1>");
  out.push('    <p class="lead">' + esc(f.lead) + "</p>");
  out.push('    <div class="article-body">');
  out.push(f.body);
  out.push("    </div>");
  out.push('    <div class="row" style="margin-top:20px"><a class="btn pri" href="' + f.spaHref + '">' + esc(f.spaLabel) + '</a><a class="btn" href="../#/tools">전체 AI 목록 ' + tools.length + '개 보기</a></div>');
  out.push('    <p class="src">고정 주소: <a href="' + url + '">' + url + '</a> · <a href="../">AI 대백과사전 홈</a> · <a href="../#/news">AI 소식·팁</a></p>');
  out.push("  </article>");
  out.push('  <section class="features-nav" aria-labelledby="fn-h">');
  out.push('    <h2 id="fn-h">다른 기능 안내</h2>');
  out.push('    <div class="grid">');
  FEATURES.filter((x) => x.slug !== f.slug).forEach((x) => {
    out.push('      <a class="feat-card" href="' + x.slug + '.html"><b>' + esc(x.crumb) + '</b><span>' + esc(x.cardText) + '</span></a>');
  });
  out.push('      <a class="feat-card" href="../#/news"><b>AI 소식·팁 칼럼</b><span>새로 나온 AI 기능과 활용법에 대한 최신 소식을 발 빠르게 소개합니다.</span></a>');
  out.push('    </div>');
  out.push("  </section>");
  out.push("</main>");
  out.push('<footer class="foot">');
  out.push('  <div class="wrap">');
  out.push("    <p>AI 대백과사전 · 데이터 기준일 " + updated + " · 요금과 기능은 자주 바뀌므로 사용 전에 각 서비스 공식 사이트에서 확인해 주세요.</p>");
  out.push('    <p class="foot-since">Since Dec 14, 2026</p>');
  out.push('    <p class="foot-copy">© 2026 AI 대백과사전. All rights reserved. · <a href="../privacy.html">개인정보처리방침</a></p>');
  out.push("  </div>");
  out.push("</footer>");
  out.push('<script src="../assets/nav.js?v=' + ASSET_V + '"></script>');
  out.push("<script>");
  out.push(FEATURE_BODY_JS);
  out.push("</script>");
  out.push("</body>");
  out.push("</html>");
  return out.join("\n") + "\n";
}

function toolLink(t) {
  return '<a href="../#/tool/' + t.id + '">' + esc(t.name) + "</a>";
}
const featTools = (ids) => ids.map((id) => tools.find((t) => t.id === id)).filter(Boolean);

function buildCompareFeature() {
  const list = ["ChatGPT", "Claude", "Gemini", "Microsoft Copilot", "Grok", "Perplexity", "NotebookLM", "뤼튼(wrtn)", "Canva", "Midjourney", "Suno", "Julius AI"].map((n) => toolByName.get(n)).filter(Boolean);
  const rows = list.map((t) => "          <tr><td>" + toolLink(t) + "</td><td data-label=\"분류\">" + esc(t.cat) + "</td><td data-label=\"요금\">" + esc(t.price) + "</td><td data-label=\"한국어\">" + esc(KO_LABEL[t.ko] || t.ko || "—") + "</td><td data-label=\"난이도\">" + esc(t.level) + "</td><td data-label=\"이럴 때 추천\">" + esc(t.when) + "</td></tr>").join("\n");
  const picks = [
    ["ChatGPT", "처음 AI를 써 볼 때", "무엇이든 먼저 물어보는 만능 비서로 시작하기 좋습니다. 무료 범위에서도 충분히 써 볼 수 있습니다."],
    ["Claude", "긴 보고서·논문 정리", "긴 자료를 통째로 읽히고 논리·요약을 뽑을 때 강합니다. 글 품질이 중요할 때도 무난합니다."],
    ["Perplexity", "출처 있는 최신 정보", "검색 결과에 출처 링크가 붙어 사실 확인이 필요할 때 좋습니다."],
    ["NotebookLM", "내 자료로만 공부·정리", "올린 자료 안에서만 답하게 해 요약·오디오 정리에 쓰기 좋습니다."],
    ["Canva", "카드뉴스·PPT·SNS 이미지", "디자인 감각이 없어도 템플릿으로 결과물을 빠르게 만들 수 있습니다."],
    ["Suno", "노래·배경음악 만들기", "가사와 목소리가 있는 노래를 텍스트만으로 만들 수 있습니다."]
  ].map(([name, head, text]) => {
    const t = toolByName.get(name);
    return "          <li><b>" + esc(head) + "</b> — " + (t ? toolLink(t) : "") + ". " + esc(text) + "</li>";
  }).join("\n");
  const body = [
    "      <p>AI 서비스는 이름만으로는 차이가 잘 드러나지 않습니다. ChatGPT·Claude·Gemini처럼 대화형으로 쓰는 AI도 있고, 출처를 붙여 검색하는 AI, 이미지·영상·음악을 만드는 AI, 회의록·자료 정리를 돕는 AI가 따로 있습니다. 아래 표는 AI 대백과사전에 정리한 " + tools.length + "개 가운데 대표 서비스 " + list.length + "개의 요금·한국어 지원·난이도·추천 상황을 한 표로 비교한 것입니다.</p>",
    "      <h2>인기 AI " + list.length + "개 한 표로 비교</h2>",
    '      <div class="table-wrap">',
    '        <table class="tbl">',
    "          <thead><tr><th>AI</th><th>분류</th><th>요금</th><th>한국어</th><th>난이도</th><th>이럴 때 추천</th></tr></thead>",
    "          <tbody>",
    rows,
    "          </tbody>",
    "        </table>",
    "      </div>",
    '      <p class="note">표의 AI 이름을 누르면 사이트 안 상세 설명으로 이동합니다. 요금과 기능은 자주 바뀌므로 결제 전 각 서비스 공식 사이트에서 확인하세요.</p>',
    "      <h2>내가 쓰는 AI 2~3개만 나란히 비교하려면</h2>",
    "      <p>사이트의 <b>AI 나란히 비교</b> 화면에서는 카드의 <b>+ 비교</b> 버튼으로 2~3개 서비스를 담으면 분류·요금·한국어·난이도·추천 상황·핵심 특징·공식 링크를 한 표에서 볼 수 있습니다. 인기 조합 프리셋도 4개 준비되어 있습니다.</p>",
    '      <p><a class="btn pri" href="../#/compare?ids=1,2,3">ChatGPT vs Claude vs Gemini 비교표 열기</a> <a class="btn" href="../#/compare">AI 나란히 비교 화면으로 가기</a></p>',
    "      <h2>상황별로 먼저 골라 보기</h2>",
    "      <ul>",
    picks,
    "      </ul>",
    "      <h2>비교할 때 꼭 보는 네 가지</h2>",
    "      <ol>",
    "        <li><b>요금</b> — 완전 무료인지, 무료로 시작하다 한도에서 유료로 바뀌는지, 처음부터 유료인지 구분해 보세요. 전체 " + tools.length + "개 중 " + tools.filter((t) => t.price === "무료").length + "개가 완전 무료, " + tools.filter((t) => t.price === "부분무료").length + "개가 부분 무료입니다.</li>",
    "        <li><b>한국어 지원</b> — 한국어로 질문하고 한국어 답을 받을 수 있는지 확인하세요. 한국어 중심으로 쓸 거라면 뤼튼·CLOVA X 같은 국내 서비스도 함께 비교해 보세요.</li>",
    "        <li><b>난이도</b> — 입문용은 대화창에 말을 걸면 바로 쓸 수 있고, 중급 이상은 설정·프롬프트·연동이 필요할 수 있습니다.</li>",
    "        <li><b>이럴 때 추천</b> — 기능이 많아도 내가 하려는 일에 맞는지가 가장 중요합니다. 상세 설명의 '이럴 때 추천'과 '첫 질문 3개'를 보고 고르세요.</li>",
    "      </ol>"
  ].join("\n");
  return {
    slug: "ai-compare", crumb: "AI 비교",
    title: "AI 비교 — ChatGPT·Claude·Gemini 요금·기능 한 표",
    h1: "AI 비교 — 인기 AI 요금·한국어·난이도 한 표로 고르기",
    desc: "ChatGPT·Claude·Gemini 등 인기 AI의 요금·한국어·난이도·추천 상황을 한 표로 비교했습니다. 고르는 기준도 정리했습니다.",
    keywords: ["AI 비교", "AI 추천", "ChatGPT 비교", "Claude 비교", "Gemini 비교", "AI 요금 비교", "AI 대백과사전"],
    about: "인공지능(AI) 서비스 비교",
    lead: "ChatGPT·Claude·Gemini 같은 대화형 AI부터 검색·리서치, 이미지·음악 도구까지 — 인기 AI의 요금·한국어 지원·난이도·추천 상황을 한 표로 비교했습니다.",
    cardText: "인기 AI의 요금·한국어·난이도를 한 표로 비교합니다.",
    spaHref: "../#/compare", spaLabel: "AI 나란히 비교 화면 열기",
    body,
    mainEntity: {
      "@type": "ItemList", "name": "인기 AI " + list.length + "개 비교",
      "numberOfItems": list.length,
      "itemListElement": list.map((t, i) => ({ "@type": "ListItem", "position": i + 1, "name": t.name, "url": SITE + "#/tool/" + t.id }))
    }
  };
}

function buildMbtiFeature() {
  const M = FUN && FUN.MBTI;
  const types = (M && M.types) || [];
  const rows = types.map((t) => {
    const tl = (t.tools || []).map((n) => { const x = toolByName.get(n); return x ? toolLink(x) : esc(n); }).join(", ");
    return "          <tr><td><a href=\"../#/mbti?t=" + esc(t.key) + "\"><b>" + esc(t.key) + "</b></a></td><td data-label=\"별명\">" + esc(t.emoji) + " " + esc(t.name) + "</td><td data-label=\"한 줄 성격\">" + esc(t.tag) + "</td><td data-label=\"찰떡 AI 3종\">" + tl + "</td></tr>";
  }).join("\n");
  const qn = (M && M.size) || 15;
  const faq = [
    { q: "AI MBTI 테스트는 무료인가요?", a: "네. 회원가입이나 결제 없이 무료로 할 수 있습니다." },
    { q: "질문은 몇 개이고 얼마나 걸리나요?", a: "15개 양자택일 질문이며 1분 정도면 끝납니다." },
    { q: "결과는 어떻게 공유하나요?", a: "결과 화면의 공유 버튼이나 결과 텍스트 복사로 링크를 보낼 수 있습니다. 링크를 받은 사람은 같은 결과를 볼 수 있습니다." }
  ];
  const body = [
    "      <p>성격 유형(MBTI)에 따라 잘 맞는 AI가 다릅니다. 자료를 파고들며 논리부터 따지는 유형에게는 긴 문서를 읽는 AI가, 그림과 글을 같이 만들고 싶은 유형에게는 이미지·음악 생성 AI가 편합니다. AI MBTI 테스트는 " + qn + "개의 양자택일 질문으로 16가지 유형 중 하나를 판정하고, 유형별 AI 활용 스타일과 찰떡 AI 3종을 알려 드립니다.</p>",
    '      <p><a class="btn pri" href="../#/mbti">AI MBTI 테스트 시작하기 (' + qn + '문항 · 1분)</a></p>',
    "      <h2>16가지 유형별 찰떡 AI 한눈에 보기</h2>",
    '      <div class="table-wrap">',
    '        <table class="tbl">',
    "          <thead><tr><th>유형</th><th>별명</th><th>한 줄 성격</th><th>찰떡 AI 3종</th></tr></thead>",
    "          <tbody>",
    rows,
    "          </tbody>",
    "        </table>",
    "      </div>",
    '      <p class="note">유형을 누르면 그 유형의 결과 미리보기로 이동합니다. 사이트에서 테스트를 마치면 나의 성향 비율과 함께 결과 링크가 만들어집니다.</p>',
    "      <h2>테스트는 이렇게 진행됩니다</h2>",
    "      <ol>",
    "        <li><b>" + qn + "문항 양자택일</b> — 일상·업무·AI 활용 상황에서 더 끌리는 쪽을 고릅니다. E/I, S/N, T/F, J/P 네 축을 모두 반영합니다.</li>",
    "        <li><b>16유형 판정</b> — 축마다 가중치 합이 홀수라 동점이 나오지 않고, 16가지 유형에 모두 도달합니다.</li>",
    "        <li><b>결과 확인과 공유</b> — 나의 AI 활용 스타일, 성향 비율 막대, 찰떡 AI 3종, 짝꿍 MBTI를 보여 줍니다. 결과는 링크나 텍스트로 복사해 친구와 공유할 수 있습니다.</li>",
    "      </ol>",
    "      <h2>자주 묻는 질문</h2>",
    faq.map((x) => '      <div class="feat-faq"><h3>' + esc(x.q) + '</h3><p>' + esc(x.a) + "</p></div>").join("\n"),
    '      <p><a class="btn pri" href="../#/mbti">AI MBTI 테스트 하러 가기</a></p>'
  ].join("\n");
  return {
    slug: "ai-mbti", crumb: "AI MBTI 테스트",
    title: "AI MBTI 테스트 — 15문항으로 나에게 맞는 AI 찾기",
    h1: "AI MBTI 테스트 — 15문항으로 나에게 맞는 AI 찾기",
    desc: "15개 질문에 답하면 16가지 MBTI 유형별 AI 활용 스타일과 찰떡 AI 3종을 알려 드립니다. 결과를 링크나 텍스트로 공유할 수 있습니다.",
    keywords: ["AI MBTI", "AI MBTI 테스트", "MBTI AI 추천", "성격 유형 AI", "나에게 맞는 AI", "AI 추천", "AI 대백과사전"],
    about: "MBTI 성격 유형별 AI 추천",
    lead: "15개의 양자택일 질문에 답하면 16가지 MBTI 유형 중 하나로 판정해, 유형별 AI 활용 스타일과 찰떡 AI 3종을 보여 드립니다.",
    cardText: "15문항으로 나에게 맞는 AI 3종을 찾아 드립니다.",
    spaHref: "../#/mbti", spaLabel: "AI MBTI 테스트 시작하기",
    body, faq,
    mainEntity: {
      "@type": "Quiz", "name": "AI MBTI 테스트", "about": { "@type": "Thing", "name": "MBTI 성격 유형과 AI 활용" },
      "educationalAlignment": { "@type": "AlignmentObject", "alignmentType": "educationalSubject", "targetName": "MBTI" }
    }
  };
}

function buildSaverFeature() {
  const S = FUN && FUN.SAVER;
  const subs = (S && S.subs) || [];
  const rate = (S && S.rate) || 1400;
  const rows = subs.map((s) => {
    const alts = (s.alts || []).map((n) => { const x = toolByName.get(n); return x ? toolLink(x) : esc(n); }).join(", ");
    return "          <tr><td><b>" + esc(s.name) + "</b></td><td data-label=\"분류\">" + esc(s.cat) + "</td><td data-label=\"월 요금(USD)\">$" + esc(String(s.usd)) + "</td><td data-label=\"원화 환산(월)\">" + esc(s.krwText || (Math.round(s.usd * rate / 100) * 100).toLocaleString("ko-KR") + "원") + "</td><td data-label=\"무료·부분무료 대안\">" + alts + "</td></tr>";
  }).join("\n");
  const ex1 = subs.find((s) => s.key === "chatgpt-plus");
  const ex2 = subs.find((s) => s.key === "midjourney");
  const exSum = ex1 && ex2 ? ex1.krw + ex2.krw : 42000;
  const exYear = exSum * 12;
  const body = [
    "      <p>ChatGPT Plus, Claude Pro, Midjourney처럼 유료 AI를 몇 개씩 쓰면 매달 적지 않은 돈이 나갑니다. 유료로 쓰는 AI를 하나씩 체크하면 한 달·1년 구독료와, 무료·부분무료 대안으로 바꿨을 때 아끼는 돈을 바로 계산해 드립니다.</p>",
    '      <p><a class="btn pri" href="../#/saver">내 구독료 절약 계산기 열기</a></p>',
    "      <h2>유료 AI " + subs.length + "개 월 구독료 한눈에 보기</h2>",
    '      <div class="table-wrap">',
    '        <table class="tbl">',
    "          <thead><tr><th>구독</th><th>분류</th><th>월 요금(USD)</th><th>원화 환산(월)</th><th>무료·부분무료 대안</th></tr></thead>",
    "          <tbody>",
    rows,
    "          </tbody>",
    "        </table>",
    "      </div>",
    '      <p class="note">환율 ' + rate.toLocaleString("ko-KR") + '원/달러 기준으로 단순 환산한 금액입니다. 부가세·환율 변동·연간 결제 할인은 반영하지 않았으니 실제 결제 금액은 각 서비스 공식 사이트에서 확인하세요.</p>',
    "      <h2>아끼는 돈 계산 예시</h2>",
    "      <p>ChatGPT Plus(월 " + (ex1 ? ex1.krwText : "28,000원") + ")와 Midjourney Basic(월 " + (ex2 ? ex2.krwText : "14,000원") + ")을 함께 쓰면 한 달 " + exSum.toLocaleString("ko-KR") + "원, 1년 " + exYear.toLocaleString("ko-KR") + "원입니다. 두 구독을 모두 무료·부분무료 대안으로 바꾸면 1년에 최대 " + exYear.toLocaleString("ko-KR") + "원을 아낄 수 있습니다.</p>",
    "      <h2>구독 전에 확인할 세 가지</h2>",
    "      <ul>",
    "        <li><b>무료 한도부터 확인</b> — 대부분의 AI는 무료로 시작할 수 있습니다. 전체 " + tools.length + "개 중 " + tools.filter((t) => t.price !== "유료").length + "개가 무료이거나 부분 무료입니다.</li>",
    "        <li><b>정말 자주 쓰는 기능만</b> — 한 달에 몇 번 안 쓰는 기능이라면 무료 대안으로 충분한 경우가 많습니다.</li>",
    "        <li><b>연간 결제·환율</b> — 연간 결제 할인과 환율에 따라 실제 결제 금액이 달라집니다.</li>",
    "      </ul>",
    '      <p><a class="btn pri" href="../#/saver">내 구독 조합으로 절약액 계산하기</a></p>'
  ].join("\n");
  return {
    slug: "ai-saver", crumb: "AI 구독료 절약 계산기",
    title: "AI 구독료 절약 계산기 — 유료 AI " + subs.length + "개 구독료와 무료 대안",
    h1: "AI 구독료 절약 계산기 — 유료 AI " + subs.length + "개 구독료와 무료 대안",
    desc: "유료 AI " + subs.length + "개 구독료를 원화로 비교하고, 무료·부분무료 대안으로 바꿀 때 아끼는 돈을 계산해 드립니다.",
    keywords: ["AI 구독료 계산기", "AI 구독료 절약", "ChatGPT Plus 요금", "Claude Pro 요금", "AI 무료 대안", "AI 추천", "AI 대백과사전"],
    about: "유료 AI 구독료와 무료 대안",
    lead: "유료 AI " + subs.length + "개의 월 구독료를 원화로 비교하고, 무료·부분무료 대안으로 바꿨을 때 아끼는 돈을 계산해 드립니다.",
    cardText: "유료 AI 구독료와 무료 대안으로 아끼는 돈을 계산합니다.",
    spaHref: "../#/saver", spaLabel: "내 구독료 절약 계산기 열기",
    body,
    mainEntity: {
      "@type": "ItemList", "name": "유료 AI 구독 " + subs.length + "개",
      "numberOfItems": subs.length,
      "itemListElement": subs.map((s, i) => ({ "@type": "ListItem", "position": i + 1, "name": s.name }))
    }
  };
}

const FEATURE_NAV = { "ai-compare": "compare", "ai-mbti": "mbti", "ai-saver": "saver" };
const FEATURES = [buildCompareFeature(), buildMbtiFeature(), buildSaverFeature()];
const featuresDir = new URL("../features/", import.meta.url);
mkdirSync(featuresDir, { recursive: true });
FEATURES.forEach((f) => writeFileSync(new URL(f.slug + ".html", featuresDir), renderFeaturePage(f)));

// ---------- sitemap.xml ----------
// 홈·개인정보처리방침·기능 안내·칼럼 정적 페이지 전부. (칼럼이 늘면 자동으로 함께 늘어납니다)
const sitemapUrls = [
  { loc: SITE, lastmod: updated, changefreq: "weekly", priority: "1.0" },
  { loc: SITE + "privacy.html", lastmod: updated, changefreq: "yearly", priority: "0.3" }
].concat(FEATURES.map((f) => ({ loc: featureUrl(f.slug), lastmod: updated, changefreq: "monthly", priority: "0.8" })))
  .concat(news.map((a) => ({ loc: newsUrl(a), lastmod: /^\d{4}-\d{2}-\d{2}$/.test(String(a.date)) ? a.date : updated, changefreq: "monthly", priority: "0.7" })));
const sitemap = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...sitemapUrls.map((u) => [
    "  <url>",
    "    <loc>" + xmlEsc(u.loc) + "</loc>",
    "    <lastmod>" + u.lastmod + "</lastmod>",
    "    <changefreq>" + u.changefreq + "</changefreq>",
    "    <priority>" + u.priority + "</priority>",
    "  </url>"
  ].join("\n")),
  "</urlset>",
  ""
].join("\n");
writeFileSync(new URL("../sitemap.xml", import.meta.url), sitemap);

console.log(`완료: AI ${tools.length}개, 니즈 ${needs.length}개, 세트 ${sets.length}개, 칼럼 ${news.length}편 (기준일 ${updated})`);
console.log(`rss.xml 생성: ${news.length}건 · sitemap.xml URL ${sitemapUrls.length}개 · 칼럼 정적 페이지 ${news.length}개 · 기능 안내 ${FEATURES.length}개 (자산 v${ASSET_V})`);
if (removed.length) console.log(`정리한 옛 페이지: ${removed.join(", ")}`);
