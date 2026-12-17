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
const feedItems = news.map((a) => {
  const url = newsUrl(a);
  return [
    "    <item>",
    "      <title>" + xmlEsc(a.title) + "</title>",
    "      <link>" + xmlEsc(url) + "</link>",
    '      <guid isPermaLink="true">' + xmlEsc(url) + "</guid>",
    "      <pubDate>" + rfc822(a.date) + "</pubDate>",
    "      <category>" + xmlEsc(a.cat) + "</category>",
    "      <description>" + xmlEsc(a.summary) + "</description>",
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
  const row = (label, fn) => '            <tr><th scope="row">' + label + "</th>" + list.map((t) => "<td>" + fn(t) + "</td>").join("") + "</tr>";
  return [
    '        <div class="table-wrap">',
    '          <table class="tbl">',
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
/* 다음에 읽을 글: 같은 분류를 먼저, 그다음 최신순 (사이트 안 '다음 읽을 글'과 같은 규칙) */
function otherArticles(a, n) {
  const rest = news.filter((x) => x.id !== a.id);
  const same = rest.filter((x) => x.cat === a.cat);
  const other = rest.filter((x) => x.cat !== a.cat);
  return same.concat(other).slice(0, n || 3);
}

const HEAD_JS = "(function(){try{var k=\"aiwiki:theme\",v=localStorage.getItem(k),t=v?JSON.parse(v):null;if(!t)t=(window.matchMedia&&matchMedia(\"(prefers-color-scheme: dark)\").matches)?\"dark\":\"light\";document.documentElement.setAttribute(\"data-theme\",t);}catch(e){}})();";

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
  out.push('<header class="top">');
  out.push('  <div class="wrap top-in">');
  out.push('    <a class="logo" href="../"><span class="logo-mark">AI</span><span>대백과사전</span></a>');
  out.push('    <nav class="nav" aria-label="주 메뉴">');
  out.push('      <a href="../">홈</a>');
  out.push('      <a href="../#/tools">전체 목록</a>');
  out.push('      <a href="../#/guide">니즈별 가이드</a>');
  out.push('      <a href="../#/compare">AI 비교</a>');
  out.push('      <a href="../#/news" class="on" aria-current="page">AI 소식·팁</a>');
  out.push("    </nav>");
  out.push('    <button class="icon-btn" id="themeBtn" aria-label="화면 테마 바꾸기">테마</button>');
  out.push("  </div>");
  out.push("</header>");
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

// ---------- sitemap.xml ----------
// 홈·개인정보처리방침·칼럼 정적 페이지 전부. (칼럼이 늘면 자동으로 함께 늘어납니다)
const sitemapUrls = [
  { loc: SITE, lastmod: updated, changefreq: "weekly", priority: "1.0" },
  { loc: SITE + "privacy.html", lastmod: updated, changefreq: "yearly", priority: "0.3" }
].concat(news.map((a) => ({ loc: newsUrl(a), lastmod: /^\d{4}-\d{2}-\d{2}$/.test(String(a.date)) ? a.date : updated, changefreq: "monthly", priority: "0.7" })));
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
console.log(`rss.xml 생성: ${news.length}건 · sitemap.xml URL ${sitemapUrls.length}개 · 칼럼 정적 페이지 ${news.length}개 (자산 v${ASSET_V})`);
if (removed.length) console.log(`정리한 옛 페이지: ${removed.join(", ")}`);
