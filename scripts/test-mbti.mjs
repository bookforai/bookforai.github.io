// 사용법: node scripts/test-mbti.mjs
// assets/fun.js 의 MBTI별 나만의 AI 테스트(15문항·16유형·공유)를 라이브 데이터(data/data.js)와
// 실제 index.html·sw.js·styles.css·app.js 연결 상태로 검증하고,
// jsdom 이 있는 환경에서는 index.html 을 띄워 15문항 클릭·뒤로가기·결과·공유까지 돌려 봅니다.
import { readFileSync, existsSync } from "node:fs";
import { pathToFileURL } from "node:url";
import path from "node:path";

const root = new URL("../", import.meta.url);
const read = (f) => readFileSync(new URL(f, root), "utf8");

function loadGlobal(file) {
  const win = {};
  globalThis.window = win;
  new Function("window", read(file))(win);
  return win;
}

const D = loadGlobal("data/data.js").AI_DATA;
const T = D.tools;
const F = loadGlobal("assets/fun.js").AI_FUN;
const M = F && F.MBTI;

const byName = new Map(T.map((t) => [t.name, t]));
const byId = new Map(T.map((t) => [t.id, t]));

let pass = 0;
const fails = [];
function ok(cond, msg) {
  if (cond) pass++;
  else fails.push(msg);
}
const json = (o) => JSON.stringify(o);
const norm = (s) => String(s || "").replace(/\s+/g, " ");

/* ---------- 0. 모듈 구성 ---------- */
ok(!!M, "[모듈] window.AI_FUN.MBTI 없음");
if (!M) {
  console.log("MBTI 모듈을 읽지 못했습니다.");
  process.exit(1);
}
for (const k of ["types", "axes", "questions", "size", "typeOf", "family", "parse", "encode", "parseS", "byType", "result", "share"]) {
  ok(M[k] !== undefined, `[모듈] AI_FUN.MBTI.${k} 없음`);
}

/* ---------- 1. 문항 구조 ---------- */
ok(M.size === 15, `[문항] 개수가 15가 아닙니다: ${M.size}`);
ok(M.questions.length === M.size, "[문항] size 와 questions 길이가 다릅니다");
const axisKeys = M.axes.map((a) => a.key);
ok(axisKeys.join(",") === "EI,SN,TF,JP", `[축] 축 정의: ${axisKeys.join(",")}`);
const axisMap = {};
M.axes.forEach((a) => {
  axisMap[a.key] = a;
  ok(!!a.left && !!a.right && !!a.leftName && !!a.rightName && !!a.label, `[축] ${a.key} 이름/라벨 누락`);
});
const qTexts = new Set();
const axisCount = {};
const axisWeight = {};
M.questions.forEach((q, i) => {
  const a = axisMap[q.axis];
  ok(!!a, `[문항 ${i + 1}] 알 수 없는 축: ${q.axis}`);
  if (!q.q || q.q.length < 10) fails.push(`[문항 ${i + 1}] 질문 문구가 짧습니다: ${q.q}`);
  if (qTexts.has(q.q)) fails.push(`[문항 ${i + 1}] 질문이 중복됩니다`);
  qTexts.add(q.q);
  if (!q.hint || q.hint.length < 4) fails.push(`[문항 ${i + 1}] 안내 문구 없음`);
  ok(Array.isArray(q.opts) && q.opts.length === 2, `[문항 ${i + 1}] 선택지가 2개가 아닙니다`);
  const w = q.w === undefined ? 1 : q.w;
  ok(Number.isFinite(w) && w > 0 && (Number.isInteger(w) || Math.abs(w * 2 - Math.round(w * 2)) < 1e-9), `[문항 ${i + 1}] 가중치: ${w}`);
  axisCount[q.axis] = (axisCount[q.axis] || 0) + 1;
  axisWeight[q.axis] = (axisWeight[q.axis] || 0) + w;
  q.opts.forEach((o, k) => {
    ok(o.v === (k === 0 ? "a" : "b"), `[문항 ${i + 1}-${k}] 선택지 값이 a,b 가 아닙니다: ${o.v}`);
    if (!o.label || o.label.length < 5 || o.label.length > 45) fails.push(`[문항 ${i + 1}-${k}] 선택지 길이(${o.label && o.label.length}): ${o.label}`);
    ok(o.letter === (k === 0 ? a.left : a.right), `[문항 ${i + 1}-${k}] 글자(${o.letter})가 축(${q.axis})과 다릅니다`);
  });
  ok(q.opts[0].label !== q.opts[1].label, `[문항 ${i + 1}] 선택지 문구가 같습니다`);
});
for (const k of axisKeys) {
  ok(axisCount[k] >= 3 && axisCount[k] <= 4, `[축 ${k}] 문항 수 ${axisCount[k]} (3~4개여야 함)`);
  /* 가중치 합이 홀수여야 어떤 답에서도 동점이 나오지 않습니다. */
  const sum = axisWeight[k];
  ok(Math.abs(sum / 2 - Math.round(sum / 2)) > 1e-9, `[축 ${k}] 가중치 합 ${sum} 이 짝수라 동점이 날 수 있습니다`);
}

