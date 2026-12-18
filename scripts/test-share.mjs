// 사용법: node scripts/test-share.mjs
// assets/share.js(공유 버튼·공유 패널·링크 복사·웹 공유 시트·SNS 링크·GA4 share_click)를
// 라이브 데이터(data/data.js)와 실제 index.html·sw.js·styles.css·app.js 연결 상태로 검증합니다.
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
const N = D.news || [];
/* 공유 모듈은 데이터가 올라간 같은 window에서 불러야 합니다(실제 index.html과 같은 조건). */
const win = globalThis.window;
new Function("window", read("assets/share.js"))(win);
const S = win.AI_SHARE;

let pass = 0;
const fails = [];
function ok(cond, msg) {
  if (cond) pass++;
  else fails.push(msg);
}
const json = (o) => JSON.stringify(o);

/* ---------- 0. 모듈 구성 ---------- */
const need = [
  "sitePayload", "toolPayload", "newsPayload", "comparePayload", "plain", "links",
  "canNative", "shareNative", "copy", "register", "payloadFrom", "control",
  "panelHTML", "openPanel", "closePanel", "track", "base", "startShare"
];
ok(!!S, "[모듈] window.AI_SHARE 없음");
if (!S) {
  console.log("공유 모듈을 읽지 못했습니다.");
  process.exit(1);
}
for (const k of need) ok(typeof S[k] === "function", `[모듈] AI_SHARE.${k} 없음`);

/* ---------- 1. 사이트 공유 ---------- */
const CATS = [...new Set(T.map((t) => t.cat))];
const site = S.sitePayload();
ok(site.title === "AI 대백과사전 | AI 추천·AI 비교·무료 AI 사이트 모음", `[사이트] 제목: ${site.title}`);
ok(site.url === "https://bookforai.github.io/", `[사이트] 주소: ${site.url}`);
ok(site.text.includes(T.length + "개 AI 서비스"), `[사이트] 서비스 개수 없음: ${site.text}`);
ok(site.text.includes(CATS.length + "개 분류"), `[사이트] 분류 개수 없음: ${site.text}`);

/* ---------- 2. AI 상세 공유 ---------- */
for (const t of T) {
  const p = S.toolPayload(t);
  if (!p) { fails.push(`[상세] 내용 없음: ${t.name}`); continue; }
  ok(p.url === "https://bookforai.github.io/#/tool/" + t.id, `[상세 주소] ${t.name} → ${p.url}`);
  if (!p.title.includes(t.name)) fails.push(`[상세 제목] ${t.name} → ${p.title}`);
  if (!p.text.includes(t.when)) fails.push(`[상세 설명] ${t.name} → ${p.text}`);
  if (/undefined|null/.test(p.title + p.text + p.url)) fails.push(`[상세 빈 값] ${t.name} → ${json(p)}`);
  if (p.text.length > 140) fails.push(`[상세 길이] ${t.name} → ${p.text.length}자`);
}
ok(!S.toolPayload(null), "[상세] 빈 대상은 null 이어야 합니다");

/* ---------- 3. 칼럼 공유 ---------- */
ok(N.length > 0, "[칼럼] news 데이터가 비었습니다");
for (const a of N) {
  const p = S.newsPayload(a);
  ok(p.title.indexOf(a.title) === 0, `[칼럼 제목] ${a.id} → ${p.title}`);
  ok(p.text === a.summary, `[칼럼 요약] ${a.id}`);
  ok(p.url === "https://bookforai.github.io/news/" + encodeURIComponent(a.id) + ".html", `[칼럼 주소(정적)] ${a.id} → ${p.url}`);
  ok(!/undefined|null/.test(json(p)), `[칼럼 빈 값] ${a.id} → ${json(p)}`);
}

