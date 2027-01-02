# AI 대백과사전 웹사이트

운영 중인 AI 서비스 261개(서비스가 종료되어 기록으로만 남긴 4개 포함 전체 등재 265개)를 18개 분류로 정리하고, 하고 싶은 일과 사용자 유형에 맞춰 AI를 추천하는 웹사이트입니다.
서버나 데이터베이스가 필요 없는 정적 사이트라서 무료 호스팅에 그대로 올릴 수 있습니다.

## 기능
- 홈: 검색, 자주 찾는 일, 18개 분류 카드, 유형별 기본 세트, 최신 AI 소식·팁 미리보기
- AI 추천받기: "어떤 분인가요 → 무엇을 하고 싶나요 → 조건(무료·한국어·입문)" 3단계 질문으로 1순위·대안·무료 대안 추천
- 전체 목록: 분류·요금·한국어·난이도·국내/해외·추천 대상 필터, 정렬, 검색(필터 상태가 주소에 남아 공유 가능)
- **똑똑한 검색**: 띄어쓰기·대소문자를 무시한 부분 단어 검색, `지피티`↔ChatGPT 같은 한글 음차·별칭, `누끼`·`피피티`·`쇼츠`·`공짜 그림` 같은 유의어 확장, 서비스명→분류→기능→유의어 순의 관련도 정렬, 결과 위 유의어 안내와 결과가 없을 때 인기 키워드 칩 (`assets/search.js`, `scripts/test-search.mjs`로 검증)
- **AI 나란히 비교**: 카드의 `+ 비교` 버튼으로 2~3개를 담으면 하단 비교 바가 뜨고, `#/compare`에서 분류·요금·한국어·난이도·추천 상황·핵심 특징·공식 링크를 한 표로 비교. 인기 조합 프리셋 4개 제공
- **1분 AI 조합 진단**: `#/quiz`에서 4문항(하는 일·예산·한국어·경험)에 답하면 메인 추천·작업 보조·무료 대안 3종 세트와 이유를 제시. `#/quiz?r=job-budget-lang-exp` 주소로 결과가 공유됩니다(예: `#/quiz?r=work-free-ko-new`)
- **AI 소식·팁 칼럼**: `#/news` 목록과 `#/news?id=...` 본문. `data/news.json`만 고치면 새 글을 추가할 수 있습니다
- **🧠 AI 성향 밸런스 게임**: `#/balance`에서 6문항 양자택일(새 AI 소식·글쓰기·이미지·검색·구독료·마감)에 답하면 ⚡ 효율형 AI 집사 / 🎨 감성형 창작러 / 🔍 팩트체커 탐정 / 💸 가성비 만렙러 / 🚀 얼리어답터 모험가 / 📚 공부 벌레 6가지 중 하나로 판정합니다. 성향 지도(상위 3개 점수 막대)와 어울리는 AI 3종 카드(상세·찜·비교 연결), `#/balance?t=ababab` 결과 주소와 공유 버튼, `#/compare?ids=...` 3종 비교까지 이어집니다 (`assets/fun.js`, `scripts/test-fun.mjs`로 검증 — 6문항 × 선택지 2개를 타입마다 정확히 2칸씩 나눠 어떤 성향도 '나올 수 없는 결과'가 되지 않습니다)
- **🧬 MBTI별 나만의 AI**: `#/mbti`에서 일상·업무·AI 활용 상황의 15문항 양자택일(축별 EI·SN·TF 각 4문항+마지막 1문항 가중치 2 = 합 5, JP 3문항 = 합 3 → 축마다 가중치 합이 홀수라 **동점 불가**, 16유형 모두 도달)에 답하면 16가지 MBTI 유형 중 하나로 판정합니다. 각 유형마다 이모지·별명·한 줄 요약·AI 활용 스타일·팁과 **`data/tools.csv`에 실제로 있는 찰떡 AI 3종**(카드→상세·비교표 연결), 4개 축 성향 게이지 바, 찰떡 짝꿍 MBTI(클릭 시 해당 유형 결과 미리보기)를 보여 줍니다. 결과 주소는 `#/mbti?t=ENFP&s=60-35-30-45`(유형 코드 + 축 비율)로 복원되고 `#/mbti?t=ENFP`만으로도 열립니다. 결과 공유 버튼은 `assets/share.js`의 OS 공유 시트·공유 패널과 연결되고, `📋 결과 텍스트 복사`는 `나는 [ENFP · 아이디어 폭주 탐험가]! 찰떡 AI: 챗GPT, 감마, 수노 👉 https://bookforai.github.io/#/mbti?t=ENFP&s=...` 문구를 한 번에 복사합니다 (`assets/fun.js`, `scripts/test-mbti.mjs`로 32768가지 답 전수·공유 파라미터 복원·화면 흐름 검증)
- **💸 내 AI 구독료 절약 계산기**: `#/saver`에서 유료 AI 13종(ChatGPT Plus·Claude Pro·Gemini Advanced·Perplexity Pro·Midjourney·Cursor·GitHub Copilot·Notion AI·Otter.ai·DeepL·Canva·ElevenLabs·Suno)을 체크하면 월/연 구독료와 무료·부분무료 대안으로 바꿨을 때의 예상 절약액(월·연·하루)을 바로 계산합니다. 체크한 구독마다 **실제 `data/tools.csv`의 무료 대안 1~2개**를 카드로 띄우고(상세·찜 연결), 대안 2~3개를 `#/compare?ids=...`로 한 표에서 비교할 수 있습니다. 체크 상태가 `#/saver?s=chatgpt-plus,suno-pro` 주소에 남아 공유 링크로 그대로 복원됩니다. 달러 요금은 환율 1,400원/달러 기준 대략 원화로 함께 표시하고, 화면에도 같은 기준과 주의 문구를 적었습니다 (`assets/fun.js`)
- **칼럼 개별 정적 페이지**: 글마다 `news/{id}.html`을 자동 생성합니다(제목·설명·canonical·OG·Twitter 카드·GA4·애드센스·JSON-LD `Article`/`BreadcrumbList`·본문 전체·AI 카드·비교표·다른 글 링크). 검색엔진이 글 하나씩 색인하고, 공유 링크도 이 고정 주소로 나갑니다. `sitemap.xml`(홈·신뢰 페이지 5·전체 목록 허브·핵심 서비스 상세 30·기능 안내 3·소식 허브 1·칼럼 75 = 116개 URL, v86)과 `rss.xml`의 `<link>`/`<guid>`도 같은 주소로 함께 갱신됩니다. 칼럼에 나오는 AI 카드에는 해당 `tools/{slug}.html` 상세 페이지 링크도 함께 붙습니다
- **기능 안내 정적 페이지**: `features/ai-compare.html`(AI 비교)·`features/ai-mbti.html`(AI MBTI 테스트)·`features/ai-saver.html`(AI 구독료 절약 계산기)를 자동 생성합니다. 해시 주소(`#/compare`·`#/mbti`·`#/saver`)는 검색엔진이 따로 색인하기 어려워, 핵심 기능마다 고정 주소의 안내 페이지에 비교표·설명·구조화 데이터(`WebPage`·`BreadcrumbList`·`FAQPage`)와 사이트 기능 링크를 넣고 `sitemap.xml`에 포함합니다
- **AI 서비스 상세 정적 페이지**: `data/tools.csv`의 265개 서비스(운영 중 261개 + 종료 기록 4개)를 각각 `tools/{slug}.html`로 자동 생성합니다(서비스명·분류·운영사·한 줄 소개·주요 기능 목록·요금·한국어 지원·난이도·추천 대상·활용 시나리오·실전 활용 팁과 첫 요청 예시·쓰기 전 체크포인트·같은 분류 대안 2~3곳과의 핵심 스펙 비교표·자주 묻는 질문 3개(FAQPage JSON-LD)·공식 사이트 링크·같은 분류 관련 서비스 6개·비교표 링크·관련 AI 소식·팁·JSON-LD `SoftwareApplication`/`WebPage`/`BreadcrumbList`/`FAQPage`·공통 푸터). 문장은 실제 CSV 메타데이터와 결정적 해시(`fnv1a(slug)`) 기반 변주 풀·18개 분류별 체크리스트·프롬프트·주의점을 섞어 만들고, 35자 이상 같은 문장이 20개 페이지 이상 반복되지 않도록 균등 분배합니다(`scripts/audit-duplicates.py`, `test-seo.mjs`의 문장 중복 감사). `tools/index.html`은 18개 분류별 운영 중 261개 서비스를 모은 에디토리얼 허브(분포표·분류별 TOP 3 비교표·고르는 4단계·분류별 편집자 한 줄·연결 칼럼·CollectionPage·ItemList)입니다. `상태`가 `종료`인 서비스는 행을 지우지 않고 종료 안내·기록을 담은 기록 페이지로 남기며, 운영 중 목록·추천·비교·통계에서는 뺍니다(허브 하단에 종료된 서비스 목록을 따로 표시). 서비스 상세 페이지는 `<strong>서비스 확인일</strong>`(CSV `등록일` 열, 그 서비스 정보를 마지막으로 확인해 정리한 날짜)과 `<strong>목록 갱신일</strong>`(사이트 전체 빌드 날짜)을 구분해 표시합니다. `build-data.mjs`를 실행하면 새 서비스 페이지가 자동 생성되고 사라진 서비스 페이지는 정리됩니다
- **AI 소식·팁 허브 정적 페이지**: `news/index.html`을 `data/news.json`에서 자동 생성합니다. 75편을 `핵심 가이드·비교`/`최신 AI 소식·업데이트`/`실전 활용 팁` 섹션으로 큐레이션하고, 각 글의 요약·발행일·관련 도구 링크, "AI 소식을 읽을 때 체크할 3가지" 안내 박스, 주제·기간(최근 7일·14일) 필터(점진적 향상: JS 없이도 전체 목록 노출), `CollectionPage`+`ItemList`·`BreadcrumbList` JSON-LD를 넣습니다
- **신뢰 페이지 5종**: `about.html`(사이트 소개)·`editorial-policy.html`(편집 기준)·`contact.html`(문의·제보)·`terms.html`(이용약관)·`privacy.html`(개인정보처리방침). 모든 정적 페이지 푸터와 `index.html` 푸터에서 연결되며 `sitemap.xml`에 포함됩니다. 문의처는 `careershiny@naver.com`와 GitHub 이슈(`bookforai/bookforai.github.io/issues`)입니다
- **상세 화면 강화**: 모든 AI 상세 창에 ① 분류·기능에 맞는 '바로 따라 해볼 첫 질문 3개'(문장마다 복사 버튼·토스트·`prompt_copy` 이벤트) ② 같은 일의 다음 단계로 이어 쓰는 '같이 쓰면 좋은 짝꿍 AI' 2~3개 ③ 같은 분류의 '비슷한 무료·대체 AI' 2~3개를 카드로 연결해 상세→상세 탐색이 이어집니다 (`assets/engage.js`)
- **칼럼 끝 연쇄 추천**: 글 본문 맨 아래에 '이 글 속 AI 나란히 비교하기' 카드(`#/compare?ids=...`로 바로 이동)와 다음 읽을 칼럼 2편(제목·요약·읽는 시간) 카드
- **⭐ 찜한 AI 저장함**: 카드·상세의 ☆ 토글을 `localStorage`(`aiwiki:saved`)에 저장하고, 전체 목록의 `⭐ 찜한 AI만 보기 (N)` 칩·왼쪽 메뉴 배지·홈 링크에 개수가 표시됩니다. 0개일 때는 안내 문구와 전체 목록 링크를 보여 줍니다
- **공유하기(URL 복사·카카오톡 등 타 앱 공유)**: 상단 헤더·홈·AI 상세·칼럼·비교표·1분 진단 결과에 같은 모양의 공유 버튼. 휴대폰은 버튼 한 번에 OS 공유 시트(카카오톡·문자·메모)가 열리고, PC는 공유 패널에서 `링크 복사`·`제목+링크 복사`·`X`·`네이버`·`페이스북`을 고릅니다. 옆의 `⋯`는 어느 기기에서든 패널을 엽니다 (`assets/share.js`, `scripts/test-share.mjs`로 검증)
- **왼쪽 폴딩 메뉴**: 모든 페이지 공통 왼쪽 사이드바(`assets/nav.js`) — 헤더에는 메뉴 토글·로고·공유·테마만 두고 모든 메뉴를 왼쪽에 배치. 데스크톱은 접기/펼치기(상태 `localStorage` `aiwiki:side` 기억), 모바일(900px 이하)은 기본 닫힘 드로어(백드롭·항목 선택·Esc로 닫힘), 현재 화면 메뉴 하이라이트
- 니즈별 가이드, 유형별 세트, 서비스 상세 창
- 찜 목록(브라우저에 저장), 다크 모드, 모바일 화면, 오프라인 사용(PWA), 검색엔진용 메타 정보
- GA4 이벤트: `compare_add`·`compare_view`·`quiz_start`·`quiz_answer`·`quiz_complete`·`balance_start`·`balance_answer`·`balance_complete`·`balance_view_shared`·`balance_to_compare`·`saver_view`·`saver_calculate`·`saver_to_compare`·`mbti_start`·`mbti_answer`·`mbti_back`·`mbti_complete`·`mbti_view_shared`·`mbti_restart`·`mbti_copy_text`·`mbti_match_click`·`mbti_to_compare`·`news_view`·`prompt_copy`·`next_ai_click`·`save_toggle`·`saved_filter`·`news_compare_click`·`news_next_click`·`share_click` 등
  - `share_click` 파라미터: `share_type`(`site`/`tool`/`news`/`compare`/`quiz`/`balance`/`saver`/`mbti`) · `target_url`(공유한 주소) · `method`(`native` 공유 시트 / `panel` 패널 열기 / `more` 더 많은 공유 / `copy_link` / `copy_title` / `x` / `naver` / `facebook`)

