// 사용법: node scripts/test-engage.mjs
// assets/engage.js(첫 질문 3개·짝꿍 AI·대체 AI·찜 저장소·칼럼 비교표·다음 글)를
// 라이브 데이터(data/data.js)와 실제 index.html·sw.js 연결 상태로 검증합니다.
import { readFileSync } from "node:fs";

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
const N = D.news;
const E = loadGlobal("assets/engage.js").AI_ENGAGE;

const byId = new Map(T.map((t) => [t.id, t]));
const norm = (s) => String(s || "").toLowerCase().replace(/\s+/g, "");
const nameMap = new Map();
for (const t of T) {
  nameMap.set(norm(t.name), t);
  const m = t.name.match(/^(.*?)\s*\((.*)\)\s*$/);
  if (m) {
    if (!nameMap.has(norm(m[1]))) nameMap.set(norm(m[1]), t);
    if (!nameMap.has(norm(m[2]))) nameMap.set(norm(m[2]), t);
  }
}
const resolve = (n) => nameMap.get(norm(n)) || null;

let pass = 0;
const fails = [];
const ok = (cond, msg) => (cond ? pass++ : fails.push(msg));

/* ---------- 1. 첫 질문 3개 ---------- */
for (const t of T) {
  const list = E.prompts(t);
  if (!Array.isArray(list) || list.length !== 3) {
    fails.push(`[질문 개수] ${t.name} → ${list && list.length}`);
    continue;
  }
  list.forEach((q, i) => {
    if (typeof q !== "string" || q.trim().length < 12) fails.push(`[질문 짧음] ${t.name} #${i + 1}: ${q}`);
    if (/\{[a-z]+\}/i.test(q)) fails.push(`[치환 안 됨] ${t.name} #${i + 1}: ${q}`);
    if (q.length > 160) fails.push(`[질문 김] ${t.name} #${i + 1} (${q.length}자)`);
  });
  if (new Set(list).size !== 3) fails.push(`[질문 중복] ${t.name}`);
}
ok(T.length > 100, "도구 데이터가 비었습니다");

// 분류별 다양성: 같은 분류 안에서 질문 조합이 하나로 고정되지 않아야 함
const catSets = {};
for (const t of T) {
  if (E.TOOL_PROMPTS[t.name]) continue;
  (catSets[t.cat] = catSets[t.cat] || new Set()).add(E.prompts(t).join("|"));
}
for (const [cat, set] of Object.entries(catSets)) {
  ok(set.size > 1, `[다양성] ${cat} 분류의 질문 조합이 모두 같습니다`);
}

// 분류 템플릿·짝꿍 표가 데이터의 모든 분류를 덮는지
const cats = [...new Set(T.map((t) => t.cat))];
for (const c of cats) {
  ok(Array.isArray(E.CAT_PROMPTS[c]) && E.CAT_PROMPTS[c].length >= 3, `[분류 질문 없음] ${c}`);
  ok(Array.isArray(E.NEXT[c]) && E.NEXT[c].length >= 2, `[짝꿍 표 없음] ${c}`);
}
// 서비스별 맞춤 질문이 실제 데이터 이름과 맞는지
for (const name of Object.keys(E.TOOL_PROMPTS)) {
  const t = T.find((x) => x.name === name);
  ok(!!t, `[맞춤 질문 대상 없음] ${name}`);
  if (t) ok(E.prompts(t).length === 3 && E.prompts(t).join("|") !== (E.CAT_PROMPTS[t.cat] || []).slice(0, 3).join("|"), `[맞춤 질문 미적용] ${name}`);
}

/* ---------- 2. 짝꿍 AI ---------- */
for (const t of T) {
  const ps = E.partners(t, T);
  if (ps.length < 2 || ps.length > 3) fails.push(`[짝꿍 개수] ${t.name} → ${ps.length}`);
  const seen = new Set();
  const allowed = new Set((E.NEXT[t.cat] || []).map((x) => x.cat));
  for (const p of ps) {
    const tool = byId.get(p.tool.id);
    if (!tool) { fails.push(`[짝꿍 id] ${t.name} → ${p.tool.id}`); continue; }
    if (tool.cat === t.cat) fails.push(`[짝꿍 같은 분류] ${t.name} → ${tool.name}`);
    if (!allowed.has(tool.cat)) fails.push(`[짝꿍 다른 분류] ${t.name} → ${tool.cat}`);
    if (seen.has(tool.id)) fails.push(`[짝꿍 중복] ${t.name} → ${tool.name}`);
    seen.add(tool.id);
    if (!p.why || p.why.length < 6) fails.push(`[짝꿍 이유 없음] ${t.name} → ${tool.name}`);
  }
}

