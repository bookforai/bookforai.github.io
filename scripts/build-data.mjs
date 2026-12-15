// 사용법: node scripts/build-data.mjs
// data/tools.csv, data/needs.csv, data/sets.csv 를 읽어 data/data.js 를 다시 만듭니다.
import { readFileSync, writeFileSync } from "node:fs";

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
const feedItems = news.map((a) => {
  const url = SITE + "#/news?id=" + encodeURIComponent(a.id);
  return [
    "    <item>",
    "      <title>" + xmlEsc(a.title) + "</title>",
    "      <link>" + xmlEsc(url) + "</link>",
    '      <guid isPermaLink="false">' + xmlEsc(url) + "</guid>",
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

console.log(`완료: AI ${tools.length}개, 니즈 ${needs.length}개, 세트 ${sets.length}개, 칼럼 ${news.length}편 (기준일 ${updated})`);
console.log(`rss.xml 생성: ${news.length}건`);