## 폴더 구조
```
index.html               화면 뼈대
assets/styles.css        디자인
assets/nav.js            왼쪽 폴딩 메뉴(접기·펼치기·모바일 드로어)
assets/app.js            화면·필터·추천 기능
assets/engage.js         첫 질문 3개·짝꿍 AI·대체 AI·찜 저장·칼럼 연쇄 추천 데이터
assets/search.js         스마트 검색 엔진(부분어·음차·유의어·관련도 점수)
assets/share.js          공유 버튼·공유 패널·링크 복사·웹 공유 시트·SNS 공유
assets/fun.js            성향 밸런스 게임 문항·타입 판정, 구독료 절약 계산(요금·무료 대안·절약액), MBTI 15문항·16유형·공유
data/tools.csv           AI 목록 (여기를 고치면 됩니다)
data/needs.csv           니즈별 추천표
data/sets.csv            유형별 기본 세트
data/news.json           AI 소식·팁 칼럼 원본 (새 글은 여기에)
data/data.js             사이트가 읽는 데이터 (CSV·news.json에서 자동 생성)
scripts/build-data.mjs   CSV + news.json → data.js, rss.xml, sitemap.xml, news/{id}.html, features/*.html, tools/*.html 생성
scripts/test-search.mjs  검색 엔진 자동 테스트 (node scripts/test-search.mjs)
scripts/test-engage.mjs  첫 질문·짝꿍 AI·찜 저장·칼럼 비교표 자동 테스트 (node scripts/test-engage.mjs)
scripts/test-share.mjs   공유 기능 자동 테스트 — 공유 내용·SNS 링크·복사·패널 동작·GA4 이벤트 (node scripts/test-share.mjs)
scripts/test-seo.mjs     SEO 점검 자동 테스트 — 메타·JSON-LD·robots·sitemap·rss·버전 (node scripts/test-seo.mjs)
scripts/test-fun.mjs     즐길거리 자동 테스트 — 64가지 답 판정·타입 도달성·절약 계산·공유 내용·화면 클릭 흐름(jsdom) (node scripts/test-fun.mjs)
scripts/test-mbti.mjs    MBTI 자동 테스트 — 15문항 32768가지 답 전수 판정·16유형 도달성·동점 불가·공유 파라미터 복원·화면 흐름(jsdom) (node scripts/test-mbti.mjs)
rss.xml                  AI 소식·팁 RSS 피드 (news.json에서 자동 생성, 손으로 고치지 않음)
sitemap.xml              검색엔진용 주소 목록 116개 (홈·신뢰 페이지 5·전체 목록 허브·핵심 서비스 상세 30·기능 안내 3·소식 허브 1·칼럼 75, 자동 생성)
scripts/audit-duplicates.py  tools/*.html 265개 문장 중복 감사 (35자 이상 같은 문장이 20개 페이지 이상 반복되는지)
scripts/make-og-cover.py  공유용 대표 이미지(assets/og-cover-fixed.png·og-cover.png) 생성 — Pillow + Noto Sans KR
tools/{slug}.html        AI 서비스 상세 정적 페이지 265개 (운영 중 261 + 종료 기록 4, 자동 생성, 손으로 고치지 않음)
tools/index.html         AI 서비스 전체 목록 에디토리얼 허브 (자동 생성)
news/index.html          AI 소식·팁 주제별 큐레이션 허브 (자동 생성, 손으로 고치지 않음)
about.html, editorial-policy.html, contact.html, terms.html, privacy.html  신뢰 페이지 5종 (직접 작성)
news/{id}.html           칼럼 개별 정적 페이지 (자동 생성, 손으로 고치지 않음. 글을 지우면 다음 빌드에서 함께 정리됨)
features/*.html          AI 비교·AI MBTI 테스트·AI 구독료 절약 계산기 정적 안내 페이지 (자동 생성, 손으로 고치지 않음)
sw.js, manifest.webmanifest  오프라인·앱 설치용
netlify.toml, vercel.json    호스팅 설정
```

