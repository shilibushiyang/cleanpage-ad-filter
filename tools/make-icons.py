#!/usr/bin/env python3
"""Generate CleanPage icon PNGs from vector-style shapes (no external assets).

Requires Pillow (temporary install is fine):
    python -m pip install --target <tmp> pillow
    PYTHONPATH=<tmp> python tools/make-icons.py
"""
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "extension" / "icons"
STORE = ROOT / "store-assets"


def lerp(a, b, t):
    return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))


def star_points(cx, cy, outer, inner):
    pts = []
    import math
    for i in range(8):
        ang = math.radians(-90 + i * 45)
        r = outer if i % 2 == 0 else inner
        pts.append((cx + math.cos(ang) * r, cy + math.sin(ang) * r))
    return pts


def rounded_line(draw, p1, p2, width, fill):
    draw.line([p1, p2], fill=fill, width=width)
    r = width / 2
    for x, y in (p1, p2):
        draw.ellipse((x - r, y - r, x + r, y + r), fill=fill)


def render_icon(size):
    scale = 6 if size <= 32 else 4
    S = size * scale
    k = S / 128.0
    top = (17, 133, 124)
    bottom = (10, 91, 85)
    bg = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    grad = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    gd = ImageDraw.Draw(grad)
    for y in range(S):
        t = y / max(1, S - 1)
        gd.line([(0, y), (S, y)], fill=lerp(top, bottom, t) + (255,))
    radius = round(S * 0.235)
    mask = Image.new("L", (S, S), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, S - 1, S - 1), radius=radius, fill=255)
    bg.paste(grad, (0, 0), mask)

    d = ImageDraw.Draw(bg)

    # page body
    px0, py0, px1, py1 = 34 * k, 26 * k, 88 * k, 102 * k
    page_mask = Image.new("L", (S, S), 0)
    pm = ImageDraw.Draw(page_mask)
    pm.rounded_rectangle((px0, py0, px1, py1), radius=round(9 * k), fill=255)
    pm.polygon([(69 * k, 20 * k), (95 * k, 20 * k), (95 * k, 47 * k)], fill=0)
    bg.paste((255, 255, 255, 255), (0, 0), page_mask)

    # folded corner
    fold_mask = Image.new("L", (S, S), 0)
    ImageDraw.Draw(fold_mask).polygon([(70 * k, 26 * k), (88 * k, 44 * k), (70 * k, 44 * k)], fill=255)
    bg.paste((198, 236, 228, 255), (0, 0), fold_mask)

    # text lines on page
    teal = (15, 118, 110, 255)
    stroke = max(2, round(6 * k))
    rounded_line(d, (47 * k, 63 * k), (76 * k, 63 * k), stroke, teal)
    rounded_line(d, (47 * k, 77 * k), (67 * k, 77 * k), stroke, teal)

    # sparkle (clean symbol) at top-right
    sp = star_points(97 * k, 25 * k, 14.5 * k, 4.4 * k)
    d.polygon(sp, fill=(251, 191, 36, 255))
    # tiny secondary sparkle
    sp2 = star_points(79 * k, 96 * k, 5.4 * k, 1.8 * k)
    d.polygon(sp2, fill=(251, 191, 36, 255))

    out = bg.resize((size, size), Image.LANCZOS)
    return out


def render_logo(size=300, tile=220):
    scale = 3
    S = size * scale
    bg = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    icon = render_icon(tile)
    icon = icon.resize((tile * scale, tile * scale), Image.LANCZOS)
    off = (S - tile * scale) // 2
    bg.alpha_composite(icon, (off, off))
    return bg.resize((size, size), Image.LANCZOS)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    STORE.mkdir(parents=True, exist_ok=True)
    for s in (16, 32, 48, 128):
        img = render_icon(s)
        img.save(OUT / f"icon{s}.png", optimize=True)
        print("icon", s)
    render_logo(300, 220).save(STORE / "logo-300.png", optimize=True)
    print("logo-300")


if __name__ == "__main__":
    main()