/* ---------- 4. 비교표 공유 ---------- */
const two = T.slice(0, 2);
const three = T.slice(10, 13);
const c2 = S.comparePayload(two);
ok(c2.url === "https://bookforai.github.io/#/compare?ids=" + two.map((t) => t.id).join(","), `[비교 주소] ${c2.url}`);
ok(c2.title.includes(two[0].name) && c2.title.includes(" vs "), `[비교 제목] ${c2.title}`);
ok(c2.text.includes(two[1].name) && c2.text.includes(two[0].price), `[비교 설명] ${c2.text}`);
const c3 = S.comparePayload(three);
ok(c3.url.split("ids=")[1].split(",").length === 3, `[비교 3개] ${c3.url}`);
ok(!S.comparePayload([]) && !S.comparePayload(null), "[비교] 항목이 없으면 null 이어야 합니다");

/* ---------- 5. 제목+링크 복사·SNS 링크 ---------- */
const p1 = S.toolPayload(T[0]);
const plain = S.plain(p1);
const lines = plain.split("\n");
ok(lines.length === 3, `[복사] 3줄이 아님: ${lines.length}`);
ok(lines[0] === p1.title && lines[1] === p1.text && lines[2] === p1.url, `[복사] 순서 어긋남: ${json(lines)}`);
ok(S.plain({ title: "제목", text: "", url: "https://bookforai.github.io/" }) === "제목\nhttps://bookforai.github.io/", "[복사] 빈 설명 처리 실패");

const L = S.links(p1);
ok(L.x.startsWith("https://twitter.com/intent/tweet?text="), `[X] ${L.x}`);
ok(L.x.includes("url=" + encodeURIComponent(p1.url)), `[X] 주소 인코딩 안 됨: ${L.x}`);
ok(L.x.includes(encodeURIComponent(p1.title)), `[X] 제목 인코딩 안 됨: ${L.x}`);
ok(L.naver.startsWith("https://share.naver.com/web/shareView?url="), `[네이버] ${L.naver}`);
ok(L.naver.includes("&title=" + encodeURIComponent(p1.title)), `[네이버] 제목 없음: ${L.naver}`);
ok(L.facebook === "https://www.facebook.com/sharer/sharer.php?u=" + encodeURIComponent(p1.url), `[페이스북] ${L.facebook}`);
for (const [k, u] of Object.entries(L)) {
  ok(!/ /.test(u), `[SNS ${k}] 공백이 남았습니다: ${u}`);
  ok(u.includes(encodeURIComponent("#/tool/")), `[SNS ${k}] 앵커 주소가 인코딩되지 않았습니다: ${u}`);
}

/* ---------- 6. 공유 패널 ---------- */
const panel = S.panelHTML(p1);
for (const act of ["copy_link", "copy_title", "x", "naver", "facebook"]) {
  ok(panel.includes(`data-share-act="${act}"`), `[패널] ${act} 버튼 없음`);
}
ok(panel.includes('id="shTitle"'), "[패널] 제목 id(shTitle) 없음 — aria-labelledby 연결 실패");
ok(panel.includes(S.plain(p1).split("\n")[0].replace(/&/g, "&amp;")), "[패널] 제목 미리보기 없음");
ok(panel.includes(p1.url), "[패널] 주소 미리보기 없음");
ok(panel.includes('target="_blank" rel="noopener noreferrer"'), "[패널] SNS 새 창 속성 없음");
ok(panel.includes("공유하기") && panel.includes("링크 복사") && panel.includes("제목+링크 복사"), "[패널] 버튼 문구 누락");

/* 웹 공유 시트 지원 여부에 따라 '다른 앱으로 공유' 항목이 붙는다 */
function withNavigator(value, fn) {
  const had = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  Object.defineProperty(globalThis, "navigator", { value, configurable: true, writable: true });
  try { return fn(); } finally {
    if (had) Object.defineProperty(globalThis, "navigator", had);
    else delete globalThis.navigator;
  }
}
ok(withNavigator({}, () => S.canNative()) === false, "[시트] navigator.share 없이 지원으로 판정됨");
ok(withNavigator({ share() {} }, () => S.canNative()) === true, "[시트] navigator.share 있는데 미지원으로 판정됨");
ok(withNavigator({}, () => S.panelHTML(p1).includes('data-share-act="native"')) === false, "[패널] 미지원인데 시트 버튼 노출");
ok(withNavigator({ share() {} }, () => S.panelHTML(p1).includes('data-share-act="native"')) === true, "[패널] 지원 브라우저에 시트 버튼 없음");

