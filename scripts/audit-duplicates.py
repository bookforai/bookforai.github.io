#!/usr/bin/env python3
"""tools/*.html 197개 페이지의 문장 중복 감사.

35자 이상인 같은 문장이 몇 개 페이지에서 반복되는지 세고,
10%(20개 페이지) 이상 반복되는 문장이 있는지 보고합니다.
사용법: python3 scripts/audit-duplicates.py [기준페이지수]
"""
import glob, html, os, re, sys
from collections import defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
THRESHOLD_PAGES = int(sys.argv[1]) if len(sys.argv) > 1 else 20
MIN_LEN = 35

def visible_text(path):
    s = open(path, encoding="utf-8").read()
    # 본문(<main>)만 본다. 메타·스크립트·스타일 제외
    m = re.search(r"<main[\s\S]*?</main>", s)
    body = m.group(0) if m else s
    body = re.sub(r"<script[\s\S]*?</script>", " ", body)
    body = re.sub(r"<style[\s\S]*?</style>", " ", body)
    body = re.sub(r"<[^>]+>", "\n", body)
    body = html.unescape(body)
    return body

def sentences(text):
    out = set()
    for line in text.splitlines():
        line = re.sub(r"\s+", " ", line).strip()
        if len(line) < MIN_LEN:
            continue
        # 문장 단위로 나눈다 (마침표·물음표·느낌표 뒤 공백). 소수점·약어는 뒤가 숫자면 이어짐.
        parts = re.split(r"(?<=[.!?])\s+(?=[^0-9])", line)
        for p in parts:
            p = p.strip()
            if len(p) >= MIN_LEN:
                out.add(p)
    return out

files = sorted(f for f in glob.glob(os.path.join(ROOT, "tools", "*.html")) if not f.endswith("index.html"))
counts = defaultdict(set)
for f in files:
    for s in sentences(visible_text(f)):
        counts[s].add(os.path.basename(f))

over = sorted(((len(v), k) for k, v in counts.items() if len(v) >= THRESHOLD_PAGES), reverse=True)
total = len(files)
print(f"pages: {total}  min_len: {MIN_LEN}  threshold: {THRESHOLD_PAGES} pages ({THRESHOLD_PAGES*100//total}%)")
print(f"unique sentences >= {MIN_LEN} chars: {len(counts)}")
print(f"sentences repeated in >= {THRESHOLD_PAGES} pages: {len(over)}")
for n, k in over[:30]:
    print(f"  [{n:3d}/{total}] {k[:110]}")
print("TOP-REPEAT (any count >= 2):")
top = sorted(((len(v), k) for k, v in counts.items() if len(v) >= 2), reverse=True)
for n, k in top[:15]:
    print(f"  [{n:3d}/{total}] {k[:110]}")
print(f"sentences repeated in >=2 pages: {len(top)}")
