// 사용법: node scripts/test-search.mjs
// assets/search.js 의 부분어·음차·유의어·관련도 정렬을 라이브 데이터(data/data.js)로 검증합니다.
import { readFileSync } from "node:fs";

const root = new URL("../", import.meta.url);

function loadGlobal(file) {
  const win = {};
  globalThis.window = win;
  new Function("window", readFileSync(new URL(file, root), "utf8"))(win);
  return win;
}

const dataWin = loadGlobal("data/data.js");
const T = dataWin.AI_DATA.tools;
const searchWin = loadGlobal("assets/search.js");
globalThis.window = searchWin;
const S = searchWin.AI_SEARCH;

S.prepare(T);

const byId = new Map(T.map((t) => [t.id, t]));

function results(q) {
  const r = S.scoreMap(T, q);
  if (!r) return [];
  return Object.keys(r.map)
    .map(Number)
    .sort((a, b) => (r.map[b].matched - r.map[a].matched) || (r.map[b].score - r.map[a].score) || (a - b))
    .map((id) => ({ tool: byId.get(id), score: r.map[id].score, matched: r.map[id].matched }));
}

let pass = 0;
const fails = [];

function check(q, name, fn) {
  const list = results(q);
  let ok = false;
  let detail = "";
  try {
    const out = fn(list);
    ok = out === true || (out && out.ok);
    if (out && typeof out === "object" && out.why) detail = out.why;
  } catch (e) {
    detail = e.message;
  }
  if (ok) pass++;
  else fails.push(`[${name}] ${JSON.stringify(q)} → ${detail || "조건 불충족"} :: ` + list.slice(0, 5).map((x) => x.tool.name).join(", "));
  return list;
}

const names = (list, n) => list.slice(0, n).map((x) => x.tool.name);
const has = (list, n, name) => names(list, n).includes(name);

function top(list, n, pred) {
  const s = list.slice(0, n);
  const bad = s.filter((x) => !pred(x.tool));
  return bad.length ? { ok: false, why: `${bad.map((x) => x.tool.name).join(", ")} 가 조건 밖` } : { ok: true };
}

/* ---------- 1. 별칭·음차 ---------- */
check("지피티", "음차-지피티", (l) => l[0] && l[0].tool.name === "ChatGPT");
check("챗지피티", "음차-챗지피티", (l) => l[0] && l[0].tool.name === "ChatGPT");
check("챗gpt", "음차-챗gpt", (l) => l[0] && l[0].tool.name === "ChatGPT");
check("클로드", "음차-클로드", (l) => l[0] && l[0].tool.name === "Claude");
check("제미나이", "음차-제미나이", (l) => l[0] && l[0].tool.name === "Gemini");
check("제미니", "음차-제미니", (l) => l[0] && l[0].tool.name === "Gemini");
check("나노바나나", "음차-나노바나나", (l) => l[0] && l[0].tool.name === "Gemini 이미지(Nano Banana)");
check("미드저니", "음차-미드저니", (l) => l[0] && l[0].tool.name === "Midjourney");
check("퍼플렉시티", "음차-퍼플렉시티", (l) => l[0] && l[0].tool.name === "Perplexity");
check("딥시크", "음차-딥시크", (l) => l[0] && l[0].tool.name === "DeepSeek");
check("커서", "음차-커서", (l) => l[0] && l[0].tool.name === "Cursor");
check("수노", "음차-수노", (l) => l[0] && l[0].tool.name === "Suno");
check("캔바", "음차-캔바", (l) => l[0] && l[0].tool.name === "Canva");
check("노션", "음차-노션", (l) => l[0] && l[0].tool.name === "Notion AI");
check("피클", "음차-피클", (l) => l[0] && l[0].tool.name === "피클(Pickle)");
check("노라", "음차-노라", (l) => l[0] && l[0].tool.name === "노라(Nora)");
check("nora", "음차-nora", (l) => l[0] && l[0].tool.name === "노라(Nora)");
check("헬로노라", "음차-헬로노라", (l) => l[0] && l[0].tool.name === "노라(Nora)");
check("hellonora", "음차-hellonora", (l) => l[0] && l[0].tool.name === "노라(Nora)");
check("그록", "음차-그록", (l) => l[0] && l[0].tool.name === "Grok");
check("코파일럿", "음차-코파일럿", (l) => has(l, 3, "Microsoft Copilot") && has(l, 3, "GitHub Copilot"));
check("캡컷", "음차-캡컷", (l) => l[0] && l[0].tool.name === "CapCut");