/* ---------- 7. 복사 (클립보드 → 예전 방식 → 실패) ---------- */
const wait = () => new Promise((r) => setTimeout(r, 0));
function fakeDoc(execOk) {
  const body = { appended: [], appendChild(el) { this.appended.push(el); }, removeChild(el) { this.appended = this.appended.filter((x) => x !== el); } };
  return {
    body,
    createElement() {
      return { value: "", style: {}, setAttribute() {}, select() {} };
    },
    execCommand(cmd) { return cmd === "copy" && execOk; },
  };
}

let copied = null;
withNavigator({ clipboard: { writeText(t) { copied = t; return Promise.resolve(); } } }, () => {
  S.copy("가나다", (okFlag) => { copied = copied + "|" + okFlag; });
  return null;
});
await wait();
ok(copied === "가나다|true", `[복사] 클립보드 경로 실패: ${copied}`);

globalThis.document = fakeDoc(true);
let r1 = null;
withNavigator({ clipboard: { writeText() { return Promise.reject(new Error("denied")); } } }, () => {
  S.copy("링크", (o) => { r1 = o; });
  return null;
});
await wait();
ok(r1 === true, `[복사] 클립보드 거부 시 예전 방식으로 넘어가지 않음: ${r1}`);
ok(globalThis.document.body.appended.length === 0, "[복사] 임시 입력창이 남아 있습니다");

let r2 = null;
withNavigator({}, () => { S.copy("주소", (o) => { r2 = o; }); return null; });
await wait();
ok(r2 === true, `[복사] 클립보드 없이 예전 방식 실패: ${r2}`);

globalThis.document = fakeDoc(false);
let r3 = null;
withNavigator({}, () => { S.copy("주소", (o) => { r3 = o; }); return null; });
await wait();
ok(r3 === false, `[복사] 모두 실패했는데 성공으로 보고: ${r3}`);

delete globalThis.document;
let r4 = null;
withNavigator({}, () => { S.copy("주소", (o) => { r4 = o; }); return null; });
await wait();
ok(r4 === false, `[복사] 문서가 없는데 성공으로 보고: ${r4}`);

/* ---------- 8. 화면 요소 → 공유 내용 ---------- */
const el = (attrs) => ({ getAttribute: (k) => (k in attrs ? attrs[k] : null) });
const fromSite = S.payloadFrom(el({ "data-share-kind": "site" }));
ok(fromSite.kind === "site" && fromSite.p.url === site.url, "[연결] 사이트 버튼이 사이트 내용을 만들지 못함");
const tid = T[5].id;
const fromTool = S.payloadFrom(el({ "data-share-kind": "tool", "data-share-id": String(tid) }));
ok(fromTool.kind === "tool" && fromTool.p.url.endsWith("#/tool/" + tid), `[연결] 상세 버튼 → ${fromTool.p.url}`);
const fromNews = S.payloadFrom(el({ "data-share-kind": "news", "data-share-id": String(N[0].id) }));
ok(fromNews.kind === "news" && fromNews.p.url.includes("/news/" + N[0].id + ".html"), `[연결] 칼럼 버튼 → ${fromNews.p.url}`);
const ids3 = [T[1].id, T[2].id, T[3].id];
const fromCmp = S.payloadFrom(el({ "data-share-kind": "compare", "data-share-ids": ids3.join(",") }));
ok(fromCmp.kind === "compare" && fromCmp.p.url.endsWith("#/compare?ids=" + ids3.join(",")), `[연결] 비교 버튼 → ${fromCmp.p.url}`);
const broken = S.payloadFrom(el({ "data-share-kind": "tool", "data-share-id": "999999" }));
ok(broken.kind === "site" && broken.p.url === site.url, "[연결] 없는 id는 사이트 공유로 대체되어야 함");

