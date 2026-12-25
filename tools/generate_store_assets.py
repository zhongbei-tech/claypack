#!/usr/bin/env python3
"""
Generate high-craft multi-device App Store & Google Play screenshots (5 shots x 4 form factors x EN/ZH)
plus Apple Header (1920x1080), Apple Search Card (1080x1920), Apple Search Banner (1600x900),
and Google Play Feature Graphic (1024x500) using real ClayPack assets & 0-overlap level data.
All outputs are opaque RGB PNGs (zero alpha channel, Apple App Store Connect compliant).
"""
import json
import math
import os
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = "/Users/echo/workspace/CocosGames/ClayPack"
RES_ROOT = os.path.join(ROOT, "assets/resources")
OUT_ROOT = os.path.join(ROOT, "store_assets")
PAYLOAD_PATH = "/Users/echo/.gemini/antigravity/brain/c3c79e2f-493e-4118-8a0d-822f1b0c161d/scratch/audit_render_payload.json"

FONT_EN_BOLD = "/System/Library/Fonts/Avenir Next.ttc"       # index 0=Bold, 2=DemiBold, 7=Heavy
FONT_EN_ROUND = "/System/Library/Fonts/SFNSRounded.ttf"
FONT_ZH = "/System/Library/Fonts/Hiragino Sans GB.ttc"       # index 2=W6 Bold, 0=W3 Regular

with open(PAYLOAD_PATH) as f:
    LEVELS_BY_ID = {lv["id"]: lv for lv in json.load(f)}

_IMG_CACHE = {}

def load_rgba(rel_path: str) -> Image.Image:
    if rel_path not in _IMG_CACHE:
        p = rel_path if os.path.isabs(rel_path) else os.path.join(RES_ROOT, rel_path + ".png")
        _IMG_CACHE[rel_path] = Image.open(p).convert("RGBA")
    return _IMG_CACHE[rel_path]

def get_font(lang: str, size: int, bold: bool = True) -> ImageFont.FreeTypeFont:
    if lang == "zh":
        # Index 2 is W6 (Bold), index 0 is W3 (Regular) in Hiragino Sans GB.ttc
        idx = 2 if bold else 0
        try:
            return ImageFont.truetype(FONT_ZH, size, index=idx)
        except Exception:
            return ImageFont.truetype(FONT_ZH, size)
    else:
        try:
            idx = 8 if bold else 5  # Avenir Next Heavy / Medium
            return ImageFont.truetype(FONT_EN_BOLD, size, index=idx)
        except Exception:
            return ImageFont.truetype(FONT_EN_ROUND, size)

def rotate_cells(cells, rot):
    r = rot % 4
    cur = [(c["x"], c["y"]) for c in cells]
    for _ in range(r):
        cur = [(-y, x) for (x, y) in cur]
    mx = min(x for x, _ in cur)
    my = min(y for _, y in cur)
    return [(x - mx, y - my) for (x, y) in cur]

def add_drop_shadow(img: Image.Image, offset=(0, 14), radius=18, color=(74, 53, 40, 62)) -> Image.Image:
    pad = radius * 2 + max(abs(offset[0]), abs(offset[1])) + 4
    w, h = img.size
    out = Image.new("RGBA", (w + pad * 2, h + pad * 2), (0, 0, 0, 0))
    alpha = img.getchannel("A")
    shadow = Image.new("RGBA", img.size, color)
    shadow.putalpha(alpha.point(lambda a: int(a * (color[3] / 255.0))))
    out.paste(shadow, (pad + offset[0], pad + offset[1]))
    out = out.filter(ImageFilter.GaussianBlur(radius))
    out.alpha_composite(img, (pad, pad))
    return out

_CLEAN_BOX_CACHE = {}

def load_clean_container(rel_path: str, size: int) -> Image.Image:
    """Load container sprite and flood-fill strip its outer studio cream backdrop so only the 3D clay box remains."""
    key = (rel_path, size)
    if key in _CLEAN_BOX_CACHE:
        return _CLEAN_BOX_CACHE[key]
    img = load_rgba(rel_path).resize((size, size), Image.LANCZOS)
    px = img.load()
    w, h = img.size
    # Sample corner color
    corners = [px[2, 2], px[w - 3, 2], px[2, h - 3], px[w - 3, h - 3]]
    bg_r = sum(c[0] for c in corners) / 4.0
    bg_g = sum(c[1] for c in corners) / 4.0
    bg_b = sum(c[2] for c in corners) / 4.0

    # BFS flood-fill from border pixels matching the studio cream backdrop
    from collections import deque
    visited = bytearray(w * h)
    q = deque()
    for x in range(w):
        q.append((x, 0))
        q.append((x, h - 1))
    for y in range(h):
        q.append((0, y))
        q.append((w - 1, y))

    # Tolerance tuned to strip uniform cream studio backdrop + soft outer shadow while keeping clay box edges intact
    tol = 28.0
    while q:
        x, y = q.popleft()
        idx = y * w + x
        if visited[idx]:
            continue
        r, g, b, a = px[x, y]
        if a < 10 or (abs(r - bg_r) + abs(g - bg_g) + abs(b - bg_b)) <= tol * 2.2:
            visited[idx] = 1
            px[x, y] = (r, g, b, 0)
            if x > 0 and not visited[idx - 1]:
                q.append((x - 1, y))
            if x + 1 < w and not visited[idx + 1]:
                q.append((x + 1, y))
            if y > 0 and not visited[idx - w]:
                q.append((x, y - 1))
            if y + 1 < h and not visited[idx + w]:
                q.append((x, y + 1))

    # Softly feather 1px alpha edge for anti-aliased clay silhouette
    alpha = img.getchannel("A").filter(ImageFilter.GaussianBlur(0.8))
    img.putalpha(alpha)
    _CLEAN_BOX_CACHE[key] = img
    return img