/* ---------- 2. 부분 단어 ---------- */
check("지피", "부분어-지피", (l) => l[0] && l[0].tool.name === "ChatGPT");
check("chatg", "부분어-chatg", (l) => l[0] && l[0].tool.name === "ChatGPT");
check("photoroom", "부분어-photoroom", (l) => l[0] && l[0].tool.name === "Photoroom");
check("CHATGPT", "부분어-대문자", (l) => l[0] && l[0].tool.name === "ChatGPT");
check("챗 지피티", "부분어-띄어쓰기", (l) => l[0] && l[0].tool.name === "ChatGPT");
check("  미드저니  ", "부분어-앞뒤공백", (l) => l[0] && l[0].tool.name === "Midjourney");
check("노트북 엘엠", "부분어-노트북LM", (l) => has(l, 2, "NotebookLM"));

/* ---------- 3. 유의어 ---------- */
check("누끼", "유의어-누끼", (l) => has(l, 2, "Photoroom") && has(l, 3, "Canva"));
check("배경제거", "유의어-배경제거", (l) => has(l, 3, "Photoroom"));
check("피피티", "유의어-피피티", (l) => has(l, 3, "Gamma"));
check("ppt", "유의어-ppt", (l) => has(l, 3, "Gamma"));
check("파워포인트", "유의어-파워포인트", (l) => has(l, 3, "Gamma"));
check("쇼츠", "유의어-쇼츠", (l) => has(l, 3, "OpusClip") || has(l, 3, "CapCut"));
check("릴스", "유의어-릴스", (l) => has(l, 3, "CapCut") || has(l, 3, "OpusClip") || has(l, 3, "ClipStyles"));
check("자막", "유의어-자막", (l) => has(l, 3, "CapCut") || has(l, 3, "Vrew"));
check("회의 받아쓰기", "유의어-회의 받아쓰기", (l) => has(l, 8, "클로바노트") && has(l, 8, "다글로"));
check("녹취", "유의어-녹취", (l) => has(l, 6, "클로바노트") || has(l, 6, "다글로"));
check("엑셀", "유의어-엑셀", (l) => has(l, 3, "Julius AI"));
check("스프레드시트", "유의어-스프레드시트", (l) => has(l, 4, "Rows") || has(l, 4, "Julius AI"));
check("그림", "유의어-그림", (l) => top(l, 3, (t) => t.cat === "이미지 생성·편집").ok);
check("자소서", "유의어-자소서", (l) => l.length > 0 && top(l, 3, (t) => t.cat === "글쓰기·번역").ok);
check("영어 회화", "유의어-영어 회화", (l) => has(l, 5, "스픽(Speak)") || has(l, 5, "Duolingo"));
check("언어공부", "유의어-언어공부", (l) => has(l, 2, "노라(Nora)"));
check("일본어 회화", "유의어-일본어 회화", (l) => has(l, 3, "노라(Nora)"));
check("논문", "유의어-논문", (l) => l.length > 0 && top(l, 3, (t) => t.cat === "AI 검색·리서치").ok);
check("숙소 예약", "유의어-숙소 예약", (l) => top(l, 3, (t) => t.cat === "예약·예매" || t.cat === "여행·여가").ok);
check("여행계획", "유의어-여행계획", (l) => l.length > 0 && top(l, 5, (t) => t.cat === "여행·여가").ok);
check("코스추천", "유의어-코스추천", (l) => l.length > 0 && top(l, 5, (t) => t.cat === "여행·여가").ok);
check("국내여행", "유의어-국내여행", (l) => has(l, 3, "AI콕콕 플래너"));
check("여가", "유의어-여가", (l) => l.length > 0 && top(l, 5, (t) => t.cat === "여행·여가").ok);
check("가이드긱", "음차-가이드긱", (l) => l[0] && l[0].tool.name === "가이드긱(GuideGeek)");
check("guidegeek", "음차-guidegeek", (l) => l[0] && l[0].tool.name === "가이드긱(GuideGeek)");
check("원더플랜", "음차-원더플랜", (l) => l[0] && l[0].tool.name === "원더플랜(Wonderplan)");
check("원더로그", "음차-원더로그", (l) => l[0] && l[0].tool.name === "원더로그(Wanderlog)");
check("로밍어라운드", "음차-로밍어라운드", (l) => l[0] && l[0].tool.name === "로밍어라운드(Roam Around)");
check("콕콕", "음차-콕콕", (l) => l[0] && l[0].tool.name === "AI콕콕 플래너");
check("맛집", "유의어-맛집", (l) => l.length > 0 && has(l, 5, "마인드트립(Mindtrip)"));
check("작곡", "유의어-작곡", (l) => has(l, 3, "Suno") || has(l, 3, "Udio"));
check("더빙", "유의어-더빙", (l) => l[0] && l[0].tool.name === "CLOVA Dubbing" && top(l, 3, (t) => t.cat === "음성·음악" || t.cat === "영상 생성·편집").ok);
check("tts", "유의어-tts", (l) => l.length > 0 && top(l, 3, (t) => t.cat === "음성·음악").ok);
check("코딩", "유의어-코딩", (l) => l.length > 0 && top(l, 3, (t) => t.cat === "코딩·개발").ok);
check("웹사이트 만들기", "유의어-웹사이트 만들기", (l) => has(l, 2, "Lovable") || has(l, 2, "Bolt"));
check("자동화", "유의어-자동화", (l) => l.length > 0 && has(l, 6, "Zapier")); // 자동화·워크플로 분류와 AI 에이전트 분리 뒤에도 상위 6위 안으로 확인
check("로고", "유의어-로고", (l) => has(l, 4, "Looka") || has(l, 4, "Recraft") || has(l, 4, "Canva"));

