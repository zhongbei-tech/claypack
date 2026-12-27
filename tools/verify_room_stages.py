#!/usr/bin/env python3
"""
Asset normalization, pixel-lock / progressive-diff verification, Cocos .meta checks,
and calibrated spot/diffRect emitter for ClayPack Progressive Room Stages (Stage 0..6).

Usage:
  python3 tools/verify_room_stages.py --normalize <raw_in> <final_out>
  python3 tools/verify_room_stages.py --check-stage <room_id> <stage_k>
  python3 tools/verify_room_stages.py [--all] [--emit-json <out_path>]
"""

from __future__ import annotations

import argparse
import json
import math
import os
import sys
from collections import deque
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from PIL import Image, ImageChops, ImageFilter

REPO_ROOT = Path(__file__).resolve().parent.parent
ROOMS_DIR = REPO_ROOT / "assets" / "resources" / "textures" / "rooms"

TARGET_W = 1152
TARGET_H = 864
MAX_FILE_BYTES = int(1.5 * 1024 * 1024)  # 1.5 MB
MAX_TOTAL_BYTES = 26 * 1024 * 1024       # 26 MB
BORDER_FRAC = 0.06
MAX_BORDER_MAD_255 = 3.0
DELTA_RGB_THRESH = 18
MIN_CHANGED_PCT = 0.4
MAX_CHANGED_PCT = 22.0
MIN_COMPONENT_AREA_FRAC = 0.0005         # 0.05% of frame area
MAX_SPOT_DRIFT = 0.14

ROOM_SPECS: Dict[str, List[Tuple[str, float, float]]] = {
    "room_travel": [
        ("r1_suitcase", -0.17, -0.21),
        ("r1_shelf_camera", -0.26, 0.20),
        ("r1_bento_lunch", 0.13, 0.01),
        ("r1_wardrobe_pack", 0.04, -0.22),
        ("r1_travel_gear", 0.24, -0.01),
        ("r1_globe_finisher", -0.14, 0.22),
    ],
    "room_bakery": [
        ("r2_cake_case", 0.20, -0.12),
        ("r2_matcha_shelf", -0.21, 0.23),
        ("r2_pastry_tray", -0.21, 0.10),
        ("r2_tart_stand", 0.21, 0.01),
        ("r2_fridge_corner", -0.21, -0.15),
        ("r2_teapot_finisher", -0.04, -0.22),
    ],
    "room_vanity": [
        ("r3_vanity_mirror", 0.17, 0.06),
        ("r3_perfume_shelf", -0.21, 0.24),
        ("r3_makeup_case", -0.21, 0.11),
        ("r3_craft_station", 0.27, 0.02),
        ("r3_plush_rug", -0.12, -0.20),
        ("r3_crown_finisher", 0.04, -0.21),
    ],
}


def stage_image_path(room_id: str, stage_k: int) -> Path:
    if stage_k == 0:
        return ROOMS_DIR / f"{room_id}.png"
    return ROOMS_DIR / f"{room_id}_stage_{stage_k}.png"


def stage_meta_path(room_id: str, stage_k: int) -> Path:
    p = stage_image_path(room_id, stage_k)
    return Path(str(p) + ".meta")


def normalize_image(raw_in: Path, final_out: Path, match_stage0: Optional[Path] = None) -> None:
    if not raw_in.exists():
        raise FileNotFoundError(f"Input image not found: {raw_in}")
    with Image.open(raw_in) as img:
        if img.mode in ("RGBA", "LA", "PA"):
            bg = Image.new("RGB", img.size, (242, 232, 217))
            rgba = img.convert("RGBA")
            bg.paste(rgba, mask=rgba.split()[3])
            rgb = bg
        else:
            rgb = img.convert("RGB")

        if rgb.size != (TARGET_W, TARGET_H):
            rgb = rgb.resize((TARGET_W, TARGET_H), Image.Resampling.LANCZOS)

        if match_stage0 is not None and match_stage0.exists():
            with Image.open(match_stage0) as ref0:
                ref_rgb = ref0.convert("RGB")
                if ref_rgb.size == (TARGET_W, TARGET_H):
                    bx = int(round(TARGET_W * BORDER_FRAC))
                    by = int(round(TARGET_H * BORDER_FRAC))
                    boxes = [(0, 0, TARGET_W, by), (0, by, bx, TARGET_H), (TARGET_W - bx, by, TARGET_W, TARGET_H)]
                    channels = rgb.split()
                    adjusted = []
                    deltas = []
                    for ch_idx in range(3):
                        s0 = sk = n = 0
                        for box in boxes:
                            b0 = ref_rgb.crop(box).tobytes()[ch_idx::3]
                            bk = rgb.crop(box).tobytes()[ch_idx::3]
                            s0 += sum(b0)
                            sk += sum(bk)
                            n += len(b0)
                        d = max(-6, min(6, int(round((s0 - sk) / float(n)))))
                        deltas.append(d)
                        adjusted.append(channels[ch_idx].point(lambda v, delta=d: max(0, min(255, v + delta))))
                    rgb = Image.merge("RGB", tuple(adjusted))
                    print(f"[normalize] plate-matched exposure delta RGB={tuple(deltas)} vs {match_stage0.name}")

        final_out.parent.mkdir(parents=True, exist_ok=True)
        rgb.save(final_out, format="PNG", optimize=True, compress_level=9)

    size_bytes = final_out.stat().st_size
    print(f"[normalize] {raw_in} -> {final_out} ({TARGET_W}x{TARGET_H} RGB, {size_bytes / 1024:.1f} KB)")


