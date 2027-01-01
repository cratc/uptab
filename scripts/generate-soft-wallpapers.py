"""Reproduce the original CC0 soft-gradient collection; no external artwork.

Run from any directory: python scripts/generate-soft-wallpapers.py
Requires Pillow and NumPy. Stable IDs are preserved; WebP content hashes keep
updated images separate from a browser's cached previous collection.
"""
from __future__ import annotations

import hashlib
import io
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
CATALOG = ROOT / 'assets' / 'wallpapers'
WIDTH, HEIGHT = 2560, 1440
DATE = '2027-01-01'
# Palette endpoints, complementary lower-corner glow, and fold orientation.
ARTWORK = [
    ('abstract', '001', '冰川柔光', '#b6ccec', '#edf0f7', '#8bcacb', 'arc', 0.25),
    ('abstract', '002', '杏桃绸光', '#e5c5b7', '#f9eee5', '#d6bbdf', 'veil', 0.72),
    ('abstract', '003', '紫雾流纱', '#a9a9cf', '#e5dfe8', '#e9c2bb', 'arc', 1.15),
    ('nature', '001', '雾青漫光', '#a9c5b9', '#edf1e8', '#9db5c4', 'veil', 0.42),
    ('nature', '002', '潮汐浅蓝', '#9cbfcf', '#e2efed', '#b8d7cb', 'arc', 0.82),
    ('nature', '003', '燕麦微风', '#cdbba2', '#f4ecdd', '#bdc5b2', 'veil', 1.35),
    ('city', '001', '靛蓝暮幕', '#182b4d', '#536481', '#70638b', 'arc', 0.50),
    ('city', '002', '玫瑰余晖', '#89717c', '#e6ccc0', '#8987aa', 'veil', 1.00),
    ('city', '003', '银灰晨光', '#b0bbc5', '#f0f0ee', '#bbc8da', 'arc', 1.48),
    ('minimal', '001', '奶油纸境', '#dfd6c1', '#fbf6e9', '#eacdb6', 'paper', 0.65),
    ('minimal', '002', '墨夜微澜', '#141b2a', '#303f4f', '#3a575b', 'arc', 1.22),
    ('minimal', '003', '岩绿留白', '#bdc4b6', '#f0efe6', '#d5c9b7', 'paper', 1.64),
]
LABELS = {'abstract': '抽象', 'nature': '自然', 'city': '城市', 'minimal': '极简'}


def color(value: str) -> np.ndarray:
    return np.array([int(value[pos:pos + 2], 16) for pos in (1, 3, 5)], dtype=np.float32)


def draw_wallpaper(index: int, spec: tuple) -> Image.Image:
    category, _, _, shade, light, glow, kind, phase = spec
    # Normalized screen coordinates keep the composition independent of size.
    y, x = np.mgrid[0:HEIGHT, 0:WIDTH].astype(np.float32)
    x /= WIDTH - 1
    y /= HEIGHT - 1
    a, b, c = color(shade), color(light), color(glow)
    field = np.clip(0.21 + 0.57 * y + 0.16 * x + 0.11 * np.sin(x * 2.1 + phase), 0, 1)
    rgb = a + field[..., None] * (b - a)

    # Large, blurred color fields: detail stays near the margins rather than
    # behind the desktop clock and the central search input.
    haze = np.exp(-(((x - 0.92) / 0.54) ** 2 + ((y - 0.88) / 0.68) ** 2))
    rgb = rgb * (1 - 0.43 * haze[..., None]) + c * (0.43 * haze[..., None])
    upper = np.exp(-(((x - 0.37) / 0.64) ** 2 + ((y + 0.14) / 0.63) ** 2))
    rgb += upper[..., None] * (b - rgb) * 0.40

    dark = float(np.mean(b)) < 140
    strength = 0.78 if dark else 1.0
    if kind == 'arc':
        # An off-canvas elliptical surface catches a broad, soft rim of light.
        center_x = 0.92 + 0.14 * np.sin(phase)
        center_y = 1.22 + 0.08 * np.cos(phase)
        radius = np.sqrt(((x - center_x) / 1.10) ** 2 + ((y - center_y) / 1.05) ** 2)
        rim = np.exp(-((radius - 0.85) / 0.058) ** 2)
        shadow = np.exp(-((radius - 0.92) / 0.11) ** 2)
        broad = np.exp(-((radius - 0.70) / 0.24) ** 2)
        rgb += strength * (rim[..., None] * 13 - shadow[..., None] * 6 + broad[..., None] * 4)
        distant = np.exp(-((radius - 1.18) / 0.14) ** 2)
        rgb += distant[..., None] * (c - rgb) * 0.14
    elif kind == 'veil':
        # A gentle fold bends through the lower third, with no hard linework.
        curve = 0.73 + 0.16 * np.sin(x * 4.0 + phase) - 0.12 * x
        distance = y - curve
        silk = np.exp(-((distance + 0.015) / 0.10) ** 2)
        shadow = np.exp(-((distance - 0.11) / 0.15) ** 2)
        rgb += strength * (silk[..., None] * 12 - shadow[..., None] * 7)
        tint = np.exp(-((distance + 0.25) / 0.28) ** 2)
        rgb += tint[..., None] * (c - rgb) * 0.15
    else:
        # Almost blank cotton paper with a faint curved wash near one edge.
        wash = np.exp(-(((x - 0.12) / 0.7) ** 2 + ((y - 1.04) / 0.4) ** 2))
        rgb += wash[..., None] * (c - rgb) * 0.30
        fold = np.exp(-((y - 0.90 + 0.14 * np.sin(x * 2.0 + phase)) / 0.16) ** 2)
        rgb += fold[..., None] * 3.0

    # Seeded sub-pixel grain dithers gradients and gives a restrained paper feel.
    rng = np.random.default_rng(20270101 + index)
    grain = rng.normal(0, 0.58 if kind != 'paper' else 0.82, (HEIGHT, WIDTH))
    weave = 0.10 * np.sin(x * WIDTH * 1.67) * np.sin(y * HEIGHT * 1.23)
    rgb += (grain + weave)[..., None]
    return Image.fromarray(np.clip(np.rint(rgb), 0, 255).astype(np.uint8))