## 내 컴퓨터에서 열어 보기
`index.html`을 더블클릭하면 바로 열립니다.

## 온라인에 올리기
### 공식 주소 (현재 운영 중)
- 사이트: **https://bookforai.github.io/**
- 저장소: **https://github.com/bookforai/bookforai.github.io** (GitHub 조직 `bookforai`, 공개, `main` 브랜치 `/ (root)`를 GitHub Pages로 배포)
- `main`에 푸시하면 1분 안에 자동 반영됩니다. 검색엔진용 주소(canonical·og:url·JSON-LD·sitemap.xml·robots.txt)는 모두 이 주소 기준입니다.

### 방법 1. Netlify Drop (가장 쉬움, 코딩 불필요)
1. https://app.netlify.com/drop 에 접속해 무료 가입합니다.
2. 압축을 푼 `ai-encyclopedia-web` 폴더를 화면에 끌어다 놓습니다.
3. 몇 초 뒤 `https://이름.netlify.app` 주소가 생깁니다. Site settings에서 주소 이름을 바꿀 수 있습니다.
4. 내용을 고친 뒤에는 Deploys 탭에 폴더를 다시 끌어다 놓으면 됩니다.

### 방법 2. GitHub Pages (무료, 수정 이력 관리)
1. GitHub에서 새 저장소를 만들고 폴더 안의 파일을 모두 올립니다.
2. Settings → Pages → Branch를 `main`, 폴더를 `/ (root)`로 고르고 저장합니다.
3. `https://아이디.github.io/저장소이름/` 주소로 공개됩니다.

