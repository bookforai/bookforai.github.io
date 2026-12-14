(function () {
  "use strict";
  var D = window.AI_DATA || { tools: [], needs: [], sets: [] };
  var T = D.tools;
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
    "AI 에이전트·자동화": "여러 단계 업무 위임, 앱 연결 자동화",
    "예약·예매": "식당, 숙소, 항공·기차표, 생활 예약·예매 대행",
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
  var saved = store.get("saved", []);

  /* ---------- 서비스명 매칭 (가이드 표의 이름 → 데이터베이스) ---------- */
  var IDX = {};
  var ALIAS = { "copilot": "Microsoft Copilot", "chatgpt무료": "ChatGPT", "gems": "GPTs / Gems", "gpts": "GPTs / Gems" };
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
  function card(t, label) {
    var on = saved.indexOf(t.id) >= 0;
    return '<article class="card click" data-tool="' + t.id + '">' +
      (label ? '<div class="label">' + esc(label) + "</div>" : "") +
      '<div class="tool-head"><div><div class="tool-name">' + esc(t.name) + '</div><div class="tool-cat">' + esc(t.cat) + " · " + esc(t.maker) + "</div></div>" +
      '<button class="star' + (on ? " on" : "") + '" data-star="' + t.id + '" aria-label="찜하기" aria-pressed="' + on + '">' + (on ? "★" : "☆") + "</button></div>" +
      '<div class="tool-when">' + esc(t.when) + "</div>" +
      '<div class="tool-feat">' + esc(t.feat) + "</div>" +
      '<div class="tags">' + priceTag(t.price) + koTag(t.ko) + '<span class="tag">' + esc(t.level) + '</span><span class="tag">' + esc(t.region) + "</span></div></article>";
  }

  /* ---------- 상세 모달 ---------- */
  var modal = document.getElementById("modal");
  var lastFocus = null;
  function openTool(id) {
    var t = T.filter(function (x) {
      return x.id === +id;
    })[0];
    if (!t) return;
    lastFocus = document.activeElement;
    var same = T.filter(function (x) {
      return x.cat === t.cat && x.id !== t.id;
    }).slice(0, 6);
    var on = saved.indexOf(t.id) >= 0;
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
      '<button class="btn" data-star="' + t.id + '">' + (on ? "찜 해제" : "찜하기") + "</button>" +
      '<button class="btn" data-share="' + t.id + '">링크 복사</button></div>' +
      (same.length ? '<h3 style="margin-top:22px">같은 분류의 다른 AI</h3><div class="chips">' + same.map(function (s) {
        return '<button class="chip" data-tool="' + s.id + '">' + esc(s.name) + "</button>";
      }).join("") + "</div>" : "");
    modal.hidden = false;
    document.body.style.overflow = "hidden";
    var c = modal.querySelector("[data-close].icon-btn");
    if (c) c.focus();
  }
  function closeModal() {
    modal.hidden = true;
    document.body.style.overflow = "";
    if (lastFocus) lastFocus.focus();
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
      '<p class="lead">공개된 AI 서비스 ' + T.length + "개를 " + CAT_ORDER.length + "개 분류로 정리했습니다. 이름이나 하고 싶은 일을 검색하거나, 몇 가지 질문에 답하고 추천을 받아 보세요.</p>" +
      '<form class="search" id="homeSearch" role="search"><input id="homeQ" type="search" placeholder="예: 회의록, 영상 자막, 논문, PPT, ChatGPT" aria-label="AI 검색"><button class="btn pri" type="submit">검색</button></form>' +
      '<div class="row"><a class="btn" href="#/finder">질문에 답하고 추천받기</a><a class="btn" href="#/guide">니즈별 가이드 보기</a></div>' +
      '<div class="stats"><div class="stat"><b>' + T.length + '</b><span>등록된 AI</span></div><div class="stat"><b>' + CAT_ORDER.length + '</b><span>분류</span></div>' +
      '<div class="stat"><b>' + free + '</b><span>무료로 시작 가능</span></div><div class="stat"><b>' + kr + '</b><span>국내 서비스</span></div>' +
      '<div class="stat"><b>' + D.needs.length + "</b><span>니즈별 추천</span></div></div></section>" +
      '<h2>자주 찾는 일</h2><div class="chips">' + quick.map(function (n) {
        return '<a class="chip" href="#/finder?task=' + encodeURIComponent(n.task) + '">' + esc(n.task) + "</a>";
      }).join("") + "</div>" +
      "<h2>분류별로 보기</h2><div class=\"grid cats\">" + cats + "</div>" +
      '<h2>나에게 맞는 기본 세트</h2><div class="grid">' + D.sets.map(function (s) {
        return '<div class="card"><h3>' + esc(s.type) + "</h3><div>" + linkSet(s.set) + "</div></div>";
      }).join("") + "</div>";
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
  function matchTool(t, st) {
    if (st.q) {
      var hay = norm([t.name, t.cat, t.feat, t.when, t.maker, t.target.join(" ")].join(" "));
      var words = st.q.split(/\s+/).filter(Boolean);
      for (var i = 0; i < words.length; i++) {
        if (hay.indexOf(norm(words[i])) < 0) return false;
      }
    }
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
  function viewTools(params, savedOnly) {
    var st = { q: params.q || "", sort: params.sort || "default" };
    FILTERS.forEach(function (f) {
      st[f.key] = params[f.key] ? params[f.key].split("|") : [];
    });
    main.innerHTML =
      "<h1>" + (savedOnly ? "찜 목록" : "전체 AI 목록") + "</h1>" +
      '<p class="lead">' + (savedOnly ? "별표를 누른 AI가 이 브라우저에 저장됩니다." : "왼쪽 조건을 고르면 바로 걸러집니다. 카드를 누르면 자세한 정보가 나옵니다.") + "</p>" +
      '<div class="layout"><aside class="side" id="side" aria-label="필터"></aside><section>' +
      '<div class="toolbar"><input id="q" type="search" placeholder="이름, 기능, 하고 싶은 일로 검색" value="' + esc(st.q) + '" aria-label="검색">' +
      '<select id="sort" aria-label="정렬"><option value="default">분류순</option><option value="name">이름순</option><option value="free">무료 우선</option><option value="easy">쉬운 순</option><option value="recent">최근 등록순</option></select>' +
      '<button class="btn filter-toggle" id="ft">필터</button><button class="btn" id="reset">초기화</button></div>' +
      '<div class="count" id="count"></div><div class="grid" id="list"></div></section></div>';
    document.getElementById("sort").value = st.sort;
    var base = savedOnly ? T.filter(function (t) { return saved.indexOf(t.id) >= 0; }) : T;

    function drawSide() {
      document.getElementById("side").innerHTML = FILTERS.map(function (f) {
        return "<h3>" + f.label + "</h3>" + f.opts().map(function (o) {
          var c = count(base, function (t) {
            var v = t[f.field];
            return Array.isArray(v) ? v.indexOf(o) >= 0 : v === o;
          });
          if (!c) return "";
          return '<label class="chk"><input type="checkbox" data-f="' + f.key + '" value="' + esc(o) + '"' + (st[f.key].indexOf(o) >= 0 ? " checked" : "") + ">" +
            esc(f.name ? f.name[o] : o) + '<span class="c">' + c + "</span></label>";
        }).join("");
      }).join("");
    }
    function draw() {
      var list = base.filter(function (t) { return matchTool(t, st); });
      var lv = { "입문": 0, "중급": 1, "고급": 2 };
      var pr = { "무료": 0, "부분무료": 1, "유료": 2 };
      if (st.sort === "name") list.sort(function (a, b) { return a.name.localeCompare(b.name, "ko"); });
      if (st.sort === "free") list.sort(function (a, b) { return pr[a.price] - pr[b.price] || a.id - b.id; });
      if (st.sort === "easy") list.sort(function (a, b) { return lv[a.level] - lv[b.level] || a.id - b.id; });
      if (st.sort === "recent") list.sort(function (a, b) { return b.added.localeCompare(a.added) || b.id - a.id; });
      document.getElementById("count").textContent = list.length + "개 / 전체 " + base.length + "개";
      document.getElementById("list").innerHTML = list.length ? list.map(function (t) { return card(t); }).join("") :
        '<div class="empty">' + (savedOnly && !base.length ? "아직 찜한 AI가 없습니다. 카드의 ☆를 눌러 보세요." : "조건에 맞는 AI가 없습니다. 조건을 줄여 보세요.") + "</div>";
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
    draw();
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
      window.scrollTo(0, y);
      if (b.dataset.task != null && st.task) document.getElementById("result").scrollIntoView({ behavior: "smooth" });
    };
  }

  /* ---------- 라우터 ---------- */
  function route() {
    var h = location.hash.replace(/^#\/?/, "");
    if (/^g\d+$/.test(h)) return;
    var parts = h.split("?");
    var page = parts[0] || "home";
    var params = parseQuery(parts[1]);
    main.onclick = null;
    var titles = { home: "", tools: "전체 AI 목록", guide: "니즈별 AI 가이드", sets: "유형별 AI 세트", finder: "AI 추천받기", saved: "찜 목록" };
    var HOME_TITLE = "AI 대백과사전 | 목적별 AI 사이트 추천·무료 AI 모음";
    var pageTitle = "";
    if (page === "tools") viewTools(params, false);
    else if (page === "saved") viewTools(params, true);
    else if (page === "guide") viewGuide();
    else if (page === "sets") viewSets();
    else if (page === "finder") viewFinder(params);
    else if (page.indexOf("tool/") === 0) {
      var tid = page.split("/")[1];
      var tt = T.filter(function (x) { return x.id === +tid; })[0];
      pageTitle = tt ? tt.name + " 정보" : "";
      viewHome();
      openTool(tid);
    } else {
      page = "home";
      viewHome();
    }
    document.title = pageTitle ? pageTitle + " | AI 대백과사전" : (titles[page] ? titles[page] + " | AI 대백과사전" : HOME_TITLE);
    document.querySelectorAll("[data-nav]").forEach(function (a) {
      a.classList.toggle("on", a.getAttribute("data-nav") === page);
    });
    if (!/^(tools|saved|finder)/.test(page) || !parts[1]) window.scrollTo(0, 0);
  }

  /* ---------- 공통 이벤트 ---------- */
  document.addEventListener("click", function (e) {
    var star = e.target.closest("[data-star]");
    if (star) {
      e.stopPropagation();
      var id = +star.getAttribute("data-star");
      var i = saved.indexOf(id);
      if (i >= 0) saved.splice(i, 1);
      else saved.push(id);
      store.set("saved", saved);
      document.querySelectorAll('[data-star="' + id + '"]').forEach(function (s) {
        var on = saved.indexOf(id) >= 0;
        if (s.classList.contains("star")) {
          s.classList.toggle("on", on);
          s.textContent = on ? "★" : "☆";
          s.setAttribute("aria-pressed", on);
        } else s.textContent = on ? "찜 해제" : "찜하기";
      });
      return;
    }
    var share = e.target.closest("[data-share]");
    if (share) {
      var url = location.href.split("#")[0] + "#/tool/" + share.getAttribute("data-share");
      if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { share.textContent = "복사됨"; });
      else prompt("아래 주소를 복사하세요", url);
      return;
    }
    var jump = e.target.closest("[data-jump]");
    if (jump) {
      e.preventDefault();
      document.getElementById(jump.getAttribute("data-jump")).scrollIntoView({ behavior: "smooth" });
      return;
    }
    if (e.target.closest("[data-close]")) {
      closeModal();
      return;
    }
    var tool = e.target.closest("[data-tool]");
    if (tool && !e.target.closest("a[href]")) openTool(tool.getAttribute("data-tool"));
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

  window.addEventListener("hashchange", route);
  route();

  if ("serviceWorker" in navigator && location.protocol.indexOf("http") === 0) {
    navigator.serviceWorker.register("sw.js").catch(function () {});
  }
})();
