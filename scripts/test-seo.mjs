// 사용법: node scripts/test-seo.mjs
// 구글·네이버 검색 최적화(SEO) 요소를 라이브 파일 기준으로 검증합니다.
//  - 메타 태그(title·description·canonical·og·네이버 소유확인)
//  - 구조화 데이터(JSON-LD): WebSite(SearchAction)·CollectionPage(ItemList)·FAQPage
//  - <h1> 1개, <noscript> 147개 목록, robots.txt, sitemap.xml, rss.xml
//  - 정적 자산 버전(?v=)과 sw.js 캐시 버전 일치
import { readFileSync, existsSync } from "node:fs";

const root = new URL("../", import.meta.url);
const read = (f) => readFileSync(new URL(f, root), "utf8");

function loadGlobal(file) {
  const win = {};
  globalThis.window = win;
  new Function("window", read(file))(win);
  return win;
}

const T = loadGlobal("data/data.js").AI_DATA.tools;
const newsRaw = JSON.parse(read("data/news.json"));
const news = (Array.isArray(newsRaw) ? newsRaw : newsRaw.articles || []).filter((a) => a && a.id && a.title);
const html = read("index.html");
const robots = read("robots.txt");
const sitemap = read("sitemap.xml");
const rss = read("rss.xml");
const sw = read("sw.js");

let pass = 0;
const fails = [];
function check(name, fn) {
  let out;
  try { out = fn(); } catch (e) { out = { ok: false, why: e.message }; }
  const ok = out === true || (out && out.ok);
  if (ok) pass++;
  else fails.push(`[${name}] ${(out && out.why) || "조건 불충족"}`);
}

/* ---------- 0. XML 문법 도우미 ---------- */
function xmlProblems(xml) {
  const problems = [];
  const bare = xml.match(/&(?!(amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/g);
  if (bare) problems.push(`이스케이프 안 된 & ${bare.length}개`);
  // 태그 짝 검사(자기닫힘·주석·CDATA 제외)
  const body = xml.replace(/<\?[\s\S]*?\?>/g, "").replace(/<!--[\s\S]*?-->/g, "").replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, "");
  const stack = [];
  const tagRe = /<(\/?)([A-Za-z_:][\w:.-]*)([^>]*?)(\/?)>/g;
  let m;
  while ((m = tagRe.exec(body))) {
    const [, close, name, , selfClose] = m;
    if (selfClose) continue;
    if (close) {
      if (stack.pop() !== name) { problems.push(`</${name}> 짝이 맞지 않음`); break; }
    } else stack.push(name);
  }
  if (stack.length) problems.push(`닫히지 않은 태그: ${stack.join(", ")}`);
  return problems;
}

function field(item, tag) {
  const open = "<" + tag;
  const close = "</" + tag + ">";
  const start = item.indexOf(open);
  if (start < 0) return "";
  const from = item.indexOf(">", start) + 1;
  const to = item.indexOf(close, from);
  if (to < 0) return "";
  let v = item.slice(from, to).trim();
  if (v.indexOf("<![CDATA[") === 0 && v.slice(-3) === "]]>") v = v.slice(9, -3).trim();
  return v.split("&lt;").join("<").split("&gt;").join(">").split("&quot;").join(String.fromCharCode(34)).split("&apos;").join(String.fromCharCode(39)).split("&amp;").join("&");
}

/* ---------- 1. 기본 메타 태그 ---------- */
const meta = (name, attr = "name") => {
  const m = html.match(new RegExp(`<meta ${attr}="${name}" content="([^"]*)"`));
  return m ? m[1] : "";
};
const head = html.slice(0, html.indexOf("</head>"));

check("html lang=ko", () => (/<html lang="ko">/.test(html) ? true : { ok: false, why: "html lang 이 ko 가 아님" }));

const title = (head.match(/<title>([^<]*)<\/title>/) || [])[1] || "";
check("title 길이 15~45자", () =>
  title.length >= 15 && title.length <= 45 ? true : { ok: false, why: `${title.length}자: ${title}` });
check("title 핵심 키워드", () =>
  /AI 대백과사전/.test(title) && /AI 사이트 추천|무료 AI/.test(title) ? true : { ok: false, why: title });

const desc = meta("description");
check("description 50~110자", () =>
  desc.length >= 50 && desc.length <= 110 ? true : { ok: false, why: `${desc.length}자` });
check("description 핵심 키워드 4종", () => {
  const missing = ["AI 대백과사전", "AI 백과사전", "AI 사이트 추천", "무료 AI"].filter((k) => !desc.includes(k));
  return missing.length ? { ok: false, why: "빠진 키워드: " + missing.join(", ") } : true;
});
check("robots meta index,follow", () => (/index,\s*follow/.test(meta("robots")) ? true : { ok: false, why: 'robots meta 없음' }));
check("naver-site-verification 40자리", () => {
  const v = meta("naver-site-verification");
  return /^[0-9a-f]{40}$/.test(v) ? true : { ok: false, why: `값: ${v || "(없음)"}` };
});
check("google-site-verification 존재", () => {
  const n = (html.match(/name="google-site-verification"/g) || []).length;
  return n >= 1 ? true : { ok: false, why: "태그 없음" };
});
check("canonical = 공식 주소", () => {
  const m = head.match(/<link rel="canonical" href="([^"]*)"/);
  return m && m[1] === "https://bookforai.github.io/" ? true : { ok: false, why: (m && m[1]) || "canonical 없음" };
});
check("og:title / og:description / og:url / og:image", () => {
  const missing = [
    ["og:title", meta("og:title", "property")],
    ["og:description", meta("og:description", "property")],
    ["og:url", meta("og:url", "property")],
    ["og:image", meta("og:image", "property")]
  ].filter(([, v]) => !v).map(([k]) => k);
  return missing.length ? { ok: false, why: "없음: " + missing.join(", ") } : true;
});
check("og:image 절대 주소·og:url 일치", () => {
  const img = meta("og:image", "property"), url = meta("og:url", "property");
  return /^https:\/\/bookforai\.github\.io\/assets\/og-cover\.png$/.test(img) && url === "https://bookforai.github.io/"
    ? true : { ok: false, why: `image=${img} url=${url}` };
});
check("RSS 자동 발견 링크(head)", () => {
  const m = head.match(/<link rel="alternate" type="application\/rss\+xml"[^>]*href="([^"]*)"/);
  return m && m[1] === "https://bookforai.github.io/rss.xml" ? true : { ok: false, why: (m && m[1]) || "rel=alternate RSS 링크 없음" };
});

