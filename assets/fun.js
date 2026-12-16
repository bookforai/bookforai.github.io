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

  /* ============================================================
   * 3. 🧬 MBTI별 나만의 AI
   * ============================================================ */

  /* 4개 축. 퍼센트는 왼쪽 글자(E·S·T·J)가 차지하는 비율입니다. */
  var MBTI_AXES = [
    { key: "EI", label: "에너지 방향", left: "E", right: "I", leftName: "외향", rightName: "내향" },
    { key: "SN", label: "정보 수집", left: "S", right: "N", leftName: "현실·경험", rightName: "직관·아이디어" },
    { key: "TF", label: "결정 방식", left: "T", right: "F", leftName: "논리", rightName: "감성" },
    { key: "JP", label: "생활 양식", left: "J", right: "P", leftName: "계획", rightName: "즉흥" }
  ];

  var MBTI_FAMILY = { nt: "분석가 그룹", nf: "외교관 그룹", sj: "관리자 그룹", sp: "탐험가 그룹" };
  function mbtiFamily(code) {
    var s = code.charAt(1) === "S";
    if (!s) return code.charAt(2) === "T" ? "nt" : "nf";
    return code.charAt(3) === "J" ? "sj" : "sp";
  }

  /* 16가지 MBTI 유형. tools·toolLabels는 data/tools.csv 에 실제로 있는 서비스 이름과
     공유 문구에 쓰는 짧은 이름입니다. match는 서로를 채워 주는 찰떡 짝꿍(대칭). */
  var MBTI_TYPES = [
    {
      key: "INTJ", emoji: "🧙", name: "전략 설계자",
      tag: "목표부터 정하고, 조용히 판을 짠다",
      desc: "긴 자료를 통째로 넣고 핵심 논리와 다음 수를 뽑아내는 데 강해요. AI를 다정한 비서보다 '성능 좋은 참모'로 쓰고, 답이 마음에 안 들면 질문을 더 날카롭게 바꿔 다시 묻습니다.",
      tip: "원하는 결과의 조건을 3줄로 먼저 적어 주면 AI가 훨씬 구조적인 답을 내놓아요.",
      tools: ["Claude", "NotebookLM", "Perplexity"],
      toolLabels: ["클로드", "노트북LM", "퍼플렉시티"],
      match: "ENFP"
    },
    {
      key: "INTP", emoji: "🔬", name: "궁금증 폭발 연구원",
      tag: "왜 그런지 이해될 때까지 파고든다",
      desc: "궁금한 게 생기면 AI와 질문을 주고받으며 혼자 실험을 시작해요. 여러 모델을 나란히 돌려 보고 이상한 답은 왜 이상한지까지 따지는, 취미가 연구인 유형입니다.",
      tip: "'초등학생에게 설명하듯'을 붙이면 복잡한 개념이 한 번에 정리돼요.",
      tools: ["Perplexity", "Google AI Studio", "Ollama"],
      toolLabels: ["퍼플렉시티", "구글 AI 스튜디오", "올라마"],
      match: "ENTJ"
    },
    {
      key: "ENTJ", emoji: "♟️", name: "판 짜는 지휘관",
      tag: "목표가 정해지면 길은 AI에게 묻는다",
      desc: "큰 목표를 작은 단계로 쪼개고, 각 단계에 쓸 AI를 골라 팀원처럼 부려요. 회의록·일정·보고서가 AI를 거쳐 자동으로 굴러가게 만드는 데 재미를 느낍니다.",
      tip: "'단계별 할 일과 담당자, 마감'을 표로 정리해 달라고 하면 바로 실행 계획이 됩니다.",
      tools: ["ChatGPT", "Gamma", "Zapier"],
      toolLabels: ["챗GPT", "감마", "재피어"],
      match: "INTP"
    },
    {
      key: "ENTP", emoji: "💡", name: "아이디어 폭격기",
      tag: "일단 던지고, 재미있는 쪽으로 튼다",
      desc: "브레인스토밍을 AI와 주고받으며 생각을 무한 증식해요. 하나에 꽂히기보다 여러 가능성을 번쩍번쩍 비교하는 걸 좋아하고, 대화 중에 방향을 바꾸는 것도 두렵지 않아요.",
      tip: "'내 아이디어 10개 반박해 줘'라고 시키면 허점이 보이고 더 좋은 안이 나와요.",
      tools: ["ChatGPT", "Grok", "Napkin"],
      toolLabels: ["챗GPT", "그록", "냅킨"],
      match: "INFJ"
    },
    {
      key: "INFJ", emoji: "🔮", name: "속을 읽는 상담가",
      tag: "사람 마음과 맥락까지 함께 읽는다",
      desc: "AI 답을 그대로 쓰기보다, 왜 이런 말이 나왔는지와 그 안에 담긴 감정까지 살펴요. 긴 글·상담 기록·자료를 정리하고, 나만의 관점을 차분히 다듬는 데 AI를 씁니다.",
      tip: "정리한 내용을 '한 문단으로 요약 + 제목 3개'까지 부탁하면 글이 훨씬 매끄러워져요.",
      tools: ["Claude", "NotebookLM", "ChatPDF"],
      toolLabels: ["클로드", "노트북LM", "챗PDF"],
      match: "ENTP"
    },
    {
      key: "INFP", emoji: "🌱", name: "마음의 이야기꾼",
      tag: "감정과 상상을 글로 꺼내는 사람",
      desc: "AI를 '같이 써 주는 친구'로 써요. 일기 같은 글, 동화, 카드 문구를 다듬거나 마음이 복잡할 때 생각을 정리하는 창구로 삼아요. 결과물에 내 목소리가 남아야 만족합니다.",
      tip: "내가 쓴 문장을 주고 '톤은 그대로, 더 자연스럽게'라고 부탁하면 내 말투가 살아나요.",
      tools: ["Claude", "Canva", "Suno"],
      toolLabels: ["클로드", "캔바", "수노"],
      match: "ENFJ"
    },
    {
      key: "ENFJ", emoji: "🌟", name: "사람을 이끄는 멘토",
      tag: "함께 잘 되게 만드는 데 진심이다",
      desc: "팀이나 가족에게 설명할 자료를 만들 때 AI를 적극 활용해요. 복잡한 내용을 누구나 이해할 수 있게 바꾸고, 사람들에게 따뜻하게 전달하는 데 강합니다.",
      tip: "'초보자용 발표자료 구성과 슬라이드별 멘트'를 한 번에 부탁하면 준비 시간이 확 줄어요.",
      tools: ["ChatGPT", "Gamma", "Canva"],
      toolLabels: ["챗GPT", "감마", "캔바"],
      match: "INFP"
    },
    {
      key: "ENFP", emoji: "🎈", name: "아이디어 폭주 탐험가",
      tag: "생각이 폭발하면 AI가 도화지가 된다",
      desc: "머릿속 아이디어를 일단 AI에게 쏟아내고, 대화하면서 점점 구체적으로 키워요. 글·그림·노래·발표자료까지 이리저리 넘나들며 새로운 시도를 즐기는 타입입니다.",
      tip: "아이디어가 너무 많을 땐 '이 중 3개만 골라 첫 행동 계획을 만들어 줘'라고 부탁해 보세요.",
      tools: ["ChatGPT", "Gamma", "Suno"],
      toolLabels: ["챗GPT", "감마", "수노"],
      match: "INTJ"
    },
    {
      key: "ISTJ", emoji: "📋", name: "원칙대로 꼼꼼 관리자",
      tag: "확인된 것만 믿고, 빠짐없이 정리한다",
      desc: "AI가 만들어 준 내용도 사실과 일정, 숫자를 꼼꼼히 대조해요. 회의록·일정·자료 정리를 맡기고, 빠진 항목이 없는지 마지막 확인은 꼭 직접 합니다.",
      tip: "AI 돌려말 없이 '표로 정리, 날짜·담당자·상태 포함'이라고 지정하면 결과가 어지러워지지 않아요.",
      tools: ["ChatGPT", "클로바노트", "Rows"],
      toolLabels: ["챗GPT", "클로바노트", "로우즈"],
      match: "ESFP"
    },
    {
      key: "ISFJ", emoji: "🍀", name: "조용한 챙김 수호자",
      tag: "가까운 사람을 빈틈없이 챙긴다",
      desc: "일상에 바로 쓸 수 있는 실용적인 AI를 선호해요. 한국어가 자연스럽고 쓰기 쉬운 도구로 편지·일정·문서를 정리하며, 거창한 자동화보다 바로 도움이 되는 작은 활용을 좋아합니다.",
      tip: "자주 쓰는 문구는 '내 친구에게 보내는 메시지처럼 다정하게'라고 톤을 지정해 보세요.",
      tools: ["CLOVA X", "클로바노트", "Canva"],
      toolLabels: ["클로바 X", "클로바노트", "캔바"],
      match: "ESTP"
    },
    {
      key: "ESTJ", emoji: "🏛️", name: "일사불란 추진반장",
      tag: "할 일은 순서대로, 빠짐없이 끝낸다",
      desc: "반복 업무를 표와 자동화로 깔끔하게 굴리는 데 능해요. AI에게는 목적과 마감, 형식을 또렷하게 지정하고, 결과물이 기준에 맞는지 꼼꼼히 확인합니다.",
      tip: "'오늘 할 일을 긴급도 순으로 표로 정리하고, 내일로 넘길 항목 표시'를 매일 아침 시켜 보세요.",
      tools: ["ChatGPT", "Rows", "Zapier"],
      toolLabels: ["챗GPT", "로우즈", "재피어"],
      match: "ISFP"
    },
    {
      key: "ESFJ", emoji: "🎂", name: "분위기 메이커 총무",
      tag: "모두가 편하고 즐겁게, 준비도 완벽하게",
      desc: "행사 안내문, 모임 공지, 사진 보정까지 손이 닿는 곳을 AI로 빠르게 해결해요. 어려운 기능보다 한국어로 편하게 쓸 수 있고 결과가 예쁜 도구를 선호합니다.",
      tip: "공지문 초안을 받고 '더 친근하게, 이모지 2개만'처럼 마지막 한 번만 다듬어 보세요.",
      tools: ["뤼튼(wrtn)", "Canva", "Gamma"],
      toolLabels: ["뤼튼", "캔바", "감마"],
      match: "ISTP"
    },
    {
      key: "ISTP", emoji: "🔧", name: "말보다 손이 빠른 장인",
      tag: "설명은 짧게, 일단 만들어 본다",
      desc: "관심 가는 도구가 있으면 설명서를 읽기보다 직접 만져 보며 익혀요. 딱 필요한 기능만 골라 AI를 도구처럼 쓰고, 길게 떠드는 것보다 결과가 바로 나오는 걸 좋아합니다.",
      tip: "'내가 원하는 결과를 코드로 바로 만들어 줘'처럼 요청하면 시행착오가 줄어요.",
      tools: ["Cursor", "Perplexity", "v0"],
      toolLabels: ["커서", "퍼플렉시티", "v0"],
      match: "ESFJ"
    },
    {
      key: "ISFP", emoji: "🎨", name: "감각으로 그리는 예술가",
      tag: "머릿속 분위기를 눈에 보이게",
      desc: "AI를 색과 분위기, 감각을 표현하는 팔레트처럼 씁니다. 문장보다 이미지·음악·카드뉴스로 마음을 표현하는 데 익숙하고, 마음에 들 때까지 느낌을 조금씩 바꿔 봐요.",
      tip: "좋아하는 사진 한 장을 설명문처럼 적어 주면 내 취향에 맞는 이미지가 더 가까워져요.",
      tools: ["Ideogram", "Canva", "Suno"],
      toolLabels: ["이디오그램", "캔바", "수노"],
      match: "ESTJ"
    },
    {
      key: "ESTP", emoji: "🏄", name: "몸으로 부딪히는 승부사",
      tag: "지금, 바로 쓸 수 있는 게 최고",
      desc: "길게 고민하기보다 지금 상황에 바로 쓸 수 있는 AI를 찾아요. 실시간 정보 검색, 짧은 영상·카드 편집처럼 손에 잡히는 결과물을 빠르게 뽑아내는 데 강합니다.",
      tip: "고민되는 선택은 '3가지 선택지와 각각 1줄 장단점'으로 바로 물어보세요.",
      tools: ["Grok", "CapCut", "Perplexity"],
      toolLabels: ["그록", "캡컷", "퍼플렉시티"],
      match: "ISFJ"
    },
    {
      key: "ESFP", emoji: "🎤", name: "무대 체질 흥부자",
      tag: "재미있는 건 바로바로 만들어 나눈다",
      desc: "새로운 걸 빠르게 받아들이고, SNS나 모임에서 바로 쓸 수 있는 콘텐츠를 AI로 뚝딱 만들어요. 어렵게 생각하기보다 일단 재미있게 해 보고 주변에 공유합니다.",
      tip: "여행 사진에 '짧은 릴스 대본과 음악 분위기 추천'을 같이 부탁하면 바로 올릴 콘텐츠가 됩니다.",
      tools: ["Suno", "CapCut", "Canva"],
      toolLabels: ["수노", "캡컷", "캔바"],
      match: "ISTJ"
    }
  ];

  var MBTI_INDEX = {};
  MBTI_TYPES.forEach(function (t) {
    MBTI_INDEX[t.key] = t;
  });

  /* 15문항 양자택일. 축마다 문항 수가 홀수(E/I 4문항 중 마지막 1문항 가중치 2 → 합 5,
     S/N 5, T/F 5, J/P 3)라서 가중 점수 합이 항상 홀수 → 어떤 답을 골라도 동점이 나오지 않습니다.
     그래서 16가지 유형 모두가 실제로 나올 수 있습니다. */
  var MBTI_QUESTIONS = [
    {
      axis: "EI", q: "모르는 사람이 많은 모임에 왔어요. 나는?", hint: "첫 10분 동안 실제로 하는 쪽이요.",
      opts: [
        { v: "a", letter: "E", label: "먼저 다가가 이름부터 묻는다" },
        { v: "b", letter: "I", label: "익숙해질 때까지 조용히 둘러본다" }
      ]
    },
    {
      axis: "SN", q: "AI에게 부탁을 시작할 때 나는?", hint: "첫 문장에 뭐가 들어가는지요.",
      opts: [
        { v: "a", letter: "S", label: "지금 상황과 필요한 것을 구체적으로 적는다" },
        { v: "b", letter: "N", label: "되고 싶은 분위기와 느낌을 먼저 설명한다" }
      ]
    },
    {
      axis: "TF", q: "친구가 고민을 털어놨어요. 나는?", hint: "이미 입을 연 친구 앞에서요.",
      opts: [
        { v: "a", letter: "T", label: "원인과 해결책을 차례대로 정리해 준다" },
        { v: "b", letter: "F", label: "먼저 기분이 어떤지 물어보고 들어 준다" }
      ]
    },
    {
      axis: "JP", q: "여행 전날 내 가방에는?", hint: "솔직히 말해요.",
      opts: [
        { v: "a", letter: "J", label: "일정표와 짐 목록이 이미 준비돼 있다" },
        { v: "b", letter: "P", label: "일단 빈 가방, 나머지는 가서 정한다" }
      ]
    },
    {
      axis: "EI", q: "주말 아침, 에너지가 채워지는 건?", hint: "일요일 저녁을 떠올려 보세요.",
      opts: [
        { v: "a", letter: "E", label: "누굴 만나 수다 떨고 나와서" },
        { v: "b", letter: "I", label: "집에서 혼자만의 시간을 보내서" }
      ]
    },
    {
      axis: "SN", q: "여행 계획을 세울 때 먼저 챙기는 건?", hint: "숙소, 맛집, 예약 뭐든요.",
      opts: [
        { v: "a", letter: "S", label: "가는 날씨, 이동 시간, 예약 정보" },
        { v: "b", letter: "N", label: "어떤 풍경을 보고 싶은지, 여행의 느낌" }
      ]
    },
    {
      axis: "TF", q: "AI가 쓴 글을 고칠 때 제일 먼저 하는 건?", hint: "수정 버튼 앞에서요.",
      opts: [
        { v: "a", letter: "T", label: "틀린 사실과 논리부터 찾는다" },
        { v: "b", letter: "F", label: "읽는 사람이 어떤 기분일지 먼저 본다" }
      ]
    },
    {
      axis: "JP", q: "보고서 마감이 일주일 남았어요. 나는?", hint: "숙제였어도 똑같아요.",
      opts: [
        { v: "a", letter: "J", label: "미리 시작해서 며칠 전에 끝낸다" },
        { v: "b", letter: "P", label: "마감 직전에 몰아서 집중한다" }
      ]
    },
    {
      axis: "EI", q: "AI가 쓸 만한 아이디어를 냈어요. 다음 행동은?", hint: "머릿속에 떠오른 걸 바로 해요.",
      opts: [
        { v: "a", letter: "E", label: "옆 사람에게 말하며 더 키운다" },
        { v: "b", letter: "I", label: "혼자 끄적이며 완성한 뒤에 보여 준다" }
      ]
    },
    {
      axis: "SN", q: "새 AI 도구 소개를 봤어요. 먼저 눈에 들어오는 건?", hint: "사용법을 읽다가 멈춘 부분이요.",
      opts: [
        { v: "a", letter: "S", label: "무슨 기능이 있고 어디에 쓸 수 있는지" },
        { v: "b", letter: "N", label: "이걸로 어떤 새로운 걸 할 수 있을지" }
      ]
    },
    {
      axis: "TF", q: "물건을 살지 고민될 때 나는?", hint: "장바구니에 담아 두고요.",
      opts: [
        { v: "a", letter: "T", label: "가격·성능 비교표를 만들어 따져 본다" },
        { v: "b", letter: "F", label: "후기와 써 본 사람 이야기를 더 믿는다" }
      ]
    },
    {
      axis: "JP", q: "AI에게 일을 맡길 때 나는?", hint: "알아서 해 줬으면 하는 일이요.",
      opts: [
        { v: "a", letter: "J", label: "순서와 형식을 단계별로 또박또박 지시한다" },
        { v: "b", letter: "P", label: "일단 큰 질문만 던지고 대화하며 바꾼다" }
      ]
    },
    {
      axis: "EI", w: 2, q: "AI 답이 영 마음에 안 들어요. 나는?", hint: "막혔을 때 꺼내는 카드요.",
      opts: [
        { v: "a", letter: "E", label: "커뮤니티에 물어보고 같이 찾는다" },
        { v: "b", letter: "I", label: "혼자 질문을 바꿔 가며 다시 시도한다" }
      ]
    },
    {
      axis: "SN", w: 2, q: "저녁 메뉴를 AI에게 묻는다면?", hint: "퇴근길에 하는 질문이요.",
      opts: [
        { v: "a", letter: "S", label: "지금 위치에서 열려 있는 가게와 메뉴" },
        { v: "b", letter: "N", label: "오늘 기분에 어울리는 새로운 한 끼" }
      ]
    },
    {
      axis: "TF", w: 2, q: "회의록을 AI로 정리한다면?", hint: "어떤 형태를 주문할까요?",
      opts: [
        { v: "a", letter: "T", label: "결정 사항과 할 일을 번호로 딱 정리한다" },
        { v: "b", letter: "F", label: "누가 어떤 의견을 냈는지, 분위기까지 챙긴다" }
      ]
    }
  ];

  var MBTI_SIZE = MBTI_QUESTIONS.length;
  var MBTI_DEFAULT_PCTS = [60, 60, 60, 60]; /* 유형 코드만 있는 공유 링크에서 쓰는 대표 비율 */

  function mbtiTypeOf(code) {
    var c = String(code == null ? "" : code).trim().toUpperCase();
    return MBTI_INDEX[c] || null;
  }
  function mbtiParseAns(str) {
    var s = String(str == null ? "" : str).trim().toLowerCase();
    if (!new RegExp("^[ab]{" + MBTI_SIZE + "}$").test(s)) return null;
    return s.split("");
  }
  function mbtiEncode(ans) {
    if (typeof ans === "string") {
      var p = mbtiParseAns(ans);
      return p ? p.join("") : "";
    }
    if (!ans || ans.length !== MBTI_SIZE) return "";
    for (var i = 0; i < ans.length; i++) {
      if (ans[i] !== "a" && ans[i] !== "b" && ans[i] !== 0 && ans[i] !== 1) return "";
    }
    return ans.map(function (x) {
      return x === "b" || x === 1 ? "b" : "a";
    }).join("");
  }
  /* '60-35-70-55' → [60, 35, 70, 55]. 0~100 사이 값이며 50(동점)은 허용하지 않습니다. */
  function mbtiParseS(s) {
    var parts = String(s == null ? "" : s).trim().split("-");
    if (parts.length !== 4) return null;
    var out = [];
    for (var i = 0; i < 4; i++) {
      if (!/^\d{1,3}$/.test(parts[i])) return null;
      var n = +parts[i];
      if (n < 0 || n > 100 || n === 50) return null;
      out.push(n);
    }
    return out;
  }
  function mbtiBuildS(pcts) {
    return pcts.join("-");
  }
  function mbtiAxesFrom(code, pcts) {
    return MBTI_AXES.map(function (a, i) {
      var leftPct = pcts[i];
      var rightPct = 100 - leftPct;
      return {
        key: a.key, label: a.label, left: a.left, right: a.right,
        leftName: a.leftName, rightName: a.rightName,
        leftPct: leftPct, rightPct: rightPct,
        dominant: leftPct > 50 ? a.left : a.right
      };
    });
  }

  /* 유형 코드로 결과 만들기. s는 '#/mbti?t=ENFP&s=60-35-70-55' 의 축 비율(선택).
     s가 없거나 유형 코드와 어긋나면 유형 기준 대표 비율(60:40)로 보여 줍니다(approx: true). */
  function mbtiByType(code, s) {
    var c = String(code == null ? "" : code).trim().toUpperCase();
    var type = MBTI_INDEX[c];
    if (!type) return null;
    var pcts = mbtiParseS(s);
    var used = "";
    var approx = true;
    if (pcts) {
      var consistent = MBTI_AXES.every(function (a, i) {
        return (pcts[i] > 50 ? a.left : a.right) === c.charAt(i);
      });
      if (consistent) {
        used = mbtiBuildS(pcts);
        approx = false;
      }
    }
    if (approx) {
      pcts = MBTI_AXES.map(function (a, i) {
        return c.charAt(i) === a.left ? MBTI_DEFAULT_PCTS[i] : 100 - MBTI_DEFAULT_PCTS[i];
      });
    }
    var fam = mbtiFamily(c);
    return {
      code: c,
      type: type,
      match: MBTI_INDEX[type.match],
      family: fam,
      familyName: MBTI_FAMILY[fam],
      axes: mbtiAxesFrom(c, pcts),
      s: used,
      approx: approx
    };
  }

  /* 15문항 답('abab...' 15글자)으로 결과 계산. 가중치 합이 홀수라 동점이 없습니다. */
  function mbtiResult(ans) {
    var arr = typeof ans === "string" ? mbtiParseAns(ans) : (ans && ans.length === MBTI_SIZE ? mbtiParseAns(mbtiEncode(ans)) : null);
    if (!arr) return null;
    var acc = MBTI_AXES.map(function (a) {
      var o = {};
      o[a.left] = 0;
      o[a.right] = 0;
      return o;
    });
    var axisIndex = {};
    MBTI_AXES.forEach(function (a, i) {
      axisIndex[a.key] = i;
    });
    MBTI_QUESTIONS.forEach(function (q, idx) {
      var o = q.opts[arr[idx] === "b" ? 1 : 0];
      var w = q.w || 1;
      var ai = axisIndex[q.axis];
      if (ai === undefined || acc[ai][o.letter] === undefined) return;
      acc[ai][o.letter] += w;
    });
    var letters = "";
    var pcts = [];
    MBTI_AXES.forEach(function (a, i) {
      var L = acc[i][a.left];
      var R = acc[i][a.right];
      var total = L + R;
      var lp = total ? Math.round((L / total) * 100) : 50;
      if (lp === 50) lp = L > R ? 51 : 49; /* 안전장치 — 가중치 합이 홀수라 실제로는 일어나지 않습니다. */
      lp = Math.max(0, Math.min(100, lp));
      letters += lp > 50 ? a.left : a.right;
      pcts.push(lp);
    });
    var res = mbtiByType(letters, mbtiBuildS(pcts));
    res.ans = arr.join("");
    return res;
  }

  function mbtiShare(code, s, base) {
    var r = mbtiByType(code, s);
    if (!r) return null;
    var b = base || CANON;
    var url = b + "#/mbti?t=" + r.code + (r.s ? "&s=" + r.s : "");
    var sentence = "나는 [" + r.code + " · " + r.type.name + "]! 찰떡 AI: " + r.type.toolLabels.join(", ");
    return {
      title: "나는 " + r.code + " · " + r.type.name + " | AI 대백과사전",
      text: sentence,
      url: url,
      sentence: sentence,
      fullText: sentence + " 👉 " + url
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
    },
    MBTI: {
      types: MBTI_TYPES,
      families: MBTI_FAMILY,
      axes: MBTI_AXES,
      questions: MBTI_QUESTIONS,
      size: MBTI_SIZE,
      typeOf: mbtiTypeOf,
      family: mbtiFamily,
      parse: mbtiParseAns,
      encode: mbtiEncode,
      parseS: mbtiParseS,
      byType: mbtiByType,
      result: mbtiResult,
      share: mbtiShare
    }
  };
})();