def check_image_format_and_size(path: Path) -> Tuple[Image.Image, List[str]]:
    errors: List[str] = []
    if not path.exists():
        raise FileNotFoundError(f"Missing PNG: {path}")
    size_bytes = path.stat().st_size
    if size_bytes >= MAX_FILE_BYTES:
        errors.append(f"file size {size_bytes} >= {MAX_FILE_BYTES} bytes")
    img = Image.open(path)
    img.load()
    if img.size != (TARGET_W, TARGET_H):
        errors.append(f"dimensions {img.size} != ({TARGET_W}, {TARGET_H})")
    if img.mode != "RGB":
        errors.append(f"color mode '{img.mode}' != 'RGB'")
    return img, errors


def compute_border_mad_255(img_k: Image.Image, img_0: Image.Image) -> float:
    diff = ImageChops.difference(img_k, img_0)
    bx = int(round(TARGET_W * BORDER_FRAC))
    by = int(round(TARGET_H * BORDER_FRAC))

    # Top strip [0..W, 0..by], left strip [0..bx, by..H], right strip [W-bx..W, by..H]
    top = diff.crop((0, 0, TARGET_W, by)).tobytes()
    left = diff.crop((0, by, bx, TARGET_H)).tobytes()
    right = diff.crop((TARGET_W - bx, by, TARGET_W, TARGET_H)).tobytes()

    total_sum = sum(top) + sum(left) + sum(right)
    total_vals = len(top) + len(left) + len(right)
    return total_sum / float(total_vals)