def webp_bytes(image: Image.Image, quality: int) -> bytes:
    buffer = io.BytesIO()
    image.save(buffer, format='WEBP', quality=quality, method=6, exact=True)
    return buffer.getvalue()


def contact_sheet(images: list[Image.Image], items: list[dict]) -> Path:
    folder = ROOT / 'frontend' / 'test-results' / 'soft-wallpapers'
    folder.mkdir(parents=True, exist_ok=True)
    sheet = Image.new('RGB', (1336, 696), '#f3f3f5')
    canvas = ImageDraw.Draw(sheet)
    try:
        font = ImageFont.truetype('C:/Windows/Fonts/msyh.ttc', 18)
    except OSError:
        font = ImageFont.load_default()
    for index, (image, item) in enumerate(zip(images, items)):
        left, top = 16 + index % 4 * 330, 16 + index // 4 * 226
        sheet.paste(image.resize((314, 177), Image.Resampling.LANCZOS), (left, top))
        canvas.text((left, top + 185), item['title'], fill='#252a32', font=font)
    target = folder / 'contact-sheet.png'
    sheet.save(target)
    return target


def main() -> None:
    for folder in ('full', 'thumbs'):
        (CATALOG / folder).mkdir(parents=True, exist_ok=True)
    items, images = [], []
    total = 0
    for index, spec in enumerate(ARTWORK):
        category, number, title, *_ = spec
        image = draw_wallpaper(index, spec)
        full = webp_bytes(image, 89)
        thumb_image = image.resize((480, 270), Image.Resampling.LANCZOS)
        thumb = webp_bytes(thumb_image, 85)
        digest = hashlib.sha256(full + thumb).hexdigest()[:10]
        name = f'{category}-{number}-{digest}.webp'
        (CATALOG / 'full' / name).write_bytes(full)
        (CATALOG / 'thumbs' / name).write_bytes(thumb)
        total += len(full) + len(thumb)
        items.append({
            'id': f'uptab-{category}-{number}', 'title': title, 'category': category,
            'full': f'full/{name}', 'thumb': f'thumbs/{name}',
            'width': WIDTH, 'height': HEIGHT, 'license': 'CC0-1.0',
            'credit': f'uptab 原创程序绘制 · {DATE}',
        })
        images.append(thumb_image)
        print(f'{category}-{number}: {title} ({len(full):,} + {len(thumb):,} bytes)')
    manifest = {'schema': 1, 'items': items}
    (CATALOG / 'manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + chr(10), encoding='utf-8')
    lines = [
        '# 内置壁纸许可', '',
        '这 12 张柔光渐变与纹理壁纸由 uptab 项目于 2027-01-01 使用原创程序绘制，未使用第三方照片、品牌、人物或在线图库素材。',
        '资源按 CC0 1.0 Universal（CC0-1.0）提供，可复制、修改及再分发，包括商业使用，无需署名。', '',
        'CC0 许可全文：https://creativecommons.org/publicdomain/zero/1.0/legalcode', '',
        '| 稳定 ID | 作品 | 色调分类 | 许可 |', '| --- | --- | --- | --- |',
    ]
    lines.extend(f"| {item['id']} | {item['title']} | {LABELS[item['category']]} | CC0-1.0 |" for item in items)
    lines.extend(['', '原图为 2560×1440 WebP，缩略图为 480×270 WebP。原图与缩略图共享许可。',
                  '类别用于组织色调：自然为雾青、浅蓝与燕麦色，城市为暮幕、余晖与银灰色；图片均为抽象作品，不是摄影。',
                  '清单保留既有稳定 ID；完整备份继续保存 builtin: 引用。文件名含内容哈希，避免替换后读取浏览器中的旧图片。',
                  '可从项目根目录运行 `python scripts/generate-soft-wallpapers.py` 复现这套资源，需要 Pillow 和 NumPy。', ''])
    (CATALOG / 'LICENSES.md').write_text(chr(10).join(lines), encoding='utf-8')
    print(f'Total referenced image bytes: {total:,}')
    print(f'Contact sheet: {contact_sheet(images, items)}')


if __name__ == '__main__':
    main()
