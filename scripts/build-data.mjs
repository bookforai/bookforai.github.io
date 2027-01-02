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

// tools.csv의 모든 행을 읽습니다. 상태가 '종료'인 서비스도 기록 보존을 위해 행을 지우지 않고
// 상세 페이지를 남기되, 운영 중 목록(tools)·추천·통계·비교에서는 빼고 ended로 따로 둡니다.
// id는 CSV 행 순서로 고정해 두어, 서비스가 종료 처리돼도 다른 서비스의 id(#/tool/{id})가 바뀌지 않습니다.
const allTools = read("tools.csv").map((r, i) => ({
  id: i + 1, name: r["서비스명"], cat: r["대분류"], feat: r["주요 기능"], when: r["이럴 때 추천"],
  target: r["추천 대상"].split(",").map(s => s.trim()).filter(Boolean),
  price: r["요금"], ko: r["한국어 지원"], level: r["난이도"], region: r["국내/해외"],
  maker: r["운영사"], url: r["URL"], added: r["등록일"], checked: r["등록일"], status: r["상태"] || "운영중"
}));
// 각 서비스의 정적 상세 페이지 주소(tools/{slug}.html)용 슬러그. 영문·숫자만 남기고, 겹치면 id를 붙입니다.
{
  const seenSlugs = new Set();
  allTools.forEach((t) => {
    let base = String(t.name).toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
    if (base.length < 2 || !/[a-z]/.test(base)) base = "ai-" + t.id;
    let slug = base;
    if (seenSlugs.has(slug)) slug = base + "-" + t.id;
    seenSlugs.add(slug);
    t.slug = slug;
  });
}
const tools = allTools.filter(t => t.status !== "종료");
const ended = allTools.filter(t => t.status === "종료");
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
  "/* 자동 생성 파일: scripts/build-data.mjs 로 다시 만드세요. */\nwindow.AI_DATA = " + JSON.stringify({ updated, tools, ended, needs, sets, news }, null, 1) + ";\n");

// ---------- RSS 피드(rss.xml) 생성 ----------
// 네이버 서치어드바이저와 구글 모두 rss.xml 이 있으면 콘텐츠 수집·최신화 신호가 좋아집니다.
// data/news.json 을 고치고 이 스크립트를 실행하면 rss.xml 도 함께 갱신됩니다.
const SITE = "https://bookforai.github.io/";
const NEWS_HUB_URL = SITE + "news/index.html";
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
    else if (b.type === "img") {
      if (b.src) parts.push("<figure><img src=\"" + xmlEsc(SITE + String(b.src).replace(/^\/+/, "")) + "\" alt=\"" + xmlEsc(b.alt || "") + "\">" + (b.caption ? "<figcaption>" + xmlEsc(b.caption) + "</figcaption>" : "") + "</figure>");
    }
    else if (b.type === "table") {
      const head = Array.isArray(b.head) ? b.head : [];
      const rows = Array.isArray(b.rows) ? b.rows.filter(Array.isArray) : [];
      const th = head.map((h) => "<th>" + xmlEsc(h) + "</th>").join("");
      const body = rows.map((r) => "<tr>" + r.map((c) => "<td>" + xmlEsc(c) + "</td>").join("") + "</tr>").join("");
      parts.push((b.caption ? "<p><strong>" + xmlEsc(b.caption) + "</strong></p>" : "") + "<table>" + (th ? "<thead><tr>" + th + "</tr></thead>" : "") + "<tbody>" + body + "</tbody></table>");
    }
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

const OG_IMAGE = SITE + "assets/og-cover-fixed.png";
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
    if (b.type === "img") {
      if (!b.src) return "";
      const dim = (b.w ? ' width="' + esc(b.w) + '"' : "") + (b.h ? ' height="' + esc(b.h) + '"' : "");
      return '          <figure class="art-fig"><img src="../' + esc(String(b.src).replace(/^\/+/, "")) + '" alt="' + esc(b.alt || "") + '"' + dim + ' loading="lazy" decoding="async">' + (b.caption ? "<figcaption>" + esc(b.caption) + "</figcaption>" : "") + "</figure>";
    }
    if (b.type === "table") {
      const head = Array.isArray(b.head) ? b.head : [];
      const rows = Array.isArray(b.rows) ? b.rows.filter(Array.isArray) : [];
      const thead = '<tr>' + head.map((h) => '<th scope="col">' + esc(h) + "</th>").join("") + "</tr>";
      const tbody = rows.map((r) => '            <tr><th scope="row">' + esc(r[0] == null ? "" : r[0]) + "</th>" + r.slice(1).map((c, i) => '<td data-label="' + esc(head[i + 1] == null ? "" : head[i + 1]) + '">' + esc(c == null ? "" : c) + "</td>").join("") + "</tr>").join("\n");
      return "        <div class=\"table-wrap\">\n          <table class=\"tbl tbl-art\">" + (b.caption ? "<caption>" + esc(b.caption) + "</caption>" : "") + "\n            <thead>" + thead + "</thead>\n            <tbody>\n" + tbody + "\n            </tbody>\n          </table>\n        </div>";
    }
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
    '            <div class="tool-links"><a class="promo-more" href="../tools/' + esc(t.slug || "") + '.html">상세 페이지 →</a> <a class="promo-more" href="' + esc(t.url) + '" target="_blank" rel="noopener nofollow" data-tool-out="' + t.id + '">공식 사이트 →</a></div>',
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
    { nav: "", href: "tools/index.html", text: "서비스별 상세 목록", plain: true },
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
    { nav: "", href: "news/index.html", text: "AI 소식·팁 허브", plain: true },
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
      const cur = it.nav && it.nav === active ? ' class="on" aria-current="page"' : "";
      const badge = it.badge ? '<span class="nav-badge" data-saved-count="nav" hidden></span>' : "";
      const dnav = it.plain ? "" : ' data-nav="' + it.nav + '"';
      out.push('    <a href="' + prefix + it.href + '"' + dnav + cur + ">" + it.text + badge + "</a>");
    });
  });
  out.push("  </nav>");
  out.push('  <p class="side-foot"><a href="' + prefix + 'about.html">소개</a> · <a href="' + prefix + 'editorial-policy.html">편집 기준</a> · <a href="' + prefix + 'contact.html">문의</a> · <a href="' + prefix + 'terms.html">이용약관</a> · <a href="' + prefix + 'privacy.html">개인정보</a> · <a href="' + prefix + 'tools/index.html">전체 목록</a> · <a href="' + prefix + 'news/index.html">AI 소식 허브</a> · <a href="' + prefix + 'rss.xml">RSS</a></p>');
  out.push("</aside>");
  out.push('<div class="side-backdrop" id="sideBackdrop"></div>');
  return out;
}

