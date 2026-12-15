// 사용법: node scripts/test-fun.mjs
// assets/fun.js(성향 밸런스 게임·구독료 절약 계산기)를 라이브 데이터(data/data.js)와
// 실제 index.html·sw.js·styles.css·app.js 연결 상태로 검증하고,
// jsdom 이 있는 환경에서는 index.html 을 실제로 띄워 6문항 클릭·구독 체크까지 돌려 봅니다.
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

const byName = new Map(T.map((t) => [t.name, t]));
const byId = new Map(T.map((t) => [t.id, t]));
const CATS = [...new Set(T.map((t) => t.cat))];

let pass = 0;
const fails = [];
function ok(cond, msg) {
  if (cond) pass++;
  else fails.push(msg);
}
const json = (o) => JSON.stringify(o);

/* ---------- 0. 모듈 구성 ---------- */
ok(!!F, "[모듈] window.AI_FUN 없음");
if (!F) {
  console.log("즐길거리 모듈을 읽지 못했습니다.");
  process.exit(1);
}
for (const k of ["types", "questions", "size", "parse", "encode", "result", "share", "typeOf"]) {
  ok(F.BALANCE[k] !== undefined, `[모듈] AI_FUN.BALANCE.${k} 없음`);
}
for (const k of ["subs", "rate", "byKey", "parseKeys", "summary", "share", "won"]) {
  ok(F.SAVER[k] !== undefined, `[모듈] AI_FUN.SAVER.${k} 없음`);
}

/* ---------- 1. 밸런스 게임: 문항 구조 ---------- */
const B = F.BALANCE;
ok(B.size >= 5 && B.size <= 7, `[문항] 개수가 5~7 이 아닙니다: ${B.size}`);
ok(B.questions.length === B.size, "[문항] size 와 questions 길이가 다릅니다");
const typeKeys = B.types.map((t) => t.key);
ok(new Set(typeKeys).size === typeKeys.length, "[타입] key 중복");
ok(typeKeys.length >= 6 && typeKeys.length <= 8, `[타입] 개수가 6~8 이 아닙니다: ${typeKeys.length}`);

const qTexts = new Set();
const slot = {};
for (const t of B.types) slot[t.key] = 0;
B.questions.forEach((q, i) => {
  if (!q.q || q.q.length < 8) fails.push(`[문항 ${i + 1}] 질문 문구가 짧습니다: ${q.q}`);
  if (qTexts.has(q.q)) fails.push(`[문항 ${i + 1}] 질문이 중복됩니다`);
  qTexts.add(q.q);
  if (!q.hint || q.hint.length < 4) fails.push(`[문항 ${i + 1}] 안내 문구 없음`);
  ok(q.opts.length === 2, `[문항 ${i + 1}] 선택지가 2개가 아닙니다`);
  const vals = q.opts.map((o) => o.v);
  ok(vals.join(",") === "a,b", `[문항 ${i + 1}] 선택지 값이 a,b 가 아닙니다: ${vals}`);
  const labels = q.opts.map((o) => o.label);
  ok(new Set(labels).size === 2, `[문항 ${i + 1}] 선택지 문구가 같습니다`);
  q.opts.forEach((o, k) => {
    if (!o.label || o.label.length < 5 || o.label.length > 40) fails.push(`[문항 ${i + 1}-${k}] 선택지 길이(${o.label && o.label.length}): ${o.label}`);
    if (typeKeys.indexOf(o.main) < 0) fails.push(`[문항 ${i + 1}-${k}] main 타입 없음: ${o.main}`);
    if (typeKeys.indexOf(o.sub) < 0) fails.push(`[문항 ${i + 1}-${k}] sub 타입 없음: ${o.sub}`);
    if (o.sub === o.main) fails.push(`[문항 ${i + 1}-${k}] main 과 sub 가 같습니다`);
    if (o.main === o.sub) fails.push(`[문항 ${i + 1}-${k}] 같은 타입 중복 점수`);
    slot[o.main] = (slot[o.main] || 0) + 1;
  });
});
/* 형평성 불변식: 타입마다 main 선택지가 정확히 2개 → 어떤 성향도 '나올 수 없는 결과'가 되지 않음 */
for (const k of typeKeys) ok(slot[k] === 2, `[형평성] ${k} 의 main 선택지가 ${slot[k]}개 (2개여야 함)`);