/* ---------- 3. 비슷한 무료·대체 AI ---------- */
for (const t of T) {
  const partners = E.partners(t, T);
  const as = E.alternatives(t, T, partners.map((p) => p.tool.id));
  if (as.length < 2 || as.length > 3) fails.push(`[대체 개수] ${t.name} → ${as.length}`);
  const seen = new Set();
  const sameCat = T.filter((x) => x.cat === t.cat).length;
  for (const a of as) {
    const tool = byId.get(a.tool.id);
    if (!tool) { fails.push(`[대체 id] ${t.name} → ${a.tool.id}`); continue; }
    if (a.near) {
      // 같은 분류 후보가 모자란 경우(2개짜리 분류)만 다른 분류로 채움
      if (sameCat >= 3) fails.push(`[대체 다른 분류] ${t.name} → ${tool.name}`);
      if (tool.cat === t.cat) fails.push(`[대체 near 표시 오류] ${t.name} → ${tool.name}`);
    } else if (tool.cat !== t.cat) {
      fails.push(`[대체 다른 분류] ${t.name} → ${tool.name}`);
    }
    if (tool.id === t.id) fails.push(`[대체 자기 자신] ${t.name}`);
    if (seen.has(tool.id)) fails.push(`[대체 중복] ${t.name} → ${tool.name}`);
    seen.add(tool.id);
    if (!a.why) fails.push(`[대체 이유 없음] ${t.name} → ${tool.name}`);
  }
}
// 짝꿍과 대체가 서로 겹치지 않는지 (한 화면에 같은 카드 두 번 금지)
for (const t of T) {
  const ids = new Set(E.partners(t, T).map((p) => p.tool.id));
  const dup = E.alternatives(t, T, [...ids]).filter((a) => ids.has(a.tool.id));
  ok(dup.length === 0, `[카드 중복] ${t.name} → ${dup.map((d) => d.tool.name).join(", ")}`);
}

/* ---------- 4. 칼럼 비교표 ---------- */
for (const a of N) {
  const ids = E.articleCompare(a.tools, resolve, 3);
  if (ids.length < 2) fails.push(`[비교 id 부족] ${a.id} → ${ids.length} (${a.tools.join(", ")})`);
  if (ids.length > 3) fails.push(`[비교 id 과다] ${a.id}`);
  if (new Set(ids).size !== ids.length) fails.push(`[비교 id 중복] ${a.id}`);
  for (const id of ids) {
    if (!byId.has(id)) fails.push(`[비교 id 무효] ${a.id} → ${id}`);
  }
  const link = "#/compare?ids=" + ids.join(",");
  ok(/^#\/compare\?ids=\d+(,\d+){1,2}$/.test(link), `[비교 링크 형식] ${a.id} → ${link}`);
  const unresolved = (a.tools || []).filter((n) => !resolve(n));
  if (unresolved.length) fails.push(`[칼럼 도구명 미매칭] ${a.id} → ${unresolved.join(", ")}`);

  /* ---------- 5. 다음 읽을 글 ---------- */
  const next = E.nextArticles(N, a, 2);
  if (next.length < Math.min(2, N.length - 1)) fails.push(`[다음 글 부족] ${a.id} → ${next.length}`);
  if (next.some((x) => x.id === a.id)) fails.push(`[다음 글에 자기 자신] ${a.id}`);
  if (new Set(next.map((x) => x.id)).size !== next.length) fails.push(`[다음 글 중복] ${a.id}`);
  for (const x of next) {
    if (!x.title || !x.summary) fails.push(`[다음 글 정보 없음] ${a.id} → ${x.id}`);
  }
}

/* ---------- 6. 찜하기 저장소 (localStorage 모의) ---------- */
function fakeStorage(initial) {
  const box = new Map(initial ? Object.entries(initial) : []);
  return {
    getItem: (k) => (box.has(k) ? box.get(k) : null),
    setItem: (k, v) => box.set(k, String(v)),
    _dump: () => Object.fromEntries(box),
  };
}

const st = fakeStorage();
const S = E.saved(st);
ok(S.count() === 0, "[찜] 처음 개수가 0이 아닙니다");
ok(S.has(5) === false, "[찜] 없는 항목이 찜으로 나옵니다");
ok(S.toggle(5) === true, "[찜] 토글 켜짐 반환 실패");
ok(S.has(5) && S.count() === 1, "[찜] 저장 실패");
ok(JSON.parse(st._dump()["aiwiki:saved"]).includes(5), "[찜] localStorage에 기록되지 않음");
const S2 = E.saved(st); // 같은 저장소로 다시 열기 = 새로고침
ok(S2.has(5) && S2.count() === 1, "[찜] 새로고침 후 유지 실패");
ok(S2.toggle(5) === false && S2.count() === 0 && !E.saved(st).has(5), "[찜] 해제 실패");
S2.toggle(3); S2.toggle(7); S2.toggle(3);
ok(S2.list().join(",") === "7", "[찜] 순서·중복 처리 실패: " + S2.list().join(","));

// 깨진 값·없는 저장소·차단된 저장소에서도 죽지 않아야 함
const broken = E.saved(fakeStorage({ "aiwiki:saved": "{not json" }));
ok(broken.count() === 0, "[찜] 깨진 JSON 복구 실패");
const none = E.saved(null);
ok(none.count() === 0 && none.toggle(1) === true, "[찜] 저장소 없이 동작 실패");
const blocked = E.saved({ getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); } });
ok(blocked.count() === 0 && blocked.toggle(2) === true, "[찜] 저장소 차단 시 동작 실패");

