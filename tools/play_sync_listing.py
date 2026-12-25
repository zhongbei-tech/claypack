#!/usr/bin/env python3
"""Sync ClayPack (tech.zhongbei.claypack) store details, 4-language listings, icon,
feature graphic, and 8 phone/tablet screenshots directly to Google Play via Android Publisher v3 API."""
import io
import json
import os
import time
import urllib.error
import urllib.parse
import urllib.request
import jwt
from PIL import Image

PKG = "tech.zhongbei.claypack"
KEY_PATH = "/Users/echo/workspace/keys/play-publisher-key.json"
ROOT = "/Users/echo/workspace/CocosGames/ClayPack"
API = "https://androidpublisher.googleapis.com/androidpublisher/v3"
UPLOAD_API = "https://androidpublisher.googleapis.com/upload/androidpublisher/v3"

def get_token() -> str:
    sa = json.load(open(KEY_PATH))
    now = int(time.time())
    assertion = jwt.encode({
        "iss": sa["client_email"],
        "scope": "https://www.googleapis.com/auth/androidpublisher",
        "aud": "https://oauth2.googleapis.com/token",
        "iat": now,
        "exp": now + 3600,
    }, sa["private_key"], algorithm="RS256")
    req = urllib.request.Request(
        "https://oauth2.googleapis.com/token",
        data=urllib.parse.urlencode({
            "grant_type": "urn:ietf:params:oauth:grant-type:jwt-bearer",
            "assertion": assertion,
        }).encode(),
        headers={"Content-Type": "application/x-www-form-urlencoded"},
    )
    return json.loads(urllib.request.urlopen(req).read().decode())["access_token"]

def api_json(tok: str, method: str, path: str, body=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(
        API + path,
        data=data,
        method=method,
        headers={"Authorization": f"Bearer {tok}", "Content-Type": "application/json"},
    )
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            raw = r.read()
            return json.loads(raw.decode()) if raw else {}
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"{method} {path} -> HTTP {e.code}: {e.read().decode()}")

def upload_png(tok: str, edit_id: str, lang: str, img_type: str, png_bytes: bytes):
    url = f"{UPLOAD_API}/applications/{PKG}/edits/{edit_id}/listings/{lang}/{img_type}?uploadType=media"
    req = urllib.request.Request(
        url,
        data=png_bytes,
        method="POST",
        headers={"Authorization": f"Bearer {tok}", "Content-Type": "image/png"},
    )
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            return json.loads(r.read().decode())
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"UPLOAD {lang}/{img_type} -> HTTP {e.code}: {e.read().decode()}")

LISTINGS = {
    "en-US": {
        "title": "ClayPack: Cozy Clay Puzzle",
        "shortDescription": "Pack adorable miniature polymer clay worlds! Rotate, snap & fit 100 cozy levels.",
        "fullDescription": (
            "Welcome to ClayPack — the cozy miniature polymer clay packing puzzle!\n\n"
            "Unwind as you rotate, slide, and snap handcrafted clay treasures into charming themed boxes. "
            "Every piece clicks into place with tactile stop-motion charm, gentle sound effects, and soothing music.\n\n"
            "FEATURES:\n"
            "• 6 Handcrafted Polymer Clay Worlds: Vintage Suitcase, Japanese Bento Box, Cozy Fridge, Pink Bakery, Dreamy Vanity, and Tidy Stationery Desk.\n"
            "• 100 Cleverly Crafted Levels: Progress from relaxing warm-ups to shaped clay boards and locked-anchor brain teasers.\n"
            "• Satisfying Tactile Feel: Smooth 90° rotation, magnetic grid snap, and soft clay bounce.\n"
            "• Play At Your Own Pace: Free to play with optional rewarded-video hints whenever you want a helping hand. No paywalls, no subscriptions.\n"
            "• Phone & Tablet Ready: Crisp artwork tailored for both phones and tablets.\n\n"
            "Ready to pack every tiny inch? Download ClayPack and enjoy pure cozy satisfaction!"
        ),
    },
    "zh-CN": {
        "title": "捏捏行李箱 - 软陶治愈收纳",
        "shortDescription": "微缩软陶手作收纳益智！旋转吸附，严丝合缝塞满 6 大治愈主题、100 关精巧挑战。",
        "fullDescription": (
            "欢迎来到《捏捏行李箱 ClayPack》——一款充满手工温度的微缩软陶收纳益智游戏！\n\n"
            "轻轻拖拽、点击 90° 旋转，把每一件胖嘟嘟的软陶小物严丝合缝地装进格子，感受令人上头的咔哒吸附与 Q 弹回弹手感。\n\n"
            "游戏特色：\n"
            "• 6 大微缩软陶世界：复古旅行箱、治愈便当盒、清新冰箱、甜品烘焙屋、梦幻梳妆台、森系文具盒。\n"
            "• 100 关精巧进阶挑战：从轻松上手到俄罗斯方块式软陶托盘、异形棋盘与锁定机关，越玩越上头。\n"
            "• 零压治愈体验：免费畅玩无内购，卡关时可自愿观看激励视频获取精准提示。\n"
            "• 多端完美适配：手机与平板均享高清软陶画质与柔和轻音乐。\n\n"
            "现在就打开箱子，享受严丝合缝的解压快乐吧！"
        ),
    },
    "ja-JP": {
        "title": "ClayPack - ミニチュア粘土収納パズル",
        "shortDescription": "可愛いミニチュア粘土をピッタリ収納！回転＆吸着で気持ちいい全100ステージの癒しパズル。",
        "fullDescription": (
            "手作りの温もりあふれるミニチュア粘土収納パズル「ClayPack」へようこそ！\n\n"
            "ぷっくり可愛い粘土アイテムをドラッグ＆90度回転させて、ケースの中にスキマなく詰め込もう。カチッと収まる気持ちいい手触りと癒しのBGMでリラックスできます。\n\n"
            "特徴：\n"
            "• 6つの手作り粘土ワールド：トランク、お弁当箱、冷蔵庫、ベーカリー、ドレッサー、文房具ボックス。\n"
            "• 全100ステージ：基本から異形ボード・ロックギミックまで奥深いパズル。\n"
            "• 完全無料で安心：課金なし。迷った時は任意のリワード動画でヒントを獲得可能。\n"
            "• スマホ＆タブレット対応。"
        ),
    },
    "ko-KR": {
        "title": "ClayPack - 미니어처 클레이 수납 퍼즐",
        "shortDescription": "귀여운 미니어처 클레이 소품을 빈틈없이 수납하세요! 6가지 테마와 100개 힐링 퍼즐.",
        "fullDescription": (
            "손으로 빚은 듯한 포근한 미니어처 클레이 수납 퍼즐 ClayPack에 오신 것을 환영합니다!\n\n"
            "아기자기한 클레이 아이템을 드래그하고 90도 회전시켜 상자 안에 딱 맞게 채워보세요. 착 감기는 손맛과 잔잔한 음악으로 스트레스를 녹여드립니다.\n\n"
            "주요 특징:\n"
            "• 6가지 핸드메이드 클레이 월드: 빈티지 캐리어, 도시락, 냉장고, 베이커리, 화장대, 데스크.\n"
            "• 100개의 정교한 레벨: 다양한 모양의 보드와 잠금 기믹으로 점점 깊어지는 재미.\n"
            "• 완전 무료 플레이: 인앱 결제 없이 원할 때만 보상형 광고로 힌트를 받을 수 있습니다.\n"
            "• 스마트폰 및 태블릿 완벽 지원."
        ),
    },
}