def render_board(level_id: int, size: int = 960, show_locks: bool = True, drop_last_n: int = 0, bg_transparent: bool = True) -> tuple[Image.Image, list]:
    """Render an authentic high-res ClayPack board. Returns (board_rgba, dropped_pieces_info)."""
    lv = LEVELS_BY_ID[level_id]
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0) if bg_transparent else (248, 242, 232, 255))
    box = load_clean_container(lv["containerSprite"], size)
    canvas.alpha_composite(box)

    ir = lv["innerRect"]
    inner_w = size * ir["w"]
    inner_h = size * ir["h"]
    cs = min(inner_w / lv["cols"], inner_h / lv["rows"])
    total_w = cs * lv["cols"]
    total_h = cs * lv["rows"]
    cx_box = (ir["x"] + ir["w"] / 2) * size
    cy_box = (ir["y"] + ir["h"] / 2) * size
    ox = cx_box - total_w / 2
    oy = cy_box - total_h / 2

    # Subtle rounded grid slots so empty cells look tactile when drop_last_n > 0
    grid_overlay = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    gd = ImageDraw.Draw(grid_overlay)
    pad = max(2, int(cs * 0.06))
    r_rad = max(6, int(cs * 0.16))
    for gy in range(lv["rows"]):
        for gx in range(lv["cols"]):
            x0 = ox + gx * cs + pad
            y0 = oy + gy * cs + pad
            x1 = ox + (gx + 1) * cs - pad
            y1 = oy + (gy + 1) * cs - pad
            gd.rounded_rectangle((x0, y0, x1, y1), radius=r_rad, outline=(120, 95, 75, 42), width=max(1, int(size / 420)))
    canvas.alpha_composite(grid_overlay)

    pieces = list(lv["pieces"])
    dropped = []
    if drop_last_n > 0 and len(pieces) > drop_last_n:
        dropped = pieces[-drop_last_n:]
        pieces = pieces[:-drop_last_n]

    lock_icon = load_rgba("textures/ui/icon_lock")

    all_objs = [(True, f) for f in lv["fixedItems"]] + [(False, p) for p in pieces]
    for is_fixed, obj in all_objs:
        sp = load_rgba(obj["spritePath"])
        bw, bh = obj["baseBounds"]["w"], obj["baseBounds"]["h"]
        pxW, pxH = bw * cs, bh * cs
        inset = 0.97 if obj["hasBuiltInTray"] else 0.86
        visW, visH = pxW * inset, pxH * inset
        ow, oh = sp.size
        fit = min(visW / ow, visH / oh)
        fw, fh = max(1, int(round(ow * fit))), max(1, int(round(oh * fit)))
        resized = sp.resize((fw, fh), Image.LANCZOS)

        rot = obj["rot"] % 4
        if rot == 1:
            rotated = resized.transpose(Image.ROTATE_270)
        elif rot == 2:
            rotated = resized.transpose(Image.ROTATE_180)
        elif rot == 3:
            rotated = resized.transpose(Image.ROTATE_90)
        else:
            rotated = resized

        rcells = rotate_cells(obj["cells"], rot)
        rw = max(x for x, _ in rcells) + 1
        rh = max(y for _, y in rcells) + 1
        center_x = ox + (obj["x"] + rw / 2) * cs
        center_y = oy + (obj["y"] + rh / 2) * cs
        paste_x = int(round(center_x - rotated.width / 2))
        paste_y = int(round(center_y - rotated.height / 2))
        canvas.alpha_composite(rotated, (paste_x, paste_y))

        if is_fixed and show_locks:
            lk_sz = max(24, int(cs * 0.44))
            lk = lock_icon.resize((lk_sz, lk_sz), Image.LANCZOS)
            # Place lock on top-right cell of fixed item
            tr_cell = max(rcells, key=lambda c: (c[0], -c[1]))
            lx = int(ox + (obj["x"] + tr_cell[0] + 0.72) * cs - lk_sz / 2)
            ly = int(oy + (obj["y"] + tr_cell[1] + 0.28) * cs - lk_sz / 2)
            canvas.alpha_composite(lk, (lx, ly))

    return canvas, dropped