/* ---------- 2. 16유형 정의 ---------- */
const ALL_CODES = [];
for (const a of ["E", "I"]) for (const b of ["S", "N"]) for (const c of ["T", "F"]) for (const d of ["J", "P"]) ALL_CODES.push(a + b + c + d);
ok(M.types.length === 16, `[유형] 개수가 16이 아닙니다: ${M.types.length}`);
ok(M.types.map((t) => t.key).sort().join(",") === ALL_CODES.slice().sort().join(","), "[유형] 16개 코드가 모두 있지 않습니다");
ok(new Set(M.types.map((t) => t.emoji)).size === 16, "[유형] 이모지가 겹칩니다");
ok(new Set(M.types.map((t) => t.name)).size === 16, "[유형] 별명이 겹칩니다");
for (const t of M.types) {
  ok(!!t.emoji && t.emoji.length <= 4, `[유형] ${t.key} 이모지 없음`);
  if (!t.name || t.name.length < 3 || t.name.length > 20) fails.push(`[유형] ${t.key} 별명 길이: ${t.name}`);
  if (!t.tag || t.tag.length < 8) fails.push(`[유형] ${t.key} 한 줄 요약 없음: ${t.tag}`);
  if (!t.desc || t.desc.length < 40) fails.push(`[유형] ${t.key} AI 활용 스타일 설명이 짧습니다: ${t.desc && t.desc.length}`);
  if (!t.tip || t.tip.length < 10) fails.push(`[유형] ${t.key} 팁 없음`);
  ok(Array.isArray(t.tools) && t.tools.length === 3, `[유형] ${t.key} 추천 AI 3종이 아닙니다`);
  ok(Array.isArray(t.toolLabels) && t.toolLabels.length === 3 && t.toolLabels.every((x) => x && x.trim()), `[유형] ${t.key} 공유용 짧은 이름 3개가 아닙니다`);
  const ids = [];
  let freeish = 0;
  for (const n of t.tools) {
    const tool = byName.get(n);
    if (!tool) { fails.push(`[유형] ${t.key} 추천 AI가 data/tools.csv 에 없음: ${n}`); continue; }
    ids.push(tool.id);
    if (tool.price !== "유료") freeish++;
  }
  ok(new Set(ids).size === ids.length, `[유형] ${t.key} 추천 AI 중복`);
  ok(new Set(t.tools).size === 3, `[유형] ${t.key} 추천 AI 이름 중복`);
  ok(freeish >= 2, `[유형] ${t.key} 추천 AI 중 무료·부분무료가 ${freeish}개뿐입니다`);
  const mate = M.typeOf(t.match);
  ok(!!mate, `[유형] ${t.key} 찰떡 짝꿍이 없습니다: ${t.match}`);
  ok(t.match !== t.key, `[유형] ${t.key} 짝꿍이 자기 자신입니다`);
  if (mate) ok(mate.match === t.key, `[유형] ${t.key}↔${t.match} 짝꿍이 대칭이 아닙니다(${mate.match})`);
  ok(M.family(t.key) === M.family(t.key) && ["nt", "nf", "sj", "sp"].indexOf(M.family(t.key)) >= 0, `[유형] ${t.key} 그룹 오류`);
}

