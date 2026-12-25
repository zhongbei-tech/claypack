#!/usr/bin/env python3
"""Auto-slice a Nano Banana 3 native RGBA sprite sheet into trimmed individual PNGs."""
import sys
import os
import json
from collections import deque
from PIL import Image


def slice_sheet(input_png: str, out_dir: str, names: list[str] | None = None, row_band: int = 350):
    os.makedirs(out_dir, exist_ok=True)
    im = Image.open(input_png).convert("RGBA")
    w, h = im.size
    alpha = im.getchannel("A")

    sw, sh = w // 4, h // 4
    small = alpha.resize((sw, sh), Image.BILINEAR)
    px = small.load()
    visited = [[False] * sw for _ in range(sh)]
    boxes = []

    for y in range(sh):
        for x in range(sw):
            if px[x, y] > 18 and not visited[y][x]:
                q = deque([(x, y)])
                visited[y][x] = True
                minx = maxx = x
                miny = maxy = y
                cnt = 0
                while q:
                    cx, cy = q.popleft()
                    cnt += 1
                    minx, maxx = min(minx, cx), max(maxx, cx)
                    miny, maxy = min(miny, cy), max(maxy, cy)
                    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                        nx, ny = cx + dx, cy + dy
                        if 0 <= nx < sw and 0 <= ny < sh and not visited[ny][nx] and px[nx, ny] > 18:
                            visited[ny][nx] = True
                            q.append((nx, ny))
                if cnt > 40:
                    pad = 8
                    boxes.append((
                        max(0, minx * 4 - pad),
                        max(0, miny * 4 - pad),
                        min(w, (maxx + 1) * 4 + pad),
                        min(h, (maxy + 1) * 4 + pad),
                    ))

    # Group into rows by vertical center, then sort left-to-right
    boxes.sort(key=lambda b: ((b[1] + b[3]) // (2 * row_band), b[0]))
    manifest = []
    for idx, (x0, y0, x1, y1) in enumerate(boxes):
        crop = im.crop((x0, y0, x1, y1))
        tb = crop.getbbox()
        if tb:
            x0, y0, x1, y1 = x0 + tb[0], y0 + tb[1], x0 + tb[2], y0 + tb[3]
            crop = im.crop((x0, y0, x1, y1))
        stem = names[idx] if names and idx < len(names) else f"item_{idx + 1:02d}"
        out_path = os.path.join(out_dir, f"{stem}.png")
        crop.save(out_path)
        manifest.append({"name": stem, "file": f"{stem}.png", "width": x1 - x0, "height": y1 - y0})
        print(f"  {stem}.png: {x1 - x0}x{y1 - y0}")

    with open(os.path.join(out_dir, "manifest.json"), "w") as f:
        json.dump(manifest, f, indent=2)
    print(f"Sliced {len(boxes)} items -> {out_dir}")


if __name__ == "__main__":
    if len(sys.argv) < 3:
        print("Usage: slice_sheet.py <input.png> <out_dir> [name1,name2,...]")
        sys.exit(1)
    names_arg = sys.argv[3].split(",") if len(sys.argv) >= 4 else None
    slice_sheet(sys.argv[1], sys.argv[2], names_arg)
