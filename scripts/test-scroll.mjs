// 사용법: node scripts/test-scroll.mjs
// 화면 전환·결과 표시 뒤에 "보던 위치"가 아니라 "새로 그린 화면(결과)의 위쪽"에
// 서는지 점검합니다. 사이트 맨 아래(FAQ·footer)로 튀는 문제의 재발 방지용입니다.
//  - 정적 점검: 공통 스크롤 도우미, 라우터·결과 화면·설명 모달의 모든 이동 경로
//  - DOM 점검(jsdom 이 있는 환경): 실제로 눌러 보며 이동 요청을 기록해 확인
import { readFileSync, existsSync } from "node:fs";
import { pathToFileURL } from "node:url";
import path from "node:path";

const root = new URL("../", import.meta.url);
const read = (f) => readFileSync(new URL(f, root), "utf8");
const html = read("index.html");
const app = read("assets/app.js");
const css = read("assets/styles.css");
const sw = read("sw.js");

let pass = 0;
const fails = [];
function ok(cond, msg) {
  if (cond) pass++;
  else fails.push(msg);
}

/* 함수 본문 추출(중괄호 짝 맞추기) */
function body(name) {
  const i = app.indexOf("function " + name + "(");
  if (i < 0) return "";
  const start = app.indexOf("{", i);
  if (start < 0) return "";
  let depth = 0;
  for (let k = start; k < app.length; k++) {
    const c = app[k];
    if (c === "{") depth++;
    else if (c === "}") {
      depth--;
      if (!depth) return app.slice(start, k + 1);
    }
  }
  return app.slice(start);
}
const count = (s, re) => (s.match(re) || []).length;

