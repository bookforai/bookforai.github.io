/* AI 대백과사전 — 즐길거리 모듈
 * 1) AI 성향 밸런스 게임(#/balance): 6문항 양자택일 → 6가지 성향 타입 판정, 어울리는 AI 3종 추천
 * 2) 내 AI 구독료 절약 계산기(#/saver): 유료 AI 체크 → 월·연 구독료와 무료 대안으로 바꿨을 때의 절약액 계산
 * 계산·판정·공유 내용은 모두 이 파일에서 만들고, 화면 그리기는 assets/app.js 가 맡습니다.
 * 이 파일은 assets/app.js 보다 먼저 불러옵니다. Node 검증: scripts/test-fun.mjs
 */
(function () {
  "use strict";

  var CANON = "https://bookforai.github.io/";

  function fmt(n) {
    return String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }
  function won(n) {
    return fmt(n) + "원";
  }
  function usd(n) {
    var v = Math.round(Number(n) * 100) / 100;
    return "$" + (v % 1 === 0 ? String(v) : v.toFixed(2));
  }

  /* ============================================================
   * 1. AI 성향 밸런스 게임
   * ============================================================ */

  /* 성향 타입 6종.
     문항 6개 × 선택지 2개 = 12칸을 타입마다 정확히 2칸씩 나눠 가집니다.
     그래서 어떤 성향도 '나올 수 없는 결과'가 되지 않고, 고를 때마다 main 타입 +3점,
     sub 타입 +1점이 쌓여 점수가 가장 높은 타입이 결과가 됩니다(동점이면 아래 순서 우선). */
  var TYPES = [
    {
      key: "eff", emoji: "⚡", name: "효율형 AI 집사",
      tag: "일은 AI에게, 판단은 나에게",
      desc: "같은 일을 두 번 하지 않는 편이에요. 반복되는 정리·요약·회의록은 AI에게 맡기고 나는 결정과 마무리에 집중합니다. 새 도구를 고를 때도 '이게 내 시간을 몇 분 아껴 주나'를 먼저 따져요.",
      tip: "정리한 내용을 자동으로 쌓아 두는 습관을 들이면 매주 반복되는 보고가 사라집니다.",
      tools: ["ChatGPT", "Zapier", "클로바노트"]
    },
    {
      key: "creator", emoji: "🎨", name: "감성형 창작러",
      tag: "머릿속 그림을 결과물로 꺼내는 사람",
      desc: "AI를 '대신 써 주는 도구'보다 '같이 만들어 주는 친구'로 씁니다. 이미지·영상·음악·글 어느 쪽이든 결과물의 분위기가 중요하고, 마음에 들 때까지 몇 번이고 다시 뽑아요.",
      tip: "같은 문장으로 세 가지 도구를 돌려 보고, 제일 마음에 든 결과의 표현을 내 문장으로 저장해 두세요.",
      tools: ["Midjourney", "Canva", "Suno"]
    },
    {
      key: "fact", emoji: "🔍", name: "팩트체커 탐정",
      tag: "출처 없는 답은 믿지 않아요",
      desc: "AI 답이 그럴듯해도 원문을 확인하고 싶은 사람이에요. 검색 결과의 출처 표시, 논문 근거, 원문 링크를 먼저 보고, 애매하면 '그 근거가 어디 있나요'를 다시 묻습니다.",
      tip: "답을 받으면 '출처 링크와 반대 의견도 함께'를 한 번 더 요청해 보세요. 검증 시간이 확 줄어요.",
      tools: ["Perplexity", "NotebookLM", "Consensus"]
    },
    {
      key: "frugal", emoji: "💸", name: "가성비 만렙러",
      tag: "무료로 되는 건 돈 내지 않습니다",
      desc: "결제 버튼을 누르기 전에 무료 한도부터 확인해요. 무료 AI 몇 개를 조합해 유료 못지않은 결과를 만드는 데 재미를 느끼고, 정말 필요한 기능 하나에만 지갑을 엽니다.",
      tip: "대화형은 무료 Gemini·뤼튼, 이미지는 무료 Ideogram, 정리는 NotebookLM — 이 조합이면 웬만한 작업은 0원으로 끝납니다.",
      tools: ["Gemini", "뤼튼(wrtn)", "Ideogram"]
    },
    {
      key: "early", emoji: "🚀", name: "얼리어답터 모험가",
      tag: "일단 써 봐야 아는 사람",
      desc: "새 모델이 나왔다는 소식만 들어도 가입부터 합니다. 설명서보다 직접 눌러 보며 익히고, 신기능을 주변에 제일 먼저 알려 주는 쪽이에요. 대신 쌓아 둔 도구가 많은 편입니다.",
      tip: "새 도구는 '한 가지만' 정해 3일만 써 보세요. 남는 것만 남기면 구독료가 확 줄어듭니다.",
      tools: ["ChatGPT", "Google AI Studio", "LMArena"]
    },
    {
      key: "learner", emoji: "📚", name: "끝까지 파고드는 공부 벌레",
      tag: "궁금하면 이해될 때까지",
      desc: "답만 받고 끝내지 않고, 왜 그런지·어디에 쓰는지까지 정리해요. 강의·논문·영상 같은 긴 자료를 노트로 바꿔 두고, 나중에 다시 꺼내 보는 걸 좋아합니다.",
      tip: "자료를 NotebookLM에 넣고 '내 수준에 맞게 설명 + 확인 질문 3개'를 시키면 복습까지 한 번에 끝납니다.",
      tools: ["NotebookLM", "릴리스(Lilys AI)", "Quizlet"]
    }
  ];

  var TYPE_INDEX = {};
  TYPES.forEach(function (t, i) {
    TYPE_INDEX[t.key] = i;
  });

  /* 6문항 양자택일. a는 'A', b는 'B' 선택입니다. main=+3, sub=+1 */
  var QUESTIONS = [
    {
      q: "새 AI가 나왔다는 소식을 들었어요. 제일 먼저 하는 건?",
      hint: "정답은 없어요. 손이 먼저 가는 쪽을 골라 주세요.",
      opts: [
        { v: "a", label: "일단 가입해서 직접 써 봅니다", main: "early", sub: "learner" },
        { v: "b", label: "후기·비교 글부터 찾아봅니다", main: "fact", sub: "frugal" }
      ]
    },
    {
      q: "글을 쓸 때 손이 가는 쪽은?",
      hint: "보고서, 메일, 블로그 무엇이든요.",
      opts: [
        { v: "a", label: "문장이 깔끔한 클로드", main: "creator", sub: "eff" },
        { v: "b", label: "뭐든 다 되는 만능 챗GPT", main: "eff", sub: "early" }
      ]
    },
    {
      q: "이미지를 만들 때 끌리는 쪽은?",
      hint: "카드뉴스, 썸네일, 발표자료 표지도 포함이에요.",
      opts: [
        { v: "a", label: "실사 같은 미드저니", main: "creator", sub: "early" },
        { v: "b", label: "무료 이미지 AI로도 충분합니다", main: "frugal", sub: "eff" }
      ]
    },
    {
      q: "모르는 걸 찾아야 할 때는?",
      hint: "여행지 맛집부터 업무 자료까지, 평소 검색 습관이요.",
      opts: [
        { v: "a", label: "출처가 달린 퍼플렉시티로 검색", main: "fact", sub: "learner" },
        { v: "b", label: "논문·강의 원문까지 파고들어 확인", main: "learner", sub: "fact" }
      ]
    },
    {
      q: "구독료 이야기 앞에서 나는?",
      hint: "월 결제를 앞두고 실제로 하는 쪽이요.",
      opts: [
        { v: "a", label: "무료 AI 조합으로 버팁니다", main: "frugal", sub: "eff" },
        { v: "b", label: "월 3만 원 내고 최고 성능 씁니다", main: "early", sub: "creator" }
      ]
    },
    {
      q: "마감이 코앞인 일이 생겼어요. 나는?",
      hint: "숙제, 보고서, 정리해야 할 자료 무엇이든요.",
      opts: [
        { v: "a", label: "자동화·템플릿으로 미리 끝내 둡니다", main: "eff", sub: "frugal" },
        { v: "b", label: "직접 붙어서 끝까지 파고듭니다", main: "learner", sub: "fact" }
      ]
    }
  ];

  var SIZE = QUESTIONS.length;

  function typeOf(key) {
    var i = TYPE_INDEX[key];
    return i === undefined ? null : TYPES[i];
  }

  /* 답을 'ababab' 같은 6글자로 받습니다. 잘못된 값이면 null. */
  function parse(str) {
    var s = String(str == null ? "" : str).trim().toLowerCase();
    if (!new RegExp("^[ab]{" + SIZE + "}$").test(s)) return null;
    return s.split("");
  }
  function encode(ans) {
    if (typeof ans === "string") {
      var p = parse(ans);
      return p ? p.join("") : "";
    }
    if (!ans || ans.length !== SIZE) return "";
    return ans.map(function (x) {
      return x === "b" || x === 1 ? "b" : "a";
    }).join("");
  }

  /* 점수 계산 — main +3, sub +1 */
  function scores(ans) {
    var S = {};
    TYPES.forEach(function (t) {
      S[t.key] = 0;
    });
    var picked = [];
    QUESTIONS.forEach(function (q, i) {
      var o = q.opts[ans[i] === "b" ? 1 : 0];
      picked.push(o);
      if (S[o.main] !== undefined) S[o.main] += 3;
      if (S[o.sub] !== undefined && o.sub !== o.main) S[o.sub] += 1;
    });
    return { S: S, picked: picked };
  }

  function result(str) {
    var ans = typeof str === "string" ? parse(str) : (str && str.length === SIZE ? ans2str(str) : null);
    if (!ans) return null;
    var got = scores(ans);
    var list = TYPES.map(function (t) {
      return { key: t.key, type: t, score: got.S[t.key] };
    }).sort(function (x, y) {
      return (y.score - x.score) || (TYPE_INDEX[x.key] - TYPE_INDEX[y.key]);
    });
    var top = list[0];
    return {
      ans: ans.join(""),
      type: top.type,
      top: list.slice(0, 3),
      scores: list,
      max: top.score || 1,
      tie: list.length > 1 && list[1].score === top.score,
      runnerUp: list[1] || null,
      picked: got.picked
    };
  }
  function ans2str(arr) {
    var s = encode(arr);
    return s ? parse(s) : null;
  }

  function balanceShare(str, base) {
    var r = result(str);
    if (!r) return null;
    var b = base || CANON;
    return {
      title: "내 AI 성향은 " + r.type.emoji + " " + r.type.name + " | AI 대백과사전",
      text: r.type.tag + " — 어울리는 AI: " + r.type.tools.join(", "),
      url: b + "#/balance?t=" + r.ans
    };
  }

  /* ============================================================
   * 2. 내 AI 구독료 절약 계산기
   * ============================================================ */

  var RATE = 1400; /* 원/달러 — 화면에도 같은 기준을 적어 둡니다. */

  /* 대표 유료 AI 구독. usd는 월 결제 기준 대표 요금제입니다.
     alts는 data/tools.csv 에 실제로 있는 무료·부분무료 대안 이름입니다. */
  var SUBS = [
    { key: "chatgpt-plus", name: "ChatGPT Plus", cat: "대화형 AI", usd: 20, alts: ["Gemini", "Grok"] },
    { key: "claude-pro", name: "Claude Pro", cat: "대화형 AI", usd: 20, alts: ["Gemini", "Kimi"] },
    { key: "gemini-advanced", name: "Gemini Advanced", cat: "대화형 AI", usd: 19.99, alts: ["ChatGPT", "Perplexity"] },
    { key: "perplexity-pro", name: "Perplexity Pro", cat: "AI 검색·리서치", usd: 20, alts: ["Genspark", "Liner"] },
    { key: "midjourney", name: "Midjourney Basic", cat: "이미지 생성·편집", usd: 10, alts: ["Ideogram", "Leonardo.Ai"] },
    { key: "cursor-pro", name: "Cursor Pro", cat: "코딩·개발", usd: 20, alts: ["Google AI Studio", "GitHub Copilot"] },
    { key: "copilot-pro", name: "GitHub Copilot", cat: "코딩·개발", usd: 10, alts: ["Google AI Studio", "Windsurf"] },
    { key: "notion-ai", name: "Notion AI", cat: "업무 생산성", usd: 10, alts: ["클로바노트", "Granola"] },
    { key: "otter-pro", name: "Otter.ai Pro", cat: "업무 생산성", usd: 16.99, alts: ["클로바노트", "다글로"] },
    { key: "deepl-pro", name: "DeepL Pro", cat: "글쓰기·번역", usd: 8.74, alts: ["파파고", "QuillBot"] },
    { key: "canva-pro", name: "Canva Pro", cat: "프레젠테이션·디자인", usd: 15, alts: ["미리캔버스", "Gamma"] },
    { key: "elevenlabs", name: "ElevenLabs Starter", cat: "음성·음악", usd: 5, alts: ["Typecast", "CLOVA Dubbing"] },
    { key: "suno-pro", name: "Suno Pro", cat: "음성·음악", usd: 10, alts: ["Udio", "Stable Audio"] }
  ];

  SUBS.forEach(function (s) {
    s.krw = Math.round((s.usd * RATE) / 100) * 100;
    s.usdText = usd(s.usd);
    s.krwText = won(s.krw);
  });

  var SUB_INDEX = {};
  SUBS.forEach(function (s) {
    SUB_INDEX[s.key] = s;
  });

  function byKey(key) {
    return SUB_INDEX[String(key || "").trim()] || null;
  }
  /* 'chatgpt-plus,midjourney' → ['chatgpt-plus','midjourney'] (없는 키·중복 제거, 목록 순서) */
  function parseKeys(keys) {
    var raw = Array.isArray(keys) ? keys : String(keys == null ? "" : keys).split(",");
    var want = {};
    raw.forEach(function (k) {
      var s = byKey(k);
      if (s) want[s.key] = 1;
    });
    return SUBS.filter(function (s) {
      return want[s.key];
    }).map(function (s) {
      return s.key;
    });
  }

  function summary(keys) {
    var picked = parseKeys(keys);
    var items = picked.map(function (k) {
      var s = SUB_INDEX[k];
      return { key: s.key, sub: s, krw: s.krw, alts: s.alts.slice() };
    });
    var monthly = 0;
    var usdMonthly = 0;
    items.forEach(function (it) {
      monthly += it.krw;
      usdMonthly += it.sub.usd;
    });
    monthly = Math.round(monthly);
    var yearly = monthly * 12;
    return {
      keys: picked,
      items: items,
      count: items.length,
      usdMonthly: Math.round(usdMonthly * 100) / 100,
      usdText: usd(usdMonthly),
      krwMonthly: monthly,
      krwYearly: yearly,
      saveMonthly: monthly,
      saveYearly: yearly,
      perDay: Math.round(yearly / 365),
      rate: RATE
    };
  }

  function saverShare(keys, base) {
    var s = summary(keys);
    var b = base || CANON;
    if (!s.count) {
      return {
        title: "내 AI 구독료 절약 계산기 | AI 대백과사전",
        text: "쓰고 있는 유료 AI를 체크하면 한 달·1년 구독료와 무료 대안으로 바꿨을 때의 절약액을 바로 계산해 드립니다.",
        url: b + "#/saver"
      };
    }
    return {
      title: "AI 구독료 " + won(s.saveMonthly) + "/월 아끼는 조합 | AI 대백과사전",
      text: s.items.map(function (i) { return i.sub.name; }).join(" · ") +
        " → 무료 대안으로 바꾸면 월 " + won(s.saveMonthly) + " · 연 " + won(s.saveYearly) + " 절약(최대)",
      url: b + "#/saver?s=" + s.keys.join(",")
    };
  }

  window.AI_FUN = {
    BALANCE: {
      types: TYPES,
      questions: QUESTIONS,
      size: SIZE,
      typeOf: typeOf,
      parse: parse,
      encode: encode,
      result: result,
      share: balanceShare
    },
    SAVER: {
      subs: SUBS,
      rate: RATE,
      byKey: byKey,
      parseKeys: parseKeys,
      summary: summary,
      share: saverShare,
      won: won,
      usd: usd,
      fmt: fmt
    }
  };
})();