/* ---------- 3. 판정: 2^15 모든 답에서 동점 없음·16유형 모두 도달 ---------- */
const reach = {};
let total = 0;
for (let m = 0; m < 1 << M.size; m++) {
  let ans = "";
  for (let i = 0; i < M.size; i++) ans += (m >> i) & 1 ? "b" : "a";
  const r = M.result(ans);
  if (!r) { fails.push(`[판정] 답 ${ans} 결과 없음`); continue; }
  total++;
  reach[r.code] = (reach[r.code] || 0) + 1;
  if (r.ans !== ans) fails.push(`[판정] ${ans} 답 문자열이 바뀜: ${r.ans}`);
  if (r.axes.length !== 4) fails.push(`[판정] ${ans} 축 개수 ${r.axes.length}`);
  let code = "";
  r.axes.forEach((a, i) => {
    if (a.leftPct === 50 || a.rightPct === 50) fails.push(`[판정] ${ans} ${a.key} 동점(${a.leftPct}:${a.rightPct})`);
    if (a.leftPct + a.rightPct !== 100) fails.push(`[판정] ${ans} ${a.key} 합계 ${a.leftPct + a.rightPct}`);
    if (!Number.isInteger(a.leftPct) || a.leftPct < 0 || a.leftPct > 100) fails.push(`[판정] ${ans} ${a.key} 비율 ${a.leftPct}`);
    const dom = a.leftPct > 50 ? a.left : a.right;
    if (a.dominant !== dom) fails.push(`[판정] ${ans} ${a.key} 우세 글자 불일치`);
    code += dom;
  });
  if (code !== r.code) fails.push(`[판정] ${ans} 코드 ${r.code} ≠ 축 ${code}`);
  if (r.type.key !== r.code) fails.push(`[판정] ${ans} 유형 객체 불일치`);
  if (!r.match || r.match.key !== r.type.match) fails.push(`[판정] ${ans} 짝꿍 없음`);
  if (r.s !== r.axes.map((a) => a.leftPct).join("-")) fails.push(`[판정] ${ans} s 값 ${r.s}`);
  if (r.approx !== false) fails.push(`[판정] ${ans} approx 가 false 가 아닙니다`);
  if (r.family !== M.family(r.code)) fails.push(`[판정] ${ans} 그룹 불일치`);

  /* 공유 내용과 URL 복원 */
  const p = M.share(r.code, r.s, "https://bookforai.github.io/");
  if (!p) { fails.push(`[공유] ${ans} 공유 내용 없음`); continue; }
  const wantUrl = "https://bookforai.github.io/#/mbti?t=" + r.code + "&s=" + r.s;
  if (p.url !== wantUrl) fails.push(`[공유] ${ans} 주소: ${p.url}`);
  const wantSentence = "나는 [" + r.code + " · " + r.type.name + "]! 찰떡 AI: " + r.type.toolLabels.join(", ");
  if (p.text !== wantSentence) fails.push(`[공유] ${ans} 문구: ${p.text}`);
  if (p.fullText !== wantSentence + " 👉 " + wantUrl) fails.push(`[공유] ${ans} 전체 문구: ${p.fullText}`);
  if (!p.title.includes(r.code) || !p.title.includes(r.type.name)) fails.push(`[공유] ${ans} 제목: ${p.title}`);

  /* URL 의 t·s 파라미터로 복원한 결과가 원래 결과와 같아야 합니다. */
  const back = M.byType(r.code, r.s);
  if (!back) fails.push(`[복원] ${ans} byType 실패`);
  else {
    if (back.code !== r.code) fails.push(`[복원] ${ans} 코드 ${back.code} ≠ ${r.code}`);
    if (back.s !== r.s) fails.push(`[복원] ${ans} s ${back.s} ≠ ${r.s}`);
    if (back.approx !== false) fails.push(`[복원] ${ans} approx`);
    if (json(back.axes.map((a) => [a.leftPct, a.rightPct, a.dominant])) !== json(r.axes.map((a) => [a.leftPct, a.rightPct, a.dominant]))) {
      fails.push(`[복원] ${ans} 축 비율 불일치`);
    }
  }
}
ok(total === 1 << M.size, `[판정] 전체 조합 ${total} / ${1 << M.size}`);
for (const c of ALL_CODES) ok((reach[c] || 0) > 0, `[도달] '${c}' 유형이 32768가지 답에서 한 번도 나오지 않습니다`);
ok(Object.keys(reach).length === 16, `[도달] 나온 유형 수 ${Object.keys(reach).length} (16이어야 함)`);