/* 진단 결과는 app.js가 계산해 넘겨준다(register) */
let called = 0;
S.register("quiz", () => { called++; return { title: "나의 AI 3종 세트", text: "메인 추천 ChatGPT", url: "https://bookforai.github.io/#/quiz?r=chat-free-ko-new" }; });
const fromQuiz = S.payloadFrom(el({ "data-share-kind": "quiz" }));
ok(called === 1 && fromQuiz.kind === "quiz", "[연결] 진단 결과 provider 호출 실패");
ok(fromQuiz.p.url.endsWith("#/quiz?r=chat-free-ko-new"), `[연결] 진단 결과 주소: ${fromQuiz.p.url}`);
ok(S.payloadFrom(el({ "data-share-kind": "quiz" })).p.title === "나의 AI 3종 세트", "[연결] 진단 결과 내용 불일치");
S.register("quiz", () => null); // 계산 불가 → 사이트 공유로 대체
ok(S.payloadFrom(el({ "data-share-kind": "quiz" })).kind === "site", "[연결] provider가 null이면 사이트 공유로 대체되어야 함");

/* ---------- 9. 공유 버튼 HTML ---------- */
const btn = S.control("tool", 7, { label: "공유하기" });
ok(btn.includes('data-share-open') && btn.includes('data-share-kind="tool"') && btn.includes('data-share-id="7"'), `[버튼] 속성 누락: ${btn}`);
ok(btn.includes('data-share-more'), "[버튼] 더 많은 공유 방법 버튼 없음");
ok(btn.includes("공유하기"), "[버튼] 문구 누락");
ok(btn.includes('aria-haspopup="dialog"'), "[버튼] aria-haspopup 없음");
ok(btn.includes('aria-label="더 많은 공유 방법"'), "[버튼] 더보기 버튼 설명 없음");
ok(btn.includes("<svg"), "[버튼] 아이콘 없음");
const cmpBtn = S.control("compare", null, { ids: [1, 2, 3], label: "이 비교표 공유" });
ok(cmpBtn.includes('data-share-ids="1,2,3"'), `[버튼] 비교 id 목록 누락: ${cmpBtn}`);

/* ---------- 10. GA4 share_click ---------- */
const events = [];
const gtagWin = window;
gtagWin.gtag = (cmd, name, params) => events.push({ cmd, name, params });
S.track("copy_link", p1, "tool");
S.track("native", site, "site");
ok(events.length === 2 && events.every((e) => e.name === "share_click"), `[GA4] 이벤트 이름: ${json(events)}`);
ok(events[0].params.share_type === "tool" && events[0].params.method === "copy_link", `[GA4] 파라미터: ${json(events[0].params)}`);
ok(events[0].params.target_url === p1.url, `[GA4] target_url: ${events[0].params.target_url}`);
ok(events[1].params.share_type === "site" && events[1].params.method === "native", `[GA4] 사이트 파라미터: ${json(events[1].params)}`);
delete gtagWin.gtag;