### 방법 3. Vercel / Cloudflare Pages
GitHub 저장소를 연결하면 자동 배포됩니다. 설정 파일(vercel.json)이 들어 있어 추가 설정이 필요 없습니다.
Cloudflare Pages는 Build command에 `node scripts/build-data.mjs`, Output directory에 `/`를 넣습니다.

## 새 AI 추가·수정하는 법 (주 1회 업데이트)
1. `data/tools.csv`를 엑셀이나 구글 시트로 열어 한 줄을 추가합니다. 서비스를 내릴 때는 행을 지우지 말고 `상태`를 `종료`로 바꾸고, 종료일과 공식 안내 요지를 `주요 기능`·`이럴 때 추천`에 적고 `등록일`을 확인일(오늘 날짜)로 고칩니다. 그러면 운영 중 목록·추천·비교·통계에서 빠지고 종료 기록 페이지가 남습니다.
   - 대분류는 기존 18개 중 하나, 요금은 무료/부분무료/유료, 한국어 지원은 O/△/X, 난이도는 입문/중급/고급, 국내/해외 중 하나로 씁니다.
   - 추천 대상은 쉼표로 구분합니다. 예: `직장인,학생`
2. CSV(UTF-8)로 저장합니다.
3. 데이터 다시 만들기
   - Netlify(GitHub 연결)·Vercel·Cloudflare: 저장소에 올리면 자동으로 `data/data.js`가 다시 만들어집니다.
   - Netlify Drop·GitHub Pages: 컴퓨터에 Node.js를 설치하고 폴더에서 `node scripts/build-data.mjs`를 실행한 뒤 올립니다.
