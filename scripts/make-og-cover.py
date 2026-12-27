#!/usr/bin/env python3
"""AI 대백과사전 링크 프리뷰(og:image) 커버 이미지 생성 스크립트.

서비스 개수·분류 수처럼 자주 바뀌는 숫자는 넣지 않고 고정 문구만으로
1200×630 PNG(assets/og-cover-fixed.png, assets/og-cover.png)를 만든다.
(디자인: 흰 배경, 파란 상단 바, AI 아이콘 + AI 대백과사전, 큰 제목 2줄,
 부제 1줄, 구분선, 하단 주소 + 배지 3개. 글꼴: Noto Sans KR Regular/SemiBold)

필요: Pillow (pip install pillow), 그리고 Noto Sans KR 정적 TTF 두 개.
  --fonts-dir 또는 환경변수 OG_FONT_DIR에 없으면 Google Fonts에서 자동으로 내려받는다.
  (기본 폰트 캐시: ~/.cache/aiwiki-og-fonts)

사용:
  python3 scripts/make-og-cover.py
  python3 scripts/make-og-cover.py --fonts-dir /path/to/fonts --out /tmp/cover.png
"""
from __future__ import annotations

import argparse
import os
import re
import sys
import urllib.request
from pathlib import Path

try:
    from PIL import Image, ImageDraw, ImageFont
except ImportError:  # pragma: no cover
    sys.exit("Pillow가 필요합니다: pip install pillow")

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "assets"

W, H = 1200, 630
BG = (247, 248, 250)
BLUE = (37, 99, 235)
PALE = (239, 244, 255)
INK = (17, 24, 39)
GRAY = (55, 65, 81)
MUTED = (107, 114, 128)
RULE = (229, 231, 235)
BORDER = (199, 215, 247)
WHITE = (255, 255, 255)

# ---- 고정 문구 (숫자 없음) ----
TITLE_1 = "목적별 AI 사이트 추천"          # 1줄째, 진한 글씨
TITLE_2 = "한눈에 찾는 AI 도구 모음"        # 2줄째, 파란 글씨
SUBTITLE = "하고 싶은 일로 찾는 한국어 AI 안내서"
BADGES = ["무료로 시작", "한국어 지원", "니즈별 추천"]
BRAND = "AI 대백과사전"
ICON_TEXT = "AI"
SITE_TEXT = "bookforai.github.io"

# ---- 글꼴 크기·위치 (기존 커버와 맞춘 값) ----
FONT_SIZES = {"Regular": {"icon": 35, "brand": 42, "subtitle": 30, "site": 24, "badge": 23}, "SemiBold": {"title": 77.25}}
TITLE_X, TITLE_1_Y, TITLE_2_Y = 97, 238, 338
SUBTITLE_X, SUBTITLE_Y = 96, 465
BRAND_X, BRAND_Y = 200, 107
SITE_X, SITE_Y = 96, 548
ICON_BOX = (96, 96, 180, 180)
ICON_RADIUS = 18
ICON_TEXT_CENTER = (136.5, 135)
RULE_Y = 530
BADGE_BOXES = [(639, 546, 786, 594), (798, 546, 945, 594), (957, 546, 1104, 594)]
BADGE_RADIUS = 12
BADGE_TEXT_CENTER_Y = 571

FONT_URLS_CSS = "https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;600&display=swap"


def ensure_fonts(fonts_dir: Path) -> dict[str, Path]:
    """Noto Sans KR Regular/SemiBold TTF 경로를 돌려준다. 없으면 Google Fonts에서 내려받는다."""
    fonts_dir.mkdir(parents=True, exist_ok=True)
    wanted = {"400": "NotoSansKR-Regular.ttf", "600": "NotoSansKR-SemiBold.ttf"}
    paths = {w: fonts_dir / name for w, name in wanted.items()}
    if all(p.exists() for p in paths.values()):
        return {"Regular": paths["400"], "SemiBold": paths["600"]}
    req = urllib.request.Request(FONT_URLS_CSS, headers={"User-Agent": ""})
    css = urllib.request.urlopen(req, timeout=30).read().decode("utf-8")
    for block in css.split("@font-face"):
        m_w = re.search(r"font-weight:\s*(\d+)", block)
        m_u = re.search(r"url\((https://[^)]+)\)", block)
        if not (m_w and m_u):
            continue
        weight = m_w.group(1)
        if weight in wanted and not paths[weight].exists():
            data = urllib.request.urlopen(m_u.group(1), timeout=60).read()
            paths[weight].write_bytes(data)
            print(f"downloaded {paths[weight].name} ({len(data)} bytes)")
    missing = [wanted[w] for w, p in paths.items() if not p.exists()]
    if missing:
        sys.exit("글꼴을 준비하지 못했습니다: " + ", ".join(missing) + f"\nGoogle Fonts에서 받아 {fonts_dir}에 넣어 주세요.")
    return {"Regular": paths["400"], "SemiBold": paths["600"]}