def make_gradient_bg(w: int, h: int, top_rgb, bot_rgb, accent_rgb) -> Image.Image:
    # Fast vertical gradient via 1xH image scaled up
    grad = Image.new("RGB", (1, h))
    px = grad.load()
    for y in range(h):
        t = y / max(1, h - 1)
        r = int(top_rgb[0] * (1 - t) + bot_rgb[0] * t)
        g = int(top_rgb[1] * (1 - t) + bot_rgb[1] * t)
        b = int(top_rgb[2] * (1 - t) + bot_rgb[2] * t)
        px[0, y] = (r, g, b)
    bg = grad.resize((w, h), Image.BILINEAR).convert("RGBA")

    # Soft studio blobs
    blobs = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    bd = ImageDraw.Draw(blobs)
    bd.ellipse((-int(w * 0.18), -int(h * 0.08), int(w * 0.52), int(h * 0.34)), fill=(*accent_rgb, 48))
    bd.ellipse((int(w * 0.58), int(h * 0.62), int(w * 1.25), int(h * 1.08)), fill=(*accent_rgb, 56))
    blobs = blobs.filter(ImageFilter.GaussianBlur(max(40, int(min(w, h) * 0.06))))
    bg.alpha_composite(blobs)
    return bg

def draw_centered_text(draw: ImageDraw.ImageDraw, cx: int, y: int, text: str, font, fill) -> int:
    bbox = draw.textbbox((0, 0), text, font=font)
    tw = bbox[2] - bbox[0]
    th = bbox[3] - bbox[1]
    draw.text((cx - tw / 2, y - bbox[1]), text, font=font, fill=fill)
    return y + th

def draw_pill(img: Image.Image, cx: int, cy: int, text: str, font, bg_rgba, fg_rgba, pad_x=28, pad_y=12):
    d = ImageDraw.Draw(img)
    bbox = d.textbbox((0, 0), text, font=font)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    rw, rh = tw + pad_x * 2, th + pad_y * 2
    x0, y0 = int(cx - rw / 2), int(cy - rh / 2)
    d.rounded_rectangle((x0, y0, x0 + rw, y0 + rh), radius=int(rh / 2), fill=bg_rgba)
    d.text((cx - tw / 2, cy - th / 2 - bbox[1]), text, font=font, fill=fg_rgba)