4. 오프라인 캐시를 새로 고치려면 `sw.js`의 `VERSION` 값을 `aiwiki-v14`처럼 올립니다.
5. AI를 추가·삭제했다면 `index.html`의 네 곳도 함께 손봅니다.
   - `<section class="ssr-fallback">`(첫 화면 정적 HTML)의 분류별 개수·무료 통계 문구와 대표 AI 링크
   - `<noscript>` 안의 분류별 목록(도구 개수만큼 `<li>`가 있어야 함)
   - 구조화 데이터(JSON-LD)의 `ItemList` — `numberOfItems`와 `itemListElement`(서비스명·URL)
   - 자주 묻는 질문(FAQ)의 개수·통계 문구와 그 아래 `FAQPage`의 같은 문장

## AI 소식·팁 칼럼 추가하는 법
1. `data/news.json`의 `articles` 배열 **맨 앞**에 한 건을 추가합니다.
   ```json
   {
     "id": "고유-영문-슬러그",
     "date": "2026-12-16",
     "cat": "AI 소식",
     "title": "제목",
     "summary": "한두 줄 요약",
     "minutes": 3,
     "tools": ["ChatGPT", "Claude"],
     "body": [ { "type": "p", "text": "문단" }, { "type": "h", "text": "소제목" }, { "type": "ul", "items": ["항목1", "항목2"] }, { "type": "tip", "text": "강조 상자" } ]
   }
   ```
   - v86(2027-01-02)부터 `img`(실제 캡처 그림: `src`는 사이트 루트 기준 `assets/news/...`·`alt`·`caption`·`w`·`h`)와 `table`(비교 표: `caption`·`head` 배열·`rows` 2차원 배열, 첫 칸은 행 제목) 블록도 본문에 넣을 수 있습니다. 정적 페이지(`news/{id}.html`)에서는 `../assets/news/...`로, 사이트 안 화면(`#/news?id=...`)에서는 `assets/news/...`로 자동 해석되고, 모바일에서는 표가 카드형으로 펼쳐집니다. 이미지 파일은 `assets/news/`에 가로 1200px 이하로 최적화해 둡니다.
