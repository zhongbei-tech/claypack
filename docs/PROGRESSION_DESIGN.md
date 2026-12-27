# ClayPack Progression, 3-Room Diorama & Hint Economy Design

## 1. Benchmark Audit & Overhaul Summary (*Royal Match* / *My Tidy Life*)

Players previously reported *"还是不知道成长有什么用"* ("still don't know what progression does") and *"一次 hint 没什么用"* ("a single hint barely impacts the board"). ClayPack v2 replaces the abstract XP/Rank counter with a **Spendable-Star 3-Room Polymer-Clay Diorama** paired with **6 Permanent Gameplay Perks** and a **Multi-Piece Smart Hint** system:

| Surface / Loop | Prior State | Shipped v2 Design |
| :--- | :--- | :--- |
| **Home Hub** | Static hero image and XP bar. | A floating suitcase with a sleeping kitten, balances, a daily gift, one primary Play button and shortcuts to levels, rooms and settings. My Rooms opens a full-screen miniature scene. |
| **Star Economy** | Read-only star sum (`X / 300`). | **Spendable Stars (`starBalance`)**: First clears and star-rating improvements (`max(0, newBest - prevBest)`) award spendable `★` to place 18 clay decor items across 3 rooms (`69 ★` total, anti-farming on replay). |
| **Growth Utility** | Flat RGB tints + hidden timers. | **6 Permanent Gameplay Perks + 3 Equippable Workbench Themes** unlocked via `3/6` Milestone Chests and `6/6` Room Completion Chests, shown in My Rooms. Time bonuses apply to the clock automatically. During play, one row shows the level, time (or piece count in relaxed mode), hints and pause. Pause shows the current piece count. |
| **Hint Impact** | Placed 1 piece. | **Deterministic Smart Pack (`applySmartHint`)**: Places **2** (`≤8`pc) or **3** (`≥9`pc) + `hintExtraPieces` (`+1` at Vanity `3/6`) bottleneck pieces, locks them, evicts only colliding wrong pieces back to tray, and restores **`+15s` (`+25s` at Bakery `3/6`)**. |
| **Win Settlement** | XP bar + `Next`. | The packed board stays visible with earned stars and one primary action. A house badge links to affordable decor. The optional 2x hint video shows only the extra hints available below the inventory cap. |

---

## 2. 3-Room Diorama, 69★ Economy & 6 Permanent Perks

Room and item definitions live in `assets/scripts/RoomModel.ts`. The miniature scenes use positions from `assets/scripts/GrowthOverlay.ts`. Progression rules live in `assets/scripts/ProgressionModel.ts`.

### 2.1 Room & Chest Roadmap (`18` Items · `69 ★` · `+20` Chest Hints)

| Room | Items (`6` / Room) | Room Cost | `3/6` Milestone Chest | `6/6` Completion Chest |
| :--- | :--- | :---: | :--- | :--- |
| **1. Travel Studio** (`room_travel`) | `r1_suitcase` (`1★`), `r1_shelf_camera` (`2★`), `r1_bento_lunch` (`2★`), `r1_wardrobe_pack` (`3★`), `r1_travel_gear` (`3★`), `r1_globe_finisher` (`4★`) | **15 ★** | **+2 Hints** · **Packing Prep I**: Start every timed level with **`+10s`** extra time | **+3 Hints** · **Combo Rhythm**: Every 3x fast tray-to-board snaps grants **`+2s`** (cap `MAX_COMBO_TIME_BONUS_PER_LEVEL = 20s`/level) + unlocks **`mint`** theme & **`room_bakery`** |
| **2. Bakery Kitchen** (`room_bakery`) | `r2_cake_case` (`3★`), `r2_matcha_shelf` (`3★`), `r2_pastry_tray` (`4★`), `r2_tart_stand` (`4★`), `r2_fridge_corner` (`5★`), `r2_teapot_finisher` (`5★`) | **24 ★** | **+3 Hints** · **Smart Hint Surge**: Smart Hint restores **`+25s`** (up from `+15s`) | **+4 Hints** · **Starter Anchor & Prep II**: Auto-packs **`1` locked anchor piece** on `≥6`-piece levels + Start Time upgrades to **`+20s`** + unlocks **`peach`** theme & **`room_vanity`** |
| **3. Vanity Studio** (`room_vanity`) | `r3_vanity_mirror` (`4★`), `r3_perfume_shelf` (`4★`), `r3_makeup_case` (`5★`), `r3_craft_station` (`5★`), `r3_plush_rug` (`6★`), `r3_crown_finisher` (`6★`) | **30 ★** | **+3 Hints** · **Super Smart Hint**: Smart Hint places **`+1` extra piece** (`3` on `≤8`pc, `4` on `≥9`pc) | **+5 Hints** · **Master Studio**: Start Time upgrades to **`+30s`** + **`+1` Bonus Hint** on every `Lv % 5 === 0` win + unlocks **`lavender`** theme |

