/* AI 대백과사전 — 공유 모듈 (URL 복사 + 카카오톡 등 타 앱 공유)
 * 1) 화면마다 같은 모양의 공유 버튼(control)을 그립니다.
 *    - 사이트 전체(site) · AI 상세(tool) · 칼럼(news) · 비교표(compare) · 진단 결과(quiz)
 * 2) 모바일·지원 브라우저는 버튼 한 번에 OS 공유 시트(navigator.share)를 엽니다.
 *    PC·미지원 환경은 공유 패널(링크 복사·제목+링크 복사·X·네이버·페이스북)을 엽니다.
 * 3) 공유 동작마다 GA4 이벤트 share_click(share_type·target_url·method)을 보냅니다.
 * 이 파일은 assets/app.js 보다 먼저 불러옵니다. Node 검증: scripts/test-share.mjs
 */
(function () {
  "use strict";

  var CANON = "https://bookforai.github.io/";
  var SITE_TITLE = "AI 대백과사전 | AI 추천·AI 비교·무료 AI 사이트 모음";
  var SITE_TEXT_HEAD = "무료 AI부터 업무·글쓰기·이미지·영상·코딩까지 ";
  var SITE_TEXT_TAIL = "개 분류로 정리한 AI 백과사전. 하고 싶은 일로 AI를 찾아보세요.";

  var ICONS = {
    share: '<svg class="sh-ico" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.7 10.6l6.6-3.2M8.7 13.4l6.6 3.2"/></svg>',
    link: '<svg class="sh-ico" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M10 13a5 5 0 0 0 7.1 0l2-2a5 5 0 0 0-7.1-7.1L10.9 5"/><path d="M14 11a5 5 0 0 0-7.1 0l-2 2A5 5 0 0 0 12 20.1l1.1-1.1"/></svg>',
    copy: '<svg class="sh-ico" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>'
  };

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function enc(s) {
    return encodeURIComponent(String(s == null ? "" : s));
  }
  function data() {
    return (typeof window !== "undefined" && window.AI_DATA) || { tools: [], news: [] };
  }
  function tools() {
    return data().tools || [];
  }
  function news() {
    return data().news || [];
  }
  function byId(id) {
    var n = +id;
    if (!n) return null;
    for (var i = 0; i < tools().length; i++) if (tools()[i].id === n) return tools()[i];
    return null;
  }
  function newsById(id) {
    for (var i = 0; i < news().length; i++) if (String(news()[i].id) === String(id)) return news()[i];
    return null;
  }

  /* ---------- 주소 ---------- */
  /* 사이트 주소. 파일로 열었을 때도 공식 주소로 공유되도록 http(s)가 아니면 CANON을 씁니다. */
  function base() {
    try {
      var loc = window.location;
      if (loc && /^https?:$/.test(loc.protocol)) {
        return loc.origin + String(loc.pathname || "/").replace(/[^\/]*$/, "");
      }
    } catch (e) {}
    return CANON;
  }

  /* ---------- 공유할 내용 ---------- */
  function make(title, text, url) {
    return { title: title, text: text, url: url };
  }
  function koLabel(k) {
    return k === "O" ? "한국어 지원" : k === "△" ? "한국어 일부" : "영어 위주";
  }
  function sitePayload() {
    var T = tools(), cats = [];
    T.forEach(function (t) {
      if (cats.indexOf(t.cat) < 0) cats.push(t.cat);
    });
    return make(SITE_TITLE, SITE_TEXT_HEAD + T.length + "개 AI 서비스를 " + cats.length + SITE_TEXT_TAIL, base());
  }
  function toolPayload(t) {
    if (!t) return null;
    return make(
      t.name + " — " + t.cat + " | AI 대백과사전",
      t.when + " · " + t.price + " · " + koLabel(t.ko),
      base() + "#/tool/" + t.id
    );
  }
  /* 칼럼은 공유할 때 검색·공유용 고정 주소(news/{id}.html)를 씁니다.
     사이트 안 인터랙티브 뷰(#/news?id=)는 그대로 두고, 공유 링크만 색인되는 정적 페이지로 보냅니다. */
  function newsPayload(a) {
    if (!a) return null;
    return make(a.title + " | AI 대백과사전", a.summary || "", CANON + "news/" + enc(a.id) + ".html");
  }
  function comparePayload(items) {
    items = (items || []).filter(Boolean);
    if (!items.length) return null;
    return make(
      "AI 비교: " + items.map(function (t) { return t.name; }).join(" vs "),
      items.map(function (t) { return t.name + " (" + t.price + " · " + koLabel(t.ko) + ")"; }).join(" / ") +
        " — 요금·한국어·난이도·추천 상황을 한 표에서 비교합니다.",
      base() + "#/compare?ids=" + items.map(function (t) { return t.id; }).join(",")
    );
  }
  /* 제목+링크 복사: 메신저에 붙여넣기 좋은 3줄 */
  function plain(p) {
    return [p.title, p.text, p.url].filter(function (x) {
      return x && String(x).trim();
    }).join("\n");
  }
  function links(p) {
    var u = enc(p.url);
    return {
      x: "https://twitter.com/intent/tweet?text=" + enc(p.title) + "&url=" + u,
      naver: "https://share.naver.com/web/shareView?url=" + u + "&title=" + enc(p.title),
      facebook: "https://www.facebook.com/sharer/sharer.php?u=" + u
    };
  }

  /* ---------- 웹 공유 시트 ---------- */
  function canNative() {
    try {
      return typeof navigator !== "undefined" && typeof navigator.share === "function";
    } catch (e) {
      return false;
    }
  }
  /* 휴대폰(터치 화면·좁은 화면)에서만 시트를 바로 엽니다. PC는 패널을 씁니다. */
  function touchish() {
    try {
      if (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) return true;
      return (window.innerWidth || 0) <= 860;
    } catch (e) {
      return false;
    }
  }
  function shareNative(p) {
    if (!canNative()) return Promise.reject(new Error("unsupported"));
    try {
      var r = navigator.share({ title: p.title, text: p.text, url: p.url });
      return r && typeof r.then === "function" ? r : Promise.resolve();
    } catch (e) {
      return Promise.reject(e);
    }
  }

  /* ---------- 복사 ---------- */
  function legacyCopy(text) {
    try {
      if (typeof document === "undefined" || !document.createElement || !document.body) return false;
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.left = "-9999px";
      document.body.appendChild(ta);
      if (ta.select) ta.select();
      var ok = typeof document.execCommand === "function" ? document.execCommand("copy") : false;
      document.body.removeChild(ta);
      return !!ok;
    } catch (e) {
      return false;
    }
  }
  /* cb(true|false) — 클립보드 API 실패 시 예전 방식(execCommand)으로 다시 시도합니다. */
  function copy(text, cb) {
    var done = function (ok) {
      if (typeof cb === "function") cb(ok);
    };
    var clip = null;
    try {
      clip = typeof navigator !== "undefined" && navigator.clipboard;
    } catch (e) {
      clip = null;
    }
    if (clip && typeof clip.writeText === "function") {
      try {
        var p = clip.writeText(text);
        if (p && typeof p.then === "function") {
          p.then(function () { done(true); }, function () { done(legacyCopy(text)); });
          return;
        }
        done(true);
        return;
      } catch (e) {}
    }
    done(legacyCopy(text));
  }

  /* ---------- GA4 ---------- */
  function track(method, p, kind) {
    try {
      if (typeof window.gtag === "function") {
        window.gtag("event", "share_click", {
          share_type: kind || "site",
          target_url: (p && p.url) || "",
          method: method
        });
      }
    } catch (e) {}
  }

  /* ---------- 토스트 ---------- */
  function toast(msg) {
    var el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toast.t);
    toast.t = setTimeout(function () { el.hidden = true; }, 2200);
  }

  /* ---------- 공유 버튼(화면마다 같은 모양) ---------- */
  function control(kind, id, o) {
    o = o || {};
    var attr = ' data-share-kind="' + esc(kind) + '"';
    if (id !== null && id !== undefined && id !== "") attr += ' data-share-id="' + esc(id) + '"';
    if (o.ids && o.ids.length) attr += ' data-share-ids="' + esc(o.ids.join(",")) + '"';
    var cls = o.cls || "btn";
    var label = o.label || "공유하기";
    return '<span class="share-set">' +
      '<button type="button" class="' + cls + ' share-btn" data-share-open' + attr + ' aria-haspopup="dialog">' +
      ICONS.share + "<span>" + esc(label) + "</span></button>" +
      '<button type="button" class="' + cls + ' share-more" data-share-more' + attr +
      ' aria-label="더 많은 공유 방법" title="더 많은 공유 방법">⋯</button></span>';
  }

  /* ---------- 공유 패널 ---------- */
  var shareState = null;
  var lastFocus = null;

  function panelHTML(p) {
    var L = links(p);
    return '<div class="sh-head"><h2 id="shTitle">공유하기</h2>' +
      '<button class="icon-btn" data-share-close aria-label="공유 창 닫기">닫기</button></div>' +
      '<div class="sh-prev"><p class="sh-prev-title">' + esc(p.title) + "</p>" +
      (p.text ? '<p class="sh-prev-text">' + esc(p.text) + "</p>" : "") +
      '<code class="sh-url">' + esc(p.url) + "</code></div>" +
      '<div class="sh-grid">' +
      (canNative()
        ? '<button class="sh-opt native" data-share-act="native"><b>' + ICONS.share + " 카카오톡·다른 앱으로 공유</b><span>휴대폰 공유 창에서 카카오톡·문자·메모를 고르세요</span></button>"
        : "") +
      '<button class="sh-opt" data-share-act="copy_link"><b>' + ICONS.link + " 링크 복사</b><span>주소만 복사합니다</span></button>" +
      '<button class="sh-opt" data-share-act="copy_title"><b>' + ICONS.copy + " 제목+링크 복사</b><span>카톡 PC·메신저에 붙여넣기 좋은 형태</span></button>" +
      "</div>" +
      '<div class="sh-sns">' +
      '<a class="sh-sns-btn x" data-share-act="x" href="' + esc(L.x) + '" target="_blank" rel="noopener noreferrer">X</a>' +
      '<a class="sh-sns-btn naver" data-share-act="naver" href="' + esc(L.naver) + '" target="_blank" rel="noopener noreferrer">네이버</a>' +
      '<a class="sh-sns-btn fb" data-share-act="facebook" href="' + esc(L.facebook) + '" target="_blank" rel="noopener noreferrer">페이스북</a>' +
      "</div>" +
      '<p class="sh-note">SNS 공유는 새 창에서 열립니다. 로그인이 안 되어 있으면 로그인 화면이 먼저 나옵니다.</p>';
  }

  function openPanel(p, kind, method) {
    var modal = document.getElementById("shareModal");
    var body = document.getElementById("shareBody");
    if (!modal || !body || !p) return false;
    if (modal.hidden) lastFocus = document.activeElement;
    body.innerHTML = panelHTML(p);
    shareState = { p: p, kind: kind };
    modal.hidden = false;
    try { document.body.style.overflow = "hidden"; } catch (e) {}
    var first = body.querySelector("[data-share-act]");
    if (first && first.focus) { try { first.focus(); } catch (e) {} }
    track(method || "panel", p, kind);
    return true;
  }
  function closePanel() {
    var modal = document.getElementById("shareModal");
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    var toolModal = document.getElementById("modal");
    if (!toolModal || toolModal.hidden) {
      try { document.body.style.overflow = ""; } catch (e) {}
    }
    if (lastFocus && lastFocus.focus) { try { lastFocus.focus(); } catch (e) {} }
    lastFocus = null;
  }

  /* ---------- 화면별 내용 고르기 ---------- */
  var PROVIDERS = {};
  function register(kind, fn) {
    if (kind && typeof fn === "function") PROVIDERS[kind] = fn;
    return !!PROVIDERS[kind];
  }
  /* el은 getAttribute만 쓰는 얇은 객체여도 됩니다(테스트용). */
  function payloadFrom(el) {
    var kind = (el && el.getAttribute("data-share-kind")) || "site";
    if (PROVIDERS[kind]) {
      try {
        var custom = PROVIDERS[kind](el);
        if (custom) return { p: custom, kind: kind };
      } catch (e) {}
    }
    if (kind === "tool") {
      var t = byId(el.getAttribute("data-share-id"));
      if (t) return { p: toolPayload(t), kind: kind };
    } else if (kind === "news") {
      var a = newsById(el.getAttribute("data-share-id"));
      if (a) return { p: newsPayload(a), kind: kind };
    } else if (kind === "compare") {
      var raw = el.getAttribute("data-share-ids") || el.getAttribute("data-share-id") || "";
      var items = String(raw).split(",").map(byId).filter(Boolean);
      var cp = comparePayload(items);
      if (cp) return { p: cp, kind: kind };
    }
    return { p: sitePayload(), kind: "site" };
  }

  /* ---------- 버튼 동작 ---------- */
  function startShare(el, forcePanel) {
    var got = payloadFrom(el);
    if (!got || !got.p) return;
    if (!forcePanel && canNative() && touchish()) {
      track("native", got.p, got.kind);
      shareNative(got.p).catch(function (err) {
        var name = (err && err.name) || "";
        if (name === "AbortError") return; /* 사용자가 공유 창을 닫음 */
        openPanel(got.p, got.kind, "panel");
        toast("공유 창을 열 수 없어 복사로 대신할 수 있습니다");
      });
      return;
    }
    openPanel(got.p, got.kind, forcePanel ? "more" : "panel");
  }

  function runAction(method) {
    var st = shareState;
    if (!st || !st.p) return;
    var p = st.p;
    if (method === "native") {
      track("native", p, st.kind);
      shareNative(p).then(function () {
        closePanel();
      }).catch(function (err) {
        var name = (err && err.name) || "";
        if (name === "AbortError") return;
        toast("공유 창을 열 수 없습니다. 링크 복사를 이용해 주세요");
      });
      return;
    }
    if (method === "copy_link") {
      track("copy_link", p, st.kind);
      copy(p.url, function (ok) {
        toast(ok ? "링크를 복사했습니다" : "복사가 막혀 있습니다. 주소를 길게 눌러 복사해 주세요");
      });
      return;
    }
    if (method === "copy_title") {
      track("copy_title", p, st.kind);
      copy(plain(p), function (ok) {
        toast(ok ? "제목과 링크를 복사했습니다" : "복사가 막혀 있습니다. 주소를 길게 눌러 복사해 주세요");
      });
      return;
    }
    track(method, p, st.kind);
    closePanel();
  }

  function bind() {
    document.addEventListener("click", function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      var closer = t.closest("[data-share-close]");
      if (closer) {
        e.preventDefault();
        e.stopPropagation();
        closePanel();
        return;
      }
      var actEl = t.closest("[data-share-act]");
      if (actEl) {
        var method = actEl.getAttribute("data-share-act");
        var isLink = actEl.tagName === "A";
        if (!isLink) e.preventDefault();
        e.stopPropagation();
        runAction(method);
        return;
      }
      var opener = t.closest("[data-share-open],[data-share-more]");
      if (opener) {
        e.preventDefault();
        e.stopPropagation();
        startShare(opener, !!t.closest("[data-share-more]"));
        return;
      }
      if (t.closest("#shareModal")) e.stopPropagation();
    }, true);
    document.addEventListener("keydown", function (e) {
      if (e.key !== "Escape") return;
      var modal = document.getElementById("shareModal");
      if (modal && !modal.hidden) {
        e.preventDefault();
        e.stopPropagation();
        closePanel();
      }
    }, true);
  }

  window.AI_SHARE = {
    /* 내용 만들기 */
    base: base,
    sitePayload: sitePayload,
    toolPayload: toolPayload,
    newsPayload: newsPayload,
    comparePayload: comparePayload,
    plain: plain,
    links: links,
    /* 동작 */
    canNative: canNative,
    touchish: touchish,
    shareNative: shareNative,
    copy: copy,
    register: register,
    payloadFrom: payloadFrom,
    startShare: startShare,
    /* 화면 */
    control: control,
    panelHTML: panelHTML,
    openPanel: openPanel,
    closePanel: closePanel,
    track: track,
    ICON: ICONS.share
  };

  if (typeof document !== "undefined" && document.addEventListener) bind();
})();