def compute_diff_metrics(
    img_k: Image.Image,
    img_prev: Image.Image,
    expected_x: float,
    expected_y: float,
) -> Dict[str, Any]:
    diff = ImageChops.difference(img_k, img_prev)
    r, g, b = diff.split()
    max_ch = ImageChops.lighter(ImageChops.lighter(r, g), b)
    mask = max_ch.point(lambda v: 255 if v > DELTA_RGB_THRESH else 0, mode="L")

    raw_bytes = mask.tobytes()
    changed_pixels = raw_bytes.count(255)
    total_pixels = TARGET_W * TARGET_H
    changed_pct = 100.0 * changed_pixels / float(total_pixels)

    # Mild morphological opening (3x3) removes isolated 1px noise speckles,
    # then connected-component filtering on 2x downsampled grid drops clusters < 0.05% area.
    opened = mask.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(3))
    ds_w, ds_h = TARGET_W // 2, TARGET_H // 2
    ds_mask = opened.resize((ds_w, ds_h), Image.Resampling.NEAREST)
    ds_bytes = ds_mask.tobytes()

    min_ds_area = max(8, int(round(ds_w * ds_h * MIN_COMPONENT_AREA_FRAC)))
    visited = bytearray(ds_w * ds_h)
    kept_boxes: List[Tuple[int, int, int, int, int]] = []

    for idx in range(ds_w * ds_h):
        if ds_bytes[idx] == 0 or visited[idx]:
            continue
        q = deque([idx])
        visited[idx] = 1
        area = 0
        min_x = ds_w
        min_y = ds_h
        max_x = 0
        max_y = 0
        while q:
            cur = q.popleft()
            y, x = divmod(cur, ds_w)
            area += 1
            if x < min_x:
                min_x = x
            if x > max_x:
                max_x = x
            if y < min_y:
                min_y = y
            if y > max_y:
                max_y = y

            if x > 0:
                n = cur - 1
                if ds_bytes[n] and not visited[n]:
                    visited[n] = 1
                    q.append(n)
            if x + 1 < ds_w:
                n = cur + 1
                if ds_bytes[n] and not visited[n]:
                    visited[n] = 1
                    q.append(n)
            if y > 0:
                n = cur - ds_w
                if ds_bytes[n] and not visited[n]:
                    visited[n] = 1
                    q.append(n)
            if y + 1 < ds_h:
                n = cur + ds_w
                if ds_bytes[n] and not visited[n]:
                    visited[n] = 1
                    q.append(n)

        if area >= min_ds_area:
            kept_boxes.append((min_x * 2, min_y * 2, (max_x + 1) * 2, (max_y + 1) * 2, area))

    if not kept_boxes:
        # Fallback to raw mask bounding box if every cluster was tiny
        bbox = mask.getbbox()
        if bbox is None:
            x0, y0, x1, y1 = 0, 0, 0, 0
        else:
            x0, y0, x1, y1 = bbox
    else:
        x0 = min(b[0] for b in kept_boxes)
        y0 = min(b[1] for b in kept_boxes)
        x1 = max(b[2] for b in kept_boxes)
        y1 = max(b[3] for b in kept_boxes)

    rx = ((x0 + x1) / 2.0) / TARGET_W - 0.5
    ry = 0.5 - ((y0 + y1) / 2.0) / TARGET_H
    rw = (x1 - x0) / float(TARGET_W)
    rh = (y1 - y0) / float(TARGET_H)
    drift = math.hypot(rx - expected_x, ry - expected_y)

    return {
        "changed_pct": changed_pct,
        "component_count": len(kept_boxes),
        "bbox_px": [x0, y0, x1, y1],
        "rx": round(rx, 4),
        "ry": round(ry, 4),
        "rw": round(rw, 4),
        "rh": round(rh, 4),
        "drift": drift,
    }


def validate_meta_file(meta_path: Path, expected_display: str) -> Tuple[List[str], List[str]]:
    errors: List[str] = []
    uuids: List[str] = []
    if not meta_path.exists():
        return [f"Missing .meta file: {meta_path}"], uuids

    try:
        data = json.loads(meta_path.read_text(encoding="utf-8"))
    except Exception as exc:
        return [f"Invalid JSON in {meta_path}: {exc}"], uuids

    top_uuid = data.get("uuid", "")
    if not isinstance(top_uuid, str) or len(top_uuid) < 32:
        errors.append(f"{meta_path.name}: invalid top-level uuid")
    else:
        uuids.append(top_uuid)

    user_data = data.get("userData", {})
    if user_data.get("type") != "sprite-frame":
        errors.append(f"{meta_path.name}: userData.type != 'sprite-frame' (got {user_data.get('type')!r})")
    if user_data.get("hasAlpha") is not False:
        errors.append(f"{meta_path.name}: userData.hasAlpha != false")

    sub_metas = data.get("subMetas", {})
    tex_meta = sub_metas.get("6c48a")
    sf_meta = sub_metas.get("f9941")

    if not isinstance(tex_meta, dict):
        errors.append(f"{meta_path.name}: missing subMetas['6c48a']")
    else:
        tu = tex_meta.get("uuid", "")
        uuids.append(tu)
        if tex_meta.get("userData", {}).get("mipfilter") != "none":
            errors.append(f"{meta_path.name}: 6c48a mipfilter != 'none'")

    if not isinstance(sf_meta, dict):
        errors.append(f"{meta_path.name}: missing subMetas['f9941']")
    else:
        su = sf_meta.get("uuid", "")
        uuids.append(su)
        sf_ud = sf_meta.get("userData", {})
        if sf_meta.get("importer") != "sprite-frame":
            errors.append(f"{meta_path.name}: f9941 importer != 'sprite-frame'")
        if sf_ud.get("width") != TARGET_W or sf_ud.get("height") != TARGET_H:
            errors.append(f"{meta_path.name}: f9941 width/height != {TARGET_W}x{TARGET_H}")
        if sf_ud.get("packable") is not False:
            errors.append(f"{meta_path.name}: f9941 packable != false")
        if sf_meta.get("displayName") != expected_display:
            errors.append(f"{meta_path.name}: f9941 displayName {sf_meta.get('displayName')!r} != {expected_display!r}")

    return errors, uuids