def main():
    tok = get_token()
    edit = api_json(tok, "POST", f"/applications/{PKG}/edits", {})
    eid = edit["id"]
    print(f"Opened Play edit: {eid}")

    # 1. Update app details
    api_json(tok, "PUT", f"/applications/{PKG}/edits/{eid}/details", {
        "defaultLanguage": "en-US",
        "contactEmail": "hello@zhongbei.tech",
        "contactWebsite": "https://auth.zhongbei.tech/legal/claypack/privacy",
    })
    print("Updated app details (email + website)")

    # 2. Update 4-language listings
    for lang, body in LISTINGS.items():
        api_json(tok, "PUT", f"/applications/{PKG}/edits/{eid}/listings/{lang}", body)
        print(f"Updated listing [{lang}]: {body['title']}")

    # 3. Upload 512x512 App Icon (en-US)
    icon_im = Image.open(f"{ROOT}/store_assets/app_icon_1024.png").convert("RGB").resize((512, 512), Image.LANCZOS)
    buf = io.BytesIO()
    icon_im.save(buf, format="PNG", optimize=True)
    upload_png(tok, eid, "en-US", "icon", buf.getvalue())
    print("Uploaded 512x512 icon -> en-US")

    # 4. Upload 1024x500 Feature Graphic (en-US & zh-CN)
    fg_bytes = open(f"{ROOT}/store_assets/banners/google_play_feature_1024x500.png", "rb").read()
    upload_png(tok, eid, "en-US", "featureGraphic", fg_bytes)
    print("Uploaded 1024x500 featureGraphic -> en-US")

    # 5. Clear & upload 8 Phone + 8 10-inch Tablet + 8 7-inch Tablet screenshots (en-US)
    phone_dir = f"{ROOT}/store_assets/en/android_phone"
    tab_dir = f"{ROOT}/store_assets/en/android_tablet"
    for img_type, folder in [
        ("phoneScreenshots", phone_dir),
        ("tenInchScreenshots", tab_dir),
        ("sevenInchScreenshots", tab_dir),
    ]:
        api_json(tok, "DELETE", f"/applications/{PKG}/edits/{eid}/listings/en-US/{img_type}")
        files = sorted(f for f in os.listdir(folder) if f.endswith(".png"))[:8]
        for fn in files:
            upload_png(tok, eid, "en-US", img_type, open(os.path.join(folder, fn), "rb").read())
        print(f"Uploaded {len(files)} {img_type} -> en-US")

    # 6. Commit edit
    res = api_json(tok, "POST", f"/applications/{PKG}/edits/{eid}:commit", {})
    print("COMMITTED GOOGLE PLAY EDIT SUCCESSFULLY:", res)

if __name__ == "__main__":
    main()