### 2.2 Workbench Themes (`TRAY_THEME_PALETTES`)
- **`classic`** (Classic Oak): Unlocked by default.
- **`mint`** (Mint Studio): Unlocked upon completing `room_travel` (`6/6`).
- **`peach`** (Peach Blossom): Unlocked upon completing `room_bakery` (`6/6`).
- **`lavender`** (Lavender Cream): Unlocked upon completing `room_vanity` (`6/6`).

### 2.3 Exploit Guards, Star Sync & Migrations
1. **Replay Anti-Farming**: `completeLevelSession` computes `spendableStarsGained = max(0, newBest - prevBest)` against `bestLevelStars[levelId]`, so replaying a `3★` stage yields `+0 ★` while improving `1★ → 3★` yields `+2 ★`.
2. **Combo Anti-Farming**: `comboCount` and `+2s` combo bonuses only trigger on fresh tray-to-board placements (`!drag.wasPlaced`) and are capped at `20s` per run.
3. **Star Fairness**: For a timed clear without a revive, win star thresholds divide `remainingTime` by base `level.timeLimit`, so Start Time perks (`+10s/+20s/+30s`) directly help earn `3★`.
4. **Canonical `v2` Storage & Migration (`ProgressionStorage.ts`)**:
   - Inspects raw `claypack_progression_v1` envelope before calling `StorageKit.load` so `v1` (XP/Rank era) and `v1.0.9` (`claypack_max`, `claypack_stars`) seamlessly migrate to `v2`, preserving `hints`, `dailyStreak`, `dailyGoal*`, and `bestLevelStars`, and crediting earned stars to `starBalance`.
   - `ClayPackApp.getTotalStars()` computes strictly from `bestLevelStars` (`getTotalStarsFromBest`).
5. **Silent Startup Preload**: `loadLevel(idx, false)` suppresses the Starter Anchor toast and mint timer flash during pre-home `start()` preload, firing them only on active gameplay entry (`loadLevel(idx, true)`).

### 2.4 Cloud home and room rendering

- CloudUI lays out the sky, moving clouds, localized title and touch targets within the safe area. The suitcase and kitten use separate sprites. Tapping the sleeping kitten briefly wakes it without changing player progress.
- GrowthOverlay displays one room at a time. Each room has a base model and six independently positioned decor sprites. The saved built item IDs control visibility. The new item settles into place before the next interaction. Legacy room stage paths remain in the model for compatibility.
- Arrows preview locked rooms without spending stars. Only affordable items expose the placement action. The gift on the progress strip toggles reward details in the palette area. Four macarons select unlocked workbench themes.
- The stage and its controls scale together. The sky fills the viewport independently. Artwork is stored under assets/resources/textures/clouds and assets/resources/textures/atelier.

---

## 3. Smart Hint, Starter Anchor & Rewarded-Video Economy (RV-Only)

- **Monetization Policy**: **100% Rewarded Video (`AdService.showRewardedVideo`)**. Zero IAP, zero subscriptions, zero paid ad-removal, zero interstitials, zero banners.
- **Starting Inventory**: `INITIAL_HINTS = 2` (clamped `0..999`).
- **Smart Hint (`GridModel.applySmartHint`)**:
  - Never evicts pieces already at their exact solution; scores unsolved candidates (`lockedRot`, largest cell count, fewest evictions), evicts colliding misplaced pieces cleanly back to tray, locks placed pieces (`lockedByHint = true`), and adds `+15s` (or `+25s`).
  - When `hints === 0`, pauses timer and triggers `AdService.showRewardedVideo('hint_pack')`; executes Smart Pack on `rewarded === true` without touching inventory.
- **Starter Anchor (`GridModel.applyStarterAnchorPerk`)**:
  - Active once `room_bakery` is `6/6` complete; deterministically pre-packs `1` locked piece (`lockedRot` first, largest `cells.length` second) on levels with `≥6` pieces.
- **Organic Hint Sources**:
  - Level Clear Base Reward: `+1` hint (`+2` on every 5th-level boss first clear), plus `+1` `bossBonusHint` on **every** `Lv % 5 === 0` win once Master Studio (`room_vanity` `6/6`) is unlocked.
  - Room Chests: `+20` total hints across the 6 chests (`2+3`, `3+4`, `3+5`).
  - Star Milestones: `+1` hint per `15` cumulative earned stars (`STAR_MILESTONE_STEP = 15`).
  - Daily Check-In: `+1` hint on days 1–2, `+2` hints at `3+` day streak.
  - Daily Goal (`3` clears/day): `+1` hint.
