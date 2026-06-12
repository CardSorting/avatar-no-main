#!/usr/bin/env python3
"""Generate neutral mystery collection portraits (dark silhouette + question marks)."""

from __future__ import annotations

import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[1]
OUT_DIR = ROOT / "backend/priv/gacha/media/placeholders"
SIZE = 1024

# Landing / galx palette
BG_TOP = (6, 16, 32)
BG_BOTTOM = (2, 6, 18)
SILHOUETTE = (8, 12, 22)
SILHOUETTE_EDGE = (28, 38, 58)
ACCENT = (0, 229, 155)
ACCENT_DIM = (0, 120, 88)


def lerp(a: float, b: float, t: float) -> float:
    return a + (b - a) * t


def gradient_bg(img: Image.Image, top: tuple[int, int, int], bottom: tuple[int, int, int]) -> None:
    draw = ImageDraw.Draw(img)
    for y in range(SIZE):
        t = y / (SIZE - 1)
        color = tuple(int(lerp(top[i], bottom[i], t)) for i in range(3))
        draw.line([(0, y), (SIZE, y)], fill=color)


def add_spotlight(img: Image.Image, accent: tuple[int, int, int], strength: float = 0.22) -> None:
    overlay = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    cx, cy = SIZE // 2, int(SIZE * 0.38)
    max_r = int(SIZE * 0.52)
    for r in range(max_r, 0, -4):
        t = 1 - r / max_r
        alpha = int(255 * strength * (t**2))
        draw.ellipse((cx - r, cy - r, cx + r, cy + r), fill=(*accent, alpha))
    blended = Image.alpha_composite(img.convert("RGBA"), overlay)
    img.paste(blended.convert("RGB"))


def add_grid(img: Image.Image, accent: tuple[int, int, int], alpha: int = 18) -> None:
    overlay = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    step = 56
    line = (*accent[:3], alpha)
    for x in range(0, SIZE + 1, step):
        draw.line([(x, 0), (x, int(SIZE * 0.72))], fill=line, width=1)
    for y in range(0, int(SIZE * 0.72) + 1, step):
        draw.line([(0, y), (SIZE, y)], fill=line, width=1)
    mask = Image.new("L", (SIZE, SIZE), 0)
    ImageDraw.Draw(mask).ellipse((-80, -120, SIZE + 80, int(SIZE * 0.78)), fill=255)
    overlay.putalpha(mask)
    blended = Image.alpha_composite(img.convert("RGBA"), overlay)
    img.paste(blended.convert("RGB"))


def add_noise(img: Image.Image, amount: int = 10) -> None:
    random.seed(42)
    overlay = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    px = overlay.load()
    for y in range(0, SIZE, 2):
        for x in range(0, SIZE, 2):
            v = random.randint(-amount, amount)
            px[x, y] = (128 + v, 128 + v, 128 + v, 22)
    blended = Image.alpha_composite(img.convert("RGBA"), overlay.filter(ImageFilter.GaussianBlur(0.6)))
    img.paste(blended.convert("RGB"))


def draw_bust_silhouette(
    draw: ImageDraw.ImageDraw,
    *,
    center_x: int,
    shoulder_y: int,
    head_radius: int,
    body_w: int,
    body_h: int,
    fill: tuple[int, int, int],
    edge: tuple[int, int, int],
) -> None:
    head_y = shoulder_y - head_radius - int(head_radius * 0.12)

    # Shoulders — tapered bust instead of a plain rectangle
    shoulder_half = body_w // 2
    waist_half = int(body_w * 0.34)
    bust_bottom = shoulder_y + body_h
    draw.polygon(
        [
            (center_x - shoulder_half, shoulder_y),
            (center_x + shoulder_half, shoulder_y),
            (center_x + waist_half, bust_bottom),
            (center_x - waist_half, bust_bottom),
        ],
        fill=fill,
    )
    draw.ellipse(
        (center_x - head_radius, head_y - head_radius, center_x + head_radius, head_y + head_radius),
        fill=fill,
    )

    # Neck bridge
    neck_w = int(head_radius * 0.55)
    draw.rectangle(
        (center_x - neck_w, head_y + head_radius - 8, center_x + neck_w, shoulder_y + 6),
        fill=fill,
    )

    # Soft rim light
    draw.arc(
        (center_x - head_radius - 2, head_y - head_radius - 2, center_x + head_radius + 2, head_y + head_radius + 2),
        start=240,
        end=330,
        fill=edge,
        width=3,
    )
    draw.line(
        [(center_x - shoulder_half + 8, shoulder_y + 12), (center_x - waist_half + 6, bust_bottom - 18)],
        fill=edge,
        width=2,
    )
    draw.line(
        [(center_x + shoulder_half - 8, shoulder_y + 12), (center_x + waist_half - 6, bust_bottom - 18)],
        fill=edge,
        width=2,
    )


