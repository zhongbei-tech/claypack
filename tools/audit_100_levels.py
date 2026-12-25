#!/usr/bin/env python3
"""Render solved end-states for all 100 levels, detect exact pixel-level sprite overlaps, and output 4 contact sheets."""
import json
import os
from collections import defaultdict
from PIL import Image, ImageDraw

RES_ROOT = "/Users/echo/workspace/CocosGames/ClayPack/assets/resources"
SCRATCH = "/Users/echo/.gemini/antigravity/brain/c3c79e2f-493e-4118-8a0d-822f1b0c161d/scratch"
PAYLOAD_PATH = f"{SCRATCH}/audit_render_payload.json"
OUT_DIR = f"{SCRATCH}/endstates_100"
os.makedirs(OUT_DIR, exist_ok=True)

with open(PAYLOAD_PATH) as f:
    levels = json.load(f)

img_cache = {}
def load_img(rel_path):
    if rel_path not in img_cache:
        p = os.path.join(RES_ROOT, rel_path + ".png")
        img_cache[rel_path] = Image.open(p).convert("RGBA")
    return img_cache[rel_path]

def rotate_cells(cells, rot):
    r = rot % 4
    cur = [(c["x"], c["y"]) for c in cells]
    for _ in range(r):
        cur = [(-y, x) for (x, y) in cur]
    mx = min(x for x, _ in cur)
    my = min(y for _, y in cur)
    return [(x - mx, y - my) for (x, y) in cur]

BOARD_SIZE = 512
overlap_report = []
pair_offenders = defaultdict(int)
thumbs = []

for lv in levels:
    canvas = Image.new("RGBA", (BOARD_SIZE, BOARD_SIZE), (245, 239, 228, 255))
    box = load_img(lv["containerSprite"]).resize((BOARD_SIZE, BOARD_SIZE), Image.BILINEAR)
    canvas.alpha_composite(box)

    ir = lv["innerRect"]
    inner_w = BOARD_SIZE * ir["w"]
    inner_h = BOARD_SIZE * ir["h"]
    cs = min(inner_w / lv["cols"], inner_h / lv["rows"])
    total_w = cs * lv["cols"]
    total_h = cs * lv["rows"]
    cx_box = (ir["x"] + ir["w"] / 2) * BOARD_SIZE
    cy_box = (ir["y"] + ir["h"] / 2) * BOARD_SIZE
    ox = cx_box - total_w / 2
    oy = cy_box - total_h / 2

    # Occupancy mask per pixel (stores piece index, -1 empty)
    occ_mask = [[-1] * BOARD_SIZE for _ in range(BOARD_SIZE)]
    all_objs = []
    for fobj in lv["fixedItems"]:
        all_objs.append(("fixed:" + fobj["itemKey"], fobj))
    for pobj in lv["pieces"]:
        all_objs.append((pobj["itemKey"], pobj))

    lv_overlap_px = 0
    lv_pairs = set()

    for idx, (label, obj) in enumerate(all_objs):
        sp = load_img(obj["spritePath"])
        bw, bh = obj["baseBounds"]["w"], obj["baseBounds"]["h"]
        pxW, pxH = bw * cs, bh * cs
        inset = 0.97 if obj["hasBuiltInTray"] else 0.86
        visW, visH = pxW * inset, pxH * inset

        # Fit-contain preserving original aspect ratio (matches ClayPackApp.ts!)
        ow, oh = sp.size
        fit = min(visW / ow, visH / oh)
        fw, fh = max(1, int(round(ow * fit))), max(1, int(round(oh * fit)))
        resized = sp.resize((fw, fh), Image.BILINEAR)

        # Clockwise rotation in PIL is negative angle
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

        # Check pixel-level alpha overlap with already-placed pieces
        apx = rotated.getchannel("A").load()
        for py in range(rotated.height):
            gy = paste_y + py
            if gy < 0 or gy >= BOARD_SIZE:
                continue
            row = occ_mask[gy]
            for px in range(rotated.width):
                gx = paste_x + px
                if gx < 0 or gx >= BOARD_SIZE:
                    continue
                if apx[px, py] > 140:
                    prev = row[gx]
                    if prev != -1 and prev != idx:
                        lv_overlap_px += 1
                        pair = tuple(sorted([all_objs[prev][0], label]))
                        lv_pairs.add(pair)
                    else:
                        row[gx] = idx

        canvas.alpha_composite(rotated, (paste_x, paste_y))

    if lv_overlap_px > 15:
        overlap_report.append({
            "level": lv["id"],
            "theme": lv["theme"],
            "overlap_px": lv_overlap_px,
            "pairs": [list(p) for p in sorted(lv_pairs)],
        })
        for p in lv_pairs:
            pair_offenders[p] += 1

    # Small thumbnail with level number & overlap badge for contact sheets
    thumb = canvas.resize((240, 240), Image.BILINEAR)
    draw = ImageDraw.Draw(thumb)
    badge_col = (210, 70, 60, 230) if lv_overlap_px > 15 else (76, 168, 108, 220)
    draw.rectangle((4, 4, 86, 26), fill=badge_col)
    draw.text((8, 8), f"L{lv['id']:03d} ov:{lv_overlap_px}", fill=(255, 255, 255, 255))
    thumbs.append(thumb)