/* ---------- 1. 공통 스크롤 도우미 ---------- */
ok(/function scrollInstant\(top\)/.test(app), "[도우미] scrollInstant 없음");
ok(/function scrollToEl\(el, extra\)/.test(app), "[도우미] scrollToEl 없음");
ok(/function scrollSmoothToEl\(el, extra\)/.test(app), "[도우미] scrollSmoothToEl 없음");
const si = body("scrollInstant");
ok(/style\.scrollBehavior = "auto"/.test(si), "[도우미] CSS smooth 를 끄고 즉시 이동하지 않음");
ok(/raf\(keep\)/.test(si) && /setTimeout\(keep, 120\)/.test(si), "[도우미] 이동 뒤 위치 재확인 없음");
ok(/\["wheel", "touchstart", "keydown", "mousedown"\]/.test(app), "[도우미] 사용자 스크롤 감지 없음");
ok(/scroll-padding-top:72px/.test(css), "[CSS] html scroll-padding-top(붙박이 머리말 보정) 없음");
ok(/html\{scroll-behavior:smooth/.test(css), "[CSS] scroll-behavior:smooth 가 사라졌습니다");

/* ---------- 2. 원시 스크롤 호출이 도우미 밖에 없는지 ---------- */
const appCode = app.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
ok(count(appCode, /window\.scrollTo\(/g) === 2, `[원시 호출] window.scrollTo ${count(appCode, /window\.scrollTo\(/g)}곳 (도우미 안 2곳이어야 함)`);
ok(count(appCode, /\.scrollIntoView\(/g) === 0, `[원시 호출] scrollIntoView ${count(appCode, /\.scrollIntoView\(/g)}곳`);
ok(/box\.scrollTop = 0/.test(app), "[모달] 상세 모달 본문 스크롤 초기화가 사라졌습니다");

/* ---------- 3. 라우터 ---------- */
const routeBody = body("route");
ok(!/if \(!\/\^\(tools\|saved\|finder\)\//.test(app), "[라우터] 쿼리(?...)가 있으면 스크롤을 건너뛰는 옛 분기 남음");
ok(/scrollInstant\(0\)/.test(routeBody), "[라우터] 화면 전환 뒤 위쪽으로 이동 없음");
ok(/page\.indexOf\("tool\/"\) !== 0/.test(routeBody), "[라우터] 상세 모달에서 뒤쪽 페이지를 움직임");
ok(/page === "finder" && params\.task/.test(routeBody) && /scrollToEl\(anchor\)/.test(routeBody), "[라우터] 추천 결과 위치로 이동 없음");

/* ---------- 4. 결과·질문 화면 ---------- */
ok(/scrollInstant\(0\)/.test(body("drawQuizResult")), "[조합 테스트] 결과 화면 위쪽 이동 없음");
ok(/scrollInstant\(0\)/.test(body("drawBalanceResult")), "[밸런스 게임] 결과 화면 위쪽 이동 없음");
ok(/scrollInstant\(0\)/.test(body("drawMbtiResult")), "[MBTI] 결과 화면 위쪽 이동 없음");
const viewQuiz = body("viewQuiz");
ok(/scrollInstant\(0\)/.test(viewQuiz), "[조합 테스트] 다음 질문으로 갈 때 이동 없음");
ok(/scrollInstant\(0\)/.test(body("viewBalance")), "[밸런스 게임] 다음 질문으로 갈 때 이동 없음");
const mbtiQuiz = body("startMbtiQuiz");
ok(/scrollInstant\(0\)/.test(mbtiQuiz), "[MBTI] 다음 질문으로 갈 때 이동 없음");

/* ---------- 5. 추천·가이드·모달 ---------- */
ok(/scrollSmoothToEl\(document\.getElementById\("result"\)\)/.test(app), "[추천받기] 결과로 부드럽게 이동 없음");
ok(/scrollInstant\(y\)/.test(app), "[추천받기] 조건 선택 때 보던 위치 유지 없음");
ok(count(app, /focus\(\{ preventScroll: true \}\)/g) >= 2, "[모달] 포커스 때문에 페이지가 따라 스크롤될 수 있음");
const jumpBlock = app.slice(app.indexOf('var jump = e.target.closest("[data-jump]")'), app.indexOf('if (e.target.closest("[data-close]"))'));
ok(/e\.preventDefault\(\)/.test(jumpBlock) && /scrollSmoothToEl\(jumpTo\)/.test(jumpBlock), "[가이드] 목차 이동이 해시 대신 직접 스크롤이 아님");

/* ---------- 6. 캐시·자산 버전 일관성 ---------- */
const vers = [...html.matchAll(/\?v=(\d+)/g)].map((m) => m[1]);
ok(vers.length >= 6, `[버전] 자산 버전 표기 ${vers.length}곳`);
ok(new Set(vers).size === 1, `[버전] index.html 자산 버전 불일치: ${[...new Set(vers)].join(",")}`);
const swVer = (sw.match(/VERSION = "aiwiki-v(\d+)"/) || [])[1];
ok(!!swVer && swVer === vers[0], `[버전] sw.js 캐시(aiwiki-v${swVer})와 자산(?v=${vers[0]}) 불일치`);

/* ---------- 7. DOM 동작 (jsdom 이 있으면) ---------- */
async function findJsdom() {
  const list = [
    path.join(process.cwd(), "node_modules", "jsdom", "lib", "api.js"),
    "/workspace/.tools/node_modules/jsdom/lib/api.js"
  ];
  for (const p of (process.env.NODE_PATH || "").split(path.delimiter).filter(Boolean)) list.push(path.join(p, "jsdom", "lib", "api.js"));
  for (const p of list) {
    if (!existsSync(p)) continue;
    try {
      const mod = await import(pathToFileURL(p).href);
      if (mod.JSDOM) return mod.JSDOM;
      if (mod.default && mod.default.JSDOM) return mod.default.JSDOM;
    } catch (e) { /* 다음 후보 */ }
  }
  return null;
}

const JSDOM = await findJsdom();
const tick = (n = 12) => new Promise((r) => setTimeout(r, n));
const norm = (s) => String(s || "").replace(/\s+/g, " ");

if (!JSDOM) {
  console.log("· jsdom 이 없어 화면 동작 테스트는 건너뜁니다 (npm i -D jsdom 후 다시 실행).");
} else {
  const dom = new JSDOM(html, { url: "https://bookforai.github.io/", pretendToBeVisual: true, runScripts: "outside-only" });
  const w = dom.window;
  const doc = w.document;
  const errors = [];
  const moves = []; /* {kind:"y"|"obj"|"into", top, at:호출 시점의 화면 제목} */
  const where = () => norm((doc.querySelector("main h1") || doc.querySelector("main h2") || {}).textContent || "");
  w.Element.prototype.scrollIntoView = function () { moves.push({ kind: "into", top: 0, at: where() }); };
  w.scrollTo = function (a, b) {
    if (a && typeof a === "object") moves.push({ kind: "obj", top: a.top, behavior: a.behavior, at: where() });
    else moves.push({ kind: "y", top: b, at: where() });
  };
  w.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {} });
  w.addEventListener("error", (e) => errors.push(e.message));
  w.gtag = () => {};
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
  const lastTop = () => (moves.length ? moves[moves.length - 1].top : null);
  const reset = () => { moves.length = 0; };

  ok(errors.length === 0, `[DOM] 스크립트 실행 오류: ${errors.slice(0, 3).join(" / ")}`);

  /* 목록·탭 전환: 쿼리가 붙은 주소도 위쪽에서 시작해야 합니다 */
  for (const h of ["#/tools", "#/tools?cat=" + encodeURIComponent("대화형 AI"), "#/saved", "#/guide", "#/sets", "#/news", "#/compare"]) {
    reset();
    await go(h);
    ok(lastTop() === 0, `[DOM] ${h} 전환 뒤 위쪽(0)으로 이동하지 않음 (요청: ${JSON.stringify(moves.slice(-1))})`);
  }

  /* 비교표: 링크로 열어도, 담은 뒤 열어도 위쪽 */
  reset();
  await go("#/compare?ids=1,2");
  ok(!!main.querySelector(".cmp-table"), "[DOM] 비교표가 그려지지 않았습니다");
  ok(lastTop() === 0, `[DOM] 비교표 위쪽 이동 없음 (${JSON.stringify(moves.slice(-1))})`);
  const preset = main.querySelector(".presets a.preset");
  ok(!!preset, "[DOM] 인기 비교 조합 링크 없음");
  if (preset) {
    reset();
    preset.click();
    await tick(20);
    ok(lastTop() === 0, `[DOM] 인기 조합 전환 뒤 위쪽 이동 없음 (${JSON.stringify(moves.slice(-1))})`);
  }

  /* 조합 테스트: 4문항 → 결과. 질문이 바뀔 때도, 결과가 나올 때도 위쪽 */
  await go("#/quiz");
  ok(/질문 1 \/ 4/.test(norm(main.textContent)), "[DOM] 조합 테스트 1번째 질문 없음");
  let stepTops = [];
  for (let step = 0; step < 4; step++) {
    const opts = [...main.querySelectorAll("[data-q]")];
    if (!opts.length) break;
    reset();
    opts[0].click();
    await tick(20);
    stepTops.push(lastTop());
  }
  ok(stepTops.length === 4, `[DOM] 조합 테스트 진행 ${stepTops.length}/4`);
  ok(stepTops.every((t) => t === 0), `[DOM] 조합 테스트 단계 이동 위치: ${stepTops}`);
  ok(/나의 AI 3종 세트/.test(norm(main.textContent)), "[DOM] 조합 테스트 결과 화면 없음");
  reset();
  const again = main.querySelector("#qAgain");
  if (again) {
    again.click();
    await tick(20);
    ok(lastTop() === 0, "[DOM] '다시 테스트' 뒤 위쪽 이동 없음");
  }

  /* 밸런스 게임: 6문항 → 결과 */
  await go("#/balance");
  const bTops = [];
  for (let step = 0; step < 6; step++) {
    const opts = [...main.querySelectorAll("[data-bal]")];
    if (!opts.length) break;
    reset();
    opts[0].click();
    await tick(20);
    bTops.push(lastTop());
  }
  ok(bTops.length === 6 && bTops.every((t) => t === 0), `[DOM] 밸런스 게임 이동 위치: ${bTops}`);

  /* MBTI: 15문항(150ms 전환 대기) → 결과 */
  await go("#/mbti");
  const mTops = [];
  for (let step = 0; step < 15; step++) {
    const opts = [...main.querySelectorAll("[data-mbti-opt]")];
    if (!opts.length) break;
    reset();
    opts[0].click();
    await tick(190);
    mTops.push(lastTop());
  }
  ok(mTops.length === 15, `[DOM] MBTI 진행 ${mTops.length}/15`);
  ok(mTops.every((t) => t === 0), `[DOM] MBTI 단계 이동 위치: ${mTops}`);
  ok(/나에게 딱 맞는 AI 3종/.test(norm(main.textContent)), "[DOM] MBTI 결과 화면 없음");

  /* 가이드 목차: 해시를 바꾸지 않고 섹션으로 이동 */
  await go("#/guide");
  const chip = main.querySelector("[data-jump]");
  ok(!!chip, "[DOM] 가이드 목차 칩 없음");
  if (chip) {
    const hashBefore = w.location.hash;
    reset();
    chip.click();
    await tick(20);
    ok(w.location.hash === hashBefore, `[DOM] 목차 이동이 해시를 바꿈: ${w.location.hash}`);
    ok(moves.some((m) => m.kind === "obj"), `[DOM] 목차 섹션으로 이동 요청 없음: ${JSON.stringify(moves)}`);
  }

  /* 추천받기: 조건을 골라도 보던 위치 유지, 결과는 결과 위치로 */
  await go("#/finder");
  const taskBtn = main.querySelector("[data-task]");
  ok(!!taskBtn, "[DOM] 추천받기 과제 버튼 없음");
  if (taskBtn) {
    reset();
    taskBtn.click();
    await tick(20);
    const obj = moves.filter((m) => m.kind === "obj");
    ok(obj.length === 1 && obj[0].behavior === "smooth", `[DOM] 추천 결과로 이동: ${JSON.stringify(moves)}`);
    ok(!!main.querySelector("#result"), "[DOM] 추천 결과 상자 없음");
  }

  /* 상세 모달: 열고 닫아도 뒤쪽 페이지 위치를 건드리지 않습니다 */
  await go("#/tools");
  const card = main.querySelector("[data-tool]");
  ok(!!card, "[DOM] 상세를 열 카드 없음");
  if (card) {
    reset();
    card.click();
    await tick(20);
    ok(doc.getElementById("modal").hidden === false, "[DOM] 상세 모달이 열리지 않았습니다");
    ok(moves.length === 0, `[DOM] 모달을 열 때 페이지가 움직였습니다: ${JSON.stringify(moves)}`);
    reset();
    doc.querySelector("#modal [data-close]").click();
    await tick(20);
    ok(doc.getElementById("modal").hidden === true, "[DOM] 상세 모달이 닫히지 않았습니다");
    ok(moves.length === 0, `[DOM] 모달을 닫을 때 페이지가 움직였습니다: ${JSON.stringify(moves)}`);
  }

  /* 같이나란히 비교: 담기 → 비교하기 */
  const clearBtn = doc.querySelector("#cmpBar [data-cmp-clear]");
  if (clearBtn) {
    clearBtn.click();
    await tick(10);
  }
  await go("#/tools?cat=" + encodeURIComponent("대화형 AI"));
  const cmpBtns = [...main.querySelectorAll("[data-cmp]")].filter((b) => b.getAttribute("aria-pressed") !== "true").slice(0, 2);
  ok(cmpBtns.length === 2, `[DOM] 비교 담기 버튼 ${cmpBtns.length}개`);
  for (const b of cmpBtns) {
    b.click();
    await tick(10);
  }
  const bar = doc.getElementById("cmpBar");
  ok(bar.hidden === false, "[DOM] 하단 비교 바가 나타나지 않았습니다");
  const goCmp = bar.querySelector("[data-cmp-go]");
  ok(!!goCmp, "[DOM] 비교하기 버튼 없음");
  if (goCmp) {
    reset();
    goCmp.click();
    await tick(30);
    ok(/#\/compare\?ids=/.test(w.location.hash), `[DOM] 비교 주소: ${w.location.hash}`);
    ok(lastTop() === 0, `[DOM] 비교하기 뒤 위쪽 이동 없음 (${JSON.stringify(moves.slice(-1))})`);
    ok(!!main.querySelector(".cmp-table"), "[DOM] 비교표가 그려지지 않았습니다");
  }
}

/* ---------- 결과 ---------- */
console.log("화면 이동·스크롤 점검");
console.log("─".repeat(72));
if (fails.length) {
  fails.forEach((f) => console.log("✗ " + f));
  console.log(`\n통과 ${pass} / 실패 ${fails.length}`);
  process.exit(1);
}
console.log(`통과 ${pass} / 실패 0`);
console.log("모든 화면 이동 테스트 통과 ✅");