/* ENFP 대표 문구 예시 */
const enfp = M.share("ENFP", "60-35-30-45", "https://bookforai.github.io/");
ok(!!enfp && enfp.text === "나는 [ENFP · 아이디어 폭주 탐험가]! 찰떡 AI: 챗GPT, 감마, 수노", `[공유] ENFP 문구: ${enfp && enfp.text}`);
ok(!!enfp && enfp.url === "https://bookforai.github.io/#/mbti?t=ENFP&s=60-35-30-45", `[공유] ENFP 주소: ${enfp && enfp.url}`);
ok(!!enfp && enfp.fullText === enfp.text + " 👉 " + enfp.url, "[공유] ENFP 전체 문구");

/* 유형만 있는 링크(#/mbti?t=ENFP) 복원 — 대표 비율(60:40)로 보여 주고 approx=true */
for (const c of ALL_CODES) {
  const r = M.byType(c);
  if (!r) { fails.push(`[복원] 유형만 ${c} 실패`); continue; }
  if (r.code !== c) fails.push(`[복원] 유형만 ${c} 코드 ${r.code}`);
  if (r.s !== "" || r.approx !== true) fails.push(`[복원] 유형만 ${c} approx/s 오류`);
  let code = "";
  r.axes.forEach((a) => {
    if (a.leftPct + a.rightPct !== 100 || a.leftPct === 50) fails.push(`[복원] 유형만 ${c} ${a.key} 비율`);
    code += a.leftPct > 50 ? a.left : a.right;
  });
  if (code !== c) fails.push(`[복원] 유형만 ${c} 우세 글자 ${code}`);
  const sp = M.share(c, "", "https://bookforai.github.io/");
  if (!sp || sp.url !== "https://bookforai.github.io/#/mbti?t=" + c) fails.push(`[공유] 유형만 ${c} 주소: ${sp && sp.url}`);
}

/* 잘못된 값 */
for (const bad of ["", "abc", "a".repeat(14), "a".repeat(16), "c".repeat(15), null, undefined]) {
  ok(M.result(bad) === null, `[검증] 잘못된 답이 결과를 만듭니다: ${bad}`);
}
ok(M.byType("ZZZZ") === null && M.byType("") === null && M.byType(null) === null, "[검증] 잘못된 유형 코드");
ok(M.share("ZZZZ") === null && M.share("") === null, "[검증] 잘못된 유형 공유");
ok(M.parseS("60-35-70-55").join(",") === "60,35,70,55", "[검증] parseS 정상");
for (const bad of ["", "50-50-50-50", "60-35-70", "60-35-70-55-10", "-1-40-60-60", "101-20-30-40", "a-b-c-d", "60-35-50-55", null]) {
  ok(M.parseS(bad) === null, `[검증] 잘못된 s 허용됨: ${bad}`);
}
const mism = M.byType("ENFP", "60-35-70-55"); /* T 70% 는 F 유형과 어긋남 → s 무시 */
ok(!!mism && mism.approx === true && mism.s === "", "[검증] 유형과 어긋난 s 는 무시해야 함");
const goodS = M.byType("ENFP", "60-35-30-45");
ok(!!goodS && goodS.approx === false && goodS.s === "60-35-30-45", "[검증] 유형과 맞는 s");
ok(goodS && goodS.axes.map((a) => a.leftPct).join("-") === "60-35-30-45", "[검증] s 비율 복원");
ok(M.encode("ab".repeat(7) + "a") === "ab".repeat(7) + "a", "[답] 문자열 인코딩");
ok(M.encode([...Array(15)].map((_, i) => (i % 2 ? "b" : "a"))) === "ab".repeat(7) + "a", "[답] 배열 인코딩");
ok(M.encode("AB".repeat(7) + "A") === "ab".repeat(7) + "a", "[답] 대문자 허용");
ok(M.encode("") === "" && M.encode("abc") === "" && M.encode([...Array(15)].map(() => "c")) === "", "[답] 잘못된 값 차단");
ok(M.typeOf("enfp") && M.typeOf("enfp").key === "ENFP" && !M.typeOf("NOPE"), "[유형] typeOf");

