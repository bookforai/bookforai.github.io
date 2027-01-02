// 사용법: node scripts/test-seo.mjs
// 구글·네이버 검색 최적화(SEO) 요소를 라이브 파일 기준으로 검증합니다.
//  - 메타 태그(title·description·canonical·og·네이버 소유확인)
//  - 구조화 데이터(JSON-LD): WebSite(SearchAction)·CollectionPage(ItemList)·FAQPage
//  - <h1> 1개, <noscript> 147개 목록, robots.txt, sitemap.xml, rss.xml
//  - 정적 자산 버전(?v=)과 sw.js 캐시 버전 일치
import { readFileSync, existsSync, readdirSync } from "node:fs";

const root = new URL("../", import.meta.url);
const read = (f) => readFileSync(new URL(f, root), "utf8");

function loadGlobal(file) {
  const win = {};
  globalThis.window = win;
  new Function("window", read(file))(win);
  return win;
}

const DATA = loadGlobal("data/data.js").AI_DATA;
const T = DATA.tools;            // 운영 중 서비스
const ENDED = DATA.ended || [];  // 상태=종료(기록 페이지로만 남긴) 서비스
const T_ALL = T.concat(ENDED);
const newsRaw = JSON.parse(read("data/news.json"));
const news = (Array.isArray(newsRaw) ? newsRaw : newsRaw.articles || []).filter((a) => a && a.id && a.title);
const html = read("index.html");
const robots = read("robots.txt");
const sitemap = read("sitemap.xml");
const rss = read("rss.xml");
const sw = read("sw.js");

/* v85: 색인 허용(index)·sitemap 포함할 핵심 대표 서비스 목록은 scripts/build-data.mjs 의
   CORE_INDEX_NAMES 하나로 관리합니다. 나머지 tools/*.html 은 noindex, follow + sitemap 제외. */
const BUILD_SRC = read("scripts/build-data.mjs");
const CORE = [...((BUILD_SRC.match(/const CORE_INDEX_NAMES = \[([\s\S]*?)\];/) || [])[1] || "").matchAll(/"([^"]+)"/g)].map((m) => m[1]);
const CORE_T = T.filter((t) => CORE.includes(t.name));
const robotsOf = (h) => (h.match(/<meta name="robots" content="([^"]*)"/) || [])[1] || "";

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
check("description 50~80자 (네이버 기준)", () =>
  desc.length >= 50 && desc.length <= 80 ? true : { ok: false, why: `${desc.length}자` });
