#!/usr/bin/env python3
"""
Render a butter-smooth 30fps 1080x1920 real ClayPack gameplay video clip
(using real ClayPack board sprites, clay items, tray, spring-bounce snap animations,
and 3-star win celebration) piped straight into ffmpeg H.264.
"""
import math
import os
import subprocess
import sys
from PIL import Image, ImageDraw

sys.path.insert(0, "/Users/echo/workspace/CocosGames/ClayPack/tools")
import generate_store_assets as g

W, H = 1080, 1920
FPS = 30
OUT_MP4 = "/Users/echo/.gemini/antigravity/brain/c3c79e2f-493e-4118-8a0d-822f1b0c161d/scratch/real_gameplay_1080x1920.mp4"

def ease_out_cubic(t):
    t = max(0.0, min(1.0, t))
    return 1.0 - (1.0 - t) ** 3

def ease_in_out_cubic(t):
    t = max(0.0, min(1.0, t))
    return 4 * t * t * t if t < 0.5 else 1 - ((-2 * t + 2) ** 3) / 2

def bounce_scale(t):
    """Tactile squishy clay snap bounce: 1.0 -> 1.10 -> 0.94 -> 1.02 -> 1.0"""
    t = max(0.0, min(1.0, t))
    if t <= 0 or t >= 1:
        return 1.0
    return 1.0 + 0.13 * math.exp(-5.5 * t) * math.sin(t * math.pi * 3.0)

def prepare_level_scene(level_id: int, drop_n: int):
    lv = g.LEVELS_BY_ID[level_id]
    b_sz = 920
    # Base board without the last `drop_n` pieces
    base_board, dropped = g.render_board(level_id, size=b_sz, show_locks=True, drop_last_n=drop_n)
    base_board_sh = g.add_drop_shadow(base_board, offset=(0, 14), radius=18, color=(74, 53, 40, 50))
    bx = (W - base_board_sh.width) // 2
    by = 285
    # Offset of board inside base_board_sh (due to drop_shadow pad)
    pad = (base_board_sh.width - b_sz) // 2

    ir = lv["innerRect"]
    inner_w = b_sz * ir["w"]
    inner_h = b_sz * ir["h"]
    cs = min(inner_w / lv["cols"], inner_h / lv["rows"])
    total_w = cs * lv["cols"]
    total_h = cs * lv["rows"]
    cx_box = (ir["x"] + ir["w"] / 2) * b_sz
    cy_box = (ir["y"] + ir["h"] / 2) * b_sz
    ox = bx + pad + (cx_box - total_w / 2)
    oy = by + pad + (cy_box - total_h / 2)

    tray_y = 1360
    tray_h = 370
    n = max(1, len(dropped))
    slot_w = int((W * 0.86) / n)

    piece_infos = []
    for i, obj in enumerate(dropped):
        sp = g.load_rgba(obj["spritePath"])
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
            target_img = resized.transpose(Image.ROTATE_270)
        elif rot == 2:
            target_img = resized.transpose(Image.ROTATE_180)
        elif rot == 3:
            target_img = resized.transpose(Image.ROTATE_90)
        else:
            target_img = resized

        rcells = g.rotate_cells(obj["cells"], rot)
        rw = max(x for x, _ in rcells) + 1
        rh = max(y for _, y in rcells) + 1
        tx = ox + (obj["x"] + rw / 2) * cs
        ty = oy + (obj["y"] + rh / 2) * cs

        # Tray start position & size
        max_w = int(slot_w * 0.76)
        max_h = int(tray_h * 0.70)
        tfit = min(max_w / ow, max_h / oh)
        tw, th = max(1, int(ow * tfit)), max(1, int(oh * tfit))
        sx = int(W * 0.07 + slot_w * (i + 0.5))
        sy = int(tray_y + tray_h * 0.5)

        piece_infos.append({
            "orig": resized,
            "target_img": target_img,
            "target_rot_deg": -rot * 90,
            "sx": sx, "sy": sy, "tw": tw, "th": th,
            "tx": tx, "ty": ty, "fw": target_img.width, "fh": target_img.height,
        })

    return {
        "lv_id": level_id,
        "total": len(lv["pieces"]),
        "placed_base": len(lv["pieces"]) - len(dropped),
        "board_sh": base_board_sh,
        "bx": bx, "by": by,
        "tray_y": tray_y, "tray_h": tray_h,
        "pieces": piece_infos,
    }