/* ---------- 2. 시맨틱 구조 ---------- */
check("<h1> 1개", () => {
  const n = (html.match(/<h1[\s>]/g) || []).length;
  return n === 1 ? true : { ok: false, why: `${n}개` };
});
check("header/main/footer 시맨틱 태그", () => {
  const missing = ["<header", "<main", "<footer"].filter((t) => !html.includes(t)).map((t) => t.slice(1));
  return missing.length ? { ok: false, why: "없음: " + missing.join(", ") } : true;
});
check(`<noscript> 목록 ${T.length}개 일치`, () => {
  const ns = html.slice(html.indexOf("<noscript>"), html.indexOf("</noscript>"));
  const n = (ns.match(/<li>/g) || []).length;
  return n === T.length ? true : { ok: false, why: `${n}개 (데이터 ${T.length}개)` };
});
check("noscript 목록 분류 소제목 존재", () => {
  const ns = html.slice(html.indexOf("<noscript>"), html.indexOf("</noscript>"));
  const cats = [...new Set(T.map((t) => t.cat))];
  const missing = cats.filter((c) => !ns.includes(c));
  return missing.length ? { ok: false, why: "빠진 분류: " + missing.join(", ") } : true;
});

/* ---------- 3. 구조화 데이터(JSON-LD) ---------- */
let blocks = [];
check("JSON-LD 블록 파싱", () => {
  blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
  return blocks.length >= 3 ? true : { ok: false, why: `${blocks.length}개` };
});
const byType = (t) => blocks.find((b) => b["@type"] === t);

