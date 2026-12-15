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

const updated = new Date().toISOString().slice(0, 10);
writeFileSync(new URL("../data/data.js", import.meta.url),
  "/* 자동 생성 파일: scripts/build-data.mjs 로 다시 만드세요. */\nwindow.AI_DATA = " + JSON.stringify({ updated, tools, needs, sets, news }, null, 1) + ";\n");
console.log(`완료: AI ${tools.length}개, 니즈 ${needs.length}개, 세트 ${sets.length}개, 칼럼 ${news.length}편 (기준일 ${updated})`);
