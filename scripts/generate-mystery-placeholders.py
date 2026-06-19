#!/usr/bin/env python3
"""Generate neutral mystery collection portraits (dark silhouette + question marks)."""

from __future__ import annotations

import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[1]
OUT_DIR = ROOT / "collection/gacha/media/placeholders"
SIZE = 1024

BG_TOP = (6, 16, 32)
BG_BOTTOM = (2, 6, 18)
SILHOUETTE_TOP = (14, 20, 34)
SILHOUETTE_BOTTOM = (4, 7, 14)
SILHOUETTE_EDGE = (36, 48, 72)


def lerp(a: float, b: float, t: float) -> float:
    return a + (b - a) * t


def gradient_bg(img: Image.Image, top: tuple[int, int, int], bottom: tuple[int, int, int]) -> None:
    draw = ImageDraw.Draw(img)
    for y in range(SIZE):
        t = y / (SIZE - 1)
        color = tuple(int(lerp(top[i], bottom[i], t)) for i in range(3))
        draw.line([(0, y), (SIZE, y)], fill=color)


def load_font(size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    candidates = [
        "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
        "/System/Library/Fonts/Supplemental/Arial.ttf",
        "/Library/Fonts/Arial Bold.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    ]
    for path in candidates:
        if Path(path).exists():
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()


def add_spotlight(img: Image.Image, accent: tuple[int, int, int], strength: float = 0.24) -> None:
    overlay = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    cx, cy = SIZE // 2, int(SIZE * 0.36)
    max_r = int(SIZE * 0.48)
    for r in range(max_r, 0, -3):
        t = 1 - r / max_r
        alpha = int(255 * strength * (t**1.8))
        draw.ellipse((cx - r, cy - r, cx + r, cy + r), fill=(*accent, alpha))
    img.paste(Image.alpha_composite(img.convert("RGBA"), overlay).convert("RGB"))


def add_grid(img: Image.Image, accent: tuple[int, int, int], alpha: int = 20) -> None:
    overlay = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    step = 56
    line = (*accent, alpha)
    for x in range(0, SIZE + 1, step):
        draw.line([(x, 0), (x, int(SIZE * 0.68))], fill=line, width=1)
    for y in range(0, int(SIZE * 0.68) + 1, step):
        draw.line([(0, y), (SIZE, y)], fill=line, width=1)
    _fade_overlay(img, overlay, top_ratio=0.78)


def add_scanlines(img: Image.Image, accent: tuple[int, int, int], alpha: int = 16) -> None:
    overlay = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    for y in range(0, int(SIZE * 0.7), 6):
        draw.line([(48, y), (SIZE - 48, y)], fill=(*accent, alpha), width=1)
    _fade_overlay(img, overlay, top_ratio=0.75)


def add_dot_matrix(img: Image.Image, accent: tuple[int, int, int], alpha: int = 28) -> None:
    overlay = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    for y in range(80, int(SIZE * 0.68), 18):
        for x in range(80, SIZE - 80, 18):
            draw.ellipse((x - 2, y - 2, x + 2, y + 2), fill=(*accent, alpha))
    _fade_overlay(img, overlay, top_ratio=0.78)


def add_rings(img: Image.Image, accent: tuple[int, int, int], alpha: int = 22) -> None:
    overlay = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    cx, cy = SIZE // 2, int(SIZE * 0.4)
    for radius in (120, 200, 280, 360):
        draw.ellipse((cx - radius, cy - radius, cx + radius, cy + radius), outline=(*accent, alpha), width=2)
    _fade_overlay(img, overlay, top_ratio=0.82)


def add_diagonal_hatch(img: Image.Image, accent: tuple[int, int, int], alpha: int = 14) -> None:
    overlay = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    for offset in range(-SIZE, SIZE * 2, 28):
        draw.line([(offset, 60), (offset + SIZE, SIZE - 60)], fill=(*accent, alpha), width=1)
    _fade_overlay(img, overlay, top_ratio=0.72)


def _fade_overlay(img: Image.Image, overlay: Image.Image, top_ratio: float) -> None:
    mask = Image.new("L", (SIZE, SIZE), 0)
    ImageDraw.Draw(mask).ellipse((-80, -120, SIZE + 80, int(SIZE * top_ratio)), fill=255)
    overlay.putalpha(mask)
    img.paste(Image.alpha_composite(img.convert("RGBA"), overlay).convert("RGB"))


def add_noise(img: Image.Image, amount: int = 8) -> None:
    random.seed(42)
    overlay = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    px = overlay.load()
    for y in range(0, SIZE, 3):
        for x in range(0, SIZE, 3):
            v = random.randint(-amount, amount)
            px[x, y] = (128 + v, 128 + v, 128 + v, 18)
    img.paste(Image.alpha_composite(img.convert("RGBA"), overlay.filter(ImageFilter.GaussianBlur(0.8))).convert("RGB"))


def draw_card_frame(draw: ImageDraw.ImageDraw, accent: tuple[int, int, int], dashed: bool = False) -> None:
    inset = 36
    draw.rounded_rectangle(
        (inset, inset, SIZE - inset, SIZE - inset),
        radius=32,
        outline=(34, 46, 66),
        width=3,
    )
    inner = (inset + 12, inset + 12, SIZE - inset - 12, SIZE - inset - 12)
    if dashed:
        draw.rounded_rectangle(inner, radius=26, outline=accent, width=2)
    else:
        draw.rounded_rectangle(inner, radius=26, outline=(24, 34, 52), width=2)


def draw_bust_silhouette_layer(
    center_x: int,
    shoulder_y: int,
    head_radius: int,
    body_w: int,
    body_h: int,
    accent: tuple[int, int, int],
) -> Image.Image:
    layer = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    draw = ImageDraw.Draw(layer)
    head_y = shoulder_y - head_radius - int(head_radius * 0.1)
    shoulder_half = body_w // 2
    waist_half = int(body_w * 0.32)
    bust_bottom = shoulder_y + body_h

    # Gradient-filled bust via horizontal bands
    mask = Image.new("L", (SIZE, SIZE), 0)
    mask_draw = ImageDraw.Draw(mask)
    mask_draw.polygon(
        [
            (center_x - shoulder_half, shoulder_y),
            (center_x + shoulder_half, shoulder_y),
            (center_x + waist_half, bust_bottom),
            (center_x - waist_half, bust_bottom),
        ],
        fill=255,
    )
    mask_draw.ellipse(
        (center_x - head_radius, head_y - head_radius, center_x + head_radius, head_y + head_radius),
        fill=255,
    )
    neck_w = int(head_radius * 0.5)
    mask_draw.rectangle(
        (center_x - neck_w, head_y + head_radius - 10, center_x + neck_w, shoulder_y + 8),
        fill=255,
    )

    for y in range(SIZE):
        t = min(1.0, max(0.0, (y - (head_y - head_radius)) / max(1, bust_bottom - head_y + head_radius)))
        color = tuple(int(lerp(SILHOUETTE_TOP[i], SILHOUETTE_BOTTOM[i], t)) for i in range(3))
        draw.line([(0, y), (SIZE, y)], fill=(*color, 255))

    layer.putalpha(mask)

    edge = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    edge_draw = ImageDraw.Draw(edge)
    edge_draw.arc(
        (center_x - head_radius - 1, head_y - head_radius - 1, center_x + head_radius + 1, head_y + head_radius + 1),
        start=235,
        end=325,
        fill=(*SILHOUETTE_EDGE, 180),
        width=3,
    )
    edge_draw.arc(
        (center_x - head_radius - 1, head_y - head_radius - 1, center_x + head_radius + 1, head_y + head_radius + 1),
        start=55,
        end=125,
        fill=(*accent, 60),
        width=2,
    )
    return Image.alpha_composite(layer, edge)


def draw_floor_shadow(draw: ImageDraw.ImageDraw, center_x: int, base_y: int, width: int) -> None:
    draw.ellipse(
        (center_x - width, base_y, center_x + width, base_y + int(width * 0.2)),
        fill=(3, 6, 12),
    )


def draw_corner_brackets(draw: ImageDraw.ImageDraw, accent: tuple[int, int, int]) -> None:
    pad = 108
    arm = 52
    for ox, oy, sx, sy in (
        (pad, pad, 1, 1),
        (SIZE - pad, pad, -1, 1),
        (pad, SIZE - pad, 1, -1),
        (SIZE - pad, SIZE - pad, -1, -1),
    ):
        draw.line([(ox, oy), (ox + arm * sx, oy)], fill=accent, width=4)
        draw.line([(ox, oy), (ox, oy + arm * sy)], fill=accent, width=4)


def draw_medallion(draw: ImageDraw.ImageDraw, center: tuple[int, int], radius: int, accent: tuple[int, int, int]) -> None:
    cx, cy = center
    draw.ellipse((cx - radius, cy - radius, cx + radius, cy + radius), fill=(6, 10, 18))
    draw.ellipse((cx - radius, cy - radius, cx + radius, cy + radius), outline=(40, 52, 72), width=4)
    draw.ellipse(
        (cx - radius + 12, cy - radius + 12, cx + radius - 12, cy + radius - 12),
        outline=accent,
        width=2,
    )


def stamp_question(
    base: Image.Image,
    text: str,
    center: tuple[int, int],
    font_size: int,
    fill: tuple[int, int, int],
    accent: tuple[int, int, int],
    *,
    glow: bool = False,
) -> None:
    layer = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    draw = ImageDraw.Draw(layer)
    font = load_font(font_size)
    bbox = draw.textbbox((0, 0), text, font=font)
    w = bbox[2] - bbox[0]
    h = bbox[3] - bbox[1]
    x = center[0] - w // 2 - bbox[0]
    y = center[1] - h // 2 - bbox[1]

    if glow:
        glow_layer = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
        glow_draw = ImageDraw.Draw(glow_layer)
        for dx, dy in ((-3, 0), (3, 0), (0, -3), (0, 3)):
            glow_draw.text((x + dx, y + dy), text, font=font, fill=(*accent, 140))
        glow_layer = glow_layer.filter(ImageFilter.GaussianBlur(6))
        layer = Image.alpha_composite(layer, glow_layer)

    draw.text((x, y), text, font=font, fill=(*fill, 255))
    base.paste(Image.alpha_composite(base.convert("RGBA"), layer).convert("RGB"))


def draw_mystery_tag(draw: ImageDraw.ImageDraw, accent: tuple[int, int, int], muted: bool = False) -> None:
    tag_font = load_font(22)
    tag = "MYSTERY"
    bbox = draw.textbbox((0, 0), tag, font=tag_font)
    tag_w = bbox[2] - bbox[0]
    x = 512 - tag_w // 2
    y = 96
    color = (78, 92, 112) if muted else accent
    draw.text((x, y), tag, font=tag_font, fill=color)
    draw.line([(x - 8, y + 28), (x + tag_w + 8, y + 28)], fill=(*color[:3],), width=1)


def add_vignette(img: Image.Image) -> Image.Image:
    overlay = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    draw.ellipse((-160, -120, SIZE + 160, SIZE + 180), fill=(0, 0, 0, 100))
    return Image.alpha_composite(img.convert("RGBA"), overlay).convert("RGB")


PATTERN_FUNCS = {
    "grid": add_grid,
    "scan": add_scanlines,
    "dots": add_dot_matrix,
    "rings": add_rings,
    "hatch": add_diagonal_hatch,
    "none": lambda img, accent, alpha=0: None,
}


def variant_specs() -> list[dict]:
    accents = [
        (0, 229, 155),
        (56, 189, 248),
        (167, 139, 250),
        (251, 191, 36),
        (244, 114, 182),
        (52, 211, 153),
        (94, 234, 212),
        (129, 140, 248),
        (248, 113, 113),
        (0, 200, 140),
    ]
    configs = [
        ("classic", "grid", "?", 200, False, False),
        ("twin", "scan", "??", 150, False, False),
        ("triple", "dots", "???", 118, False, False),
        ("sealed", "rings", "?", 190, True, False),
        ("profile", "grid", "?", 185, False, True),
        ("wide", "hatch", "?", 205, False, False),
        ("signal", "rings", "?", 195, False, True),
        ("frame", "grid", "?", 188, False, False),
        ("tall", "scan", "?", 215, False, False),
        ("whisper", "none", "?", 178, False, False),
    ]
    specs = []
    for index, (label, pattern, questions, q_size, medallion, glow) in enumerate(configs, start=1):
        spec = {
            "name": f"mystery-{index:02d}",
            "label": label,
            "accent": accents[index - 1],
            "pattern": pattern,
            "questions": questions,
            "q_size": q_size,
            "medallion": medallion,
            "glow": glow,
            "brackets": label == "frame",
            "dashed_frame": label == "whisper",
            "muted": label == "whisper",
            "profile": label == "profile",
            "wide": label == "wide",
            "tall": label == "tall",
        }
        specs.append(spec)
    return specs


def render_variant(spec: dict) -> Image.Image:
    accent = spec["accent"]
    img = Image.new("RGB", (SIZE, SIZE), BG_BOTTOM)
    gradient_bg(img, BG_TOP, BG_BOTTOM)
    add_spotlight(img, accent, strength=0.14 if spec.get("muted") else 0.22)

    pattern_fn = PATTERN_FUNCS.get(spec["pattern"], add_grid)
    pattern_fn(img, accent, alpha=12 if spec.get("muted") else 20)

    draw = ImageDraw.Draw(img)
    draw_card_frame(draw, accent, dashed=spec.get("dashed_frame", False))
    if spec.get("brackets"):
        draw_corner_brackets(draw, accent)

    center_x = 512
    shoulder_y = 338
    head_r = 102
    body_w = 320
    body_h = 380

    if spec.get("profile"):
        center_x = 462
        head_r = 94
        body_w = 268
    if spec.get("wide"):
        body_w = 380
        head_r = 108
    if spec.get("tall"):
        shoulder_y = 308
        body_h = 430
        head_r = 96

    draw_floor_shadow(draw, center_x, shoulder_y + body_h + 24, int(body_w * 0.4))

    bust = draw_bust_silhouette_layer(center_x, shoulder_y, head_r, body_w, body_h, accent)
    img.paste(Image.alpha_composite(img.convert("RGBA"), bust).convert("RGB"), (0, 0))

    # Question mark centered on chest
    q_center = (512, 470 if not spec.get("tall") else 455)
    q_fill = (168, 178, 196) if spec.get("muted") else (210, 218, 232)

    if spec.get("medallion"):
        medallion_draw = ImageDraw.Draw(img)
        draw_medallion(medallion_draw, q_center, 108, accent)

    stamp_question(
        img,
        spec["questions"],
        q_center,
        spec["q_size"],
        q_fill,
        accent,
        glow=spec.get("glow", False),
    )

    draw = ImageDraw.Draw(img)
    draw_mystery_tag(draw, accent, muted=spec.get("muted", False))

    img = add_vignette(img)
    add_noise(img, amount=6)
    return img


def render_generation_base() -> Image.Image:
    """Neutral bust silhouette for img2img — no question marks or MYSTERY tag."""
    accent = (0, 229, 155)
    img = Image.new("RGB", (SIZE, SIZE), BG_BOTTOM)
    gradient_bg(img, BG_TOP, BG_BOTTOM)
    add_spotlight(img, accent, strength=0.18)
    add_grid(img, accent, alpha=16)

    draw = ImageDraw.Draw(img)
    draw_card_frame(draw, accent)

    center_x = 512
    shoulder_y = 338
    head_r = 102
    body_w = 320
    body_h = 380
    draw_floor_shadow(draw, center_x, shoulder_y + body_h + 24, int(body_w * 0.4))

    bust = draw_bust_silhouette_layer(center_x, shoulder_y, head_r, body_w, body_h, accent)
    img.paste(Image.alpha_composite(img.convert("RGBA"), bust).convert("RGB"), (0, 0))

    img = add_vignette(img)
    add_noise(img, amount=6)
    return img


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for spec in variant_specs():
        image = render_variant(spec)
        out = OUT_DIR / f"{spec['name']}.png"
        image.save(out, format="PNG", optimize=True)
        print(f"wrote {out.relative_to(ROOT)}")

    generation_base = render_generation_base()
    generation_out = OUT_DIR / "generation-base.png"
    generation_base.save(generation_out, format="PNG", optimize=True)
    print(f"wrote {generation_out.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