# Save 4 contact sheets (25 levels each -> 5x5 = 1200x1200)
for sheet_idx in range(4):
    sheet = Image.new("RGBA", (1200, 1200), (245, 239, 228, 255))
    for k in range(25):
        lv_i = sheet_idx * 25 + k
        if lv_i >= len(thumbs):
            break
        r, c = divmod(k, 5)
        sheet.paste(thumbs[lv_i], (c * 240, r * 240))
    sheet.save(f"{OUT_DIR}/sheet_{sheet_idx + 1}_L{sheet_idx*25+1:03d}_L{(sheet_idx+1)*25:03d}.png")

with open(f"{SCRATCH}/overlap_audit.json", "w") as f:
    json.dump({"overlapping_levels": len(overlap_report), "details": overlap_report}, f, indent=2)

print(f"Audited 100 levels -> {len(overlap_report)} levels have >15px sprite overlap.")
print("Top overlapping item pairs:")
for pair, cnt in sorted(pair_offenders.items(), key=lambda x: -x[1])[:12]:
    print(f"  {pair[0]} <-> {pair[1]}: {cnt} levels")

# Check all block sprites for unintended flat-cut edges (>80% straight opaque line at bbox top/bottom)
clipped_blocks = []
for sub in ("travel_blocks", "bento_blocks", "fridge_blocks", "bakery_blocks", "vanity_blocks", "stationery_blocks"):
    sub_dir = os.path.join(RES_ROOT, "textures", sub)
    if not os.path.isdir(sub_dir):
        continue
    for fn in sorted(os.listdir(sub_dir)):
        if not fn.endswith(".png"):
            continue
        im = Image.open(os.path.join(sub_dir, fn)).convert("RGBA")
        bbox = im.getbbox()
        if not bbox:
            continue
        x0, y0, x1, y1 = bbox
        bw, bh = x1 - x0, y1 - y0
        px = im.load()
        top_cov = sum(1 for x in range(x0, x1) if px[x, min(im.height - 1, y0 + 2)][3] > 180) / max(1, bw)
        bot_cov = sum(1 for x in range(x0, x1) if px[x, max(0, y1 - 3)][3] > 180) / max(1, bw)
        if top_cov > 0.80 or bot_cov > 0.80:
            clipped_blocks.append(f"{sub}/{fn} (top={top_cov:.0%}, bot={bot_cov:.0%})")
print(f"Flat-edge clip audit -> {len(clipped_blocks)} clipped block sprites.")
for c in clipped_blocks:
    print(f"  CLIPPED: {c}")
