/* AI 대백과사전 스마트 검색 엔진
 * - 대소문자·띄어쓰기·문장부호를 무시한 부분 일치
 * - 여러 단어는 토큰별 AND(정확히 맞는 결과가 없을 때만 일부 일치로 완화)
 * - 한글 음차/별칭(지피티 ↔ ChatGPT)과 유의어 사전(누끼 → 배경제거·이미지) 확장
 * - 서비스명 > 별칭 > 분류 > 핵심 특징 > 추천 상황 > 유의어 순의 관련도 점수
 * 브라우저에서는 window.AI_SEARCH, Node 테스트에서는 globalThis.AI_SEARCH 로 쓴다.
 */
(function (global) {
  "use strict";

  /* ---------- 한글 음차·별칭 (값은 data/tools.csv 의 서비스명 그대로) ---------- */
  var ALIAS = {
    "챗gpt": "ChatGPT", "챗지피티": "ChatGPT", "지피티": "ChatGPT", "gpt": "ChatGPT", "chatgpt": "ChatGPT",
    "오픈ai챗": "ChatGPT", "챗": "ChatGPT",
    "달리": "ChatGPT 이미지", "dalle": "ChatGPT 이미지", "dall-e": "ChatGPT 이미지", "챗지피티이미지": "ChatGPT 이미지",
    "챗지피티에이전트": "ChatGPT 에이전트",
    "클로드": "Claude", "클로드ai": "Claude", "앤트로픽": "Claude", "anthropic": "Claude",
    "클로드코드": "Claude Code", "클로드듀엣": "Claude Duet", "클로드듀얼": "Claude Duet",
    "제미나이": "Gemini", "제미니": "Gemini", "구글제미나이": "Gemini", "바드": "Gemini", "bard": "Gemini",
    "제미나이에이전트": "Google Gemini 에이전트",
    "나노바나나": "Gemini 이미지(Nano Banana)", "나노바나나3": "Gemini 이미지(Nano Banana)",
    "제미나이이미지": "Gemini 이미지(Nano Banana)", "나노바나나프로": "Gemini 이미지(Nano Banana)",
    "코파일럿": "Microsoft Copilot", "마이크로소프트코파일럿": "Microsoft Copilot", "ms코파일럿": "Microsoft Copilot",
    "깃허브코파일럿": "GitHub Copilot", "깃헙코파일럿": "GitHub Copilot",
    "m365": "Microsoft 365 Copilot", "마이크로소프트365": "Microsoft 365 Copilot", "오피스코파일럿": "Microsoft 365 Copilot",
    "msoffice": "Microsoft 365 Copilot",
    "그록": "Grok", "그로크": "Grok", "xai": "Grok",
    "딥시크": "DeepSeek", "딥씩": "DeepSeek", "딥식": "DeepSeek",
    "메타ai": "Meta AI", "메타에이아이": "Meta AI",
    "르챗": "Le Chat", "미스트랄": "Le Chat", "mistral": "Le Chat",
    "큐웬": "Qwen Chat", "큐원": "Qwen Chat", "알리바바ai": "Qwen Chat",
    "키미": "Kimi", "포": "Poe",
    "뤼튼": "뤼튼(wrtn)", "wrtn": "뤼튼(wrtn)",
    "에이닷": "에이닷올(A.ll)", "에이닷올": "에이닷올(A.ll)", "adot": "에이닷올(A.ll)",
    "톡톡": "톡톡박사", "톡톡박사": "톡톡박사", "카톡ai": "톡톡박사",
    "이음": "이음큐브", "이음큐브": "이음큐브",
    "캐릭터ai": "Character.AI", "캐릭터에이아이": "Character.AI",
    "퍼플렉시티": "Perplexity", "펄플렉시티": "Perplexity", "퍼플렉": "Perplexity", "perplexity": "Perplexity",
    "노트북lm": "NotebookLM", "노트북엘엠": "NotebookLM", "노트북엘엠ai": "NotebookLM",
    "젠스파크": "Genspark", "겐스파크": "Genspark",
    "라이너": "Liner", "펠로": "Felo", "컨센서스": "Consensus",
    "엘리시트": "Elicit", "사이스페이스": "SciSpace",
    "시맨틱스칼라": "Semantic Scholar", "시맨틱스콜라": "Semantic Scholar", "세만틱스칼라": "Semantic Scholar",
    "커넥티드페이퍼": "Connected Papers", "커넥티드페이퍼스": "Connected Papers",
    "딥엘": "DeepL", "딥l": "DeepL", "deepl": "DeepL",
    "파파고": "파파고", "papago": "파파고",
    "그래멀리": "Grammarly", "그래머리": "Grammarly", "그라머리": "Grammarly",
    "퀼봇": "QuillBot", "퀼": "QuillBot",
    "워드튠": "Wordtune", "재스퍼": "Jasper", "카피ai": "Copy.ai", "카피에이아이": "Copy.ai",
    "수도라이트": "Sudowrite", "스도라이트": "Sudowrite",
    "미드저니": "Midjourney", "미드져니": "Midjourney", "미저니": "Midjourney",
    "파이어플라이": ["Adobe Firefly", "Fireflies"], "어도비파이어플라이": "Adobe Firefly",
    "아이디어그램": "Ideogram", "이데오그램": "Ideogram", "아이디오그램": "Ideogram",
    "레오나르도": "Leonardo.Ai", "레오나르도ai": "Leonardo.Ai",
    "플럭스": "FLUX", "크레아": "Krea",
    "리크래프트": "Recraft", "프리픽": "Freepik AI", "프리픽ai": "Freepik AI",
    "포토룸": "Photoroom", "포토룸ai": "Photoroom",
    "배경제거": ["Photoroom", "Canva"], "누끼": ["Photoroom", "Canva"],
    "매그니픽": "Magnific", "매그니피크": "Magnific",
    "베오": "Google Veo(Flow)", "veo": "Google Veo(Flow)", "구글베오": "Google Veo(Flow)", "flow agent": "Google Veo(Flow)", "플로우 에이전트": "Google Veo(Flow)", "flow.google.com": "Google Veo(Flow)", "플로우에이전트": "Google Veo(Flow)",
    "런웨이": "Runway", "클링": "Kling", "피카": "Pika", "피카ai": "Pika",
    "루마": "Luma Dream Machine", "드림머신": "Luma Dream Machine", "루마드림머신": "Luma Dream Machine",
    "하이루오": "Hailuo", "하일루오": "Hailuo", "힉스필드": "Higgsfield",
    "헤이젠": "HeyGen", "신디시아": "Synthesia", "신테시아": "Synthesia",
    "캡컷": "CapCut", "캡컷ai": "CapCut", "브루": "Vrew", "브루ai": "Vrew",
    "디스크립트": "Descript", "오퍼스클립": "OpusClip", "오푸스클립": "OpusClip",
    "인비디오": "Invideo", "일레븐랩스": "ElevenLabs", "elevenlabs": "ElevenLabs",
    "타입캐스트": "Typecast", "클로바더빙": "CLOVA Dubbing", "수노": "Suno", "유디오": "Udio",
    "리리아": "Google Flow Music(Lyria 4)", "lyria": "Google Flow Music(Lyria 4)", "리리아4": "Google Flow Music(Lyria 4)",
    "플로우뮤직": "Google Flow Music(Lyria 4)", "flowmusic": "Google Flow Music(Lyria 4)", "구글뮤직": "Google Flow Music(Lyria 4)",
    "스테이블오디오": "Stable Audio", "어도비팟캐스트": "Adobe Podcast",
    "크리스프": "Krisp", "스피치파이": "Speechify",
    "감마": "Gamma", "감마ai": "Gamma", "캔바": "Canva", "캔바ai": "Canva", "칸바": "Canva",
    "미리캔버스": "미리캔버스", "뷰티풀ai": "Beautiful.ai", "냅킨": "Napkin",
    "피치": "Pitch", "피그마": "Figma", "루카": "Looka",
    "노션": "Notion AI", "노션ai": "Notion AI", "notion": "Notion AI",
    "클로바노트": "클로바노트", "clovanote": "클로바노트",
    "다글로": "다글로", "daglo": "다글로",
    "오터": "Otter.ai", "오터ai": "Otter.ai", "otter": "Otter.ai",
    "파이어플라이즈": "Fireflies", "티엘디브이": "tl;dv", "tldv": "tl;dv",
    "그래놀라": "Granola", "릴리스": "릴리스(Lilys AI)", "릴리즈": "릴리스(Lilys AI)", "lilys": "릴리스(Lilys AI)",
    "챗pdf": "ChatPDF", "챗피디에프": "ChatPDF", "모션": "Motion", "리클레임": "Reclaim",
    "줄리어스": "Julius AI", "로우즈": "Rows",
    "ai스튜디오": "Google AI Studio", "구글ai스튜디오": "Google AI Studio", "제미나이스튜디오": "Google AI Studio",
    "커서": "Cursor", "커서에디터": "Cursor", "코덱스": "OpenAI Codex",
    "윈드서프": "Windsurf", "레플릿": "Replit", "리플릿": "Replit",
    "러버블": "Lovable", "러브어블": "Lovable", "볼트": "Bolt",
    "브이제로": "v0", "v0": "v0", "마누스": "Manus",
    "재피어": "Zapier", "자피어": "Zapier", "메이크": "Make", "메이크ai": "Make",
    "엔에이트엔": "n8n", "엔팔엔": "n8n", "린디": "Lindy", "디파이": "Dify",
    "뮤즈": "Meta 뮤즈(Muse)", "메타뮤즈": "Meta 뮤즈(Muse)",
    "버드": "버드(bird)", "bird": "버드(bird)", "네이버버드": "버드(bird)", "버드ai": "버드(bird)",
    "액트엔진": "액트엔진 AI", "액트엔진ai": "액트엔진 AI", "actengine": "액트엔진 AI", "라인플러스": "액트엔진 AI",
    "피클": "피클(Pickle)", "pickle": "피클(Pickle)",
    "마인드트립": "마인드트립(Mindtrip)", "레일라": "레일라(Layla)",
    "원더플랜": "원더플랜(Wonderplan)", "wonderplan": "원더플랜(Wonderplan)", "원더플랜ai": "원더플랜(Wonderplan)",
    "가이드긱": "가이드긱(GuideGeek)", "guidegeek": "가이드긱(GuideGeek)", "가이드긱ai": "가이드긱(GuideGeek)", "매타도르": "가이드긱(GuideGeek)",
    "원더로그": "원더로그(Wanderlog)", "wanderlog": "원더로그(Wanderlog)",
    "로밍어라운드": "로밍어라운드(Roam Around)", "로밍": "로밍어라운드(Roam Around)", "roamaround": "로밍어라운드(Roam Around)", "roam around": "로밍어라운드(Roam Around)",
    "ai콕콕": "AI콕콕 플래너", "콕콕": "AI콕콕 플래너", "콕콕플래너": "AI콕콕 플래너", "ai콕콕플래너": "AI콕콕 플래너", "한국관광공사": "AI콕콕 플래너", "대한민국구석구석": "AI콕콕 플래너",
    "칸미고": "Khanmigo", "칸아카데미": "Khanmigo",
    "매직스쿨": "MagicSchool", "브리스크": "Brisk Teaching", "브리스크티칭": "Brisk Teaching",
    "퀴즈렛": "Quizlet", "스픽": "스픽(Speak)", "스픽ai": "스픽(Speak)",
    "듀오링고": "Duolingo", "콴다": "콴다(QANDA)", "qanda": "콴다(QANDA)",
    "노라": "노라(Nora)", "노라ai": "노라(Nora)", "nora": "노라(Nora)", "noraai": "노라(Nora)",
    "헬로노라": "노라(Nora)", "hellonora": "노라(Nora)",
    "말해보카": "말해보카(Epop)", "말해보카ai": "말해보카(Epop)", "epop": "말해보카(Epop)", "이팝": "말해보카(Epop)", "이팝소프트": "말해보카(Epop)",
    "플랭": "플랭(Plang)", "플랭ai": "플랭(Plang)", "plang": "플랭(Plang)", "플랭잉글리시": "플랭(Plang)",
    "링글": "링글 AI 스피킹(Ringle)", "링글ai": "링글 AI 스피킹(Ringle)", "ringle": "링글 AI 스피킹(Ringle)", "ringleplus": "링글 AI 스피킹(Ringle)", "링글플러스": "링글 AI 스피킹(Ringle)",
    "톡팔": "Talkpal", "톡팔ai": "Talkpal", "talkpal": "Talkpal",
    "엘사": "ELSA Speak", "엘사스픽": "ELSA Speak", "엘사스피크": "ELSA Speak", "elsa": "ELSA Speak", "elsaspeak": "ELSA Speak",
    "프락티카": "Praktika", "프랙티카": "Praktika", "praktika": "Praktika",
    "애드크리에이티브": "AdCreative.ai", "프레디스": "Predis.ai",
    "허깅페이스": "Hugging Face", "허깅페이스ai": "Hugging Face",
    "오픈라우터": "OpenRouter", "올라마": "Ollama",
    "lm스튜디오": "LM Studio", "엘엠스튜디오": "LM Studio",
    "lm아레나": "LMArena", "엘엠아레나": "LMArena", "아레나": "LMArena",
    "아티피셜애널리시스": "Artificial Analysis",
    "데어스": "There's An AI For That", "theresanaiforthat": "There's An AI For That",
    "퓨처피디아": "Futurepedia", "툴리파이": "Toolify",
    "프로덕트헌트": "Product Hunt", "긱뉴스": "GeekNews", "geeknews": "GeekNews",
    "ai타임즈": "AI타임스", "에이아이타임스": "AI타임스", "aitimes": "AI타임스",
    "버피": "Buffy(버피)", "buffy": "Buffy(버피)", "프리버프": "Buffy(버피)", "freebuff": "Buffy(버피)",
    "킬로": "Kilo Code(킬로)", "킬로코드": "Kilo Code(킬로)", "킬로code": "Kilo Code(킬로)", "kilocode": "Kilo Code(킬로)", "kilo": "Kilo Code(킬로)",
    "애니메이커": "Agent Max(애니메이커)", "에니메이커": "Agent Max(애니메이커)", "animaker": "Agent Max(애니메이커)", "에이전트맥스": "Agent Max(애니메이커)", "agentmax": "Agent Max(애니메이커)",
    "웰로우즈": "Wellows(웰로우즈)", "웰로즈": "Wellows(웰로우즈)", "wellows": "Wellows(웰로우즈)", "ai노출": "Wellows(웰로우즈)", "인용추적": "Wellows(웰로우즈)",
    "카테시아": "Cartesia(카테시아)", "카르테시아": "Cartesia(카테시아)", "cartesia": "Cartesia(카테시아)", "소닉": "Cartesia(카테시아)", "sonic": "Cartesia(카테시아)",
    "에디트포토텍스트": "EditPhotoText(에디트포토텍스트)", "editphototext": "EditPhotoText(에디트포토텍스트)", "사진글자수정": "EditPhotoText(에디트포토텍스트)", "글자만바꾸기": "EditPhotoText(에디트포토텍스트)",
    "울파소": "ulpaso", "ulpaso": "ulpaso", "울파소ai": "ulpaso",
    "비스킷": "VISKIT AI(비스킷)", "비스킷ai": "VISKIT AI(비스킷)", "viskit": "VISKIT AI(비스킷)", "viskitai": "VISKIT AI(비스킷)", "비즈니": "VISKIT AI(비스킷)", "버즈니": "VISKIT AI(비스킷)",
    "키링": "키링(Keyring)", "keyring": "키링(Keyring)", "키링ai": "키링(Keyring)", "레브잇": "키링(Keyring)",
    "퍼플렉시티엔지니어링": "Perplexity for Engineering(퍼플렉시티 엔지니어링)", "퍼플렉시티forengineering": "Perplexity for Engineering(퍼플렉시티 엔지니어링)", "perplexityforengineering": "Perplexity for Engineering(퍼플렉시티 엔지니어링)", "퍼플렉시티코딩": "Perplexity for Engineering(퍼플렉시티 엔지니어링)", "퍼플렉시티cli": "Perplexity for Engineering(퍼플렉시티 엔지니어링)",
    "chatgptformarketing": "ChatGPT for Marketing", "챗지피티마케팅": "ChatGPT for Marketing", "마케팅플러그인": "ChatGPT for Marketing", "chatgpt마케팅": "ChatGPT for Marketing",
    "피시아이오": "Fish Audio(피시 오디오)", "피시오디오": "Fish Audio(피시 오디오)", "fishaudio": "Fish Audio(피시 오디오)", "fish": "Fish Audio(피시 오디오)", "피시에이아이오": "Fish Audio(피시 오디오)", "목소리복제": "Fish Audio(피시 오디오)",
    "모르겐": "Morgen(모르겐)", "morgen": "Morgen(모르겐)", "morgenmcp": "Morgen(모르겐)", "모르겐캘린더": "Morgen(모르겐)", "모르겐mcp": "Morgen(모르겐)",
    "에이전트콜": "AgentCall(에이전트콜)", "agentcall": "AgentCall(에이전트콜)", "에이전트콜ai": "AgentCall(에이전트콜)", "회의에이전트": "AgentCall(에이전트콜)", "agentcallai": "AgentCall(에이전트콜)",
    "매들랭": "매들랭(Madlen)", "madlen": "매들랭(Madlen)", "매들랭ai": "매들랭(Madlen)", "보이스루": "매들랭(Madlen)",
    "코지": "Koji", "koji": "Koji", "코지ai": "Koji", "koji.so": "Koji",
    "태리": "태리(Tarry)", "tarry": "태리(Tarry)", "태리ai": "태리(Tarry)", "tarryhere": "태리(Tarry)",
    "보스키": "Boski", "boski": "Boski", "보스키ai": "Boski", "boski.com": "Boski",
    "어니슬리": "Shop Honestly(어니슬리)", "honestly": "Shop Honestly(어니슬리)", "shophonestly": "Shop Honestly(어니슬리)", "shop honestly": "Shop Honestly(어니슬리)", "쇼핑후기검색": "Shop Honestly(어니슬리)",
    "callmd": "Call.md", "call.md": "Call.md", "콜md": "Call.md", "비디오db": "Call.md",
    "antigravity": "Google Antigravity(안티그래비티)", "안티그래비티": "Google Antigravity(안티그래비티)", "구글안티그래비티": "Google Antigravity(안티그래비티)", "antigravitymobile": "Google Antigravity(안티그래비티)",
    "recupra": "Recupra", "레쿠프라": "Recupra", "리쿠프라": "Recupra",
    "tinct": "Tinct AI(팅트)", "tinctai": "Tinct AI(팅트)", "tinct.ai": "Tinct AI(팅트)", "팅트": "Tinct AI(팅트)",
    "openvfx": "OpenVFX", "오픈vfx": "OpenVFX", "오픈브이에프엑스": "OpenVFX", "openvfx.ai": "OpenVFX", "open-era": "OpenVFX",
    "vfx": "OpenVFX", "게임vfx": "OpenVFX", "게임이펙트": "OpenVFX", "게임효과": "OpenVFX", "시각효과": "OpenVFX",
    "raomusic": "RaoMusic", "raomusic.com": "RaoMusic", "라오뮤직": "RaoMusic", "라오뮤직ai": "RaoMusic",
    "growingupvideoai": "Growing Up Video AI", "growingup": "Growing Up Video AI", "growingupvideo": "Growing Up Video AI", "성장영상": "Growing Up Video AI", "성장동영상": "Growing Up Video AI", "아이성장영상": "Growing Up Video AI",
    "playyy": "Playyy", "playyy.ai": "Playyy", "플레이yy": "Playyy", "플레이ai": "Playyy",
    "devin": "Devin", "데빈": "Devin", "데빈ai": "Devin", "cognition": "Devin", "코그니션": "Devin",
    "osaurus": "Osaurus", "osaurus.ai": "Osaurus", "오사우루스": "Osaurus", "오사우러스": "Osaurus",
    "instinct": "Instinct", "instinct.com": "Instinct", "인스팅트": "Instinct", "인스팅트ai": "Instinct",
    "krosai": "KrosAI MCP", "krosai mcp": "KrosAI MCP", "krosai-mcp": "KrosAI MCP", "크로스ai": "KrosAI MCP", "크로스에이아이": "KrosAI MCP", "전화번호mcp": "KrosAI MCP",
    "subq": "SubQ Savant(서브쿼드라틱)", "subquadratic": "SubQ Savant(서브쿼드라틱)", "subq.ai": "SubQ Savant(서브쿼드라틱)", "서브쿼드라틱": "SubQ Savant(서브쿼드라틱)", "사반트": "SubQ Savant(서브쿼드라틱)", "savant": "SubQ Savant(서브쿼드라틱)",
    "pana": "Pana", "heypana": "Pana", "pana.ai": "Pana", "파나": "Pana", "헤이파나": "Pana",
    "wonderreel": "WonderReel", "wonderreel.io": "WonderReel", "원더리얼": "WonderReel", "원더릴": "WonderReel"
,
    "vibe": "Le Chat", "mistral vibe": "Le Chat", "미스트랄바이브": "Le Chat", "미스트랄 바이브": "Le Chat", "바이브": "Le Chat",
    "hover": "Hover(호버)", "호버": "Hover(호버)", "hover ai": "Hover(호버)", "hcompany": "Hover(호버)", "h컴퍼니": "Hover(호버)", "맥음성에이전트": "Hover(호버)",
    "googlevids": "Google Vids(구글 비즈)", "google vids": "Google Vids(구글 비즈)", "구글비즈": "Google Vids(구글 비즈)", "구글vids": "Google Vids(구글 비즈)", "vids": "Google Vids(구글 비즈)", "vids.new": "Google Vids(구글 비즈)", "비즈": "Google Vids(구글 비즈)",
    "mumoo": "mumoo(뮤무)", "뮤무": "mumoo(뮤무)", "mumoo.app": "mumoo(뮤무)", "뮤직비디오": "mumoo(뮤무)", "가사영상": "mumoo(뮤무)",
    "hunyuan": "텐센트 허닝(Hunyuan)", "텐센트허닝": "텐센트 허닝(Hunyuan)", "허닝": "텐센트 허닝(Hunyuan)", "혼위안": "텐센트 허닝(Hunyuan)", "텐센트": "텐센트 허닝(Hunyuan)", "hy4.1": "텐센트 허닝(Hunyuan)", "hy4.1 flash": "텐센트 허닝(Hunyuan)", "workbuddy": "텐센트 허닝(Hunyuan)", "워크버디": "텐센트 허닝(Hunyuan)",
    "hearts": "하츠(Hearts)", "하츠": "하츠(Hearts)", "카카오하츠": "하츠(Hearts)", "카카오 하츠": "하츠(Hearts)", "hearts.kakao.com": "하츠(Hearts)", "카카오에이전트": "하츠(Hearts)", "죠르디": "하츠(Hearts)",
    "happyshrimp": "HappyShrimp 2.0(해피슈림프)", "해피슈림프": "HappyShrimp 2.0(해피슈림프)", "해피 슈림프": "HappyShrimp 2.0(해피슈림프)", "happyshrimp.ai": "HappyShrimp 2.0(해피슈림프)", "알리바바음악": "HappyShrimp 2.0(해피슈림프)",
    "secondbrain": "Second Brain for AI 4.2(세컨드 브레인)", "second brain": "Second Brain for AI 4.2(세컨드 브레인)", "세컨드브레인": "Second Brain for AI 4.2(세컨드 브레인)", "세컨드 브레인": "Second Brain for AI 4.2(세컨드 브레인)", "thesecondbrain": "Second Brain for AI 4.2(세컨드 브레인)", "ai공용메모리": "Second Brain for AI 4.2(세컨드 브레인)",
    "gpt-6.2 cyber": "GPT-6.2 Cyber", "gpt 6.2 cyber": "GPT-6.2 Cyber", "gpt6.2": "GPT-6.2 Cyber", "사이버모델": "GPT-6.2 Cyber", "daybreak": "GPT-6.2 Cyber", "gpt-6.2-cyber": "GPT-6.2 Cyber",
    "loglane": "Loglane", "로그레인": "Loglane", "loglane.dev": "Loglane", "polylane": "Loglane", "폴리레인": "Loglane",
    "neutrino": "Neutrino-2(뉴트리노-2)", "neutrino-2": "Neutrino-2(뉴트리노-2)", "뉴트리노": "Neutrino-2(뉴트리노-2)", "뉴트리노-2": "Neutrino-2(뉴트리노-2)", "fermion": "Neutrino-2(뉴트리노-2)", "페르미온": "Neutrino-2(뉴트리노-2)",
    "yuzu": "Yuzu Video(유즈)", "yuzu video": "Yuzu Video(유즈)", "유즈": "Yuzu Video(유즈)", "유즈비디오": "Yuzu Video(유즈)", "pixai": "Yuzu Video(유즈)", "픽사이": "Yuzu Video(유즈)", "애니메이션영상": "Yuzu Video(유즈)",
    "t3": "T3 Code", "t3code": "T3 Code", "t3 code": "T3 Code", "t3.codes": "T3 Code", "티쓰리코드": "T3 Code", "코딩에이전트관제": "T3 Code",
    "solidcraft": "SolidCraft", "솔리드크래프트": "SolidCraft", "solidcraft.io": "SolidCraft", "3dcad": "SolidCraft", "3d캐드": "SolidCraft", "파라메트릭cad": "SolidCraft",
    "fixa": "Fixa 2.0", "fixa 2.0": "Fixa 2.0", "fixa.dev": "Fixa 2.0", "픽사ai": "Fixa 2.0", "클라우드개발자": "Fixa 2.0",
    "heymint": "Hey Mint(헤이 민트)", "hey mint": "Hey Mint(헤이 민트)", "헤이민트": "Hey Mint(헤이 민트)", "헤이 민트": "Hey Mint(헤이 민트)", "hey-mint": "Hey Mint(헤이 민트)", "맥노치": "Hey Mint(헤이 민트)", "노치어시스턴트": "Hey Mint(헤이 민트)",
    "openclaw": "OpenClaw(오픈클로)", "open claw": "OpenClaw(오픈클로)", "오픈클로": "OpenClaw(오픈클로)", "openclaw.ai": "OpenClaw(오픈클로)", "클로우": "OpenClaw(오픈클로)", "오픈클로우": "OpenClaw(오픈클로)",
    "raven": "LangChain raven-1(래븐원)", "raven-1": "LangChain raven-1(래븐원)", "래븐": "LangChain raven-1(래븐원)", "래븐원": "LangChain raven-1(래븐원)", "langchain": "LangChain raven-1(래븐원)", "랭체인": "LangChain raven-1(래븐원)", "langsmith": "LangChain raven-1(래븐원)",
    "tinyasr": "TinyASR", "타이니asr": "TinyASR",
    "noca": "NVIDIA 오픈 컴퓨터 에이전트(NOCA)", "엔비디아": "NVIDIA 오픈 컴퓨터 에이전트(NOCA)", "엔비디아noca": "NVIDIA 오픈 컴퓨터 에이전트(NOCA)", "오픈컴퓨터에이전트": "NVIDIA 오픈 컴퓨터 에이전트(NOCA)", "컴퓨터사용에이전트": "NVIDIA 오픈 컴퓨터 에이전트(NOCA)",
    "hermes": "Hermes Agent", "hermes agent": "Hermes Agent", "헤르메스": "Hermes Agent", "헤르메스에이전트": "Hermes Agent", "nous": "Hermes Agent",
    "image2ppt": "Image2PPT", "이미지2ppt": "Image2PPT", "이미지투ppt": "Image2PPT",
    "roque": "Roque",
    "stepcode": "Step Code", "step code": "Step Code", "스텝코드": "Step Code", "stepfun": "Step Code", "스텝펀": "Step Code",
    "clipstyles": "ClipStyles", "clip styles": "ClipStyles", "클립스타일스": "ClipStyles", "클립스타일": "ClipStyles"
  };

  /* ---------- 유의어 사전 (일상어 → 실제 데이터에 쓰인 말) ---------- */
  var SYN_GROUPS = [
    {
      k: ["geo", "지오", "ai검색최적화", "ai노출", "ai인용", "챗gpt노출", "생성형검색최적화", "ai브랜드노출"],
      t: ["인용", "노출", "브랜드", "ai 검색", "개선안"]
    },
    {
      k: ["피피티", "ppt", "pptx", "파워포인트", "파포", "슬라이드", "발표", "발표자료", "제안서", "카드뉴스", "장표", "덱", "프리젠테이션", "프레지"],
      t: ["프레젠테이션", "슬라이드", "발표", "ppt", "제안서", "카드뉴스", "디자인"]
    },
    {
      k: ["디자인", "도식", "다이어그램", "인포그래픽", "포스터", "전단", "배너", "명함", "로고", "브랜딩", "상세페이지", "썸네일", "템플릿"],
      t: ["디자인", "로고", "포스터", "카드뉴스", "이미지", "프레젠테이션", "템플릿"]
    },
    {
      k: ["누끼", "배경지우기", "배경삭제", "배경날리기", "사진편집", "사진편집", "그림", "그림그리기", "그림생성", "이미지생성", "일러스트", "캐릭터그림", "웹툰", "사진보정", "보정", "업스케일", "고화질", "화질개선", "그려줘", "사진합성"],
      t: ["이미지", "사진", "그림", "배경제거", "일러스트", "업스케일"]
    },
    {
      k: ["쇼츠", "숏츠", "릴스", "유튜브", "동영상", "비디오", "자막", "영상편집", "숏폼", "브이로그", "영상생성", "애니메이션", "틱톡", "영상제작", "컷편집"],
      t: ["영상", "자막", "동영상", "비디오", "유튜브", "숏폼"]
    },
    {
      k: ["녹취", "녹음", "받아쓰기", "회의", "회의록", "속기", "통화녹음", "강의녹음", "인터뷰", "미팅", "회의요약", "회의정리", "기록", "음성기록"],
      t: ["회의록", "녹취", "받아쓰기", "요약", "기록", "회의", "업무생산성"]
    },
    {
      k: ["tts", "더빙", "나레이션", "내레이션", "목소리", "성우", "보이스", "음성합성", "음성변환", "오디오", "음질", "잡음", "노이즈", "읽어주기", "오디오북"],
      t: ["음성", "더빙", "나레이션", "목소리", "오디오", "음질"]
    },
    {
      k: ["작곡", "노래", "음악", "bgm", "사운드", "멜로디", "반주", "cm송", "효과음", "음원", "배경음악"],
      t: ["음악", "노래", "배경음", "효과음"]
    },
    {
      k: ["엑셀", "스프레드시트", "스프레드", "차트", "그래프", "통계", "데이터", "데이터분석", "csv", "대시보드", "sql", "집계", "시각화", "숫자정리"],
      t: ["데이터", "스프레드시트", "차트", "시각화"]
    },
    {
      k: ["코딩", "개발", "프로그래밍", "코드", "웹사이트", "홈페이지", "앱만들기", "웹앱", "사이트제작", "버그", "디버깅", "프론트엔드", "백엔드", "파이썬", "자바스크립트", "개발자", "노코드"],
      t: ["코딩", "개발", "코드", "웹앱", "프로그래밍"]
    },
    {
      k: ["블로그", "카피", "카피라이팅", "자소서", "자기소개서", "이메일", "메일", "작문", "글", "글쓰기", "첨삭", "교정", "맞춤법", "윤문", "보고서", "기획서", "소설", "시나리오", "인스타글", "문구", "에세이"],
      t: ["글쓰기", "문장", "교정", "카피", "문서작성"]
    },
    {
      k: ["영작", "번역", "통역", "영어", "외국어", "일본어", "중국어", "영어공부", "회화", "원서"],
      t: ["번역", "영어", "외국어", "회화"]
    },
    {
      k: ["언어공부", "외국어공부", "회화공부", "회화연습", "말하기연습", "스피킹", "발음", "발음교정", "어학", "어학공부", "제2외국어", "외국어학습"],
      t: ["회화", "외국어", "발음", "말하기"]
    },
    {
      k: ["공부", "과제", "레포트", "리포트", "논문", "시험", "문제", "퀴즈", "단어", "암기", "수업", "강의", "교재", "숙제", "교육", "튜터", "학습"],
      t: ["교육", "학습", "공부", "수업"]
    },
    {
      k: ["검색", "자료조사", "리서치", "조사", "출처", "팩트체크", "최신정보", "뉴스", "요약", "정리"],
      t: ["검색", "리서치", "조사", "출처"]
    },
    {
      k: ["식당", "맛집", "호텔", "숙소", "항공", "비행기", "기차", "ktx", "티켓", "예매", "여행", "숙박", "공연", "콘서트", "캠핑", "렌터카", "주문", "배달", "예약"],
      t: ["예약", "예매", "여행", "숙소", "항공", "티켓"]
    },
    {
      k: ["여행계획", "여행일정", "일정짜기", "일정표", "코스", "코스추천", "여행코스", "관광", "관광지", "명소", "휴가", "해외여행", "국내여행", "나들이", "여가", "여가생활", "놀거리", "가볼만한곳", "데이트코스", "여행플래너", "여행비서", "여행준비"],
      t: ["여행", "일정", "코스", "여가", "플래너", "관광"]
    },
    {
      k: ["자동", "자동화", "에이전트", "봇", "업무자동", "워크플로", "연동", "알림", "스케줄", "비서", "대행", "위임"],
      t: ["자동화", "에이전트", "업무", "연동", "비서"]
    },
    {
      k: ["광고", "마케팅", "홍보", "sns", "인스타", "인스타그램", "페이스북", "콘텐츠", "배너광고", "캠페인", "게시물"],
      t: ["마케팅", "광고", "sns", "콘텐츠", "게시물"]
    },
    {
      k: ["챗봇", "채팅", "대화", "질문", "챗", "상담"],
      t: ["대화", "챗봇", "질문", "대화형"]
    },
    {
      k: ["pdf", "문서", "계약서", "스캔", "노트", "메모", "회의메모"],
      t: ["문서", "pdf", "요약", "정리", "메모"]
    },
    {
      k: ["아바타", "얼굴", "가상인간", "립싱크", "얼굴합성"],
      t: ["아바타", "얼굴", "립싱크", "영상"]
    },
    {
      k: ["만들기", "제작", "생성", "만들", "만드는", "제작기"],
      t: ["생성", "제작", "만들기"]
    }
  ];

  /* ---------- 필터 성격의 말 (요금·한국어·난이도·국내외) ---------- */
  var FACETS = [
    { k: ["무료", "공짜", "프리", "free", "무료로", "공짜로"], s: function (t) { return t.price === "무료" ? 270 : t.price === "부분무료" ? 230 : 0; } },
    { k: ["유료", "결제", "유료만"], s: function (t) { return t.price === "유료" ? 250 : 0; } },
    { k: ["한글", "한국어", "국산", "우리말", "한국말"], s: function (t) { return t.ko === "O" ? 245 : t.ko === "△" ? 195 : 0; } },
    { k: ["국내", "한국", "국산"], s: function (t) { return t.region === "국내" ? 250 : 0; } },
    { k: ["해외", "외국", "글로벌"], s: function (t) { return t.region === "해외" ? 230 : 0; } },
    { k: ["입문", "초보", "초보자", "쉬운", "쉽게", "처음", "왕초보"], s: function (t) { return t.level === "입문" ? 250 : 0; } },
    { k: ["중급"], s: function (t) { return t.level === "중급" ? 250 : 0; } },
    { k: ["고급", "전문가", "어려운", "심화"], s: function (t) { return t.level === "고급" ? 250 : 0; } }
  ];

  /* ---------- 결과가 없을 때 보여 줄 인기 검색어 ---------- */
  var POPULAR = ["챗지피티", "누끼", "피피티", "회의록", "자소서", "쇼츠", "엑셀", "무료 이미지", "번역", "논문"];

  var PUNCT = /[()\[\]{}「」『』〈〉《》,.\/·:;'"`~!?+*&%$#@^|\\<>_\-=]/g;
  var PARTICLES = ["으로서", "으로써", "에서는", "에게서", "이라고", "라고는", "에서", "에게", "으로", "까지", "부터", "보다", "처럼", "만큼", "이나", "이라", "한테", "께서", "은", "는", "이", "가", "을", "를", "의", "에", "도", "와", "과", "로", "만", "랑"];

  var SYN_MAP = null;
  var FACET_MAP = null;

  function norm(s) {
    return String(s == null ? "" : s).toLowerCase().replace(/\s+/g, "").replace(PUNCT, "");
  }
  function stripParticle(t) {
    for (var i = 0; i < PARTICLES.length; i++) {
      var p = PARTICLES[i];
      if (t.length > p.length + 1 && t.slice(-p.length) === p) return t.slice(0, -p.length);
    }
    return t;
  }
  function tokenize(q) {
    var raw = String(q == null ? "" : q).trim();
    if (!raw) return [];
    var out = [];
    raw.split(/[\s,]+/).forEach(function (part) {
      var t = stripParticle(norm(part));
      if (t && out.indexOf(t) < 0) out.push(t);
    });
    return out;
  }

  function buildSynMap() {
    var m = {};
    SYN_GROUPS.forEach(function (g) {
      var terms = [];
      g.t.forEach(function (x) {
        var n = norm(x);
        if (n && terms.indexOf(n) < 0) terms.push(n);
      });
      g.k.forEach(function (x) {
        var key = norm(x);
        if (!key) return;
        var arr = m[key] || (m[key] = []);
        terms.forEach(function (term) {
          if (arr.indexOf(term) < 0) arr.push(term);
        });
      });
    });
    return m;
  }
  function buildFacetMap() {
    var m = {};
    FACETS.forEach(function (f) {
      f.k.forEach(function (x) {
        var key = norm(x);
        if (!key) return;
        (m[key] || (m[key] = [])).push(f.s);
      });
    });
    return m;
  }
  function facetScore(t, tok) {
    var fns = FACET_MAP[tok];
    if (!fns) return 0;
    var best = 0;
    for (var i = 0; i < fns.length; i++) {
      var s = fns[i](t);
      if (s > best) best = s;
    }
    return best;
  }

  /* ---------- 이름 → 별칭 색인 ---------- */
  function nameIndex(tools) {
    var idx = {};
    tools.forEach(function (t) {
      idx[norm(t.name)] = t.name;
      var m = String(t.name).match(/^(.*?)\s*\((.*)\)\s*$/);
      if (m) {
        if (!idx[norm(m[1])]) idx[norm(m[1])] = t.name;
        if (!idx[norm(m[2])]) idx[norm(m[2])] = t.name;
      }
    });
    return idx;
  }
  function buildAliases(tools) {
    var idx = nameIndex(tools);
    var byName = {};
    Object.keys(ALIAS).forEach(function (a) {
      var key = norm(a);
      if (!key) return;
      [].concat(ALIAS[a]).forEach(function (target) {
        var canon = idx[norm(target)];
        if (!canon) return;
        var list = byName[canon] || (byName[canon] = []);
        if (list.indexOf(key) < 0) list.push(key);
      });
    });
    return byName;
  }

  var API = {};

  API.normalize = norm;
  API.tokenize = tokenize;
  API.popular = POPULAR;
  API.synonymsOf = function (word) {
    if (!SYN_MAP) SYN_MAP = buildSynMap();
    return (SYN_MAP[norm(word)] || []).slice(0);
  };
  API.aliasIssues = function (tools) {
    var idx = nameIndex(tools);
    var bad = [];
    Object.keys(ALIAS).forEach(function (a) {
      [].concat(ALIAS[a]).forEach(function (target) {
        if (!idx[norm(target)] && bad.indexOf(target) < 0) bad.push(target);
      });
    });
    return bad;
  };

  API.prepare = function (tools) {
    if (!SYN_MAP) SYN_MAP = buildSynMap();
    if (!FACET_MAP) FACET_MAP = buildFacetMap();
    if (API._tools === tools) return;
    var byName = buildAliases(tools);
    tools.forEach(function (t) {
      t._s = {
        name: norm(t.name),
        cat: norm(t.cat),
        feat: norm(t.feat),
        when: norm(t.when),
        maker: norm(t.maker),
        target: norm((t.target || []).join(" ")),
        alias: byName[t.name] || [],
        words: String(t.name).split(/[\s()\/,]+/).map(norm).filter(function (w) { return w && w.length > 1; })
      };
    });
    API._tools = tools;
  };

  function directScore(t, tok, skipAlias) {
    var n = t._s, s = 0, len = tok.length, i;
    if (n.name === tok) s = 1000;
    else if (n.name.indexOf(tok) === 0) s = 830;
    else if (n.name.indexOf(tok) >= 0) s = len >= 3 ? 640 : 420;
    for (i = 0; i < n.words.length; i++) {
      if (n.words[i] === tok) { if (s < 760) s = 760; break; }
    }
    if (!skipAlias) {
      for (i = 0; i < n.alias.length; i++) {
        var a = n.alias[i];
        if (a === tok) { if (s < 960) s = 960; }
        else if (a.indexOf(tok) === 0) { if (s < 800) s = 800; }
        else if (len >= 2 && a.indexOf(tok) >= 0) { if (s < 600) s = 600; }
        else if (a.length >= 2 && tok.indexOf(a) === 0) { if (s < 540) s = 540; }
      }
    }
    if (n.cat.indexOf(tok) >= 0) { if (s < 320) s = 320; }
    if (n.feat.indexOf(tok) >= 0) { if (s < 210) s = 210; }
    if (n.when.indexOf(tok) >= 0) { if (s < 190) s = 190; }
    if (n.maker.indexOf(tok) >= 0) { if (s < 150) s = 150; }
    if (n.target.indexOf(tok) >= 0) { if (s < 130) s = 130; }
    var fs = facetScore(t, tok);
    if (fs > s) s = fs;
    return s;
  }

  function tokenScore(t, tok) {
    var best = directScore(t, tok);
    var via = [];
    var syns = SYN_MAP[tok];
    if (syns) {
      for (var i = 0; i < syns.length; i++) {
        var term = syns[i];
        if (term === tok) continue;
        var sc = Math.round(directScore(t, term, true) * 0.52);
        if (sc <= 0) continue;
        if (sc > best) {
          best = sc;
          via = [term];
        } else if (sc >= best * 0.55 && via.length < 4 && via.indexOf(term) < 0) {
          via.push(term);
        }
      }
      /* 여러 유의어가 함께 걸리면 조금 더 관련 있는 도구로 본다 */
      if (best > 0 && via.length > 1) best += Math.min(3, via.length - 1) * 12;
    }
    return { score: best, via: via };
  }

  function run(tools, toks, needAll) {
    var map = {}, hints = {}, n = 0;
    tools.forEach(function (t) {
      var total = 0, per = [], matched = 0, i, r;
      for (i = 0; i < toks.length; i++) {
        r = tokenScore(t, toks[i]);
        if (r.score > 0) {
          matched++;
          total += r.score;
          per.push({ tok: toks[i], score: r.score, via: r.via });
          if (r.via.length) {
            var h = hints[toks[i]] || (hints[toks[i]] = {});
            r.via.forEach(function (v) { h[v] = (h[v] || 0) + 1; });
          }
        } else if (needAll) {
          return;
        }
      }
      if (!matched) return;
      map[t.id] = { score: total, matched: matched, tokens: per };
      n++;
    });
    return { map: map, hints: hints, count: n, tokens: toks, relaxed: false };
  }

  /* 결과: { map: {id:{score,matched,tokens}}, hints, tokens, relaxed, count } 또는 null */
  API.scoreMap = function (tools, q) {
    var toks = tokenize(q);
    if (!toks.length) return null;
    API.prepare(tools);
    var res = run(tools, toks, true);
    if (!res.count && toks.length > 1) {
      res = run(tools, toks, false);
      res.relaxed = true;
      res.tokens = toks;
    }
    return res;
  };

  global.AI_SEARCH = API;
})(typeof window !== "undefined" ? window : globalThis);