/* ---------- 4. 조건 성격의 말 ---------- */
check("공짜 그림", "조건-공짜 그림", (l) => l.length > 0 && top(l, l.length, (t) => t.price !== "유료").ok);
check("무료 이미지", "조건-무료 이미지", (l) => l.length > 0 && top(l, l.length, (t) => t.price !== "유료").ok);
check("무료", "조건-무료", (l) => l.length === T.filter((t) => t.price !== "유료").length);
check("한글 회의록", "조건-한글 회의록", (l) => l.length > 0 && top(l, 5, (t) => t.ko !== "X").ok);
check("입문 코딩", "조건-입문 코딩", (l) => l.length > 0 && top(l, 3, (t) => t.level === "입문").ok);
check("국내 AI", "조건-국내", (l) => l.length > 0 && top(l, 3, (t) => t.region === "국내").ok);

/* ---------- 5. 결과 없음·빈 검색어 ---------- */
check("강아지 산책", "없음-결과0", (l) => l.length === 0);
check("", "빈-빈문자", (l) => l.length === 0);
check("   ", "빈-공백", (l) => l.length === 0);
check("!!!", "빈-기호", (l) => l.length === 0);
check("챗지피티 누끼 피피티 회의록 자소서 쇼츠 엑셀 번역 논문", "없음-긴 검색어", () => ({ ok: true }));

/* ---------- 6. 인기 키워드·별칭 무결성 ---------- */
S.popular.forEach((k) => check(k, "인기키워드", (l) => l.length > 0));

const issues = S.aliasIssues(T);
if (issues.length) fails.push("[별칭] 데이터에 없는 서비스명: " + issues.join(", "));
else pass++;

/* ---------- 7. 속도 ---------- */
const t0 = performance.now();
for (let i = 0; i < 200; i++) S.scoreMap(T, "챗지피티 누끼 피피티 회의록");
const ms = (performance.now() - t0) / 200;

/* ---------- 결과 출력 ---------- */
const REPRESENT = ["지피티", "누끼", "피피티", "쇼츠", "공짜 그림", "자소서", "회의 받아쓰기", "엑셀", "무료 이미지", "강아지 산책"];
console.log("대표 검색어 결과 (상위 5개)");
console.log("─".repeat(78));
for (const q of REPRESENT) {
  const r = S.scoreMap(T, q);
  const list = results(q);
  console.log(`· ${q}  → ${list.length}건${r && r.relaxed ? " (일부 일치 완화)" : ""}`);
  list.slice(0, 5).forEach((x, i) => console.log(`   ${i + 1}. ${x.tool.name} (${x.tool.cat}, ${x.tool.price}) ${x.score}점`));
}
console.log("─".repeat(78));
console.log(`검색 1회 평균 ${ms.toFixed(2)}ms · 전체 ${T.length}개 · 통과 ${pass} / 실패 ${fails.length}`);
if (fails.length) {
  console.log("\n실패 목록:");
  fails.forEach((f) => console.log(" ✗ " + f));
  process.exit(1);
}
console.log("모든 검색 테스트 통과 ✅");