/* ---------- 4. 파일 연결 ---------- */
const html = read("index.html");
const app = read("assets/app.js");
const sw = read("sw.js");
const css = read("assets/styles.css");
const pkg = read("package.json");
const V = (html.match(/assets\/app\.js\?v=(\d+)/) || [])[1];
ok(!!V && Number(V) >= 35, `[연결] 정적 자산 버전: ${V} (35 이상이어야 함)`);
ok(html.includes("assets/fun.js?v=" + V), `[연결] fun.js ?v=${V} 아님`);
const vs = [...html.matchAll(/\?v=(\d+)/g)].map((m) => m[1]);
ok(new Set(vs).size === 1, `[연결] index.html ?v= 버전 섞임: ${[...new Set(vs)].join(",")}`);
ok(html.includes('href="#/mbti" data-nav="mbti"'), "[연결] 상단 내비게이션에 #/mbti 링크 없음");
ok(sw.includes('VERSION = "aiwiki-v' + V + '"'), `[연결] sw.js 캐시 버전: ${(sw.match(/aiwiki-v\d+/) || [])[0]}`);
ok(sw.includes("assets/fun.js"), "[연결] sw.js 캐시 목록에 fun.js 없음");
for (const cls of [".mbti-opt", ".mbti-step", ".mbti-track", ".mbti-axis", ".mbti-axis-bar", ".mbti-seg", ".mbti-hero", ".mbti-match-card", ".mbti-type-grid", ".mbti-tip"]) {
  ok(css.includes(cls), `[연결] 스타일 ${cls} 없음`);
}
for (const hook of [
  "window.AI_FUN", "viewMbti(", "startMbtiQuiz(", "drawMbtiResult(", "mbti_start", "mbti_complete", "mbti_answer",
  "mbti_copy_text", "mbti_match_click", 'SHARE.control("mbti"', 'SHARE.register("mbti"',
  'href="#/mbti"', 'id="mbtiCopyText"', 'id="mbtiAgain"'
]) {
  ok(app.includes(hook), `[연결] app.js 에 ${hook} 없음`);
}
ok(/mbti: "MBTI별 나만의 AI"/.test(app), "[연결] 화면 제목(TITLES)에 mbti 미등록");
ok(/if \(page === "mbti"\) viewMbti\(params\)/.test(app), "[연결] 라우터에 mbti 분기 없음");
const promoMatches = (app.match(/href="#\/mbti"/g) || []).length;
ok(promoMatches >= 2, `[연결] 홈 화면 진입 버튼(히어로·카드) ${promoMatches}개 (2개 이상이어야 함)`);
ok(pkg.includes("test-mbti.mjs"), "[연결] package.json 의 npm test 에 test-mbti.mjs 없음");
ok(/MBTI로 나에게 맞는 AI도 찾을 수 있나요\?/.test(html), "[SEO] FAQ 에 MBTI 질문 없음");
const faqBlocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
const faqPage = faqBlocks.find((b) => b["@type"] === "FAQPage");
ok(!!faqPage && (faqPage.mainEntity || []).some((q) => q.name === "MBTI로 나에게 맞는 AI도 찾을 수 있나요?"), "[SEO] FAQPage JSON-LD 에 MBTI 질문 없음");

/* ---------- 5. DOM 동작 (jsdom 이 있으면) ---------- */
async function findJsdom() {
  const list = [
    path.join(process.cwd(), "node_modules", "jsdom", "lib", "api.js"),
    "/workspace/.tools/node_modules/jsdom/lib/api.js"
  ];
  for (const p of (process.env.NODE_PATH || "").split(path.delimiter).filter(Boolean)) list.push(path.join(p, "jsdom", "lib", "api.js"));
  for (const p of list) {
    if (existsSync(p)) {
      try {
        const mod = await import(pathToFileURL(p).href);
        if (mod.JSDOM) return mod.JSDOM;
      } catch (e) { /* 다음 후보 */ }
    }
  }
  return null;
}

const JSDOM = await findJsdom();
const tick = (n = 10) => new Promise((r) => setTimeout(r, n));
const STEP_WAIT = 190; /* 선택 후 전환 애니메이션(150ms) 대기 */