/* ---------- 7. 화면 연결 (index.html·sw.js·app.js) ---------- */
const html = read("index.html");
const app = read("assets/app.js");
const sw = read("sw.js");
const css = read("assets/styles.css");
const vm = html.match(/assets\/app\.js\?v=(\d+)/);
const V = vm && vm[1];
ok(!!V && Number(V) >= 17, "[연결] 정적 자산 버전이 17 이상이 아닙니다");
ok(html.includes("assets/engage.js?v=" + V), "[연결] index.html에 engage.js 자산 없음");
ok(html.includes("assets/styles.css?v=" + V) && html.includes("data/data.js?v=" + V) && html.includes("assets/search.js?v=" + V), "[연결] 정적 자산 버전 불일치");
ok(html.includes('data-saved-count="nav"'), "[연결] 네비 찜 개수 자리 없음");
ok(sw.includes('VERSION = "aiwiki-v' + V + '"') && sw.includes("assets/engage.js"), "[연결] sw.js 캐시 버전·파일 목록 미반영");
ok(app.includes("data-copy-prompt") && app.includes("prompt_copy"), "[연결] 첫 질문 복사 버튼/이벤트 없음");
ok(app.includes("data-saved-count=\"chip\""), "[연결] 찜한 AI만 보기 칩 없음");
ok(app.includes("data-art-compare") && app.includes("news_compare_click"), "[연결] 칼럼 비교표 카드 없음");
ok(app.includes("data-next-read") && app.includes("news_next_click"), "[연결] 다음 읽을 글 카드 없음");
ok(app.includes("AI_ENGAGE"), "[연결] app.js가 engage 모듈을 쓰지 않음");
ok(css.includes(".prompt-list") && css.includes(".pair-card") && css.includes(".cmp-promo") && css.includes(".next-card"), "[연결] 스타일 누락");
ok(html.includes("⭐ 찜 목록"), "[연결] 네비 찜 링크 라벨 미반영");

/* ---------- 8. 실제 문구 미리보기 ---------- */
const show = ["ChatGPT", "클로바노트", "Midjourney", "피클(Pickle)"];
const names = new Set(T.map((t) => t.name));
console.log("대표 서비스 미리보기");
console.log("─".repeat(78));
for (const n of show) {
  const t = names.has(n) ? T.find((x) => x.name === n) : T[0];
  const ps = E.partners(t, T).map((p) => p.tool.name);
  const al = E.alternatives(t, T, E.partners(t, T).map((p) => p.tool.id)).map((a) => a.tool.name);
  console.log(`· ${t.name} (${t.cat})`);
  E.prompts(t).forEach((q, i) => console.log(`   Q${i + 1}. ${q}`));
  console.log(`   짝꿍: ${ps.join(" / ")}`);
  console.log(`   대체: ${al.join(" / ")}`);
}

/* ---------- 결과 출력 ---------- */
console.log("─".repeat(78));
console.log(`AI ${T.length}개 · 칼럼 ${N.length}편 · 통과 ${pass} / 실패 ${fails.length}`);
if (fails.length) {
  console.log("\n실패 목록:");
  fails.forEach((f) => console.log(" ✗ " + f));
  process.exit(1);
}
console.log("모든 체류·재방문 기능 테스트 통과 ✅");