check("WebSite + SearchAction", () => {
  const w = byType("WebSite");
  if (!w) return { ok: false, why: "WebSite 없음" };
  const pa = w.potentialAction;
  if (!pa || pa["@type"] !== "SearchAction") return { ok: false, why: "potentialAction(SearchAction) 없음" };
  const url = (pa.target && (pa.target.urlTemplate || pa.target.url)) || "";
  if (!url.includes("{search_term_string}")) return { ok: false, why: "urlTemplate 에 {search_term_string} 없음" };
  if (!/query-input/.test(JSON.stringify(pa))) return { ok: false, why: "query-input 없음" };
  if (!/^https:\/\/bookforai\.github\.io\//.test(url)) return { ok: false, why: `urlTemplate=${url}` };
  return true;
});
check("CollectionPage + ItemList 링크", () => {
  const c = byType("CollectionPage");
  if (!c) return { ok: false, why: "CollectionPage 없음" };
  if (!c.isPartOf || !(String(c.isPartOf["@id"] || "").indexOf("#website") >= 0)) return { ok: false, why: "isPartOf(#website) 없음" };
  return true;
});
check(`ItemList ${T.length}개 전부 데이터와 일치`, () => {
  const c = byType("CollectionPage");
  const list = c && c.mainEntity;
  if (!list || list["@type"] !== "ItemList") return { ok: false, why: "mainEntity ItemList 없음" };
  if (list.numberOfItems !== T.length) return { ok: false, why: `numberOfItems=${list.numberOfItems} (데이터 ${T.length})` };
  const els = list.itemListElement || [];
  if (els.length !== T.length) return { ok: false, why: `itemListElement ${els.length}개` };
  const bad = [];
  els.forEach((el, i) => {
    const t = T[i];
    if (!t) return bad.push(`position ${el.position}: 데이터 없음`);
    if (el.position !== t.id) bad.push(`position ${el.position} ≠ id ${t.id}`);
    if (el.name !== t.name) bad.push(`이름 ${el.name} ≠ ${t.name}`);
    if (String(el.url || "").replace(/\/$/, "") !== String(t.url || "").replace(/\/$/, "")) bad.push(`URL ${el.name}: ${el.url} ≠ ${t.url}`);
  });
  return bad.length ? { ok: false, why: bad.slice(0, 3).join(" / ") } : true;
});
check("FAQPage 질문이 본문과 일치", () => {
  const f = byType("FAQPage");
  if (!f) return { ok: false, why: "FAQPage 없음" };
  const qs = (f.mainEntity || []).filter((q) => q["@type"] === "Question");
  const items = html.slice(html.indexOf('class="faq-grid"')).slice(0, 8000);
  const h3 = [...items.matchAll(/<h3>([^<]*)<\/h3>/g)].map((m) => m[1]);
  if (!qs.length) return { ok: false, why: "Question 없음" };
  if (qs.length !== h3.length) return { ok: false, why: `JSON-LD ${qs.length}개 vs 본문 ${h3.length}개` };
  const bad = qs.filter((q) => !h3.includes(q.name));
  if (bad.length) return { ok: false, why: "본문에 없는 질문: " + bad.map((q) => q.name).join(", ") };
  const noAnswer = qs.filter((q) => !q.acceptedAnswer || !q.acceptedAnswer.text);
  return noAnswer.length ? { ok: false, why: "답변 없음: " + noAnswer.length + "개" } : true;
});

/* ---------- 4. robots.txt / sitemap.xml ---------- */
check("robots.txt 네이버 Yeti 허용", () => {
  if (!/User-agent:\s*Yeti/i.test(robots)) return { ok: false, why: "User-agent: Yeti 없음" };
  const group = robots.slice(robots.toLowerCase().indexOf("user-agent: yeti"));
  const body = group.split(/\n\s*\n/)[0];
  return /Allow:\s*\//.test(body) ? true : { ok: false, why: "Yeti 그룹에 Allow: / 없음" };
});
check("robots.txt 전체 허용 + Sitemap 명시", () => {
  if (!/User-agent:\s*\*/.test(robots)) return { ok: false, why: "User-agent: * 없음" };
  if (!/^Sitemap:\s*https:\/\/bookforai\.github\.io\/sitemap\.xml$/m.test(robots)) return { ok: false, why: "Sitemap 줄 없음" };
  return true;
});
check("sitemap.xml XML 문법", () => {
  const p = xmlProblems(sitemap);
  return p.length ? { ok: false, why: p.join(", ") } : true;
});
check("sitemap.xml 메인 URL·lastmod", () => {
  if (!sitemap.includes("<loc>https://bookforai.github.io/</loc>")) return { ok: false, why: "메인 URL 없음" };
  if (!/<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/.test(sitemap)) return { ok: false, why: "lastmod 없음" };
  return true;
});

/* ---------- 5. rss.xml ---------- */
check("rss.xml 파일 존재", () => (existsSync(new URL("rss.xml", root)) ? true : { ok: false, why: "rss.xml 없음" }));
check("rss.xml XML 문법", () => {
  const p = xmlProblems(rss);
  return p.length ? { ok: false, why: p.join(", ") } : true;
});
check("rss.xml 채널 정보", () => {
  if (!/<rss version="2\.0"/.test(rss)) return { ok: false, why: "rss 2.0 아님" };
  if (!/<language>ko(-KR)?<\/language>/.test(rss)) return { ok: false, why: "language 없음" };
  if (!/atom:link href="https:\/\/bookforai\.github\.io\/rss\.xml" rel="self"/.test(rss)) return { ok: false, why: "atom:link self 없음" };
  if (!/<link>https:\/\/bookforai\.github\.io\/<\/link>/.test(rss)) return { ok: false, why: "channel link 없음" };
  return true;
});
check(`rss.xml 글 ${news.length}건 전부`, () => {
  const items = [...rss.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => m[1]);
  if (items.length !== news.length) return { ok: false, why: `${items.length}건 (news.json ${news.length}건)` };
  const bad = [];
  items.forEach((it, i) => {
    const a = news[i];
    if (field(it, "title") !== a.title) bad.push(`title 불일치: ${field(it, "title")}`);
    if (!field(it, "link").includes("#/news?id=" + a.id)) bad.push(`link 불일치: ${a.id}`);
    if (!field(it, "guid")) bad.push(`guid 없음: ${a.id}`);
    if (isNaN(Date.parse(field(it, "pubDate")))) bad.push(`pubDate 형식 오류: ${a.id}`);
    if (!field(it, "description")) bad.push(`description 없음: ${a.id}`);
  });
  const links = items.map((it) => field(it, "link"));
  if (new Set(links).size !== links.length) bad.push("link 중복");
  return bad.length ? { ok: false, why: bad.slice(0, 3).join(" / ") } : true;
});

/* ---------- 6. 정적 자산 버전 일치 ---------- */
check("index.html ?v= 버전 통일", () => {
  const vs = [...html.matchAll(/\?v=(\d+)/g)].map((m) => m[1]);
  if (!vs.length) return { ok: false, why: "?v= 없음" };
  const uniq = [...new Set(vs)];
  return uniq.length === 1 ? true : { ok: false, why: "버전 섞임: " + uniq.join(", ") };
});
check("sw.js VERSION 이 ?v= 와 일치", () => {
  const v = (html.match(/\?v=(\d+)/) || [])[1];
  const m = sw.match(/var VERSION = "aiwiki-v(\d+)"/);
  return m && m[1] === v ? true : { ok: false, why: `sw=${m && m[1]} / ?v=${v}` };
});

/* ---------- 결과 ---------- */
console.log("SEO 점검 결과");
console.log("─".repeat(78));
console.log(`title(${title.length}자): ${title}`);
console.log(`description(${desc.length}자): ${desc}`);
console.log(`JSON-LD ${blocks.length}블록 · 도구 ${T.length}개 · 소식 ${news.length}편 · RSS 아이템 ${(rss.match(/<item>/g) || []).length}건`);
console.log("─".repeat(78));
console.log(`통과 ${pass} / 실패 ${fails.length}`);
if (fails.length) {
  console.log("\n실패 목록:");
  fails.forEach((f) => console.log(" ✗ " + f));
  process.exit(1);
}
console.log("모든 SEO 점검 통과 ✅");