- **Rewarded Video Placements**:
  1. `win_double_hints`: Doubles `session.baseHints` (`+1 → +2`, `+2 → +4`, `+3 → +6` with Master Studio), guarded by `WinRewardSession` against concurrent taps, double-claims, and stale `runId`.
  2. `hint_pack`: Free Smart Pack when `hints === 0`.
  3. `revive_time` grants 60 more seconds. Finish during a revived run to earn 2 stars. The free option keeps all placements and gives unlimited time for a 1-star finish.

---

## 4. Verification & Policy Checklist

- **Single-Repo Self-Containment**: `0` `../shared/` references across `assets/`, `tests/`, `tools/`.
- **ES2017 Cocos TypeScript Gate**: `tsc --noEmit` passes with `0` errors under `"lib": ["ES2017", "DOM"]`.
- **4-Language Parity**: `zh`, `en`, `ja`, `ko` share 100% key and `{placeholder}` parity in `assets/scripts/i18n.ts`.
- **UI & Native Rendering Safety**: `dynamicAtlasManager.enabled = false`, `UiFactory.applySpriteSafe` (`SizeMode.CUSTOM` before `spriteFrame`), `9-slice` clay cards (zero `cc.Graphics` for modals/scrims), `cc.sys.localStorage` only, and `SafeAreaAdapter` responsive layout across phone & tablet viewports.


## 5. 2026-12-27 软陶收纳试玩版

沿用三房间成长版本。复用既有界面，在 [ClayPack · Soft Landing](https://flow.google.com/project/b3c905fa-650f-498b-9e52-1a2eab7ab38f) 使用 Nano Banana 3 补充同风格的软陶物件。此次为本地候选版，尚未发布。

- 第 1 关只有墨镜需要按参考解旋转一次。前五关不限时，完成即三星。首次全通可获得 15 星，够装满旅行工作室。重复通关沿用最高星数差额结算。
- 第 6 关起，在第一次拿起物品或成功使用提示时才开始倒计时。首次计时按原有剩余比例评星。超时记为 `packing_time_up`，可免费保留当前盘面不限时继续，完成得一星。激励视频仍为自选，成功后再给 60 秒，完成得两星。未发奖则保留两个选项。时间加成只在计时中可用。进度保留仅指当局续玩，不保证退出后恢复盘面。
- 拖动时保留原有占格。取消触摸、切后台、暂停或无效旋转会回到原位。把物件拉到托盘再松手可以主动取出。结算在最后一件落下时写入，视觉上保留 1.46 秒展示收满的箱子。
- 旅行物件保留原有图片 UUID。新切片通过 `clay-travel.pac` 和 `clay-soft.pac` 打包。软陶垫采用 144 像素原图与 32 像素九宫格边距，中心锚点，禁止图集旋转。音效 `press_clay.wav` 和 `press_fabric.wav` 来自 Sound 的两次短促拟音，裁切后与项目既有落件声混合。游戏保留原有背景音乐，试玩录像只录音效。
- 原始图集、切片坐标、构建日志、录屏、操作和截图证据保存在工作区的 `artifacts/claypack-relax/`。图集文件名分别含 70b37a92、17e22d11 和 9e4656d8。新切片按 Alpha 连通区提取，帧表见 `frames.txt`。原有 Web 包保留，候选包单独位于项目内 `build/relax/web-mobile`。

### 本地验收记录

- Cocos Creator 3.8.6 Web Mobile 调试构建成功。运行 `node tools/run_tests.mjs`，类型、仓库自包含、39 项测试全部通过。每关验证参考解、错误放置后的占格保留和主动取回。
- Chrome 模拟视口覆盖中文 390×844、英文 375×812、日文 768×1024、韩文 360×640。中文触摸脚本完成第一关，检查取消、误拖、放回、再次拿起和三星结算。第 6、7 关通过人为缩短倒计时和填入参考解，分别核对免费续玩一星和模拟激励续玩两星。
- Web 包逐关加载扫描包括 1172 个可移动拼块、304 个实心挡块和 68 个固定物件，未发现空白 Sprite 纹理。场景截图抽查覆盖六主题。录像为首关模拟触摸，录制时将游戏 BGM 音量置零。测试没有覆盖真人压力感、真机震动、广告服务或原生端。
- Web 构建日志提示默认引擎启动图回退，需另验原生启动。保留旧 Web 预览供回看。涉及旧工作区未提交的成长系统变更，回退时仅撤销本轮素材、手感与计时修改，保留原有三房间和存档迁移逻辑。