def verify_single_stage(room_id: str, stage_k: int, check_meta: bool = False) -> Tuple[bool, Dict[str, Any]]:
    if room_id not in ROOM_SPECS:
        raise ValueError(f"Unknown room_id '{room_id}'. Expected one of {list(ROOM_SPECS.keys())}")
    if not (1 <= stage_k <= 6):
        raise ValueError(f"stage_k must be in 1..6, got {stage_k}")

    item_id, exp_x, exp_y = ROOM_SPECS[room_id][stage_k - 1]
    p0 = stage_image_path(room_id, 0)
    pprev = stage_image_path(room_id, stage_k - 1)
    pk = stage_image_path(room_id, stage_k)

    img_0, errs_0 = check_image_format_and_size(p0)
    img_prev, errs_prev = check_image_format_and_size(pprev)
    img_k, errs_k = check_image_format_and_size(pk)

    errors: List[str] = []
    errors.extend(f"stage0: {e}" for e in errs_0)
    errors.extend(f"stage{stage_k-1}: {e}" for e in errs_prev)
    errors.extend(f"stage{stage_k}: {e}" for e in errs_k)

    border_mad_255 = compute_border_mad_255(img_k, img_0)
    if border_mad_255 > MAX_BORDER_MAD_255:
        errors.append(f"border MAD {border_mad_255:.3f}/255 > {MAX_BORDER_MAD_255}/255")

    diff_metrics = compute_diff_metrics(img_k, img_prev, exp_x, exp_y)
    cpct = diff_metrics["changed_pct"]
    if cpct < MIN_CHANGED_PCT or cpct > MAX_CHANGED_PCT:
        errors.append(f"changed_pct {cpct:.2f}% outside [{MIN_CHANGED_PCT}%, {MAX_CHANGED_PCT}%]")

    if diff_metrics["component_count"] == 0:
        errors.append("no diff component >= 0.05% frame area found")

    if diff_metrics["drift"] > MAX_SPOT_DRIFT:
        errors.append(
            f"diff center ({diff_metrics['rx']:.3f}, {diff_metrics['ry']:.3f}) drifted "
            f"{diff_metrics['drift']:.3f} > {MAX_SPOT_DRIFT} from expected ({exp_x:.3f}, {exp_y:.3f})"
        )

    if check_meta:
        meta_errs, _ = validate_meta_file(stage_meta_path(room_id, stage_k), pk.stem)
        errors.extend(meta_errs)

    size_kb = pk.stat().st_size / 1024.0
    status = "PASS" if not errors else "FAIL"
    print(
        f"[{status}] {room_id} stage_{stage_k} ({item_id}): "
        f"size={size_kb:.1f}KB borderMAD={border_mad_255:.2f}/255 "
        f"delta={cpct:.2f}% comps={diff_metrics['component_count']} "
        f"spot=({diff_metrics['rx']:+.3f},{diff_metrics['ry']:+.3f}) "
        f"rect=({diff_metrics['rw']:.3f}x{diff_metrics['rh']:.3f}) "
        f"drift={diff_metrics['drift']:.3f}"
    )
    for err in errors:
        print(f"       ERROR: {err}")

    result = {
        "itemId": item_id,
        "roomId": room_id,
        "stageIndex": stage_k,
        "file": pk.name,
        "sizeBytes": pk.stat().st_size,
        "borderMad255": round(border_mad_255, 4),
        "changedPct": round(cpct, 4),
        "expectedSpot": {"spotX": exp_x, "spotY": exp_y},
        "spotX": diff_metrics["rx"],
        "spotY": diff_metrics["ry"],
        "diffRect": {
            "rx": diff_metrics["rx"],
            "ry": diff_metrics["ry"],
            "rw": diff_metrics["rw"],
            "rh": diff_metrics["rh"],
        },
        "drift": round(diff_metrics["drift"], 4),
        "passed": len(errors) == 0,
        "errors": errors,
    }
    return len(errors) == 0, result