def draw_scene_frame(scene, placed_count, active_idx, move_t, bounce_t, star_t=None):
    bg = Image.new("RGBA", (W, H), (250, 245, 234, 255))
    d = ImageDraw.Draw(bg)
    brown = (74, 53, 40, 255)

    # Top HUD
    f_lv = g.get_font("en", 52, bold=True)
    f_prog = g.get_font("en", 38, bold=False)
    d.text((66, 95), f"LV {scene['lv_id']:02d}", font=f_lv, fill=brown)
    cur_p = scene["placed_base"] + placed_count
    g.draw_pill(bg, W // 2, 126, f"{cur_p} / {scene['total']}", f_prog, (236, 224, 206, 255), brown, pad_x=38, pad_y=12)
    p_ic = g.load_rgba("textures/ui/icon_pause").resize((92, 92), Image.LANCZOS)
    bg.alpha_composite(p_ic, (W - 158, 82))

    # Board
    bg.alpha_composite(scene["board_sh"], (scene["bx"], scene["by"]))

    # Bottom tray
    ty, th = scene["tray_y"], scene["tray_h"]
    d.rounded_rectangle((54, ty, W - 54, ty + th), radius=54, fill=(241, 232, 217, 255), outline=(224, 210, 190, 255), width=5)

    # Draw pieces
    for idx, p in enumerate(scene["pieces"]):
        if idx < placed_count:
            # Already snapped onto board
            im = p["target_img"]
            if idx == placed_count - 1 and bounce_t is not None and bounce_t < 1.0:
                sc = bounce_scale(bounce_t)
                im = im.resize((max(1, int(im.width * sc)), max(1, int(im.height * sc))), Image.LANCZOS)
            bg.alpha_composite(im, (int(p["tx"] - im.width / 2), int(p["ty"] - im.height / 2)))
        elif idx == active_idx:
            # Smoothly flying & rotating into slot with lifted shadow
            et = ease_in_out_cubic(move_t)
            cx = p["sx"] + (p["tx"] - p["sx"]) * et
            cy = p["sy"] + (p["ty"] - p["sy"]) * et - math.sin(et * math.pi) * 65
            lift = 1.0 + 0.12 * math.sin(et * math.pi)
            im = p["target_img"]
            rw = max(1, int(im.width * lift))
            rh = max(1, int(im.height * lift))
            im_r = im.resize((rw, rh), Image.LANCZOS)
            im_sh = g.add_drop_shadow(im_r, offset=(0, int(18 * math.sin(et * math.pi) + 6)), radius=14, color=(74, 53, 40, 68))
            bg.alpha_composite(im_sh, (int(cx - im_sh.width / 2), int(cy - im_sh.height / 2)))
        else:
            # Waiting in bottom tray
            im_t = p["orig"].resize((p["tw"], p["th"]), Image.LANCZOS)
            im_sh = g.add_drop_shadow(im_t, offset=(0, 8), radius=10, color=(74, 53, 40, 48))
            bg.alpha_composite(im_sh, (int(p["sx"] - im_sh.width / 2), int(p["sy"] - im_sh.height / 2)))

    # 3-Star win celebration overlay if star_t is set
    if star_t is not None:
        star = g.load_rgba("textures/ui/icon_star")
        for si, (sx_frac, delay, base_sz, ang) in enumerate([(0.28, 0.0, 150, 14), (0.50, 0.18, 190, 0), (0.72, 0.36, 150, -14)]):
            lt = max(0.0, min(1.0, (star_t - delay) / 0.45))
            if lt > 0:
                sc = ease_out_cubic(lt) * (1.0 + 0.18 * math.sin(lt * math.pi))
                sz = max(4, int(base_sz * sc))
                st = star.resize((sz, sz), Image.LANCZOS).rotate(ang, expand=True)
                st_sh = g.add_drop_shadow(st, offset=(0, 10), radius=12, color=(74, 53, 40, 60))
                sy = 1485 if si == 1 else 1515
                bg.alpha_composite(st_sh, (int(W * sx_frac - st_sh.width / 2), sy - st_sh.height // 2))

        if star_t > 0.35:
            f_win = g.get_font("en", 76, bold=True)
            g.draw_centered_text(d, W // 2, 1650, "PERFECT FIT!", f_win, brown)

    return bg.convert("RGB")

def main():
    os.makedirs(os.path.dirname(OUT_MP4), exist_ok=True)
    cmd = [
        "ffmpeg", "-y",
        "-f", "rawvideo", "-vcodec", "rawvideo",
        "-s", f"{W}x{H}", "-pix_fmt", "rgb24", "-r", str(FPS),
        "-i", "-",
        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18", "-preset", "fast",
        OUT_MP4,
    ]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)

    # 3 crisp showcase scenes totaling ~12.5 seconds
    scenes_spec = [
        (3, 3, False),   # Travel Suitcase: 3 pieces snap in (~4.2s)
        (16, 2, False),  # Bakery Scalloped Box: 2 pieces snap in (~3.0s)
        (23, 2, True),   # Vanity Jewelry Box: 2 pieces snap in + 3-Star Win (~4.8s)
    ]

    total_frames = 0
    for lid, drop_n, has_win in scenes_spec:
        sc = prepare_level_scene(lid, drop_n)
        # 0.3s intro hold
        for _ in range(9):
            proc.stdin.write(draw_scene_frame(sc, 0, -1, 0.0, None).tobytes())
            total_frames += 1

        for pi in range(len(sc["pieces"])):
            # 0.75s smooth glide (22 frames)
            for f in range(22):
                proc.stdin.write(draw_scene_frame(sc, pi, pi, f / 21.0, None).tobytes())
                total_frames += 1
            # 0.4s squishy snap bounce (12 frames)
            for f in range(12):
                proc.stdin.write(draw_scene_frame(sc, pi + 1, -1, 0.0, f / 11.0).tobytes())
                total_frames += 1

        if has_win:
            # 1.8s 3-star win celebration (54 frames)
            for f in range(54):
                proc.stdin.write(draw_scene_frame(sc, len(sc["pieces"]), -1, 0.0, None, star_t=f / 32.0).tobytes())
                total_frames += 1
        else:
            # 0.35s hold completed board
            for _ in range(10):
                proc.stdin.write(draw_scene_frame(sc, len(sc["pieces"]), -1, 0.0, None).tobytes())
                total_frames += 1

    proc.stdin.close()
    proc.wait()
    print(f"Rendered real gameplay clip -> {OUT_MP4} ({total_frames} frames = {total_frames/FPS:.1f}s)")

if __name__ == "__main__":
    main()