def draw_centered(d: ImageDraw.ImageDraw, text: str, font: ImageFont.FreeTypeFont, fill, cx: float, cy: float):
    """글자의 잉크 박스 중심이 (cx, cy)에 오도록 그린다."""
    probe = Image.new("L", (1200, 300), 0)
    ImageDraw.Draw(probe).text((50, 50), text, font=font, fill=255)
    bb = probe.getbbox()
    ix = (bb[0] + bb[2]) / 2 - 50
    iy = (bb[1] + bb[3]) / 2 - 50
    d.text((cx - ix, cy - iy), text, font=font, fill=fill)


def build(fonts: dict[str, Path]) -> Image.Image:
    reg = lambda key: ImageFont.truetype(str(fonts["Regular"]), FONT_SIZES["Regular"][key])
    semi = lambda key: ImageFont.truetype(str(fonts["SemiBold"]), FONT_SIZES["SemiBold"][key])

    im = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(im)

    # 배경 장식: 상단 파란 바, 오른쪽 위·아래 연한 원
    d.rectangle([0, 0, W - 1, 10], fill=BLUE)
    d.ellipse([880, -160, 1320, 280], fill=PALE)
    d.ellipse([1000, 510, 1360, 790], fill=PALE)

    # AI 아이콘 + 브랜드명
    d.rounded_rectangle(list(ICON_BOX), radius=ICON_RADIUS, fill=BLUE)
    draw_centered(d, ICON_TEXT, reg("icon"), WHITE, *ICON_TEXT_CENTER)
    d.text((BRAND_X, BRAND_Y), BRAND, font=reg("brand"), fill=INK)

    # 큰 제목 2줄 + 부제
    d.text((TITLE_X, TITLE_1_Y), TITLE_1, font=semi("title"), fill=INK)
    d.text((TITLE_X, TITLE_2_Y), TITLE_2, font=semi("title"), fill=BLUE)
    d.text((SUBTITLE_X, SUBTITLE_Y), SUBTITLE, font=reg("subtitle"), fill=GRAY)

    # 구분선, 하단 주소, 배지 3개
    d.rectangle([96, RULE_Y, 1104, RULE_Y + 1], fill=RULE)
    d.text((SITE_X, SITE_Y), SITE_TEXT, font=reg("site"), fill=MUTED)
    badge_font = reg("badge")
    for (x0, y0, x1, y1), label in zip(BADGE_BOXES, BADGES):
        d.rounded_rectangle([x0, y0, x1, y1], radius=BADGE_RADIUS, fill=WHITE, outline=BORDER, width=2)
        draw_centered(d, label, badge_font, BLUE, (x0 + x1) / 2, BADGE_TEXT_CENTER_Y)

    return im


def main():
    ap = argparse.ArgumentParser(description="AI 대백과사전 og:image 커버 생성")
    ap.add_argument("--fonts-dir", default=os.environ.get("OG_FONT_DIR", str(Path.home() / ".cache" / "aiwiki-og-fonts")))
    ap.add_argument("--out", default="", help="PNG를 이 경로 하나에만 저장 (기본: assets/og-cover-fixed.png + og-cover.png)")
    args = ap.parse_args()

    fonts = ensure_fonts(Path(args.fonts_dir))
    im = build(fonts)
    if args.out:
        out = Path(args.out)
        out.parent.mkdir(parents=True, exist_ok=True)
        im.save(out, optimize=True)
        print("saved", out)
    else:
        for name in ("og-cover-fixed.png", "og-cover.png"):
            p = ASSETS / name
            im.save(p, optimize=True)
            print("saved", p, p.stat().st_size, "bytes")


if __name__ == "__main__":
    main()