def verify_all(emit_json_path: Optional[Path] = None) -> bool:
    all_ok = True
    seen_uuids: Dict[str, str] = {}
    calibrated_items: Dict[str, Any] = {}

    if not ROOMS_DIR.exists():
        print(f"[FAIL] Missing rooms directory: {ROOMS_DIR}")
        return False

    total_bytes = sum(p.stat().st_size for p in ROOMS_DIR.iterdir() if p.is_file())
    if total_bytes >= MAX_TOTAL_BYTES:
        print(f"[FAIL] Total rooms/ size {total_bytes / (1024 * 1024):.2f} MB >= {MAX_TOTAL_BYTES / (1024 * 1024):.2f} MB")
        all_ok = False
    else:
        print(f"[INFO] Total rooms/ size: {total_bytes / (1024 * 1024):.2f} MB (< 26.00 MB limit)")

    for room_id in ROOM_SPECS:
        p0 = stage_image_path(room_id, 0)
        try:
            _, errs_0 = check_image_format_and_size(p0)
        except Exception as exc:
            print(f"[FAIL] {room_id} stage_0: {exc}")
            all_ok = False
            continue

        m0_errs, uuids_0 = validate_meta_file(stage_meta_path(room_id, 0), p0.stem)
        errs_0.extend(m0_errs)
        for u in uuids_0:
            if u in seen_uuids:
                errs_0.append(f"duplicate UUID {u} (also in {seen_uuids[u]})")
            else:
                seen_uuids[u] = p0.name + ".meta"

        if errs_0:
            all_ok = False
            print(f"[FAIL] {room_id} stage_0: {'; '.join(errs_0)}")
        else:
            print(f"[PASS] {room_id} stage_0: size={p0.stat().st_size / 1024:.1f}KB 1152x864 RGB sprite-frame meta OK")

        for k in range(1, 7):
            pk = stage_image_path(room_id, k)
            mk = stage_meta_path(room_id, k)
            try:
                ok_k, res_k = verify_single_stage(room_id, k, check_meta=True)
            except Exception as exc:
                print(f"[FAIL] {room_id} stage_{k}: {exc}")
                all_ok = False
                continue

            _, uuids_k = validate_meta_file(mk, pk.stem)
            for u in uuids_k:
                if u in seen_uuids:
                    print(f"       ERROR: duplicate UUID {u} (also in {seen_uuids[u]})")
                    ok_k = False
                else:
                    seen_uuids[u] = mk.name

            if not ok_k:
                all_ok = False
            calibrated_items[res_k["itemId"]] = res_k

    # Ensure zero .pac or unexpected files inside rooms/
    expected_files = set()
    for room_id in ROOM_SPECS:
        for k in range(0, 7):
            expected_files.add(stage_image_path(room_id, k).name)
            expected_files.add(stage_meta_path(room_id, k).name)
    for entry in ROOMS_DIR.iterdir():
        if entry.name not in expected_files and not entry.name.startswith("."):
            print(f"[FAIL] Unexpected file in rooms/: {entry.name}")
            all_ok = False

    if emit_json_path is not None:
        emit_json_path.parent.mkdir(parents=True, exist_ok=True)
        payload = {
            "totalRoomsDirBytes": total_bytes,
            "totalRoomsDirMB": round(total_bytes / (1024 * 1024), 3),
            "allPassed": all_ok,
            "items": calibrated_items,
        }
        emit_json_path.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
        print(f"[INFO] Wrote calibrated spots JSON: {emit_json_path}")

    return all_ok


def main() -> int:
    parser = argparse.ArgumentParser(description="Verify ClayPack progressive room stage assets.")
    parser.add_argument("--normalize", nargs=2, metavar=("RAW_IN", "FINAL_OUT"), help="Normalize raw PNG to 1152x864 RGB PNG.")
    parser.add_argument("--match-stage0", metavar="STAGE0_PNG", help="Optional Stage 0 PNG for global outer-border exposure/white-balance plate matching during --normalize.")
    parser.add_argument("--check-stage", nargs=2, metavar=("ROOM_ID", "STAGE_K"), help="Verify single (room, stage_k) image.")
    parser.add_argument("--all", action="store_true", help="Verify all 21 room PNGs and .png.meta files.")
    parser.add_argument("--emit-json", metavar="OUT_PATH", help="Emit calibrated spotX/spotY/diffRect JSON after full verification.")
    args = parser.parse_args()

    if args.normalize:
        match_p = Path(args.match_stage0) if args.match_stage0 else None
        normalize_image(Path(args.normalize[0]), Path(args.normalize[1]), match_stage0=match_p)
        return 0

    if args.check_stage:
        room_id, k_str = args.check_stage
        ok, _ = verify_single_stage(room_id, int(k_str), check_meta=False)
        return 0 if ok else 1

    emit_path = Path(args.emit_json) if args.emit_json else None
    ok = verify_all(emit_json_path=emit_path)
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