/* ---------- 2. 밴런스 게임: 타입 정의·추천 AI ---------- */
for (const t of B.types) {
  ok(!!t.emoji && t.emoji.length <= 3, `[타입] ${t.key} 이모지 없음`);
  if (!t.name || t.name.length < 3 || t.name.length > 20) fails.push(`[타입] ${t.key} 이름 길이: ${t.name}`);
  if (!t.tag || t.tag.length < 6) fails.push(`[타입] ${t.key} 한 줄 소개 없음`);
  if (!t.desc || t.desc.length < 40) fails.push(`[타입] ${t.key} 설명이 짧습니다: ${t.desc && t.desc.length}`);
  if (!t.tip || t.tip.length < 10) fails.push(`[타입] ${t.key} 팁 없음`);
  ok(Array.isArray(t.tools) && t.tools.length === 3, `[타입] ${t.key} 추천 AI 3종이 아닙니다`);
  const ids = [];
  let freeish = 0;
  for (const n of t.tools) {
    const tool = byName.get(n);
    if (!tool) { fails.push(`[타입] ${t.key} 추천 AI가 데이터에 없음: ${n}`); continue; }
    ids.push(tool.id);
    if (tool.price !== "유료") freeish++;
  }
  /* 대표 서비스(예: Midjourney) 하나는 유료일 수 있지만, 무료·부분무료가 2개 이상이어야 합니다. */
  ok(freeish >= 2, `[타입] ${t.key} 추천 AI 중 무료·부분무료가 ${freeish}개뿐입니다`);
  ok(new Set(ids).size === ids.length, `[타입] ${t.key} 추천 AI 중복`);
  ok(new Set(t.tools).size === 3, `[타입] ${t.key} 추천 AI 이름 중복`);
  const link = "#/compare?ids=" + ids.slice(0, 3).join(",");
  ok(/^#\/compare\?ids=\d+(,\d+){1,2}$/.test(link), `[타입] ${t.key} 비교 링크 형식: ${link}`);
}
ok(new Set(B.types.map((t) => t.emoji)).size === B.types.length, "[타입] 이모지가 겹칩니다");
ok(new Set(B.types.map((t) => t.name)).size === B.types.length, "[타입] 이름이 겹칩니다");

/* ---------- 3. 밴런스 게임: 판정 ---------- */
const allAns = [];
for (let m = 0; m < 1 << B.size; m++) {
  allAns.push([...Array(B.size)].map((_, i) => ((m >> i) & 1 ? "b" : "a")).join(""));
}
const reach = {};
for (const a of allAns) {
  const r1 = B.result(a);
  if (!r1) { fails.push(`[판정] 답 ${a} 결과 없음`); continue; }
  reach[r1.type.key] = (reach[r1.type.key] || 0) + 1;
  if (r1.type.key !== typeKeys[typeKeys.indexOf(r1.type.key)]) fails.push(`[판정] ${a} 알 수 없는 타입`);
  if (r1.ans !== a) fails.push(`[판정] ${a} 답 문자열이 바뀜: ${r1.ans}`);
  if (!r1.top.length || r1.type.key !== r1.top[0].key) fails.push(`[판정] ${a} 최고점 타입과 결과 불일치`);
  if (r1.top.some((s, i) => i > 0 && r1.top[i - 1].score < s.score)) fails.push(`[판정] ${a} 성향 지도 정렬 오류`);
  const again = B.result(a);
  if (!again || again.type.key !== r1.type.key) fails.push(`[판정] ${a} 같은 답인데 결과가 달라짐`);
  if (!r1.picked || r1.picked.length !== B.size) fails.push(`[판정] ${a} 고른 선택지 목록 없음`);
  const p = B.share(a, "https://bookforai.github.io/");
  if (!p) fails.push(`[공유] ${a} 공유 내용 없음`);
  else {
    ok(p.url === "https://bookforai.github.io/#/balance?t=" + a, `[공유] ${a} 주소: ${p.url}`);
    if (!p.title.includes(r1.type.name)) fails.push(`[공유] ${a} 제목에 타입 이름 없음: ${p.title}`);
    if (!p.text.includes(r1.type.tag)) fails.push(`[공유] ${a} 설명에 한 줄 소개 없음`);
  }
}
for (const k of typeKeys) ok(reach[k] > 0, `[도달] '${k}' 타입이 64가지 답에서 한 번도 나오지 않습니다`);
const total = Object.values(reach).reduce((a, b) => a + b, 0);
ok(total === 1 << B.size, `[도달] 판정 합계 ${total} / ${1 << B.size}`);

/* 답 문자열 다루기 */
ok(B.encode("ababab") === "ababab", "[답] 문자열 그대로");
ok(B.encode(["a", "b", "a", "b", "a", "b"]) === "ababab", "[답] 배열 인코딩");
ok(B.encode("ABABAB") === "ababab", "[답] 대문자 허용");
ok(B.encode("") === "" && B.encode("abc") === "" && B.encode(["a"]) === "", "[답] 잘못된 길이 차단");
for (const bad of ["", "abc", "zzzzzz", "aaaaaaa", "aaaaa", null, undefined, "aaaaa1"]) {
  ok(B.result(bad) === null, `[답] 잘못된 값이 결과를 만듭니다: ${bad}`);
}
ok(!B.share("zzz") && B.share("") === null, "[공유] 잘못된 답은 null");
ok(B.typeOf("eff") && !B.typeOf("nope"), "[타입] typeOf 실패");

/* ---------- 4. 절약 계산기: 구독 목록 ---------- */
const S = F.SAVER;
ok(S.rate > 1000 && S.rate < 2000, `[환율] ${S.rate}`);
ok(S.subs.length >= 10, `[구독] ${S.subs.length}개 — 10개 이상이어야 합니다`);
const keys = new Set();
for (const s of S.subs) {
  if (keys.has(s.key)) fails.push(`[구독] key 중복: ${s.key}`);
  keys.add(s.key);
  if (!/^[a-z0-9-]+$/.test(s.key)) fails.push(`[구독] key 형식: ${s.key}`);
  if (!s.name || s.name.length < 3) fails.push(`[구독] 이름 없음: ${s.key}`);
  if (!(s.usd > 0)) fails.push(`[구독] 가격 없음: ${s.key}`);
  if (CATS.indexOf(s.cat) < 0) fails.push(`[구독] ${s.key} 분류가 사이트 분류가 아님: ${s.cat}`);
  const krw = Math.round((s.usd * S.rate) / 100) * 100;
  if (s.krw !== krw) fails.push(`[구독] ${s.key} 원화 환산 ${s.krw} ≠ ${krw}`);
  if (s.usdText !== S.usd(s.usd)) fails.push(`[구독] ${s.key} 달러 표기: ${s.usdText}`);
  if (s.krwText !== S.won(krw)) fails.push(`[구독] ${s.key} 원화 표기: ${s.krwText}`);
  ok(Array.isArray(s.alts) && s.alts.length >= 1 && s.alts.length <= 2, `[대안] ${s.key} 대안 개수 ${s.alts && s.alts.length}`);
  const seen = new Set();
  for (const n of s.alts) {
    const tool = byName.get(n);
    if (!tool) { fails.push(`[대안] ${s.key} 대안이 데이터에 없음: ${n}`); continue; }
    if (tool.price === "유료") fails.push(`[대안] ${s.key} 대안이 유료 전용: ${n}`);
    if (seen.has(n)) fails.push(`[대안] ${s.key} 대안 중복: ${n}`);
    seen.add(n);
  }
}
ok(typeof S.won(28000) === "string" && S.won(28000) === "28,000원", `[표기] S.won: ${S.won(28000)}`);
ok(S.usd(19.99) === "$19.99" && S.usd(20) === "$20", `[표기] S.usd: ${S.usd(19.99)} / ${S.usd(20)}`);

/* ---------- 5. 절약 계산기: 계산 ---------- */
const priceOf = (k) => S.byKey(k).krw;
const one = S.summary("chatgpt-plus");
ok(one.count === 1 && one.krwMonthly === priceOf("chatgpt-plus"), `[계산] 1개 선택: ${json(one.krwMonthly)}`);
ok(one.krwYearly === one.krwMonthly * 12, "[계산] 연간 = 월 × 12");
ok(one.saveMonthly === one.krwMonthly && one.saveYearly === one.krwYearly, "[계산] 절약액 = 구독료");
ok(one.perDay === Math.round(one.krwYearly / 365), "[계산] 하루 절약액");
ok(one.usdMonthly === S.byKey("chatgpt-plus").usd, "[계산] 달러 합계");

const two = S.summary(["chatgpt-plus", "midjourney"]);
ok(two.count === 2 && two.krwMonthly === priceOf("chatgpt-plus") + priceOf("midjourney"), `[계산] 2개 합계: ${two.krwMonthly}`);
ok(two.usdMonthly === 30, `[계산] 달러 합계: ${two.usdMonthly}`);
ok(two.items[0].key === "chatgpt-plus" && two.items[1].key === "midjourney", "[계산] 목록 순서 유지");

const rev = S.summary(["midjourney", "chatgpt-plus"]);
ok(rev.keys.join(",") === "chatgpt-plus,midjourney", `[계산] 입력 순서와 무관하게 목록 순서: ${rev.keys.join(",")}`);
const dup = S.summary(["chatgpt-plus", "chatgpt-plus", "chatgpt-plus"]);
ok(dup.count === 1 && dup.krwMonthly === priceOf("chatgpt-plus"), "[계산] 중복 선택은 한 번만");
const bad = S.summary(["없는키", "", " ", null]);
ok(bad.count === 0 && bad.krwMonthly === 0 && bad.krwYearly === 0, "[계산] 잘못된 키만 있으면 0원");
ok(S.summary("").count === 0 && S.summary([]).count === 0 && S.summary(null).count === 0, "[계산] 빈 입력은 0원");
ok(S.parseKeys("chatgpt-plus, nope ,midjourney").join(",") === "chatgpt-plus,midjourney", "[계산] parseKeys 정리");
const all = S.summary(S.subs.map((s) => s.key).join(","));
ok(all.count === S.subs.length && all.krwMonthly === S.subs.reduce((a, s) => a + s.krw, 0), "[계산] 전체 합계");
ok(all.krwYearly === all.krwMonthly * 12, "[계산] 전체 연간");
for (const s of S.subs) ok(all.krwMonthly > 0 && s.krw > 0, `[계산] ${s.key} 금액 0`);

/* ---------- 6. 절약 계산기: 공유 ---------- */
const sh = S.share("chatgpt-plus,midjourney", "https://bookforai.github.io/");
ok(sh.url === "https://bookforai.github.io/#/saver?s=chatgpt-plus,midjourney", `[공유] 주소: ${sh.url}`);
ok(sh.title.includes(S.won(two.saveMonthly)), `[공유] 제목에 절약액 없음: ${sh.title}`);
ok(sh.text.includes("ChatGPT Plus") && sh.text.includes("Midjourney Basic"), `[공유] 설명에 구독 이름 없음`);
ok(sh.text.includes(S.won(two.saveYearly)), `[공유] 설명에 연간 절약액 없음`);
const shEmpty = S.share("", "https://bookforai.github.io/");
ok(shEmpty.url === "https://bookforai.github.io/#/saver", `[공유] 빈 선택 주소: ${shEmpty.url}`);
ok(!/undefined|null/.test(json(sh) + json(shEmpty)), "[공유] 빈 값이 섞였습니다");

/* ---------- 7. 파일 연결 ---------- */
const html = read("index.html");
const app = read("assets/app.js");
const sw = read("sw.js");
const css = read("assets/styles.css");
const pkg = read("package.json");
const V = (html.match(/assets\/app\.js\?v=(\d+)/) || [])[1];
ok(!!V && Number(V) >= 29, `[연결] 정적 자산 버전: ${V}`);
for (const f of ["assets/fun.js", "assets/app.js", "assets/styles.css", "assets/share.js"]) {
  ok(html.includes(f + "?v=" + V), `[연결] ${f} 의 ?v=${V} 가 아닙니다`);
}
const iFun = html.indexOf("assets/fun.js?v=");
const iApp = html.indexOf("assets/app.js?v=");
const iShare = html.indexOf("assets/share.js?v=");
ok(iFun > 0 && iFun < iApp, "[연결] fun.js 는 app.js 보다 먼저 불려야 합니다");
ok(iShare > 0 && iShare < iFun, "[연결] fun.js 는 share.js 뒤에 옵니다(공유 모듈 먼저)");
ok(html.includes('href="#/balance" data-nav="balance"'), "[연결] 상단 메뉴에 밸런스 게임 링크 없음");
ok(html.includes('href="#/saver" data-nav="saver"'), "[연결] 상단 메뉴에 구독료 절약 링크 없음");
ok(sw.includes('VERSION = "aiwiki-v' + V + '"'), `[연결] sw.js 캐시 버전: ${(sw.match(/aiwiki-v\d+/) || [])[0]}`);
ok(sw.includes("assets/fun.js"), "[연결] sw.js 캐시 목록에 fun.js 없음");
for (const cls of [".bal-opt", ".bal-bar", ".bal-map", ".saver-layout", ".sub-row", ".sum-card", ".saver-alt"]) {
  ok(css.includes(cls), `[연결] 스타일 ${cls} 없음`);
}
for (const hook of [
  "window.AI_FUN", 'viewBalance(', 'viewSaver(', "balance_start", "balance_complete", "saver_calculate",
  'SHARE.control("balance"', 'SHARE.control("saver"', 'SHARE.register("balance"', 'SHARE.register("saver"',
  'href="#/balance"', 'href="#/saver"'
]) {
  ok(app.includes(hook), `[연결] app.js 에 ${hook} 없음`);
}
ok(/balance: "AI 성향 밸런스 게임"/.test(app) && /saver: "내 AI 구독료 절약 계산기"/.test(app), "[연결] 화면 제목(TITLES) 미등록");
ok(pkg.includes("test-fun.mjs"), "[연결] package.json 의 npm test 에 test-fun.mjs 없음");

/* ---------- 8. DOM 동작 (jsdom 이 있으면) ---------- */
async function findJsdom() {
  const list = [
    path.join(process.cwd(), "node_modules", "jsdom", "lib", "api.js"),
    "/workspace/.tools/node_modules/jsdom/lib/api.js"
  ];
  for (const p of (process.env.NODE_PATH || "").split(path.delimiter).filter(Boolean)) {
    list.push(path.join(p, "jsdom", "lib", "api.js"));
  }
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
const won = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",") + "원";
const norm = (s) => String(s || "").replace(/\s+/g, " ");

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

  ok(errors.length === 0, `[DOM] 스크립트 실행 오류: ${errors.slice(0, 3).join(" / ")}`);
  ok(norm(main.textContent).includes("AI 성향 밸런스 게임") && norm(main.textContent).includes("내 AI 구독료 절약 계산기"), "[DOM] 홈 화면에 두 기능 소개 카드 없음");
  ok(!!main.querySelector('a.promo[href="#/balance"]') && !!main.querySelector('a.promo[href="#/saver"]'), "[DOM] 홈 화면 바로가기 카드 없음");
  ok(doc.querySelectorAll(".nav [data-nav]").length >= 11, `[DOM] 상단 메뉴 항목 수: ${doc.querySelectorAll(".nav [data-nav]").length}`);

  /* 밸런스 게임: 6문항 클릭 → 결과 */
  await go("#/balance");
  ok(has("balance_start"), "[DOM] 밸런스 게임 시작 이벤트(balance_start) 없음");
  let okSteps = true;
  for (let step = 0; step < B.size; step++) {
    const opts = [...main.querySelectorAll("[data-bal]")];
    if (opts.length !== 2) { okSteps = false; fails.push(`[DOM] ${step + 1}번째 질문 선택지 ${opts.length}개`); break; }
    if (!norm(main.textContent).includes(`질문 ${step + 1} / ${B.size}`)) fails.push(`[DOM] ${step + 1}번째 질문 표시 없음`);
    opts[step % 2 === 0 ? 1 : 0].click();
    await tick(6);
  }
  ok(okSteps, "[DOM] 밸런스 게임 진행 실패");
  const ans = [...Array(B.size)].map((_, i) => (i % 2 === 0 ? "b" : "a")).join("");
  const want = B.result(ans);
  ok(w.location.hash === "#/balance?t=" + ans, `[DOM] 결과 주소: ${w.location.hash}`);
  ok(has("balance_complete"), "[DOM] 결과 이벤트(balance_complete) 없음");
  ok(norm(main.querySelector("h1").textContent) === want.type.emoji + " " + want.type.name, `[DOM] 결과 제목: ${main.querySelector("h1").textContent}`);
  ok(norm(main.textContent).includes(want.type.tag), "[DOM] 결과에 한 줄 소개 없음");
  ok(main.querySelectorAll(".rank .card").length === 3, `[DOM] 추천 AI 카드 수: ${main.querySelectorAll(".rank .card").length}`);
  ok(main.querySelectorAll(".bal-bar").length === 3, "[DOM] 성향 지도 막대 3개가 아닙니다");
  ok(!!main.querySelector('[data-share-kind="balance"]'), "[DOM] 결과 공유 버튼 없음");
  const cmpHref = (main.querySelector("[data-bal-compare]") || {}).getAttribute && main.querySelector("[data-bal-compare]").getAttribute("href");
  ok(/^#\/compare\?ids=\d+,\d+,\d+$/.test(cmpHref || ""), `[DOM] 3종 비교 링크: ${cmpHref}`);
  ok(norm(main.textContent).includes("https://bookforai.github.io/#/balance?t=" + ans), "[DOM] 결과 링크 안내가 공식 주소가 아닙니다");
  ok(!norm(main.textContent).includes("동점로"), "[DOM] '동점로' 라는 어색한 문구가 남아 있습니다");
  if (want.tie) ok(norm(main.textContent).includes("성향과 동점이에요"), "[DOM] 동점 안내 문구가 없습니다");

  /* 결과 공유: 공유 패널에 결과 주소가 들어가야 함 */
  main.querySelector('[data-share-kind="balance"]').click();
  await tick();
  const shareBody = doc.getElementById("shareBody").innerHTML;
  ok(doc.getElementById("shareModal").hidden === false, "[DOM] 공유 패널이 열리지 않았습니다");
  ok(shareBody.includes("#/balance?t=" + ans), "[DOM] 공유 내용에 결과 주소 없음");
  ok(has("share_click"), "[DOM] 공유 클릭 이벤트(share_click) 없음");
  doc.querySelector("[data-share-close]").click();
  await tick();

  /* 다른 사람이 받은 결과 링크로 들어오기 */
  await go("#/balance?t=" + ans);
  ok(norm(main.querySelector("h1").textContent) === want.type.emoji + " " + want.type.name, "[DOM] 결과 링크로 다시 열기 실패");
  await go("#/balance");
  ok(!!main.querySelector("[data-bal]"), "[DOM] '다시 해 보기'가 첫 질문으로 돌아오지 않음");

  /* 절약 계산기: 체크 → 합계 → 대안 카드 */
  await go("#/saver");
  const rows = [...main.querySelectorAll("[data-sub]")];
  ok(rows.length === S.subs.length, `[DOM] 구독 체크 목록 ${rows.length}개 (${S.subs.length}개여야 함)`);
  ok(norm(main.querySelector("#saverSum").textContent).includes("0원"), "[DOM] 처음 합계가 0원이 아닙니다");
  const pick = ["chatgpt-plus", "suno-pro"];
  for (const k of pick) {
    const row = main.querySelector('[data-sub="' + k + '"]');
    row.click();
    await tick(6);
  }
  ok(has("saver_calculate"), "[DOM] 계산 이벤트(saver_calculate) 없음");
  const sum = S.summary(pick);
  const sumText = norm(main.querySelector("#saverSum").textContent);
  ok(sumText.includes(won(sum.krwMonthly)), `[DOM] 월 합계 표시 없음(${won(sum.krwMonthly)}): ${sumText.slice(0, 60)}`);
  ok(sumText.includes(won(sum.krwYearly)), "[DOM] 연 합계 표시 없음");
  ok(sumText.includes(won(sum.saveYearly)), "[DOM] 연간 절약액 표시 없음");
  ok(main.querySelector('[data-sub="chatgpt-plus"]').getAttribute("aria-pressed") === "true", "[DOM] 체크 표시(aria-pressed) 미반영");
  ok(main.querySelectorAll(".sub-row.on").length === 2, "[DOM] 체크한 줄 표시 오류");
  ok(w.location.hash === "#/saver?s=chatgpt-plus,suno-pro", `[DOM] 계산기 주소: ${w.location.hash}`);
  ok(main.querySelectorAll(".saver-alt").length === 2, `[DOM] 구독별 대안 묶음 ${main.querySelectorAll(".saver-alt").length}개`);
  ok(main.querySelectorAll(".saver-alt .pair-card").length === 4, "[DOM] 대안 카드가 4개가 아닙니다");
  const altCmp = main.querySelector('[data-saver-compare="chatgpt-plus"]').getAttribute("href");
  ok(/^#\/compare\?ids=\d+,\d+$/.test(altCmp), `[DOM] 대안 비교 링크: ${altCmp}`);
  const allCmp = main.querySelector('[data-saver-compare="all"]').getAttribute("href");
  ok(/^#\/compare\?ids=\d+,\d+,\d+$/.test(allCmp), `[DOM] 대안 전체 비교 링크: ${allCmp}`);

  /* 공유 → 결과 링크로 복원 */
  main.querySelector('[data-share-kind="saver"]').click();
  await tick();
  const saverShareBody = doc.getElementById("shareBody").innerHTML;
  ok(doc.getElementById("shareModal").hidden === false, "[DOM] 계산기 공유 패널이 열리지 않았습니다");
  ok(saverShareBody.includes("#/saver?s=chatgpt-plus,suno-pro"), "[DOM] 공유 내용에 체크한 구독 없음");
  doc.querySelector("#shareModal [data-share-close]").click();
  await tick();

  await go("#/saver");
  ok(main.querySelectorAll(".sub-row.on").length === 0 && norm(main.querySelector("#saverSum").textContent).includes("0원"), "[DOM] 체크 해제가 반영되지 않았습니다");
  await go("#/saver?s=claude-pro,midjourney");
  ok(main.querySelectorAll(".sub-row.on").length === 2, "[DOM] 공유 링크로 체크 상태 복원 실패");
  ok(norm(main.querySelector("#saverSum").textContent).includes(won(S.summary("claude-pro,midjourney").krwMonthly)), "[DOM] 복원 후 합계 오류");
  await go("#/saver?n=1");
  ok(main.querySelectorAll(".sub-row.on").length === 0, "[DOM] 잘못된 주소에서 체크가 남습니다");

  ok(errors.length === 0, `[DOM] 화면 동작 중 오류: ${errors.slice(0, 3).join(" / ")}`);
  w.close();
}

/* ---------- 결과 출력 ---------- */
const sample = B.result("ababab");
console.log("미리보기");
console.log("─".repeat(78));
console.log(`· 밸런스 게임: ${B.size}문항 / ${B.types.length}타입 — ababab → ${sample.type.emoji} ${sample.type.name}`);
console.log(`  어울리는 AI: ${sample.type.tools.join(", ")}`);
console.log(`· 절약 계산기: ${S.subs.length}개 구독, 환율 ${S.rate}원/달러`);
console.log(`  예) ChatGPT Plus + Midjourney Basic = 월 ${S.won(two.krwMonthly)} · 연 ${S.won(two.krwYearly)} → 바꾸면 연 ${S.won(two.saveYearly)} 절약`);
console.log("─".repeat(78));
console.log(`AI ${T.length}개 · 통과 ${pass} / 실패 ${fails.length}`);
if (fails.length) {
  console.log("\n실패 목록:");
  fails.forEach((f) => console.log(" ✗ " + f));
  process.exit(1);
}
console.log("모든 즐길거리 기능 테스트 통과 ✅");