check("description 핵심 키워드 4종", () => {
  const missing = ["AI 대백과사전", "AI 백과사전", "AI 사이트 추천", "무료 AI"].filter((k) => !desc.includes(k));
  return missing.length ? { ok: false, why: "빠진 키워드: " + missing.join(", ") } : true;
});
check("description·title 에 AI 추천·AI 비교 키워드", () => {
  const missing = [];
  if (!desc.includes("AI 추천")) missing.push("description:AI 추천");
  if (!desc.includes("AI 비교")) missing.push("description:AI 비교");
  if (!title.includes("AI 비교")) missing.push("title:AI 비교");
  return missing.length ? { ok: false, why: missing.join(", ") } : true;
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
  return /^https:\/\/bookforai\.github\.io\/assets\/og-cover-fixed\.png$/.test(img) && url === "https://bookforai.github.io/"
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

/* ---------- 2-1. 첫 화면 정적 HTML(ssr-fallback, 검색 로봇·JS 꺼짐 대비) ---------- */
const ssrStart = html.indexOf('<section class="ssr-fallback"');
const ssr = ssrStart >= 0 ? html.slice(ssrStart, html.indexOf("</section>", ssrStart)) : "";
check("초기 정적 HTML 블록 존재", () =>
  ssr ? true : { ok: false, why: '<section class="ssr-fallback"> 없음' });
check("초기 정적 HTML h1 문구", () => {
  const m = ssr.match(/<h1[^>]*>([^<]*)<\/h1>/);
  const want = "AI 대백과사전 — 목적별 AI 사이트 추천 · 무료 AI 모음";
  return m && m[1].trim() === want ? true : { ok: false, why: (m && m[1]) || "h1 없음" };
});
check(`초기 정적 HTML 분류 ${[...new Set(T.map((t) => t.cat))].length}개·개수 일치`, () => {
  const cats = [...new Set(T.map((t) => t.cat))];
  const items = [...ssr.matchAll(/<li><h3><a href="#\/tools\?cat=([^"]+)">([^<]+)<\/a> <span class="ssr-cnt">(\d+)개<\/span><\/h3><p>([\s\S]*?)<\/p><\/li>/g)];
  const bad = [];
  if (items.length !== cats.length) bad.push(`분류 항목 ${items.length}개 (데이터 ${cats.length}개)`);
  const seen = [];
  items.forEach(([, catQ, name, n, rest]) => {
    seen.push(name);
    if (!cats.includes(name)) bad.push(`모르는 분류: ${name}`);
    let dec = "";
    try { dec = decodeURIComponent(catQ); } catch (e) { bad.push(`${name}: 잘못된 분류 링크`); }
    if (dec !== name) bad.push(`${name}: 분류 링크 ${dec}`);
    const have = T.filter((t) => t.cat === name).length;
    if (have !== +n) bad.push(`${name}: ${n}개 표기 ≠ 데이터 ${have}개`);
    const links = [...rest.matchAll(/href="#\/tool\/(\d+)"/g)].map((m) => +m[1]);
    if (links.length < 2) bad.push(`${name}: 대표 AI 링크 ${links.length}개`);
    links.forEach((id) => {
      const t = T.find((x) => x.id === id);
      if (!t) bad.push(`${name}: 없는 도구 id ${id}`);
      else if (t.cat !== name) bad.push(`${name}: ${t.name} 은 다른 분류(${t.cat})`);
    });
  });
  const missing = cats.filter((c) => !seen.includes(c));
  if (missing.length) bad.push("빠진 분류: " + missing.join(", "));
  return bad.length ? { ok: false, why: bad.slice(0, 3).join(" / ") } : true;
});
check("초기 정적 HTML 시멘틱 제목(h2 4개 이상·h3 18개)", () => {
  const h2 = (ssr.match(/<h2[\s>]/g) || []).length;
  const h3 = (ssr.match(/<h3[\s>]/g) || []).length;
  const cats = [...new Set(T.map((t) => t.cat))].length;
  if (h2 < 4) return { ok: false, why: `h2 ${h2}개` };
  if (h3 !== cats) return { ok: false, why: `h3 ${h3}개 (분류 ${cats}개)` };
  return true;
});
check("초기 정적 HTML 본문 분량·핵심 문구", () => {
  const plain = ssr.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  const need = ["AI 대백과사전", "AI 사이트 추천", "AI 추천", "무료 AI", "AI 비교", "분류별 대표 AI"];
  const missing = need.filter((k) => !plain.includes(k));
  if (missing.length) return { ok: false, why: "빠진 문구: " + missing.join(", ") };
  if (plain.length < 3000) return { ok: false, why: `본문 ${plain.length}자` };
  return true;
});
check("초기 정적 HTML 무료 통계 일치", () => {
  const cnt = (p) => T.filter((t) => t.price === p).length;
  const want = [
    ["완전 무료", /완전 무료 (\d+)개/, cnt("무료")],
    ["부분무료", /유료로 바뀌는 서비스 (\d+)개/, cnt("부분무료")],
    ["유료", /유료 전용 (\d+)개/, cnt("유료")]
  ];
  const bad = [];
  want.forEach(([label, re, n]) => {
    const m = ssr.match(re);
    if (!m) bad.push(label + " 문구 없음");
    else if (+m[1] !== n) bad.push(`${label}: ${m[1]}개 표기 ≠ 데이터 ${n}개`);
  });
  if (!ssr.includes(T.length + "개를")) bad.push(`서비스 ${T.length}개 표기 없음`);
  return bad.length ? { ok: false, why: bad.join(" / ") } : true;
});
check(`초기 정적 HTML 칼럼 링크 ${news.length}편`, () => {
  const links = [...ssr.matchAll(/href="news\/([A-Za-z0-9_-]+)\.html"/g)].map((m) => m[1]).filter((id) => id !== "index");
  const missing = news.map((a) => a.id).filter((id) => !links.includes(id));
  const extra = [...new Set(links)].filter((id) => !news.some((a) => a.id === id));
  if (missing.length) return { ok: false, why: "빠진 칼럼: " + missing.join(", ") };
  if (extra.length) return { ok: false, why: "없는 칼럼 링크: " + extra.join(", ") };
  return true;
});
check("초기 정적 HTML 대표 AI 내부 링크", () => {
  const ids = [...ssr.matchAll(/href="#\/tool\/(\d+)"/g)].map((m) => +m[1]);
  if (ids.length < 5) return { ok: false, why: `#/tool 링크 ${ids.length}개` };
  const bad = ids.filter((id) => !T.some((t) => t.id === id));
  return bad.length ? { ok: false, why: "없는 도구 id: " + bad.join(", ") } : true;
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
check(`ItemList 운영 중 ${T.length}개 전부 데이터와 일치`, () => {
  const c = byType("CollectionPage");
  const list = c && c.mainEntity;
  if (!list || list["@type"] !== "ItemList") return { ok: false, why: "mainEntity ItemList 없음" };
  if (list.numberOfItems !== T.length) return { ok: false, why: `numberOfItems=${list.numberOfItems} (운영 중 ${T.length})` };
  const els = list.itemListElement || [];
  if (els.length !== T.length) return { ok: false, why: `itemListElement ${els.length}개` };
  const bad = [];
  els.forEach((el, i) => {
    const t = T[i];
    if (!t) return bad.push(`position ${el.position}: 데이터 없음`);
    if (el.position !== i + 1) bad.push(`position ${el.position} ≠ 순번 ${i + 1}`);
    if (el.name !== t.name) bad.push(`이름 ${el.name} ≠ ${t.name}`);
    if (String(el.url || "").replace(/\/$/, "") !== String(t.url || "").replace(/\/$/, "")) bad.push(`URL ${el.name}: ${el.url} ≠ ${t.url}`);
  });
  const endedNames = ENDED.map((t) => t.name);
  if (els.some((el) => endedNames.includes(el.name))) bad.push("ItemList에 종료 서비스 포함");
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
check("sitemap.xml 날짜 형식(W3C)·호스트 일치·중복 없음", () => {
  const bad = [];
  const lastmods = [...sitemap.matchAll(/<lastmod>([^<]*)<\/lastmod>/g)].map((m) => m[1]);
  if (lastmods.length < 15) bad.push(`lastmod ${lastmods.length}개`);
  lastmods.forEach((d) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || isNaN(Date.parse(d + "T00:00:00Z"))) bad.push(`날짜 형식 오류: ${d}`);
  });
  const locs = [...sitemap.matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => m[1]);
  if (new Set(locs).size !== locs.length) bad.push("중복 loc");
  if (locs.some((u) => !u.startsWith("https://bookforai.github.io/"))) bad.push("호스트 불일치 loc");
  return bad.length ? { ok: false, why: bad.slice(0, 3).join(" / ") } : true;
});
check("robots.txt 빙 Bingbot 허용", () => {
  if (!/User-agent:\s*Bingbot/i.test(robots)) return { ok: false, why: "User-agent: Bingbot 없음" };
  const group = robots.slice(robots.toLowerCase().indexOf("user-agent: bingbot"));
  const body = group.split(/\n\s*\n/)[0];
  return /Allow:\s*\//.test(body) ? true : { ok: false, why: "Bingbot 그룹에 Allow: / 없음" };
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
    if (field(it, "link") !== "https://bookforai.github.io/news/" + a.id + ".html") bad.push(`link 불일치: ${a.id} → ${field(it, "link")}`);
    if (field(it, "guid") !== "https://bookforai.github.io/news/" + a.id + ".html") bad.push(`guid 불일치: ${a.id}`);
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

/* ---------- 7. 칼럼 정적 페이지(news/{id}.html) ---------- */
const decodeEnt = (s) => String(s).split("&lt;").join("<").split("&gt;").join(">")
  .split("&quot;").join(String.fromCharCode(34)).split("&#39;").join(String.fromCharCode(39))
  .split("&apos;").join(String.fromCharCode(39)).split("&amp;").join("&");
const canonOf = (a) => "https://bookforai.github.io/news/" + a.id + ".html";
const FEATURE_SLUGS = ["ai-compare", "ai-mbti", "ai-saver"];
const featCanon = (s) => "https://bookforai.github.io/features/" + s + ".html";
const TRUST_FILES = ["about.html", "editorial-policy.html", "contact.html", "terms.html", "privacy.html"];
const NEWS_HUB_CANON = "https://bookforai.github.io/news/index.html";
const TRUST_CANON = TRUST_FILES.map((f) => "https://bookforai.github.io/" + f);
const TOOLS_HUB_CANON = "https://bookforai.github.io/tools/index.html";
const toolCanon = (t) => "https://bookforai.github.io/tools/" + t.slug + ".html";
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const pages = new Map();
const toolPages = new Map();
const endedPages = new Map();
const trustPages = new Map();

check(`news/*.html ${news.length}편 데이터와 일치`, () => {
  const dir = new URL("news/", root);
  if (!existsSync(dir)) return { ok: false, why: "news 폴더 없음" };
  const files = readdirSync(dir).filter((f) => /\.html$/i.test(f) && f !== "index.html").sort();
  const want = news.map((a) => a.id + ".html").sort();
  if (JSON.stringify(files) !== JSON.stringify(want)) return { ok: false, why: `파일 [${files.join(", ")}] / 기대 [${want.join(", ")}]` };
  if (!existsSync(new URL("news/index.html", root))) return { ok: false, why: "news/index.html 허브 없음" };
  news.forEach((a) => pages.set(a.id, read("news/" + a.id + ".html")));
  return true;
});

check("칼럼 페이지 title·description·canonical·OG·Twitter", () => {
  const bad = [];
  const descSeen = new Map();
  news.forEach((a) => {
    const h = pages.get(a.id) || "";
    if (!h) { bad.push(a.id + ": 파일 없음"); return; }
    const canon = canonOf(a);
    const t = (h.match(/<title>([^<]*)<\/title>/) || [])[1] || "";
    if (!decodeEnt(t).includes(a.title)) bad.push(a.id + ": title");
    if (!t.includes("AI 대백과사전")) bad.push(a.id + ": title 브랜드");
    const d = (h.match(/<meta name="description" content="([^"]*)"/) || [])[1] || "";
    const dl = decodeEnt(d).length;
    if (!dl) bad.push(a.id + ": description 없음");
    else if (dl < 40 || dl > 80) bad.push(a.id + ": description 길이 " + dl + "자(네이버 40~80자)");
    if (descSeen.has(decodeEnt(d))) bad.push(a.id + ": description 중복(" + descSeen.get(decodeEnt(d)) + ")");
    descSeen.set(decodeEnt(d), a.id);
    if (!h.includes('<link rel="canonical" href="' + canon + '">')) bad.push(a.id + ": canonical");
    const og = (k) => (h.match(new RegExp('<meta property="og:' + k + '" content="([^"]*)"')) || [])[1] || "";
    if (og("type") !== "article") bad.push(a.id + ": og:type");
    if (og("url") !== canon) bad.push(a.id + ": og:url");
    if (!og("title") || !og("description")) bad.push(a.id + ": og:title/description");
    if (og("image") !== "https://bookforai.github.io/assets/og-cover-fixed.png") bad.push(a.id + ": og:image");
    const tw = (k) => (h.match(new RegExp('<meta name="twitter:' + k + '" content="([^"]*)"')) || [])[1] || "";
    if (tw("card") !== "summary_large_image" || !tw("title") || !tw("image")) bad.push(a.id + ": twitter 카드");
    if (!/index,\s*follow/.test((h.match(/<meta name="robots" content="([^"]*)"/) || [])[1] || "")) bad.push(a.id + ": robots meta");
  });
  return bad.length ? { ok: false, why: bad.slice(0, 5).join(" / ") } : true;
});

check("칼럼 페이지 GA4·애드센스·소유확인 메타", () => {
  const bad = [];
  news.forEach((a) => {
    const h = pages.get(a.id) || "";
    if (!h) return bad.push(a.id + ": 파일 없음");
    const ga = (html.match(/googletagmanager\.com\/gtag\/js\?id=([\w-]+)/) || [])[1] || "";
    if (!ga || !h.includes("googletagmanager.com/gtag/js?id=" + ga)) bad.push(a.id + ": GA4 로더");
    if (!/gtag\(\s*'config'\s*,\s*'G-SNBJVCD7XH'\s*\)/.test(h)) bad.push(a.id + ": GA4 config");
    if (!h.includes("pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-3098318581184970")) bad.push(a.id + ": 애드센스");
    if (!h.includes('name="naver-site-verification" content="' + meta("naver-site-verification") + '"')) bad.push(a.id + ": 네이버 소유확인");
    if (!h.includes('name="google-site-verification"')) bad.push(a.id + ": 구글 소유확인");
  });
  return bad.length ? { ok: false, why: bad.slice(0, 5).join(" / ") } : true;
});

check("칼럼 페이지 JSON-LD Article·BreadcrumbList", () => {
  const bad = [];
  news.forEach((a) => {
    const h = pages.get(a.id) || "";
    const canon = canonOf(a);
    let blocks2 = [];
    try { blocks2 = [...h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1])); }
    catch (e) { return bad.push(a.id + ": JSON-LD 파싱 실패"); }
    const art = blocks2.find((b) => b["@type"] === "Article");
    const bc = blocks2.find((b) => b["@type"] === "BreadcrumbList");
    if (!art) bad.push(a.id + ": Article 없음");
    else {
      if (art.headline !== a.title) bad.push(a.id + ": headline");
      if (art.articleSection !== a.cat) bad.push(a.id + ": articleSection");
      if (!String(art.datePublished || "").startsWith(a.date)) bad.push(a.id + ": datePublished");
      if (!art.publisher || !art.publisher.logo) bad.push(a.id + ": publisher/logo");
      if (art.mainEntityOfPage && String(art.mainEntityOfPage["@id"] || "") !== canon) bad.push(a.id + ": mainEntityOfPage");
    }
    if (!bc) bad.push(a.id + ": BreadcrumbList 없음");
    else {
      const items = bc.itemListElement || [];
      if (items.length < 3) bad.push(a.id + ": breadcrumb 항목 " + items.length);
      const last = items[items.length - 1] || {};
      if (last.item !== canon) bad.push(a.id + ": breadcrumb 마지막 URL");
      if (!items.some((x) => x.item === "https://bookforai.github.io/")) bad.push(a.id + ": breadcrumb 홈");
    }
  });
  return bad.length ? { ok: false, why: bad.slice(0, 5).join(" / ") } : true;
});

check("칼럼 페이지 본문·AI 카드·비교표·다른 글 링크", () => {
  const bad = [];
  const toolIdx = new Map(T.map((t) => [t.name, t]));
  news.forEach((a) => {
    const h = pages.get(a.id) || "";
    if (!h) return bad.push(a.id + ": 파일 없음");
    const plain = decodeEnt(h).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
    const h1s = (h.match(/<h1[\s>]/g) || []).length;
    if (h1s !== 1) bad.push(a.id + ": h1 " + h1s + "개");
    (a.body || []).forEach((b) => {
      if (b.type === "ul") (b.items || []).forEach((x) => { if (!plain.includes(x.replace(/\s+/g, " "))) bad.push(a.id + ": 목록 항목 누락"); });
      else if (b.text && !plain.includes(String(b.text).replace(/\s+/g, " "))) bad.push(a.id + ": 본문 누락(" + b.type + ")");
    });
    const related = (a.tools || []).map((n) => toolIdx.get(n)).filter(Boolean);
    related.forEach((t) => { if (!h.includes('../#/tool/' + t.id)) bad.push(a.id + ": AI 카드 " + t.name); });
    if (related.length >= 2) {
      const ids = related.slice(0, 3).map((t) => t.id).join(",");
      if (!h.includes('../#/compare?ids=' + ids)) bad.push(a.id + ": 비교표 링크(" + ids + ")");
      if (!h.includes("<table")) bad.push(a.id + ": 비교표");
    }
    if (!h.includes('href="../#/news"')) bad.push(a.id + ": 목록 링크");
    if (!h.includes('href="../"')) bad.push(a.id + ": 홈 링크");
    const others = news.filter((x) => x.id !== a.id);
    if (others.length && !others.some((x) => h.includes('href="' + x.id + '.html"'))) bad.push(a.id + ": 다른 글 링크");
    if (!h.includes('../assets/styles.css?v=' + (html.match(/\?v=(\d+)/) || [])[1])) bad.push(a.id + ": 정적 자산 버전");
    if (/undefined|\[object Object\]/.test(h)) bad.push(a.id + ": 빈 값");
  });
  return bad.length ? { ok: false, why: bad.slice(0, 5).join(" / ") } : true;
});

check(`sitemap.xml URL ${1 + TRUST_FILES.length + 1 + CORE_T.length + FEATURE_SLUGS.length + 1 + news.length}개(홈·신뢰 페이지·전체 목록·핵심 서비스 상세 ${CORE_T.length}·기능 안내·소식 허브·칼럼)`, () => {
  const locs = [...sitemap.matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => m[1]);
  const want = ["https://bookforai.github.io/"]
    .concat(TRUST_CANON)
    .concat([TOOLS_HUB_CANON])
    .concat(CORE_T.map(toolCanon))
    .concat(FEATURE_SLUGS.map(featCanon))
    .concat([NEWS_HUB_CANON])
    .concat(news.map(canonOf));
  if (locs.length !== want.length) return { ok: false, why: `${locs.length}개 (기대 ${want.length}개)` };
  const missing = want.filter((u) => !locs.includes(u));
  if (missing.length) return { ok: false, why: "빠짐: " + missing.join(", ") };
  const bad = [];
  TRUST_CANON.concat([TOOLS_HUB_CANON], CORE_T.map(toolCanon)).concat([NEWS_HUB_CANON]).forEach((u) => {
    const re = new RegExp("<loc>" + escRe(u) + "</loc>\\s*<lastmod>(\\d{4}-\\d{2}-\\d{2})</lastmod>");
    const m = sitemap.match(re);
    if (!m) bad.push(u + ": lastmod 없음");
    else if (m[1] !== DATA.updated) bad.push(u + ": lastmod " + m[1] + " (기준일 " + DATA.updated + ")");
  });
  FEATURE_SLUGS.forEach((s) => {
    const re = new RegExp("<loc>" + featCanon(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "</loc>\\s*<lastmod>(\\d{4}-\\d{2}-\\d{2})</lastmod>");
    const m = sitemap.match(re);
    if (!m) bad.push(s + ": lastmod 없음");
    else if (m[1] !== DATA.updated) bad.push(s + ": lastmod " + m[1] + " (기준일 " + DATA.updated + ")");
  });
  news.forEach((a) => {
    const re = new RegExp("<loc>" + canonOf(a).replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "</loc>\\s*<lastmod>(\\d{4}-\\d{2}-\\d{2})</lastmod>");
    const m = sitemap.match(re);
    if (!m) bad.push(a.id + ": lastmod 없음");
    else if (m[1] !== a.date) bad.push(a.id + ": lastmod " + m[1]);
  });
  return bad.length ? { ok: false, why: bad.slice(0, 5).join(" / ") } : true;
});

/* ---------- 7-1. 기능 안내 정적 페이지(features/*.html) ---------- */
const featPages = new Map();
check(`features/*.html ${FEATURE_SLUGS.length}개 파일 존재`, () => {
  const missing = FEATURE_SLUGS.filter((s) => !existsSync(new URL("features/" + s + ".html", root)));
  if (missing.length) return { ok: false, why: "없음: " + missing.join(", ") };
  FEATURE_SLUGS.forEach((s) => featPages.set(s, read("features/" + s + ".html")));
  return true;
});
check("기능 페이지 h1 정확히 1개·제목", () => {
  const bad = [];
  FEATURE_SLUGS.forEach((s) => {
    const h = featPages.get(s) || "";
    const n = (h.match(/<h1[\s>]/g) || []).length;
    if (n !== 1) bad.push(`${s}: h1 ${n}개`);
    if (!/<h1>[^<]+<\/h1>/.test(h)) bad.push(`${s}: h1 문구 없음`);
  });
  return bad.length ? { ok: false, why: bad.join(" / ") } : true;
});
check("기능 페이지 title·description(80자 이내)·canonical·OG·Twitter", () => {
  const bad = [];
  const seen = new Set();
  FEATURE_SLUGS.forEach((s) => {
    const h = featPages.get(s) || "";
    const canon = featCanon(s);
    const t = (h.match(/<title>([^<]*)<\/title>/) || [])[1] || "";
    if (!t.includes("AI 대백과사전")) bad.push(s + ": title 브랜드");
    const d = decodeEnt((h.match(/<meta name="description" content="([^"]*)"/) || [])[1] || "");
    if (!d) bad.push(s + ": description 없음");
    else if (d.length < 40 || d.length > 80) bad.push(s + ": description 길이 " + d.length + "자");
    if (seen.has(d)) bad.push(s + ": description 중복");
    seen.add(d);
    if (!h.includes('<link rel="canonical" href="' + canon + '">')) bad.push(s + ": canonical");
    const og = (k) => (h.match(new RegExp('<meta property="og:' + k + '" content="([^"]*)"')) || [])[1] || "";
    if (og("url") !== canon) bad.push(s + ": og:url");
    if (!og("title") || !og("description") || og("image") !== "https://bookforai.github.io/assets/og-cover-fixed.png") bad.push(s + ": og");
    const tw = (k) => (h.match(new RegExp('<meta name="twitter:' + k + '" content="([^"]*)"')) || [])[1] || "";
    if (tw("card") !== "summary_large_image" || !tw("title") || !tw("image")) bad.push(s + ": twitter 카드");
    if (!/index,\s*follow/.test((h.match(/<meta name="robots" content="([^"]*)"/) || [])[1] || "")) bad.push(s + ": robots meta");
  });
  return bad.length ? { ok: false, why: bad.slice(0, 5).join(" / ") } : true;
});
check("기능 페이지 JSON-LD WebPage·BreadcrumbList + 표·본문", () => {
  const bad = [];
  const need = {
    "ai-compare": ["AI 비교", "#/compare", "<table"],
    "ai-mbti": ["AI MBTI 테스트", "#/mbti", "<table"],
    "ai-saver": ["AI 구독료", "#/saver", "<table"]
  };
  FEATURE_SLUGS.forEach((s) => {
    const h = featPages.get(s) || "";
    let blocks = [];
    try { blocks = [...h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1])); }
    catch (e) { return bad.push(s + ": JSON-LD 파싱 실패"); }
    const wp = blocks.find((b) => b["@type"] === "WebPage");
    const bc = blocks.find((b) => b["@type"] === "BreadcrumbList");
    if (!wp) bad.push(s + ": WebPage 없음");
    else {
      if (wp.url !== featCanon(s)) bad.push(s + ": WebPage url");
      if (!wp.isPartOf || String(wp.isPartOf["@id"] || "").indexOf("#website") < 0) bad.push(s + ": WebPage isPartOf");
    }
    if (!bc) bad.push(s + ": BreadcrumbList 없음");
    else {
      const items = bc.itemListElement || [];
      if (items.length < 2 || !items.some((x) => x.item === "https://bookforai.github.io/")) bad.push(s + ": breadcrumb 홈");
      if ((items[items.length - 1] || {}).item !== featCanon(s)) bad.push(s + ": breadcrumb 마지막 URL");
    }
    need[s].forEach((k) => { if (!h.includes(k)) bad.push(`${s}: '${k}' 없음`); });
    const plain = decodeEnt(h).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
    if (plain.length < 1500) bad.push(`${s}: 본문 분량 ${plain.length}자`);
    if (/undefined|\[object Object\]/.test(h)) bad.push(s + ": 빈 값");
    if (!h.includes('../assets/styles.css?v=' + (html.match(/\?v=(\d+)/) || [])[1])) bad.push(s + ": 정적 자산 버전");
    if (!h.includes('name="naver-site-verification" content="' + meta("naver-site-verification") + '"')) bad.push(s + ": 네이버 소유확인");
  });
  return bad.length ? { ok: false, why: bad.slice(0, 5).join(" / ") } : true;
});
/* ---------- 7-2. 신뢰 페이지(about·editorial-policy·privacy·contact) ---------- */
check(`신뢰 페이지 ${TRUST_FILES.length}개 파일 존재·h1 1개·본문 분량`, () => {
  const bad = [];
  TRUST_FILES.forEach((f) => {
    if (!existsSync(new URL(f, root))) { bad.push(f + ": 파일 없음"); return; }
    const h = read(f);
    trustPages.set(f, h);
    const n = (h.match(/<h1[\s>]/g) || []).length;
    if (n !== 1) bad.push(`${f}: h1 ${n}개`);
    if (!h.includes("<header") || !h.includes("<main") || !h.includes("<footer")) bad.push(f + ": 시맨틱 태그");
    if (!/index,\s*follow/.test((h.match(/<meta name="robots" content="([^"]*)"/) || [])[1] || "")) bad.push(f + ": robots meta");
    if (!h.includes('<link rel="canonical" href="https://bookforai.github.io/' + f + '">')) bad.push(f + ": canonical");
    if (!/googletagmanager\.com\/gtag\/js\?id=G-SNBJVCD7XH/.test(h)) bad.push(f + ": GA4");
    if (!h.includes("pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-3098318581184970")) bad.push(f + ": 애드센스");
    if (!h.includes('name="naver-site-verification" content="' + meta("naver-site-verification") + '"')) bad.push(f + ": 네이버 소유확인");
    TRUST_FILES.forEach((x) => { if (!h.includes('href="/' + x + '"')) bad.push(`${f}: ${x} 링크 없음`); });
    if (!h.includes('href="/tools/index.html"')) bad.push(f + ": 전체 목록 링크 없음");
    const plain = decodeEnt(h).replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
    if (plain.length < 1200) bad.push(`${f}: 본문 ${plain.length}자`);
    if (/undefined|\[object Object\]/.test(h)) bad.push(f + ": 빈 값");
  });
  return bad.length ? { ok: false, why: bad.slice(0, 5).join(" / ") } : true;
});
check("신뢰 페이지 필수 내용(GA4·애드센스 ID, localStorage, 외부 링크, 문의처)", () => {
  const bad = [];
  const priv = trustPages.get("privacy.html") || "";
  if (!priv.includes("G-SNBJVCD7XH")) bad.push("privacy: GA4 ID");
  if (!priv.includes("pub-3098318581184970")) bad.push("privacy: AdSense ID");
  if (!/localStorage|로컬 저장소/.test(priv) || !priv.includes("aiwiki:saved")) bad.push("privacy: 로컬 저장소(찜)");
  if (!/맞춤형 광고|맞춤 광고/.test(priv) || !/쿠키/.test(priv)) bad.push("privacy: 쿠키·맞춤형 광고");
  if (!/외부 (링크|사이트)/.test(priv)) bad.push("privacy: 외부 링크 고지");
  const contact = trustPages.get("contact.html") || "";
  if (!contact.includes("careershiny@naver.com")) bad.push("contact: 이메일");
  if (!contact.includes("github.com/bookforai/bookforai.github.io/issues")) bad.push("contact: GitHub 이슈");
  const edit = trustPages.get("editorial-policy.html") || "";
  if (!/등재|검증/.test(edit) || !/정정/.test(edit)) bad.push("editorial-policy: 등재·검증·정정 기준");
  const about = trustPages.get("about.html") || "";
  if (!about.includes(String(T.length)) || !/갱신/.test(about)) bad.push("about: 서비스 수·갱신 주기");
  return bad.length ? { ok: false, why: bad.join(" / ") } : true;
});

/* ---------- 7-3. AI 서비스 상세 정적 페이지(tools/*.html) ---------- */
check(`tools/*.html 운영 중 ${T.length}개 + 종료 기록 ${ENDED.length}개 + tools/index.html 존재`, () => {
  const dir = new URL("tools/", root);
  if (!existsSync(dir)) return { ok: false, why: "tools 폴더 없음" };
  const files = readdirSync(dir).filter((f) => /\.html$/i.test(f)).sort();
  const want = T_ALL.map((t) => t.slug + ".html").concat(["index.html"]).sort();
  if (JSON.stringify(files) !== JSON.stringify(want)) return { ok: false, why: `파일 ${files.length}개 / 기대 ${want.length}개` };
  T.forEach((t) => toolPages.set(t.slug, read("tools/" + t.slug + ".html")));
  ENDED.forEach((t) => endedPages.set(t.slug, read("tools/" + t.slug + ".html")));
  toolPages.set("index", read("tools/index.html"));
  return true;
});
check("v85: 핵심 대표 서비스만 index·sitemap 포함, 나머지 tools/*.html 은 noindex, follow + sitemap 제외", () => {
  const bad = [];
  if (CORE.length < 20 || CORE.length > 30) bad.push(`CORE_INDEX_NAMES ${CORE.length}개(20~30개 기대)`);
  if (CORE_T.length !== CORE.length) bad.push("운영 중 서비스로 없는 CORE 이름: " + CORE.filter((n) => !T.some((t) => t.name === n)).join(", "));
  const locs = new Set([...sitemap.matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => m[1]));
  T_ALL.forEach((t) => {
    const h = endedPages.get(t.slug) || toolPages.get(t.slug) || "";
    const rb = robotsOf(h);
    const inSitemap = locs.has(toolCanon(t));
    if (CORE_T.includes(t)) {
      if (!/^index,\s*follow/.test(rb)) bad.push(`${t.slug}: index 아님(${rb || "없음"})`);
      if (!inSitemap) bad.push(`${t.slug}: 핵심인데 sitemap 누락`);
    } else {
      if (rb !== "noindex, follow") bad.push(`${t.slug}: noindex, follow 아님(${rb || "없음"})`);
      if (inSitemap) bad.push(`${t.slug}: noindex인데 sitemap 포함`);
    }
  });
  const hub = toolPages.get("index") || "";
  if (!/^index,\s*follow/.test(robotsOf(hub))) bad.push("tools/index.html: index 아님");
  if (!locs.has(TOOLS_HUB_CANON)) bad.push("tools/index.html: sitemap 누락");
  if (endedPages.size && [...endedPages.values()].some((h) => !/^noindex,\s*follow$/.test(robotsOf(h)))) bad.push("종료 기록 페이지: noindex, follow 아님");
  return bad.length ? { ok: false, why: bad.slice(0, 5).join(" / ") + ` (총 ${bad.length}건)` } : true;
});
check("서비스 상세 페이지 h1 1개·고유 title·description 40자 이상·canonical", () => {
  const bad = [];
  const titles = new Set(), descs = new Set();
  T.forEach((t) => {
    const h = toolPages.get(t.slug) || "";
    const canon = toolCanon(t);
    const n = (h.match(/<h1[\s>]/g) || []).length;
    if (n !== 1) bad.push(`${t.slug}: h1 ${n}개`);
    const ti = decodeEnt((h.match(/<title>([^<]*)<\/title>/) || [])[1] || "").trim();
    if (!ti.includes(t.name) || !ti.includes("AI 대백과사전")) bad.push(`${t.slug}: title`);
    if (titles.has(ti)) bad.push(`${t.slug}: title 중복`);
    titles.add(ti);
    const d = decodeEnt((h.match(/<meta name="description" content="([^"]*)"/) || [])[1] || "").trim();
    if (d.length < 40) bad.push(`${t.slug}: description ${d.length}자`);
    if (descs.has(d)) bad.push(`${t.slug}: description 중복`);
    descs.add(d);
    if (!h.includes('<link rel="canonical" href="' + canon + '">')) bad.push(`${t.slug}: canonical`);
    if (!h.includes('href="../assets/styles.css?v=' + (html.match(/\?v=(\d+)/) || [])[1] + '"')) bad.push(`${t.slug}: 정적 자산 버전`);
    const rb = robotsOf(h);
    if (CORE.includes(t.name)) { if (!/^index,\s*follow/.test(rb)) bad.push(`${t.slug}: 핵심 서비스인데 robots=${rb || "(없음)"}`); }
    else if (rb !== "noindex, follow") bad.push(`${t.slug}: robots=${rb || "(없음)"} (noindex, follow 기대)`);
    if (!h.includes('name="naver-site-verification" content="' + meta("naver-site-verification") + '"')) bad.push(`${t.slug}: 네이버 소유확인`);
  });
  return bad.length ? { ok: false, why: bad.slice(0, 5).join(" / ") } : true;
});
check("서비스 상세 페이지 내용(주요 기능·요금·한국어·시나리오·공식 링크·관련 링크·푸터)", () => {
  const bad = [];
  T.forEach((t) => {
    const h = toolPages.get(t.slug) || "";
    const plain = decodeEnt(h).replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<style[\s\S]*?<\/style>/g, " ").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
    if (plain.length < 1500) bad.push(`${t.slug}: 본문 ${plain.length}자`);
    if (!plain.includes(t.name) || !plain.includes(t.maker) || !plain.includes(t.when)) bad.push(`${t.slug}: 기본 정보 누락`);
    if (!plain.includes(t.price)) bad.push(`${t.slug}: 요금 누락`);
    if (!/한국어 지원|한국어를 (일부 )?지원/.test(plain)) bad.push(`${t.slug}: 한국어 지원 누락`);
    if (!/주요 기능/.test(h) || !/활용 시나리오/.test(h) || !/요금과 무료 여부/.test(h)) bad.push(`${t.slug}: 섹션 누락`);
    if (!h.includes('href="' + String(t.url).replace(/&/g, "&amp;").replace(/"/g, "&quot;") + '"')) bad.push(`${t.slug}: 공식 사이트 링크`);
    if (!h.includes('href="index.html#')) bad.push(`${t.slug}: 분류 목록 복귀 링크`);
    if (!h.includes('href="../"')) bad.push(`${t.slug}: 홈 링크`);
    if (!h.includes('href="index.html"')) bad.push(`${t.slug}: 전체 목록 링크`);
    TRUST_FILES.forEach((x) => { if (!h.includes('href="../' + x + '"')) bad.push(`${t.slug}: 푸터 ${x}`); });
    const others = T.filter((x) => x.cat === t.cat && x.id !== t.id);
    if (others.length && !others.some((x) => h.includes('href="' + x.slug + '.html"'))) bad.push(`${t.slug}: 관련 서비스 링크`);
    if (!/href="\.\.\/news\/[^"]+\.html"/.test(h)) bad.push(`${t.slug}: 관련 칼럼 링크`);
    if (!/href="\.\.\/#\/compare\?ids=/.test(h)) bad.push(`${t.slug}: 비교 링크`);
    if (/undefined|\[object Object\]|\{t\./.test(h)) bad.push(`${t.slug}: 빈 값`);
  });
  return bad.length ? { ok: false, why: bad.slice(0, 5).join(" / ") } : true;
});
check("서비스 상세 페이지 JSON-LD SoftwareApplication·WebPage·BreadcrumbList", () => {
  const bad = [];
  T.forEach((t) => {
    const h = toolPages.get(t.slug) || "";
    let blocks = [];
    try { blocks = [...h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1])); }
    catch (e) { return bad.push(t.slug + ": JSON-LD 파싱 실패"); }
    const app = blocks.find((b) => b["@type"] === "SoftwareApplication" || b["@type"] === "WebApplication");
    const wp = blocks.find((b) => b["@type"] === "WebPage");
    const bc = blocks.find((b) => b["@type"] === "BreadcrumbList");
    if (!app) bad.push(t.slug + ": SoftwareApplication 없음");
    else {
      if (app.name !== t.name) bad.push(t.slug + ": app name");
      if (app.url !== t.url) bad.push(t.slug + ": app url");
      if (!app.applicationCategory) bad.push(t.slug + ": applicationCategory");
    }
    if (!wp || wp.url !== toolCanon(t)) bad.push(t.slug + ": WebPage url");
    if (!bc) bad.push(t.slug + ": BreadcrumbList 없음");
    else {
      const items = bc.itemListElement || [];
      if (items.length < 3) bad.push(t.slug + ": breadcrumb 항목");
      if ((items[0] || {}).item !== "https://bookforai.github.io/") bad.push(t.slug + ": breadcrumb 홈");
      if ((items[items.length - 1] || {}).item !== toolCanon(t)) bad.push(t.slug + ": breadcrumb 마지막 URL");
    }
  });
  return bad.length ? { ok: false, why: bad.slice(0, 5).join(" / ") } : true;
});
/* ---------- 7-4. 날짜 표기(서비스 확인일/목록 갱신일)와 종료 기록 페이지 ---------- */
check("서비스 상세 페이지: 서비스 확인일(CSV 날짜)과 목록 갱신일을 구분 표시", () => {
  const bad = [];
  T.forEach((t) => {
    const h = toolPages.get(t.slug) || "";
    if (!h.includes("<b>서비스 확인일</b><span>" + t.checked + "</span>")) bad.push(t.slug + ": 서비스 확인일");
    if (!h.includes("<b>목록 갱신일</b><span>" + DATA.updated + "</span>")) bad.push(t.slug + ": 목록 갱신일");
    if (t.checked !== DATA.updated && h.includes(DATA.updated + "에 확인한")) bad.push(t.slug + ": 빌드 날짜를 확인일처럼 표기");
    if (!h.includes('datetime="' + t.checked + '"')) bad.push(t.slug + ": 확인일 time");
  });
  return bad.length ? { ok: false, why: bad.slice(0, 5).join(" / ") } : true;
});
check(`종료 기록 페이지 ${ENDED.length}개: 종료 배지·안내·확인일·목록 갱신일·운영 중 대안`, () => {
  const bad = [];
  ENDED.forEach((t) => {
    const h = endedPages.get(t.slug) || "";
    if (!h) return bad.push(t.slug + ": 파일 없음");
    if (!h.includes("종료된 서비스입니다")) bad.push(t.slug + ": 종료 안내");
    if (!/class="tag ended">종료</.test(h)) bad.push(t.slug + ": 종료 배지");
    if (!h.includes(t.name) || !h.includes(t.maker)) bad.push(t.slug + ": 기본 정보");
    if (!h.includes("<b>서비스 확인일</b><span>" + t.checked + "</span>")) bad.push(t.slug + ": 서비스 확인일");
    if (!h.includes("<b>목록 갱신일</b><span>" + DATA.updated + "</span>")) bad.push(t.slug + ": 목록 갱신일");
    if (!h.includes("<b>상태</b><span>종료</span>")) bad.push(t.slug + ": 상태");
    if (!h.includes('href="index.html#') || !h.includes('href="../"')) bad.push(t.slug + ": 이동 링크");
    if (h.includes('class="btn pri" href="' + String(t.url).replace(/&/g, "&amp;") + '"')) bad.push(t.slug + ": 종료 서비스에 공식 사이트 방문 버튼");
    TRUST_FILES.forEach((x) => { if (!h.includes('href="../' + x + '"')) bad.push(t.slug + ": 푸터 " + x); });
    const alt = T.filter((x) => x.cat === t.cat)[0];
    if (alt && !h.includes('href="' + alt.slug + '.html"')) bad.push(t.slug + ": 운영 중 대안 링크");
  });
  return bad.length ? { ok: false, why: bad.slice(0, 5).join(" / ") } : true;
});
check("tools/index.html: 종료된 서비스 섹션과 운영 중 목록 분리", () => {
  const h = toolPages.get("index") || "";
  const bad = ENDED.filter((t) => !h.includes('href="' + t.slug + '.html"')).map((t) => t.name);
  if (!h.includes('id="ended"')) bad.push("종료 섹션 없음");
  if (!h.includes("운영 중 AI 서비스 " + T.length + "개")) bad.push("운영 중 개수 표기");
  return bad.length ? { ok: false, why: bad.join(", ") } : true;
});

check("tools/index.html 허브: 18개 분류·193개 서비스 링크·ItemList", () => {
  const h = toolPages.get("index") || "";
  const bad = [];
  if ((h.match(/<h1[\s>]/g) || []).length !== 1) bad.push("h1 개수");
  const cats = [...new Set(T.map((t) => t.cat))];
  cats.forEach((c) => { if (!/class="hub-cat"/.test(h)) bad.push(c + ": 섹션"); });
  if ((h.match(/class="hub-cat"/g) || []).length !== cats.length) bad.push("분류 섹션 수");
  const links = T.filter((t) => !h.includes('href="' + t.slug + '.html"'));
  if (links.length) bad.push("서비스 링크 누락 " + links.length + "개");
  let blocks = [];
  try { blocks = [...h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1])); }
  catch (e) { return { ok: false, why: "JSON-LD 파싱 실패" }; }
  const col = blocks.find((b) => b["@type"] === "CollectionPage");
  if (!col) bad.push("CollectionPage 없음");
  else if (!col.mainEntity || (col.mainEntity.itemListElement || []).length !== T.length) bad.push("ItemList 개수");
  TRUST_FILES.forEach((x) => { if (!h.includes('href="../' + x + '"')) bad.push("푸터 " + x); });
  if (!h.includes('href="../assets/styles.css?v=' + (html.match(/\?v=(\d+)/) || [])[1] + '"')) bad.push("정적 자산 버전");
  return bad.length ? { ok: false, why: bad.slice(0, 5).join(" / ") } : true;
});
check("index.html 푸터에 신뢰 페이지 4종·전체 목록 링크", () => {
  const bad = [];
  TRUST_FILES.forEach((f) => { if (!html.includes('href="' + f + '"')) bad.push(f); });
  if (!html.includes('href="tools/index.html"')) bad.push("tools/index.html");
  return bad.length ? { ok: false, why: bad.join(", ") } : true;
});
check("뉴스·기능 정적 페이지에 신뢰 페이지 푸터 링크", () => {
  const bad = [];
  [...news.map((a) => a.id + ".html"), ...FEATURE_SLUGS.map((s) => s + ".html")].forEach((name) => {
    const h = name.startsWith("ai-") && FEATURE_SLUGS.includes(name.replace(/\.html$/, "")) ? (featPages.get(name.replace(/\.html$/, "")) || "") : (pages.get(name.replace(/\.html$/, "")) || "");
    TRUST_FILES.forEach((f) => { if (!h.includes('href="../' + f + '"')) bad.push(name + ": " + f); });
    if (!h.includes('href="../tools/index.html"')) bad.push(name + ": tools/index.html");
  });
  return bad.length ? { ok: false, why: bad.slice(0, 5).join(" / ") } : true;
});
check("칼럼 페이지가 언급한 서비스의 정적 상세 페이지로 연결", () => {
  const bad = [];
  const byName = new Map(T.map((t) => [t.name, t]));
  news.forEach((a) => {
    const h = pages.get(a.id) || "";
    (a.tools || []).forEach((n) => {
      const t = byName.get(n);
      if (t && !h.includes('href="../tools/' + t.slug + '.html"')) bad.push(a.id + ": " + t.name);
    });
  });
  return bad.length ? { ok: false, why: bad.slice(0, 5).join(" / ") } : true;
});

check("index.html·privacy.html 에 기능 페이지 내부 링크", () => {
  const bad = [];
  const priv = read("privacy.html");
  FEATURE_SLUGS.forEach((s) => {
    if (!html.includes('href="features/' + s + '.html"')) bad.push("index: " + s);
    if (!priv.includes('href="/features/' + s + '.html"')) bad.push("privacy: " + s);
    const h = featPages.get(s) || "";
    FEATURE_SLUGS.filter((x) => x !== s).forEach((x) => {
      if (!h.includes('href="' + x + '.html"')) bad.push(`${s} → ${x}`);
    });
  });
  return bad.length ? { ok: false, why: bad.slice(0, 5).join(" / ") } : true;
});

check("rss.xml item 본문 전체 포함(네이버 RSS 권장)", () => {
  const items = [...rss.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => m[1]);
  const bad = [];
  news.forEach((a) => {
    const it = items.find((x) => decodeEnt(field(x, "title")) === a.title);
    if (!it) return bad.push(a.id + ": item 없음");
    const desc = field(it, "description");
    if (!/<!\[CDATA\[/.test(it.slice(it.indexOf("<description>")))) bad.push(a.id + ": CDATA 아님");
    const plain = decodeEnt(desc).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
    if (a.summary && !plain.includes(a.summary.replace(/\s+/g, " "))) bad.push(a.id + ": 요약 누락");
    (a.body || []).forEach((b) => {
      if (b.type === "ul") (b.items || []).forEach((x) => { if (!plain.includes(String(x).replace(/\s+/g, " "))) bad.push(a.id + ": 목록 항목 누락"); });
      else if (b.text && !plain.includes(String(b.text).replace(/\s+/g, " "))) bad.push(a.id + ": 본문 누락(" + b.type + ")");
    });
  });
  return bad.length ? { ok: false, why: bad.slice(0, 3).join(" / ") } : true;
});
check("rss.xml 칼럼 주소가 정적 URL", () => {
  const items = [...rss.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => m[1]);
  const bad = [];
  news.forEach((a) => {
    const it = items.find((x) => decodeEnt(field(x, "title")) === a.title);
    if (!it) return bad.push(a.id + ": item 없음");
    if (field(it, "link") !== canonOf(a)) bad.push(a.id + ": link");
    if (field(it, "guid") !== canonOf(a)) bad.push(a.id + ": guid");
  });
  return bad.length ? { ok: false, why: bad.slice(0, 5).join(" / ") } : true;
});

check("privacy.html 메타(네이버·구글 소유확인·RSS·OG alt)", () => {
  const p = read("privacy.html");
  const bad = [];
  if (!p.includes('name="naver-site-verification" content="' + meta("naver-site-verification") + '"')) bad.push("naver-site-verification");
  if (!p.includes('name="google-site-verification"')) bad.push("google-site-verification");
  if (!p.includes('rel="alternate" type="application/rss+xml"')) bad.push("RSS alternate");
  if (!p.includes('property="og:image"')) bad.push("og:image");
  if (!p.includes('property="og:image:alt"')) bad.push("og:image:alt");
  return bad.length ? { ok: false, why: "빠짐: " + bad.join(", ") } : true;
});

check("전체 페이지 title·description 고유(네이버 중복 문서 방지)", () => {
  const list = [
    ["index.html", html], ...TRUST_FILES.map((f) => [f, trustPages.get(f) || read(f)]),
    ...FEATURE_SLUGS.map((s) => [s + ".html", featPages.get(s) || ""]),
    ...news.map((a) => [a.id + ".html", pages.get(a.id) || ""]),
    ...T.map((t) => ["tools/" + t.slug + ".html", toolPages.get(t.slug) || ""])
  ];
  const titles = new Map(), descs = new Map();
  const bad = [];
  list.forEach(([name, h]) => {
    const t = decodeEnt((h.match(/<title>([^<]*)<\/title>/) || [])[1] || "").trim();
    const d = decodeEnt((h.match(/<meta name="description" content="([^"]*)"/) || [])[1] || "").trim();
    if (!t) bad.push(name + ": title 없음");
    else if (titles.has(t)) bad.push(`${name}: title 중복(${titles.get(t)})`);
    titles.set(t, name);
    if (!d) bad.push(name + ": description 없음");
    else if (descs.has(d)) bad.push(`${name}: description 중복(${descs.get(d)})`);
    descs.set(d, name);
  });
  const priv = list.find(([n]) => n === "privacy.html");
  if (priv) {
    const d = decodeEnt((priv[1].match(/<meta name="description" content="([^"]*)"/) || [])[1] || "");
    if (d.length > 80) bad.push(`privacy.html: description ${d.length}자(80자 초과)`);
  }
  return bad.length ? { ok: false, why: bad.slice(0, 3).join(" / ") } : true;
});

check("전체 페이지 JSON-LD 문법·필수 필드", () => {
  const list = [
    ["index.html", html], ...TRUST_FILES.map((f) => [f, trustPages.get(f) || read(f)]),
    ...FEATURE_SLUGS.map((s) => [s + ".html", featPages.get(s) || ""]),
    ...news.map((a) => [a.id + ".html", pages.get(a.id) || ""]),
    ...T.map((t) => ["tools/" + t.slug + ".html", toolPages.get(t.slug) || ""])
  ];
  const bad = [];
  list.forEach(([name, h]) => {
    let blocks = [];
    try { blocks = [...h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1])); }
    catch (e) { bad.push(name + ": JSON-LD 파싱 실패"); return; }
    if (!blocks.length) bad.push(name + ": JSON-LD 없음");
    blocks.forEach((b) => {
      if (!/schema\.org/.test(String(b["@context"] || "")) || !b["@type"]) bad.push(name + ": @context/@type");
      if (/undefined|\[object Object\]/.test(JSON.stringify(b))) bad.push(name + ": 빈 값");
      if (b["@type"] === "FAQPage") {
        const qs = b.mainEntity || [];
        if (!qs.length) bad.push(name + ": FAQ Question 없음");
        qs.forEach((q) => { if (q["@type"] !== "Question" || !q.name || !q.acceptedAnswer || !q.acceptedAnswer.text) bad.push(name + ": FAQ 항목 누락"); });
      }
      if (b["@type"] === "Article") {
        if (!b.headline || !b.datePublished || !b.dateModified || !b.author || !b.publisher || !b.image) bad.push(name + ": Article 필수 필드");
      }
      if (b["@type"] === "BreadcrumbList") {
        const items = b.itemListElement || [];
        if (!items.length) bad.push(name + ": BreadcrumbList 항목 없음");
        items.forEach((it, i) => { if (it.position !== i + 1 || !it.name || !it.item) bad.push(name + ": Breadcrumb 항목"); });
      }
    });
  });
  return bad.length ? { ok: false, why: bad.slice(0, 4).join(" / ") } : true;
});

/* ---------- 7-4. v69 보완: 소식 허브·이용약관·상세 페이지 고유 콘텐츠·문장 중복 감사 ---------- */
check("news/index.html 허브: h1 1개·canonical·JSON-LD·칼럼 링크·주제 섹션·필터·푸터", () => {
  const h = read("news/index.html");
  const bad = [];
  if ((h.match(/<h1[\s>]/g) || []).length !== 1) bad.push("h1 개수");
  if (!h.includes('<link rel="canonical" href="' + NEWS_HUB_CANON + '">')) bad.push("canonical");
  if (!/index,\s*follow/.test((h.match(/<meta name="robots" content="([^"]*)"/) || [])[1] || "")) bad.push("robots meta");
  const d = decodeEnt((h.match(/<meta name="description" content="([^"]*)"/) || [])[1] || "");
  if (d.length < 40 || d.length > 80) bad.push("description 길이 " + d.length + "자");
  let blocks = [];
  try { blocks = [...h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1])); }
  catch (e) { bad.push("JSON-LD 파싱 실패"); }
  const col = blocks.find((b) => b["@type"] === "CollectionPage");
  if (!col) bad.push("CollectionPage 없음");
  else if (!col.mainEntity || (col.mainEntity.itemListElement || []).length !== news.length) bad.push("ItemList 개수");
  if (!blocks.find((b) => b["@type"] === "BreadcrumbList")) bad.push("BreadcrumbList 없음");
  news.forEach((a) => {
    if (!h.includes('href="' + a.id + '.html"')) bad.push("칼럼 링크 없음: " + a.id);
    if (!h.includes(a.summary.slice(0, 24).split("<")[0].replace(/"/g, "&quot;"))) bad.push("요약 없음: " + a.id);
  });
  ["핵심 가이드·비교", "최신 AI 소식·업데이트", "실전 활용 팁", "AI 소식을 읽을 때 체크할 3가지"].forEach((k) => { if (!h.includes(k)) bad.push("없음: " + k); });
  if (!/data-hub-topic=/.test(h) || !/data-hub-days=/.test(h)) bad.push("주제·기간 필터 없음");
  if (!/href="\.\.\/tools\/[a-z0-9-]+\.html"/.test(h)) bad.push("관련 도구 링크 없음");
  if (!h.includes('href="../assets/styles.css?v=' + (html.match(/\?v=(\d+)/) || [])[1] + '"')) bad.push("정적 자산 버전");
  if (/undefined|\[object Object\]/.test(h)) bad.push("빈 값");
  TRUST_FILES.forEach((f) => { if (!h.includes('href="../' + f + '"')) bad.push("푸터 " + f); });
  if (!h.includes('href="../rss.xml"')) bad.push("RSS 링크");
  return bad.length ? { ok: false, why: bad.slice(0, 5).join(" / ") } : true;
});
check("terms.html 필수 내용·개정 이력·문의처, 자기 깎아내리는 표현 없음", () => {
  const t = read("terms.html");
  const bad = [];
  ["이용약관", "이용 조건", "공식 사이트", "요금", "지식재산권", "정정", "careershiny@naver.com", "2026년 12월 26일", "개정", "문의처", "개인정보처리방침", "editorial-policy.html", "contact.html", "privacy.html", "about.html", "tools/index.html", "github.com/bookforai/bookforai.github.io/issues"].forEach((k) => { if (!t.includes(k)) bad.push("빠짐: " + k); });
  const plain = decodeEnt(t).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
  if (plain.length < 1800) bad.push("본문 " + plain.length + "자");
  return bad.length ? { ok: false, why: bad.slice(0, 5).join(" / ") } : true;
});
check("신뢰 페이지에 자기 깎아내리는 표현(참고용 등) 없음", () => {
  const bad = [];
  TRUST_FILES.concat(["index.html"]).forEach((f) => {
    const h = f === "index.html" ? html : (trustPages.get(f) || read(f));
    ["참고용", "신뢰하지 마세요", "실험적 기능", "AI 자동 생성"].forEach((k) => { if (h.includes(k)) bad.push(f + ": " + k); });
  });
  return bad.length ? { ok: false, why: bad.join(" / ") } : true;
});
check("서비스 상세 페이지 FAQ 3개 + FAQPage JSON-LD + 대안 비교표 + 첫 요청 예시·체크포인트", () => {
  const bad = [];
  T.forEach((t) => {
    const h = toolPages.get(t.slug) || "";
    let blocks = [];
    try { blocks = [...h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1])); }
    catch (e) { return bad.push(t.slug + ": JSON-LD 파싱 실패"); }
    const faq = blocks.find((b) => b["@type"] === "FAQPage");
    if (!faq) { bad.push(t.slug + ": FAQPage 없음"); return; }
    const qs = (faq.mainEntity || []).filter((q) => q["@type"] === "Question");
    if (qs.length !== 3) bad.push(t.slug + ": FAQ " + qs.length + "개");
    const plain = decodeEnt(h).replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<style[\s\S]*?<\/style>/g, " ").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
    qs.forEach((q) => {
      if (!q.name.includes(t.name)) bad.push(t.slug + ": FAQ 질문에 서비스명 없음");
      if (!q.acceptedAnswer || !q.acceptedAnswer.text || !q.acceptedAnswer.text.includes(t.name)) bad.push(t.slug + ": FAQ 답변");
      if (!plain.includes(q.name)) bad.push(t.slug + ": 본문에 FAQ 질문 없음");
    });
    if (!h.includes('class="tbl tbl-cmp"')) bad.push(t.slug + ": 대안 비교표 없음");
    if (!/대안 \d+곳/.test(plain)) bad.push(t.slug + ": 대안 비교 안내 없음");
    if (!h.includes("예시 요청")) bad.push(t.slug + ": 첫 요청 예시 없음");
    if (!h.includes("쓰기 전 체크포인트")) bad.push(t.slug + ": 체크포인트 없음");
    if (plain.includes("결과물을 실제로 쓰기 전에는 사실관계·저작권·개인정보를 한 번 더 확인합니다")) bad.push(t.slug + ": 옛 상투 문구");
  });
  return bad.length ? { ok: false, why: bad.slice(0, 5).join(" / ") } : true;
});
check("서비스 상세 페이지 문장 중복 감사 — 35자 이상 같은 문장이 20개 페이지 이상 반복 0건", () => {
  const MIN = 35;
  const LIMIT = Math.ceil(T.length * 0.1); // 203 → 21개 페이지
  const counts = new Map();
  T.forEach((t) => {
    const h = toolPages.get(t.slug) || "";
    const m = h.match(/<main[\s\S]*?<\/main>/);
    let body = m ? m[0] : h;
    body = body.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<style[\s\S]*?<\/style>/g, " ").replace(/<[^>]+>/g, "\n");
    body = decodeEnt(body);
    const seen = new Set();
    body.split("\n").forEach((line) => {
      const ln = line.replace(/\s+/g, " ").trim();
      if (ln.length < MIN) return;
      ln.split(/(?<=[.!?])\s+(?=[^0-9])/).forEach((x) => { const y = x.trim(); if (y.length >= MIN) seen.add(y); });
    });
    seen.forEach((y) => counts.set(y, (counts.get(y) || 0) + 1));
  });
  const over = [...counts.entries()].filter(([, n]) => n >= LIMIT).sort((a, b) => b[1] - a[1]);
  if (over.length) return { ok: false, why: over.length + "건: " + over.slice(0, 3).map(([k, n]) => `[${n}] ${k.slice(0, 45)}`).join(" / ") };
  const max = Math.max(0, ...[...counts.values()]);
  console.log(`문장 중복 감사: 35자 이상 고유 문장 ${counts.size}개 · 최다 반복 ${max}개 페이지 (기준 ${LIMIT}개 미만)`);
  return true;
});
check("index.html 푸터·사이드바·초기 HTML 에 이용약관·소식 허브·에디토리얼 안내", () => {
  const bad = [];
  if (!html.includes('href="terms.html"')) bad.push("푸터 terms.html");
  if (!html.includes('href="news/index.html"')) bad.push("푸터 news/index.html");
  ["AI 대백과사전은 무엇인가요?", "누구에게 추천하나요?", "어떻게 선별·검증하나요?"].forEach((k) => { if (!ssr.includes(k)) bad.push("초기 HTML: " + k); });
  if (!ssr.includes('href="tools/index.html"')) bad.push("초기 HTML tools/index.html");
  if (!ssr.includes('href="terms.html"')) bad.push("초기 HTML terms.html");
  if (!ssr.includes('href="editorial-policy.html"')) bad.push("초기 HTML editorial-policy.html");
  if (!/최신 칼럼 핵심 요약/.test(ssr)) bad.push("초기 HTML 최신 칼럼 요약");
  return bad.length ? { ok: false, why: bad.join(" / ") } : true;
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