def draw_floor_shadow(draw: ImageDraw.ImageDraw, center_x: int, base_y: int, width: int) -> None:
    draw.ellipse(
        (center_x - width, base_y, center_x + width, base_y + int(width * 0.22)),
        fill=(4, 8, 14),
    )


def draw_custom_question(
    draw: ImageDraw.ImageDraw,
    center: tuple[int, int],
    scale: float,
    fill: tuple[int, int, int],
    glow: tuple[int, int, int] | None = None,
) -> None:
    cx, cy = center
    s = scale
    hook_box = (cx - 28 * s, cy - 52 * s, cx + 28 * s, cy + 4 * s)
    stem_top = cy + 6 * s
    stem_bottom = cy + 34 * s
    dot_r = 7 * s

    if glow:
        for dx, dy, w in ((0, 0, 5), (-2, -2, 3), (2, 2, 3)):
            draw.arc(hook_box, start=200, end=340, fill=glow, width=int(w))
            draw.line([(cx + dx, stem_top + dy), (cx + dx, stem_bottom + dy)], fill=glow, width=int(w))
            draw.ellipse(
                (
                    cx - dot_r + dx,
                    stem_bottom + 10 * s + dy,
                    cx + dot_r + dx,
                    stem_bottom + 10 * s + dot_r * 2 + dy,
                ),
                fill=glow,
            )

    draw.arc(hook_box, start=200, end=340, fill=fill, width=max(2, int(10 * s)))
    draw.line([(cx, stem_top), (cx, stem_bottom)], fill=fill, width=max(2, int(10 * s)))
    draw.ellipse(
        (cx - dot_r, stem_bottom + 10 * s, cx + dot_r, stem_bottom + 10 * s + dot_r * 2),
        fill=fill,
    )


def draw_question_text(
    draw: ImageDraw.ImageDraw,
    text: str,
    center: tuple[int, int],
    size: int,
    fill: tuple[int, int, int],
    glow: tuple[int, int, int] | None = None,
) -> None:
    font = load_font(size)
    bbox = draw.textbbox((0, 0), text, font=font)
    w = bbox[2] - bbox[0]
    h = bbox[3] - bbox[1]
    x = center[0] - w // 2 - bbox[0]
    y = center[1] - h // 2 - bbox[1]
    if glow:
        for dx, dy in ((-2, 0), (2, 0), (0, -2), (0, 2)):
            draw.text((x + dx, y + dy), text, font=font, fill=glow)
    draw.text((x, y), text, font=font, fill=fill)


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


def draw_card_frame(draw: ImageDraw.ImageDraw, accent: tuple[int, int, int], dashed: bool = False) -> None:
    inset = 42
    box = (inset, inset, SIZE - inset, SIZE - inset)
    draw.rounded_rectangle(box, radius=28, outline=(30, 41, 59), width=3)
    inner = (inset + 14, inset + 14, SIZE - inset - 14, SIZE - inset - 14)
    if dashed:
        draw.rounded_rectangle(inner, radius=22, outline=(*accent, ), width=2)
    else:
        draw.rounded_rectangle(inner, radius=22, outline=(22, 32, 48), width=2)


def draw_badge_ring(draw: ImageDraw.ImageDraw, center: tuple[int, int], radius: int, accent: tuple[int, int, int]) -> None:
    cx, cy = center
    draw.ellipse((cx - radius, cy - radius, cx + radius, cy + radius), outline=(36, 48, 68), width=5)
    draw.ellipse((cx - radius + 10, cy - radius + 10, cx + radius - 10, cy + radius - 10), outline=accent, width=2)