def build_device_screen(screen_w: int, screen_h: int, mode: str, lang: str, is_tablet: bool = False) -> Image.Image:
    """Build an authentic ClayPack in-game screen inside the phone/tablet bezel."""
    scr = Image.new("RGBA", (screen_w, screen_h), (250, 245, 234, 255))
    d = ImageDraw.Draw(scr)
    brown = (74, 53, 40, 255)
    sub_brown = (138, 109, 86, 255)

    # Top bar HUD (except collage mode)
    def draw_hud(lv_label: str, progress_text: str):
        top_y = int(screen_h * 0.055)
        f_lv = get_font(lang, int(screen_w * 0.048), bold=True)
        f_prog = get_font(lang, int(screen_w * 0.036), bold=False)
        d.text((int(screen_w * 0.06), top_y), lv_label, font=f_lv, fill=brown)
        draw_pill(scr, int(screen_w * 0.50), top_y + int(screen_w * 0.03), progress_text, f_prog,
                  (236, 224, 206, 255), brown, pad_x=int(screen_w * 0.035), pad_y=int(screen_w * 0.012))
        # Pause icon on right
        p_ic = load_rgba("textures/ui/icon_pause")
        ic_sz = int(screen_w * 0.088)
        p_ic = p_ic.resize((ic_sz, ic_sz), Image.LANCZOS)
        scr.alpha_composite(p_ic, (int(screen_w * 0.86), top_y - int(ic_sz * 0.12)))

    def draw_tray(dropped_pieces, tray_y, tray_h):
        d.rounded_rectangle(
            (int(screen_w * 0.05), tray_y, int(screen_w * 0.95), tray_y + tray_h),
            radius=int(screen_w * 0.05),
            fill=(241, 232, 217, 255),
            outline=(224, 210, 190, 255),
            width=max(2, int(screen_w * 0.005)),
        )
        n = max(1, len(dropped_pieces))
        slot_w = int((screen_w * 0.86) / n)
        for i, p in enumerate(dropped_pieces):
            sp = load_rgba(p["spritePath"])
            max_w = int(slot_w * 0.78)
            max_h = int(tray_h * 0.72)
            fit = min(max_w / sp.width, max_h / sp.height)
            rw, rh = max(1, int(sp.width * fit)), max(1, int(sp.height * fit))
            sp_r = add_drop_shadow(sp.resize((rw, rh), Image.LANCZOS), offset=(0, 6), radius=8, color=(74, 53, 40, 48))
            cx = int(screen_w * 0.07 + slot_w * (i + 0.5))
            cy = int(tray_y + tray_h * 0.5)
            scr.alpha_composite(sp_r, (cx - sp_r.width // 2, cy - sp_r.height // 2))

    if mode == "hero_travel":
        draw_hud("LV 03" if lang == "en" else "第 3 关", "7 / 10")
        b_sz = int(min(screen_w * 0.90, screen_h * 0.54))
        board, dropped = render_board(3, size=b_sz, show_locks=True, drop_last_n=3)
        board_sh = add_drop_shadow(board, offset=(0, 14), radius=18, color=(74, 53, 40, 52))
        bx = (screen_w - board_sh.width) // 2
        by = int(screen_h * 0.14)
        scr.alpha_composite(board_sh, (bx, by))
        tray_y = int(screen_h * 0.73)
        tray_h = int(screen_h * 0.21)
        draw_tray(dropped, tray_y, tray_h)

    elif mode == "six_worlds":
        # Clean 2x3 miniature gallery of all 6 clay worlds inside screen
        f_hd = get_font(lang, int(screen_w * 0.052), bold=True)
        title = "6 Clay Worlds" if lang == "en" else "6 大软陶世界"
        draw_centered_text(d, screen_w // 2, int(screen_h * 0.045), title, f_hd, brown)
        worlds = [
            (3, "Travel" if lang == "en" else "复古旅行箱"),
            (36, "Bento" if lang == "en" else "治愈便当盒"),
            (13, "Fridge" if lang == "en" else "清新冰箱"),
            (16, "Bakery" if lang == "en" else "甜品烘焙屋"),
            (23, "Vanity" if lang == "en" else "梦幻梳妆台"),
            (26, "Desk" if lang == "en" else "森系文具盒"),
        ]
        cols, rows = 2, 3
        margin_x = int(screen_w * 0.05)
        top_y = int(screen_h * 0.12)
        cell_w = (screen_w - margin_x * 2) // cols
        cell_h = int((screen_h * 0.84) // rows)
        b_sz = int(min(cell_w * 0.90, cell_h * 0.78))
        f_lbl = get_font(lang, int(screen_w * 0.034), bold=True)
        for idx, (lid, name) in enumerate(worlds):
            r, c = divmod(idx, cols)
            cx = margin_x + int((c + 0.5) * cell_w)
            cy = top_y + int((r + 0.43) * cell_h)
            board, _ = render_board(lid, size=b_sz, show_locks=False, drop_last_n=0)
            board_sh = add_drop_shadow(board, offset=(0, 8), radius=10, color=(74, 53, 40, 42))
            scr.alpha_composite(board_sh, (cx - board_sh.width // 2, cy - board_sh.height // 2))
            draw_centered_text(d, cx, cy + b_sz // 2 + int(screen_h * 0.008), name, f_lbl, sub_brown)

    elif mode == "rotate_fit":
        draw_hud("LV 13" if lang == "en" else "第 13 关", "7 / 9")
        b_sz = int(min(screen_w * 0.90, screen_h * 0.54))
        board, dropped = render_board(13, size=b_sz, show_locks=True, drop_last_n=2)
        board_sh = add_drop_shadow(board, offset=(0, 14), radius=18, color=(74, 53, 40, 52))
        bx = (screen_w - board_sh.width) // 2
        by = int(screen_h * 0.14)
        scr.alpha_composite(board_sh, (bx, by))
        # Rotate badge callout
        rot_ic = load_rgba("textures/ui/icon_rotate")
        rsz = int(screen_w * 0.11)
        rot_sh = add_drop_shadow(rot_ic.resize((rsz, rsz), Image.LANCZOS), offset=(0, 6), radius=8)
        scr.alpha_composite(rot_sh, (int(screen_w * 0.78), int(screen_h * 0.62)))
        draw_tray(dropped, int(screen_h * 0.73), int(screen_h * 0.21))

    elif mode == "challenge_locks":
        draw_hud("LV 16" if lang == "en" else "第 16 关", "10 / 12")
        b_sz = int(min(screen_w * 0.90, screen_h * 0.54))
        board, dropped = render_board(16, size=b_sz, show_locks=True, drop_last_n=2)
        board_sh = add_drop_shadow(board, offset=(0, 14), radius=18, color=(74, 53, 40, 52))
        bx = (screen_w - board_sh.width) // 2
        by = int(screen_h * 0.14)
        scr.alpha_composite(board_sh, (bx, by))
        draw_tray(dropped, int(screen_h * 0.73), int(screen_h * 0.21))

    elif mode == "relax_win":
        # Completed Vanity box + 3 golden clay stars + celebration
        star = load_rgba("textures/ui/icon_star")
        s_sz = int(screen_w * 0.15)
        s_big = int(screen_w * 0.19)
        s_l = star.resize((s_sz, s_sz), Image.LANCZOS).rotate(12, expand=True)
        s_c = star.resize((s_big, s_big), Image.LANCZOS)
        s_r = star.resize((s_sz, s_sz), Image.LANCZOS).rotate(-12, expand=True)
        sy = int(screen_h * 0.06)
        scr.alpha_composite(s_l, (int(screen_w * 0.22 - s_l.width / 2), sy + int(s_sz * 0.22)))
        scr.alpha_composite(s_c, (int(screen_w * 0.50 - s_c.width / 2), sy))
        scr.alpha_composite(s_r, (int(screen_w * 0.78 - s_r.width / 2), sy + int(s_sz * 0.22)))

        f_win = get_font(lang, int(screen_w * 0.068), bold=True)
        win_txt = "PERFECT FIT!" if lang == "en" else "完美收纳！"
        draw_centered_text(d, screen_w // 2, sy + s_big + int(screen_h * 0.012), win_txt, f_win, brown)

        b_sz = int(min(screen_w * 0.88, screen_h * 0.54))
        board, _ = render_board(23, size=b_sz, show_locks=False, drop_last_n=0)
        board_sh = add_drop_shadow(board, offset=(0, 14), radius=18, color=(74, 53, 40, 52))
        scr.alpha_composite(board_sh, ((screen_w - board_sh.width) // 2, int(screen_h * 0.26)))

        # Next level mint clay button (clamped height so it never clips on iPad 4:3)
        btn_mint = load_rgba("textures/ui/btn_mint")
        max_bh = int(screen_h * 0.105)
        bw = int(screen_w * (0.44 if is_tablet else 0.56))
        bh = int(bw * btn_mint.height / btn_mint.width)
        if bh > max_bh:
            bh = max_bh
            bw = int(bh * btn_mint.width / btn_mint.height)
        btn_r = btn_mint.resize((bw, bh), Image.LANCZOS)
        by = int(screen_h * 0.835)
        scr.alpha_composite(btn_r, ((screen_w - bw) // 2, by))
        f_btn = get_font(lang, int(bh * 0.22), bold=True)
        btn_txt = "Next Level" if lang == "en" else "下一关"
        bb = d.textbbox((0, 0), btn_txt, font=f_btn)
        d.text(((screen_w - (bb[2] - bb[0])) // 2, by + (bh - (bb[3] - bb[1])) // 2 - bb[1] - 2),
               btn_txt, font=f_btn, fill=(255, 255, 255, 255))

    return scr

def frame_device(screen: Image.Image, is_tablet: bool = False) -> Image.Image:
    """Wrap screen in a sleek matte warm-titanium / clay-studio bezel with rounded mask & drop shadow."""
    sw, sh = screen.size
    bezel = max(14, int(sw * (0.032 if is_tablet else 0.038)))
    outer_r = max(44, int(sw * (0.065 if is_tablet else 0.115)))
    inner_r = max(32, outer_r - bezel + 4)

    fw, fh = sw + bezel * 2, sh + bezel * 2
    frame = Image.new("RGBA", (fw, fh), (0, 0, 0, 0))
    fd = ImageDraw.Draw(frame)

    # Outer shell (warm espresso titanium)
    fd.rounded_rectangle((0, 0, fw, fh), radius=outer_r, fill=(58, 44, 36, 255))
    # Subtle highlight rim
    fd.rounded_rectangle((3, 3, fw - 3, fh - 3), radius=outer_r - 2, outline=(105, 84, 70, 140), width=2)

    # Rounded mask for screen
    mask = Image.new("L", (sw, sh), 0)
    md = ImageDraw.Draw(mask)
    md.rounded_rectangle((0, 0, sw, sh), radius=inner_r, fill=255)
    frame.paste(screen, (bezel, bezel), mask)

    # Dynamic island for phone
    if not is_tablet:
        iw = int(sw * 0.26)
        ih = int(sw * 0.052)
        ix = (fw - iw) // 2
        iy = bezel + int(sw * 0.022)
        fd.rounded_rectangle((ix, iy, ix + iw, iy + ih), radius=ih // 2, fill=(38, 30, 26, 255))

    return add_drop_shadow(frame, offset=(0, int(sw * 0.035)), radius=int(sw * 0.045), color=(74, 53, 40, 72))

SHOTS = [
    {
        "id": "01_hero_pack",
        "mode": "hero_travel",
        "bg_top": (253, 246, 232),
        "bg_bot": (244, 231, 209),
        "accent": (152, 206, 178),
        "badge_bg": (132, 194, 162, 255),
        "en": ("PACK EVERY INCH", "Cozy miniature polymer clay puzzle", "CLAYPACK"),
        "zh": ("严丝合缝 · 解压塞满", "微缩软陶手工质感收纳益智", "捏捏行李箱"),
        "charms": ["textures/travel/camera", "textures/travel/sunglasses"],
    },
    {
        "id": "02_six_worlds",
        "mode": "six_worlds",
        "bg_top": (254, 242, 244),
        "bg_bot": (247, 228, 233),
        "accent": (239, 174, 186),
        "badge_bg": (228, 138, 154, 255),
        "en": ("6 COZY CLAY WORLDS", "Suitcase, Bento, Fridge, Bakery & more", "HANDCRAFTED"),
        "zh": ("6 大治愈软陶主题", "旅行箱 · 便当 · 冰箱 · 烘焙 · 梳妆 · 文具", "微缩手作"),
        "charms": ["textures/bakery/bakery_cake", "textures/bento/bento_bear"],
    },
    {
        "id": "03_rotate_fit",
        "mode": "rotate_fit",
        "bg_top": (237, 247, 252),
        "bg_bot": (219, 237, 247),
        "accent": (146, 198, 224),
        "badge_bg": (108, 172, 206, 255),
        "en": ("ROTATE, SNAP & FIT", "Tactile polyomino trays that click right in", "SATISFYING"),
        "zh": ("旋转吸附 · 丝滑归位", "俄罗斯方块式软陶托盘，一秒上头", "解压手感"),
        "charms": ["textures/fridge/fridge_jam", "textures/fridge/fridge_milk"],
    },
    {
        "id": "04_100_levels",
        "mode": "challenge_locks",
        "bg_top": (245, 239, 252),
        "bg_bot": (232, 222, 246),
        "accent": (190, 165, 222),
        "badge_bg": (162, 132, 198, 255),
        "en": ("100 CRAFTED LEVELS", "Locked anchors & clever packing puzzles", "BRAIN TEASER"),
        "zh": ("100 关精巧进阶挑战", "锁定机关与异形空间，越玩越上瘾", "烧脑收纳"),
        "charms": ["textures/bakery/bakery_tart", "textures/stationery/stat_stamp"],
    },
    {
        "id": "05_relax_unwind",
        "mode": "relax_win",
        "bg_top": (238, 248, 240),
        "bg_bot": (221, 239, 226),
        "accent": (148, 202, 168),
        "badge_bg": (118, 182, 146, 255),
        "en": ("RELAX & UNWIND", "No timers. Pure cozy clay satisfaction.", "FREE TO PLAY"),
        "zh": ("随时畅玩 · 零压治愈", "无体力倒计时，随时开启解压时光", "治愈系益智"),
        "charms": ["textures/vanity/vanity_perfume", "textures/ui/icon_star"],
    },
]

TARGETS = [
    ("ios_iphone_69", 1290, 2796, False),
    ("ios_ipad_13", 2048, 2732, True),
    ("android_phone", 1080, 1920, False),
    ("android_tablet", 1600, 2560, True),
]

def generate_screenshots():
    for lang in ("en", "zh"):
        for folder, W, H, is_tablet in TARGETS:
            out_dir = os.path.join(OUT_ROOT, lang, folder)
            os.makedirs(out_dir, exist_ok=True)
            for shot in SHOTS:
                bg = make_gradient_bg(W, H, shot["bg_top"], shot["bg_bot"], shot["accent"])
                d = ImageDraw.Draw(bg)
                title, sub, badge = shot[lang]
                brown = (74, 53, 40, 255)
                sub_col = (124, 98, 78, 255)

                # Top badge
                f_badge = get_font(lang, int(W * (0.024 if is_tablet else 0.030)), bold=True)
                draw_pill(bg, W // 2, int(H * 0.062), badge, f_badge, shot["badge_bg"], (255, 255, 255, 255),
                          pad_x=int(W * 0.032), pad_y=int(H * 0.008))

                # Headline & subtitle
                f_title = get_font(lang, int(W * (0.056 if is_tablet else (0.072 if lang == "en" else 0.076))), bold=True)
                f_sub = get_font(lang, int(W * (0.028 if is_tablet else 0.036)), bold=False)
                y_after_title = draw_centered_text(d, W // 2, int(H * 0.102), title, f_title, brown)
                draw_centered_text(d, W // 2, y_after_title + int(H * 0.016), sub, f_sub, sub_col)

                # Device screen & bezel
                if is_tablet:
                    sw = int(W * 0.72)
                    sh = int(H * 0.70)
                else:
                    sw = int(W * 0.76)
                    sh = int(H * 0.70)
                scr = build_device_screen(sw, sh, shot["mode"], lang, is_tablet=is_tablet)
                framed = frame_device(scr, is_tablet=is_tablet)
                fx = (W - framed.width) // 2
                fy = int(H * 0.228)
                bg.alpha_composite(framed, (fx, fy))

                # Floating 3D clay charms on bottom-left & upper-right of bezel (never overlapping text)
                c_sz = int(W * (0.11 if is_tablet else 0.145))
                for idx, cpath in enumerate(shot["charms"]):
                    ch = load_rgba(cpath)
                    fit = min(c_sz / ch.width, c_sz / ch.height)
                    ch_r = ch.resize((max(1, int(ch.width * fit)), max(1, int(ch.height * fit))), Image.LANCZOS)
                    ch_r = ch_r.rotate(-12 if idx == 0 else 14, expand=True, resample=Image.BICUBIC)
                    ch_sh = add_drop_shadow(ch_r, offset=(0, 10), radius=12, color=(74, 53, 40, 62))
                    if idx == 0:
                        px = int(W * 0.09) - ch_sh.width // 2
                        py = int(H * 0.85) - ch_sh.height // 2
                    else:
                        px = int(W * 0.91) - ch_sh.width // 2
                        py = int(H * 0.30) - ch_sh.height // 2
                    bg.alpha_composite(ch_sh, (px, py))

                out_path = os.path.join(out_dir, f"{shot['id']}.png")
                bg.convert("RGB").save(out_path, "PNG", optimize=True)
            print(f"Generated 5 shots -> {out_dir} ({W}x{H})")

def generate_banners():
    bdir = os.path.join(OUT_ROOT, "banners")
    os.makedirs(bdir, exist_ok=True)
    hero = load_rgba("textures/ui/home_hero")
    star = load_rgba("textures/ui/icon_star")
    brown = (74, 53, 40, 255)
    sub_col = (122, 96, 76, 255)

    # Pre-render 4 crisp boards for widescreen banners
    b_bento, _ = render_board(36, size=540, show_locks=False)
    b_bakery, _ = render_board(16, size=540, show_locks=False)
    b_fridge, _ = render_board(13, size=540, show_locks=False)
    b_vanity, _ = render_board(23, size=540, show_locks=False)

    def make_widescreen(W: int, H: int, lang: str, out_name: str, badge_txt: str):
        bg = make_gradient_bg(W, H, (253, 246, 233), (242, 229, 206), (154, 208, 178))
        d = ImageDraw.Draw(bg)

        # Left column: Badge + ClayPack Title + Subtitle + 6 theme pills
        lx = int(W * 0.065)
        f_badge = get_font(lang, max(16, int(H * 0.032)), bold=True)
        # Badge pill left-aligned
        bb = d.textbbox((0, 0), badge_txt, font=f_badge)
        bw = (bb[2] - bb[0]) + int(W * 0.030)
        bh = (bb[3] - bb[1]) + int(H * 0.024)
        by0 = int(H * 0.21)
        d.rounded_rectangle((lx, by0, lx + bw, by0 + bh), radius=bh // 2, fill=(124, 188, 154, 255))
        d.text((lx + int(W * 0.015), by0 + int(H * 0.012) - bb[1]), badge_txt, font=f_badge, fill=(255, 255, 255, 255))

        f_title = get_font(lang, int(H * (0.145 if lang == "en" else 0.135)), bold=True)
        title = "ClayPack" if lang == "en" else "捏捏行李箱"
        ty = by0 + bh + int(H * 0.035)
        d.text((lx, ty), title, font=f_title, fill=brown)

        f_sub = get_font(lang, int(H * 0.048), bold=False)
        sub1 = "Cozy Miniature Clay Packing Puzzle" if lang == "en" else "微缩软陶治愈收纳 · 100 关精巧挑战"
        sub2 = "6 Handcrafted Worlds · 100 Levels" if lang == "en" else "6 大手作主题 · 随时畅玩零压力"
        sy = ty + int(H * 0.185)
        d.text((lx, sy), sub1, font=f_sub, fill=sub_col)
        d.text((lx, sy + int(H * 0.072)), sub2, font=f_sub, fill=(148, 120, 98, 255))

        # 3 golden clay stars accent
        st_sz = int(H * 0.068)
        st_r = star.resize((st_sz, st_sz), Image.LANCZOS)
        for i in range(3):
            bg.alpha_composite(st_r, (lx + i * int(st_sz * 1.15), int(H * 0.76)))

        # Right side composition: Fanned transparent-cutout Bakery & Fridge behind Hero Suitcase (never clipped!)
        side_sz = int(H * 0.52)
        b1 = add_drop_shadow(b_bakery.resize((side_sz, side_sz), Image.LANCZOS).rotate(10, expand=True, resample=Image.BICUBIC),
                             offset=(0, 12), radius=14, color=(74, 53, 40, 56))
        b2 = add_drop_shadow(b_fridge.resize((side_sz, side_sz), Image.LANCZOS).rotate(-10, expand=True, resample=Image.BICUBIC),
                             offset=(0, 12), radius=14, color=(74, 53, 40, 56))
        bg.alpha_composite(b1, (int(W * 0.44), int(H * 0.02)))
        bg.alpha_composite(b2, (int(W * 0.70), int(H * 0.40)))

        hero_sz = int(H * 0.68)
        hr = hero.resize((hero_sz, hero_sz), Image.LANCZOS)
        # Round mask on hero
        hmask = Image.new("L", (hero_sz, hero_sz), 0)
        ImageDraw.Draw(hmask).rounded_rectangle((0, 0, hero_sz, hero_sz), radius=int(hero_sz * 0.14), fill=255)
        hr_rounded = Image.new("RGBA", (hero_sz, hero_sz), (0, 0, 0, 0))
        hr_rounded.paste(hr, (0, 0), hmask)
        hr_sh = add_drop_shadow(hr_rounded, offset=(0, 18), radius=22, color=(74, 53, 40, 72))
        hx = int(W * 0.72) - hr_sh.width // 2
        bg.alpha_composite(hr_sh, (hx, (H - hr_sh.height) // 2))

        out_path = os.path.join(bdir, out_name)
        bg.convert("RGB").save(out_path, "PNG", optimize=True)
        print(f"Generated banner -> {out_path} ({W}x{H})")

    # 1. Apple Header (1920x1080) EN & ZH
    make_widescreen(1920, 1080, "en", "apple_header_1920x1080.png", "APPLE APP STORE FEATURED")
    make_widescreen(1920, 1080, "zh", "apple_header_zh_1920x1080.png", "App Store 精选推荐")

    # 2. Apple Search Banner (1600x900) EN & ZH
    make_widescreen(1600, 900, "en", "apple_search_banner_1600x900.png", "NEW COZY PUZZLE")
    make_widescreen(1600, 900, "zh", "apple_search_banner_zh_1600x900.png", "全新软陶收纳")

    # 3. Google Play Feature Graphic (1024x500) EN & ZH
    make_widescreen(1024, 500, "en", "google_play_feature_1024x500.png", "COZY CLAY PUZZLE")
    make_widescreen(1024, 500, "zh", "google_play_feature_zh_1024x500.png", "微缩软陶收纳")

    # 4. Apple Search / Today Card Portrait (1080x1920) EN & ZH
    for lang, fname, badge, title, sub in [
        ("en", "apple_search_card_1080x1920.png", "TODAY'S COZY PICK", "ClayPack", "Pack Every Tiny Clay World"),
        ("zh", "apple_search_card_zh_1080x1920.png", "今日治愈推荐", "捏捏行李箱", "把整个软陶世界严丝合缝装进去"),
    ]:
        W, H = 1080, 1920
        bg = make_gradient_bg(W, H, (254, 247, 234), (242, 229, 208), (156, 208, 178))
        d = ImageDraw.Draw(bg)
        f_b = get_font(lang, 32, bold=True)
        draw_pill(bg, W // 2, 130, badge, f_b, (124, 188, 154, 255), (255, 255, 255, 255), pad_x=38, pad_y=14)
        f_t = get_font(lang, 108 if lang == "en" else 98, bold=True)
        f_s = get_font(lang, 42, bold=False)
        yt = draw_centered_text(d, W // 2, 210, title, f_t, brown)
        draw_centered_text(d, W // 2, yt + 24, sub, f_s, sub_col)

        # Center large Hero suitcase + 2 angled boards below
        hsz = 760
        hr = hero.resize((hsz, hsz), Image.LANCZOS)
        hmask = Image.new("L", (hsz, hsz), 0)
        ImageDraw.Draw(hmask).rounded_rectangle((0, 0, hsz, hsz), radius=108, fill=255)
        hr_r = Image.new("RGBA", (hsz, hsz), (0, 0, 0, 0))
        hr_r.paste(hr, (0, 0), hmask)
        hr_sh = add_drop_shadow(hr_r, offset=(0, 22), radius=26, color=(74, 53, 40, 74))
        bg.alpha_composite(hr_sh, ((W - hr_sh.width) // 2, 430))

        # Two mini boards at bottom
        m1 = add_drop_shadow(b_bento.resize((420, 420), Image.LANCZOS).rotate(-8, expand=True, resample=Image.BICUBIC),
                             offset=(0, 14), radius=16, color=(74, 53, 40, 56))
        m2 = add_drop_shadow(b_vanity.resize((420, 420), Image.LANCZOS).rotate(8, expand=True, resample=Image.BICUBIC),
                             offset=(0, 14), radius=16, color=(74, 53, 40, 56))
        bg.alpha_composite(m1, (65, 1330))
        bg.alpha_composite(m2, (W - m2.width - 65, 1330))

        out_path = os.path.join(bdir, fname)
        bg.convert("RGB").save(out_path, "PNG", optimize=True)
        print(f"Generated search card -> {out_path} ({W}x{H})")

if __name__ == "__main__":
    generate_screenshots()
    generate_banners()
    print("ALL STORE ASSETS GENERATED SUCCESSFULLY!")