/* 하단 공통 푸터: 신뢰 페이지(소개·편집 기준·문의·개인정보)와 전체 목록으로 어디서든 이어집니다. */
function footHtml(prefix) {
  return [
    '<footer class="foot">',
    '  <div class="wrap">',
    "    <p>AI 대백과사전 · 목록 갱신일 " + updated + " · 서비스별 확인일은 각 상세 페이지에 표시합니다. 요금과 기능은 자주 바뀌므로 사용 전에 각 서비스 공식 사이트에서 확인해 주세요.</p>",
    '    <p class="foot-links"><a href="' + prefix + 'about.html">사이트 소개</a> · <a href="' + prefix + 'editorial-policy.html">편집 기준</a> · <a href="' + prefix + 'tools/index.html">AI 서비스 전체 목록</a> · <a href="' + prefix + 'news/index.html">AI 소식·팁 허브</a> · <a href="' + prefix + 'contact.html">문의·제보</a> · <a href="' + prefix + 'terms.html">이용약관</a> · <a href="' + prefix + 'privacy.html">개인정보처리방침</a> · <a href="' + prefix + 'rss.xml">RSS</a></p>',
    '    <p class="foot-since">Since Dec 14, 2026</p>',
    '    <p class="foot-copy">© 2026 AI 대백과사전. All rights reserved.</p>',
    "  </div>",
    "</footer>"
  ];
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
  footHtml("../").forEach((line) => out.push(line));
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
keep.add("index.html");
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
writeFileSync(new URL("index.html", newsDir), renderNewsHub());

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
  footHtml("../").forEach((line) => out.push(line));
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
    "        <li><b>한국어 지원</b> — 한국어로 질문하고 한국어 답을 받을 수 있는지 확인하세요. 한국어 중심으로 쓸 거라면 뤼튼·에이닷올 같은 국내 서비스도 함께 비교해 보세요.</li>",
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
    // title(메타·프리뷰)에는 바뀌는 구독료 개수를 넣지 않는다(본문 h1·lead에만 표기).
    title: "AI 구독료 절약 계산기 — 유료 AI 구독료와 무료 대안",
    h1: "AI 구독료 절약 계산기 — 유료 AI " + subs.length + "개 구독료와 무료 대안",
    desc: "유료 AI 구독료를 원화로 비교하고, 무료·부분무료 대안으로 바꿀 때 아끼는 돈을 계산해 드립니다.",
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

// ---------- AI 서비스 상세 정적 페이지(tools/{slug}.html) + 전체 목록 허브(tools/index.html) ----------
// 애드센스 '가치가 별로 없는 콘텐츠' 보완: 193개 서비스 각각에 고유한 정적 설명 페이지를 만듭니다.
// data/tools.csv 를 고치고 이 스크립트를 실행하면 새 서비스도 자동으로 페이지가 생깁니다.
const CATEGORY_META = {
  "대화형 AI": { slug: "chat", desc: "질문과 답변, 글쓰기, 요약, 번역까지 한 창에서 처리하는 범용 대화형 AI 서비스입니다.", tip: "한국어 지원과 무료 여부를 먼저 보고, 긴 자료를 다룰 때는 입력 길이에 여유가 있는 서비스를 고르세요." },
  "AI 검색·리서치": { slug: "search", desc: "출처를 함께 보여 주거나 최신 정보를 찾아 정리해 주는 검색·리서치 특화 AI입니다.", tip: "중요한 사실은 답변에 붙은 출처 원문을 직접 열어 확인하는 습관이 좋습니다." },
  "글쓰기·번역": { slug: "writing", desc: "문장 다듬기, 번역, 교정, 카피라이팅처럼 글 자체를 다루는 AI 서비스입니다.", tip: "원문의 뜻을 유지하려면 용어집이나 말투 예시를 함께 주는 것이 좋습니다." },
  "이미지 생성·편집": { slug: "image", desc: "텍스트 설명으로 이미지를 만들거나 사진을 보정·편집하는 AI입니다.", tip: "원하는 구도·스타일·비율을 구체적으로 적을수록 결과가 안정적입니다." },
  "영상 생성·편집": { slug: "video", desc: "장면을 만들고 자막·더빙·편집을 돕는 영상 AI 서비스입니다.", tip: "무료 플랜의 워터마크·길이 제한·상업적 이용 조건을 먼저 확인하세요." },
  "음성·음악": { slug: "audio", desc: "음성 합성, 녹음 정리, 음악·효과음 생성 등 소리를 다루는 AI입니다.", tip: "목소리 복제와 음원 사용 권리는 서비스마다 조건이 다르므로 이용 약관을 확인하세요." },
  "프레젠테이션·디자인": { slug: "design", desc: "슬라이드, 포스터, 그래픽을 자동으로 만들어 주는 디자인·발표 AI입니다.", tip: "발표용은 템플릿보다 내용 구조를 먼저 잡고 도구를 쓰면 수정이 쉬워집니다." },
  "업무 생산성": { slug: "work", desc: "문서·회의·일정·이메일 등 반복 업무를 줄여 주는 업무용 AI입니다.", tip: "회의록처럼 민감한 자료는 녹음 동의와 보관 정책을 먼저 확인하세요." },
  "데이터 분석": { slug: "data", desc: "표와 데이터를 읽어 차트·인사이트·예측을 만들어 주는 분석 AI입니다.", tip: "분석 결과의 수치는 원본 데이터와 한 번 대조해 보는 것이 안전합니다." },
  "코딩·개발": { slug: "coding", desc: "코드 작성, 리뷰, 디버깅, 개발 보조에 쓰는 AI 서비스입니다.", tip: "생성된 코드는 실행 전에 검토하고, 비밀키·고객 데이터를 입력하지 마세요." },
  "AI 에이전트": { slug: "agent", desc: "목표를 주면 스스로 계획을 세워 검색·화면 조작·작업 실행까지 맡아 주는 AI 에이전트입니다.", tip: "결제·삭제·전송처럼 되돌리기 어려운 동작은 승인 절차를 걸어 두는 것이 좋습니다." },
  "자동화·워크플로": { slug: "automation", desc: "여러 서비스의 작업을 연결해 조건에 따라 자동으로 실행하는 워크플로 도구입니다.", tip: "처음에는 알림만 보내는 간단한 흐름부터 만들어 동작을 확인하세요." },
  "예약·예매": { slug: "booking", desc: "식당·병원·숙소·공연 예약과 예매를 AI가 대신 찾고 처리해 주는 서비스입니다.", tip: "결제 전 최종 예약 내역과 취소 규정을 꼭 확인하세요." },
  "여행·여가": { slug: "travel", desc: "일정 짜기, 맛집·명소 찾기, 여가 활동을 돕는 여행·레저 AI입니다.", tip: "영업시간·운영 여부처럼 바뀌는 정보는 공식 지도나 예약처에서 한 번 더 확인하세요." },
  "교육·학습": { slug: "edu", desc: "문제 풀이, 학습 계획, 외국어 공부를 도와주는 교육용 AI입니다.", tip: "정답만 받기보다 풀이 과정을 설명해 달라고 요청하면 학습에 더 도움이 됩니다." },
  "마케팅·SNS": { slug: "marketing", desc: "광고 문구, SNS 콘텐츠, 트렌드 분석 등 마케팅을 돕는 AI입니다.", tip: "과장·허위 표현과 타사 상표 사용은 피하고, 게시 전에 사실을 확인하세요." },
  "모델·개발 플랫폼": { slug: "platform", desc: "AI 모델을 직접 돌리거나 API로 불러 쓰는 개발자용 플랫폼입니다.", tip: "무료 사용량과 API 요금, 데이터 학습 정책을 비교해 고르세요." },
  "AI 정보 수집처": { slug: "directory", desc: "새로운 AI 서비스와 소식을 발견하고 정리해 주는 정보 사이트·커뮤니티입니다.", tip: "소개 글의 날짜와 공식 발표를 함께 확인하면 오래된 정보를 걸러 낼 수 있습니다." }
};
const catList = [...new Set(tools.map((t) => t.cat))];
const catSlugOf = (c) => (CATEGORY_META[c] && CATEGORY_META[c].slug) || ("cat-" + (catList.indexOf(c) + 1));
const toolsHubUrl = SITE + "tools/index.html";
const toolUrl = (t) => SITE + "tools/" + t.slug + ".html";

/* =====================================================================
   v85: 애드센스 재심사('가치가 별로 없는 콘텐츠') 대응 — 얇은 자동 생성 페이지 정리
   - 핵심 대표 AI 서비스(CORE_INDEX_NAMES)만 <meta name="robots" content="index, follow, ...">
     + sitemap.xml 포함으로 두고, 나머지 서비스 상세 페이지(tools/*.html)와 종료 기록 페이지는
     파일을 지우지 않은 채 <meta name="robots" content="noindex, follow">로 두고 sitemap.xml에서 뺍니다.
   - 사이트 안 링크·탐색·검색은 그대로 작동하며, 매일 최신화 루틴이 이 스크립트를 돌려도 규칙이 유지됩니다.
   - 새 핵심 서비스를 검색에 노출하려면 아래 목록에 '서비스명'(data/tools.csv 서비스명과 똑같이)을 추가하세요.
   ===================================================================== */
const CORE_INDEX_NAMES = [
  // 대화형 AI
  "ChatGPT", "Claude", "Gemini", "Microsoft Copilot", "Grok", "DeepSeek", "뤼튼(wrtn)",
  // AI 검색·리서치
  "Perplexity", "NotebookLM",
  // 글쓰기·번역
  "DeepL",
  // 이미지 생성·편집
  "Midjourney", "Adobe Firefly",
  // 영상 생성·편집
  "Runway", "Google Veo(Flow)",
  // 음성·음악
  "ElevenLabs", "Suno", "Typecast",
  // 프레젠테이션·디자인
  "Canva", "Gamma",
  // 업무 생산성
  "Notion AI", "클로바노트",
  // 데이터 분석
  "Julius AI",
  // 코딩·개발
  "Cursor", "GitHub Copilot", "Claude Code", "v0",
  // AI 에이전트
  "Manus",
  // 자동화·워크플로
  "Zapier", "n8n",
  // 모델·개발 플랫폼
  "Hugging Face"
];
const CORE_INDEX_SET = new Set(CORE_INDEX_NAMES);
const isCoreIndex = (t) => CORE_INDEX_SET.has(t.name);
const coreIndexTools = tools.filter(isCoreIndex);
const missingCoreIndex = CORE_INDEX_NAMES.filter((n) => !coreIndexTools.some((t) => t.name === n));

/* =====================================================================
   v69: 서비스 상세 페이지 문장 생성 풀 (애드센스 '가치가 별로 없는 콘텐츠' 보완)
   - 같은 문장이 203개 페이지에서 되풀이되지 않도록, 실제 메타데이터 + 결정적 해시 +
     균등 분배(pickFrom)로 문장을 만들고, 분류별 체크리스트·프롬프트·주의점을 따로 둡니다.
   - 글로벌 풀(요금·한국어·난이도 등)의 문장은 서비스명을 넣어 페이지마다 고유하게 만듭니다.
   ===================================================================== */
function fnv1a(str) {
  let h = 0x811c9dc5;
  const s = String(str || "");
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}
/* 풀에서 아직 덜 쓰인 후보를 고릅니다. 해시로 시작 위치를 정하고 사용 횟수가 가장 적은 후보를 택해 페이지 간 균등하게 나눕니다. */
const _poolUse = new Map();
function pickFrom(key, pool, seed) {
  if (!pool || !pool.length) return "";
  if (pool.length === 1) return pool[0];
  const start = fnv1a(seed + "|" + key) % pool.length;
  const used = _poolUse.get(key) || new Array(pool.length).fill(0);
  let best = start, bestN = Infinity;
  for (let k = 0; k < pool.length; k++) {
    const i = (start + k) % pool.length;
    if (used[i] < bestN) { bestN = used[i]; best = i; }
  }
  used[best]++;
  _poolUse.set(key, used);
  return pool[best];
}
/* 목록(예: 칼럼)에서 아직 가장 적게 쓴 항목 k개를 고릅니다. */
function pickIndexes(key, n, k, seed) {
  const used = _poolUse.get(key) || new Array(n).fill(0);
  const start = n ? fnv1a(seed + "|" + key) % n : 0;
  const picked = [];
  const taken = new Set();
  for (let step = 0; step < k && step < n; step++) {
    let best = -1, bestN = Infinity;
    for (let j = 0; j < n; j++) {
      const i = (start + j) % n;
      if (taken.has(i)) continue;
      if (used[i] < bestN) { bestN = used[i]; best = i; }
    }
    if (best < 0) break;
    taken.add(best); used[best]++; picked.push(best);
  }
  _poolUse.set(key, used);
  return picked;
}
const KO_VALUE = { "O": "지원", "△": "일부 지원", "X": "영어 위주" }; // 표·값 자리용 짧은 표기

/* 분류별 편집자 한 줄 안내·체크리스트·첫 요청 예시·주의점·시나리오 한 단계.
   체크리스트는 35자 안팎의 짧은 문장으로 두어 같은 분류 페이지에서 반복되어도 부담이 없습니다.
   주의점·시나리오·프롬프트는 분류마다 여러 변주를 두어 균등하게 나눠 씁니다. */
const CATEGORY_KIT = {
  "대화형 AI": {
    editor: "질문·글쓰기·요약을 한 창에서 끝내고 싶을 때 먼저 보는 분류입니다. 한국어 지원과 무료 범위가 넓어 첫 AI로 무난합니다.",
    checks: ["원하는 길이·말투·형식을 문장으로 지시", "긴 자료는 첨부·붙여넣기가 되는지 확인"],
    prompts: [
      "지금 내 업무 중 반복되는 일 하나를 3줄로 적어 줄게. 이 일을 어떻게 나눠 맡기면 좋을지 순서대로 알려 줘.",
      "아래 글을 30자 제목 3개와 3줄 요약으로 정리해 줘. 말투는 공손하게.",
      "내가 쓴 답장을 더 짧고 정중하게 고쳐 줘. 바꾼 이유도 한 줄씩 알려 줘."
    ],
    caution: [
      "답변에 출처가 없는 경우가 있으니, 중요한 사실은 공식 자료로 한 번 더 확인하고 개인정보는 넣지 마세요.",
      "긴 대화에서는 앞의 조건을 잊을 수 있으니, 필요한 조건은 다시 한 번 적어 주는 것이 좋습니다."
    ],
    step: "질문 하나를 넣어 답의 형식을 본 뒤, 조건(말투·분량·예시)을 덧붙여 다시 요청합니다."
  },
  "AI 검색·리서치": {
    editor: "출처를 붙여 최신 정보를 찾고 정리하는 분류입니다. 사실 확인이 필요한 조사·논문·시장 자료에 강합니다.",
    checks: ["답변에 붙은 출처 링크를 직접 열어 확인", "최신 날짜 기준으로 검색되도록 기간 지정"],
    prompts: [
      "이 주제의 최근 3개월 동향을 신뢰할 수 있는 출처 링크와 함께 표로 정리해 줘.",
      "아래 주장을 뒤집어 줄 반대 근거가 있는지 찾아 보고, 각 근거의 출처를 붙여 줘.",
      "이 논문의 핵심 주장·방법·한계를 5줄 이내로 요약하고 원문 쪽을 함께 적어 줘."
    ],
    caution: [
      "검색 결과의 요약은 원문과 다를 수 있으니, 인용할 문장은 출처 페이지에서 직접 확인하세요.",
      "날짜가 오래된 글도 섞이므로, 발표 시점을 보고 최신 정보인지 가려서 쓰세요."
    ],
    step: "궁금한 것을 질문으로 적고, 답변 아래 출처 링크를 열어 근거를 확인합니다."
  },
  "글쓰기·번역": {
    editor: "번역·교정·카피 문장을 다듬는 분류입니다. 번역은 원문의 말투를 정해 줄 때 품질이 오릅니다.",
    checks: ["용어집·존댓말 기준을 미리 알려 주기", "결과를 원문과 나란히 놓고 검수"],
    prompts: [
      "아래 문장을 자연스러운 비즈니스 한국어로 번역하고, 직역과 의역 중 어느 쪽인지 밝혀 줘.",
      "이 글의 맞춤법·띄어쓰기를 고치고, 바뀐 부분을 표로 알려 줘.",
      "이 상품의 장점 3개를 한 줄 문구로 다듬어 줘. 과장 표현은 빼 줘."
    ],
    caution: [
      "고유명사와 수치는 번역이 틀리기 쉬우니, 계약서·공문은 원문과 대조하는 단계를 꼭 두세요.",
      "번역문을 그대로 제출하기 전에 말투가 대상 독자에 맞는지 한 번 더 읽어 보세요."
    ],
    step: "번역하거나 다듬을 문장을 넣고, 말투와 용어 기준을 함께 적어 요청합니다."
  },
  "이미지 생성·편집": {
    editor: "텍스트로 그림을 만들고 사진을 보정하는 분류입니다. 무료 한도와 워터마크·상업 이용 조건을 먼저 봅니다.",
    checks: ["비율·화풍·금지 요소를 문장으로 적기", "무료 한도·워터마크·상업 이용 범위 확인"],
    prompts: [
      "가을 카페 신메뉴 홍보용 이미지를 1:1 비율로 만들어 줘. 따뜻한 색감, 글자 없음, 빈 공간은 오른쪽 위로.",
      "이 사진의 배경을 지우고 인물만 남긴 뒤, 밝은 회색 배경으로 바꿔 줘.",
      "이 그림과 비슷한 분위기의 썸네일 3안을 만들어 주고, 각각의 프롬프트도 함께 적어 줘."
    ],
    caution: [
      "인물 얼굴·브랜드 로고는 초상권·상표 문제가 될 수 있으니, 실제 인물이나 로고를 흉내 내지 마세요.",
      "결과물을 상업적으로 쓰기 전에 서비스의 상업 이용 가능 여부와 워터마크 조건을 확인하세요."
    ],
    step: "원하는 장면·화풍·비율을 적어 이미지를 만든 뒤, 마음에 드는 한 장을 골라 문장을 고쳐 다시 만듭니다."
  },
  "영상 생성·편집": {
    editor: "장면을 만들거나 자막·더빙·편집을 돕는 분류입니다. 무료 플랜의 길이·워터마크·상업 이용 조건이 핵심입니다.",
    checks: ["영상 길이·비율·자막 유무 확인", "무료 플랜 워터마크·길이 제한 확인"],
    prompts: [
      "30초 세로형 숏폼 영상 장면을 3개로 나눠 적어 줘. 첫 장면은 후킹 문장으로 시작해 줘.",
      "이 영상에서 말이 느린 부분을 잘라내는 편집안을 타임코드와 함께 알려 줘.",
      "이 대본으로 자막과 장면 설명을 붙인 스토리보드 표를 만들어 줘."
    ],
    caution: [
      "무료 플랜에서 만든 영상의 워터마크·해상도·상업 이용 조건은 플랜마다 다르니 게시 전에 확인하세요.",
      "음성·얼굴을 합성한 영상은 초상권과 표시 의무가 있을 수 있으니, 실제 인물을 흉내 낼 때 주의하세요."
    ],
    step: "만들려는 영상의 길이와 비율을 정하고, 장면 설명을 2~3개로 나눠 차례로 만들어 붙여 봅니다."
  },
  "음성·음악": {
    editor: "내레이션·더빙·음악 생성 등 소리를 다루는 분류입니다. 목소리 복제와 음원 사용 조건을 꼭 봅니다.",
    checks: ["목소리 복제·음원 상업 이용 권리 확인", "원하는 억양·속도·감정을 문장으로 적기"],
    prompts: [
      "이 대본을 차분한 뉴스 앵커 톤으로 읽어 주고, 문단 사이에 1초 쉼을 넣어 줘.",
      "잔잔한 어쿠스틱 기타 중심의 30초 배경음악을 만들어 줘. 가사는 없어.",
      "이 녹음에서 잡음을 줄이고 목소리만 남겨 줘."
    ],
    caution: [
      "유명 가수·배우의 목소리나 저작권 있는 멜로디를 복제하는 것은 위험하니 피하세요.",
      "음원을 수익화 콘텐츠에 쓸 때는 서비스의 수익화 허용 범위를 꼭 확인하세요."
    ],
    step: "읽을 대본이나 만들 곡의 분위기를 적어 첫 결과를 듣고, 속도·톤을 조정해 다시 만듭니다."
  },
  "프레젠테이션·디자인": {
    editor: "슬라이드·카드뉴스·포스터를 빠르게 만드는 분류입니다. 내용 구조를 먼저 잡고 도구를 쓰면 수정이 쉽습니다.",
    checks: ["발표 목적·장수·대상 청중 먼저 정하기", "사용할 템플릿·브랜드 색상 지정"],
    prompts: [
      "10장짜리 사내 교육용 슬라이드 목차를 만들어 줘. 한 장에 메시지 하나씩.",
      "이 글을 카드뉴스 6장으로 바꿔 줘. 각 장에 제목과 2줄 설명.",
      "이 발표자료의 어색한 문장을 다듬고, 제목을 더 짧게 바꿔 줘."
    ],
    caution: [
      "무료 템플릿과 폰트는 상업 이용 가능한지 라이선스를 확인하고 쓰세요.",
      "자동으로 채워진 수치나 도표가 맞는지 원본 자료와 대조해 보세요."
    ],
    step: "발표 주제와 장수를 정해 초안을 만들고, 마음에 드는 템플릿을 골라 문장을 다듬습니다."
  },
  "업무 생산성": {
    editor: "회의록·일정·문서 정리처럼 반복 업무를 줄이는 분류입니다. 민감한 자료의 보관 정책을 먼저 봅니다.",
    checks: ["회의 녹음 동의·자료 보관 정책 확인", "한국어 회의록 품질·요약 길이 정하기"],
    prompts: [
      "이 회의 녹음을 안건·결정 사항·할 일로 나눠 정리하고, 담당자와 기한을 표로 뽑아 줘.",
      "이 메일 스레드를 3줄 요약하고, 내가 답장해야 할 일만 뽑아 줘.",
      "이번 주 일정에서 시간이 비는 곳을 찾아 집중 작업 시간을 제안해 줘."
    ],
    caution: [
      "고객 이름·계약 조건이 담긴 회의록은 서비스의 데이터 학습·보관 정책을 확인한 뒤 올리세요.",
      "자동으로 만든 회의록은 결정 사항과 담당자가 맞는지 한 번 읽고 공유하세요."
    ],
    step: "정리할 회의·문서를 넣고, 원하는 형식(안건·결정·할 일)을 지정해 요약을 받습니다."
  },
  "데이터 분석": {
    editor: "표와 데이터를 읽어 차트와 인사이트를 만들어 주는 분류입니다. 수치는 원본과 대조하는 습관이 필요합니다.",
    checks: ["열 이름·단위·결측값을 먼저 확인", "원본 파일의 개인정보 열은 지우고 올리기"],
    prompts: [
      "이 표에서 월별 매출 추이를 꺾은선 그래프로 그리고, 눈에 띄는 변화 3가지를 알려 줘.",
      "이 표의 지역별 평균을 구하고, 상위 5곳을 막대그래프로 보여 줘.",
      "이 데이터에서 이상치가 의심되는 행을 찾아 이유와 함께 표로 정리해 줘."
    ],
    caution: [
      "분석 결과의 숫자가 원본과 맞는지 표본 몇 개를 직접 계산해 대조해 보세요.",
      "개인정보가 들어 있는 원본 데이터는 열을 지우거나 익명화한 뒤 올리세요."
    ],
    step: "분석할 표 파일을 올리고, 알고 싶은 질문을 한 문장으로 적어 결과를 확인합니다."
  },
  "코딩·개발": {
    editor: "코드 작성·수정·리뷰를 돕는 분류입니다. 생성된 코드는 직접 검토하고 비밀 정보는 넣지 않습니다.",
    checks: ["비밀키·고객 데이터·내부 코드 유출 주의", "생성된 코드는 실행 전에 직접 검토"],
    prompts: [
      "이 함수가 왜 느린지 원인을 찾고, 더 빠른 버전으로 고쳐 줘. 바뀐 부분을 설명해 줘.",
      "이 오류 메시지의 원인과 해결 순서를 단계별로 알려 줘.",
      "이 컴포넌트에 로딩 상태와 오류 처리를 추가해 줘. 기존 스타일은 유지해 줘."
    ],
    caution: [
      "생성된 코드는 실행 전에 검토하고, 비밀키·고객 데이터·내부 코드를 입력하지 마세요.",
      "코드가 그럴듯해 보여도 라이선스나 보안 문제가 있을 수 있으니, 실제 서비스에 넣기 전에 확인하세요."
    ],
    step: "작업할 코드나 오류 메시지를 붙여 넣고, 원하는 결과와 제약 조건을 함께 적어 요청합니다."
  },
  "AI 에이전트": {
    editor: "목표를 주면 스스로 계획을 세워 검색·조작·실행까지 맡는 분류입니다. 되돌리기 어려운 동작은 승인을 걸어 둡니다.",
    checks: ["결제·삭제·전송은 승인 단계 두기", "에이전트에게 넘길 권한 범위 먼저 정하기"],
    prompts: [
      "이번 주에 읽은 기사를 찾아 5개로 요약하고, 제목과 링크를 표로 정리해 줘.",
      "이 메일 목록에서 답장이 필요한 것만 골라 초안을 써 주고, 보내기 전에 나에게 확인해 줘.",
      "매일 아침 8시에 어제 매출 표를 요약해 알려 주는 작업을 만들어 줘."
    ],
    caution: [
      "결제·삭제·메일 전송처럼 되돌리기 어려운 동작은 반드시 사람 승인을 거치게 설정하세요.",
      "에이전트에 연결한 계정의 권한이 무엇인지 먼저 확인하고, 필요한 범위만 허용하세요."
    ],
    step: "맡길 일을 한 문장으로 적고, 에이전트가 세운 계획을 확인한 뒤 실행을 허용합니다."
  },
  "자동화·워크플로": {
    editor: "여러 서비스의 작업을 조건에 따라 이어 주는 분류입니다. 알림만 보내는 간단한 흐름부터 만들기 좋습니다.",
    checks: ["알림만 보내는 단순 흐름으로 먼저 시험", "연결한 앱의 계정 권한·요금 한도 확인"],
    prompts: [
      "새로 들어온 문의 메일을 슬랙 채널에 요약해 알려 주는 흐름을 짜 줘.",
      "구글 폼 응답이 오면 스프레드시트에 기록하고 담당자에게 메일을 보내는 자동화를 만들어 줘.",
      "이 흐름이 실패할 때 나에게 알림이 오도록 재시도와 오류 처리를 붙여 줘."
    ],
    caution: [
      "처음에는 알림만 보내는 흐름으로 만들어, 잘 도는지 확인한 뒤 결제·삭제 같은 동작을 붙이세요.",
      "자동화가 반복 실행되며 돈이 나갈 수 있으니, 실행 횟수와 요금 한도를 먼저 확인하세요."
    ],
    step: "자동화할 조건(무엇이 생기면)과 동작(무엇을 할지)을 나눠 적고, 첫 단계부터 연결합니다."
  },
  "예약·예매": {
    editor: "식당·병원·숙소·공연 예약과 예매를 대신 찾아 주는 분류입니다. 결제 전 최종 내역과 취소 규정을 봅니다.",
    checks: ["결제 전 예약 날짜·인원·취소 규정 확인", "대신 결제하는 범위(한도) 설정"],
    prompts: [
      "이번 주말 저녁 7시에 4명이 앉을 수 있는 강남 근처 식당 후보를 3곳 찾아 줘.",
      "다음 달 첫째 주 금요일 부산행 기차표를 아침 8시 이후 출발로 찾아 줘.",
      "이 예약의 취소 마감이 언제인지 확인해 알려 줘."
    ],
    caution: [
      "결제나 예약 확정 전에 날짜·인원·금액과 취소 규정을 직접 한 번 더 확인하세요.",
      "예약 대행에 맡기더라도 결제 한도와 개인정보 제공 범위를 미리 정해 두세요."
    ],
    step: "찾을 날짜·인원·조건을 적어 후보를 받고, 마음에 드는 곳을 골라 예약 조건을 확인합니다."
  },
  "여행·여가": {
    editor: "여행 일정과 현지 맛집·명소를 찾아 주는 분류입니다. 바뀌는 영업시간은 공식 지도에서 확인합니다.",
    checks: ["영업시간·휴무일은 공식 지도에서 재확인", "이동 동선과 소요 시간을 함께 확인"],
    prompts: [
      "도쿄 3박 4일 일정을 짜 줘. 아침은 가볍게, 오후는 미술관 위주로.",
      "이 동네에서 걸어갈 수 있는 점심 맛집을 3곳 추천하고, 영업시간을 적어 줘.",
      "이 일정의 이동 시간을 지도 기준으로 바꿔 보고, 무리한 날을 알려 줘."
    ],
    caution: [
      "영업시간과 가격처럼 자주 바뀌는 정보는 공식 지도·예약처에서 한 번 더 확인하세요.",
      "예약이 필요한 곳은 AI가 알려 준 정보만 믿지 말고 공식 사이트에서 직접 예약하세요."
    ],
    step: "여행지와 날짜, 원하는 분위기를 적고, 짜인 일정을 하루씩 다듬어 저장합니다."
  },
  "교육·학습": {
    editor: "문제 풀이·학습 계획·외국어 공부를 돕는 분류입니다. 정답보다 풀이 과정을 설명해 달라고 요청할 때 더 유용합니다.",
    checks: ["정답 대신 풀이 과정을 설명해 달라고 요청", "연령·수준에 맞는지, 과제 규정 확인"],
    prompts: [
      "이 문제를 초등 4학년이 이해할 수 있게 단계별로 설명해 줘.",
      "하루 20분씩 일주일 영어 회화 연습 계획을 짜 줘. 주제와 예문도 함께.",
      "내 답안에서 틀린 이유를 짚어 주고, 비슷한 문제 2개를 내 줘."
    ],
    caution: [
      "학교 과제나 시험에 쓰기 전에 소속 기관의 인용·사용 규정을 확인하세요.",
      "정답이 틀릴 수도 있으니, 풀이 과정을 함께 보여 달라고 요청해 직접 확인하세요."
    ],
    step: "배우고 싶은 주제와 내 수준을 적고, 설명을 들은 뒤 예제 문제로 확인합니다."
  },
  "마케팅·SNS": {
    editor: "광고 문구와 SNS 콘텐츠·캠페인을 돕는 분류입니다. 과장·허위 표현과 타사 상표 사용은 피해야 합니다.",
    checks: ["과장·허위 표현과 타사 상표 사용 피하기", "게시 전 가격·기간·혜택 재확인"],
    prompts: [
      "신제품 출시 SNS 글을 인스타그램용 3줄과 해시태그 5개로 써 줘.",
      "이 광고 문구에서 과장 표현을 찾아 고치고, 근거가 필요한 부분을 표시해 줘.",
      "이번 주 타깃 고객이 반응할 만한 콘텐츠 아이디어를 5개 제안해 줘."
    ],
    caution: [
      "광고 문구의 가격·기간·혜택은 게시 전에 실제 조건과 맞는지 꼭 확인하세요.",
      "타사 상표나 유명인 이미지를 무단으로 쓰면 문제가 되니, 직접 만든 소재를 쓰세요."
    ],
    step: "홍보할 대상과 채널, 말투를 적고, 나온 문구가 사실과 다르지 않은지 다듬습니다."
  },
  "모델·개발 플랫폼": {
    editor: "모델을 직접 돌리거나 API로 불러 쓰는 개발자용 분류입니다. 무료 사용량·API 요금·데이터 정책을 비교합니다.",
    checks: ["무료 사용량·API 호출 요금·속도 한도 확인", "입력 데이터가 학습에 쓰이는지 정책 확인"],
    prompts: [
      "이 두 모델의 가격과 컨텍스트 길이를 표로 비교해 줘.",
      "이 API를 호출해 간단한 챗봇을 만드는 예제 코드를 보여 줘.",
      "무료로 내 PC에서 돌릴 수 있는 모델과 필요한 그래픽카드 메모리를 알려 줘."
    ],
    caution: [
      "무료 사용량과 호출 요금은 자주 바뀌니, 공식 가격 페이지에서 최신 조건을 확인하세요.",
      "입력한 데이터가 학습에 쓰이는지 서비스 정책을 먼저 확인하고, 민감한 데이터는 보내지 마세요."
    ],
    step: "쓸 모델과 목적을 정하고, 간단한 예제 요청으로 응답 속도와 품질을 먼저 비교합니다."
  },
  "AI 정보 수집처": {
    editor: "새 AI 서비스와 순위·소식을 발견하는 정보 사이트·커뮤니티입니다. 소개 글의 날짜와 공식을 함께 봅니다.",
    checks: ["소개 글의 날짜와 공식 발표 함께 확인", "유료 홍보·순위 조작 글 구분해서 보기"],
    prompts: [
      "이번 주 새로 공개된 AI 도구 중 무료로 쓸 수 있는 것만 골라 정리해 줘.",
      "이 도구의 공식 발표 글과 소개 글을 비교해 다른 점을 알려 줘.",
      "최근 한 달 인기 AI 순위를 뽑아 상승 폭이 큰 순으로 정리해 줘."
    ],
    caution: [
      "목록에 올라온 소개 글은 홍보성일 수 있으니, 공식 사이트와 발표 날짜를 함께 확인하세요.",
      "순위나 인기도는 집계 방식에 따라 달라지므로, 여러 곳을 함께 보는 것이 좋습니다."
    ],
    step: "찾고 싶은 AI의 용도나 키워드로 검색하고, 마음에 드는 서비스의 공식 사이트를 열어 확인합니다."
  }
};

/* 분류별 활용 시나리오 한 단계(두 번째 변주) — 분류 안에서 절반씩 나눠 씁니다 */
const CATEGORY_STEP2 = {
  "대화형 AI": "원하는 결과의 예시를 하나 붙여 넣고, 같은 형식으로 다른 주제의 결과를 만들어 달라고 요청합니다.",
  "AI 검색·리서치": "질문을 좁혀 기간·지역·자료 종류를 지정하고, 답변에서 출처가 붙은 문장만 골라 메모합니다.",
  "글쓰기·번역": "짧은 문단 하나로 먼저 시험해 말투를 맞춘 뒤, 긴 원문 전체를 넣어 번역합니다.",
  "이미지 생성·편집": "마음에 드는 결과가 나오면 같은 문장에 더 밝게, 더 단순하게처럼 수정 방향을 덧붙여 다시 만듭니다.",
  "영상 생성·편집": "첫 장면을 먼저 만들어 마음에 드는지 확인한 뒤, 나머지 장면을 이어 붙입니다.",
  "음성·음악": "짧은 문장 하나로 목소리와 분위기를 먼저 들어 보고, 마음에 들면 전체 대본을 넣습니다.",
  "프레젠테이션·디자인": "제목과 목차를 먼저 받아 고친 뒤, 그 목차로 슬라이드 초안을 만듭니다.",
  "업무 생산성": "짧은 회의 하나로 요약 형식을 먼저 맞춰 보고, 자주 쓰는 형식이 잡히면 다른 회의에 똑같이 적용합니다.",
  "데이터 분석": "질문을 하나씩 바꿔 가며 차트 종류와 기준(월별·지역별)을 달리해 결과를 확인합니다.",
  "코딩·개발": "작은 함수 하나로 먼저 시험해 결과를 확인한 뒤, 같은 규칙으로 나머지 코드를 고칩니다.",
  "AI 에이전트": "작은 일 하나를 먼저 맡겨 결과를 보고, 잘 되면 반복 작업으로 넓혀 맡깁니다.",
  "자동화·워크플로": "첫 단계만 연결해 시험 실행을 해 보고, 잘 되면 다음 단계를 붙입니다.",
  "예약·예매": "후보를 2~3곳 받아 가격·거리·취소 규정을 비교한 뒤 최종 예약을 진행합니다.",
  "여행·여가": "일정 초안을 받은 뒤, 하루씩 이동 시간과 영업시간을 확인하며 고칩니다.",
  "교육·학습": "설명을 들은 뒤 내 말로 요약해 보고, 틀린 부분만 다시 설명해 달라고 요청합니다.",
  "마케팅·SNS": "문구 초안 3개를 받아 채널별 길이와 해시태그를 다듬습니다.",
  "모델·개발 플랫폼": "무료 사용량 안에서 간단한 요청 하나를 보내 응답 품질과 속도를 확인합니다.",
  "AI 정보 수집처": "관심 분야의 키워드를 저장해 두고, 새 소식이 올라오는지 주기적으로 확인합니다."
};

/* 요금 유형별 문장 (풀 길이: 무료 6 · 부분무료 12 · 유료 6 → 한 문장이 20개 페이지를 넘지 않음) */
const PRICE_POOL = {
  "무료": [
    (v) => `${v.N} 서비스는 무료로 이용할 수 있는 AI로 정리되어 있습니다. 회원가입이나 결제 없이 핵심 기능을 먼저 써 보려는 분에게 맞고, 무료로 열리는 기능의 범위는 공식 사이트 요금 안내에서 확인하면 됩니다.`,
    (v) => `${v.C} 분류 ${v.catN}개 가운데 요금을 따로 내지 않고 쓸 수 있는 쪽이 ${v.N} 서비스입니다. 무료 범위 안에서 '${v.first}' 기능부터 써 보고 판단해 보세요.`,
    (v) => `${v.N} 서비스의 요금 유형은 무료입니다. 기본 기능에 비용이 붙지 않는 대신, 쓸 수 있는 기능의 범위와 한도는 바뀔 수 있으니 공식 요금 페이지를 다시 확인하는 습관이 좋습니다.`,
    (v) => `돈을 내지 않고도 ${v.N} 서비스를 써 볼 수 있습니다. ${v.when} — 이런 일에 맞는 기능이 무료 범위에 들어 있는지 먼저 살펴보고 시작하세요.`,
    (v) => `무료 요금으로 안내되는 서비스입니다. ${v.N} 서비스가 잘 맞는 용도는 "${v.when}" 쯤이고, 이 일이 반복된다면 다른 유료 옵션과 가격을 함께 견주어 보세요.`,
    (v) => `${v.N} 서비스는 이 사이트에서 '무료'로 분류했습니다. 같은 ${v.C} 분류에 무료로 표시된 서비스가 ${v.samePrice}개 있으니, ${v.N} 서비스 하나만 보지 말고 나란히 비교해 골라도 좋습니다.`
  ],
  "부분무료": [
    (v) => `${v.N} 서비스는 무료로 시작하고 일부 기능·사용량은 유료 플랜에서 여는 부분무료 AI입니다. 무료 요금제가 어디서 한도에 닿는지가 첫 번째로 볼 부분입니다.`,
    (v) => `${v.N} 서비스의 요금 유형은 부분무료입니다. 무료 범위 안에서 먼저 써 보고, 자주 쓰게 되면 유료 플랜의 가격과 추가되는 기능을 비교하면 됩니다.`,
    (v) => `무료 플랜이 있어 가볍게 써 보기 좋은 서비스입니다. ${v.N} 서비스에 돈을 낼 만한지 판단하려면, 무료 한도 안에서 '${v.first}' 기능을 며칠 써 본 뒤 유료 플랜으로 넘어가는 편이 안전합니다.`,
    (v) => `${v.C} 분류에서 흔한 부분무료 구조로, ${v.N} 서비스도 기본은 무료이고 사용량·고급 기능에서 요금이 갈립니다. 결제 전에 공식 사이트의 요금표에서 두 플랜의 차이를 확인하세요.`,
    (v) => `${v.N} 서비스는 '부분무료'로 정리되어 있습니다. 무료로 쓸 수 있는 범위와 유료로 열리는 범위가 나뉘므로, 무료 쪽만으로 원하는 결과가 나오는지 먼저 시험해 보세요.`,
    (v) => `무료 요금제와 유료 요금제를 함께 두는 서비스입니다. ${v.N} 서비스의 무료 한도는 계정·기기·기능에 따라 다를 수 있으니, 가입 화면에 적힌 조건을 기준으로 판단하세요.`,
    (v) => `처음에는 무료지만, 쓰는 양이 늘면 요금이 생기는 부분무료 서비스입니다. ${v.N} 서비스가 맞는 용도인지 "${v.when}" 같은 상황을 떠올리며 먼저 무료 범위로 확인해 보세요.`,
    (v) => `${v.N} 서비스의 요금은 부분무료입니다. 같은 ${v.C} 분류 ${v.catN}개 가운데 ${v.samePrice}개가 이처럼 무료 플랜을 두고 있어, 무료 범위부터 비교해 보기 좋습니다.`,
    (v) => `무료로 써 볼 수 있는 부분이 있으니, ${v.N} 서비스는 결제 전에 직접 써 보고 고르는 쪽이 좋습니다. 유료 플랜 가격은 공식 사이트가 가장 정확합니다.`,
    (v) => `${v.N} 서비스는 일부 기능이 무료로 열려 있고, 더 많이 쓰거나 고급 기능을 쓸 때 유료 플랜이 필요합니다. 먼저 무료로 결과물을 하나 만들어 보고 판단하세요.`,
    (v) => `요금제가 무료와 유료로 나뉜 서비스입니다. ${v.N} 서비스의 무료 플랜에서 되는 일과 안 되는 일을 구분해 두면, 유료 결제를 서두르지 않아도 됩니다.`,
    (v) => `${v.N} 서비스는 부분무료입니다. 유료 플랜에 무엇이 추가되는지는 서비스마다 다르므로, ${v.M}의 공식 요금 안내에서 사용 한도·기능 범위를 꼭 대조해 보세요.`
  ],
  "유료": [
    (v) => `${v.N} 서비스는 처음부터 유료 결제가 필요한 유료 서비스로 정리되어 있습니다. 요금제별 차이와 무료 체험·환불 조건을 공식 사이트에서 확인한 뒤 결정하세요.`,
    (v) => `${v.N} 서비스의 요금 유형은 유료입니다. 무료 플랜 없이 유료 플랜으로 운영되는 쪽이라, 쓸 일이 분명할 때 결제를 고민하는 편이 좋습니다.`,
    (v) => `${v.C} 분류에서 유료로 운영되는 서비스입니다. ${v.N} 서비스에 들일 비용이 아깝지 않은지, "${v.when}" 같은 일이 얼마나 자주 있는지부터 가늠해 보세요.`,
    (v) => `${v.N} 서비스는 유료 요금제만 두고 있습니다. 같은 ${v.C} 분류의 무료·부분무료 대안도 함께 비교해 보고, ${v.N} 서비스가 분명히 나은 부분이 있을 때 결제하세요.`,
    (v) => `유료 결제가 전제인 서비스입니다. 가격·환불·약정 조건은 서비스마다 다르므로 ${v.N} 서비스 공식 사이트의 요금 페이지에서 최종 조건을 확인하세요.`,
    (v) => `${v.N} 서비스의 요금 유형은 유료입니다. 팀·기업 단위 요금이 따로 있을 수 있으니, 개인으로 쓸지 여럿이 쓸지 정한 다음 요금표를 보세요.`
  ]
};

/* 한국어 지원 수준별 문장 (O 10 · △ 6 · X 8) */
const KO_POOL = {
  "O": [
    (v) => `${v.N} 서비스는 한국어를 지원합니다. 한국어로 요청하면 한국어로 답을 받는 흐름 그대로 쓸 수 있습니다.`,
    (v) => `한국어 지원 여부는 '지원'으로 정리했습니다. ${v.N} 서비스는 메뉴와 결과를 한국어로 보며 쓸 수 있는 쪽입니다.`,
    (v) => `${v.N} 서비스는 한국어 UI와 한국어 응답을 지원하는 서비스입니다. 영어 원문 기능명이 함께 나와도 검색·질문은 한국어로 하면 됩니다.`,
    (v) => `한국어로 질문하고 답을 받을 수 있는 서비스입니다. ${v.N} 서비스로 '${v.first}' 기능을 쓸 때도 한국어 문장 그대로 요청해 보세요.`,
    (v) => `한국어를 지원하는 서비스로 정리되어 있어, ${v.N} 서비스를 처음 켜면 언어 설정이 한국어인지 먼저 확인하면 좋습니다.`,
    (v) => `${v.N} 서비스는 한국어 입력과 출력이 되는 서비스입니다. 다만 전문 용어·고유명사는 영어 표기가 섞일 수 있으니 결과를 한 번 읽어 보세요.`,
    (v) => `한국어 지원은 '지원'입니다. ${v.N} 서비스에서 한국어로 요청하고, 원하는 말투(존댓말·반말)를 지정하면 결과가 더 자연스러워집니다.`,
    (v) => `한국어 요청과 결과 확인이 가능한 서비스입니다. 한국어 문서를 다룰 때도 ${v.N} 서비스에 원문을 그대로 넣고 요약을 맡길 수 있습니다.`,
    (v) => `한국어를 지원하는 서비스입니다. ${v.N} 서비스에서 답이 어색하면 한국어 문장을 짧게 나눠 다시 요청해 보세요.`,
    (v) => `${v.N} 서비스는 한국어 지원 서비스로 분류했습니다. 국내 자료·한국어 문서를 다루는 일이라면 이 점이 큰 장점입니다.`
  ],
  "△": [
    (v) => `${v.N} 서비스는 한국어를 일부 지원합니다. 메뉴나 결과의 일부가 영어로 나올 수 있으니, 중요한 조작은 화면의 단어를 확인하며 진행하세요.`,
    (v) => `한국어 지원 수준은 '일부'입니다. ${v.N} 서비스는 한국어로 쓸 수 있는 부분과 영어로 남는 부분이 섞여 있을 수 있습니다.`,
    (v) => `한국어가 일부만 지원되는 서비스입니다. ${v.N} 서비스에서 막힌다면 요청을 영어로 바꾸거나 번역 도구를 옆에 두고 쓰면 편합니다.`,
    (v) => `한국어 일부 지원으로 정리한 서비스입니다. ${v.N} 서비스의 핵심 기능은 영어 기준으로 설명이 더 자세할 수 있습니다.`,
    (v) => `${v.N} 서비스는 한국어 지원이 일부인 쪽입니다. 결과 언어를 한국어로 지정할 수 있는지 설정 화면에서 확인해 보세요.`,
    (v) => `기본 언어가 영어인 부분이 있는 서비스입니다. 한국어만으로 부족하면 ${v.N} 서비스에 한국어와 영어를 함께 적어 요청해 보세요.`
  ],
  "X": [
    (v) => `${v.N} 서비스는 영어 위주로 제공됩니다. 한국어가 필요한 작업이라면 번역 기능을 함께 쓰거나 한국어를 지원하는 대안을 같이 보세요.`,
    (v) => `한국어 지원 수준은 '영어 위주'입니다. ${v.N} 서비스는 영어로 요청할 때 가장 정확하고, 한국어 문장은 번역을 거쳐 넣는 편이 좋습니다.`,
    (v) => `영어 중심의 서비스입니다. ${v.N} 서비스에서 한국어 결과가 필요하면 "answer in Korean"처럼 출력 언어를 분명히 적어 주세요.`,
    (v) => `한국어 메뉴가 없는 서비스로 정리했습니다. ${v.N} 서비스를 쓸 때는 브라우저 번역을 켜 두면 화면을 읽기 수월합니다.`,
    (v) => `${v.N} 서비스는 영어 위주 서비스입니다. 한국어로만 쓰고 싶다면 같은 ${v.C} 분류의 한국어 지원 대안을 함께 비교해 보세요.`,
    (v) => `영어로 쓰는 것이 기본인 서비스입니다. ${v.N} 서비스의 도움말과 문서도 영어 기준이니, 검색할 때는 영어 키워드를 쓰면 잘 찾힙니다.`,
    (v) => `영어 위주로 제공되는 ${v.C} 서비스입니다. ${v.N} 서비스로 한국어 작업을 하려면 결과를 받은 뒤 한국어로 다듬는 단계를 하나 더 두는 것이 좋습니다.`,
    (v) => `한국어 지원은 '영어 위주'로 표시했습니다. ${v.N} 서비스는 영어 입력이 편하지만, 간단한 한국어 질문도 일부 통할 수 있으니 직접 시험해 보세요.`
  ]
};

/* 난이도별 문장 (입문 10 · 중급 8 · 고급 5) */
const LEVEL_POOL = {
  "입문": [
    (v) => `처음 써 보는 분도 바로 시작할 수 있는 입문 난이도입니다. ${v.N} 서비스는 화면에 보이는 안내를 따라가면 첫 요청까지 어렵지 않습니다.`,
    (v) => `난이도는 입문입니다. ${v.N} 서비스는 예시 문장이나 기본 템플릿부터 시작하면 결과의 형식을 익히기 좋습니다.`,
    (v) => `입문 난이도로 정리한 서비스입니다. ${v.N} 서비스는 복잡한 설정 없이 입력창에 원하는 일을 적는 것부터 해 보면 됩니다.`,
    (v) => `${v.N} 서비스는 처음 쓰는 분에게 맞는 입문 단계입니다. 원하는 결과의 예시를 하나 주고 따라 하게 하는 방식이 가장 빠릅니다.`,
    (v) => `기본 조작만 익히면 쓸 수 있는 입문 난이도입니다. ${v.N} 서비스는 첫 화면의 안내와 예시부터 눌러 보세요.`,
    (v) => `어렵지 않게 시작할 수 있는 입문 난이도입니다. ${v.N} 서비스에서 처음에는 예시 문장을 그대로 넣어 결과를 보고, 조금씩 바꿔 보세요.`,
    (v) => `난이도는 입문입니다. ${v.N} 서비스는 한 번에 하나씩 요청하고 결과를 확인하는 식으로 익히면 금방 손에 익습니다.`,
    (v) => `${v.N} 서비스는 입문 난이도의 서비스입니다. 처음 요청은 짧게, 원하는 형식(길이·말투·예시)은 구체적으로 적는 것이 요령입니다.`,
    (v) => `처음 쓰는 분을 위한 입문 난이도입니다. ${v.N} 서비스는 앱이나 웹의 기본 화면에서 대부분의 기능을 눌러 볼 수 있습니다.`,
    (v) => `입문 난이도로 분류했습니다. ${v.N} 서비스로 첫 결과물을 만들 때는 완벽함보다 문장 하나를 고치는 연습을 먼저 해 보세요.`
  ],
  "중급": [
    (v) => `기본 기능에 익숙한 분이 쓰기 좋은 중급 난이도입니다. ${v.N} 서비스는 여러 기능을 조합하거나 설정을 바꿀 때 제값을 합니다.`,
    (v) => `난이도는 중급입니다. ${v.N} 서비스는 자주 쓰는 기능을 묶어 반복 작업으로 만들어 두면 같은 결과를 더 빠르게 얻을 수 있습니다.`,
    (v) => `중급 난이도로 정리한 서비스입니다. ${v.N} 서비스는 템플릿·프롬프트·옵션을 조금씩 조정해 가며 익히는 편이 좋습니다.`,
    (v) => `${v.N} 서비스는 기본 기능을 한 번 써 본 뒤 본격적으로 쓰기 좋은 중급 단계입니다. 설정 화면의 옵션을 하나씩 바꿔 보며 차이를 익히세요.`,
    (v) => `어느 정도 익숙해진 뒤에 쓰기 좋은 중급 난이도입니다. ${v.N} 서비스는 한 번의 요청보다 여러 단계로 나눠 시키는 편이 결과가 좋습니다.`,
    (v) => `중급 단계의 서비스입니다. ${v.N} 서비스는 기능이 많으니, 먼저 자주 쓸 기능 2~3개만 정해 두고 익히면 부담이 적습니다.`,
    (v) => `난이도는 중급입니다. ${v.N} 서비스는 결과를 고치는 작업(재요청·수정)을 반복하며 자기만의 요청 문장을 만들어 가면 편해집니다.`,
    (v) => `기본 사용법을 넘어 활용도를 높이려는 분에게 맞는 중급 난이도입니다. ${v.N} 서비스는 템플릿이나 단축 기능을 알아 두면 빨라집니다.`
  ],
  "고급": [
    (v) => `설정·연동·API까지 다루는 고급 난이도입니다. ${v.N} 서비스는 기존 업무 흐름에 맞춰 동작을 세밀하게 조정할 때 힘을 냅니다.`,
    (v) => `난이도는 고급입니다. ${v.N} 서비스는 계정 권한·연동·요금 한도를 먼저 이해한 뒤 도입하는 편이 안전합니다.`,
    (v) => `고급 난이도로 정리한 서비스입니다. ${v.N} 서비스는 공식 문서를 펴 놓고 하나씩 설정하며 익히는 방식이 잘 맞습니다.`,
    (v) => `${v.N} 서비스는 고급 단계의 서비스입니다. 설정값이나 연동 방식이 결과에 크게 영향을 주니, 작은 예제로 먼저 시험해 보세요.`,
    (v) => `개발자나 운영 담당자에게 맞는 고급 난이도입니다. ${v.N} 서비스는 API 키·권한·비용 한계를 미리 정해 두고 쓰면 예측이 쉽습니다.`
  ]
};

/* 활용 시나리오 2단계: 난이도별 (서비스명·대표 기능을 넣어 페이지마다 고유) */
const LEVEL_STEP_POOL = {
  "입문": [
    (v) => `${v.N} 서비스에서 '${v.first}' 기능을 먼저 열고, 안내된 예시 문장에 내 상황을 한두 줄 덧붙여 요청해 봅니다.`,
    (v) => `${v.N} 서비스 첫 화면에서 '${v.first}' 기능을 찾아 예시 버튼을 눌러 결과를 봅니다. 마음에 들면 같은 요청에 조건을 덧붙입니다.`,
    (v) => `${v.N} 서비스의 기본 템플릿으로 '${v.first}' 결과물을 하나 만든 뒤, 원하는 형식을 말로 덧붙여 다시 요청합니다.`
  ],
  "중급": [
    (v) => `${v.N} 서비스에서 '${v.first}' 기능을 기본값 그대로 써 보고, 설정을 하나씩 바꿔 가며 결과가 어떻게 달라지는지 비교합니다.`,
    (v) => `${v.N} 서비스의 '${v.first}' 기능에 자주 쓰는 요청 문장을 저장해 두고, 반복 작업에 맞게 조금씩 고쳐 씁니다.`,
    (v) => `${v.N} 서비스의 '${v.first}' 기능과 다른 기능을 조합해, 한 번에 두 단계를 묶은 요청을 만들어 봅니다.`
  ],
  "고급": [
    (v) => `${v.N} 서비스에서 '${v.first}' 기능을 작은 예제로 먼저 시험한 뒤, 기존 문서·작업 흐름에 맞춰 설정값을 조정합니다.`,
    (v) => `${v.N} 서비스의 '${v.first}' 기능을 API·연동으로 불러 쓰기 전에, 권한과 요금 한도를 먼저 정해 둡니다.`,
    (v) => `${v.N} 서비스의 '${v.first}' 기능을 팀 작업에 붙이기 전에, 테스트 계정과 소량 데이터로 결과를 검증합니다.`
  ]
};

/* 활용 시나리오 3단계: 결과를 다듬는 문장 (서비스명 포함 → 페이지마다 고유) */
const REFINE_POOL = [
  (v) => `결과가 마음에 들지 않으면 ${v.N} 서비스에 조건·예시·분량을 더 구체적으로 적어 다시 요청합니다. ${v.N} 서비스에서 원하는 형식을 말로 알려 주는 것이 가장 빠른 개선 방법입니다.`,
  (v) => `${v.N} 서비스의 첫 결과는 초안으로 보고, 원하는 형식(목록·표·길이)을 적어 한 번 더 요청해 다듬습니다. ${v.N} 서비스의 결과를 그대로 쓰기보다 한 번 고쳐 쓰는 편이 좋습니다.`,
  (v) => `${v.N} 서비스에서 나온 결과 중 마음에 드는 부분을 골라 그 부분만 다시 고쳐 달라고 요청합니다. ${v.N} 서비스에서는 짧은 수정 요청을 여러 번 하는 편이 한 번에 길게 쓰는 것보다 효율적입니다.`,
  (v) => `${v.N} 서비스의 결과를 확인한 뒤 빠진 내용과 틀린 부분을 지적해 다시 요청합니다. ${v.N} 서비스에 내 상황을 예시로 하나 주면 결과가 한결 정확해집니다.`
];

/* 마무리 안내 (서비스명 포함) — 서비스별 확인일(v.checked)과 사이트 목록 갱신일(v.updated)을 구분해 적습니다 */
const TIP_POOL = [
  (v) => `${v.N} 서비스 정보는 ${v.checked}에 확인한 내용이고, 이 사이트의 목록 갱신일은 ${v.updated}입니다. 요금과 기능이 바뀌었을 수 있으니 결제 전에 ${v.N} 서비스 공식 사이트에서 최신 조건을 확인하세요.`,
  (v) => `이 페이지의 ${v.N} 서비스 정보 확인일은 ${v.checked}, 목록 갱신일은 ${v.updated}입니다. ${v.N} 서비스의 요금·기능은 자주 바뀌니 공식 사이트의 최신 안내를 함께 확인하세요.`,
  (v) => `${v.N} 서비스는 ${v.checked}에 확인한 정보를 바탕으로 정리했습니다. 목록 갱신일(${v.updated})은 사이트 전체 목록을 다시 만든 날짜이므로, ${v.N} 서비스의 실제 요금 안내와 이용 약관은 공식 사이트에서 확인하세요.`,
  (v) => `요금·기능은 수시로 바뀍니다. ${v.N} 서비스의 정보 확인일은 ${v.checked}이고, 사이트의 목록 갱신일은 ${v.updated}입니다. 최신 조건은 ${v.N} 서비스 공식 사이트에서 확인하세요.`
];

/* 이럴 때 추천합니다: 추천 상황·추천 대상을 서비스명과 함께 풀어 씀 */
const REC_POOL = [
  (v) => `${v.N} 서비스는 ${v.C} 분류 가운데 "${v.when}"라는 상황에 초점을 맞춘 도구입니다. ${v.N} 서비스는 ${v.targets}에게 특히 권할 만합니다.`,
  (v) => `${v.N} 서비스를 처음 켜면 '${v.first}' 기능부터 찾아보세요. "${v.when}" 같은 상황에서 손이 가는 기능이고, ${v.N} 서비스의 추천 대상은 ${v.targets}입니다.`,
  (v) => `비슷한 일을 하는 ${v.C} 도구가 ${v.catN}개 있지만, ${v.N} 서비스는 "${v.when}"라는 점에서 갈립니다. 추천 대상은 ${v.targets}입니다.`,
  (v) => `${v.N} 서비스의 추천 대상은 ${v.targets}이고 난이도는 ${v.level}입니다. 추천 상황을 한 줄로 줄이면 ${v.N} 서비스는 "${v.when}"일 때 쓰기 좋습니다.`,
  (v) => `${v.when} — 이 상황이 바로 ${v.N} 서비스를 펼치면 좋은 때입니다. ${v.N} 서비스와 비슷한 대안과 나란히 놓은 비교표는 아래에 있습니다.`,
  (v) => `${v.N} 서비스는 ${v.region === "국내" ? "국내에서 만든" : "해외에서 만든"} ${v.C} 서비스입니다. ${v.targets} 중에서도 "${v.when}" 같은 일이 잦은 분께 ${v.N} 서비스가 잘 맞습니다.`,
  (v) => `이런 일을 할 때 ${v.N} 서비스를 꺼내 들면 좋습니다: ${v.when}. ${v.N} 서비스의 추천 대상은 ${v.targets}입니다.`,
  (v) => `"${v.when}" — 이 상황을 기준으로 ${v.N} 서비스를 정리했습니다. ${v.targets}에게 맞는 도구인지 아래 체크포인트로 확인해 보세요.`
];

function splitFeatures(feat) {
  const parts = [];
  let cur = "", depth = 0;
  for (const ch of String(feat || "")) {
    if (ch === "(" || ch === "[") depth++;
    else if (ch === ")" || ch === "]") depth = Math.max(0, depth - 1);
    if (depth === 0 && (ch === "·" || ch === "," || ch === "，")) {
      if (cur.trim()) parts.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts.filter((x) => x.length > 1);
}
function toolDesc(t) {
  let s = `${t.name}(${t.cat}) 소개. ${t.when}. 요금 ${t.price} · ${KO_LABEL[t.ko] || t.ko} · 난이도 ${t.level}. 주요 기능과 활용법, 같은 분류 대안을 정리했습니다.`;
  if (s.length > 155) s = s.slice(0, 154).replace(/\s\S*$/, "") + "…";
  return s;
}
function relatedTools(t, n) {
  const same = tools.filter((x) => x.cat === t.cat && x.id !== t.id);
  const score = (x) => (x.price === t.price ? 1 : 0) + (x.ko === t.ko ? 1 : 0) + (x.level === t.level ? 1 : 0);
  return same.slice().sort((a, b) => score(b) - score(a) || a.id - b.id).slice(0, n || 6);
}

const TOOL_STYLES = [
  "  .crumb{display:flex;flex-wrap:wrap;gap:6px;font-size:13px;color:var(--muted);margin:0 0 14px}",
  "  .crumb a{color:var(--muted)}.crumb a:hover{color:var(--pri)}",
  "  .article .news-meta{font-size:13px}",
  "  .article .lead{font-size:15px}",
  "  .article-body h2{margin-top:28px}",
  "  .spec-grid{display:grid;gap:8px;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));margin:14px 0 4px}",
  "  .spec-grid>div{border:1px solid var(--line);border-radius:var(--r);background:var(--card);padding:10px 12px;font-size:14px}",
  "  .spec-grid b{display:block;font-size:12px;color:var(--muted);margin-bottom:2px}",
  "  .cat-chips{display:flex;flex-wrap:wrap;gap:6px;margin:14px 0 22px}",
  "  .cat-chips a{font-size:13px;border:1px solid var(--line);border-radius:999px;padding:4px 11px;color:var(--fg);text-decoration:none;background:var(--card)}",
  "  .cat-chips a:hover{border-color:var(--pri);color:var(--pri)}",
  "  .tool-card{display:flex;flex-direction:column;gap:6px;border:1px solid var(--line);border-radius:var(--r);background:var(--card);padding:14px;text-decoration:none;color:var(--fg)}",
  "  .tool-card:hover{border-color:var(--pri)}",
  "  .tool-card .tool-name{font-weight:700;font-size:15px}",
  "  .hub-cat{margin-top:30px}",
  "  .hub-cat h2{font-size:20px;margin:0 0 4px}",
  "  .hub-cat .count{font-size:13px;color:var(--muted);font-weight:600;margin-left:6px}",
  "  .hub-cat .grid{margin-top:12px}",
  "  .news-list{padding-left:18px}",
  "  .news-list .date{color:var(--muted);font-size:13px}",
  "  .tool-links{display:flex;flex-wrap:wrap;gap:10px}",
  "  .table-wrap{overflow-x:auto;margin-top:12px;border:1px solid var(--line);border-radius:var(--r);background:var(--card)}",
  "  .tbl{min-width:620px;border:none;border-radius:0}",
  "  .tbl th{white-space:normal}.tbl tbody th{width:92px;white-space:nowrap;color:var(--muted);font-weight:600}",
  "  .tbl a{font-weight:600}",
  ...TBL_MOBILE_CSS,
  "  .tbl.tbl-cmp tbody th{width:96px}",
  "  .feat-faq{border:1px solid var(--line);border-radius:var(--r);background:var(--card);padding:14px 16px;margin:10px 0}",
  "  .feat-faq h3{margin:0 0 6px;font-size:16px}",
  "  .feat-faq p{margin:0;font-size:14px}",
  "  .article-body h3{font-size:16px;margin:22px 0 8px}",
  "  .hub-guide{border:1px solid var(--line);border-radius:var(--r);background:var(--card);padding:18px 20px;margin:16px 0 8px}",
  "  .hub-guide h2{margin:0 0 6px}",
  "  .hub-guide h3{font-size:17px;margin:22px 0 6px}",
  "  .hub-cat .editor{font-size:14px;color:var(--fg);margin:4px 0 6px}",
  "  .hub-cat .cat-news{font-size:13px;margin:6px 0 0}",
  "  .hub-cat .top3{font-size:14px;margin:4px 0 0}",
  "  .tag.ended{color:#b91c1c;border-color:currentColor;font-weight:700}",
  "  .ended-banner{border:1px solid #fca5a5;background:#fef2f2;color:#7f1d1d;border-radius:var(--r);padding:14px 16px;margin:14px 0 4px}",
  "  .ended-banner b{display:block;font-size:16px;margin-bottom:4px}",
  "  .ended-banner p{margin:0;font-size:14px}",
  "  .src{margin:14px 0 0;font-size:13px;color:var(--muted)}"
];

function toolCardLink(t) {
  const price = /무료/.test(t.price || "") ? "free" : "paid";
  const endedTag = t.status === "종료" ? '<span class="tag ended">종료</span>' : "";
  return [
    '          <a class="tool-card" href="' + esc(t.slug) + '.html">',
    '            <span class="tool-name">' + esc(t.name) + endedTag + "</span>",
    '            <span class="tool-cat">' + esc(t.cat) + " · " + esc(t.region) + " · 난이도 " + esc(t.level) + "</span>",
    '            <span class="tool-when">' + esc(t.when) + "</span>",
    '            <span class="tags"><span class="tag ' + price + '">' + esc(t.price) + '</span><span class="tag">' + esc(KO_LABEL[t.ko] || t.ko || "—") + "</span></span>",
    '            <span class="promo-more">상세 페이지 →</span>',
    "          </a>"
  ].join("\n");
}

function toolVars(t) {
  const sameCat = tools.filter((x) => x.cat === t.cat);
  const targets = (t.target || []).length ? t.target : ["AI를 처음 찾는 분"];
  return {
    N: t.name, M: t.maker, C: t.cat, when: t.when, targets: targets.join(", "),
    first: splitFeatures(t.feat)[0] || t.feat,
    catN: sameCat.length, samePrice: sameCat.filter((x) => x.price === t.price).length,
    region: t.region, price: t.price, ko: t.ko, level: t.level, updated, checked: t.checked || t.added || updated
  };
}
function catKit(cat) {
  return CATEGORY_KIT[cat] || {
    editor: cat + " 분류의 AI 서비스를 모았습니다.",
    checks: ["공식 사이트의 기능 목록과 요금 확인", "무료 범위와 사용 한도 확인"],
    prompts: ["하고 싶은 일을 한 문장으로 적고, 원하는 결과의 형식을 함께 알려 줘."],
    caution: ["결과물을 쓰기 전에 사실관계·저작권·개인정보를 한 번 더 확인하세요."],
    step: "하고 싶은 일을 적어 첫 결과를 받아 보고, 조건을 덧붙여 다시 요청합니다."
  };
}
/* 같은 분류 안의 순서: 해시로 정한 결정적 순열. 각 도구에서 다음 3개(대안) · 다음 6개(관련)를 이어 붙여 고르므로
   어떤 도구든 다른 페이지의 대안·관련 카드에 같은 횟수만큼 등장합니다(반복 상한 보장). */
const _catOrder = new Map();
function catOrder(cat) {
  if (!_catOrder.has(cat)) {
    // 요금·한국어·난이도가 같은 서비스끼리 이웃하도록 묶고, 그 안에서는 해시로 순서를 정합니다.
    const grp = (x) => x.price + "|" + x.ko + "|" + x.level;
    _catOrder.set(cat, tools.filter((x) => x.cat === cat).slice().sort((a, b) => grp(a).localeCompare(grp(b)) || (fnv1a(a.slug + ":order") - fnv1a(b.slug + ":order")) || (a.id - b.id)));
  }
  return _catOrder.get(cat);
}
function neighbours(t, n) {
  const P = catOrder(t.cat);
  const i = P.findIndex((x) => x.id === t.id);
  const out = [];
  for (let k = 1; k <= n && k < P.length; k++) out.push(P[(i + k) % P.length]);
  return out;
}
const clip = (s, n) => { const x = String(s == null ? "" : s).trim(); return x.length <= n ? x : x.slice(0, n - 1).replace(/[\s,·—–-]+$/, "") + "…"; };

function buildToolFaq(t, v) {
  const name = v.N;
  const q1 = v.price === "유료" ? `${name} 서비스는 무료 플랜이 있나요?` : `${name} 서비스는 무료로 쓸 수 있나요?`;
  const a1 = v.price === "무료"
    ? `${name} 서비스는 무료로 이용할 수 있는 서비스로 정리되어 있습니다. 서비스 정보 확인일은 ${v.checked}이며, 무료로 열리는 기능의 범위는 ${name} 서비스 공식 사이트의 요금 안내에서 확인하세요.`
    : v.price === "부분무료"
      ? `${name} 서비스는 무료로 시작하고 일부 기능·사용량은 유료 플랜에서 제공되는 부분무료 서비스입니다. 정확한 가격은 ${name} 서비스 공식 사이트의 요금 페이지에서 확인하세요.`
      : `${name} 서비스는 처음부터 유료 결제가 필요한 유료 서비스로 정리되어 있습니다. 요금제와 체험·환불 조건은 ${name} 서비스 공식 사이트에서 확인하세요.`;
  const q2 = `${name} 서비스는 한국어를 지원하나요?`;
  const a2 = v.ko === "O"
    ? `${name} 서비스는 한국어를 지원하는 서비스로 정리되어 있습니다. 한국어로 요청하고 한국어 답변을 받는 흐름은 ${name} 서비스에서 그대로 쓸 수 있습니다.`
    : v.ko === "△"
      ? `${name} 서비스는 한국어를 일부 지원합니다. 일부 메뉴와 결과가 영어로 나올 수 있으니 ${name} 서비스 화면의 단어를 확인하며 쓰세요.`
      : `${name} 서비스는 영어 위주로 제공됩니다. 한국어가 필요하면 번역 기능을 함께 쓰거나 ${name} 서비스 대신 한국어를 지원하는 대안을 비교해 보세요.`;
  const q3 = `${name} 서비스는 어떤 분에게 좋나요?`;
  const a3 = `${name} 서비스는 ${v.targets}에게 추천합니다. ${v.when} — 이런 상황에 쓰기 좋고 난이도는 ${v.level}입니다. 공식 사이트는 ${t.url}입니다.`;
  return [{ q: q1, a: a1 }, { q: q2, a: a2 }, { q: q3, a: a3 }];
}

/* 같은 분류 대안과 핵심 스펙 비교표 (실제 CSV 데이터) */
function toolCompareTable(t, alts) {
  const cols = [t].concat(alts);
  const row = (label, fn) => '            <tr><th scope="row">' + label + "</th>" + cols.map((x) => '<td data-label="' + esc(x.name) + '">' + fn(x) + "</td>").join("") + "</tr>";
  const head = cols.map((x) => x.id === t.id
    ? '<th scope="col"><b>' + esc(x.name) + "</b></th>"
    : '<th scope="col"><a href="' + esc(x.slug) + '.html">' + esc(x.name) + "</a></th>").join("");
  return [
    '        <div class="table-wrap">',
    '          <table class="tbl tbl-cmp">',
    "            <thead><tr><th>항목</th>" + head + "</tr></thead>",
    "            <tbody>",
    row("요금", (x) => esc(x.price)),
    row("한국어", (x) => esc(KO_VALUE[x.ko] || x.ko || "—")),
    row("난이도", (x) => esc(x.level)),
    row("국내/해외", (x) => esc(x.region)),
    row("추천 대상", (x) => esc((x.target || []).join(", "))),
    row("대표 기능", (x) => esc(clip(splitFeatures(x.feat)[0] || x.feat, 48))),
    row("이럴 때 추천", (x) => esc(x.when)),
    "            </tbody>",
    "          </table>",
    "        </div>"
  ].join("\n");
}

function renderToolPage(t) {
  const url = toolUrl(t);
  const desc = toolDesc(t);
  const title = t.name + " — " + t.cat + " 서비스 소개·요금·활용법 | AI 대백과사전";
  const v = toolVars(t);
  const feats = splitFeatures(t.feat);
  const firstFeat = feats[0] || t.feat;
  const meta = CATEGORY_META[t.cat] || { slug: catSlugOf(t.cat), desc: t.cat + " 분류의 AI 서비스입니다.", tip: "" };
  const kit = catKit(t.cat);
  const catAnchor = "index.html#" + catSlugOf(t.cat);
  const sameCat = tools.filter((x) => x.cat === t.cat);
  const alts = neighbours(t, 3);
  const rel = neighbours(t, 6);
  const cmpIds = [t.id].concat(alts.slice(0, 2).map((x) => x.id)).join(",");
  const targets = (t.target || []).length ? t.target : ["AI를 처음 찾는 분"];

  /* 문장 변주: 결정적 해시 + 균등 분배 */
  const priceLine = pickFrom("price:" + t.price, PRICE_POOL[t.price] || PRICE_POOL["부분무료"], t.slug)(v);
  const koLine = pickFrom("ko:" + t.ko, KO_POOL[t.ko] || KO_POOL["X"], t.slug)(v);
  const levelLine = pickFrom("level:" + t.level, LEVEL_POOL[t.level] || LEVEL_POOL["입문"], t.slug)(v);
  const recLine = pickFrom("rec", REC_POOL, t.slug)(v);
  const step2 = pickFrom("levelstep:" + t.level, LEVEL_STEP_POOL[t.level] || LEVEL_STEP_POOL["입문"], t.slug)(v);
  const step3 = pickFrom("refine", REFINE_POOL, t.slug)(v);
  const caution = pickFrom("caution:" + t.cat, kit.caution || ["결과물을 쓰기 전에 사실관계·저작권·개인정보를 한 번 더 확인하세요."], t.slug);
  const stepCat = pickFrom("catstep:" + t.cat, [kit.step, CATEGORY_STEP2[t.cat] || kit.step], t.slug);
  const tipLine = pickFrom("tip", TIP_POOL, t.slug)(v);
  const prompt = pickFrom("prompt:" + t.cat, kit.prompts || ["하고 싶은 일을 한 문장으로 적어 요청해 보세요."], t.slug);

  /* 관련 AI 소식·팁: 이 서비스가 나온 칼럼이 있으면 그것을, 없으면 적게 쓰인 칼럼 3편을 균등하게 */
  const hitNews = news.filter((a) => (a.tools || []).includes(t.name));
  const shownNews = hitNews.length ? hitNews.slice(0, 5) : pickIndexes("news-fallback", news.length, 3, t.slug).map((i) => news[i]);
  const faq = buildToolFaq(t, v);

  const webPage = {
    "@context": "https://schema.org", "@type": "WebPage", "@id": url + "#webpage", "url": url,
    "name": title, "description": desc, "inLanguage": "ko", "dateModified": updated,
    "isPartOf": { "@id": SITE + "#website" }, "about": { "@id": url + "#app" }, "breadcrumb": { "@id": url + "#breadcrumb" }
  };
  const appLd = {
    "@context": "https://schema.org", "@type": "SoftwareApplication", "@id": url + "#app",
    "name": t.name, "url": t.url, "applicationCategory": t.cat, "operatingSystem": "Web",
    "inLanguage": "ko", "description": desc, "isAccessibleForFree": t.price !== "유료",
    "publisher": { "@type": "Organization", "name": "AI 대백과사전", "url": SITE },
    "isPartOf": { "@id": url + "#webpage" }, "dateModified": updated
  };
  if (t.price !== "유료") appLd.offers = { "@type": "Offer", "price": "0", "priceCurrency": "KRW", "description": t.price === "무료" ? "무료" : "무료 플랜 있음(부분무료)" };
  const breadcrumb = {
    "@context": "https://schema.org", "@type": "BreadcrumbList", "@id": url + "#breadcrumb",
    "itemListElement": [
      { "@type": "ListItem", "position": 1, "name": "AI 대백과사전", "item": SITE },
      { "@type": "ListItem", "position": 2, "name": "AI 서비스 전체 목록", "item": toolsHubUrl },
      { "@type": "ListItem", "position": 3, "name": t.cat, "item": toolsHubUrl + "#" + catSlugOf(t.cat) },
      { "@type": "ListItem", "position": 4, "name": t.name, "item": url }
    ]
  };
  const faqLd = {
    "@context": "https://schema.org", "@type": "FAQPage", "@id": url + "#faq",
    "isPartOf": { "@id": url + "#webpage" },
    "mainEntity": faq.map((x) => ({ "@type": "Question", "name": x.q, "acceptedAnswer": { "@type": "Answer", "text": x.a } }))
  };

  const checkPrice = v.price === "무료"
    ? `${t.name} 서비스는 무료로 표시되어 있지만 제공 범위가 바뀔 수 있으니 공식 요금 페이지를 확인하세요.`
    : v.price === "부분무료"
      ? `${t.name} 서비스는 무료 플랜의 한도와 유료 플랜 가격을 공식 요금표에서 나란히 비교해 보세요.`
      : `${t.name} 서비스는 유료 결제 전에 요금제 차이와 환불 조건을 공식 요금 페이지에서 확인하세요.`;
  const checkKo = v.ko === "O"
    ? `${t.name} 서비스는 한국어를 지원하므로, 첫 요청도 한국어로 그대로 적어 보세요.`
    : v.ko === "△"
      ? `${t.name} 서비스는 한국어가 일부만 지원되니, 결과 언어를 설정 화면에서 확인해 보세요.`
      : `${t.name} 서비스는 영어 위주이므로, 브라우저 번역을 켜거나 영어로 요청해 보세요.`;
  const checkTarget = `추천 대상(${targets.join(", ")})과 내 상황이 맞는지 확인하고, ${t.name} 서비스에서 자주 쓸 결과 형식(목록·표·요약)을 정해 두세요.`;

  const out = [];
  out.push("<!doctype html>");
  out.push('<html lang="ko">');
  out.push("<head>");
  out.push('<meta charset="utf-8">');
  out.push('<meta name="viewport" content="width=device-width, initial-scale=1">');
  out.push("<title>" + esc(title) + "</title>");
  out.push('<meta name="description" content="' + esc(desc) + '">');
  out.push('<meta name="keywords" content="' + esc([t.name, t.cat, "AI 서비스", "AI 추천", t.region, "무료 AI"].join(", ")) + '">');
  out.push('<meta name="theme-color" content="#2563eb">');
  /* v85: 핵심 대표 서비스만 색인 허용, 나머지는 noindex, follow (링크·탐색은 그대로) */
  out.push('<meta name="robots" content="' + (isCoreIndex(t) ? "index, follow, max-image-preview:large" : "noindex, follow") + '">');
  GOOGLE_VERIFY.forEach((x) => out.push('<meta name="google-site-verification" content="' + esc(x) + '" />'));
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
  out.push('<meta property="og:title" content="' + esc(title) + '">');
  out.push('<meta property="og:description" content="' + esc(desc) + '">');
  out.push('<meta property="og:url" content="' + url + '">');
  out.push('<meta property="og:image" content="' + OG_IMAGE + '">');
  out.push('<meta property="og:image:width" content="1200">');
  out.push('<meta property="og:image:height" content="630">');
  out.push('<meta property="og:image:alt" content="' + esc(t.name + " — AI 대백과사전") + '">');
  out.push('<meta name="twitter:card" content="summary_large_image">');
  out.push('<meta name="twitter:title" content="' + esc(title) + '">');
  out.push('<meta name="twitter:description" content="' + esc(desc) + '">');
  out.push('<meta name="twitter:image" content="' + OG_IMAGE + '">');
  out.push('<link rel="icon" href="../favicon.ico" sizes="any">');
  out.push('<link rel="icon" href="../assets/favicon.svg" type="image/svg+xml">');
  out.push('<link rel="manifest" href="../manifest.webmanifest">');
  out.push('<link rel="stylesheet" href="../assets/styles.css?v=' + ASSET_V + '">');
  out.push('<script>' + HEAD_JS + "</script>");
  out.push('<script type="application/ld+json">' + jsonLd(webPage) + "</script>");
  out.push('<script type="application/ld+json">' + jsonLd(appLd) + "</script>");
  out.push('<script type="application/ld+json">' + jsonLd(breadcrumb) + "</script>");
  out.push('<script type="application/ld+json">' + jsonLd(faqLd) + "</script>");
  out.push('<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + ADS_CLIENT + '"');
  out.push('     crossorigin="anonymous"></script>');
  out.push("<style>");
  TOOL_STYLES.forEach((line) => out.push(line));
  out.push("</style>");
  out.push("</head>");
  out.push("<body>");
  out.push('<a class="skip" href="#main">본문 바로가기</a>');
  topHeaderHtml("../").forEach((line) => out.push(line));
  sidePanelHtml("../", "tools").forEach((line) => out.push(line));
  out.push('<main id="main" class="wrap" tabindex="-1">');
  out.push('  <nav class="crumb" aria-label="현재 위치"><a href="../">홈</a><span>›</span><a href="index.html">AI 서비스 전체 목록</a><span>›</span><a href="' + esc(catAnchor) + '">' + esc(t.cat) + '</a><span>›</span><span aria-current="page">' + esc(t.name) + "</span></nav>");
  out.push('  <article class="article">');
  out.push('    <div class="news-meta"><span class="tag kr">' + esc(t.cat) + '</span><span>AI 서비스 상세</span><span>서비스 확인일 <time datetime="' + esc(t.checked) + '">' + dotted(t.checked) + "</time></span></div>");
  out.push("    <h1>" + esc(t.name + " — " + t.cat + " 서비스 소개·요금·활용법") + "</h1>");
  out.push('    <p class="lead">' + esc(t.name + " 서비스는 " + t.maker + "가 운영하는 " + t.region + " " + t.cat + " 서비스입니다. " + t.when + " — 이런 상황에 추천합니다.") + "</p>");
  out.push('    <div class="row"><a class="btn pri" href="' + esc(t.url) + '" target="_blank" rel="noopener nofollow" data-tool-out="' + t.id + '">공식 사이트 방문 →</a><a class="btn" href="../#/tool/' + t.id + '">사이트에서 보기</a><a class="btn" href="' + esc(catAnchor) + '">' + esc(t.cat) + " 전체 " + sameCat.length + '개 보기</a></div>');
  out.push('    <div class="article-body">');

  out.push("      <h2>" + esc(t.name) + " 서비스는 어떤 서비스인가요?</h2>");
  out.push("      <p>" + esc(t.name + " 서비스가 속한 " + t.cat + " 분류는 " + meta.desc + " 이 가운데 " + t.name + " 서비스는 " + t.maker + "가 운영하는 " + t.region + " 서비스로, " + targets.join(", ") + "에게 특히 추천합니다. " + t.name + " 서비스의 요금 유형은 " + t.price + ", 난이도는 " + t.level + ", 한국어 지원은 '" + (KO_VALUE[t.ko] || t.ko) + "'입니다.") + "</p>");
  out.push('      <div class="spec-grid">');
  [
    ["분류", '<a href="' + esc(catAnchor) + '">' + esc(t.cat) + "</a>"],
    ["운영사", esc(t.maker)],
    ["국내/해외", esc(t.region)],
    ["요금", esc(t.price)],
    ["한국어 지원", esc(KO_VALUE[t.ko] || t.ko || "—")],
    ["난이도", esc(t.level)],
    ["추천 대상", esc(targets.join(", "))],
    ["공식 사이트", '<a href="' + esc(t.url) + '" target="_blank" rel="noopener nofollow">' + esc(t.url.replace(/^https?:\/\//, "").replace(/\/$/, "")) + " ↗</a>"],
    ["서비스 확인일", esc(t.checked)],
    ["목록 갱신일", esc(updated)]
  ].forEach(([k, val]) => out.push("        <div><b>" + k + "</b><span>" + val + "</span></div>"));
  out.push("      </div>");
  out.push('      <p class="note">' + esc(t.name + " 서비스의 확인일(" + t.checked + ")은 이 서비스 정보를 마지막으로 확인해 정리한 날짜이고, 목록 갱신일(" + updated + ")은 사이트 전체 목록을 다시 만든 날짜입니다.") + "</p>");

  out.push("      <h2>주요 기능</h2>");
  out.push("      <ul>");
  feats.forEach((f) => out.push("        <li>" + esc(f) + "</li>"));
  out.push("      </ul>");

  out.push("      <h2>요금과 무료 여부</h2>");
  out.push("      <p>" + esc(priceLine) + "</p>");
  out.push("      <p>" + esc(t.name + " 서비스와 같은 " + t.cat + " 분류의 AI " + sameCat.length + "개 가운데 요금 유형이 '" + t.price + "'인 서비스는 " + v.samePrice + "개입니다. " + t.name + " 서비스와 요금 유형이 같은 다른 서비스도 아래 비교표에서 함께 볼 수 있습니다.") + "</p>");

  out.push("      <h2>한국어 지원과 난이도</h2>");
  out.push("      <p>" + esc(koLine) + "</p>");
  out.push("      <p>" + esc(levelLine) + "</p>");

  out.push("      <h2>이럴 때 추천합니다</h2>");
  out.push("      <p>" + esc(recLine) + "</p>");
  out.push('      <div class="tags">' + '<span class="tag">' + esc(t.cat) + '</span><span class="tag ' + (/무료/.test(t.price) ? "free" : "paid") + '">' + esc(t.price) + '</span><span class="tag">' + esc(KO_LABEL[t.ko] || t.ko || "—") + '</span><span class="tag">난이도 ' + esc(t.level) + "</span></div>");

  out.push("      <h2>활용 시나리오</h2>");
  out.push("      <ol>");
  [
    t.when + " — 이 상황에서 " + t.name + " 서비스의 공식 사이트에 접속하거나 앱을 실행합니다.",
    step2,
    step3,
    stepCat,
    caution
  ].forEach((s) => out.push("        <li>" + esc(s) + "</li>"));
  out.push("      </ol>");
  out.push('      <div class="tip">' + esc(tipLine) + "</div>");

  out.push("      <h2>실전 활용 팁과 첫 요청 예시</h2>");
  out.push("      <p>" + esc(t.name + " 서비스를 처음 열었다면 아래 예시처럼 한 문장으로 요청해 보세요. " + t.name + " 서비스에 원하는 결과의 형식을 함께 적으면 첫 결과가 훨씬 쓸 만해집니다.") + "</p>");
  out.push('      <div class="tip"><b>예시 요청:</b> “' + esc(prompt) + "”</div>");
  out.push("      <h3>" + esc(t.name) + " 서비스, 쓰기 전 체크포인트</h3>");
  out.push("      <ul>");
  out.push("        <li>" + esc(checkPrice) + "</li>");
  out.push("        <li>" + esc(checkKo) + "</li>");
  out.push("        <li>" + esc(kit.checks[0]) + "</li>");
  out.push("        <li>" + esc(kit.checks[1]) + "</li>");
  out.push("        <li>" + esc(checkTarget) + "</li>");
  out.push("      </ul>");

  out.push("      <h2>" + esc(t.cat) + " 분류 — " + esc(t.name) + " 서비스와 비슷한 대안 비교</h2>");
  out.push("      <p>" + esc(t.name + " 서비스와 같은 " + t.cat + " 분류의 대안 " + alts.length + "곳을 요금·한국어·난이도·추천 대상·대표 기능 기준으로 나란히 놓았습니다. " + t.name + " 서비스는 굵은 글씨로 표시했습니다.") + "</p>");
  out.push(toolCompareTable(t, alts));
  out.push('      <div class="row"><a class="btn" href="../#/compare?ids=' + cmpIds + '">' + esc(t.name + " 서비스 포함 비교표 보기") + '</a><a class="btn" href="' + esc(catAnchor) + '">' + esc(t.cat) + " 전체 목록</a></div>");

  out.push("      <h2>자주 묻는 질문</h2>");
  faq.forEach((x) => {
    out.push('      <div class="feat-faq"><h3>' + esc(x.q) + "</h3><p>" + esc(x.a) + "</p></div>");
  });

  out.push("      <h2>같은 분류의 관련 AI 서비스</h2>");
  out.push('      <p class="note">' + esc(t.cat + " 분류에는 모두 " + sameCat.length + "개의 서비스가 있고, 그중 " + t.name + " 서비스의 주요 대안을 아래에 모았습니다. 요금·한국어 지원·난이도를 비교해 보고 고르세요.") + "</p>");
  out.push('      <div class="grid">');
  rel.forEach((x) => out.push(toolCardLink(x)));
  out.push("      </div>");
  out.push('      <div class="row"><a class="btn" href="../#/compare?ids=' + cmpIds + '">' + esc(t.name + " 서비스 포함 비교표 보기") + '</a><a class="btn" href="' + esc(catAnchor) + '">' + esc(t.cat) + " 전체 목록</a></div>");

  out.push("      <h2>관련 AI 소식·팁</h2>");
  if (hitNews.length) out.push('      <p class="note">' + esc(t.name + " 서비스를 직접 다룬 AI 소식·팁 " + hitNews.length + "편 가운데 최근 글을 모았습니다.") + "</p>");
  else out.push('      <p class="note">' + esc("이 서비스를 직접 다룬 칼럼은 아직 없어, " + t.name + " 서비스와 함께 읽으면 좋은 최근 글을 골랐습니다.") + "</p>");
  out.push('      <ul class="news-list">');
  shownNews.forEach((a) => out.push('        <li><a href="../news/' + encodeURIComponent(a.id) + '.html">' + esc(a.title) + '</a> <span class="date">(' + esc(a.date) + ")</span></li>"));
  out.push("      </ul>");
  out.push('      <div class="row"><a class="btn" href="../news/index.html">AI 소식·팁 허브</a><a class="btn" href="../#/news">AI 소식·팁 전체 보기</a><a class="btn" href="index.html">AI 서비스 전체 목록</a></div>');
  out.push('      <p class="src">고정 주소: <a href="' + url + '">' + url + '</a> · <a href="../">AI 대백과사전 홈</a> · <a href="index.html">전체 목록</a> · <a href="../about.html">사이트 소개</a> · <a href="../editorial-policy.html">편집 기준</a> · <a href="../terms.html">이용약관</a></p>');
  out.push("    </div>");
  out.push("  </article>");
  out.push("</main>");
  footHtml("../").forEach((line) => out.push(line));
  out.push('<script src="../assets/nav.js?v=' + ASSET_V + '"></script>');
  out.push("<script>");
  out.push(FEATURE_BODY_JS);
  out.push("</script>");
  out.push("</body>");
  out.push("</html>");
  return out.join("\n") + "\n";
}

/* 종료된 서비스의 기록 페이지(tools/{slug}.html). 추천·목록에서는 빼되 종료 안내와 기록은 남깁니다. */
function renderEndedPage(t) {
  const url = toolUrl(t);
  const title = t.name + " (종료) — " + t.cat + " 서비스 기록 | AI 대백과사전";
  let desc = t.name + " 서비스는 " + t.checked + " 확인 기준 종료된 " + t.cat + " 서비스입니다. 종료 안내와 주요 기능, 같은 분류의 운영 중 대안을 정리했습니다.";
  if (desc.length > 155) desc = desc.slice(0, 154).replace(/\s\S*$/, "") + "…";
  const catAnchor = "index.html#" + catSlugOf(t.cat);
  const feats = splitFeatures(t.feat);
  const alts = tools.filter((x) => x.cat === t.cat).slice(0, 3);
  const catN = tools.filter((x) => x.cat === t.cat).length;
  const webPage = {
    "@context": "https://schema.org", "@type": "WebPage", "@id": url + "#webpage", "url": url,
    "name": title, "description": desc, "inLanguage": "ko", "dateModified": updated,
    "isPartOf": { "@id": SITE + "#website" }, "about": { "@type": "Thing", "name": t.name + " (종료된 AI 서비스)" },
    "breadcrumb": { "@id": url + "#breadcrumb" }
  };
  const breadcrumb = {
    "@context": "https://schema.org", "@type": "BreadcrumbList", "@id": url + "#breadcrumb",
    "itemListElement": [
      { "@type": "ListItem", "position": 1, "name": "AI 대백과사전", "item": SITE },
      { "@type": "ListItem", "position": 2, "name": "AI 서비스 전체 목록", "item": toolsHubUrl },
      { "@type": "ListItem", "position": 3, "name": t.cat, "item": toolsHubUrl + "#" + catSlugOf(t.cat) },
      { "@type": "ListItem", "position": 4, "name": t.name + " (종료)", "item": url }
    ]
  };
  const out = [];
  out.push("<!doctype html>");
  out.push('<html lang="ko">');
  out.push("<head>");
  out.push('<meta charset="utf-8">');
  out.push('<meta name="viewport" content="width=device-width, initial-scale=1">');
  out.push("<title>" + esc(title) + "</title>");
  out.push('<meta name="description" content="' + esc(desc) + '">');
  out.push('<meta name="keywords" content="' + esc([t.name, t.cat, "AI 서비스 종료", "AI 대백과사전"].join(", ")) + '">');
  out.push('<meta name="theme-color" content="#2563eb">');
  /* v85: 종료 기록 페이지는 얇은 기록용 페이지이므로 색인하지 않고 링크만 따라가게 둡니다. */
  out.push('<meta name="robots" content="noindex, follow">');
  GOOGLE_VERIFY.forEach((x) => out.push('<meta name="google-site-verification" content="' + esc(x) + '" />'));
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
  out.push('<meta property="og:title" content="' + esc(title) + '">');
  out.push('<meta property="og:description" content="' + esc(desc) + '">');
  out.push('<meta property="og:url" content="' + url + '">');
  out.push('<meta property="og:image" content="' + OG_IMAGE + '">');
  out.push('<meta property="og:image:width" content="1200">');
  out.push('<meta property="og:image:height" content="630">');
  out.push('<meta property="og:image:alt" content="' + esc(t.name + " (종료) — AI 대백과사전") + '">');
  out.push('<meta name="twitter:card" content="summary_large_image">');
  out.push('<meta name="twitter:title" content="' + esc(title) + '">');
  out.push('<meta name="twitter:description" content="' + esc(desc) + '">');
  out.push('<meta name="twitter:image" content="' + OG_IMAGE + '">');
  out.push('<link rel="icon" href="../favicon.ico" sizes="any">');
  out.push('<link rel="icon" href="../assets/favicon.svg" type="image/svg+xml">');
  out.push('<link rel="manifest" href="../manifest.webmanifest">');
  out.push('<link rel="stylesheet" href="../assets/styles.css?v=' + ASSET_V + '">');
  out.push('<script>' + HEAD_JS + "</script>");
  out.push('<script type="application/ld+json">' + jsonLd(webPage) + "</script>");
  out.push('<script type="application/ld+json">' + jsonLd(breadcrumb) + "</script>");
  out.push('<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + ADS_CLIENT + '"');
  out.push('     crossorigin="anonymous"></script>');
  out.push("<style>");
  TOOL_STYLES.forEach((line) => out.push(line));
  out.push("</style>");
  out.push("</head>");
  out.push("<body>");
  out.push('<a class="skip" href="#main">본문 바로가기</a>');
  topHeaderHtml("../").forEach((line) => out.push(line));
  sidePanelHtml("../", "tools").forEach((line) => out.push(line));
  out.push('<main id="main" class="wrap" tabindex="-1">');
  out.push('  <nav class="crumb" aria-label="현재 위치"><a href="../">홈</a><span>›</span><a href="index.html">AI 서비스 전체 목록</a><span>›</span><a href="' + esc(catAnchor) + '">' + esc(t.cat) + '</a><span>›</span><span aria-current="page">' + esc(t.name) + " (종료)</span></nav>");
  out.push('  <article class="article">');
  out.push('    <div class="news-meta"><span class="tag kr">' + esc(t.cat) + '</span><span>AI 서비스 상세</span><span class="tag ended">종료</span><span>서비스 확인일 <time datetime="' + esc(t.checked) + '">' + dotted(t.checked) + "</time></span></div>");
  out.push("    <h1>" + esc(t.name + " — " + t.cat + " 서비스 기록 (종료)") + "</h1>");
  out.push('    <p class="lead">' + esc(t.name + " 서비스는 " + t.maker + "가 운영했던 " + t.region + " " + t.cat + " 서비스로, 지금은 종료되었습니다. 이 페이지는 종료 사실과 기록을 남기기 위해 유지합니다.") + "</p>");
  out.push('    <div class="ended-banner"><b>종료된 서비스입니다</b><p>' + esc(t.when) + "</p></div>");
  out.push('    <div class="article-body">');
  out.push('      <div class="spec-grid">');
  [
    ["상태", "종료"],
    ["분류", '<a href="' + esc(catAnchor) + '">' + esc(t.cat) + "</a>"],
    ["운영사", esc(t.maker)],
    ["국내/해외", esc(t.region)],
    ["요금(종료 전)", esc(t.price)],
    ["한국어 지원(종료 전)", esc(KO_VALUE[t.ko] || t.ko || "—")],
    ["난이도(종료 전)", esc(t.level)],
    ["추천 대상(종료 전)", esc((t.target || []).join(", "))],
    ["서비스 확인일", esc(t.checked)],
    ["목록 갱신일", esc(updated)],
    ["종료 당시 공식 주소", '<a href="' + esc(t.url) + '" target="_blank" rel="noopener nofollow">' + esc(t.url.replace(/^https?:\/\//, "").replace(/\/$/, "")) + " ↗</a>"]
  ].forEach(([k, val]) => out.push("        <div><b>" + k + "</b><span>" + val + "</span></div>"));
  out.push("      </div>");
  out.push('      <p class="note">' + esc(t.name + "의 확인일(" + t.checked + ")은 이 서비스의 종료·상태 정보를 마지막으로 확인한 날짜이고, 목록 갱신일(" + updated + ")은 사이트 전체 목록을 다시 만든 날짜입니다.") + "</p>");
  out.push("      <h2>종료 안내와 주요 기능</h2>");
  out.push("      <ul>");
  feats.forEach((f) => out.push("        <li>" + esc(f) + "</li>"));
  out.push("      </ul>");
  out.push("      <p>" + esc(t.name + " 서비스는 종료되어 AI 대백과사전의 운영 중 목록·추천·비교에서 제외했습니다. 기록 보존을 위해 이 상세 페이지와 행은 남겨 두었고, 공식 사이트는 종료로 접속되지 않을 수 있습니다.") + "</p>");
  out.push("      <h2>" + esc(t.cat) + " 분류 — 운영 중인 대안 " + alts.length + "곳</h2>");
  out.push('      <p class="note">' + esc(t.cat + " 분류에는 지금 운영 중인 서비스가 " + catN + "개 있습니다. " + t.name + " 대신 살펴볼 수 있는 운영 중 서비스를 골랐습니다.") + "</p>");
  out.push('      <div class="grid">');
  alts.forEach((x) => out.push(toolCardLink(x)));
  out.push("      </div>");
  out.push('      <div class="row"><a class="btn" href="' + esc(catAnchor) + '">' + esc(t.cat) + ' 전체 목록</a><a class="btn" href="../#/tools">사이트에서 검색·필터로 찾기</a><a class="btn" href="../news/index.html">AI 소식·팁 허브</a></div>');
  out.push('      <p class="src">고정 주소: <a href="' + url + '">' + url + '</a> · <a href="../">AI 대백과사전 홈</a> · <a href="index.html">전체 목록</a> · <a href="../about.html">사이트 소개</a> · <a href="../editorial-policy.html">편집 기준</a> · <a href="../terms.html">이용약관</a></p>');
  out.push("    </div>");
  out.push("  </article>");
  out.push("</main>");
  footHtml("../").forEach((line) => out.push(line));
  out.push('<script src="../assets/nav.js?v=' + ASSET_V + '"></script>');
  out.push("<script>");
  out.push(FEATURE_BODY_JS);
  out.push("</script>");
  out.push("</body>");
  out.push("</html>");
  return out.join("\n") + "\n";
}

function renderToolsHub() {
  const url = toolsHubUrl;
  // 메타·프리뷰 태그에는 바뀌는 개수 숫자를 넣지 않는다(본문 통계에만 표기).
  const title = "AI 서비스 전체 목록 — 목적별·분류별 AI 모음";
  const desc = "AI 대백과사전에 정리한 AI 서비스를 분류별로 모은 전체 목록입니다. 서비스별 상세 페이지에서 요금·한국어 지원·주요 기능을 확인하세요.";
  const collection = {
    "@context": "https://schema.org", "@type": "CollectionPage", "@id": url + "#webpage", "url": url,
    "name": title, "description": desc, "inLanguage": "ko", "isPartOf": { "@id": SITE + "#website" },
    "mainEntity": {
      "@type": "ItemList", "numberOfItems": tools.length,
      "itemListElement": tools.map((t, i) => ({ "@type": "ListItem", "position": i + 1, "name": t.name, "url": toolUrl(t) }))
    }
  };
  const breadcrumb = {
    "@context": "https://schema.org", "@type": "BreadcrumbList", "@id": url + "#breadcrumb",
    "itemListElement": [
      { "@type": "ListItem", "position": 1, "name": "AI 대백과사전", "item": SITE },
      { "@type": "ListItem", "position": 2, "name": "AI 서비스 전체 목록", "item": url }
    ]
  };
  const pct = (n) => Math.round((n / tools.length) * 100) + "%";
  const cntPrice = (p) => tools.filter((t) => t.price === p).length;
  const cntKo = (k) => tools.filter((t) => t.ko === k).length;
  const cntLevel = (l) => tools.filter((t) => t.level === l).length;
  const cntRegion = (r) => tools.filter((t) => t.region === r).length;
  const dist = [
    ["요금", "무료", cntPrice("무료")], ["요금", "부분무료", cntPrice("부분무료")], ["요금", "유료", cntPrice("유료")],
    ["한국어", "지원", cntKo("O")], ["한국어", "일부 지원", cntKo("△")], ["한국어", "영어 위주", cntKo("X")],
    ["난이도", "입문", cntLevel("입문")], ["난이도", "중급", cntLevel("중급")], ["난이도", "고급", cntLevel("고급")],
    ["국내/해외", "국내", cntRegion("국내")], ["국내/해외", "해외", cntRegion("해외")]
  ];
  const catRelatedNews = (c) => news.filter((a) => (a.tools || []).some((n) => (toolByName.get(n) || {}).cat === c)).slice(0, 3);

  const out = [];
  out.push("<!doctype html>");
  out.push('<html lang="ko">');
  out.push("<head>");
  out.push('<meta charset="utf-8">');
  out.push('<meta name="viewport" content="width=device-width, initial-scale=1">');
  out.push("<title>" + esc(title) + " | AI 대백과사전</title>");
  out.push('<meta name="description" content="' + esc(desc) + '">');
  out.push('<meta name="keywords" content="AI 서비스 전체 목록, AI 사이트 추천, AI 추천, 무료 AI, AI 대백과사전, ' + esc(catList.join(", ")) + '">');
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
  out.push('<meta property="og:title" content="' + esc(title + " | AI 대백과사전") + '">');
  out.push('<meta property="og:description" content="' + esc(desc) + '">');
  out.push('<meta property="og:url" content="' + url + '">');
  out.push('<meta property="og:image" content="' + OG_IMAGE + '">');
  out.push('<meta property="og:image:width" content="1200">');
  out.push('<meta property="og:image:height" content="630">');
  out.push('<meta property="og:image:alt" content="AI 서비스 전체 목록 — AI 대백과사전">');
  out.push('<meta name="twitter:card" content="summary_large_image">');
  out.push('<meta name="twitter:title" content="' + esc(title + " | AI 대백과사전") + '">');
  out.push('<meta name="twitter:description" content="' + esc(desc) + '">');
  out.push('<meta name="twitter:image" content="' + OG_IMAGE + '">');
  out.push('<link rel="icon" href="../favicon.ico" sizes="any">');
  out.push('<link rel="icon" href="../assets/favicon.svg" type="image/svg+xml">');
  out.push('<link rel="manifest" href="../manifest.webmanifest">');
  out.push('<link rel="stylesheet" href="../assets/styles.css?v=' + ASSET_V + '">');
  out.push('<script>' + HEAD_JS + "</script>");
  out.push('<script type="application/ld+json">' + jsonLd(collection) + "</script>");
  out.push('<script type="application/ld+json">' + jsonLd(breadcrumb) + "</script>");
  out.push('<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + ADS_CLIENT + '"');
  out.push('     crossorigin="anonymous"></script>');
  out.push("<style>");
  TOOL_STYLES.forEach((line) => out.push(line));
  out.push("</style>");
  out.push("</head>");
  out.push("<body>");
  out.push('<a class="skip" href="#main">본문 바로가기</a>');
  topHeaderHtml("../").forEach((line) => out.push(line));
  sidePanelHtml("../", "tools").forEach((line) => out.push(line));
  out.push('<main id="main" class="wrap" tabindex="-1">');
  out.push('  <nav class="crumb" aria-label="현재 위치"><a href="../">홈</a><span>›</span><span aria-current="page">AI 서비스 전체 목록</span></nav>');
  out.push("  <h1>AI 서비스 전체 목록</h1>");
  out.push('  <p class="lead">AI 대백과사전에 정리한 운영 중 AI 서비스 ' + tools.length + '개를 ' + catList.length + '개 분류로 나눠 모았습니다.' + (ended.length ? ' 서비스가 종료되어 목록에서 뺀 ' + ended.length + '개는 기록 페이지로 따로 보관합니다(전체 등재 ' + (tools.length + ended.length) + '개).' : '') + ' 서비스 이름을 누르면 주요 기능·요금·한국어 지원·활용법을 정리한 상세 페이지로 이동합니다. 목록 갱신일은 ' + updated + '이고, 서비스별 확인일은 각 상세 페이지에 표시합니다.</p>');

  /* 에디토리얼 선택 가이드 */
  out.push('  <section class="hub-guide" aria-labelledby="guide-h">');
  out.push('    <h2 id="guide-h">에디토리얼 선택 가이드 — ' + tools.length + '개 AI, 어디서부터 볼까</h2>');
  out.push('    <p>' + esc("목록을 그대로 훑는 대신, 내 상황에 맞는 범위부터 좁혀 보세요. 아래 분포표와 분류별 TOP 3, 고르는 4단계를 보면 " + tools.length + "개 서비스 가운데 어디부터 볼지 빠르게 정할 수 있습니다.") + '</p>');

  out.push('    <h3>1. 한눈에 보는 분포 — 요금·한국어·난이도·국내/해외</h3>');
  out.push('    <div class="table-wrap">');
  out.push('      <table class="tbl">');
  out.push("        <thead><tr><th>구분</th><th>항목</th><th>서비스 수</th><th>전체 비중</th></tr></thead>");
  out.push("        <tbody>");
  dist.forEach(([k, item, n]) => out.push('          <tr><td>' + esc(k) + '</td><td data-label="항목">' + esc(item) + '</td><td data-label="서비스 수">' + n + '개</td><td data-label="전체 비중">' + pct(n) + "</td></tr>"));
  out.push("        </tbody>");
  out.push("      </table>");
  out.push("    </div>");
  out.push('    <p class="note">' + esc("전체 " + tools.length + "개 가운데 " + (cntPrice("무료") + cntPrice("부분무료")) + "개가 무료이거나 무료로 시작할 수 있습니다. 처음이라면 요금 '무료'·한국어 '지원'·난이도 '입문'을 함께 켜 놓고 보는 것이 가장 빠릅니다.") + "</p>");

  out.push('    <h3>2. ' + catList.length + '개 분류 핵심 요약 · 대표 추천 TOP 3</h3>');
  out.push('    <div class="table-wrap">');
  out.push('      <table class="tbl">');
  out.push("        <thead><tr><th>분류</th><th>서비스 수</th><th>대표 추천 TOP 3</th><th>한 줄 요약</th></tr></thead>");
  out.push("        <tbody>");
  catList.forEach((c) => {
    const list = tools.filter((t) => t.cat === c);
    const kit = catKit(c);
    const top = list.slice(0, 3).map((t) => '<a href="' + esc(t.slug) + '.html">' + esc(t.name) + "</a>").join(", ");
    out.push('          <tr><td><a href="#' + esc(catSlugOf(c)) + '">' + esc(c) + '</a></td><td data-label="서비스 수">' + list.length + '개</td><td data-label="대표 추천 TOP 3">' + top + '</td><td data-label="한 줄 요약">' + esc(kit.editor) + "</td></tr>");
  });
  out.push("        </tbody>");
  out.push("      </table>");
  out.push("    </div>");
  out.push('    <p class="note">TOP 3는 공개된 인지도와 목록 순서를 기준으로 편집자가 고른 첫 대표 서비스입니다. 같은 분류 안에서 요금·한국어·난이도를 함께 비교하려면 각 서비스 상세 페이지의 비교표를 보세요.</p>');

  out.push('    <h3>3. 내 상황에 맞는 AI 고르는 4단계</h3>');
  out.push("    <ol>");
  [
    ["할 일을 한 문장으로 적기", "회의록 정리, 카드뉴스 제작, 번역처럼 하려는 일을 한 문장으로 적습니다. 이 문장이 분류를 고르는 기준이 됩니다."],
    ["요금 유형 확인", "무료인지, 무료로 시작하고 유료로 넘어가는 부분무료인지, 처음부터 유료인지 먼저 봅니다. 무료 범위만으로 원하는 결과가 나오는지부터 시험해 보세요."],
    ["한국어 지원과 난이도 보기", "한국어로 요청하고 답을 받는 것이 중요한지, 처음 쓰는 도구인지 따져 봅니다. 한국어 일부 지원이나 영어 위주 서비스는 번역 도구를 함께 쓰면 편합니다."],
    ["같은 분류 2~3개를 비교표에서 나란히 보기", "요금·한국어·난이도·추천 대상을 한 표에 놓고 비교한 뒤 하나를 고릅니다. 사이트의 AI 비교 화면에서 두세 개를 직접 담아 비교할 수도 있습니다."]
  ].forEach(([h, t]) => out.push("      <li><b>" + esc(h) + "</b> — " + esc(t) + "</li>"));
  out.push("    </ol>");
  out.push('    <p><a class="btn pri" href="../#/compare">AI 나란히 비교 화면 열기</a> <a class="btn" href="../#/finder">질문에 답하고 AI 추천받기</a> <a class="btn" href="../news/index.html">AI 소식·팁 허브</a> <a class="btn" href="../editorial-policy.html">편집 기준</a></p>');
  out.push("  </section>");

  out.push('  <nav class="cat-chips" aria-label="분류 바로가기">');
  catList.forEach((c) => out.push('    <a href="#' + esc(catSlugOf(c)) + '">' + esc(c) + " (" + tools.filter((t) => t.cat === c).length + ")</a>"));
  out.push("  </nav>");
  catList.forEach((c) => {
    const list = tools.filter((t) => t.cat === c);
    const meta = CATEGORY_META[c] || { desc: "" };
    const kit = catKit(c);
    const relNews = catRelatedNews(c);
    out.push('  <section class="hub-cat" id="' + esc(catSlugOf(c)) + '" aria-labelledby="h-' + esc(catSlugOf(c)) + '">');
    out.push('    <h2 id="h-' + esc(catSlugOf(c)) + '">' + esc(c) + '<span class="count">' + list.length + '개</span></h2>');
    out.push('    <p class="editor"><b>편집자 한 줄:</b> ' + esc(kit.editor) + "</p>");
    if (meta.desc) out.push('    <p class="note">' + esc(meta.desc) + (meta.tip ? " " + esc(meta.tip) : "") + "</p>");
    if (relNews.length) out.push('    <p class="cat-news">연결 칼럼: ' + relNews.map((a) => '<a href="../news/' + encodeURIComponent(a.id) + '.html">' + esc(a.title) + "</a>").join(" · ") + "</p>");
    else out.push('    <p class="cat-news">연결 칼럼: 이 분류를 직접 다룬 칼럼은 아직 없습니다. <a href="../news/index.html">AI 소식·팁 허브</a>에서 최신 글을 볼 수 있습니다.</p>');
    out.push('    <div class="grid">');
    list.forEach((t) => out.push(toolCardLink(t)));
    out.push("    </div>");
    out.push("  </section>");
  });
  if (ended.length) {
    out.push('  <section class="hub-cat hub-ended" id="ended" aria-labelledby="h-ended">');
    out.push('    <h2 id="h-ended">종료된 서비스<span class="count">' + ended.length + '개</span></h2>');
    out.push('    <p class="note">서비스가 종료되어 운영 중 목록·추천·비교에서는 빼고, 기록 보존을 위해 상세 페이지만 남겨 둔 서비스입니다.</p>');
    out.push('    <div class="grid">');
    ended.forEach((t) => out.push(toolCardLink(t)));
    out.push("    </div>");
    out.push("  </section>");
  }
  out.push('  <div class="row" style="margin-top:26px"><a class="btn pri" href="../#/tools">사이트에서 검색·필터로 찾기</a><a class="btn" href="../#/compare">AI 비교표</a><a class="btn" href="../news/index.html">AI 소식·팁 허브</a><a class="btn" href="../#/news">AI 소식·팁</a><a class="btn" href="../">홈</a></div>');
  out.push("</main>");
  footHtml("../").forEach((line) => out.push(line));
  out.push('<script src="../assets/nav.js?v=' + ASSET_V + '"></script>');
  out.push("<script>");
  out.push(FEATURE_BODY_JS);
  out.push("</script>");
  out.push("</body>");
  out.push("</html>");
  return out.join("\n") + "\n";
}

/* ---------- AI 소식·팁 허브(news/index.html) ---------- */
function newsTopicOf(cat) {
  if (cat === "비교·가이드") return "guide";
  if (cat === "활용 팁") return "tips";
  return "news"; // AI 소식 · 국내 AI · 그 밖의 분류
}
function renderNewsHub() {
  const url = NEWS_HUB_URL;
  // 메타·프리뷰 태그에는 바뀌는 글 수를 넣지 않는다(본문 통계에만 표기).
  const title = "AI 소식·팁 허브 — AI 뉴스·활용 가이드";
  const desc = "AI 대백과사전의 AI 소식·팁을 핵심 가이드·비교, 최신 AI 소식·업데이트, 실전 활용 팁으로 나눠 모은 허브입니다.";
  const topics = [
    { key: "guide", name: "핵심 가이드·비교", id: "hub-guide", note: "여러 AI를 한눈에 비교하거나, 고르는 기준과 점검표를 정리한 가이드입니다." },
    { key: "news", name: "최신 AI 소식·업데이트", id: "hub-news", note: "새 모델·기능 공개와 국내 AI 동향을 발표 내용 위주로 정리했습니다." },
    { key: "tips", name: "실전 활용 팁", id: "hub-tips", note: "오늘 바로 따라 해 볼 수 있는 기능 사용법과 주의점입니다." }
  ];
  const todayMs = Date.parse(updated + "T00:00:00+09:00");
  const daysAgo = (d) => { const t = Date.parse(String(d) + "T00:00:00+09:00"); return isNaN(t) ? 9999 : Math.max(0, Math.round((todayMs - t) / 86400000)); };
  const topicCount = (key) => news.filter((a) => newsTopicOf(a.cat) === key).length;
  const collection = {
    "@context": "https://schema.org", "@type": "CollectionPage", "@id": url + "#webpage", "url": url,
    "name": title + " | AI 대백과사전", "description": desc, "inLanguage": "ko", "dateModified": updated,
    "isPartOf": { "@id": SITE + "#website" },
    "mainEntity": {
      "@type": "ItemList", "name": "AI 소식·팁 " + news.length + "편", "numberOfItems": news.length,
      "itemListElement": news.map((a, i) => ({ "@type": "ListItem", "position": i + 1, "name": a.title, "url": newsUrl(a) }))
    }
  };
  const breadcrumb = {
    "@context": "https://schema.org", "@type": "BreadcrumbList", "@id": url + "#breadcrumb",
    "itemListElement": [
      { "@type": "ListItem", "position": 1, "name": "AI 대백과사전", "item": SITE },
      { "@type": "ListItem", "position": 2, "name": "AI 소식·팁 허브", "item": url }
    ]
  };
  const out = [];
  out.push("<!doctype html>");
  out.push('<html lang="ko">');
  out.push("<head>");
  out.push('<meta charset="utf-8">');
  out.push('<meta name="viewport" content="width=device-width, initial-scale=1">');
  out.push("<title>" + esc(title) + " | AI 대백과사전</title>");
  out.push('<meta name="description" content="' + esc(desc) + '">');
  out.push('<meta name="keywords" content="AI 소식, AI 뉴스, AI 활용 팁, AI 가이드, AI 비교, AI 대백과사전">');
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
  out.push('<meta property="og:title" content="' + esc(title + " | AI 대백과사전") + '">');
  out.push('<meta property="og:description" content="' + esc(desc) + '">');
  out.push('<meta property="og:url" content="' + url + '">');
  out.push('<meta property="og:image" content="' + OG_IMAGE + '">');
  out.push('<meta property="og:image:width" content="1200">');
  out.push('<meta property="og:image:height" content="630">');
  out.push('<meta property="og:image:alt" content="AI 소식·팁 허브 — AI 대백과사전">');
  out.push('<meta name="twitter:card" content="summary_large_image">');
  out.push('<meta name="twitter:title" content="' + esc(title + " | AI 대백과사전") + '">');
  out.push('<meta name="twitter:description" content="' + esc(desc) + '">');
  out.push('<meta name="twitter:image" content="' + OG_IMAGE + '">');
  out.push('<link rel="icon" href="../favicon.ico" sizes="any">');
  out.push('<link rel="icon" href="../assets/favicon.svg" type="image/svg+xml">');
  out.push('<link rel="manifest" href="../manifest.webmanifest">');
  out.push('<link rel="stylesheet" href="../assets/styles.css?v=' + ASSET_V + '">');
  out.push('<script>' + HEAD_JS + "</script>");
  out.push('<script type="application/ld+json">' + jsonLd(collection) + "</script>");
  out.push('<script type="application/ld+json">' + jsonLd(breadcrumb) + "</script>");
  out.push('<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + ADS_CLIENT + '"');
  out.push('     crossorigin="anonymous"></script>');
  out.push("<style>");
  out.push("  .crumb{display:flex;flex-wrap:wrap;gap:6px;font-size:13px;color:var(--muted);margin:0 0 14px}");
  out.push("  .crumb a{color:var(--muted)}.crumb a:hover{color:var(--pri)}");
  out.push("  .hub-head{margin:6px 0 18px}");
  out.push("  .hub-head h1{font-size:26px;margin:0 0 8px}");
  out.push("  .hub-head .lead{margin:0 0 8px}");
  out.push("  .hub-checks{border:1px solid var(--line);border-radius:var(--r);background:var(--card);padding:16px 20px;margin:16px 0 18px}");
  out.push("  .hub-checks h2{font-size:18px;margin:0 0 8px}");
  out.push("  .hub-checks ol{margin:0;padding-left:20px}.hub-checks li{font-size:14px;margin:6px 0}");
  out.push("  .hub-filter{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:14px 0 6px}");
  out.push("  .hub-filter .sep{width:1px;height:18px;background:var(--line);margin:0 4px}");
  out.push("  .hub-filter .btn{cursor:pointer}");
  out.push("  .hub-sec{margin-top:30px}");
  out.push("  .hub-sec h2{font-size:21px;margin:0 0 4px}");
  out.push("  .hub-sec h2 .count{font-size:13px;color:var(--muted);font-weight:600;margin-left:6px}");
  out.push("  .hub-sec .sec-note{font-size:14px;color:var(--muted);margin:0 0 12px}");
  out.push("  .hub-card{color:var(--fg);gap:8px}");
  out.push("  .hub-card h3{font-size:16px;line-height:1.45;margin:0}");
  out.push("  .hub-card h3 a{color:var(--fg);text-decoration:none}");
  out.push("  .hub-card h3 a:hover{color:var(--pri);text-decoration:underline}");
  out.push("  .hub-tools{font-size:13px;color:var(--muted);margin:0}");
  out.push("  .hub-tools a{color:var(--pri)}");
  out.push("  .hub-card.hide,.hub-sec.hide{display:none}");
  out.push("  .hub-empty{border:1px dashed var(--line);border-radius:var(--r);padding:18px;text-align:center;color:var(--muted);font-size:14px}");
  out.push("</style>");
  out.push("</head>");
  out.push("<body>");
  out.push('<a class="skip" href="#main">본문 바로가기</a>');
  topHeaderHtml("../").forEach((line) => out.push(line));
  sidePanelHtml("../", "news").forEach((line) => out.push(line));
  out.push('<main id="main" class="wrap" tabindex="-1">');
  out.push('  <nav class="crumb" aria-label="현재 위치"><a href="../">홈</a><span>›</span><a href="../#/news">AI 소식·팁</a><span>›</span><span aria-current="page">AI 소식·팁 허브</span></nav>');
  out.push('  <div class="hub-head">');
  out.push("    <h1>AI 소식·팁 허브 — " + news.length + "편을 주제별로 모아 보기</h1>");
  out.push('    <p class="lead">' + esc("AI 대백과사전이 정리한 AI 소식·팁 " + news.length + "편을 핵심 가이드·비교, 최신 AI 소식·업데이트, 실전 활용 팁 세 갈래로 나눠 모았습니다. 글마다 핵심 요약과 관련 AI 서비스 링크를 함께 붙였습니다.") + "</p>");
  out.push('    <p class="note">' + esc("목록 갱신일 " + updated + " · 매일 새 글을 더하고 ") + '<a href="../rss.xml">RSS</a>' + esc("로도 받아 볼 수 있습니다. ") + '<a href="../#/news">사이트 안 AI 소식·팁 화면</a></p>');
  out.push("  </div>");

  out.push('  <section class="hub-checks" aria-labelledby="hub-checks-h">');
  out.push('    <h2 id="hub-checks-h">AI 소식을 읽을 때 체크할 3가지</h2>');
  out.push("    <ol>");
  out.push("      <li><b>발표 날짜와 대상</b> — 언제 나온 기능인지, 무료·유료 어느 플랜과 어느 나라에서 쓸 수 있는지 먼저 확인합니다.</li>");
  out.push("      <li><b>공식 발표·문서와 교차 확인</b> — 운영사 공식 블로그·도움말·발표 자료에서 같은 내용을 확인한 뒤 인용하거나 결제를 결정합니다.</li>");
  out.push("      <li><b>요금·사용 한도 변화가 내 도구에 닿는지</b> — 이미 쓰는 서비스의 요금·한도·종료 일정이 바뀌는 소식이라면 내 요금제에 어떤 영향이 있는지 따로 확인합니다.</li>");
  out.push("    </ol>");
  out.push("  </section>");

  out.push('  <div class="hub-filter" role="group" aria-label="주제·기간 필터">');
  out.push('    <button type="button" class="btn sm on" data-hub-topic="all" aria-pressed="true">전체 ' + news.length + "</button>");
  topics.forEach((tp) => out.push('    <button type="button" class="btn sm" data-hub-topic="' + tp.key + '" aria-pressed="false">' + esc(tp.name) + " " + topicCount(tp.key) + "</button>"));
  const domestic = news.filter((a) => a.cat === "국내 AI").length;
  if (domestic) out.push('    <button type="button" class="btn sm" data-hub-topic="domestic" aria-pressed="false">국내 AI 소식 ' + domestic + "</button>");
  out.push('    <span class="sep" aria-hidden="true"></span>');
  out.push('    <button type="button" class="btn sm on" data-hub-days="0" aria-pressed="true">전체 기간</button>');
  out.push('    <button type="button" class="btn sm" data-hub-days="7" aria-pressed="false">최근 7일</button>');
  out.push('    <button type="button" class="btn sm" data-hub-days="14" aria-pressed="false">최근 14일</button>');
  out.push("  </div>");
  out.push('  <p class="note" id="hubCount" aria-live="polite">' + esc("전체 " + news.length + "편을 표시하고 있습니다.") + "</p>");
  out.push('  <noscript><p class="note">주제·기간 필터는 자바스크립트를 켜면 쓸 수 있습니다. 아래에는 모든 글이 주제별로 정리되어 있습니다.</p></noscript>');

  topics.forEach((tp) => {
    const list = news.filter((a) => newsTopicOf(a.cat) === tp.key);
    out.push('  <section class="hub-sec" id="' + tp.id + '" data-hub-sec="' + tp.key + '" aria-labelledby="h-' + tp.id + '">');
    out.push('    <h2 id="h-' + tp.id + '">' + esc(tp.name) + '<span class="count">' + list.length + "편</span></h2>");
    out.push('    <p class="sec-note">' + esc(tp.note) + "</p>");
    out.push('    <div class="news-grid">');
    list.forEach((a) => {
      const tk = newsTopicOf(a.cat);
      const topicAttr = a.cat === "국내 AI" ? "news domestic" : tk;
      const rel = (a.tools || []).map((n) => toolByName.get(n)).filter(Boolean);
      out.push('      <article class="card news-card hub-card" data-hub-card data-topics="' + topicAttr + '" data-ago="' + daysAgo(a.date) + '">');
      out.push('        <div class="news-meta"><span class="tag kr">' + esc(a.cat) + '</span><time datetime="' + esc(a.date) + '">' + dotted(a.date) + "</time>" + (a.minutes ? "<span>· 약 " + a.minutes + "분</span>" : "") + "</div>");
      out.push('        <h3><a href="' + encodeURIComponent(a.id) + '.html">' + esc(a.title) + "</a></h3>");
      out.push('        <p class="news-sum">' + esc(a.summary) + "</p>");
      if (rel.length) out.push('        <p class="hub-tools">관련 AI: ' + rel.slice(0, 5).map((t) => '<a href="../tools/' + esc(t.slug) + '.html">' + esc(t.name) + "</a>").join(" · ") + "</p>");
      out.push("      </article>");
    });
    out.push("    </div>");
    out.push("  </section>");
  });
  out.push('  <p class="hub-empty" id="hubEmpty" hidden>' + esc("선택한 조건에 맞는 글이 없습니다. 주제나 기간을 넓혀 보세요.") + "</p>");
  out.push('  <div class="row" style="margin-top:26px"><a class="btn pri" href="../#/news">사이트 안 AI 소식·팁 화면</a><a class="btn" href="../tools/index.html">AI 서비스 전체 목록</a><a class="btn" href="../rss.xml">RSS 구독</a><a class="btn" href="../">홈</a></div>');
  out.push('  <p class="src note">' + esc("AI 대백과사전 · AI 소식·팁 허브 · 고정 주소: " + url) + " · <a href=\"../editorial-policy.html\">편집 기준</a></p>");
  out.push("</main>");
  footHtml("../").forEach((line) => out.push(line));
  out.push('<script src="../assets/nav.js?v=' + ASSET_V + '"></script>');
  out.push("<script>");
  out.push("(function(){");
  out.push("  var root=document.documentElement, KEY=\"aiwiki:theme\";");
  out.push("  var themeBtn=document.getElementById(\"themeBtn\");");
  out.push("  function themeLabel(){themeBtn.textContent=root.getAttribute(\"data-theme\")===\"dark\"?\"밝게\":\"어둡게\";}");
  out.push("  themeBtn.addEventListener(\"click\",function(){var n=root.getAttribute(\"data-theme\")===\"dark\"?\"light\":\"dark\";root.setAttribute(\"data-theme\",n);try{localStorage.setItem(KEY,JSON.stringify(n))}catch(e){}themeLabel();});");
  out.push("  themeLabel();");
  out.push("  var cards=[].slice.call(document.querySelectorAll(\"[data-hub-card]\"));");
  out.push("  var secs=[].slice.call(document.querySelectorAll(\"[data-hub-sec]\"));");
  out.push("  var topicBtns=[].slice.call(document.querySelectorAll(\"[data-hub-topic]\"));");
  out.push("  var dayBtns=[].slice.call(document.querySelectorAll(\"[data-hub-days]\"));");
  out.push("  var countEl=document.getElementById(\"hubCount\"), emptyEl=document.getElementById(\"hubEmpty\");");
  out.push("  var state={topic:\"all\",days:0};");
  out.push("  function matches(c){");
  out.push("    var tp=c.getAttribute(\"data-topics\")||\"\";");
  out.push("    if(state.topic!==\"all\" && (\" \"+tp+\" \").indexOf(\" \"+state.topic+\" \")<0) return false;");
  out.push("    if(state.days>0 && Number(c.getAttribute(\"data-ago\"))>state.days) return false;");
  out.push("    return true;");
  out.push("  }");
  out.push("  function apply(){");
  out.push("    var shown=0;");
  out.push("    cards.forEach(function(c){var ok=matches(c);c.classList.toggle(\"hide\",!ok);if(ok)shown++;});");
  out.push("    secs.forEach(function(s){var any=s.querySelector(\"[data-hub-card]:not(.hide)\");s.classList.toggle(\"hide\",!any);});");
  out.push("    if(countEl)countEl.textContent=shown+\"편을 표시하고 있습니다. (전체 \"+cards.length+\"편)\";");
  out.push("    if(emptyEl)emptyEl.hidden=shown>0;");
  out.push("    topicBtns.forEach(function(b){var on=b.getAttribute(\"data-hub-topic\")===state.topic;b.classList.toggle(\"on\",on);b.setAttribute(\"aria-pressed\",on?\"true\":\"false\");});");
  out.push("    dayBtns.forEach(function(b){var on=Number(b.getAttribute(\"data-hub-days\"))===state.days;b.classList.toggle(\"on\",on);b.setAttribute(\"aria-pressed\",on?\"true\":\"false\");});");
  out.push("  }");
  out.push("  topicBtns.forEach(function(b){b.addEventListener(\"click\",function(){state.topic=b.getAttribute(\"data-hub-topic\");apply();});});");
  out.push("  dayBtns.forEach(function(b){b.addEventListener(\"click\",function(){state.days=Number(b.getAttribute(\"data-hub-days\"));apply();});});");
  out.push("  apply();");
  out.push("})();");
  out.push("</script>");
  out.push("</body>");
  out.push("</html>");
  return out.join("\n") + "\n";
}

const toolsDir = new URL("../tools/", import.meta.url);
mkdirSync(toolsDir, { recursive: true });
tools.forEach((t) => writeFileSync(new URL(t.slug + ".html", toolsDir), renderToolPage(t)));
ended.forEach((t) => writeFileSync(new URL(t.slug + ".html", toolsDir), renderEndedPage(t)));
writeFileSync(new URL("index.html", toolsDir), renderToolsHub());
// 옛 서비스 페이지 정리(이름이 바뀌어 슬러그가 사라진 경우)
{
  const keepSlugs = new Set(tools.concat(ended).map((t) => t.slug + ".html"));
  keepSlugs.add("index.html");
  for (const f of readdirSync(toolsDir)) {
    if (!/\.html$/i.test(f) || keepSlugs.has(f)) continue;
    try { unlinkSync(new URL(f, toolsDir)); removed.push("tools/" + f); } catch (e) { console.warn("옛 서비스 페이지 정리 실패:", f, e.message); }
  }
}

// ---------- sitemap.xml ----------
// 홈·신뢰 페이지·전체 목록 허브·핵심 서비스 상세(v85: CORE_INDEX_NAMES만)·기능 안내·칼럼 정적 페이지.
// v85부터 noindex, follow로 둔 tools/*.html(일반 서비스·종료 기록)은 sitemap.xml에서 뺍니다.
const TRUST_PAGES = [
  { loc: SITE + "about.html", changefreq: "monthly", priority: "0.5" },
  { loc: SITE + "editorial-policy.html", changefreq: "monthly", priority: "0.5" },
  { loc: SITE + "contact.html", changefreq: "monthly", priority: "0.5" },
  { loc: SITE + "privacy.html", changefreq: "yearly", priority: "0.3" },
  { loc: SITE + "terms.html", changefreq: "monthly", priority: "0.4" }
];
const sitemapUrls = [
  { loc: SITE, lastmod: updated, changefreq: "weekly", priority: "1.0" }
].concat(TRUST_PAGES.map((p) => ({ loc: p.loc, lastmod: updated, changefreq: p.changefreq, priority: p.priority })))
  .concat([{ loc: toolsHubUrl, lastmod: updated, changefreq: "weekly", priority: "0.8" }])
  .concat(coreIndexTools.map((t) => ({ loc: toolUrl(t), lastmod: updated, changefreq: "monthly", priority: "0.6" })))
  .concat(FEATURES.map((f) => ({ loc: featureUrl(f.slug), lastmod: updated, changefreq: "monthly", priority: "0.8" })))
  .concat([{ loc: NEWS_HUB_URL, lastmod: updated, changefreq: "weekly", priority: "0.8" }])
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

console.log(`완료: AI 운영중 ${tools.length}개(종료 ${ended.length}개 포함 전체 등재 ${tools.length + ended.length}개), 니즈 ${needs.length}개, 세트 ${sets.length}개, 칼럼 ${news.length}편 (목록 갱신일 ${updated})`);
console.log(`rss.xml 생성: ${news.length}건 · sitemap.xml URL ${sitemapUrls.length}개 · 칼럼 정적 페이지 ${news.length}개 · 기능 안내 ${FEATURES.length}개 · AI 서비스 상세 ${tools.length + ended.length}개 (그중 index ${coreIndexTools.length}개 · noindex,follow ${tools.length + ended.length - coreIndexTools.length}개) (자산 v${ASSET_V})`);
if (missingCoreIndex.length) console.warn(`⚠ CORE_INDEX_NAMES에 있지만 운영 중 서비스로 없는 이름: ${missingCoreIndex.join(", ")}`);
if (removed.length) console.log(`정리한 옛 페이지: ${removed.join(", ")}`);
