#!/usr/bin/env python3
"""
把 MOSS 生成的图裁成网站需要的比例，输出到 assets/products/gen-*.jpg
用法: python3 prep_images.py
"""
import os, sys
from PIL import Image

BASE = "/Users/mlovolm/lsf-website-design/Redesign/assets"
GEN = os.path.join(BASE, "gen")
OUT = os.path.join(BASE, "products")

# 源文件 -> (输出名, 目标比例 w/h, 缩放宽度)
JOBS = [
    ("flat-burgundy-a.png", "gen-burgundy.jpg", 1.0, 900),
    ("flat-french.png",     "gen-french.jpg",   1.0, 900),
    ("flat-chrome.png",     "gen-chrome.jpg",   1.0, 900),
    ("flat-mocha.png",      "gen-mocha.jpg",    1.0, 900),
    ("macro-burgundy.png",  "gen-macro.jpg",    1.0, 900),
    ("hero-wide.png",       "gen-hero.jpg",    16/9, 1600),
]


def crop_to_ratio(im, ratio):
    w, h = im.size
    target = w / ratio
    if target <= h:               # 太高 -> 裁上下
        new_h = int(round(target))
        top = max(0, (h - new_h) // 2)
        return im.crop((0, top, w, top + new_h))
    new_w = int(round(h * ratio))  # 太宽 -> 裁左右
    left = max(0, (w - new_w) // 2)
    return im.crop((left, 0, left + new_w, h))


def main():
    if not os.path.isdir(GEN):
        sys.exit(f"no gen dir: {GEN}")
    made = 0
    for src, dst, ratio, width in JOBS:
        p = os.path.join(GEN, src)
        if not os.path.exists(p):
            print(f"skip (missing): {src}")
            continue
        im = Image.open(p).convert("RGB")
        im = crop_to_ratio(im, ratio)
        if im.width > width:
            im = im.resize((width, int(round(width / ratio))), Image.LANCZOS)
        out = os.path.join(OUT, dst)
        im.save(out, quality=88, optimize=True, progressive=True)
        print(f"{src:22s} -> {dst:18s} {im.size[0]}x{im.size[1]}")
        made += 1
    print(f"done: {made} image(s)")


if __name__ == "__main__":
    main()