/* ---------- 11. 파일 연결 ---------- */
const html = read("index.html");
const app = read("assets/app.js");
const sw = read("sw.js");
const css = read("assets/styles.css");
const shareSrc = read("assets/share.js");
const V = (html.match(/assets\/app\.js\?v=(\d+)/) || [])[1];
ok(!!V && Number(V) >= 25, `[연결] 정적 자산 버전: ${V}`);
ok(html.includes("assets/share.js?v=" + V), "[연결] index.html에 share.js 없음");
const iShare = html.indexOf("assets/share.js?v=");
const iApp = html.indexOf("assets/app.js?v=");
ok(iShare > 0 && iShare < iApp, "[연결] share.js는 app.js보다 먼저 불려야 합니다");
ok(html.includes('id="shareModal"') && html.includes('id="shareBody"'), "[연결] 공유 패널 자리 없음");
ok(/id="shareModal"[^>]*hidden/.test(html), "[연결] 공유 패널이 처음부터 보입니다");
ok(html.includes('data-share-open data-share-kind="site"'), "[연결] 상단 헤더 사이트 공유 버튼 없음");
ok(html.includes('aria-labelledby="shTitle"'), "[연결] 공유 패널 제목 연결 없음");
ok(sw.includes('VERSION = "aiwiki-v' + V + '"'), `[연결] sw.js 캐시 버전 불일치: ${sw.match(/aiwiki-v\d+/)}`);
ok(sw.includes("assets/share.js"), "[연결] sw.js 캐시 파일 목록에 share.js 없음");
ok(app.includes('SHARE.control("tool"'), "[연결] 상세 화면 공유 버튼 없음");
ok(app.includes('SHARE.control("news"'), "[연결] 칼럼 공유 버튼 없음");
ok(app.includes('SHARE.control("compare"'), "[연결] 비교표 공유 버튼 없음");
ok(app.includes('SHARE.control("quiz"'), "[연결] 진단 결과 공유 버튼 없음");
ok(app.includes('SHARE.control("site"'), "[연결] 홈 사이트 공유 버튼 없음");
ok(app.includes('SHARE.register("quiz"'), "[연결] 진단 결과 provider 등록 없음");
ok(!/data-share="/.test(app), "[연결] 예전 상세 '링크 복사' 버튼(data-share)이 남아 있습니다");
ok(!/data-share-result|data-share-native/.test(app), "[연결] 예전 진단 결과 공유 버튼이 남아 있습니다");
ok(shareSrc.includes('"share_click"') && shareSrc.includes("share_type") && shareSrc.includes("target_url") && shareSrc.includes("method"), "[연결] GA4 share_click 파라미터 누락");
for (const cls of [".share-set", ".share-btn", ".sh-opt", ".sh-sns-btn", ".share-modal", ".sh-prev"]) {
  ok(css.includes(cls), `[연결] 스타일 ${cls} 없음`);
}
ok(/\.toast\{[^}]*z-index:80/.test(css), "[연결] 토스트가 공유 패널보다 뒤에 그려집니다");

/* ---------- 13. 화면 동작(DOM 대역) ---------- */
/* 브라우저 없이도 '버튼 → 패널 → 복사 → 닫기' 흐름을 그대로 돌려 봅니다. */
const handlers = {};
const shareModalEl = { hidden: true, style: {}, querySelector: () => ({ focus() {} }) };
const shareBodyEl = { innerHTML: "", querySelector: () => ({ focus() {} }) };
const toastEl = { hidden: true, textContent: "" };
const toolModalEl = { hidden: true };
const bodyEl = { style: { overflow: "" } };
// 모듈은 document가 있을 때만 이벤트를 겁니다 → DOM을 준비한 뒤 다시 불러옵니다.
globalThis.document = {
  body: bodyEl,
  addEventListener(type, fn) { handlers[type] = fn; },
  getElementById(id) {
    return { shareModal: shareModalEl, shareBody: shareBodyEl, toast: toastEl, modal: toolModalEl }[id] || null;
  },
  createElement() { return { value: "", style: {}, setAttribute() {}, select() {} }; },
  execCommand() { return true; },
};
win.location = undefined;
new Function("window", read("assets/share.js"))(win);
const SD = win.AI_SHARE;
ok(typeof handlers.click === "function" && typeof handlers.keydown === "function", "[DOM] 공유 모듈이 클릭·키 이벤트를 걸지 않았습니다");

const shareEvents = [];
win.gtag = (cmd, name, params) => shareEvents.push({ name, ...params });
const hit = (attrs = {}, tagName = "BUTTON") => ({
  tagName,
  closest(sel) {
    if (sel === "[data-share-close]") return "data-share-close" in attrs ? this : null;
    if (sel === "[data-share-act]") return "data-share-act" in attrs ? this : null;
    if (sel === "[data-share-open],[data-share-more]") return ("data-share-open" in attrs || "data-share-more" in attrs) ? this : null;
    if (sel === "[data-share-open]") return "data-share-open" in attrs ? this : null;
    if (sel === "[data-share-more]") return "data-share-more" in attrs ? this : null;
    if (sel === "#shareModal") return attrs.__inShare ? this : null;
    return null;
  },
  getAttribute(k) { return k in attrs ? attrs[k] : null; },
});
const clickOn = (target) => handlers.click({ target, preventDefault() {}, stopPropagation() {} });
const lastEvent = () => shareEvents[shareEvents.length - 1] || {};
const toolForShare = T[7];
const openTool = hit({ "data-share-open": "", "data-share-kind": "tool", "data-share-id": String(toolForShare.id) });

shareModalEl.hidden = true;
shareBodyEl.innerHTML = "";
clickOn(openTool);
ok(shareModalEl.hidden === false, "[DOM] 공유 버튼을 눌러도 패널이 열리지 않았습니다");
ok(shareBodyEl.innerHTML.includes('data-share-act="copy_link"') && shareBodyEl.innerHTML.includes("data-share-act=\"copy_title\""), "[DOM] 패널에 복사 버튼이 없습니다");
ok(shareBodyEl.innerHTML.includes(toolForShare.name), "[DOM] 패널 미리보기에 서비스 이름이 없습니다");
ok(bodyEl.style.overflow === "hidden", "[DOM] 패널이 열렸는데 뒤 화면 스크롤을 막지 않았습니다");
ok(lastEvent().name === "share_click" && lastEvent().method === "panel" && lastEvent().share_type === "tool", `[DOM] 패널 열기 이벤트: ${json(lastEvent())}`);

let clip = null;
Object.defineProperty(globalThis, "navigator", { value: { clipboard: { writeText(t) { clip = t; return Promise.resolve(); } } }, configurable: true, writable: true });
clickOn(hit({ "data-share-act": "copy_link" }));
await wait();
ok(clip === "https://bookforai.github.io/#/tool/" + toolForShare.id, `[DOM] 링크 복사가 넘긴 값: ${clip}`);
ok(toastEl.textContent === "링크를 복사했습니다" && toastEl.hidden === false, `[DOM] 복사 토스트: ${toastEl.textContent}`);
ok(lastEvent().method === "copy_link" && lastEvent().target_url === clip, `[DOM] 링크 복사 이벤트: ${json(lastEvent())}`);

clip = null;
clickOn(hit({ "data-share-act": "copy_title" }));
await wait();
ok(clip === SD.plain(SD.toolPayload(toolForShare)), "[DOM] 제목+링크 복사가 넘긴 값이 다릅니다");
ok(lastEvent().method === "copy_title", `[DOM] 제목+링크 복사 이벤트: ${json(lastEvent())}`);

clickOn(hit({ "data-share-close": "" }));
ok(shareModalEl.hidden === true, "[DOM] 닫기 버튼이 작동하지 않았습니다");
ok(bodyEl.style.overflow === "", "[DOM] 패널을 닫았는데 스크롤 잠금이 남았습니다");

clickOn(openTool);
ok(shareModalEl.hidden === false, "[DOM] 다시 열기 실패");
handlers.keydown({ key: "Escape", preventDefault() {}, stopPropagation() {} });
ok(shareModalEl.hidden === true, "[DOM] ESC로 공유 패널이 닫히지 않았습니다");

// 상세 창 위에 공유 패널을 닫을 때는 상세 창이 열려 있으면 스크롤 잠금을 유지합니다.
toolModalEl.hidden = false;
clickOn(openTool);
clickOn(hit({ "data-share-close": "" }));
ok(bodyEl.style.overflow === "hidden", "[DOM] 상세 창이 남아 있는데 스크롤 잠금을 풀었습니다");
toolModalEl.hidden = true;

// SNS 버튼은 링크를 그대로 열어야 합니다(가로채지 않음).
clickOn(openTool);
const sns = hit({ "data-share-act": "x" }, "A");
let prevented = false;
handlers.click({ target: sns, preventDefault() { prevented = true; }, stopPropagation() {} });
ok(prevented === false, "[DOM] SNS 링크의 기본 동작을 막았습니다");
ok(lastEvent().method === "x" && shareModalEl.hidden === true, `[DOM] SNS 공유 이벤트: ${json(lastEvent())}`);

// 휴대폰에서는 OS 공유 시트를 바로 엽니다.
let nativeArgs = null;
Object.defineProperty(globalThis, "navigator", {
  value: { share(a) { nativeArgs = a; return Promise.resolve(); } },
  configurable: true,
  writable: true,
});
win.innerWidth = 390;
shareModalEl.hidden = true;
clickOn(openTool);
await wait();
ok(nativeArgs && nativeArgs.url === "https://bookforai.github.io/#/tool/" + toolForShare.id, `[DOM] 휴대폰에서 공유 시트로 넘긴 값: ${json(nativeArgs)}`);
ok(nativeArgs.title.includes(toolForShare.name) && nativeArgs.text.includes(toolForShare.when), "[DOM] 공유 시트 제목·설명 누락");
ok(shareModalEl.hidden === true, "[DOM] 휴대폰에서는 시트만 열려야 합니다");
ok(lastEvent().method === "native", `[DOM] 시트 이벤트: ${json(lastEvent())}`);

// '더 많은 공유' 버튼은 휴대폰에서도 패널을 엽니다.
clickOn(hit({ "data-share-more": "", "data-share-kind": "tool", "data-share-id": String(toolForShare.id) }));
ok(shareModalEl.hidden === false, "[DOM] 더 많은 공유가 패널을 열지 않았습니다");
ok(lastEvent().method === "more", `[DOM] 더 많은 공유 이벤트: ${json(lastEvent())}`);
handlers.keydown({ key: "Escape", preventDefault() {}, stopPropagation() {} });

// 공유 시트가 거부되면 패널로 넘어가야 합니다.
Object.defineProperty(globalThis, "navigator", {
  value: { share() { const e = new Error("not allowed"); e.name = "NotAllowedError"; return Promise.reject(e); } },
  configurable: true,
  writable: true,
});
shareModalEl.hidden = true;
clickOn(openTool);
await wait();
ok(shareModalEl.hidden === false, "[DOM] 공유 시트 실패 시 패널로 넘어가지 않았습니다");
ok(toastEl.textContent.includes("복사"), `[DOM] 시트 실패 안내: ${toastEl.textContent}`);
handlers.keydown({ key: "Escape", preventDefault() {}, stopPropagation() {} });

delete globalThis.document;

/* ---------- 12. 미리보기 ---------- */
console.log("공유 내용 미리보기");
console.log("─".repeat(78));
for (const p of [site, S.toolPayload(T[0]), S.newsPayload(N[0]), c2]) {
  console.log(`· ${p.title}`);
  console.log(`  ${p.text}`);
  console.log(`  ${p.url}`);
}
console.log("─".repeat(78));
console.log(`method: native / panel / more / copy_link / copy_title / x / naver / facebook`);
console.log(`AI ${T.length}개 · 칼럼 ${N.length}편 · 통과 ${pass} / 실패 ${fails.length}`);
if (fails.length) {
  console.log("\n실패 목록:");
  fails.forEach((f) => console.log(" ✗ " + f));
  process.exit(1);
}
console.log("모든 공유 기능 테스트 통과 ✅");
