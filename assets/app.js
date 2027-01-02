(function () {
  "use strict";
  var D = window.AI_DATA || { tools: [], ended: [], needs: [], sets: [] };
  var T = D.tools;
  /* 종료된 서비스(상태=종료): 목록·추천·비교·통계에서는 빠지고, 검색어·#/tool/{id}로 들어오면 종료 안내만 보여 줍니다. */
  var E = D.ended || [];
  var ENDED_ALIAS = { "소라": "sora", "클로바": "clova x", "클로바x": "clova x", "클로바엑스": "clova x", "하이퍼클로바": "clova x", "리무브bg": "remove.bg", "리무브": "remove.bg", "removebg": "remove.bg", "gpts": "gpts/gems", "gems": "gpts/gems", "젬스": "gpts/gems", "지피티스": "gpts/gems", "커스텀gpt": "gpts/gems", "맞춤gpt": "gpts/gems" };
  function endedMatches(q) {
    var nq = norm(q);
    if (!nq) return [];
    var target = ENDED_ALIAS[nq] || nq;
    return E.filter(function (t) {
      var nn = norm(t.name);
      return nn.indexOf(target) >= 0 || target.indexOf(nn) >= 0;
    });
  }
  var main = document.getElementById("main");
  var CAT_ORDER = [];
  T.forEach(function (t) {
    if (CAT_ORDER.indexOf(t.cat) < 0) CAT_ORDER.push(t.cat);
  });
  var CAT_DESC = {
    "대화형 AI": "질문, 글쓰기, 정리 등 무엇이든 대화로 해결",
    "AI 검색·리서치": "출처가 있는 검색, 논문·자료 조사",
    "글쓰기·번역": "번역, 교정, 카피와 장문 글쓰기",
    "이미지 생성·편집": "그림 생성, 사진 편집, 배경 제거",
    "영상 생성·편집": "텍스트·사진으로 영상 생성, 쇼츠 편집",
    "음성·음악": "내레이션, 더빙, 음악 생성, 음질 개선",
    "프레젠테이션·디자인": "PPT, 카드뉴스, 도식, 로고",
    "업무 생산성": "회의록, 녹취, 일정, 문서 정리",
    "데이터 분석": "엑셀·표 데이터 분석과 시각화",
    "코딩·개발": "코드 작성, 웹앱 만들기",
    "AI 에이전트": "여러 단계 업무 위임, 앱·웹 조작 개인 비서",
    "자동화·워크플로": "앱 연결 자동화, 노코드 시나리오·워크플로 구축",
    "예약·예매": "식당, 숙소, 항공·기차표, 생활 예약·예매 대행",
    "여행·여가": "여행 일정·코스 추천, 현지 맛집·명소, 여가 계획",
    "교육·학습": "수업 준비, 학습 도우미, 외국어",
    "마케팅·SNS": "광고 소재, SNS 콘텐츠 제작",
    "모델·개발 플랫폼": "AI 모델 비교·실행, API 플랫폼",
    "AI 정보 수집처": "새 AI 소식과 순위를 확인하는 곳"
  };
  var TARGETS = [];
  T.forEach(function (t) {
    t.target.forEach(function (g) {
      if (TARGETS.indexOf(g) < 0) TARGETS.push(g);
    });
  });
  /* 스마트 검색 엔진(assets/search.js): 부분어·음차·유의어·관련도 점수 */
  var SEARCH = window.AI_SEARCH || null;
  if (SEARCH) SEARCH.prepare(T);

  /* ---------- 유틸 ---------- */
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function norm(s) {
    return String(s || "").toLowerCase().replace(/\s+/g, "");
  }
  function count(arr, fn) {
    var n = 0;
    arr.forEach(function (x) {
      if (fn(x)) n++;
    });
    return n;
  }
  /* ---------- 화면 이동 스크롤 ----------
     CSS 에 html{scroll-behavior:smooth} 가 있어서 window.scrollTo(0,0) 도 부드럽게
     움직입니다. 그런데 화면을 통째로 다시 그린 직후(특히 휴대폰)에는 문서 높이가
     줄어들면서 브라우저가 위치를 문서 끝으로 당겨 버리고, 그 사이 부드러운 이동은
     취소되어 결과 화면이 아니라 맨 아래(FAQ·footer)에 서게 됩니다.
     그래서 화면을 바꾼 직후의 이동은 항상 '즉시' 옮기고, 한 프레임 뒤에 실제 위치를
     한 번 더 확인해 잡아 줍니다. 사용자가 그새 직접 스크롤했다면 건드리지 않습니다. */
  var scrollTick = 0;
  function raf(fn) {
    if (typeof window.requestAnimationFrame === "function") window.requestAnimationFrame(fn);
    else setTimeout(fn, 16);
  }
  /* 사용자가 직접 스크롤·입력하면 진행 중이던 위치 보정을 그만둡니다. */
  ["wheel", "touchstart", "keydown", "mousedown"].forEach(function (ev) {
    window.addEventListener(ev, function () { scrollTick++; }, { passive: true });
  });
  function scrollInstant(top) {
    top = Math.max(0, Math.round(top || 0));
    var root = document.documentElement;
    var token = ++scrollTick;
    function apply() {
      var prev = root.style.scrollBehavior;
      root.style.scrollBehavior = "auto";
      try {
        window.scrollTo(0, top);
      } catch (e) {}
      root.style.scrollBehavior = prev;
    }
    function keep() {
      if (token !== scrollTick) return;
      var y = window.pageYOffset == null ? window.scrollY || 0 : window.pageYOffset;
      if (Math.abs(y - top) < 3) return;
      apply();
    }
    apply();
    raf(keep);
    /* 브라우저가 해시 이동·높이 재계산을 늦게 반영하는 경우(휴대폰)까지 한 번 더 */
    setTimeout(keep, 120);
  }
  /* 화면 위에 붙어 있는 머리말(.top) 높이만큼 띄워서, 제목이 가리지 않게 합니다. */
  function topPad() {
    var head = document.querySelector(".top");
    var h = head && head.offsetHeight ? head.offsetHeight : 60;
    return h + 10;
  }
  function elTop(el, extra) {
    var y = (window.pageYOffset || 0) + el.getBoundingClientRect().top - (extra == null ? topPad() : extra);
    return Math.max(0, Math.round(y));
  }
  function scrollToEl(el, extra) {
    if (!el) return scrollInstant(0);
    scrollInstant(elTop(el, extra));
  }
  function scrollSmoothToEl(el, extra) {
    if (!el) return;
    try {
      window.scrollTo({ top: elTop(el, extra), left: 0, behavior: "smooth" });
      scrollTick++;
    } catch (e) {
      scrollToEl(el, extra);
    }
  }
  var store = {
    get: function (k, d) {
      try {
        var v = localStorage.getItem("aiwiki:" + k);
        return v ? JSON.parse(v) : d;
      } catch (e) {
        return d;
      }
    },
    set: function (k, v) {
      try {
        localStorage.setItem("aiwiki:" + k, JSON.stringify(v));
      } catch (e) {}
    }
  };
  /* 찜하기 저장소(window.AI_ENGAGE) — localStorage 'aiwiki:saved' */
  var ENGAGE = window.AI_ENGAGE || null;
  /* 공유 모듈(window.AI_SHARE) — URL 복사·카카오톡 등 타 앱 공유 */
  var SHARE = window.AI_SHARE || null;
  /* 즐길거리 모듈(window.AI_FUN) — 성향 밸런스 게임·구독료 절약 계산기 계산 로직 */
  var FUN = window.AI_FUN || null;
  var SAVED = ENGAGE ? ENGAGE.saved(window.localStorage) : (function () {
    var list = [];
    return {
      list: function () { return list.slice(); },
      has: function (id) { return list.indexOf(+id) >= 0; },
      count: function () { return list.length; },
      toggle: function (id) {
        var i = list.indexOf(+id);
        if (i >= 0) list.splice(i, 1); else list.push(+id);
        return i < 0;
      }
    };
  })();
  var N = D.news || [];
  var MAX_CMP = 3;
  var cmp = store.get("cmp", []).filter(function (id) {
    return T.some(function (t) { return t.id === id; });
  }).slice(0, MAX_CMP);

  function byId(id) {
    for (var i = 0; i < T.length; i++) if (T[i].id === +id) return T[i];
    return null;
  }
  function track(name, params) {
    try {
      if (typeof window.gtag === "function") window.gtag("event", name, params || {});
    } catch (e) {}
  }
  function copyText(text, okMsg) {
    function fallback() {
      try { window.prompt("아래 주소를 복사하세요", text); } catch (e) {}
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast(okMsg); }, fallback);
    } else fallback();
  }
  function toast(msg) {
    var el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toast.t);
    toast.t = setTimeout(function () { el.hidden = true; }, 2000);
  }

  /* ---------- 서비스명 매칭 (가이드 표의 이름 → 데이터베이스) ---------- */
  var IDX = {};
  var ALIAS = { "copilot": "Microsoft Copilot", "chatgpt무료": "ChatGPT" };
  T.forEach(function (t) {
    var full = norm(t.name);
    IDX[full] = t;
    var m = t.name.match(/^(.*?)\s*\((.*)\)\s*$/);
    if (m) {
      if (!IDX[norm(m[1])]) IDX[norm(m[1])] = t;
      if (!IDX[norm(m[2])]) IDX[norm(m[2])] = t;
    }
  });
  function findTool(name) {
    var q = norm(name);
    if (!q || q === "-") return null;
    if (ALIAS[q]) return IDX[norm(ALIAS[q])];
    if (IDX[q]) return IDX[q];
    var base = q.replace(/\(.*\)$/, "").replace(/무료$/, "");
    if (IDX[base]) return IDX[base];
    for (var i = 0; i < T.length; i++) {
      if (norm(T[i].name).indexOf(base) === 0) return T[i];
    }
    return null;
  }
  function toolLink(name) {
    name = name.trim();
    var t = findTool(name);
    if (!t) return '<span class="tlink plain">' + esc(name) + "</span>";
    return '<button class="tlink" data-tool="' + t.id + '">' + esc(name) + "</button>";
  }
  function linkList(s) {
    return String(s).split(/\s*,\s*/).map(toolLink).join(", ");
  }
  function linkSet(s) {
    return String(s).split(/\s*\+\s*/).map(function (part) {
      return part.split(/\s*또는\s*/).map(toolLink).join(" 또는 ");
    }).join(" + ");
  }

  /* ---------- 카드 ---------- */
  function priceTag(p) {
    var cls = p === "무료" ? "free" : p === "유료" ? "paid" : "";
    return '<span class="tag ' + cls + '">' + esc(p) + "</span>";
  }
  function koTag(k) {
    var label = k === "O" ? "한국어 지원" : k === "△" ? "한국어 일부" : "영어 위주";
    return '<span class="tag ' + (k === "O" ? "kr" : "") + '">' + label + "</span>";
  }
  function cmpBtn(t) {
    var on = cmp.indexOf(t.id) >= 0;
    return '<button class="cmp-btn' + (on ? " on" : "") + '" data-cmp="' + t.id + '" aria-pressed="' + on + '">' + (on ? "✓ 비교 중" : "+ 비교") + "</button>";
  }
  function card(t, label) {
    var on = SAVED.has(t.id);
    return '<article class="card click" data-tool="' + t.id + '">' +
      (label ? '<div class="label">' + esc(label) + "</div>" : "") +
      '<div class="tool-head"><div><div class="tool-name">' + esc(t.name) + '</div><div class="tool-cat">' + esc(t.cat) + " · " + esc(t.maker) + "</div></div>" +
      '<button class="star' + (on ? " on" : "") + '" data-star="' + t.id + '" aria-label="' + esc(t.name) + (on ? " 찜 해제" : " 찜하기") + '" aria-pressed="' + on + '">' + (on ? "★" : "☆") + "</button></div>" +
      '<div class="tool-when">' + esc(t.when) + "</div>" +
      '<div class="tool-feat">' + esc(t.feat) + "</div>" +
      '<div class="tags">' + priceTag(t.price) + koTag(t.ko) + '<span class="tag">' + esc(t.level) + '</span><span class="tag">' + esc(t.region) + "</span></div>" +
      '<div class="card-act">' + cmpBtn(t) + "</div></article>";
  }

  /* ---------- 상세 모달 ---------- */
  var modal = document.getElementById("modal");
  var lastFocus = null;
  var currentTool = null;
  /* 모달을 열기 전에 보던 자리 — 광고·포커스 때문에 뒤쪽 페이지가 튀어도 돌아옵니다. */
  var modalScrollY = 0;
  function keepPageY() {
    if (modal.hidden) modalScrollY = window.pageYOffset || 0;
  }
  var modalPrompts = [];
  var toolReturnHash = "#/";
  function pairCard(t, why, kind) {
    return '<button class="pair-card" data-tool="' + t.id + '" data-kind="' + kind + '">' +
      '<span class="pair-cat">' + esc(t.cat) + (t.region === "국내" ? " · 국내" : "") + "</span>" +
      '<span class="pair-name">' + esc(t.name) + "</span>" +
      '<span class="pair-why">' + esc(why) + "</span>" +
      '<span class="pair-tags">' + priceTag(t.price) + koTag(t.ko) + "</span>" +
      '<span class="pair-go">자세히 보기 →</span></button>';
  }
  function promptBlock(t) {
    var list = ENGAGE ? ENGAGE.prompts(t) : [];
    modalPrompts = list.slice();
    if (!list.length) return "";
    return '<h3 class="sec-h">바로 따라 해볼 첫 질문 3개</h3>' +
      '<p class="note">복사해서 ' + esc(t.name) + '에 그대로 붙여 넣어 보세요. 괄호 안은 내 상황으로 바꿔도 됩니다.</p>' +
      '<ol class="prompt-list">' + list.map(function (q, i) {
        return '<li class="prompt"><p>' + esc(q) + '</p><button class="btn sm copy" data-copy-prompt="' + i + '" aria-label="' + (i + 1) + '번째 질문 복사">복사</button></li>';
      }).join("") + "</ol>";
  }
  function openTool(id) {
    var t = T.filter(function (x) {
      return x.id === +id;
    })[0];
    if (!t) return;
    keepPageY();
    currentTool = t;
    lastFocus = document.activeElement;
    var on = SAVED.has(t.id);
    var part = ENGAGE ? ENGAGE.partners(t, T) : [];
    var alts = ENGAGE ? ENGAGE.alternatives(t, T, part.map(function (p) { return p.tool.id; })) : [];
    document.getElementById("modalBody").innerHTML =
      '<div class="tool-head"><div><div class="tool-cat">' + esc(t.cat) + '</div><h2 id="mTitle" style="margin:2px 0">' + esc(t.name) + '</h2></div><button class="icon-btn" data-close aria-label="닫기">닫기</button></div>' +
      '<p style="margin:10px 0 0">' + esc(t.when) + "</p>" +
      '<dl class="dl">' +
      "<dt>주요 기능</dt><dd>" + esc(t.feat) + "</dd>" +
      "<dt>추천 대상</dt><dd>" + esc(t.target.join(", ")) + "</dd>" +
      "<dt>요금</dt><dd>" + esc(t.price) + (t.price === "부분무료" ? ' <span class="note">(무료로 시작, 많이 쓰면 유료)</span>' : "") + "</dd>" +
      "<dt>한국어</dt><dd>" + (t.ko === "O" ? "지원" : t.ko === "△" ? "일부 지원" : "영어 위주") + "</dd>" +
      "<dt>난이도</dt><dd>" + esc(t.level) + "</dd>" +
      "<dt>운영사</dt><dd>" + esc(t.maker) + " (" + esc(t.region) + ")</dd>" +
      "<dt>등록일</dt><dd>" + esc(t.added) + "</dd></dl>" +
      '<div class="row"><a class="btn pri" href="' + esc(t.url) + '" target="_blank" rel="noopener noreferrer">공식 사이트 열기</a>' +
      '<button class="btn' + (on ? " on" : "") + '" data-star="' + t.id + '" aria-pressed="' + on + '">' + (on ? "★ 찜 해제" : "☆ 찜하기") + "</button>" +
      '<button class="btn' + (cmp.indexOf(t.id) >= 0 ? " on" : "") + '" data-cmp="' + t.id + '">' + (cmp.indexOf(t.id) >= 0 ? "비교에서 빼기" : "비교에 담기") + "</button>" +
      (SHARE ? SHARE.control("tool", t.id, { label: "공유하기" }) : '<button class="btn" data-copy-link>링크 복사</button>') + "</div>" +
      promptBlock(t) +
      (part.length ? '<h3 class="sec-h">같이 쓰면 좋은 짝꿍 AI</h3><p class="note">' + esc(t.name) + '에서 만든 결과를 다음 단계로 넘겨 보세요.</p><div class="pair-grid">' +
        part.map(function (p) { return pairCard(p.tool, p.why, "partner"); }).join("") + "</div>" : "") +
      (alts.length ? '<h3 class="sec-h">비슷한 무료·대체 AI</h3><p class="note">같은 분류에서 조건이 다를 때 바꿔 쓸 수 있는 서비스입니다.</p><div class="pair-grid">' +
        alts.map(function (p) { return pairCard(p.tool, p.why, "alternative"); }).join("") + "</div>" : "");
    modal.hidden = false;
    document.body.style.overflow = "hidden";
    var box = modal.querySelector(".modal-box");
    if (box) box.scrollTop = 0;
    var c = modal.querySelector("[data-close].icon-btn");
    /* 모달 안에서 포커스를 잡을 때 뒤쪽 페이지가 따라 스크롤되지 않게 합니다. */
    if (c) {
      try { c.focus({ preventScroll: true }); } catch (e) { c.focus(); }
    }
    if (location.hash.indexOf("#/tool/") !== 0) toolReturnHash = location.hash || "#/";
    if (location.hash !== "#/tool/" + t.id) history.replaceState(null, "", "#/tool/" + t.id);
    document.title = t.name + " 정보 | AI 대백과사전";
    /* 모달을 여는 사이 브라우저·광고 스크립트가 스크롤을 옮겼다면 보던 자리로 돌려 놓습니다. */
    if (Math.abs((window.pageYOffset || 0) - modalScrollY) > 2) scrollInstant(modalScrollY);
  }
  /* 종료된 서비스(#/tool/{id}) — 상세 정보 대신 종료 안내와 운영 중 대안을 보여 줍니다. */
  function openEnded(id) {
    var t = E.filter(function (x) { return x.id === +id; })[0];
    if (!t) return;
    keepPageY();
    currentTool = null;
    lastFocus = document.activeElement;
    var alts = T.filter(function (x) { return x.cat === t.cat; }).slice(0, 3);
    document.getElementById("modalBody").innerHTML =
      '<div class="tool-head"><div><div class="tool-cat">' + esc(t.cat) + '</div><h2 id="mTitle" style="margin:2px 0">' + esc(t.name) + ' <span class="tag ended">종료</span></h2></div><button class="icon-btn" data-close aria-label="닫기">닫기</button></div>' +
      '<div class="ended-banner"><b>종료된 서비스입니다</b><p>' + esc(t.when) + '</p></div>' +
      '<dl class="dl">' +
      "<dt>주요 기능</dt><dd>" + esc(t.feat) + "</dd>" +
      "<dt>운영사</dt><dd>" + esc(t.maker) + " (" + esc(t.region) + ")</dd>" +
      "<dt>서비스 확인일</dt><dd>" + esc(t.checked) + "</dd></dl>" +
      '<div class="row"><a class="btn pri" href="tools/' + esc(t.slug) + '.html">종료 기록 페이지 보기 →</a></div>' +
      '<p class="note">이 서비스는 종료되어 운영 중 목록·추천·비교에서 빠졌습니다. 같은 분류의 운영 중 대안은 아래에서 볼 수 있습니다.</p>' +
      (alts.length ? '<h3 class="sec-h">' + esc(t.cat) + ' 운영 중 대안</h3><div class="pair-grid">' +
        alts.map(function (x) { return pairCard(x, x.when, "alternative"); }).join("") + "</div>" : "");
    modal.hidden = false;
    document.body.style.overflow = "hidden";
    var box = modal.querySelector(".modal-box");
    if (box) box.scrollTop = 0;
    var c = modal.querySelector("[data-close].icon-btn");
    if (c) {
      try { c.focus({ preventScroll: true }); } catch (e) { c.focus(); }
    }
    if (location.hash.indexOf("#/tool/") !== 0) toolReturnHash = location.hash || "#/";
    if (location.hash !== "#/tool/" + t.id) history.replaceState(null, "", "#/tool/" + t.id);
    document.title = t.name + " (종료) 정보 | AI 대백과사전";
    if (Math.abs((window.pageYOffset || 0) - modalScrollY) > 2) scrollInstant(modalScrollY);
  }
  function closeModal() {
    modal.hidden = true;
    document.body.style.overflow = "";
    currentTool = null;
    if (location.hash.indexOf("#/tool/") === 0) {
      history.replaceState(null, "", toolReturnHash);
      var back = toolReturnHash.replace(/^#\/?/, "").split("?")[0] || "home";
      document.title = TITLES[back] ? TITLES[back] + " | AI 대백과사전" : HOME_TITLE_;
    }
    /* 닫을 때 페이지 위치는 그대로 두고(모달을 열 때도 움직이지 않았습니다) 포커스만 돌려줍니다. */
    if (lastFocus) {
      try { lastFocus.focus({ preventScroll: true }); } catch (e) { lastFocus.focus(); }
    }
    /* 스크롤을 잠그는 사이 위치가 초기화된 경우(일부 브라우저·광고 삽입)까지 복구합니다. */
    if (Math.abs((window.pageYOffset || 0) - modalScrollY) > 2) scrollInstant(modalScrollY);
  }

  function refreshSavedLabels() {
    var n = SAVED.count();
    document.querySelectorAll("[data-saved-count]").forEach(function (el) {
      var kind = el.getAttribute("data-saved-count");
      if (kind === "nav") {
        el.textContent = n ? String(n) : "";
        el.hidden = !n;
      } else if (kind === "chip") {
        var on = el.getAttribute("aria-pressed") === "true";
        el.textContent = "⭐ 찜한 AI만 보기 (" + n + ")";
        el.classList.toggle("on", on);
      } else {
        el.textContent = "⭐ 찜한 AI (" + n + ")";
      }
    });
  }

  /* ---------- 화면: 홈 ---------- */
  function viewHome() {
    var free = count(T, function (t) {
      return t.price !== "유료";
    });
    var kr = count(T, function (t) {
      return t.region === "국내";
    });
    var quick = D.needs.slice(0).filter(function (n, i) {
      return [0, 1, 5, 11, 17, 20, 25, 29, 32, 36].indexOf(i) >= 0;
    });
    var cats = CAT_ORDER.map(function (c) {
      var list = T.filter(function (t) {
        return t.cat === c;
      });
      return '<a class="card cat-card" href="#/tools?cat=' + encodeURIComponent(c) + '"><h3>' + esc(c) + '</h3><div class="n">' + list.length + "개</div>" +
        '<div class="ex">' + esc(CAT_DESC[c] || "") + "</div>" +
        '<div class="ex">' + esc(list.slice(0, 4).map(function (t) {
          return t.name;
        }).join(", ")) + "</div></a>";
    }).join("");
    main.innerHTML =
      '<section class="hero"><h1>하고 싶은 일로 찾는 AI 대백과사전</h1>' +
      '<p class="lead">공개된 운영 중 AI 서비스 ' + T.length + "개를 " + CAT_ORDER.length + "개 분류로 정리했습니다." + (E.length ? " 서비스가 종료된 " + E.length + "개는 기록 페이지로 따로 보관합니다(전체 등재 " + (T.length + E.length) + "개)." : "") + " 이름이나 하고 싶은 일을 검색하거나, 몇 가지 질문에 답하고 추천을 받아 보세요.</p>" +
      '<form class="search" id="homeSearch" role="search"><input id="homeQ" type="search" placeholder="예: 챗지피티, 누끼, 피피티, 회의록처럼 편한 말로" aria-label="AI 검색"><button class="btn pri" type="submit">검색</button></form>' +
      '<p class="note home-search-tip">‘지피티’, ‘누끼’, ‘공짜 그림’, ‘회의 받아쓰기’처럼 일상어로 찾아도 됩니다. 띄어쓰기와 대소문자는 상관없어요.</p>' +
      '<div class="row"><a class="btn" href="#/finder">질문에 답하고 추천받기</a><a class="btn pri" href="#/quiz">1분 AI 조합 테스트</a><a class="btn" href="#/mbti">🧬 MBTI AI 테스트</a><a class="btn" href="#/compare">AI 나란히 비교</a><a class="btn" href="#/saved" data-saved-count="link">⭐ 찜한 AI (0)</a><a class="btn" href="#/guide">니즈별 가이드 보기</a>' +
      (SHARE ? SHARE.control("site", null, { label: "사이트 공유" }) : "") + "</div>" +
      '<div class="stats"><div class="stat"><b>' + T.length + '</b><span>운영 중 AI</span></div>' + (E.length ? '<div class="stat"><b>' + E.length + '</b><span>종료(기록)</span></div>' : '') + '<div class="stat"><b>' + CAT_ORDER.length + '</b><span>분류</span></div>' +
      '<div class="stat"><b>' + free + '</b><span>무료로 시작 가능</span></div><div class="stat"><b>' + kr + '</b><span>국내 서비스</span></div>' +
      '<div class="stat"><b>' + D.needs.length + "</b><span>니즈별 추천</span></div></div></section>" +
      '<h2>자주 찾는 일</h2><div class="chips">' + quick.map(function (n) {
        return '<a class="chip" href="#/finder?task=' + encodeURIComponent(n.task) + '">' + esc(n.task) + "</a>";
      }).join("") + "</div>" +
      "<h2>분류별로 보기</h2><div class=\"grid cats\">" + cats + "</div>" +
      '<h2>나에게 맞는 기본 세트</h2><div class="grid">' + D.sets.map(function (s) {
        return '<div class="card"><h3>' + esc(s.type) + "</h3><div>" + linkSet(s.set) + "</div></div>";
      }).join("") + "</div>" +
      '<h2>1분이면 끝나는 AI 조합 테스트</h2><div class="grid">' +
      '<a class="card promo" href="#/quiz"><h3>나에게 맞는 AI 3종 세트</h3><div class="note">네 가지만 고르면 메인 추천·작업 보조·무료 대안을 골라 드리고, 왜 맞는지도 설명해 드립니다.</div><span class="promo-more">테스트 시작하기 →</span></a>' +
      '<a class="card promo" href="#/balance"><h3>🧠 AI 성향 밸런스 게임</h3><div class="note">여섯 번 고르면 내 AI 성향 타입과 어울리는 AI 3종을 알려 드립니다. 1분이면 끝나요.</div><span class="promo-more">게임 시작하기 →</span></a>' +
      '<a class="card promo" href="#/mbti"><h3>🧬 MBTI별 나만의 AI</h3><div class="note">15개의 질문에 답하면 16가지 MBTI 유형 중 내 AI 활용 스타일, 성향 비율, 찰떡 AI 3종을 알려 드립니다. 결과는 링크로 공유할 수 있어요.</div><span class="promo-more">내 유형 알아보기 →</span></a>' +
      '<a class="card promo" href="#/saver"><h3>💸 내 AI 구독료 절약 계산기</h3><div class="note">유료로 쓰는 AI를 체크하면 한 달·1년 구독료와 무료 대안으로 바꿨을 때 아끼는 돈을 계산해 드립니다.</div><span class="promo-more">계산해 보기 →</span></a>' +
      '<a class="card promo" href="#/compare"><h3>AI 나란히 비교하기</h3><div class="note">요금·한국어·난이도·추천 상황을 2~3개 나란히 놓고 한 표에서 비교합니다.</div><span class="promo-more">비교해 보기 →</span></a>' +
      "</div>" +
      (N.length ? '<h2>AI 소식·팁</h2><p class="note" style="margin-top:-6px">새로 나온 AI 기능과 활용법에 대한 최신 소식을 발 빠르게 소개합니다. <a href="#/news">전체 글 보기 →</a></p><div class="news-grid">' + N.slice(0, 3).map(newsCard).join("") + "</div>" : "");
    document.getElementById("homeSearch").addEventListener("submit", function (e) {
      e.preventDefault();
      location.hash = "#/tools?q=" + encodeURIComponent(document.getElementById("homeQ").value.trim());
    });
  }

  /* ---------- 화면: 전체 목록 ---------- */
  var FILTERS = [
    { key: "cat", label: "분류", field: "cat", opts: function () { return CAT_ORDER; } },
    { key: "price", label: "요금", field: "price", opts: function () { return ["무료", "부분무료", "유료"]; } },
    { key: "ko", label: "한국어", field: "ko", opts: function () { return ["O", "△", "X"]; }, name: { "O": "지원", "△": "일부", "X": "영어 위주" } },
    { key: "level", label: "난이도", field: "level", opts: function () { return ["입문", "중급", "고급"]; } },
    { key: "region", label: "국내/해외", field: "region", opts: function () { return ["국내", "해외"]; } },
    { key: "target", label: "추천 대상", field: "target", opts: function () { return TARGETS; } }
  ];
  function parseQuery(qs) {
    var o = {};
    (qs || "").split("&").forEach(function (p) {
      if (!p) return;
      var kv = p.split("=");
      o[decodeURIComponent(kv[0])] = decodeURIComponent((kv[1] || "").replace(/\+/g, " "));
    });
    return o;
  }
  function matchFilters(t, st) {
    for (var j = 0; j < FILTERS.length; j++) {
      var f = FILTERS[j];
      var sel = st[f.key];
      if (!sel || !sel.length) continue;
      var v = t[f.field];
      var ok = Array.isArray(v) ? v.some(function (x) { return sel.indexOf(x) >= 0; }) : sel.indexOf(v) >= 0;
      if (!ok) return false;
    }
    return true;
  }
  var redrawList = null;
  function viewTools(params, savedOnly) {
    var st = { q: params.q || "", sort: params.sort || "default" };
    FILTERS.forEach(function (f) {
      st[f.key] = params[f.key] ? params[f.key].split("|") : [];
    });
    main.innerHTML =
      "<h1>" + (savedOnly ? "⭐ 내가 찜한 AI" : "전체 AI 목록") + "</h1>" +
      '<p class="lead">' + (savedOnly ? "찜한 AI는 이 브라우저에 저장되어 다음에 올 때도 그대로 남습니다. 별표를 다시 누르면 빠집니다." : "왼쪽 조건을 고르면 바로 걸러집니다. 카드를 누르면 자세한 정보가 나옵니다. 운영 중인 AI만 보이며, 서비스가 종료되어 목록에서 뺀 " + E.length + "개는 기록 페이지에 보관되어 있습니다.") + "</p>" +
      '<div class="layout"><aside class="side" id="side" aria-label="필터"></aside><section>' +
      '<div class="toolbar"><input id="q" type="search" placeholder="이름·기능·편한 말로 검색 (예: 챗지피티, 누끼, 피피티, 회의록)" value="' + esc(st.q) + '" aria-label="검색">' +
      '<select id="sort" aria-label="정렬"><option value="default">관련도·분류순</option><option value="name">이름순</option><option value="free">무료 우선</option><option value="easy">쉬운 순</option><option value="recent">최근 등록순</option></select>' +
      '<button class="btn filter-toggle" id="ft">필터</button><button class="btn" id="reset">초기화</button></div>' +
      '<div class="saved-row"><button class="chip saved-chip' + (savedOnly ? " on" : "") + '" id="savedChip" data-saved-count="chip" aria-pressed="' + savedOnly + '">⭐ 찜한 AI만 보기 (' + SAVED.count() + ')</button>' +
      (savedOnly ? '<a class="note saved-back" href="#/tools">전체 목록으로 돌아가기</a>' : '<span class="note">카드 오른쪽 ☆를 누르면 나만의 AI 함에 담깁니다.</span>') + "</div>" +
      '<div class="search-hint" id="sHint" hidden></div>' +
      '<div class="ended-note" id="endedNote" hidden></div>' +
      '<div class="count" id="count"></div><div class="grid" id="list"></div></section></div>';
    document.getElementById("sort").value = st.sort;
    function baseList() {
      return savedOnly ? T.filter(function (t) { return SAVED.has(t.id); }) : T;
    }

    function drawSide() {
      document.getElementById("side").innerHTML = FILTERS.map(function (f) {
        return "<h3>" + f.label + "</h3>" + f.opts().map(function (o) {
          var c = count(baseList(), function (t) {
            var v = t[f.field];
            return Array.isArray(v) ? v.indexOf(o) >= 0 : v === o;
          });
          if (!c) return "";
          return '<label class="chk"><input type="checkbox" data-f="' + f.key + '" value="' + esc(o) + '"' + (st[f.key].indexOf(o) >= 0 ? " checked" : "") + ">" +
            esc(f.name ? f.name[o] : o) + '<span class="c">' + c + "</span></label>";
        }).join("");
      }).join("");
    }
    function popChips() {
      var kw = SEARCH ? SEARCH.popular : [];
      return '<div class="chips kw-chips">' + kw.map(function (k) {
        return '<button class="chip" data-kw="' + esc(k) + '">' + esc(k) + "</button>";
      }).join("") + "</div>";
    }
    function drawHint(search) {
      var box = document.getElementById("sHint");
      if (!box) return;
      var html = "";
      if (search) {
        var parts = [];
        search.tokens.forEach(function (tok) {
          var h = search.hints[tok];
          if (!h) return;
          var terms = Object.keys(h).sort(function (a, b) { return h[b] - h[a]; }).slice(0, 3);
          if (terms.length) parts.push("<b>" + esc(tok) + "</b> → " + terms.map(esc).join(" · "));
        });
        if (parts.length) html += '<p class="search-syn">이렇게도 찾았어요 — ' + parts.join(" &nbsp;|&nbsp; ") + "</p>";
        if (search.count && search.relaxed) html += '<p class="search-syn">‘' + esc(search.tokens.join(" ")) + "’에 딱 맞는 AI가 없어, 일부만 맞는 결과도 함께 보여 드립니다.</p>";
        if (!search.count) html += '<p class="search-syn">이런 말로 다시 찾아보세요.</p>' + popChips();
      }
      box.innerHTML = html;
      box.hidden = !html;
    }
    function draw() {
      var base = baseList();
      var search = st.q && SEARCH ? SEARCH.scoreMap(base, st.q) : null;
      var rank = search ? search.map : null;
      var list = base.filter(function (t) {
        if (rank && !rank[t.id]) return false;
        return matchFilters(t, st);
      });
      var lv = { "입문": 0, "중급": 1, "고급": 2 };
      var pr = { "무료": 0, "부분무료": 1, "유료": 2 };
      if (rank && st.sort === "default") {
        list.sort(function (a, b) {
          var x = rank[a.id], y = rank[b.id];
          return (y.matched - x.matched) || (y.score - x.score) || (a.id - b.id);
        });
      } else if (st.sort === "name") list.sort(function (a, b) { return a.name.localeCompare(b.name, "ko"); });
      else if (st.sort === "free") list.sort(function (a, b) { return pr[a.price] - pr[b.price] || a.id - b.id; });
      else if (st.sort === "easy") list.sort(function (a, b) { return lv[a.level] - lv[b.level] || a.id - b.id; });
      else if (st.sort === "recent") list.sort(function (a, b) { return b.added.localeCompare(a.added) || b.id - a.id; });
      document.getElementById("count").textContent = list.length + "개 / 운영 중 " + base.length + "개" + (E.length ? " (종료 " + E.length + "개는 목록 제외)" : "") + (rank && st.sort === "default" ? " · 관련도 높은 순" : "");
      drawHint(search);
      var en = document.getElementById("endedNote");
      if (en) {
        var em = savedOnly ? [] : endedMatches(st.q);
        if (em.length) {
          en.innerHTML = '<b>종료된 서비스</b> — ' + em.map(function (t) {
            return '<a href="tools/' + esc(t.slug) + '.html">' + esc(t.name) + " (종료) 기록 보기</a>";
          }).join(" · ") + "";
          en.hidden = false;
        } else { en.innerHTML = ""; en.hidden = true; }
      }
      document.getElementById("list").innerHTML = list.length ? list.map(function (t) { return card(t); }).join("") :
        '<div class="empty">' + (savedOnly && !base.length ? "아직 찜한 AI가 없습니다.<br>마음에 드는 AI의 ☆ 버튼을 눌러 나만의 AI 함을 채워 보세요.<br><a class=\"btn pri\" href=\"#/tools\" style=\"margin-top:12px;display:inline-block\">전체 목록 둘러보기</a>" : (search ? "조건에 맞는 AI가 없습니다. 다른 말로 검색하거나 조건을 줄여 보세요." : "조건에 맞는 AI가 없습니다. 조건을 줄여 보세요.")) + "</div>";
      var qs = [];
      if (st.q) qs.push("q=" + encodeURIComponent(st.q));
      if (st.sort !== "default") qs.push("sort=" + st.sort);
      FILTERS.forEach(function (f) {
        if (st[f.key].length) qs.push(f.key + "=" + encodeURIComponent(st[f.key].join("|")));
      });
      var h = "#/" + (savedOnly ? "saved" : "tools") + (qs.length ? "?" + qs.join("&") : "");
      if (location.hash !== h) history.replaceState(null, "", h);
    }
    drawSide();
    redrawList = function () { drawSide(); draw(); };
    draw();
    function bindKw(el) {
      if (!el) return;
      el.addEventListener("click", function (e) {
        var b = e.target.closest("[data-kw]");
        if (!b) return;
        st.q = b.getAttribute("data-kw");
        var qEl = document.getElementById("q");
        if (qEl) qEl.value = st.q;
        draw();
      });
    }
    bindKw(document.getElementById("sHint"));
    bindKw(document.getElementById("list"));
    document.getElementById("side").addEventListener("change", function (e) {
      var k = e.target.getAttribute("data-f");
      if (!k) return;
      var v = e.target.value;
      var arr = st[k];
      if (e.target.checked) arr.push(v);
      else arr.splice(arr.indexOf(v), 1);
      draw();
    });
    var timer;
    document.getElementById("q").addEventListener("input", function (e) {
      clearTimeout(timer);
      timer = setTimeout(function () {
        st.q = e.target.value.trim();
        draw();
      }, 150);
    });
    document.getElementById("sort").addEventListener("change", function (e) {
      st.sort = e.target.value;
      draw();
    });
    document.getElementById("ft").addEventListener("click", function () {
      document.getElementById("side").classList.toggle("open");
    });
    document.getElementById("reset").addEventListener("click", function () {
      location.hash = savedOnly ? "#/saved?r=" + Date.now() : "#/tools?r=" + Date.now();
    });
    document.getElementById("savedChip").addEventListener("click", function () {
      var qs = [];
      if (st.q) qs.push("q=" + encodeURIComponent(st.q));
      FILTERS.forEach(function (f) {
        if (st[f.key].length) qs.push(f.key + "=" + encodeURIComponent(st[f.key].join("|")));
      });
      track("saved_filter", { on: !savedOnly, count: SAVED.count() });
      location.hash = "#/" + (savedOnly ? "tools" : "saved") + (qs.length ? "?" + qs.join("&") : "");
    });
  }

  /* ---------- 화면: 니즈별 가이드 ---------- */
  function viewGuide() {
    var groups = [];
    D.needs.forEach(function (n) {
      if (groups.indexOf(n.group) < 0) groups.push(n.group);
    });
    main.innerHTML = '<h1>니즈별 추천 가이드</h1><p class="lead">하고 싶은 일마다 1순위, 대안, 무료·국내 대안을 정리했습니다. 서비스 이름을 누르면 자세한 정보가 나옵니다.</p>' +
      '<div class="chips">' + groups.map(function (g, i) {
        return '<a class="chip" href="#g' + i + '" data-jump="g' + i + '">' + esc(g) + "</a>";
      }).join("") + "</div>" +
      groups.map(function (g, i) {
        var rows = D.needs.filter(function (n) { return n.group === g; });
        return '<h2 id="g' + i + '">' + esc(g) + '</h2><table class="resp"><thead><tr><th style="width:28%">하고 싶은 일</th><th>1순위</th><th>대안</th><th>무료·국내 대안</th></tr></thead><tbody>' +
          rows.map(function (n) {
            return '<tr><td data-h="하고 싶은 일"><a href="#/finder?task=' + encodeURIComponent(n.task) + '">' + esc(n.task) + '</a></td><td data-h="1순위"><b>' + linkList(n.first) +
              '</b></td><td data-h="대안">' + linkList(n.alt) + '</td><td data-h="무료·국내">' + linkList(n.free) + "</td></tr>";
          }).join("") + "</tbody></table>";
      }).join("");
  }

  /* ---------- 화면: 유형별 세트 ---------- */
  function viewSets() {
    main.innerHTML = '<h1>사용자 유형별 기본 세트</h1><p class="lead">처음 시작할 때 이 조합부터 써 보세요.</p><div class="grid">' +
      D.sets.map(function (s) {
        var key = s.type.replace("완전 ", "").replace("유튜버·", "").split("·")[0];
        return '<div class="card"><h3>' + esc(s.type) + "</h3><div>" + linkSet(s.set) + '</div><div class="tags"><a href="#/tools?target=' +
          encodeURIComponent(TARGETS.filter(function (x) { return norm(key).indexOf(norm(x)) >= 0 || norm(x).indexOf(norm(key)) >= 0; }).join("|")) + '">이 유형 추천 AI 모두 보기</a></div></div>';
      }).join("") + "</div>";
  }

  /* ---------- 화면: 추천받기 ---------- */
  function viewFinder(params) {
    var st = { who: params.who || "", task: params.task || "", free: params.free === "1", ko: params.ko === "1", easy: params.easy === "1" };
    var groups = [];
    D.needs.forEach(function (n) {
      if (groups.indexOf(n.group) < 0) groups.push(n.group);
    });
    function render() {
      main.innerHTML = '<h1>AI 추천받기</h1><p class="lead">세 가지 질문에 답하면 알맞은 AI를 순서대로 보여 드립니다.</p>' +
        '<form class="search finder-search" id="finderSearch" role="search"><input id="finderQ" type="search" placeholder="질문 대신 편한 말로 바로 검색 (예: 누끼, 피피티, 자소서)" aria-label="AI 검색"><button class="btn" type="submit">검색</button></form>' +
        '<div class="step"><div class="step-n">질문 1</div><h3>어떤 분이신가요?</h3><div class="chips">' +
        TARGETS.map(function (g) {
          return '<button class="chip' + (st.who === g ? " on" : "") + '" data-who="' + esc(g) + '">' + esc(g) + "</button>";
        }).join("") + "</div></div>" +
        '<div class="step"><div class="step-n">질문 2</div><h3>무엇을 하고 싶으신가요?</h3>' +
        groups.map(function (g) {
          return '<div style="margin:10px 0 4px" class="note">' + esc(g) + '</div><div class="chips">' +
            D.needs.filter(function (n) { return n.group === g; }).map(function (n) {
              return '<button class="chip' + (st.task === n.task ? " on" : "") + '" data-task="' + esc(n.task) + '">' + esc(n.task) + "</button>";
            }).join("") + "</div>";
        }).join("") + "</div>" +
        '<div class="step"><div class="step-n">질문 3</div><h3>꼭 필요한 조건이 있나요?</h3><div class="chips">' +
        '<button class="chip' + (st.free ? " on" : "") + '" data-opt="free">무료로 시작</button>' +
        '<button class="chip' + (st.ko ? " on" : "") + '" data-opt="ko">한국어 지원</button>' +
        '<button class="chip' + (st.easy ? " on" : "") + '" data-opt="easy">입문자용</button></div></div>' +
        '<div id="result"></div>';
      var fs = document.getElementById("finderSearch");
      if (fs) {
        fs.addEventListener("submit", function (e) {
          e.preventDefault();
          var v = document.getElementById("finderQ").value.trim();
          if (v) location.hash = "#/tools?q=" + encodeURIComponent(v);
        });
      }
      drawResult();
    }
    function ok(t) {
      if (st.free && t.price === "유료") return false;
      if (st.ko && t.ko !== "O") return false;
      if (st.easy && t.level !== "입문") return false;
      return true;
    }
    function drawResult() {
      var box = document.getElementById("result");
      var need = D.needs.filter(function (n) { return n.task === st.task; })[0];
      if (!need && !st.who) {
        box.innerHTML = '<div class="empty">질문 1이나 질문 2를 고르면 추천 결과가 여기에 나옵니다.</div>';
        return;
      }
      var out = [];
      var used = {};
      function push(name, label) {
        name.split(/\s*,\s*/).forEach(function (nm, i) {
          var t = findTool(nm);
          if (t && !used[t.id]) {
            used[t.id] = 1;
            out.push({ t: t, label: label, pass: ok(t) });
          }
        });
      }
      if (need) {
        push(need.first, "1순위");
        push(need.alt, "대안");
        push(need.free, "무료·국내 대안");
      }
      var cats = out.map(function (o) { return o.t.cat; });
      var extra = T.filter(function (t) {
        if (used[t.id] || !ok(t)) return false;
        if (st.who && t.target.indexOf(st.who) < 0) return false;
        return need ? cats.indexOf(t.cat) >= 0 : true;
      }).slice(0, need ? 6 : 12);
      var main1 = out.filter(function (o) { return o.pass; });
      var dropped = out.filter(function (o) { return !o.pass; });
      var html = '<h2>추천 결과' + (need ? ": " + esc(need.task) : "") + (st.who ? " · " + esc(st.who) : "") + "</h2>";
      if (need) {
        html += main1.length ? '<div class="rank">' + main1.map(function (o) { return card(o.t, o.label); }).join("") + "</div>" :
          '<div class="empty">고른 조건에 맞는 기본 추천이 없습니다. 아래 비슷한 AI를 확인하거나 조건을 줄여 보세요.</div>';
        if (dropped.length) html += '<p class="note">조건 때문에 빠진 추천: ' + dropped.map(function (o) {
          return '<button class="tlink" data-tool="' + o.t.id + '">' + esc(o.t.name) + "</button>";
        }).join(", ") + "</p>";
      }
      if (extra.length) html += "<h2>" + (need ? "같은 분야의 다른 선택지" : esc(st.who) + "에게 추천하는 AI") + '</h2><div class="grid">' + extra.map(function (t) { return card(t); }).join("") + "</div>";
      box.innerHTML = html;
      var qs = [];
      if (st.who) qs.push("who=" + encodeURIComponent(st.who));
      if (st.task) qs.push("task=" + encodeURIComponent(st.task));
      ["free", "ko", "easy"].forEach(function (k) { if (st[k]) qs.push(k + "=1"); });
      history.replaceState(null, "", "#/finder" + (qs.length ? "?" + qs.join("&") : ""));
    }
    render();
    main.onclick = function (e) {
      var b = e.target.closest("[data-who],[data-task],[data-opt]");
      if (!b) return;
      if (b.dataset.who != null) st.who = st.who === b.dataset.who ? "" : b.dataset.who;
      if (b.dataset.task != null) st.task = st.task === b.dataset.task ? "" : b.dataset.task;
      if (b.dataset.opt) st[b.dataset.opt] = !st[b.dataset.opt];
      var y = window.scrollY;
      render();
      scrollInstant(y);
      if (b.dataset.task != null && st.task) scrollSmoothToEl(document.getElementById("result"));
    };
  }

  /* ---------- 비교 ---------- */
  function renderCmpBar() {
    var bar = document.getElementById("cmpBar");
    if (!bar) return;
    var onCmp = location.hash.indexOf("#/compare") === 0;
    var items = cmp.map(byId).filter(Boolean);
    if (!items.length || onCmp) {
      bar.hidden = true;
      document.body.classList.remove("has-cmp");
      return;
    }
    bar.innerHTML = '<div class="cmp-bar-in"><div class="cmp-bar-list">' +
      '<span class="cmp-bar-label">비교 ' + items.length + "/" + MAX_CMP + "</span>" +
      items.map(function (t) {
        return '<span class="cmp-chip">' + esc(t.name) + '<button data-cmp-del="' + t.id + '" aria-label="' + esc(t.name) + ' 비교에서 빼기">×</button></span>';
      }).join("") +
      (items.length < 2 ? '<span class="cmp-hint">1개 더 담으면 비교표가 열립니다</span>' : "") +
      '</div><div class="cmp-bar-act">' +
      '<a class="btn pri' + (items.length < 2 ? " off" : "") + '" href="' + (items.length < 2 ? "#/compare" : "#/compare?ids=" + items.map(function (t) { return t.id; }).join(",")) + '" data-cmp-go aria-disabled="' + (items.length < 2) + '">비교하기</a>' +
      '<button class="btn" data-cmp-clear>비우기</button></div>' +
      '<p class="cmp-flash" hidden></p></div>';
    bar.hidden = false;
    document.body.classList.add("has-cmp");
  }
  function syncCmp() {
    document.querySelectorAll("[data-cmp]").forEach(function (b) {
      var on = cmp.indexOf(+b.getAttribute("data-cmp")) >= 0;
      b.classList.toggle("on", on);
      b.setAttribute("aria-pressed", on);
      if (b.classList.contains("cmp-btn")) b.textContent = on ? "✓ 비교 중" : "+ 비교";
      else if (b.classList.contains("btn")) b.textContent = on ? "비교에서 빼기" : "비교에 담기";
      else b.textContent = "×";
    });
    renderCmpBar();
  }
  function flashCmp(msg) {
    var el = document.querySelector("#cmpBar .cmp-flash");
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(flashCmp.t);
    flashCmp.t = setTimeout(function () { el.hidden = true; }, 2400);
  }
  function cmpSyncUrl() {
    if (location.hash.indexOf("#/compare") === 0) {
      history.replaceState(null, "", "#/compare" + (cmp.length ? "?ids=" + cmp.join(",") : ""));
      route();
      return true;
    }
    return false;
  }
  function cmpToggle(id) {
    id = +id;
    var i = cmp.indexOf(id);
    if (i >= 0) {
      cmp.splice(i, 1);
      track("compare_remove", { tool_id: id, count: cmp.length });
    } else {
      if (cmp.length >= MAX_CMP) {
        flashCmp("비교는 최대 " + MAX_CMP + "개까지 담을 수 있습니다. 하나를 빼고 담아 주세요.");
        return;
      }
      cmp.push(id);
      track("compare_add", { tool_id: id, count: cmp.length });
    }
    store.set("cmp", cmp);
    if (!cmpSyncUrl()) syncCmp();
  }
  function cmpClear() {
    cmp = [];
    store.set("cmp", cmp);
    if (!cmpSyncUrl()) syncCmp();
  }
  var PRESETS = [
    { label: "ChatGPT vs Claude vs Gemini", desc: "대화형 AI 3대장", names: ["ChatGPT", "Claude", "Gemini"] },
    { label: "Midjourney vs Gemini 이미지 vs Ideogram", desc: "이미지 생성", names: ["Midjourney", "Gemini 이미지(Nano Banana)", "Ideogram"] },
    { label: "Cursor vs Claude Code vs Windsurf", desc: "코딩·개발", names: ["Cursor", "Claude Code", "Windsurf"] },
    { label: "뤼튼 vs 에이닷올 vs 톡톡박사", desc: "한국어 무료", names: ["뤼튼(wrtn)", "에이닷올(A.ll)", "톡톡박사"] }
  ];
  function presetIds(p) {
    return p.names.map(function (n) {
      var t = findTool(n);
      return t ? t.id : null;
    }).filter(Boolean);
  }
  function presetChips() {
    return '<div class="presets">' + PRESETS.map(function (p, i) {
      var ids = presetIds(p);
      return '<a class="preset" href="#/compare?ids=' + ids.join(",") + '" data-preset="' + esc(p.label) + '"><b>' + esc(p.label) + '</b><span>' + esc(p.desc) + " · " + ids.length + "개</span></a>";
    }).join("") + "</div>";
  }
  function cmpIds(v) {
    return String(v || "").split(",").map(function (x) { return +x; }).filter(function (id) { return id && byId(id); }).slice(0, MAX_CMP);
  }
  function viewCompare(params) {
    if (params.ids) {
      cmp = cmpIds(params.ids);
      store.set("cmp", cmp);
    }
    var items = cmp.map(byId).filter(Boolean);
    track("compare_view", { ids: items.map(function (t) { return t.id; }).join(","), count: items.length });
    var html = '<h1>AI 나란히 비교하기</h1><p class="lead">카드의 <b>+ 비교</b> 버튼으로 2~3개를 담으면 분류·요금·한국어·난이도·추천 상황을 한 표에서 볼 수 있습니다.</p>';
    if (items.length < 2) {
      html += '<div class="empty">비교하려면 AI를 2개 이상 담아야 합니다. 지금 ' + items.length + "개 담겨 있습니다.<br><a class=\"btn pri\" href=\"#/tools\" style=\"margin-top:12px;display:inline-block\">전체 목록에서 고르기</a></div>";
    } else {
      var rows = [
        { k: "분류", f: function (t) { return esc(t.cat); } },
        { k: "요금제", f: function (t) { return esc(t.price) + (t.price === "부분무료" ? ' <span class="note">무료로 시작</span>' : ""); } },
        { k: "한국어 지원", f: function (t) { return t.ko === "O" ? "지원" : t.ko === "△" ? "일부 지원" : "영어 위주"; } },
        { k: "국내/해외", f: function (t) { return esc(t.region); } },
        { k: "난이도", f: function (t) { return esc(t.level); } },
        { k: "추천 상황", f: function (t) { return esc(t.when); } },
        { k: "핵심 특징", f: function (t) { return esc(t.feat); } },
        { k: "추천 대상", f: function (t) { return esc(t.target.join(", ")); } },
        { k: "공식 링크", f: function (t) { return '<a class="btn pri sm" href="' + esc(t.url) + '" target="_blank" rel="noopener noreferrer">' + esc(t.name) + " 열기</a>"; } }
      ];
      html += '<div class="cmp-services" aria-label="비교 중인 서비스"><span class="cmp-services-label">비교 중</span>' +
        items.map(function (t, i) {
          return '<span class="cmp-svc cmp-s' + i + '"><button class="cmp-svc-name tlink" data-tool="' + t.id + '">' + esc(t.name) + '</button><button class="cmp-x" data-cmp-del="' + t.id + '" aria-label="' + esc(t.name) + ' 비교에서 빼기">×</button></span>';
        }).join("") + "</div>" +
        '<div class="cmp-scroll"><table class="cmp-table"><thead><tr><th class="cmp-key">항목</th>' +
        items.map(function (t, i) {
          return '<th class="cmp-s' + i + '" scope="col"><div class="cmp-name"><button class="tlink" data-tool="' + t.id + '">' + esc(t.name) + '</button><button class="cmp-x" data-cmp-del="' + t.id + '" aria-label="' + esc(t.name) + ' 비교에서 빼기">×</button></div><div class="tool-cat">' + esc(t.maker) + "</div></th>";
        }).join("") + "</tr></thead><tbody>" +
        rows.map(function (r) {
          return '<tr><th class="cmp-key" scope="row">' + r.k + "</th>" + items.map(function (t, i) { return '<td class="cmp-s' + i + '" data-label="' + esc(t.name) + '">' + r.f(t) + "</td>"; }).join("") + "</tr>";
        }).join("") + "</tbody></table></div>" +
        '<div class="row">' + (SHARE ? SHARE.control("compare", null, { ids: items.map(function (t) { return t.id; }), label: "이 비교표 공유" }) : '<button class="btn" data-copy-link>이 비교표 링크 복사</button>') +
        '<a class="btn" href="#/tools">다른 AI 더 보기</a><button class="btn" data-cmp-clear>비교 비우기</button></div>';
    }
    html += '<h2>인기 비교 조합</h2><p class="note" style="margin-top:-6px">한 번 누르면 바로 그 조합으로 비교표가 열립니다.</p>' + presetChips();
    main.innerHTML = html;
  }

  /* ---------- 1분 조합 진단 ---------- */
  var QUIZ = [
    { key: "job", q: "요즘 AI로 가장 하고 싶은 일은?", hint: "가장 중요한 하나만 골라 주세요.", opts: [
      { v: "chat", label: "대화·글쓰기 (보고서·메일·요약)" },
      { v: "image", label: "이미지·영상 만들기" },
      { v: "work", label: "회의록·업무 자동화" },
      { v: "dev", label: "코딩·앱 만들기" },
      { v: "study", label: "공부·자료 조사" }
    ] },
    { key: "budget", q: "요금은 어떻게 쓰고 싶으세요?", hint: "나중에 바꿔도 됩니다.", opts: [
      { v: "free", label: "무료만 쓸래요" },
      { v: "mix", label: "무료로 시작하고, 필요하면 결제" },
      { v: "paid", label: "유료 결제도 괜찮아요" }
    ] },
    { key: "lang", q: "한국어가 얼마나 중요하세요?", hint: "한국어 지원 여부로 추천이 갈립니다.", opts: [
      { v: "ko", label: "한국어가 꼭 필요해요" },
      { v: "en", label: "영어도 괜찮아요" }
    ] },
    { key: "exp", q: "AI를 얼마나 써 보셨나요?", hint: "난이도를 맞추는 데 씁니다.", opts: [
      { v: "new", label: "이제 시작해요" },
      { v: "mid", label: "가끔 써 봤어요" },
      { v: "pro", label: "매일 씁니다" }
    ] }
  ];
  var JOB_LABEL = { chat: "대화·글쓰기", image: "이미지·영상", work: "회의록·업무 자동화", dev: "코딩·앱 만들기", study: "공부·자료 조사" };
  var BUDGET_LABEL = { free: "무료만", mix: "무료로 시작 후 필요 시 결제", paid: "유료 결제 가능" };
  var LANG_LABEL = { ko: "한국어 우선", en: "영어도 무관" };
  var EXP_LABEL = { new: "처음 시작", mid: "가끔 사용", pro: "매일 사용" };
  var ROLE = {
    chat: { main: ["ChatGPT", "Claude", "Gemini"], assist: ["NotebookLM", "릴리스(Lilys AI)", "Gamma"], free: ["에이닷올(A.ll)", "뤼튼(wrtn)", "Gemini"], why: "읽은 자료와 쓴 글을 다시 노트·발표자료로 정리할 때" },
    image: { main: ["Midjourney", "Gemini 이미지(Nano Banana)", "ChatGPT 이미지"], assist: ["Canva", "CapCut", "Vrew"], free: ["Ideogram", "Canva", "Leonardo.Ai"], why: "만든 이미지를 카드뉴스·영상으로 묶을 때" },
    work: { main: ["클로바노트", "ChatGPT", "Claude"], assist: ["Gamma", "Notion AI", "Zapier"], free: ["다글로", "Granola", "릴리스(Lilys AI)"], why: "정리한 회의 내용을 보고서·발표자료로 바꿀 때" },
    dev: { main: ["Cursor", "Claude Code", "GitHub Copilot"], assist: ["ChatGPT", "Claude", "Google AI Studio"], free: ["Google AI Studio", "GitHub Copilot", "Cursor"], why: "막힌 코드를 설명하고 오류를 찾을 때" },
    study: { main: ["NotebookLM", "Perplexity", "ChatGPT"], assist: ["릴리스(Lilys AI)", "SciSpace", "Consensus"], free: ["Perplexity", "Semantic Scholar", "NotebookLM"], why: "찾은 자료를 노트·논문 형태로 정리할 때" }
  };
  function parseR(r) {
    var p = String(r || "").split("-");
    if (p.length !== 4) return null;
    var o = { job: p[0], budget: p[1], lang: p[2], exp: p[3] };
    if (!ROLE[o.job] || !BUDGET_LABEL[o.budget] || !LANG_LABEL[o.lang] || !EXP_LABEL[o.exp]) return null;
    return o;
  }
  var LEVELS = { "입문": 0, "중급": 1, "고급": 2 };
  function quizPick(names, st, used) {
    var list = names.map(findTool).filter(function (t) { return t && !used[t.id]; });
    var tiers = [
      function (t) { return (st.budget !== "free" || t.price !== "유료") && (st.lang !== "ko" || t.ko !== "X"); },
      function (t) { return st.budget !== "free" || t.price !== "유료"; },
      function (t) { return st.lang !== "ko" || t.ko !== "X"; },
      function () { return true; }
    ];
    for (var i = 0; i < tiers.length; i++) {
      var cands = list.filter(tiers[i]);
      if (st.exp === "new") {
        cands = cands.slice(0).sort(function (a, b) { return LEVELS[a.level] - LEVELS[b.level]; });
      }
      if (cands.length) return { t: cands[0], relaxed: i };
    }
    return null;
  }
  function quizResult(st) {
    var used = {}, out = [];
    [["main", "메인 추천"], ["assist", "작업 보조"], ["free", "무료 대안"]].forEach(function (r) {
      var p = quizPick(ROLE[st.job][r[0]], st, used);
      if (p) {
        used[p.t.id] = 1;
        out.push({ role: r[1], t: p.t, relaxed: p.relaxed });
      }
    });
    return out;
  }
  function roleWhy(p, st) {
    var t = p.t;
    if (p.role === "메인 추천") return "주로 " + JOB_LABEL[st.job] + "에 쓰신다고 하셔서 메인으로 골랐습니다. " + esc(t.when) + ".";
    if (p.role === "작업 보조") return ROLE[st.job].why + " 이어 붙이면 결과물을 바로 손볼 수 있습니다. " + esc(t.when) + ".";
    if (st.budget === "free") return "돈을 들이지 않고 시작하고 싶다고 하셔서 무료 대안으로 넣었습니다. " + esc(t.when) + ".";
    return "예산이 빠듯할 때 바로 대신 쓸 수 있는 대안입니다. " + esc(t.when) + ".";
  }
  function whyText(st, picks) {
    var parts = [];
    var mainP = picks[0] || null;
    var freeP = picks[2] || null;
    if (mainP) parts.push("주로 <b>" + esc(JOB_LABEL[st.job]) + "</b>에 쓰신다고 하셔서 메인 추천은 <b>" + esc(mainP.t.name) + "</b>입니다.");
    if (st.budget === "free") parts.push("결제 없이 쓰고 싶다는 조건에 맞춰, 무료로 시작할 수 있는 서비스만 골랐습니다.");
    else if (st.budget === "paid") parts.push("값보다 결과물의 완성도를 우선할 수 있는 조합으로 짰습니다.");
    else parts.push("무료로 시작하되 아쉬울 때만 결제해도 되는 서비스로 짰습니다.");
    if (st.lang === "ko") parts.push("한국어 지원이 확실한 서비스를 앞에 두었습니다.");
    else parts.push("한국어 지원에 얽매이지 않고 성능이 좋은 쪽을 앞에 두었습니다.");
    if (st.exp === "new") parts.push("이제 시작하는 단계라면 난이도 '입문'인 것부터 손에 익히는 편이 좋습니다.");
    else if (st.exp === "pro") parts.push("매일 쓰신다면 단축키와 연동 기능이 있는 쪽으로 옮겨도 좋습니다.");
    if (freeP) parts.push("세 번째는 <b>" + esc(freeP.t.name) + "</b>입니다. 예산이 빠듯할 때 바로 대신 쓸 수 있는 대안입니다.");
    return parts.join(" ");
  }
  function viewQuiz(params) {
    var shared = parseR(params.r);
    if (shared) {
      drawQuizResult(shared, params.r, true);
      return;
    }
    var a = { job: "", budget: "", lang: "", exp: "" };
    var i = 0;
    track("quiz_start", {});
    function start() {
      i = 0;
      a = { job: "", budget: "", lang: "", exp: "" };
      drawStep();
    }
    function drawStep() {
      var q = QUIZ[i];
      var pct = Math.round((i / QUIZ.length) * 100);
      main.innerHTML = '<h1>1분 AI 조합 진단 테스트</h1>' +
        '<p class="lead">네 가지만 고르면 나에게 맞는 AI 3종 세트(메인 추천·작업 보조·무료 대안)를 골라 드립니다.</p>' +
        '<div class="quiz"><div class="quiz-top"><span class="step-n">질문 ' + (i + 1) + " / " + QUIZ.length + '</span><div class="quiz-track"><i style="width:' + pct + '%"></i></div></div>' +
        '<h2 class="quiz-q">' + esc(q.q) + '</h2><p class="note" style="margin-top:-8px">' + esc(q.hint) + "</p>" +
        '<div class="quiz-opts">' + q.opts.map(function (o) {
          return '<button class="quiz-opt" data-q="' + o.v + '"><span>' + esc(o.label) + '</span><b aria-hidden="true">→</b></button>';
        }).join("") + "</div>" +
        (i > 0 ? '<div class="row"><button class="btn" id="qBack">← 이전 질문</button></div>' : "") +
        '<p class="note" style="margin-top:18px">진행 중인 내용은 저장되지 않습니다. 마지막에 결과 링크를 복사해 두면 다시 볼 수 있습니다.</p></div>';
      main.onclick = function (e) {
        var b = e.target.closest("[data-q]");
        if (b) {
          a[q.key] = b.getAttribute("data-q");
          track("quiz_answer", { step: i + 1, key: q.key, value: a[q.key] });
          if (i < QUIZ.length - 1) {
            i++;
            drawStep();
          } else finish();
          return;
        }
        if (e.target.closest("#qBack") && i > 0) {
          i--;
          drawStep();
        }
      };
      /* 질문이 바뀔 때마다 화면 맨 위에서 시작합니다(휴대폰에서 짧아진 내용만큼
         브라우저가 맨 아래로 당기는 것을 막습니다). */
      scrollInstant(0);
    }
    function finish() {
      var r = [a.job, a.budget, a.lang, a.exp].join("-");
      history.replaceState(null, "", "#/quiz?r=" + r);
      track("quiz_complete", { r: r, job: a.job, budget: a.budget, lang: a.lang, exp: a.exp });
      drawQuizResult(a, r, false);
    }
    window.__quizGo = finish;
    start();
  }
  function drawQuizResult(st, r, fromLink) {
    var picks = quizResult(st);
    if (!picks.length) {
      main.innerHTML = '<h1>1분 AI 조합 진단 결과</h1><div class="empty">결과를 만들 수 없습니다. <a href="#/quiz">다시 해 보기</a></div>';
      return;
    }
    if (fromLink) track("quiz_view_shared", { r: r });
    var share = location.href.split("#")[0] + "#/quiz?r=" + r;
    var ids = picks.map(function (p) { return p.t.id; }).join(",");
    var relaxed = picks.filter(function (p) { return p.relaxed > 0; }).length;
    main.innerHTML = '<div class="quiz-result"><span class="step-n">진단 완료</span>' +
      '<h1>나의 AI 3종 세트</h1>' +
      '<p class="lead">' + esc(JOB_LABEL[st.job]) + " · " + esc(BUDGET_LABEL[st.budget]) + " · " + esc(LANG_LABEL[st.lang]) + " · " + esc(EXP_LABEL[st.exp]) + "</p>" +
      '<div class="rank">' + picks.map(function (p) {
        return '<article class="card pick"><div class="label">' + esc(p.role) + '</div>' +
          '<div class="tool-head"><div><div class="tool-name"><button class="tlink" data-tool="' + p.t.id + '">' + esc(p.t.name) + '</button></div><div class="tool-cat">' + esc(p.t.cat) + " · " + esc(p.t.maker) + "</div></div></div>" +
          '<div class="tool-when">' + roleWhy(p, st) + "</div>" +
          '<div class="tags">' + priceTag(p.t.price) + koTag(p.t.ko) + '<span class="tag">' + esc(p.t.level) + '</span><span class="tag">' + esc(p.t.region) + "</span></div>" +
          '<div class="card-act">' + cmpBtn(p.t) + "</div></article>";
      }).join("") + "</div>" +
      '<div class="why"><h2>왜 이 조합일까요?</h2><p>' + whyText(st, picks) + "</p>" +
      (relaxed ? '<p class="note">조건을 모두 만족하는 후보가 없어 일부 조건을 넓혀 골랐습니다. 카드의 요금·한국어 태그를 확인해 주세요.</p>' : "") + "</div>" +
      '<div class="row">' + (SHARE ? SHARE.control("quiz", null, { cls: "btn pri", label: "결과 공유하기" }) : '<button class="btn pri" data-copy-link>결과 링크 복사</button>') +
      '<a class="btn" href="#/compare?ids=' + ids + '" data-to-compare>이 조합 비교표로 보기</a>' +
      '<button class="btn" id="qAgain">다시 테스트</button></div>' +
      '<p class="note" style="margin-top:14px">결과 링크: ' + esc(share) + "</p></div>";
    syncCmp();
    main.onclick = function (e) {
      if (e.target.closest("[data-to-compare]")) {
        track("quiz_to_compare", { r: r, ids: ids });
        return;
      }
      if (e.target.closest("#qAgain")) {
        history.replaceState(null, "", "#/quiz");
        viewQuiz({});
      }
    };
    scrollInstant(0);
  }

  /* 진단 결과 공유 내용 — 주소(#/quiz?r=...)의 답변으로 3종 세트를 다시 계산해 담습니다. */
  if (SHARE && SHARE.register) {
    SHARE.register("quiz", function () {
      var parts = location.hash.replace(/^#\/?/, "").split("?");
      if (parts[0] !== "quiz") return null;
      var r = parseQuery(parts[1]).r;
      var st = parseR(r);
      if (!st) return null;
      var picks = quizResult(st);
      if (!picks.length) return null;
      return {
        title: "나의 AI 3종 세트 — " + JOB_LABEL[st.job] + " 조합 | AI 대백과사전",
        text: picks.map(function (p) { return p.role + " " + p.t.name; }).join(" · ") +
          " (" + BUDGET_LABEL[st.budget] + " · " + LANG_LABEL[st.lang] + ")",
        url: location.href.split("#")[0] + "#/quiz?r=" + r
      };
    });
  }

  /* ---------- 🧠 AI 성향 밸런스 게임 ---------- */
  /* 마지막으로 본 결과 — 공유 버튼이 이 값을 씁니다(#/balance?t=...). */
  var balanceAns = "";
  function viewBalance(params) {
    if (!FUN) {
      main.innerHTML = '<h1>AI 성향 밸런스 게임</h1><div class="empty">게임을 불러오지 못했습니다. 새로고침한 뒤 다시 시도해 주세요.</div>';
      return;
    }
    var B = FUN.BALANCE;
    var shared = params.t ? B.parse(params.t) : null;
    if (shared) {
      drawBalanceResult(shared.join(""), true);
      return;
    }
    var i = 0;
    var ans = [];
    track("balance_start", {});
    function drawStep() {
      var q = B.questions[i];
      var pct = Math.round((i / B.size) * 100);
      main.innerHTML = '<h1>🧠 AI 성향 밸런스 게임</h1>' +
        '<p class="lead">여섯 번 고르면 내 AI 성향 타입과 어울리는 AI 3종을 알려 드립니다. 정답은 없으니 끌리는 쪽을 눌러 주세요.</p>' +
        '<div class="quiz bal"><div class="quiz-top"><span class="step-n">질문 ' + (i + 1) + " / " + B.size + '</span><div class="quiz-track"><i style="width:' + pct + '%"></i></div></div>' +
        '<h2 class="quiz-q">' + esc(q.q) + '</h2><p class="note" style="margin-top:-8px">' + esc(q.hint) + '</p>' +
        '<div class="bal-grid">' + q.opts.map(function (o, k) {
          return '<button class="bal-opt" data-bal="' + o.v + '"><span class="bal-key" aria-hidden="true">' + (k === 0 ? "A" : "B") + '</span><span class="bal-text">' + esc(o.label) + "</span></button>";
        }).join("") + "</div>" +
        (i > 0 ? '<div class="row"><button class="btn" id="balBack">← 이전 질문</button></div>' : "") +
        '<p class="note" style="margin-top:18px">답은 저장되지 않습니다. 마지막에 나오는 결과 링크를 복사해 두면 다시 볼 수 있어요.</p></div>';
      main.onclick = function (e) {
        var b = e.target.closest("[data-bal]");
        if (b) {
          ans[i] = b.getAttribute("data-bal");
          track("balance_answer", { step: i + 1, value: ans[i] });
          if (i < B.size - 1) {
            i++;
            drawStep();
          } else {
            var t = B.encode(ans);
            history.replaceState(null, "", "#/balance?t=" + t);
            track("balance_complete", { t: t });
            drawBalanceResult(t, false);
          }
          return;
        }
        if (e.target.closest("#balBack") && i > 0) {
          i--;
          drawStep();
        }
      };
      scrollInstant(0);
    }
    drawStep();
  }
  function drawBalanceResult(t, fromLink) {
    var B = FUN.BALANCE;
    var r = B.result(t);
    if (!r) {
      main.innerHTML = '<h1>AI 성향 밸런스 게임</h1><div class="empty">결과를 읽을 수 없습니다. <a href="#/balance">다시 해 보기</a></div>';
      return;
    }
    balanceAns = r.ans;
    if (fromLink) track("balance_view_shared", { t: r.ans });
    var picks = r.type.tools.map(findTool).filter(Boolean);
    var ids = picks.map(function (x) { return x.id; }).join(",");
    var maxScore = r.max || 1;
    var second = r.top.length > 1 ? r.top[1] : null;
    var close = r.tie || (second && r.max - second.score <= 1);
    var link = (SHARE ? SHARE.base() : location.href.split("#")[0]) + "#/balance?t=" + r.ans;
    main.innerHTML = '<div class="quiz-result bal-result"><span class="step-n">성향 발견</span>' +
      '<h1><span class="bal-emoji" aria-hidden="true">' + r.type.emoji + "</span> " + esc(r.type.name) + "</h1>" +
      '<p class="lead">' + esc(r.type.tag) + "</p>" +
      '<div class="bal-desc"><p>' + esc(r.type.desc) + '</p><p class="bal-tip"><b>오늘 하나만 해 본다면</b> ' + esc(r.type.tip) + "</p></div>" +
      '<div class="bal-map"><h2>내 성향 지도</h2>' + r.top.map(function (s) {
        return '<div class="bal-bar"><span class="bal-bar-name">' + s.type.emoji + " " + esc(s.type.name) + '</span><div class="bal-bar-track"><i style="width:' + Math.max(6, Math.round((s.score / maxScore) * 100)) + '%"></i></div><b>' + s.score + "점</b></div>";
      }).join("") + (close && second ? '<p class="note">' + (r.tie
        ? '<b>' + esc(second.type.emoji + " " + second.type.name) + "</b> 성향과 동점이에요. 두 성향의 AI를 섞어 쓰면 딱 맞습니다."
        : "1점 차로 <b>" + esc(second.type.emoji + " " + second.type.name) + "</b> 기질도 함께 있어요. 두 성향의 AI를 섞어 쓰면 딱 맞습니다.") + "</p>" : "") + "</div>" +
      '<h2>이 성향에 어울리는 AI 3종</h2><p class="note" style="margin-top:-6px">카드를 누르면 자세한 설명과 바로 써 볼 첫 질문 3개가 나옵니다.</p>' +
      '<div class="rank">' + picks.map(function (x, k) {
        return card(x, ["1순위", "2순위", "3순위"][k] || "");
      }).join("") + "</div>" +
      '<div class="row">' + (SHARE ? SHARE.control("balance", null, { cls: "btn pri", label: "내 성향 공유하기" }) : '<button class="btn pri" data-copy-link>결과 링크 복사</button>') +
      (picks.length > 1 ? '<a class="btn" href="#/compare?ids=' + ids + '" data-bal-compare>3종 나란히 비교</a>' : "") +
      '<a class="btn" href="#/saver">내 구독료도 계산해 보기</a>' +
      '<button class="btn" id="balAgain">다시 해 보기</button></div>' +
      '<p class="note" style="margin-top:14px">결과 링크: ' + esc(link) + "</p></div>";
    syncCmp();
    main.onclick = function (e) {
      if (e.target.closest("[data-bal-compare]")) {
        track("balance_to_compare", { t: r.ans, ids: ids });
        return;
      }
      if (e.target.closest("#balAgain")) {
        history.replaceState(null, "", "#/balance");
        viewBalance({});
      }
    };
    scrollInstant(0);
  }

  /* ---------- 💸 내 AI 구독료 절약 계산기 ---------- */
  var saverKeys = [];
  function viewSaver(params) {
    if (!FUN) {
      main.innerHTML = '<h1>내 AI 구독료 절약 계산기</h1><div class="empty">계산기를 불러오지 못했습니다. 새로고침한 뒤 다시 시도해 주세요.</div>';
      return;
    }
    var S = FUN.SAVER;
    saverKeys = S.parseKeys(params.s || "");
    var rows = S.subs.map(function (s) {
      var on = saverKeys.indexOf(s.key) >= 0;
      return '<button type="button" class="sub-row' + (on ? " on" : "") + '" data-sub="' + s.key + '" aria-pressed="' + on + '">' +
        '<span class="sub-chk" aria-hidden="true">' + (on ? "✓" : "") + "</span>" +
        '<span class="sub-main"><b>' + esc(s.name) + '</b><span class="sub-cat">' + esc(s.cat) + "</span></span>" +
        '<span class="sub-price"><b>' + esc(s.usdText) + '</b><span>약 ' + esc(s.krwText) + "</span></span></button>";
    }).join("");
    main.innerHTML = '<h1>💸 내 AI 구독료 절약 계산기</h1>' +
      '<p class="lead">지금 쓰고 있거나 고민 중인 유료 AI를 체크해 보세요. 한 달·1년 구독료와, 무료·부분무료 대안으로 바꿨을 때 아낄 수 있는 돈을 바로 계산해 드립니다.</p>' +
      '<div class="saver-layout"><section><h2>유료로 쓰고 있는 AI</h2><p class="note" style="margin-top:-8px">체크할 때마다 오른쪽(휴대폰은 아래) 합계가 바뀝니다. 요금은 2026년 12월 기준 월 결제 대표 요금제입니다.</p>' +
      '<div class="sub-list">' + rows + "</div></section>" +
      '<aside class="saver-sum" id="saverSum"></aside></div>' +
      '<div id="saverAlts"></div>';
    drawSaverSum();
    drawSaverAlts();
    if (saverKeys.length) {
      var s0 = S.summary(saverKeys);
      track("saver_calculate", { count: s0.count, monthly_krw: s0.krwMonthly, yearly_krw: s0.krwYearly, keys: saverKeys.join(","), source: "link" });
    } else {
      track("saver_view", { count: 0 });
    }
    main.onclick = function (e) {
      var b = e.target.closest("[data-sub]");
      if (b) {
        toggleSub(b.getAttribute("data-sub"));
        return;
      }
      var cmp = e.target.closest("[data-saver-compare]");
      if (cmp) track("saver_to_compare", { key: cmp.getAttribute("data-saver-compare"), count: saverKeys.length });
    };
  }
  function toggleSub(key) {
    var S = FUN.SAVER;
    var i = saverKeys.indexOf(key);
    if (i >= 0) saverKeys.splice(i, 1);
    else saverKeys.push(key);
    saverKeys = S.parseKeys(saverKeys);
    var s = S.summary(saverKeys);
    document.querySelectorAll("[data-sub]").forEach(function (b) {
      var on = saverKeys.indexOf(b.getAttribute("data-sub")) >= 0;
      b.classList.toggle("on", on);
      b.setAttribute("aria-pressed", on);
      var chk = b.querySelector(".sub-chk");
      if (chk) chk.textContent = on ? "✓" : "";
    });
    history.replaceState(null, "", "#/saver" + (saverKeys.length ? "?s=" + saverKeys.join(",") : ""));
    track("saver_calculate", { count: s.count, monthly_krw: s.krwMonthly, yearly_krw: s.krwYearly, keys: saverKeys.join(","), source: "toggle" });
    drawSaverSum();
    drawSaverAlts();
  }
  function drawSaverSum() {
    var S = FUN.SAVER;
    var box = document.getElementById("saverSum");
    if (!box) return;
    var s = S.summary(saverKeys);
    box.innerHTML = '<div class="sum-card"><div class="sum-head">체크한 구독 <b>' + s.count + "개</b></div>" +
      (s.count
        ? '<div class="sum-big">지금 한 달 <b>' + S.won(s.krwMonthly) + "</b></div>" +
          '<div class="sum-line">1년이면 <b>' + S.won(s.krwYearly) + "</b> · " + esc(s.usdText) + '/월</div>' +
          '<div class="sum-save"><span class="sum-save-tag">무료 대안으로 바꾸면</span><b>월 ' + S.won(s.saveMonthly) + " · 연 " + S.won(s.saveYearly) + "</b><span>하루 " + S.won(s.perDay) + "씩 아끼는 셈</span></div>" +
          '<p class="note">바꿨을 때의 최대 금액이에요. 무료 한도나 기능 차이 때문에 실제로는 일부만 아낄 수도 있습니다.</p>'
        : '<div class="sum-empty">구독을 하나 이상 체크하면 계산이 시작됩니다. 지금은 0원이에요.</div>') +
      (SHARE ? SHARE.control("saver", null, { cls: "btn pri", label: s.count ? "절약 결과 공유" : "이 계산기 공유" }) : "") +
      '<p class="note">환율 ' + S.fmt(S.rate) + "원/달러로 계산한 대략 금액입니다. 실제 결제액은 환율·부가세에 따라 달라집니다.</p></div>";
  }
  function drawSaverAlts() {
    var S = FUN.SAVER;
    var box = document.getElementById("saverAlts");
    if (!box) return;
    var s = S.summary(saverKeys);
    if (!s.count) {
      box.innerHTML = "";
      return;
    }
    var allIds = [];
    box.innerHTML = '<h2>체크한 구독의 무료·부분무료 대안</h2><p class="note" style="margin-top:-6px">카드를 누르면 자세한 설명과 바로 써 볼 첫 질문 3개가 나옵니다. 이름은 AI 대백과사전에 등록된 서비스입니다.</p>' +
      s.items.map(function (it) {
        var alts = it.alts.map(findTool).filter(Boolean);
        var ids = alts.map(function (t) { return t.id; });
        ids.forEach(function (id) {
          if (allIds.indexOf(id) < 0) allIds.push(id);
        });
        return '<article class="saver-alt"><div class="saver-alt-head"><div><b>' + esc(it.sub.name) + '</b><span class="tool-cat">' + esc(it.sub.cat) + "</span></div>" +
          '<span class="tag paid">' + esc(it.sub.usdText) + " · 약 " + esc(it.sub.krwText) + "/월</span></div>" +
          '<p class="note">이 구독을 그만두면 월 ' + S.won(it.krw) + "을 아낄 수 있어요. 대신 쓸 수 있는 무료 대안입니다.</p>" +
          '<div class="pair-grid">' + alts.map(function (t) { return pairCard(t, t.when, "saver"); }).join("") + "</div>" +
          (ids.length > 1 ? '<div class="row"><a class="btn sm" href="#/compare?ids=' + ids.slice(0, MAX_CMP).join(",") + '" data-saver-compare="' + it.key + '">대안 나란히 비교</a></div>' : "") +
          "</article>";
      }).join("") +
      '<div class="row">' + (allIds.length > 1 ? '<a class="btn pri" href="#/compare?ids=' + allIds.slice(0, MAX_CMP).join(",") + '" data-saver-compare="all">대안 ' + Math.min(allIds.length, MAX_CMP) + '개 한 표에서 비교</a>' : "") +
      '<a class="btn" href="#/balance">내 AI 성향도 알아보기</a></div>';
  }

  /* ---------- 🧬 MBTI별 나만의 AI ---------- */
  var mbtiLast = { t: "", s: "" };
  function viewMbti(params) {
    if (!FUN || !FUN.MBTI) {
      main.innerHTML = '<h1>🧬 MBTI별 나만의 AI</h1><div class="empty">테스트를 불러오지 못했습니다. 새로고침한 뒤 다시 시도해 주세요.</div>';
      return;
    }
    var M = FUN.MBTI;
    var t = String(params.t || "").trim().toUpperCase();
    if (t) {
      if (M.typeOf(t)) {
        drawMbtiResult(t, params.s || "", true);
        return;
      }
      main.innerHTML = '<div class="empty"><h1>🧬 MBTI별 나만의 AI</h1><p>알 수 없는 유형이에요. 테스트를 다시 해 보면 나에게 딱 맞는 유형을 찾아 드릴게요.</p><a class="btn pri" href="#/mbti">테스트 시작하기</a></div>';
      main.onclick = null;
      return;
    }
    startMbtiQuiz();
  }
  function startMbtiQuiz() {
    var M = FUN.MBTI;
    var i = 0;
    var ans = [];
    var busy = false;
    track("mbti_start", { size: M.size });
    function finish() {
      var answers = M.encode(ans);
      var r = M.result(answers);
      if (!r) return;
      history.replaceState(null, "", "#/mbti?t=" + r.code + "&s=" + r.s);
      track("mbti_complete", { t: r.code, s: r.s });
      drawMbtiResult(r.code, r.s, false);
    }
    function drawStep() {
      var q = M.questions[i];
      var pct = Math.round(((i + 1) / M.size) * 100);
      var prev = ans[i];
      main.innerHTML =
        '<div class="mbti-quiz-wrap">' +
        '<span class="mbti-badge">🧬 MBTI별 나만의 AI</span>' +
        '<h1>나에게 맞는 AI는 어떤 성격일까?</h1>' +
        '<p class="lead">15개의 양자택일 질문이에요. 정답은 없으니 손이 먼저 가는 쪽을 눌러 주세요. 마지막에 16가지 MBTI 유형 중 내 스타일과 찰떡 AI 3종을 알려 드립니다.</p>' +
        '<div class="quiz mbti-quiz">' +
        '<div class="quiz-top"><span class="step-n">질문 ' + (i + 1) + ' / ' + M.size + '</span>' +
        '<div class="quiz-track mbti-track"><i style="width:' + pct + '%"></i></div><span class="mbti-progress">' + pct + '%</span></div>' +
        '<div class="mbti-step">' +
        '<h2 class="quiz-q">' + esc(q.q) + '</h2>' +
        '<p class="note mbti-hint">' + esc(q.hint) + '</p>' +
        '<div class="mbti-opts">' + q.opts.map(function (o, k) {
          var on = prev === o.v;
          return '<button type="button" class="mbti-opt' + (on ? " on" : "") + '" data-mbti-opt="' + o.v + '" aria-pressed="' + on + '">' +
            '<span class="mbti-opt-key" aria-hidden="true">' + (k === 0 ? "A" : "B") + '</span>' +
            '<span class="mbti-opt-text">' + esc(o.label) + '</span></button>';
        }).join("") + '</div></div>' +
        '<div class="mbti-nav">' +
        (i > 0 ? '<button type="button" class="btn" id="mbtiBack">← 이전 질문</button>' : '<span></span>') +
        '<span class="note">답은 저장되지 않아요. 결과는 링크로 복사해 언제든 다시 볼 수 있어요.</span>' +
        '</div></div></div>';
      main.onclick = function (e) {
        var b = e.target.closest && e.target.closest("[data-mbti-opt]");
        if (b) {
          if (busy) return;
          var v = b.getAttribute("data-mbti-opt");
          ans[i] = v;
          track("mbti_answer", { step: i + 1, value: v });
          busy = true;
          document.querySelectorAll("[data-mbti-opt]").forEach(function (x) {
            var chosen = x === b;
            x.classList.toggle("on", chosen);
            x.setAttribute("aria-pressed", chosen);
          });
          b.classList.add("picked");
          setTimeout(function () {
            busy = false;
            if (location.hash.split("?")[0] !== "#/mbti") return;
            if (i < M.size - 1) {
              i++;
              drawStep();
            } else {
              finish();
            }
          }, 150);
          return;
        }
        if (e.target.closest && e.target.closest("#mbtiBack") && i > 0 && !busy) {
          i--;
          track("mbti_back", { step: i + 1 });
          drawStep();
        }
      };
      /* 다음 질문도 항상 맨 위부터 보이게 합니다. */
      scrollInstant(0);
    }
    drawStep();
  }
  function drawMbtiResult(code, sRaw, fromLink) {
    var M = FUN.MBTI;
    var r = M.byType(code, sRaw);
    if (!r) {
      main.innerHTML = '<h1>🧬 MBTI별 나만의 AI</h1><div class="empty">결과를 읽을 수 없습니다. <a href="#/mbti">다시 해 보기</a></div>';
      return;
    }
    mbtiLast = { t: r.code, s: r.s };
    if (fromLink) track("mbti_view_shared", { t: r.code, s: r.s || "type" });
    var picks = r.type.tools.map(findTool).filter(Boolean);
    var ids = picks.map(function (x) { return x.id; }).join(",");
    var match = r.match;
    var base = SHARE ? SHARE.base() : location.href.split("#")[0];
    var link = base + "#/mbti?t=" + r.code + (r.s ? "&s=" + r.s : "");
    var share = M.share(r.code, r.s, base);
    var axesHTML = r.axes.map(function (a) {
      var leftOn = a.dominant === a.left;
      return '<div class="mbti-axis" data-axis="' + a.key + '">' +
        '<div class="mbti-axis-head">' +
        '<span class="mbti-axis-side' + (leftOn ? " on" : "") + '"><b>' + a.left + '</b>' + esc(a.leftName) + ' <em>' + a.leftPct + '%</em></span>' +
        '<span class="mbti-axis-label">' + esc(a.label) + '</span>' +
        '<span class="mbti-axis-side right' + (leftOn ? "" : " on") + '"><em>' + a.rightPct + '%</em>' + esc(a.rightName) + ' <b>' + a.right + '</b></span>' +
        '</div>' +
        '<div class="mbti-axis-bar" role="img" aria-label="' + esc(a.leftName) + ' ' + a.leftPct + '%, ' + esc(a.rightName) + ' ' + a.rightPct + '%">' +
        '<span class="mbti-seg left" style="width:' + a.leftPct + '%"></span>' +
        '<span class="mbti-seg right" style="width:' + a.rightPct + '%"></span>' +
        '</div></div>';
    }).join("");
    var allTypes = M.types.map(function (t) {
      return '<button type="button" class="mbti-type-chip' + (t.key === r.code ? " on" : "") + '" data-mbti-preview="' + t.key + '" title="' + esc(t.name) + '">' +
        '<span aria-hidden="true">' + t.emoji + '</span><b>' + t.key + '</b></button>';
    }).join("");
    main.innerHTML =
      '<div class="mbti-result mbti-grp-' + r.family + '">' +
      '<section class="mbti-hero">' +
      '<div class="mbti-hero-top"><span class="mbti-emoji" aria-hidden="true">' + r.type.emoji + '</span>' +
      '<div><span class="mbti-code">' + r.code + '</span><h1>' + r.code + ' · ' + esc(r.type.name) + '</h1>' +
      '<p class="mbti-tag">' + esc(r.type.tag) + '</p></div></div>' +
      '<div class="mbti-chips"><span>' + esc(r.familyName) + '</span><span>' + esc(match.emoji + ' 찰떡 짝꿍 ' + match.key) + '</span><span>추천 AI ' + picks.length + '종</span></div>' +
      '</section>' +
      '<section class="mbti-panel">' +
      '<h2>🧭 나의 4가지 성향 지도</h2>' +
      '<div class="mbti-axes">' + axesHTML + '</div>' +
      (r.approx ? '<p class="mbti-approx">유형만 담긴 링크라서 축 비율은 유형 기준(60:40)으로 보여요. 테스트를 해 보면 나의 실제 비율로 결과를 만들 수 있어요.</p>' : '') +
      '</section>' +
      '<section class="mbti-panel mbti-style">' +
      '<h2>🤖 나의 AI 활용 스타일</h2>' +
      '<p>' + esc(r.type.desc) + '</p>' +
      '<p class="mbti-tip"><b>오늘 바로 써먹는 팁</b>' + esc(r.type.tip) + '</p>' +
      '</section>' +
      '<h2>🎯 나에게 딱 맞는 AI 3종</h2>' +
      '<p class="note" style="margin-top:-6px">카드를 누르면 자세한 설명과 바로 써 볼 첫 질문 3개가 나옵니다.</p>' +
      '<div class="rank">' + picks.map(function (x, k) {
        return card(x, ["1순위", "2순위", "3순위"][k] || "");
      }).join("") + '</div>' +
      '<div class="row mbti-actions">' +
      (SHARE ? SHARE.control("mbti", null, { cls: "btn pri", label: "내 결과 공유하기" }) : '<button class="btn pri" data-copy-link>결과 링크 복사</button>') +
      '<button type="button" class="btn" id="mbtiCopyText">📋 결과 텍스트 복사</button>' +
      (picks.length > 1 ? '<a class="btn" href="#/compare?ids=' + ids + '" data-mbti-compare>AI 3종 나란히 비교</a>' : "") +
      '<button type="button" class="btn" id="mbtiAgain">🔄 다시 해 보기</button>' +
      '</div>' +
      '<p class="note mbti-link-note">결과 링크: ' + esc(link) + '</p>' +
      '<section class="mbti-panel mbti-match">' +
      '<h2>💞 찰떡 짝꿍 MBTI</h2>' +
      '<p class="note" style="margin-top:-4px">성향이 서로를 채워 주는 조합이에요. 눌러서 상대 유형의 결과를 미리 볼 수 있어요.</p>' +
      '<button type="button" class="mbti-match-card" data-mbti-preview="' + match.key + '">' +
      '<span class="mbti-match-emoji" aria-hidden="true">' + match.emoji + '</span>' +
      '<span class="mbti-match-main"><span class="mbti-match-code">' + match.key + ' · ' + esc(match.name) + '</span>' +
      '<span class="mbti-match-tag">' + esc(match.tag) + '</span></span>' +
      '<span class="mbti-match-go">결과 미리보기 →</span></button>' +
      '</section>' +
      '<section class="mbti-panel">' +
      '<h2>🪞 다른 유형도 구경하기</h2>' +
      '<p class="note" style="margin-top:-4px">친구·가족에게 물어보고 서로의 유형을 비교해 보세요.</p>' +
      '<div class="mbti-type-grid">' + allTypes + '</div>' +
      '</section>' +
      '</div>';
    syncCmp();
    main.onclick = function (e) {
      var prev = e.target.closest && e.target.closest("[data-mbti-preview]");
      if (prev) {
        var to = prev.getAttribute("data-mbti-preview");
        if (to === r.code) return;
        track("mbti_match_click", { from: r.code, to: to });
        location.hash = "#/mbti?t=" + to;
        return;
      }
      if (e.target.closest && e.target.closest("#mbtiCopyText")) {
        track("mbti_copy_text", { t: r.code });
        var done = function (ok) {
          toast(ok ? "결과 문구를 복사했습니다" : "복사가 막혀 있어요. 결과 링크를 길게 눌러 복사해 주세요");
        };
        if (SHARE && SHARE.copy) SHARE.copy(share.fullText, done);
        else copyText(share.fullText, "결과 문구를 복사했습니다");
        return;
      }
      if (e.target.closest && e.target.closest("#mbtiAgain")) {
        track("mbti_restart", { from: r.code });
        history.replaceState(null, "", "#/mbti");
        viewMbti({});
        return;
      }
      if (e.target.closest && e.target.closest("[data-mbti-compare]")) {
        track("mbti_to_compare", { t: r.code, ids: ids });
      }
    };
    scrollInstant(0);
  }

  /* 즐길거리 공유 내용 — 화면의 마지막 상태(결과·체크한 구독)로 만듭니다. */
  if (SHARE && SHARE.register) {
    SHARE.register("balance", function () {
      if (!FUN) return null;
      var t = balanceAns;
      if (!t) {
        var parts = location.hash.replace(/^#\/?/, "").split("?");
        if (parts[0] === "balance") t = parseQuery(parts[1]).t || "";
      }
      return FUN.BALANCE.share(t, SHARE.base());
    });
    SHARE.register("saver", function () {
      if (!FUN) return null;
      var keys = saverKeys.slice();
      if (!keys.length) {
        var parts = location.hash.replace(/^#\/?/, "").split("?");
        if (parts[0] === "saver") keys = FUN.SAVER.parseKeys(parseQuery(parts[1]).s);
      }
      return FUN.SAVER.share(keys, SHARE.base());
    });
    SHARE.register("mbti", function () {
      if (!FUN || !FUN.MBTI) return null;
      var t = mbtiLast.t;
      var s = mbtiLast.s;
      if (!t) {
        var parts = location.hash.replace(/^#\/?/, "").split("?");
        if (parts[0] === "mbti") {
          var qp = parseQuery(parts[1]);
          t = String(qp.t || "").trim().toUpperCase();
          s = qp.s || "";
        }
      }
      return FUN.MBTI.share(t, s, SHARE.base());
    });
  }

  /* ---------- AI 소식·팁 ---------- */
  function fmtDate(d) {
    return String(d || "").replace(/-/g, ".");
  }
  function newsCard(a) {
    return '<a class="card news-card" href="#/news?id=' + encodeURIComponent(a.id) + '">' +
      '<div class="news-meta"><span class="tag kr">' + esc(a.cat) + "</span><span>" + esc(fmtDate(a.date)) + "</span>" + (a.minutes ? "<span>· " + a.minutes + "분</span>" : "") + "</div>" +
      "<h3>" + esc(a.title) + "</h3>" +
      '<p class="news-sum">' + esc(a.summary) + "</p>" +
      '<span class="promo-more">읽어 보기 →</span></a>';
  }
  function newsBlock(b) {
    if (!b) return "";
    if (b.type === "h") return "<h2>" + esc(b.text) + "</h2>";
    if (b.type === "ul") return "<ul>" + (b.items || []).map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>";
    if (b.type === "tip") return '<div class="tip">' + esc(b.text) + "</div>";
    if (b.type === "img") {
      if (!b.src) return "";
      var dim = (b.w ? ' width="' + esc(b.w) + '"' : "") + (b.h ? ' height="' + esc(b.h) + '"' : "");
      return '<figure class="art-fig"><img src="' + esc(String(b.src).replace(/^\/+/, "")) + '" alt="' + esc(b.alt || "") + '"' + dim + ' loading="lazy" decoding="async">' + (b.caption ? "<figcaption>" + esc(b.caption) + "</figcaption>" : "") + "</figure>";
    }
    if (b.type === "table") {
      var head = Array.isArray(b.head) ? b.head : [];
      var rows = Array.isArray(b.rows) ? b.rows.filter(Array.isArray) : [];
      var cols = head.map(function (h) { return '<th scope="col">' + esc(h == null ? "" : h) + "</th>"; }).join("");
      var body = rows.map(function (r) {
        return '<tr><th scope="row">' + esc(r[0] == null ? "" : r[0]) + "</th>" + r.slice(1).map(function (c, i) { return '<td data-label="' + esc(head[i + 1] == null ? "" : head[i + 1]) + '">' + esc(c == null ? "" : c) + "</td>"; }).join("") + "</tr>";
      }).join("");
      return '<div class="table-wrap"><table class="tbl tbl-art">' + (b.caption ? "<caption>" + esc(b.caption) + "</caption>" : "") + "<thead><tr>" + cols + "</tr></thead><tbody>" + body + "</tbody></table></div>";
    }
    return "<p>" + esc(b.text) + "</p>";
  }
  function viewNews(params) {
    if (params.id) {
      var found = N.filter(function (x) { return x.id === params.id; })[0];
      if (found) {
        viewArticle(found);
        return;
      }
    }
    track("news_list", { count: N.length });
    main.innerHTML = '<h1>AI 소식·팁</h1><p class="lead">새로 나온 AI 기능과 활용법에 대한 최신 소식을 발 빠르게 소개합니다.</p>' +
      (N.length ? '<div class="news-grid">' + N.map(newsCard).join("") + "</div>" : '<div class="empty">아직 등록된 글이 없습니다.</div>') +
      '<div class="row"><a class="btn pri" href="#/quiz">1분 조합 테스트 해보기</a><a class="btn" href="#/compare">AI 나란히 비교</a></div>';
  }
  function artCompareCard(a) {
    var ids = ENGAGE ? ENGAGE.articleCompare(a.tools, findTool, MAX_CMP) : [];
    if (ids.length < 2) return "";
    var items = ids.map(byId).filter(Boolean);
    var more = (a.tools || []).length - ids.length;
    return '<a class="cmp-promo" href="#/compare?ids=' + ids.join(",") + '" data-art-compare="' + esc(a.id) + '">' +
      '<span class="cmp-promo-tag">이 글 속 AI 나란히 비교하기</span>' +
      '<span class="cmp-promo-name">' + items.map(function (t) { return esc(t.name); }).join(' <b class="vs">vs</b> ') + "</span>" +
      '<span class="cmp-promo-note">' + items.length + '개 서비스의 요금·한국어·난이도·추천 상황을 한 표에서 비교합니다.' + (more > 0 ? " 이 글에 나온 AI " + (ids.length + more) + "개 중 " + ids.length + "개를 담았습니다." : "") + "</span>" +
      '<span class="cmp-promo-go">비교표 바로가기 →</span></a>';
  }
  function nextReadBlock(a) {
    var list = ENGAGE ? ENGAGE.nextArticles(N, a, 2) : [];
    if (!list.length) return "";
    return '<section class="next-read"><h2>다음 읽을 글</h2><p class="note">이 글에서 이어 읽기 좋은 두 편을 골랐습니다.</p><div class="next-grid">' +
      list.map(function (x) {
        return '<a class="card next-card" href="#/news?id=' + encodeURIComponent(x.id) + '" data-next-read="' + esc(a.id) + '">' +
          '<div class="news-meta"><span class="tag kr">' + esc(x.cat) + '</span><span>' + esc(fmtDate(x.date)) + '</span>' + (x.minutes ? "<span>· 약 " + x.minutes + "분</span>" : "") + "</div>" +
          "<h3>" + esc(x.title) + '</h3><p class="news-sum">' + esc(x.summary) + "</p>" +
          '<span class="promo-more">이어 읽기 →</span></a>';
      }).join("") + "</div></section>";
  }
  function viewArticle(a) {
    track("news_view", { id: a.id, cat: a.cat });
    /* 검색·공유용 고정 주소(정적 페이지). 공유 버튼도 이 주소를 씁니다(assets/share.js). */
    var staticHref = "news/" + encodeURIComponent(a.id) + ".html";
    main.innerHTML = '<article class="article">' +
      '<div class="news-meta"><span class="tag kr">' + esc(a.cat) + "</span><span>" + esc(fmtDate(a.date)) + "</span>" + (a.minutes ? "<span>· 약 " + a.minutes + "분</span>" : "") + "</div>" +
      "<h1>" + esc(a.title) + "</h1>" +
      '<p class="lead">' + esc(a.summary) + "</p>" +
      '<div class="article-body">' + (a.body || []).map(newsBlock).join("") + "</div>" +
      (a.tools && a.tools.length ? '<div class="rel"><h3>이 글에 나온 AI 바로가기</h3><div class="chips">' + a.tools.map(function (n) { return toolLink(n); }).join("") + "</div></div>" : "") +
      artCompareCard(a) +
      '<div class="row">' + (SHARE ? SHARE.control("news", a.id, { label: "이 글 공유" }) : '<button class="btn" data-copy-link>이 글 링크 복사</button>') +
      '<a class="btn" href="#/news">목록으로</a></div>' +
      '<p class="note">이 글의 고정 주소: <a href="' + staticHref + '" data-static-news="' + esc(a.id) + '">' + esc("news/" + a.id + ".html") + "</a> — 검색·공유에 쓰는 페이지입니다. <a href=\"#/news\">AI 소식·팁 전체 보기</a></p>" +
      "</article>" +
      nextReadBlock(a);
  }

  /* ---------- 라우터 ---------- */
  var TITLES = { home: "", tools: "전체 AI 목록", guide: "니즈별 AI 가이드", sets: "유형별 AI 세트", finder: "AI 추천받기", saved: "내가 찜한 AI", quiz: "1분 AI 조합 진단 테스트", balance: "AI 성향 밸런스 게임", saver: "내 AI 구독료 절약 계산기", mbti: "MBTI별 나만의 AI", compare: "AI 나란히 비교", news: "AI 소식·팁" };
  var HOME_TITLE_ = "AI 대백과사전 | AI 추천·AI 비교·무료 AI 사이트 모음";
  function route() {
    var h = location.hash.replace(/^#\/?/, "");
    if (/^g\d+$/.test(h)) return;
    var parts = h.split("?");
    var page = parts[0] || "home";
    var params = parseQuery(parts[1]);
    main.onclick = null;
    redrawList = null;
    if (!modal.hidden && page.indexOf("tool/") !== 0) {
      modal.hidden = true;
      document.body.style.overflow = "";
      currentTool = null;
    }
    var titles = TITLES;
    var pageTitle = "";
    if (page === "tools") viewTools(params, false);
    else if (page === "saved") viewTools(params, true);
    else if (page === "guide") viewGuide();
    else if (page === "sets") viewSets();
    else if (page === "finder") viewFinder(params);
    else if (page === "quiz") viewQuiz(params);
    else if (page === "balance") viewBalance(params);
    else if (page === "saver") viewSaver(params);
    else if (page === "mbti") viewMbti(params);
    else if (page === "compare") viewCompare(params);
    else if (page === "news") viewNews(params);
    else if (page.indexOf("tool/") === 0) {
      var tid = page.split("/")[1];
      var tt = T.filter(function (x) { return x.id === +tid; })[0] || E.filter(function (x) { return x.id === +tid; })[0];
      pageTitle = tt ? tt.name + (tt.status === "종료" ? " (종료)" : "") + " 정보" : "";
      if (!document.getElementById("homeSearch")) viewHome();
      if (T.some(function (x) { return x.id === +tid; })) openTool(tid);
      else openEnded(tid);
    } else {
      page = "home";
      viewHome();
    }
    document.title = pageTitle ? pageTitle + " | AI 대백과사전" : (titles[page] ? titles[page] + " | AI 대백과사전" : HOME_TITLE_);
    document.querySelectorAll("[data-nav]").forEach(function (a) {
      a.classList.toggle("on", a.getAttribute("data-nav") === page);
    });
    syncCmp();
    refreshSavedLabels();
    /* 화면(탭·목록·칼럼·비교표·결과)이 바뀌면 언제나 새 화면의 본문 위쪽에서 시작합니다.
       이전 위치를 그대로 두면 내용이 짧아진 만큼 브라우저가 맨 아래로 당겨 버립니다.
       상세 모달(#/tool/…)은 화면을 덮기만 하므로 뒤쪽 페이지 위치를 건드리지 않습니다. */
    if (page.indexOf("tool/") !== 0) {
      var anchor = page === "finder" && params.task ? document.getElementById("result") : null;
      if (anchor && anchor.getBoundingClientRect().top > topPad()) scrollToEl(anchor);
      else scrollInstant(0);
    }
    if (page !== "home") track("page_view", { page_title: document.title, page_location: location.href });
  }

  /* ---------- 공통 이벤트 ---------- */
  document.addEventListener("click", function (e) {
    var cmpBtnEl = e.target.closest("[data-cmp]");
    if (cmpBtnEl) {
      e.preventDefault();
      e.stopPropagation();
      cmpToggle(cmpBtnEl.getAttribute("data-cmp"));
      return;
    }
    var cmpDel = e.target.closest("[data-cmp-del]");
    if (cmpDel) {
      e.preventDefault();
      e.stopPropagation();
      cmpToggle(cmpDel.getAttribute("data-cmp-del"));
      return;
    }
    if (e.target.closest("[data-cmp-clear]") || e.target.closest("[data-cmp-clear-all]")) {
      e.preventDefault();
      e.stopPropagation();
      cmpClear();
      return;
    }
    var cmpGo = e.target.closest("[data-cmp-go]");
    if (cmpGo && cmpGo.getAttribute("aria-disabled") === "true") {
      e.preventDefault();
      flashCmp("비교하려면 AI를 2개 이상 담아야 합니다.");
      return;
    }
    var preset = e.target.closest("[data-preset]");
    if (preset) track("compare_preset", { label: preset.getAttribute("data-preset") });
    /* 공유 모듈을 불러오지 못했을 때 쓰는 대체 링크 복사 버튼 */
    if (e.target.closest("[data-copy-link]")) {
      e.preventDefault();
      copyText(location.href, "링크를 복사했습니다");
      return;
    }
    var cp = e.target.closest("[data-copy-prompt]");
    if (cp) {
      e.preventDefault();
      e.stopPropagation();
      var pi = +cp.getAttribute("data-copy-prompt");
      var ptext = modalPrompts[pi];
      if (!ptext) return;
      copyText(ptext, "첫 질문을 복사했습니다");
      cp.textContent = "복사됨 ✓";
      cp.classList.add("ok");
      clearTimeout(cp.__t);
      (function (btn) {
        btn.__t = setTimeout(function () {
          btn.textContent = "복사";
          btn.classList.remove("ok");
        }, 1800);
      })(cp);
      if (currentTool) track("prompt_copy", { tool_id: currentTool.id, index: pi + 1 });
      return;
    }
    var artCmp = e.target.closest("[data-art-compare]");
    if (artCmp) track("news_compare_click", { article_id: artCmp.getAttribute("data-art-compare") });
    var nextRead = e.target.closest("[data-next-read]");
    if (nextRead) track("news_next_click", { article_id: nextRead.getAttribute("data-next-read") });
    var star = e.target.closest("[data-star]");
    if (star) {
      e.preventDefault();
      e.stopPropagation();
      var id = +star.getAttribute("data-star");
      var on = SAVED.toggle(id);
      track("save_toggle", { tool_id: id, on: on, count: SAVED.count() });
      document.querySelectorAll('[data-star="' + id + '"]').forEach(function (s) {
        if (s.classList.contains("star")) {
          s.classList.toggle("on", on);
          s.textContent = on ? "★" : "☆";
          s.setAttribute("aria-pressed", on);
        } else {
          s.classList.toggle("on", on);
          s.setAttribute("aria-pressed", on);
          s.textContent = on ? "★ 찜 해제" : "☆ 찜하기";
        }
      });
      refreshSavedLabels();
      toast(on ? "찜한 AI에 담았습니다 (⭐ " + SAVED.count() + ")" : "찜에서 뺐습니다");
      if (redrawList && location.hash.indexOf("#/saved") === 0) redrawList();
      return;
    }
    var jump = e.target.closest("[data-jump]");
    if (jump) {
      /* 해시(#g0)를 바꾸지 않고 직접 스크롤합니다. 해시가 바뀌면 새로고침했을 때
         그 해시로 라우터가 화면을 그리지 못하기 때문입니다. */
      e.preventDefault();
      var jumpTo = document.getElementById(jump.getAttribute("data-jump"));
      if (jumpTo) scrollSmoothToEl(jumpTo);
      return;
    }
    if (e.target.closest("[data-close]")) {
      closeModal();
      return;
    }
    var tool = e.target.closest("[data-tool]");
    if (tool && !e.target.closest("a[href]")) {
      var kind = tool.getAttribute("data-kind");
      if (kind && currentTool) track("next_ai_click", { tool_id: currentTool.id, target_id: +tool.getAttribute("data-tool"), kind: kind });
      openTool(tool.getAttribute("data-tool"));
    }
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && !modal.hidden) closeModal();
    if (e.key === "/" && document.activeElement.tagName !== "INPUT") {
      var q = document.getElementById("q") || document.getElementById("homeQ");
      if (q) {
        e.preventDefault();
        q.focus();
      }
    }
  });

  /* ---------- 테마 ---------- */
  var theme = store.get("theme", null) || (window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  function applyTheme() {
    document.documentElement.setAttribute("data-theme", theme);
    document.getElementById("themeBtn").textContent = theme === "dark" ? "밝게" : "어둡게";
  }
  document.getElementById("themeBtn").addEventListener("click", function () {
    theme = theme === "dark" ? "light" : "dark";
    store.set("theme", theme);
    applyTheme();
  });
  applyTheme();
  document.getElementById("updated").textContent = D.updated || "";

  // 검색엔진 사이트링크 검색창·외부 링크가 넘겨준 ?q= 검색어를 전체 목록 검색으로 연결합니다.
  // (구조화 데이터 SearchAction 의 urlTemplate 과 짝을 이룹니다.)
  if (!location.hash) {
    var q0 = "";
    try { q0 = (new URLSearchParams(location.search).get("q") || "").trim(); } catch (e) { q0 = ""; }
    if (q0) history.replaceState(null, "", "#/tools?q=" + encodeURIComponent(q0));
  }

  window.addEventListener("hashchange", route);
  route();

  if ("serviceWorker" in navigator && location.protocol.indexOf("http") === 0) {
    navigator.serviceWorker.register("sw.js").catch(function () {});
  }
})();