2. `tools`에 넣은 이름은 `data/tools.csv`의 `서비스명`과 같아야 본문 아래 '바로가기' 버튼이 생깁니다.
3. `node scripts/build-data.mjs`를 실행하고 `sw.js`의 `VERSION`을 올린 뒤 커밋·푸시합니다. 이때 `news/{id}.html` 정적 페이지·`rss.xml`·`sitemap.xml`도 함께 다시 만들어집니다(사라진 글의 옛 페이지는 자동 정리). `npm test`로 `scripts/test-seo.mjs`의 칼럼 페이지 검사까지 통과하는지 확인하세요.

## 검색엔진 최적화(SEO) 메모
- `index.html`의 title·description·Open Graph 문구는 핵심 검색어(AI 대백과사전, AI 백과사전, AI 사이트 추천, AI 추천, AI 비교, 무료 AI)를 자연스럽게 담고 있습니다. description은 네이버 권장 80자 이내를 지키세요. 화면 이동 시 제목을 바꾸는 코드는 `assets/app.js`의 `route()`에 있습니다.
- 링크 프리뷰 메타 태그(`meta description`·`og:title`·`og:description`·`og:image:alt`·`twitter:title`·`twitter:description`)에는 서비스 개수·분류 수·칼럼 편 수·구독료 개수처럼 바뀌는 숫자를 넣지 않습니다(2026-12-28 사용자 요청). 개수는 본문·JSON-LD 통계에만 적고, 메타 태그는 고정 문구로 둡니다(`tools/index.html`·`news/index.html`·`features/ai-saver.html`도 같습니다).
- 구조화 데이터는 `WebSite`(사이트 정보 + `SearchAction`), `CollectionPage`+`ItemList`(운영 중 261개 목록), `FAQPage`(하단 자주 묻는 질문) 세 가지이며, 화면에 보이는 문장과 같아야 합니다. `?q=검색어` 주소는 전체 목록 검색으로 이어집니다.
- 칼럼 정적 페이지: `news/{id}.html`은 `data/news.json`에서 자동 생성되며, 칼럼 하나가 검색 결과에서 독립된 문서로 잡히도록 `Article`·`BreadcrumbList` 구조화 데이터와 고유 canonical을 넣습니다. 사이트 안의 `#/news?id=...` 화면은 그대로 두고, **공유 버튼은 정적 주소**를 씁니다.
- 기능 안내 정적 페이지: `features/ai-compare.html`·`features/ai-mbti.html`·`features/ai-saver.html`은 `scripts/build-data.mjs`가 `data/tools.csv`와 `assets/fun.js`(MBTI 16유형·구독료 13종)를 읽어 생성합니다. `WebPage`·`BreadcrumbList`(+MBTI `FAQPage`) 구조화 데이터, 표, 사이트 기능(`#/compare`·`#/mbti`·`#/saver`) 링크를 담고 `sitemap.xml`에 들어갑니다.
- 서비스 상세·허브 정적 페이지: `tools/{slug}.html` 265개(운영 중 261개 + 종료 기록 4개)와 `tools/index.html`은 같은 스크립트가 `data/tools.csv`에서 생성합니다. `상태=종료` 서비스는 `종료` 배지와 종료 안내만 담은 기록 페이지(`WebPage`·`BreadcrumbList`)로 만들고 목록·추천·비교에서 제외합니다. 서비스마다 `SoftwareApplication`·`WebPage`·`BreadcrumbList`(홈 → 전체 목록 → 분류 → 서비스) 구조화 데이터와 고유 title·description을 넣습니다. 슬러그는 서비스명의 영문·숫자를 쓰고(한글명은 `ai-{id}`), 겹치면 `-{id}`를 붙입니다. **v85(2027-01-02) 애드센스 재심사('가치가 별로 없는 콘텐츠') 대응**: `scripts/build-data.mjs`의 `CORE_INDEX_NAMES`에 든 핵심 대표 AI 서비스 30개만 `<meta name="robots" content="index, follow, max-image-preview:large">`로 두어 `sitemap.xml`에 포함하고, 나머지 서비스 상세 페이지 217개와 종료 기록 페이지 4개(합 221개)는 **파일·링크를 그대로 둔 채** `<meta name="robots" content="noindex, follow">`로 두고 `sitemap.xml`에서 뺍니다. `tools/index.html` 허브는 `index, follow` + `sitemap.xml` 포함입니다. 이 규칙은 `build-data.mjs`가 만들므로 매일 최신화 루틴이 돌아도 그대로 유지됩니다(핵심 서비스를 더하려면 `CORE_INDEX_NAMES`에 `data/tools.csv`의 서비스명을 그대로 추가). 검증은 `scripts/test-seo.mjs`의 v85 점검이 합니다.
- 신뢰 페이지·푸터: 애드센스 ‘가치가 별로 없는 콘텐츠’ 보완(v66)으로 `about.html`·`editorial-policy.html`·`contact.html`·`privacy.html`을 추가하고, 모든 정적 페이지 푸터(`footHtml`)와 `index.html` 푸터를 이 4개 페이지·`tools/index.html`과 연결했습니다. v69에서 `terms.html`(이용약관·면책조항)을 더하고, 푸터·사이드바·초기 정적 HTML(index.html의 `ssr-fallback`)을 `terms.html`·`news/index.html`·편집 기준과 연결했습니다.
- RSS 피드: `rss.xml`은 `data/news.json`에서 자동 생성되며 `index.html` head의 `<link rel="alternate" type="application/rss+xml">`로 알립니다. 각 item의 `<description>`에는 네이버 RSS 제출 안내에 맞춰 요약과 본문 전체를 CDATA(엔터티 인코딩 HTML)로 담습니다. 네이버 서치어드바이저·구글 서치콘솔의 RSS 제출에 이 주소를 쓰세요.
- 네이버 검색(Yeti) 대비: `index.html`의 `<section class="ssr-fallback">`은 자바스크립트를 실행하지 않는 로봇을 위해 h1·h2·18개 분류별 h3(분류 필터 링크·대표 AI 내부 링크)·무료 통계·고르는 기준·칼럼/기능 안내 정적 페이지 링크를 첫 HTML에 담습니다. `privacy.html`을 포함한 모든 HTML에 `naver-site-verification`·RSS 링크·OG 태그를 유지하세요. `scripts/test-seo.mjs`의 네이버 점검 항목(분류 18개 링크·대표 AI·설명 80자·중복 문서·RSS 본문 전체·JSON-LD)을 통과해야 합니다.
- 공유용 대표 이미지는 `assets/og-cover-fixed.png`(1200×630, 고정 문구)입니다. 서비스 개수·분류 수처럼 바뀌는 숫자는 이미지에 넣지 않습니다. 문구를 바꿀 때는 `python3 scripts/make-og-cover.py`로 다시 만들고 새 파일 이름(과 `scripts/build-data.mjs`의 `OG_IMAGE`, 정적 HTML·`scripts/test-seo.mjs`)을 함께 바꿔야 SNS의 예전 이미지 캐시를 피할 수 있습니다. 구 주소용으로 같은 이미지를 `assets/og-cover.png`에도 둡니다.
- 검색엔진 등록: Google Search Console·네이버 서치어드바이저에 `https://bookforai.github.io/` 등록, `sitemap.xml`·`rss.xml` 제출, robots.txt 확인(`Googlebot`·`Yeti`·`Daumoa`·`Bingbot`·`*` 모두 허용).
- 커밋 전 `npm test`로 검색·찜 기능과 SEO 점검(`scripts/test-seo.mjs`)을 한 번에 확인하세요.

## 노션과 함께 쓰기
노션 데이터베이스를 원본으로 쓰고 싶다면, 노션 데이터베이스 → `...` → 내보내기 → CSV로 받은 뒤
열 이름이 tools.csv와 같은지 확인하고 `data/tools.csv`를 덮어쓰면 됩니다.

## 알아둘 점
- 요금과 한국어 지원 여부는 자주 바뀌므로 공개 전에 각 공식 사이트에서 확인해 주세요.
- 찜 목록은 방문자 각자의 브라우저에만 저장됩니다.