def draw_corner_brackets(draw: ImageDraw.ImageDraw, accent: tuple[int, int, int]) -> None:
    pad = 120
    arm = 46
    color = accent
    for ox, oy, sx, sy in (
        (pad, pad, 1, 1),
        (SIZE - pad, pad, -1, 1),
        (pad, SIZE - pad, 1, -1),
        (SIZE - pad, SIZE - pad, -1, -1),
    ):
        draw.line([(ox, oy), (ox + arm * sx, oy)], fill=color, width=4)
        draw.line([(ox, oy), (ox, oy + arm * sy)], fill=color, width=4)


def add_vignette(img: Image.Image) -> Image.Image:
    overlay = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    draw.ellipse((-140, -100, SIZE + 140, SIZE + 200), fill=(0, 0, 0, 110))
    return Image.alpha_composite(img.convert("RGBA"), overlay).convert("RGB")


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
    labels = [
        "classic",
        "twin",
        "triple",
        "sealed",
        "profile",
        "wide",
        "signal",
        "frame",
        "tall",
        "whisper",
    ]
    specs = []
    for index, (label, accent) in enumerate(zip(labels, accents), start=1):
        specs.append(
            {
                "name": f"mystery-{index:02d}",
                "label": label,
                "accent": accent,
                "questions": "?" if index not in (2, 3) else "?" * index,
                "multi_text": index in (2, 3),
            }
        )
    specs[1]["questions"] = "??"
    specs[2]["questions"] = "???"
    specs[3]["ring"] = True
    specs[4]["profile"] = True
    specs[5]["wide"] = True
    specs[6]["glow"] = True
    specs[7]["brackets"] = True
    specs[8]["tall"] = True
    specs[9]["muted"] = True
    specs[9]["dashed_frame"] = True
    return specs


def render_variant(spec: dict) -> Image.Image:
    accent = spec["accent"]
    img = Image.new("RGB", (SIZE, SIZE), BG_BOTTOM)
    gradient_bg(img, BG_TOP, BG_BOTTOM)
    add_spotlight(img, accent, strength=0.16 if spec.get("muted") else 0.24)
    add_grid(img, accent, alpha=14 if spec.get("muted") else 22)

    draw = ImageDraw.Draw(img)
    draw_card_frame(draw, accent, dashed=spec.get("dashed_frame", False))

    center_x = 512
    shoulder_y = 350
    head_r = 98
    body_w = 310
    body_h = 370

    if spec.get("profile"):
        center_x = 468
        head_r = 90
        body_w = 260
    if spec.get("wide"):
        body_w = 370
        head_r = 104
    if spec.get("tall"):
        shoulder_y = 320
        body_h = 420
        head_r = 92

    draw_floor_shadow(draw, center_x, shoulder_y + body_h + 28, int(body_w * 0.42))
    draw_bust_silhouette(
        draw,
        center_x=center_x,
        shoulder_y=shoulder_y,
        head_radius=head_r,
        body_w=body_w,
        body_h=body_h,
        fill=SILHOUETTE,
        edge=SILHOUETTE_EDGE,
    )

    q_center = (512, 710 if not spec.get("tall") else 700)
    q_fill = (136, 146, 166) if spec.get("muted") else (186, 198, 214)
    glow = tuple(int(c * 0.55) for c in accent) if spec.get("glow") else None

    if spec.get("ring"):
        draw_badge_ring(draw, q_center, 118, accent)

    if spec.get("brackets"):
        draw_corner_brackets(draw, accent)

    if spec.get("multi_text"):
        draw_question_text(draw, spec["questions"], q_center, 170 if spec["label"] == "twin" else 130, q_fill, glow=glow)
    else:
        scale = 3.4 if spec.get("tall") else 3.0
        draw_custom_question(draw, q_center, scale, q_fill, glow=glow)

    # Small MYSTERY tag — monospace feel
    tag = "MYSTERY"
    tag_font = load_font(28)
    tag_bbox = draw.textbbox((0, 0), tag, font=tag_font)
    tag_w = tag_bbox[2] - tag_bbox[0]
    draw.text((512 - tag_w // 2, 88), tag, font=tag_font, fill=(*accent, ) if not spec.get("muted") else (80, 96, 120))

    img = add_vignette(img)
    add_noise(img, amount=8)
    return img.filter(ImageFilter.GaussianBlur(radius=0.35))


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for spec in variant_specs():
        image = render_variant(spec)
        out = OUT_DIR / f"{spec['name']}.png"
        image.save(out, format="PNG", optimize=True)
        print(f"wrote {out.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