if (!JSDOM) {
  console.log("· jsdom 이 없어 화면 동작 테스트는 건너뜁니다 (npm i -D jsdom 후 다시 실행).");
} else {
  const dom = new JSDOM(html, { url: "https://bookforai.github.io/", pretendToBeVisual: true, runScripts: "outside-only" });
  const w = dom.window;
  const doc = w.document;
  const errors = [];
  w.Element.prototype.scrollIntoView = function () {};
  w.scrollTo = function () {};
  w.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {} });
  w.addEventListener("error", (e) => errors.push(e.message));
  const events = [];
  w.gtag = (cmd, name, params) => events.push({ name, params: params || {} });
  let copied = "";
  Object.defineProperty(w.navigator, "clipboard", {
    value: { writeText(t) { copied = t; return Promise.resolve(); } },
    configurable: true
  });
  for (const f of ["data/data.js", "assets/search.js", "assets/engage.js", "assets/share.js", "assets/fun.js", "assets/app.js"]) {
    try {
      w.eval(read(f));
    } catch (e) {
      errors.push(f + ": " + e.message);
    }
  }
  const main = doc.getElementById("main");
  const go = async (hash) => {
    w.location.hash = hash;
    w.dispatchEvent(new w.Event("hashchange"));
    await tick();
  };
  const has = (ev) => events.some((e) => e.name === ev);
  const option = (v) => main.querySelector('[data-mbti-opt="' + v + '"]');

  ok(errors.length === 0, `[DOM] 스크립트 실행 오류: ${errors.slice(0, 3).join(" / ")}`);
  ok(!!main.querySelector('a.promo[href="#/mbti"]'), "[DOM] 홈 화면에 MBTI 바로가기 카드 없음");
  ok(!!doc.querySelector('.nav a[data-nav="mbti"][href="#/mbti"]'), "[DOM] 상단 내비게이션에 MBTI 메뉴 없음");

  /* 15문항 진행: 첫 답 → 이전 질문 돌아가기 → 다시 답하고 끝까지 */
  await go("#/mbti");
  ok(has("mbti_start"), "[DOM] 테스트 시작 이벤트(mbti_start) 없음");
  const ans = [...Array(M.size)].map((_, i) => (i === 0 ? "a" : i % 2 === 0 ? "b" : "a"));
  ok(norm(main.textContent).includes(`질문 1 / ${M.size}`), "[DOM] 1번째 질문 표시 없음");
  ok(main.querySelectorAll("[data-mbti-opt]").length === 2, "[DOM] 선택지가 2개가 아닙니다");
  ok(!!main.querySelector(".mbti-track i"), "[DOM] 진행률 바 없음");
  option(ans[0]).click();
  await tick(STEP_WAIT);
  ok(norm(main.textContent).includes(`질문 2 / ${M.size}`), "[DOM] 1번 답 후 2번째 질문으로 넘어가지 않음");
  ok(!!main.querySelector("#mbtiBack"), "[DOM] 이전 질문 버튼 없음");
  main.querySelector("#mbtiBack").click();
  await tick(20);
  ok(norm(main.textContent).includes(`질문 1 / ${M.size}`), "[DOM] 이전 질문으로 돌아가지 않음");
  ok(!!main.querySelector(".mbti-opt.on") && main.querySelector(".mbti-opt.on").getAttribute("data-mbti-opt") === ans[0], "[DOM] 돌아왔을 때 이전 선택이 표시되지 않음");
  option(ans[0]).click();
  await tick(STEP_WAIT);

  let okSteps = true;
  for (let step = 1; step < M.size; step++) {
    const opts = [...main.querySelectorAll("[data-mbti-opt]")];
    if (opts.length !== 2) { okSteps = false; fails.push(`[DOM] ${step + 1}번째 질문 선택지 ${opts.length}개`); break; }
    if (!norm(main.textContent).includes(`질문 ${step + 1} / ${M.size}`)) fails.push(`[DOM] ${step + 1}번째 질문 표시 없음`);
    const btn = option(ans[step]);
    if (!btn) { okSteps = false; fails.push(`[DOM] ${step + 1}번째 선택지 ${ans[step]} 없음`); break; }
    btn.click();
    await tick(STEP_WAIT);
  }
  ok(okSteps, "[DOM] 15문항 진행 실패");
  const ansStr = ans.join("");
  const want = M.result(ansStr);
  ok(w.location.hash === "#/mbti?t=" + want.code + "&s=" + want.s, `[DOM] 결과 주소: ${w.location.hash} (기대 #/mbti?t=${want.code}&s=${want.s})`);
  ok(has("mbti_complete"), "[DOM] 결과 이벤트(mbti_complete) 없음");
  ok(norm(main.querySelector("h1").textContent) === want.code + " · " + want.type.name, `[DOM] 결과 제목: ${main.querySelector("h1").textContent}`);
  ok(norm(main.textContent).includes(want.type.tag), "[DOM] 결과에 한 줄 요약 없음");
  ok(norm(main.textContent).includes(want.type.desc), "[DOM] 결과에 AI 활용 스타일 설명 없음");
  ok(main.classList.length >= 0 && !!main.querySelector(".mbti-result.mbti-grp-" + want.family), "[DOM] 유형 그룹 스타일 클래스 없음");
  ok(main.querySelectorAll(".mbti-axis").length === 4, `[DOM] 성향 게이지 ${main.querySelectorAll(".mbti-axis").length}개 (4개여야 함)`);
  ok(main.querySelectorAll(".mbti-seg").length === 8, "[DOM] 게이지 막대 조각이 8개가 아닙니다");
  const eiLeft = main.querySelector('.mbti-axis[data-axis="EI"] .mbti-seg.left');
  ok(!!eiLeft && eiLeft.getAttribute("style").replace(/\s+/g, "").includes("width:" + want.axes[0].leftPct + "%"), `[DOM] EI 막대 너비: ${eiLeft && eiLeft.getAttribute("style")}`);
  ok(main.querySelectorAll(".rank .card").length === 3, `[DOM] 추천 AI 카드 수: ${main.querySelectorAll(".rank .card").length}`);
  const wantIds = want.type.tools.map((n) => byName.get(n).id);
  const gotIds = [...main.querySelectorAll(".rank .card")].map((c) => +c.getAttribute("data-tool"));
  ok(json(gotIds) === json(wantIds), `[DOM] 추천 AI 카드: ${gotIds.join(",")} / 기대 ${wantIds.join(",")}`);
  ok([...main.querySelectorAll(".rank .card")].every((c) => !!byId.get(+c.getAttribute("data-tool"))), "[DOM] 추천 카드에 없는 도구 ID");
  const cmpHref = (main.querySelector("[data-mbti-compare]") || { getAttribute() { return ""; } }).getAttribute("href");
  ok(cmpHref === "#/compare?ids=" + wantIds.join(","), `[DOM] 3종 비교 링크: ${cmpHref}`);
  ok(!!main.querySelector('[data-share-kind="mbti"]'), "[DOM] 결과 공유 버튼 없음");
  ok(norm(main.textContent).includes("https://bookforai.github.io/#/mbti?t=" + want.code + "&s=" + want.s), "[DOM] 결과 링크 안내가 공식 주소가 아닙니다");
  ok(!!main.querySelector(".mbti-match-card") && main.querySelector(".mbti-match-card").getAttribute("data-mbti-preview") === want.match.key, "[DOM] 찰떡 짝꿍 카드 없음");
  ok(main.querySelectorAll(".mbti-type-chip").length === 16, `[DOM] 유형 칩 ${main.querySelectorAll(".mbti-type-chip").length}개 (16개여야 함)`);
  ok(!!main.querySelector(".mbti-type-chip.on"), "[DOM] 현재 유형 칩 강조 없음");

  /* 공유 패널 → 결과 주소 */
  main.querySelector('[data-share-kind="mbti"]').click();
  await tick();
  const shareBody = doc.getElementById("shareBody").innerHTML;
  ok(doc.getElementById("shareModal").hidden === false, "[DOM] 공유 패널이 열리지 않았습니다");
  ok(shareBody.includes("#/mbti?t=" + want.code + "&amp;s=" + want.s), "[DOM] 공유 내용에 결과 주소 없음");
  ok(has("share_click"), "[DOM] 공유 클릭 이벤트(share_click) 없음");
  doc.querySelector("#shareModal [data-share-close]").click();
  await tick();

  /* 결과 텍스트 복사 */
  const copyBtn = main.querySelector("#mbtiCopyText");
  ok(!!copyBtn, "[DOM] 결과 텍스트 복사 버튼 없음");
  if (copyBtn) {
    copyBtn.click();
    await tick(20);
    const share = M.share(want.code, want.s, "https://bookforai.github.io/");
    ok(copied === share.fullText, `[DOM] 복사된 문구: ${copied}`);
    ok(copied.includes("👉 https://bookforai.github.io/#/mbti?t=" + want.code + "&s=" + want.s), "[DOM] 복사 문구에 결과 링크 없음");
    ok(has("mbti_copy_text"), "[DOM] mbti_copy_text 이벤트 없음");
  }

  /* 짝꿍 클릭 → 그 유형 결과 미리보기 */
  main.querySelector(".mbti-match-card").click();
  await tick(30);
  if (w.location.hash.indexOf("#/mbti?t=" + want.match.key) !== 0) {
    w.dispatchEvent(new w.Event("hashchange"));
    await tick(30);
  }
  ok(w.location.hash === "#/mbti?t=" + want.match.key, `[DOM] 짝꿍 클릭 주소: ${w.location.hash}`);
  ok(norm(main.querySelector("h1").textContent) === want.match.key + " · " + want.match.name, `[DOM] 짝꿍 결과 제목: ${main.querySelector("h1").textContent}`);
  ok(!!main.querySelector(".mbti-approx"), "[DOM] 유형만 있는 링크에 대표 비율 안내 없음");

  /* 다른 사람이 받은 결과 링크로 들어오기 (축 비율 포함) */
  await go("#/mbti?t=" + want.code + "&s=" + want.s);
  ok(norm(main.querySelector("h1").textContent) === want.code + " · " + want.type.name, "[DOM] 결과 링크로 다시 열기 실패");
  ok(!main.querySelector(".mbti-approx"), "[DOM] 비율 포함 링크에 대표 비율 안내가 나옵니다");
  ok(main.querySelectorAll(".mbti-axis").length === 4, "[DOM] 공유 링크 복원 시 게이지 4개 아님");

  await go("#/mbti?t=ZZZZ");
  ok(norm(main.textContent).includes("알 수 없는 유형"), "[DOM] 잘못된 유형 안내 없음");
  await go("#/mbti?t=ENFP");
  ok(norm(main.querySelector("h1").textContent) === "ENFP · 아이디어 폭주 탐험가", "[DOM] ENFP 유형 링크 결과 제목");
  ok(!!main.querySelector(".mbti-approx"), "[DOM] 유형만 링크에 대표 비율 안내 없음");

  /* 다시 해 보기 */
  main.querySelector("#mbtiAgain").click();
  await tick(20);
  ok(!!main.querySelector("[data-mbti-opt]") && norm(main.textContent).includes(`질문 1 / ${M.size}`), "[DOM] 다시 해 보기가 첫 질문으로 돌아오지 않음");
  ok(w.location.hash === "#/mbti", `[DOM] 다시 해 보기 주소: ${w.location.hash}`);

  /* 결과 화면에서 도구 카드 클릭 → 상세(#/tool/{id}) 잘 열리는지 */
  await go("#/mbti?t=" + want.code + "&s=" + want.s);
  main.querySelector(".rank .card").click();
  await tick(20);
  ok(w.location.hash === "#/tool/" + wantIds[0], `[DOM] 추천 AI 카드 클릭 주소: ${w.location.hash}`);
  const modalOpen = !doc.getElementById("modal").hidden;
  ok(modalOpen, "[DOM] 추천 AI 상세 모달이 열리지 않음");
  doc.querySelector("#modal [data-close]").click();
  await tick(20);
  ok(w.location.hash === "#/mbti?t=" + want.code + "&s=" + want.s, `[DOM] 상세 닫은 뒤 주소: ${w.location.hash}`);

  ok(errors.length === 0, `[DOM] 화면 동작 중 오류: ${errors.slice(0, 3).join(" / ")}`);
  w.close();
}

/* ---------- 결과 출력 ---------- */
const sample = M.result("ab".repeat(7) + "a");
console.log("MBTI별 나만의 AI 테스트");
console.log("─".repeat(78));
console.log(`· ${M.size}문항 / ${M.types.length}유형 / 축별 문항 ${axisKeys.map((k) => `${k} ${axisCount[k]}문항(가중치 합 ${axisWeight[k]})`).join(" · ")}`);
console.log(`· 예) ${"ab".repeat(7) + "a"} → ${sample.type.emoji} ${sample.code} ${sample.type.name} (${sample.s})`);
console.log(`  찰떡 AI: ${sample.type.tools.join(", ")} / 짝꿍 ${sample.match.key}`);
console.log(`  공유 문구: ${M.share(sample.code, sample.s, "https://bookforai.github.io/").fullText}`);
console.log(`· 32768가지 답 전부 판정 · 동점 0건 · 16유형 도달`);
console.log("─".repeat(78));
console.log(`AI ${T.length}개 · 통과 ${pass} / 실패 ${fails.length}`);
if (fails.length) {
  console.log("\n실패 목록:");
  fails.slice(0, 40).forEach((f) => console.log(" ✗ " + f));
  if (fails.length > 40) console.log(` … 외 ${fails.length - 40}건`);
  process.exit(1);
}
console.log("모든 MBTI AI 테스트 통과 ✅");
