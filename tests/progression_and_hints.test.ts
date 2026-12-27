import { describe, it } from 'node:test';
import * as assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as vm from 'node:vm';

import { GridModel, getCellsBounds, rotateCells, verifyLevelSolution } from '../assets/scripts/GridModel';
import { ITEM_CATALOG } from '../assets/scripts/ItemCatalog';
import { TRAY_GAP, moldTray, shapeKey, trayDistance, trayWells } from '../assets/scripts/TrayShape';
import { LEVELS } from '../assets/scripts/LevelData';
import {
    ALL_ROOM_IDS,
    ALL_ROOM_ITEM_IDS,
    ROOMS,
    ROOM_ITEMS_PER_ROOM,
    ROOM_MILESTONE_ITEM_COUNT,
    getGlobalNextBuildableItem,
    getHighestUnlockedRoom,
    getNextBuildableItem,
    getNextRoomId,
    getRoomBuiltCount,
    getRoomById,
    getRoomItemById,
    getRoomStageIndex,
    getRoomStagePath,
    isRoomCompleted,
    isRoomUnlocked,
} from '../assets/scripts/RoomModel';
import {
    DAILY_GOAL_BONUS_HINTS,
    DAILY_GOAL_TARGET,
    INITIAL_HINTS,
    MAX_COMBO_TIME_BONUS_PER_LEVEL,
    MAX_HINTS,
    STAR_MILESTONE_STEP,
    TRAY_THEME_REQUIRED_ROOMS,
    TrayThemeId,
    beginDoubleHintAd,
    buildNextRoomItem,
    calculateBaseHintReward,
    canClaimDailyCheckIn,
    claimDailyCheckIn,
    completeLevelSession,
    consumeHint,
    createDefaultProgressionState,
    createWinRewardSession,
    equipTrayTheme,
    formatLocalDateStr,
    getActivePerksFromRooms,
    getEffectiveTimeLimit,
    getNextDailyCheckInBonus,
    getTotalStarsFromBest,
    getUnlockedTrayThemes,
    isTrayThemeUnlocked,
    migrateFromLegacy,
    migrateFromV1,
    normalizeProgressionState,
    parseDateDaysUTC,
    resolveDoubleHintAd,
    setActiveRoom,
    syncDailyGoalState,
} from '../assets/scripts/ProgressionModel';
import {
    LayoutMetrics,
    RectBox,
    ViewportInput,
    computeAppLayout,
    computeResolutionPolicy,
} from '../assets/scripts/LayoutMetrics';
import {
    ROOM_THEME_ACCENTS,
    TRAY_THEME_PALETTES,
} from '../assets/scripts/UiTheme';
import * as i18nModule from '../assets/scripts/i18n';
import { LevelConfig, LevelPieceSpec, RoomId } from '../assets/scripts/types';

function resolveProjectRoot(): string {
    if (process.env.CLAYPACK_ROOT && fs.existsSync(path.join(process.env.CLAYPACK_ROOT, 'assets/scripts/i18n.ts'))) {
        return process.env.CLAYPACK_ROOT;
    }
    const fromDirname = path.resolve(__dirname, '..');
    if (fs.existsSync(path.join(fromDirname, 'assets/scripts/i18n.ts'))) {
        return fromDirname;
    }
    return process.cwd();
}

function loadTranslationsDict(): Record<string, Record<string, string>> {
    const mod = i18nModule as unknown as Record<string, unknown>;
    const exported = (mod.TRANSLATIONS || mod.DICT) as Record<string, Record<string, string>> | undefined;
    if (exported && typeof exported === 'object' && exported.zh) {
        return exported;
    }

    const projectRoot = resolveProjectRoot();
    const srcPath = path.join(projectRoot, 'assets/scripts/i18n.ts');
    const src = fs.readFileSync(srcPath, 'utf8');
    const exportIdx = src.indexOf('export class I18n');
    const dictBlock = exportIdx >= 0 ? src.slice(0, exportIdx) : src;
    const sanitized = dictBlock
        .replace(/export\s+type\s+LangCode\s*=[^;]+;/g, '')
        .replace(/:\s*Record<\s*LangCode\s*,\s*Record<\s*string\s*,\s*string\s*>\s*>/g, '')
        .replace(/\bexport\s+const\s+(DICT|TRANSLATIONS)\b/g, 'const $1')
        .concat('\n;({ DICT: typeof DICT !== "undefined" ? DICT : undefined, TRANSLATIONS: typeof TRANSLATIONS !== "undefined" ? TRANSLATIONS : undefined });');

    const extracted = vm.runInNewContext(sanitized, {}) as {
        DICT?: Record<string, Record<string, string>>;
        TRANSLATIONS?: Record<string, Record<string, string>>;
    };
    const dict = extracted.TRANSLATIONS || extracted.DICT;
    assert.ok(dict && dict.zh, 'Failed to extract translations dictionary from assets/scripts/i18n.ts');
    return dict;
}

function collectFilesRecursive(dirPath: string): string[] {
    if (!fs.existsSync(dirPath)) return [];
    const results: string[] = [];
    for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
        if (entry.name === 'node_modules' || entry.name === '__pycache__' || entry.name === '.git') {
            continue;
        }
        const full = path.join(dirPath, entry.name);
        if (entry.isDirectory()) {
            results.push(...collectFilesRecursive(full));
        } else if (entry.isFile()) {
            results.push(full);
        }
    }
    return results;
}

function assertValidBoardOccupancy(model: GridModel, level: LevelConfig): void {
    const placed = model.getAllPlaced();
    const occupiedCells = new Set<string>();
    const blocked = new Set((level.blocked || []).map(c => `${c.x},${c.y}`));
    const occ = model.buildOccupancy();
    let expectedCellCount = 0;

    for (const p of placed) {
        const def = ITEM_CATALOG[p.itemKey];
        assert.ok(def, `Missing ItemDef for ${p.itemKey}`);
        expectedCellCount += def.cells.length;
        const spec = level.pieces.find(sp => sp.id === p.id);
        assert.ok(spec, `Unknown placed piece id ${p.id}`);
        assert.equal(model.canPlace(p.id, p.itemKey, p.x, p.y, p.rot), true, `Placed piece ${p.id} violates placement rules`);
        for (const [cellKey, ownerId] of occ.entries()) {
            if (ownerId === p.id) {
                assert.equal(blocked.has(cellKey), false, `Cell ${cellKey} is blocked`);
                assert.equal(occupiedCells.has(cellKey), false, `Cell ${cellKey} overlapped`);
                occupiedCells.add(cellKey);
            }
        }
    }

    assert.equal(occ.size, expectedCellCount, 'Occupancy cell count must equal sum of placed piece cells');
}

describe('T1: 3-Room Progression, Star Economy, Chests, Anti-Farming & Save Migration', () => {
    it('defines 3 rooms with 18 unique items totaling 69 stars and +20 chest hints', () => {
        assert.equal(ROOMS.length, 3);
        assert.equal(ROOM_ITEMS_PER_ROOM, 6);
        assert.equal(ROOM_MILESTONE_ITEM_COUNT, 3);
        assert.equal(ALL_ROOM_IDS.size, 3);
        assert.equal(ALL_ROOM_ITEM_IDS.size, 18);

        let totalStars = 0;
        let totalChestHints = 0;
        const expectedRoomTotals: Record<RoomId, number> = {
            room_travel: 15,
            room_bakery: 24,
            room_vanity: 30,
        };

        for (const room of ROOMS) {
            assert.equal(room.items.length, 6, `${room.id} must have 6 items`);
            assert.equal(room.stagePaths.length, 7, `${room.id} must have 7 progressive stagePaths (Stage 0..6)`);
            assert.equal(room.stagePaths[0], room.backdropPath, `${room.id} stagePaths[0] must equal backdropPath`);
            let roomCost = 0;
            for (let idx = 0; idx < room.items.length; idx++) {
                const item = room.items[idx];
                assert.equal(item.roomId, room.id);
                assert.equal(getRoomItemById(item.id)?.id, item.id);
                assert.ok(item.starCost >= 1);
                assert.equal(item.stageIndex, idx + 1, `${item.id} stageIndex mismatch`);
                assert.equal(item.sprites, undefined, `${item.id} must not use legacy sticker sprites`);
                assert.equal(
                    room.stagePaths[item.stageIndex],
                    `textures/rooms/${room.id}_stage_${item.stageIndex}`,
                    `${item.id} stagePath mismatch`,
                );
                assert.ok(item.diffRect, `${item.id} missing calibrated diffRect`);
                assert.ok(
                    item.diffRect.rx >= -0.5 &&
                    item.diffRect.rx <= 0.5 &&
                    item.diffRect.ry >= -0.5 &&
                    item.diffRect.ry <= 0.5 &&
                    item.diffRect.rw > 0 &&
                    item.diffRect.rw <= 1 &&
                    item.diffRect.rh > 0 &&
                    item.diffRect.rh <= 1,
                    `${item.id} diffRect out of normalized bounds`,
                );
                roomCost += item.starCost;
            }
            assert.equal(roomCost, expectedRoomTotals[room.id], `${room.id} star sum mismatch`);
            totalStars += roomCost;
            totalChestHints += room.milestoneChestHints + room.chestHintReward;

            // Boundary clamping for getRoomStageIndex & getRoomStagePath
            assert.equal(getRoomStageIndex(room.id, []), 0);
            assert.equal(getRoomStageIndex(room.id, [room.items[0].id, room.items[1].id]), 2);
            assert.equal(getRoomStageIndex(room.id, room.items.map(i => i.id)), 6);
            assert.equal(getRoomStagePath(room.id, -5), room.backdropPath);
            assert.equal(getRoomStagePath(room.id, Number.NaN), room.backdropPath);
            for (let s = 0; s <= 6; s++) {
                assert.equal(getRoomStagePath(room.id, s), room.stagePaths[s]);
            }
            assert.equal(getRoomStagePath(room.id, 99), room.stagePaths[6]);
        }

        assert.equal(totalStars, 69);
        assert.equal(totalChestHints, 20);
        assert.equal(getNextRoomId('room_travel'), 'room_bakery');
        assert.equal(getNextRoomId('room_bakery'), 'room_vanity');
        assert.equal(getNextRoomId('room_vanity'), null);
        assert.equal(getRoomById('nonexistent').id, 'room_travel');
        assert.equal(getRoomItemById('nonexistent'), null);
    });

    it('builds all 18 items sequentially across 3 rooms, granting exact chests, perks, and theme unlocks idempotently', () => {
        let state = { ...createDefaultProgressionState(), starBalance: 69, totalStarsEarned: 69 };

        // Locked rooms & setActiveRoom must reject before previous room completes
        assert.equal(isRoomUnlocked('room_travel', state.builtRoomItems), true);
        assert.equal(isRoomUnlocked('room_bakery', state.builtRoomItems), false);
        assert.equal(isRoomUnlocked('room_vanity', state.builtRoomItems), false);
        assert.equal(setActiveRoom(state, 'room_bakery').switched, false);
        assert.equal(setActiveRoom(state, 'room_vanity').switched, false);

        const lockedBuild = buildNextRoomItem(state, 'room_bakery');
        assert.equal(lockedBuild.built, false);
        assert.equal(lockedBuild.reason, 'room_locked');
        assert.equal(lockedBuild.state, state);

        // Insufficient stars check
        const brokeState = { ...createDefaultProgressionState(), starBalance: 0 };
        const brokeBuild = buildNextRoomItem(brokeState, 'room_travel');
        assert.equal(brokeBuild.built, false);
        assert.equal(brokeBuild.reason, 'insufficient_stars');
        assert.equal(brokeBuild.item?.id, 'r1_suitcase');
        assert.equal(brokeBuild.state, brokeState);

        // Sequential build across all 3 rooms
        const expectedChests: Record<string, { kind: 'milestone' | 'completion'; hints: number; theme?: TrayThemeId; nextRoom?: RoomId | null }> = {
            r1_bento_lunch: { kind: 'milestone', hints: 2 },
            r1_globe_finisher: { kind: 'completion', hints: 3, theme: 'mint', nextRoom: 'room_bakery' },
            r2_pastry_tray: { kind: 'milestone', hints: 3 },
            r2_teapot_finisher: { kind: 'completion', hints: 4, theme: 'peach', nextRoom: 'room_vanity' },
            r3_makeup_case: { kind: 'milestone', hints: 3 },
            r3_crown_finisher: { kind: 'completion', hints: 5, theme: 'lavender', nextRoom: null },
        };

        let expectedHints = INITIAL_HINTS;
        for (const room of ROOMS) {
            for (let i = 0; i < room.items.length; i++) {
                const expectedItem = room.items[i];
                assert.equal(getNextBuildableItem(room.id, state.builtRoomItems)?.id, expectedItem.id);
                assert.equal(getGlobalNextBuildableItem(state.builtRoomItems)?.id, expectedItem.id);

                const res = buildNextRoomItem(state, room.id);
                assert.equal(res.built, true, `Failed building ${expectedItem.id}`);
                assert.equal(res.item?.id, expectedItem.id);
                assert.equal(res.builtCountInRoom, i + 1);
                state = res.state;

                const chestSpec = expectedChests[expectedItem.id];
                if (!chestSpec) {
                    assert.equal(res.milestoneChest, null);
                    assert.equal(res.roomChest, null);
                    assert.equal(res.totalHintsGranted, 0);
                } else if (chestSpec.kind === 'milestone') {
                    assert.ok(res.milestoneChest);
                    assert.equal(res.milestoneChest?.hintsGranted, chestSpec.hints);
                    assert.equal(res.roomChest, null);
                    expectedHints += chestSpec.hints;
                } else {
                    assert.ok(res.roomChest);
                    assert.equal(res.roomChest?.hintsGranted, chestSpec.hints);
                    assert.equal(res.roomChest?.unlockedThemeId, chestSpec.theme);
                    assert.equal(res.roomChest?.unlockedRoomId, chestSpec.nextRoom);
                    assert.equal(res.milestoneChest, null);
                    expectedHints += chestSpec.hints;
                }
                assert.equal(state.hints, expectedHints);
            }

            assert.equal(isRoomCompleted(room.id, state.builtRoomItems), true);
            assert.equal(getRoomBuiltCount(room.id, state.builtRoomItems), 6);
            assert.equal(getNextBuildableItem(room.id, state.builtRoomItems), null);

            // Re-building completed room rejects cleanly without extra chest hints
            const extraBuild = buildNextRoomItem(state, room.id);
            assert.equal(extraBuild.built, false);
            assert.equal(extraBuild.reason, 'room_complete');
            assert.equal(extraBuild.totalHintsGranted, 0);
            assert.equal(extraBuild.state.hints, expectedHints);
        }

        assert.equal(state.starBalance, 0);
        assert.equal(state.builtRoomItems.length, 18);
        assert.equal(getGlobalNextBuildableItem(state.builtRoomItems), null);
        assert.equal(getHighestUnlockedRoom(state.builtRoomItems).id, 'room_vanity');
        assert.equal(state.hints, INITIAL_HINTS + 20);

        // Switching between unlocked rooms succeeds
        assert.equal(setActiveRoom(state, 'room_travel').switched, true);
        assert.equal(setActiveRoom(state, 'room_travel').state.activeRoomId, 'room_travel');
        assert.equal(setActiveRoom(state, 'room_vanity').state.activeRoomId, 'room_vanity');

        // Idempotency: if a milestone chest was already marked claimed, rebuilding after reset does not double-grant
        const alreadyClaimedState = {
            ...createDefaultProgressionState(),
            starBalance: 20,
            builtRoomItems: ['r1_suitcase', 'r1_shelf_camera'],
            claimedMilestoneChests: ['room_travel'] as RoomId[],
        };
        const dupChest = buildNextRoomItem(alreadyClaimedState, 'room_travel');
        assert.equal(dupChest.built, true);
        assert.equal(dupChest.milestoneChest, null);
        assert.equal(dupChest.totalHintsGranted, 0);
        assert.equal(dupChest.state.hints, INITIAL_HINTS);
    });

    it('enforces replay star delta anti-farming and bossBonusHint on every 5th level', () => {
        let state = createDefaultProgressionState();

        // First clear Lv 1 with 2★
        const win1 = completeLevelSession(state, { levelId: 1, stars: 2, todayStr: '2026-08-01' });
        assert.equal(win1.isFirstClear, true);
        assert.equal(win1.prevBestStars, 0);
        assert.equal(win1.newBestStars, 2);
        assert.equal(win1.spendableStarsGained, 2);
        assert.equal(win1.baseHints, 1);
        assert.equal(win1.state.starBalance, 2);
        assert.equal(win1.state.bestLevelStars[1], 2);
        state = win1.state;

        // Replay Lv 1 with 1★ -> 0 spendable stars gained
        const replayLower = completeLevelSession(state, { levelId: 1, stars: 1, todayStr: '2026-08-01' });
        assert.equal(replayLower.isFirstClear, false);
        assert.equal(replayLower.prevBestStars, 2);
        assert.equal(replayLower.newBestStars, 2);
        assert.equal(replayLower.spendableStarsGained, 0);
        assert.equal(replayLower.state.starBalance, 2);
        state = replayLower.state;

        // Replay Lv 1 with 3★ -> +1 delta spendable star
        const replayHigher = completeLevelSession(state, { levelId: 1, stars: 3, todayStr: '2026-08-01' });
        assert.equal(replayHigher.spendableStarsGained, 1);
        assert.equal(replayHigher.newBestStars, 3);
        assert.equal(replayHigher.state.starBalance, 3);
        assert.equal(replayHigher.state.totalStarsEarned, 3);
        state = replayHigher.state;

        // Replay Lv 1 with 3★ again -> 0 delta
        const replayMax = completeLevelSession(state, { levelId: 1, stars: 3, todayStr: '2026-08-02' });
        assert.equal(replayMax.spendableStarsGained, 0);
        assert.equal(replayMax.state.starBalance, 3);

        // Master Studio bossBonusHint (+1 on every levelId % 5 === 0 win)
        const allBuilt = ROOMS.reduce<string[]>((acc, r) => acc.concat(r.items.map(it => it.id)), []);
        const masterState = { ...createDefaultProgressionState(), builtRoomItems: allBuilt };
        assert.equal(getActivePerksFromRooms(masterState.builtRoomItems).bossBonusHint, 1);

        const bossFirst = completeLevelSession(masterState, { levelId: 5, stars: 3, todayStr: '2026-08-03' });
        assert.equal(bossFirst.baseHints, 3); // 2 + 1
        assert.equal(bossFirst.winSession.baseHints, 3);

        const bossReplay = completeLevelSession(bossFirst.state, { levelId: 5, stars: 3, todayStr: '2026-08-03' });
        assert.equal(bossReplay.baseHints, 2); // 1 + 1

        const normalFirst = completeLevelSession(bossReplay.state, { levelId: 4, stars: 3, todayStr: '2026-08-03' });
        assert.equal(normalFirst.baseHints, 1);
    });

    it('round-trips JSON serialization and normalizes corrupted, tampered, NaN, and missing fields', () => {
        const clean = completeLevelSession(createDefaultProgressionState(), {
            levelId: 5,
            stars: 3,
            todayStr: '2026-05-01',
        }).state;
        const roundTripped = normalizeProgressionState(JSON.parse(JSON.stringify(clean)));
        assert.deepEqual(roundTripped, clean);

        assert.deepEqual(normalizeProgressionState(null), createDefaultProgressionState());
        assert.deepEqual(normalizeProgressionState('corrupted'), createDefaultProgressionState());
        assert.deepEqual(normalizeProgressionState(42), createDefaultProgressionState());

        const corrupted = normalizeProgressionState({
            hints: 5000,
            starBalance: -50,
            totalStarsEarned: -10,
            builtRoomItems: ['r1_suitcase', 'r1_suitcase', 'bogus_item', 123],
            claimedMilestoneChests: ['room_travel', 'room_bakery', 'fake_room'],
            claimedRoomChests: ['room_travel'],
            activeRoomId: 'room_vanity', // locked!
            equippedTrayTheme: 'lavender', // locked!
            totalClears: -5,
            clearedLevelIds: [1, 1, -3, 0, NaN, '2', 4.9],
            bestLevelStars: { 1: 3, 2: 5, 0: 2, [-1]: 3, bad: 'x' },
            claimedStarMilestones: [15, 17, 30, 30, -15],
            dailyStreak: Number.NaN,
            dailyLastClaimDate: '2026-02-30',
            dailyGoalDate: 'bad-date',
            dailyClearsToday: -2,
            dailyGoalClaimedToday: 'truthy',
        });
        assert.equal(corrupted.hints, MAX_HINTS);
        assert.equal(corrupted.starBalance, 0);
        assert.deepEqual(corrupted.builtRoomItems, ['r1_suitcase']);
        assert.deepEqual(corrupted.claimedMilestoneChests, []); // only 1/6 built
        assert.deepEqual(corrupted.claimedRoomChests, []); // room_travel not completed
        assert.equal(corrupted.activeRoomId, 'room_travel');
        assert.equal(corrupted.equippedTrayTheme, 'classic');
        assert.deepEqual(corrupted.bestLevelStars, { 1: 3, 2: 3 });
        assert.deepEqual(corrupted.clearedLevelIds, [1, 2, 4]);
        assert.equal(corrupted.totalStarsEarned, 6); // >= getTotalStarsFromBest(bestLevelStars)
        assert.deepEqual(corrupted.claimedStarMilestones, [15, 30]);
        assert.equal(corrupted.totalClears, 3);
        assert.equal(corrupted.dailyStreak, 0);
        assert.equal(corrupted.dailyLastClaimDate, '');
        assert.equal(corrupted.dailyGoalDate, '');
        assert.equal(corrupted.dailyClearsToday, 0);
        assert.equal(corrupted.dailyGoalClaimedToday, false);

        const negativeHints = normalizeProgressionState({ hints: -10 });
        assert.equal(negativeHints.hints, 0);
        const nanHints = normalizeProgressionState({ hints: Number.NaN });
        assert.equal(nanHints.hints, INITIAL_HINTS);
    });

    it('migrates v1.0.9 legacy saves and v1 XP saves into v2 preserving levelStars without inflating milestones', () => {
        // v1.0.9 -> v2
        assert.deepEqual(migrateFromLegacy(0, {}), createDefaultProgressionState());
        assert.deepEqual(migrateFromLegacy(0, null), createDefaultProgressionState());

        const legacyMigrated = migrateFromLegacy(25, {
            1: 3,
            2: 2,
            3: 5, // clamped to 3
            4: 0, // ignored
            10: 3,
            15: 3,
            20: 3,
            25: 3,
            [-1]: 3,
            0: 2,
        });
        // Valid cleared: 1(3), 2(2), 3(3), 10(3), 15(3), 20(3), 25(3) => 7 levels, 20 stars
        assert.deepEqual(legacyMigrated.clearedLevelIds, [1, 2, 3, 10, 15, 20, 25]);
        assert.equal(legacyMigrated.totalClears, 7);
        assert.equal(legacyMigrated.hints, 4); // min(5, 2 + floor(25/10))
        assert.equal(legacyMigrated.starBalance, 20);
        assert.equal(legacyMigrated.totalStarsEarned, 20);
        assert.equal(getTotalStarsFromBest(legacyMigrated.bestLevelStars), 20);
        assert.deepEqual(legacyMigrated.claimedStarMilestones, [15]);

        // Subsequent completion at 21 total stars must not double-grant milestone 15
        const afterWin = completeLevelSession(legacyMigrated, {
            levelId: 4,
            stars: 1,
            todayStr: '2026-05-01',
        });
        assert.equal(afterWin.starMilestoneHints, 0);
        assert.deepEqual(afterWin.newStarMilestones, []);
        assert.equal(afterWin.state.starBalance, 21);

        // v1 (XP/Rank era) -> v2 migration preserving hints, clearedLevelIds, daily streak/goal, & claypack_stars
        const v1Payload = {
            hints: 7,
            xp: 850,
            rank: 6,
            equippedTrayTheme: 'peach', // locked in v2 since no room built yet -> falls back to classic
            totalClears: 12,
            clearedLevelIds: [1, 2, 3, 4],
            claimedStarMilestones: [15],
            dailyStreak: 4,
            dailyLastClaimDate: '2026-06-01',
            dailyGoalDate: '2026-06-01',
            dailyClearsToday: 2,
            dailyGoalClaimedToday: false,
        };
        const v1Migrated = migrateFromV1(v1Payload, { 1: 3, 2: 3, 3: 2, 4: 3, 5: 3, 6: 2 }); // 16 stars
        assert.equal(v1Migrated.hints, 7);
        assert.equal(v1Migrated.starBalance, 16);
        assert.equal(v1Migrated.totalStarsEarned, 16);
        assert.deepEqual(v1Migrated.bestLevelStars, { 1: 3, 2: 3, 3: 2, 4: 3, 5: 3, 6: 2 });
        assert.deepEqual(v1Migrated.clearedLevelIds, [1, 2, 3, 4, 5, 6]);
        assert.equal(v1Migrated.totalClears, 12);
        assert.equal(v1Migrated.dailyStreak, 4);
        assert.equal(v1Migrated.dailyGoalDate, '2026-06-01');
        assert.equal(v1Migrated.dailyClearsToday, 2);
        assert.equal(v1Migrated.equippedTrayTheme, 'classic');
        assert.deepEqual(v1Migrated.claimedStarMilestones, [15]);
    });
});

describe('T2: Daily Check-In Streak, DST Boundaries, Clock Rollback & Daily Goal', () => {
    it('handles consecutive check-ins (+1 day 1-2, +2 day 3+), same-day idempotency, and skipped-day reset', () => {
        let state = createDefaultProgressionState();

        assert.equal(canClaimDailyCheckIn(state, '2026-03-01'), true);
        assert.equal(getNextDailyCheckInBonus(state, '2026-03-01'), 1);

        const day1 = claimDailyCheckIn(state, '2026-03-01');
        assert.equal(day1.claimed, true);
        assert.equal(day1.bonusHints, 1);
        assert.equal(day1.newStreak, 1);
        assert.equal(day1.state.hints, INITIAL_HINTS + 1);
        state = day1.state;

        // Same-day repeat is strictly idempotent
        assert.equal(canClaimDailyCheckIn(state, '2026-03-01'), false);
        assert.equal(getNextDailyCheckInBonus(state, '2026-03-01'), 0);
        const sameDay = claimDailyCheckIn(state, '2026-03-01');
        assert.equal(sameDay.claimed, false);
        assert.equal(sameDay.bonusHints, 0);
        assert.deepEqual(sameDay.state, state);

        // Day 2 (+1)
        const day2 = claimDailyCheckIn(state, '2026-03-02');
        assert.equal(day2.claimed, true);
        assert.equal(day2.bonusHints, 1);
        assert.equal(day2.newStreak, 2);
        state = day2.state;

        // Day 3 (+2)
        assert.equal(getNextDailyCheckInBonus(state, '2026-03-03'), 2);
        const day3 = claimDailyCheckIn(state, '2026-03-03');
        assert.equal(day3.claimed, true);
        assert.equal(day3.bonusHints, 2);
        assert.equal(day3.newStreak, 3);
        state = day3.state;

        // Day 4 (+2)
        const day4 = claimDailyCheckIn(state, '2026-03-04');
        assert.equal(day4.claimed, true);
        assert.equal(day4.bonusHints, 2);
        assert.equal(day4.newStreak, 4);
        state = day4.state;

        // Skip Day 5, claim Day 6 -> resets streak to 1 and awards +1
        const day6 = claimDailyCheckIn(state, '2026-03-06');
        assert.equal(day6.claimed, true);
        assert.equal(day6.bonusHints, 1);
        assert.equal(day6.newStreak, 1);
    });

    it('computes UTC day diffs accurately across DST spring-forward and fall-back transitions', () => {
        const d1 = parseDateDaysUTC('2026-03-07');
        const d2 = parseDateDaysUTC('2026-03-08');
        const d3 = parseDateDaysUTC('2026-03-09');
        assert.ok(d1 !== null && d2 !== null && d3 !== null);
        assert.equal(d2 - d1, 1);
        assert.equal(d3 - d2, 1);

        const f1 = parseDateDaysUTC('2026-10-31');
        const f2 = parseDateDaysUTC('2026-11-01');
        const f3 = parseDateDaysUTC('2026-11-02');
        assert.ok(f1 !== null && f2 !== null && f3 !== null);
        assert.equal(f2 - f1, 1);
        assert.equal(f3 - f2, 1);

        let state = createDefaultProgressionState();
        state = claimDailyCheckIn(state, '2026-03-07').state;
        state = claimDailyCheckIn(state, '2026-03-08').state;
        const dstDay3 = claimDailyCheckIn(state, '2026-03-09');
        assert.equal(dstDay3.claimed, true);
        assert.equal(dstDay3.newStreak, 3);
        assert.equal(dstDay3.bonusHints, 2);

        assert.equal(parseDateDaysUTC('2026-02-29'), null);
        assert.equal(parseDateDaysUTC('2026-13-01'), null);
        assert.equal(parseDateDaysUTC('bad'), null);
        assert.equal(formatLocalDateStr(new Date(2026, 2, 8)), '2026-03-08');
    });

    it('prevents clock rollback exploits on check-in and daily 3-clear goal, and resets goal only forward', () => {
        let state = createDefaultProgressionState();
        state = claimDailyCheckIn(state, '2026-04-01').state;
        state = claimDailyCheckIn(state, '2026-04-02').state;
        state = claimDailyCheckIn(state, '2026-04-03').state;
        assert.equal(state.dailyStreak, 3);

        for (let i = 1; i <= DAILY_GOAL_TARGET; i++) {
            const res = completeLevelSession(state, {
                levelId: i,
                stars: 2,
                todayStr: '2026-04-03',
            });
            state = res.state;
            if (i < DAILY_GOAL_TARGET) {
                assert.equal(res.dailyGoalJustCompleted, false);
                assert.equal(res.dailyGoalHints, 0);
            } else {
                assert.equal(res.dailyGoalJustCompleted, true);
                assert.equal(res.dailyGoalHints, DAILY_GOAL_BONUS_HINTS);
            }
        }
        assert.equal(state.dailyClearsToday, 3);
        assert.equal(state.dailyGoalClaimedToday, true);

        const fourthSameDay = completeLevelSession(state, {
            levelId: 4,
            stars: 2,
            todayStr: '2026-04-03',
        });
        assert.equal(fourthSameDay.dailyGoalJustCompleted, false);
        assert.equal(fourthSameDay.dailyGoalHints, 0);
        state = fourthSameDay.state;
        assert.equal(state.dailyClearsToday, 4);

        // Roll clock backward to 2026-04-01
        assert.equal(canClaimDailyCheckIn(state, '2026-04-01'), false);
        assert.equal(getNextDailyCheckInBonus(state, '2026-04-01'), 0);
        const rollbackCheckIn = claimDailyCheckIn(state, '2026-04-01');
        assert.equal(rollbackCheckIn.claimed, false);
        assert.equal(rollbackCheckIn.bonusHints, 0);
        assert.equal(rollbackCheckIn.state.dailyStreak, 3);
        assert.equal(rollbackCheckIn.state.dailyLastClaimDate, '2026-04-03');

        const syncedRollback = syncDailyGoalState(state, '2026-04-01');
        assert.equal(syncedRollback.dailyGoalDate, '2026-04-03');
        assert.equal(syncedRollback.dailyClearsToday, 4);
        assert.equal(syncedRollback.dailyGoalClaimedToday, true);

        const winDuringRollback = completeLevelSession(state, {
            levelId: 6,
            stars: 2,
            todayStr: '2026-04-01',
        });
        assert.equal(winDuringRollback.dailyGoalJustCompleted, false);
        assert.equal(winDuringRollback.dailyGoalHints, 0);
        assert.equal(winDuringRollback.state.dailyGoalDate, '2026-04-03');
        assert.equal(winDuringRollback.state.dailyGoalClaimedToday, true);

        // Advance forward to 2026-04-04 -> resets daily goal progress
        const nextDaySynced = syncDailyGoalState(winDuringRollback.state, '2026-04-04');
        assert.equal(nextDaySynced.dailyGoalDate, '2026-04-04');
        assert.equal(nextDaySynced.dailyClearsToday, 0);
        assert.equal(nextDaySynced.dailyGoalClaimedToday, false);
    });
});

describe('T3: Base Hint Reward (with Boss Perk), Star Milestones, Clamping & Consumption', () => {
    it('computes base hints for normal first clears, 5th-level boss first clears, replays, and bossBonusHint', () => {
        assert.equal(calculateBaseHintReward(1, true), 1);
        assert.equal(calculateBaseHintReward(4, true), 1);
        assert.equal(calculateBaseHintReward(5, true), 2);
        assert.equal(calculateBaseHintReward(10, true), 2);
        assert.equal(calculateBaseHintReward(100, true), 2);

        assert.equal(calculateBaseHintReward(1, false), 1);
        assert.equal(calculateBaseHintReward(5, false), 1);
        assert.equal(calculateBaseHintReward(100, false), 1);

        // With Master Studio bossBonusHint = 1
        assert.equal(calculateBaseHintReward(1, true, 1), 1);
        assert.equal(calculateBaseHintReward(5, true, 1), 3);
        assert.equal(calculateBaseHintReward(5, false, 1), 2);
        assert.equal(calculateBaseHintReward(10, false, 1), 2);
    });

    it('awards star mastery milestones every 15 cumulative stars idempotently and clamps hint balance 0..999', () => {
        let state = { ...createDefaultProgressionState(), hints: 2 };
        // Clear 5 levels with 3★ each => 15 cumulative stars => milestone [15]
        let lastOutcome = completeLevelSession(state, { levelId: 1, stars: 3, todayStr: '2026-06-01' });
        state = lastOutcome.state;
        for (let lvl = 2; lvl <= 5; lvl++) {
            lastOutcome = completeLevelSession(state, { levelId: lvl, stars: 3, todayStr: '2026-06-01' });
            state = lastOutcome.state;
        }
        assert.equal(state.totalStarsEarned, STAR_MILESTONE_STEP);
        assert.equal(lastOutcome.starMilestoneHints, 1);
        assert.deepEqual(lastOutcome.newStarMilestones, [15]);
        assert.deepEqual(state.claimedStarMilestones, [15]);

        // Pre-seed 27 total stars with [15] claimed -> crossing 30 awards [30] once
        const pre27 = {
            ...createDefaultProgressionState(),
            starBalance: 27,
            totalStarsEarned: 27,
            claimedStarMilestones: [15],
        };
        const cross30 = completeLevelSession(pre27, { levelId: 10, stars: 3, todayStr: '2026-06-02' });
        assert.equal(cross30.starMilestoneHints, 1);
        assert.deepEqual(cross30.newStarMilestones, [30]);
        assert.deepEqual(cross30.state.claimedStarMilestones, [15, 30]);

        // Clamping at MAX_HINTS (999)
        const nearCap = {
            ...createDefaultProgressionState(),
            hints: MAX_HINTS - 1,
            starBalance: 12,
            totalStarsEarned: 12,
        };
        const capped = completeLevelSession(nearCap, {
            levelId: 5,
            stars: 3,
            todayStr: '2026-06-03',
        });
        assert.equal(capped.state.hints, MAX_HINTS);
    });

    it('decrements hints on consumeHint and refuses when balance is 0', () => {
        const state = { ...createDefaultProgressionState(), hints: 2 };
        const c1 = consumeHint(state);
        assert.equal(c1.consumed, true);
        assert.equal(c1.state.hints, 1);

        const c2 = consumeHint(c1.state);
        assert.equal(c2.consumed, true);
        assert.equal(c2.state.hints, 0);

        const c3 = consumeHint(c2.state);
        assert.equal(c3.consumed, false);
        assert.equal(c3.state.hints, 0);
    });
});

describe('T4: WinRewardSession 2x Rewarded Video Multiplier (win_double_hints)', () => {
    it('doubles base hints when rewarded=true and guards against double-tap/in-flight/re-claim', () => {
        const outcome = completeLevelSession(createDefaultProgressionState(), {
            levelId: 5, // baseHints = 2
            stars: 3,
            todayStr: '2026-07-01',
        });
        const session = outcome.winSession;
        let state = outcome.state;
        const hintsBeforeAd = state.hints;

        assert.equal(session.baseHints, 2);
        assert.equal(session.totalHintsAwarded, 2);
        assert.equal(session.multiplierClaimed, false);
        assert.equal(session.adInFlight, false);

        assert.equal(beginDoubleHintAd(session), true);
        assert.equal(session.adInFlight, true);
        assert.equal(beginDoubleHintAd(session), false);

        const resolved = resolveDoubleHintAd(state, session, true);
        state = resolved.state;
        assert.equal(session.adInFlight, false);
        assert.equal(session.multiplierClaimed, true);
        assert.equal(session.bonusHintsAwarded, 2);
        assert.equal(session.totalHintsAwarded, 4);
        assert.equal(resolved.granted, 2);
        assert.equal(resolved.totalForWin, 4);
        assert.equal(state.hints, hintsBeforeAd + 2);

        // Post-claim attempts are rejected/no-op
        assert.equal(beginDoubleHintAd(session), false);
        const replayResolve = resolveDoubleHintAd(state, session, true);
        assert.equal(replayResolve.granted, 0);
        assert.equal(replayResolve.totalForWin, 4);
        assert.equal(replayResolve.state.hints, hintsBeforeAd + 2);
    });

    it('awards 0 bonus on rewarded=false, preserves base hints, and allows retry to succeed', () => {
        const session = createWinRewardSession(1, 1);
        const state = { ...createDefaultProgressionState(), hints: 3 };

        assert.equal(beginDoubleHintAd(session), true);
        const cancelled = resolveDoubleHintAd(state, session, false);
        assert.equal(session.adInFlight, false);
        assert.equal(session.multiplierClaimed, false);
        assert.equal(cancelled.granted, 0);
        assert.equal(cancelled.totalForWin, 1);
        assert.equal(cancelled.state.hints, 3);

        assert.equal(beginDoubleHintAd(session), true);
        const retried = resolveDoubleHintAd(cancelled.state, session, true);
        assert.equal(retried.granted, 1);
        assert.equal(retried.totalForWin, 2);
        assert.equal(retried.state.hints, 4);
        assert.equal(session.multiplierClaimed, true);
    });
});

describe('T5: High-Impact Smart Hint & Starter Anchor Across All 100 Levels', () => {
    it('verifies all 100 levels pass verifyLevelSolution', () => {
        assert.equal(LEVELS.length, 100, 'Expected 100 levels in LevelData');
        for (const level of LEVELS) {
            const check = verifyLevelSolution(level, ITEM_CATALOG);
            assert.equal(check.ok, true, `Level ${level.id} failed verifyLevelSolution: ${check.error}`);
        }
    });

    it('enforces Starter Anchor Perk rules (empty for <=0 or <6 pieces; 1 deterministic locked anchor on >=6 pieces) across all 100 levels', () => {
        for (const level of LEVELS) {
            // Disabled / invalid anchorCount always returns empty
            for (const badCount of [0, -1, Number.NaN]) {
                const mBad = new GridModel(level, ITEM_CATALOG);
                const resBad = mBad.applyStarterAnchorPerk(level.pieces, badCount);
                assert.deepEqual(resBad, { picks: [], placedIds: [], evictedIds: [] });
                assert.equal(mBad.getPlacedCount(), 0);
            }

            const model = new GridModel(level, ITEM_CATALOG);
            const res = model.applyStarterAnchorPerk(level.pieces, 1);
            if (level.pieces.length < 6) {
                assert.deepEqual(res, { picks: [], placedIds: [], evictedIds: [] }, `Lv ${level.id} (<6pc) must skip anchor`);
                assert.equal(model.getPlacedCount(), 0);
            } else {
                assert.equal(res.placedIds.length, 1, `Lv ${level.id} (>=6pc) must place 1 starter anchor`);
                assert.equal(res.picks.length, 1);
                assert.equal(res.evictedIds.length, 0);

                const placedId = res.placedIds[0];
                const spec = level.pieces.find(p => p.id === placedId)!;
                assert.equal(model.isPieceAtSolution(spec), true);
                assert.equal(model.getPlaced(placedId)?.lockedByHint, true);
                assertValidBoardOccupancy(model, level);

                // Verify deterministic priority: lockedRot first, largest cells.length second, lowest index tie-breaker
                const expectedWinner = [...level.pieces]
                    .map((p, idx) => ({ p, idx, cells: ITEM_CATALOG[p.itemKey].cells.length }))
                    .sort((a, b) => {
                        const lockDiff = (b.p.lockedRot ? 1 : 0) - (a.p.lockedRot ? 1 : 0);
                        if (lockDiff !== 0) return lockDiff;
                        if (b.cells !== a.cells) return b.cells - a.cells;
                        return a.idx - b.idx;
                    })[0];
                assert.equal(placedId, expectedWinner.p.id, `Lv ${level.id} picked non-deterministic starter anchor`);

                // Smart Hint after Starter Anchor must never evict the anchor and completes cleanly
                const hintRes = model.applySmartHint(level.pieces, 0);
                assert.equal(hintRes.evictedIds.includes(placedId), false);
                assert.equal(model.isPieceAtSolution(spec), true);
                assertValidBoardOccupancy(model, level);
            }
        }
    });

    it('places 2 (<=8 pieces) or 3 (>=9 pieces) locked solution pieces with zero overlaps on fresh boards across all 100 levels', () => {
        for (const level of LEVELS) {
            const model = new GridModel(level, ITEM_CATALOG);
            const expectedCount = level.pieces.length <= 8 ? 2 : 3;
            const res = model.applySmartHint(level.pieces);

            assert.equal(res.picks.length, expectedCount, `Lv ${level.id}: expected ${expectedCount} picks`);
            assert.equal(res.placedIds.length, expectedCount, `Lv ${level.id}: expected ${expectedCount} placedIds`);
            assert.equal(res.evictedIds.length, 0, `Lv ${level.id}: fresh board should have 0 evictions`);
            assert.equal(model.getPlacedCount(), expectedCount);

            for (const id of res.placedIds) {
                const spec = level.pieces.find(p => p.id === id);
                assert.ok(spec, `Lv ${level.id}: unknown placed id ${id}`);
                assert.equal(model.isPieceAtSolution(spec), true, `Lv ${level.id}: ${id} not at solution`);
                assert.equal(model.getPlaced(id)?.lockedByHint, true, `Lv ${level.id}: ${id} must be lockedByHint`);
            }
            assertValidBoardOccupancy(model, level);
        }
    });

    it('never evicts correctly placed solution pieces', () => {
        const sampleIds = [1, 6, 15, 25, 51, 81, 100];
        for (const id of sampleIds) {
            const level = LEVELS.find(l => l.id === id);
            assert.ok(level, `Missing level ${id}`);
            const model = new GridModel(level, ITEM_CATALOG);
            const preCount = Math.max(1, Math.floor(level.pieces.length / 2));
            const prePlaced = level.pieces.slice(0, preCount);
            for (const p of prePlaced) {
                assert.equal(model.place(p.id, p.itemKey, p.solution.x, p.solution.y, p.solution.rot, false), true);
            }

            const res = model.applySmartHint(level.pieces);
            assert.ok(res.placedIds.length >= 1, `Lv ${id}: should place remaining pieces`);
            for (const p of prePlaced) {
                assert.equal(model.isPieceAtSolution(p), true, `Lv ${id}: evicted/moved solution piece ${p.id}`);
                assert.equal(res.evictedIds.includes(p.id), false, `Lv ${id}: solution piece ${p.id} in evictedIds`);
            }
            assertValidBoardOccupancy(model, level);
        }
    });

    it('evicts only colliding misplaced pieces and keeps placedIds and evictedIds strictly disjoint', () => {
        const lv1 = LEVELS[0];
        const model = new GridModel(lv1, ITEM_CATALOG);

        const solPiece = lv1.pieces[0];
        assert.equal(model.place(solPiece.id, solPiece.itemKey, solPiece.solution.x, solPiece.solution.y, solPiece.solution.rot), true);

        const misplacedIds: string[] = [];
        for (const p of lv1.pieces.slice(1)) {
            let placedWrong = false;
            for (let rot = 0; rot < 4 && !placedWrong; rot++) {
                for (let y = 0; y < lv1.rows && !placedWrong; y++) {
                    for (let x = 0; x < lv1.cols && !placedWrong; x++) {
                        if (x === p.solution.x && y === p.solution.y && rot === ((p.solution.rot % 4) + 4) % 4) {
                            continue;
                        }
                        if (model.place(p.id, p.itemKey, x, y, rot)) {
                            misplacedIds.push(p.id);
                            placedWrong = true;
                        }
                    }
                }
            }
        }
        assert.ok(misplacedIds.length >= 1, 'Expected at least one misplaced piece on Lv 1');

        const res = model.applySmartHint(lv1.pieces);
        assert.ok(res.placedIds.length >= 1);
        assert.equal(model.isPieceAtSolution(solPiece), true);
        assert.equal(res.evictedIds.includes(solPiece.id), false);

        const placedSet = new Set(res.placedIds);
        for (const evId of res.evictedIds) {
            assert.equal(placedSet.has(evId), false, `placedIds and evictedIds must be disjoint (overlap: ${evId})`);
            assert.equal(model.getPlaced(evId), undefined, `Evicted piece ${evId} must not remain on board`);
        }
        for (const pid of res.placedIds) {
            const spec = lv1.pieces.find(p => p.id === pid) as LevelPieceSpec;
            assert.equal(model.isPieceAtSolution(spec), true);
            assert.equal(model.getPlaced(pid)?.lockedByHint, true);
        }
        assertValidBoardOccupancy(model, lv1);

        const model2 = new GridModel(lv1, ITEM_CATALOG);
        for (let i = 0; i < 5; i++) {
            const p = lv1.pieces[i];
            assert.equal(model2.place(p.id, p.itemKey, p.solution.x, p.solution.y, p.solution.rot), true);
        }
        const p5 = lv1.pieces[5];
        const p6 = lv1.pieces[6];
        let collided = false;
        for (let rot = 0; rot < 4 && !collided; rot++) {
            for (let y = 0; y < lv1.rows && !collided; y++) {
                for (let x = 0; x < lv1.cols && !collided; x++) {
                    if (x === p5.solution.x && y === p5.solution.y && rot === ((p5.solution.rot % 4) + 4) % 4) continue;
                    if (model2.place(p5.id, p5.itemKey, x, y, rot)) {
                        collided = true;
                    }
                }
            }
        }
        assert.equal(collided, true);
        const res2 = model2.applySmartHint(lv1.pieces);
        assert.deepEqual(new Set(res2.placedIds), new Set([p5.id, p6.id]));
        assert.equal(res2.evictedIds.includes(p5.id), false, 'Piece evicted and placed in same batch must only be in placedIds');
        assert.equal(model2.isComplete(lv1.pieces.length), true);
    });

    it('finishes <=2 remaining pieces and returns empty placedIds when already complete', () => {
        const level = LEVELS[9];
        const model = new GridModel(level, ITEM_CATALOG);
        for (let i = 0; i < level.pieces.length - 2; i++) {
            const p = level.pieces[i];
            assert.equal(model.place(p.id, p.itemKey, p.solution.x, p.solution.y, p.solution.rot), true);
        }

        const finish2 = model.applySmartHint(level.pieces);
        assert.equal(finish2.placedIds.length, 2);
        assert.equal(model.isComplete(level.pieces.length), true);

        const alreadyDone = model.applySmartHint(level.pieces);
        assert.deepEqual(alreadyDone, { picks: [], placedIds: [], evictedIds: [] });

        model.remove(level.pieces[level.pieces.length - 1].id);
        const finish1 = model.applySmartHint(level.pieces);
        assert.equal(finish1.placedIds.length, 1);
        assert.equal(model.isComplete(level.pieces.length), true);
    });

    it('completes all 100 levels sequentially and under cluttered adversarial boards with zero corruption', () => {
        for (const level of LEVELS) {
            const seqModel = new GridModel(level, ITEM_CATALOG);
            let steps = 0;
            while (!seqModel.isComplete(level.pieces.length)) {
                const res = seqModel.applySmartHint(level.pieces);
                assert.ok(res.placedIds.length >= 1, `Lv ${level.id} stalled`);
                assert.equal(res.evictedIds.length, 0);
                assertValidBoardOccupancy(seqModel, level);
                steps++;
                assert.ok(steps <= level.pieces.length);
            }

            const advModel = new GridModel(level, ITEM_CATALOG);
            const anchor = level.pieces[0];
            assert.equal(
                advModel.place(anchor.id, anchor.itemKey, anchor.solution.x, anchor.solution.y, anchor.solution.rot, false),
                true,
            );
            for (const p of level.pieces.slice(1)) {
                const rots = p.lockedRot ? [p.initialRot] : [0, 1, 2, 3];
                let placedWrong = false;
                for (const rot of rots) {
                    if (placedWrong) break;
                    for (let y = 0; y < level.rows && !placedWrong; y++) {
                        for (let x = 0; x < level.cols && !placedWrong; x++) {
                            const normSolRot = ((p.solution.rot % 4) + 4) % 4;
                            if (x === p.solution.x && y === p.solution.y && ((rot % 4) + 4) % 4 === normSolRot) continue;
                            if (advModel.place(p.id, p.itemKey, x, y, rot, false)) {
                                placedWrong = true;
                            }
                        }
                    }
                }
            }

            let advSteps = 0;
            while (!advModel.isComplete(level.pieces.length)) {
                const res = advModel.applySmartHint(level.pieces);
                assert.ok(res.placedIds.length >= 1, `Lv ${level.id} adversarial stalled`);
                assert.equal(advModel.isPieceAtSolution(anchor), true, `Lv ${level.id} evicted anchor`);
                assert.equal(res.evictedIds.includes(anchor.id), false);
                const placedSet = new Set(res.placedIds);
                for (const evId of res.evictedIds) {
                    assert.equal(placedSet.has(evId), false);
                }
                assertValidBoardOccupancy(advModel, level);
                advSteps++;
                assert.ok(advSteps <= level.pieces.length);
            }
        }
    });
});

describe('T6: I18n 4-Language Parity & Single-Repo Self-Containment', () => {
    it('has non-empty en, ja, ko translations and placeholder parity for every zh key', () => {
        const dict = loadTranslationsDict();
        const langs = ['zh', 'en', 'ja', 'ko'] as const;
        for (const lang of langs) {
            assert.ok(dict[lang] && typeof dict[lang] === 'object', `Missing language map: ${lang}`);
        }

        const zhKeys = Object.keys(dict.zh);
        assert.ok(zhKeys.length > 0, 'Expected non-empty zh dictionary');

        const placeholderRe = /\{[a-zA-Z0-9_]+\}/g;
        for (const key of zhKeys) {
            const zhVal = dict.zh[key];
            assert.equal(typeof zhVal, 'string', `zh.${key} must be a string`);
            assert.ok(zhVal.trim().length > 0, `zh.${key} must be non-empty`);
            const expectedPlaceholders = Array.from(new Set(zhVal.match(placeholderRe) || []));

            for (const lang of ['en', 'ja', 'ko'] as const) {
                const val = dict[lang][key];
                assert.equal(typeof val, 'string', `Missing ${lang}.${key}`);
                assert.ok(val.trim().length > 0, `Empty ${lang}.${key}`);
                for (const ph of expectedPlaceholders) {
                    assert.equal(val.includes(ph), true, `${lang}.${key} missing placeholder ${ph}`);
                }
            }
        }

        for (const lang of ['en', 'ja', 'ko'] as const) {
            for (const key of Object.keys(dict[lang])) {
                assert.ok(Object.prototype.hasOwnProperty.call(dict.zh, key), `Extra key ${lang}.${key} missing from zh`);
            }
        }

        for (let i = 0; i < 4; i++) {
            const rendered = i18nModule.I18n.t('level', { n: 7 });
            assert.equal(rendered.includes('{n}'), false);
            assert.equal(rendered.includes('7'), true);
            i18nModule.I18n.cycleLang();
        }
    });

    it('contains zero external shared-parent references across assets/, tests/, and tools/', () => {
        const projectRoot = resolveProjectRoot();
        const forbidden = ['..', 'shared'].join('/');
        const scanDirs = ['assets', 'tests', 'tools'].map(d => path.join(projectRoot, d));
        const textExts = new Set([
            '.ts', '.tsx', '.js', '.mjs', '.cjs', '.json', '.py', '.sh', '.yml', '.yaml', '.md', '.txt', '.meta', '.scene',
        ]);

        const violations: string[] = [];
        for (const dir of scanDirs) {
            for (const file of collectFilesRecursive(dir)) {
                const ext = path.extname(file).toLowerCase();
                if (!textExts.has(ext)) continue;
                const content = fs.readFileSync(file, 'utf8');
                if (content.includes(forbidden)) {
                    violations.push(path.relative(projectRoot, file));
                }
            }
        }

        assert.deepEqual(violations, [], `Found forbidden shared-parent reference in: ${violations.join(', ')}`);
    });
});

describe('T7: Room-Derived Perks, Workbench Theme Gating, SmartHint Extra Pieces & Effective Time', () => {
    const r1Items = ROOMS[0].items.map(i => i.id);
    const r2Items = ROOMS[1].items.map(i => i.id);
    const r3Items = ROOMS[2].items.map(i => i.id);

    it('derives exact ActivePerks from builtRoomItems across all 3 rooms and computes effective time limits', () => {
        assert.deepEqual(getActivePerksFromRooms([]), {
            startTimeBonusSec: 0,
            comboBonusSec: 0,
            hintTimeBonusSec: 15,
            hintExtraPieces: 0,
            starterAnchorCount: 0,
            bossBonusHint: 0,
        });

        // room_travel 3/6 -> +10s Start Time
        assert.deepEqual(getActivePerksFromRooms(r1Items.slice(0, 3)), {
            startTimeBonusSec: 10,
            comboBonusSec: 0,
            hintTimeBonusSec: 15,
            hintExtraPieces: 0,
            starterAnchorCount: 0,
            bossBonusHint: 0,
        });

        // room_travel 6/6 -> 3x Combo +2s
        assert.deepEqual(getActivePerksFromRooms(r1Items), {
            startTimeBonusSec: 10,
            comboBonusSec: 2,
            hintTimeBonusSec: 15,
            hintExtraPieces: 0,
            starterAnchorCount: 0,
            bossBonusHint: 0,
        });

        // room_bakery 3/6 -> Hint +25s
        assert.deepEqual(getActivePerksFromRooms([...r1Items, ...r2Items.slice(0, 3)]), {
            startTimeBonusSec: 10,
            comboBonusSec: 2,
            hintTimeBonusSec: 25,
            hintExtraPieces: 0,
            starterAnchorCount: 0,
            bossBonusHint: 0,
        });

        // room_bakery 6/6 -> Starter Anchor 1 + Start Time +20s
        assert.deepEqual(getActivePerksFromRooms([...r1Items, ...r2Items]), {
            startTimeBonusSec: 20,
            comboBonusSec: 2,
            hintTimeBonusSec: 25,
            hintExtraPieces: 0,
            starterAnchorCount: 1,
            bossBonusHint: 0,
        });

        // room_vanity 3/6 -> Hint +1pc
        assert.deepEqual(getActivePerksFromRooms([...r1Items, ...r2Items, ...r3Items.slice(0, 3)]), {
            startTimeBonusSec: 20,
            comboBonusSec: 2,
            hintTimeBonusSec: 25,
            hintExtraPieces: 1,
            starterAnchorCount: 1,
            bossBonusHint: 0,
        });

        // room_vanity 6/6 -> Start Time +30s + Boss +1 Hint
        const allBuilt = [...r1Items, ...r2Items, ...r3Items];
        assert.deepEqual(getActivePerksFromRooms(allBuilt), {
            startTimeBonusSec: 30,
            comboBonusSec: 2,
            hintTimeBonusSec: 25,
            hintExtraPieces: 1,
            starterAnchorCount: 1,
            bossBonusHint: 1,
        });

        assert.equal(MAX_COMBO_TIME_BONUS_PER_LEVEL, 20);
        assert.equal(getEffectiveTimeLimit(60, []), 60);
        assert.equal(getEffectiveTimeLimit(60, r1Items.slice(0, 3)), 70);
        assert.equal(getEffectiveTimeLimit(60, [...r1Items, ...r2Items]), 80);
        assert.equal(getEffectiveTimeLimit(60, allBuilt), 90);
        assert.equal(getEffectiveTimeLimit(0, []), 1);
    });

    it('enforces room-completion theme unlock gates in equipTrayTheme and normalizes tampered saves safely', () => {
        assert.deepEqual(TRAY_THEME_REQUIRED_ROOMS, {
            classic: null,
            mint: 'room_travel',
            peach: 'room_bakery',
            lavender: 'room_vanity',
        });

        assert.deepEqual(getUnlockedTrayThemes([]), ['classic']);
        assert.deepEqual(getUnlockedTrayThemes(r1Items.slice(0, 5)), ['classic']);
        assert.deepEqual(getUnlockedTrayThemes(r1Items), ['classic', 'mint']);
        assert.deepEqual(getUnlockedTrayThemes([...r1Items, ...r2Items]), ['classic', 'mint', 'peach']);
        assert.deepEqual(getUnlockedTrayThemes([...r1Items, ...r2Items, ...r3Items]), ['classic', 'mint', 'peach', 'lavender']);

        const defaultState = createDefaultProgressionState();
        for (const lockedTheme of ['mint', 'peach', 'lavender'] as const) {
            const res = equipTrayTheme(defaultState, lockedTheme);
            assert.equal(res.equipped, false);
            assert.equal(res.state, defaultState);
            assert.equal(res.state.equippedTrayTheme, 'classic');
        }
        assert.equal(equipTrayTheme(defaultState, 'gold' as TrayThemeId).equipped, false);

        const r1DoneState = { ...defaultState, builtRoomItems: [...r1Items] };
        const eqMint = equipTrayTheme(r1DoneState, 'mint');
        assert.equal(eqMint.equipped, true);
        assert.equal(eqMint.state.equippedTrayTheme, 'mint');
        assert.equal(equipTrayTheme(eqMint.state, 'mint').state, eqMint.state);
        assert.equal(equipTrayTheme(eqMint.state, 'peach').equipped, false);

        const r2DoneState = { ...defaultState, builtRoomItems: [...r1Items, ...r2Items] };
        const eqPeach = equipTrayTheme(r2DoneState, 'peach');
        assert.equal(eqPeach.equipped, true);
        assert.equal(eqPeach.state.equippedTrayTheme, 'peach');

        const r3DoneState = { ...defaultState, builtRoomItems: [...r1Items, ...r2Items, ...r3Items] };
        const eqLav = equipTrayTheme(r3DoneState, 'lavender');
        assert.equal(eqLav.equipped, true);
        assert.equal(eqLav.state.equippedTrayTheme, 'lavender');

        const tampered = normalizeProgressionState({
            builtRoomItems: [],
            equippedTrayTheme: 'lavender',
        });
        assert.equal(tampered.equippedTrayTheme, 'classic');

        const validPeach = normalizeProgressionState({
            builtRoomItems: [...r1Items, ...r2Items],
            equippedTrayTheme: 'peach',
        });
        assert.equal(validPeach.equippedTrayTheme, 'peach');

        const unknownTheme = normalizeProgressionState({
            builtRoomItems: [...r1Items, ...r2Items, ...r3Items],
            equippedTrayTheme: 'nonexistent',
        });
        assert.equal(unknownTheme.equippedTrayTheme, 'classic');

        const preservedWin = completeLevelSession(eqPeach.state, {
            levelId: 2,
            stars: 3,
            todayStr: '2026-08-01',
        });
        assert.equal(preservedWin.state.equippedTrayTheme, 'peach');

        const legacyShaped = { ...createDefaultProgressionState() } as Record<string, unknown>;
        delete legacyShaped.equippedTrayTheme;
        const legacyWin = completeLevelSession(legacyShaped as unknown as ReturnType<typeof createDefaultProgressionState>, {
            levelId: 1,
            stars: 2,
            todayStr: '2026-08-01',
        });
        assert.equal(legacyWin.state.equippedTrayTheme, 'classic');
    });

    it('places +1 extra piece via GridModel.applySmartHint(pieces, 1) without evicting solution pieces', () => {
        const smallLevels = LEVELS.filter(l => l.pieces.length <= 8 && l.pieces.length >= 3);
        const largeLevels = LEVELS.filter(l => l.pieces.length >= 9);
        assert.ok(smallLevels.length > 0 && largeLevels.length > 0);

        const sampleSmall = [smallLevels[0], smallLevels[Math.floor(smallLevels.length / 2)], smallLevels[smallLevels.length - 1]];
        const sampleLarge = [largeLevels[0], largeLevels[Math.floor(largeLevels.length / 2)], largeLevels[largeLevels.length - 1]];

        for (const level of sampleSmall) {
            const fresh = new GridModel(level, ITEM_CATALOG);
            const res = fresh.applySmartHint(level.pieces, 1);
            assert.equal(res.placedIds.length, 3, `Lv ${level.id} (<=8pc) with extra=1 must place 3`);
            assert.equal(res.evictedIds.length, 0);
            for (const id of res.placedIds) {
                const spec = level.pieces.find(p => p.id === id) as LevelPieceSpec;
                assert.equal(fresh.isPieceAtSolution(spec), true);
                assert.equal(fresh.getPlaced(id)?.lockedByHint, true);
            }
            assertValidBoardOccupancy(fresh, level);
        }

        for (const level of sampleLarge) {
            const fresh = new GridModel(level, ITEM_CATALOG);
            const res = fresh.applySmartHint(level.pieces, 1);
            assert.equal(res.placedIds.length, 4, `Lv ${level.id} (>=9pc) with extra=1 must place 4`);
            assert.equal(res.evictedIds.length, 0);
            for (const id of res.placedIds) {
                const spec = level.pieces.find(p => p.id === id) as LevelPieceSpec;
                assert.equal(fresh.isPieceAtSolution(spec), true);
                assert.equal(fresh.getPlaced(id)?.lockedByHint, true);
            }
            assertValidBoardOccupancy(fresh, level);

            const adv = new GridModel(level, ITEM_CATALOG);
            const anchor = level.pieces[0];
            assert.equal(adv.place(anchor.id, anchor.itemKey, anchor.solution.x, anchor.solution.y, anchor.solution.rot, false), true);
            for (const p of level.pieces.slice(1)) {
                const rots = p.lockedRot ? [p.initialRot] : [0, 1, 2, 3];
                let placedWrong = false;
                for (const rot of rots) {
                    if (placedWrong) break;
                    for (let y = 0; y < level.rows && !placedWrong; y++) {
                        for (let x = 0; x < level.cols && !placedWrong; x++) {
                            const normSolRot = ((p.solution.rot % 4) + 4) % 4;
                            if (x === p.solution.x && y === p.solution.y && ((rot % 4) + 4) % 4 === normSolRot) continue;
                            if (adv.place(p.id, p.itemKey, x, y, rot, false)) {
                                placedWrong = true;
                            }
                        }
                    }
                }
            }
            const advRes = adv.applySmartHint(level.pieces, 1);
            assert.equal(advRes.placedIds.length, Math.min(4, level.pieces.length - 1));
            assert.equal(adv.isPieceAtSolution(anchor), true);
            assert.equal(advRes.evictedIds.includes(anchor.id), false);
            const placedSet = new Set(advRes.placedIds);
            for (const evId of advRes.evictedIds) {
                assert.equal(placedSet.has(evId), false);
            }
            assertValidBoardOccupancy(adv, level);
        }
    });
});

function boxEdges(b: RectBox): { left: number; right: number; bottom: number; top: number } {
    return {
        left: b.x - b.w / 2,
        right: b.x + b.w / 2,
        bottom: b.y - b.h / 2,
        top: b.y + b.h / 2,
    };
}

function assertInsideBounds(
    b: RectBox,
    bounds: { left: number; right: number; bottom: number; top: number },
    label: string,
    eps = 0.01,
): void {
    const e = boxEdges(b);
    assert.ok(e.left >= bounds.left - eps, `${label}: left ${e.left} < ${bounds.left}`);
    assert.ok(e.right <= bounds.right + eps, `${label}: right ${e.right} > ${bounds.right}`);
    assert.ok(e.bottom >= bounds.bottom - eps, `${label}: bottom ${e.bottom} < ${bounds.bottom}`);
    assert.ok(e.top <= bounds.top + eps, `${label}: top ${e.top} > ${bounds.top}`);
}

function assertNoOverlap2D(a: RectBox, b: RectBox, labelA: string, labelB: string, eps = 0.01): void {
    const ea = boxEdges(a);
    const eb = boxEdges(b);
    const separatedX = ea.right <= eb.left + eps || eb.right <= ea.left + eps;
    const separatedY = ea.top <= eb.bottom + eps || eb.top <= ea.bottom + eps;
    assert.ok(
        separatedX || separatedY,
        `Overlap between ${labelA} (${JSON.stringify(a)}) and ${labelB} (${JSON.stringify(b)})`,
    );
}

describe('T8: Responsive LayoutMetrics Geometry Across Mobile & Tablet Viewports', () => {
    const viewports: Array<{ name: string; input: ViewportInput; isPhone: boolean }> = [
        {
            name: '9:16 Standard (750x1334)',
            input: { rootW: 750, rootH: 1334, safeTop: 0, safeBottom: 0, safeLeft: 0, safeRight: 0 },
            isPhone: true,
        },
        {
            name: 'iPhone 12 (750x1623, safeTop=90, safeBottom=65)',
            input: { rootW: 750, rootH: 1623, safeTop: 90, safeBottom: 65, safeLeft: 0, safeRight: 0 },
            isPhone: true,
        },
        {
            name: 'iPad 3:4 (1000.5x1334)',
            input: { rootW: 1000.5, rootH: 1334, safeTop: 0, safeBottom: 0, safeLeft: 0, safeRight: 0 },
            isPhone: false,
        },
        {
            name: 'ShortStress (750x1050)',
            input: { rootW: 750, rootH: 1050, safeTop: 0, safeBottom: 0, safeLeft: 0, safeRight: 0 },
            isPhone: true,
        },
        {
            name: 'CompactModalStress (750x900)',
            input: { rootW: 750, rootH: 900, safeTop: 0, safeBottom: 0, safeLeft: 0, safeRight: 0 },
            isPhone: true,
        },
        {
            name: 'NarrowInset (750x1334, safeLeft=44, safeRight=44)',
            input: { rootW: 750, rootH: 1334, safeTop: 0, safeBottom: 0, safeLeft: 44, safeRight: 44 },
            isPhone: false,
        },
    ];

    it('selects expected design resolution policy for portrait and 3:4 tablet aspect ratios', () => {
        assert.equal(computeResolutionPolicy(750, 1334), 'FIXED_WIDTH');
        assert.equal(computeResolutionPolicy(390, 844), 'FIXED_WIDTH');
        assert.equal(computeResolutionPolicy(1000.5, 1334), 'FIXED_HEIGHT');
    });

    it('places all Home, Gameplay, and Modal elements within safe bounds with separate room and suitcase scenes', () => {
        for (const vp of viewports) {
            const m = LayoutMetrics.compute(vp.input);
            assert.deepEqual(m, computeAppLayout(vp.input));

            const safeBounds = {
                left: m.leftBound,
                right: m.rightBound,
                bottom: m.bottomEdge,
                top: m.topEdge,
            };

            const scaled = (box: RectBox): RectBox => ({
                x: m.centerX + box.x * m.cloud.scale,
                y: (m.topEdge + m.bottomEdge) / 2 + box.y * m.cloud.scale,
                w: box.w * m.cloud.scale, h: box.h * m.cloud.scale,
            });
            for (const page of [m.cloud.home, m.cloud.rooms]) {
                const boxes = Object.entries(page) as [string, RectBox][];
                for (const [i, [key, box]] of boxes.entries()) {
                    assertInsideBounds(scaled(box), safeBounds, vp.name + key);
                    for (const [other, b] of boxes.slice(i + 1)) {
                        // Arrow hit slop extends over the transparent outer margins of the isometric cutout.
                        if (key === 'model' && ['left', 'right'].includes(other)) {
                            assert.ok(Math.abs(b.x) > box.w / 2);
                            continue;
                        }
                        assertNoOverlap2D(scaled(box), scaled(b), key, other);
                    }
                }
            }

            // Gameplay bounds & non-overlap
            const hudRow: Array<[string, RectBox]> = [
                ['levelBtn', m.gameplay.levelBtn],
                ['readout', m.gameplay.readout],
                ['hintBtn', m.gameplay.hintBtn],
                ['pauseBtn', m.gameplay.pauseBtn],
            ];
            for (let i = 0; i < hudRow.length; i++) {
                const [name, box] = hudRow[i];
                assertInsideBounds(box, safeBounds, `${vp.name} gameplay.${name}`);
                assert.equal(box.y, m.gameplay.hudY);
                assertNoOverlap2D(box, m.gameplay.boardBox, name, 'boardBox');
                if (i > 0) {
                    const [prevName, prevBox] = hudRow[i - 1];
                    assertNoOverlap2D(prevBox, box, prevName, name);
                    assert.ok(
                        prevBox.x + prevBox.w / 2 <= box.x - box.w / 2 + 0.01,
                        `${vp.name}: ${prevName} must be strictly left of ${name}`,
                    );
                }
            }

            const boardSafeBounds = {
                left: -vp.input.rootW / 2 + vp.input.safeLeft,
                right: vp.input.rootW / 2 - vp.input.safeRight,
                bottom: m.bottomEdge,
                top: m.topEdge,
            };
            assertInsideBounds(m.gameplay.boardBox, boardSafeBounds, `${vp.name} gameplay.boardBox`);
            for (const [name, box] of [
                ['tipBox', m.gameplay.tipBox],
                ['trayBox', m.gameplay.trayBox],
            ] as const) {
                assertInsideBounds(box, safeBounds, `${vp.name} gameplay.${name}`);
                assertNoOverlap2D(box, m.gameplay.boardBox, name, 'boardBox');
            }
            assertNoOverlap2D(m.gameplay.boardBox, m.gameplay.tipBox, 'boardBox', 'tipBox');
            assertNoOverlap2D(m.gameplay.tipBox, m.gameplay.trayBox, 'tipBox', 'trayBox');

            // Modal fitting & internal geometry (WinOverlay, GrowthOverlay, RoomChestModal)
            const maxModalH = m.usableH - 48;
            assert.ok(m.modal.chestModalH <= maxModalH, `${vp.name}: chestModalH exceeds usableH - 48`);
            assert.ok(m.modal.pauseModalH <= maxModalH);
            assert.ok(m.modal.timeUpModalH <= maxModalH);
            assert.ok(m.modal.settingsModalH <= maxModalH);
            assert.ok(m.modal.privacyModalH <= maxModalH);

            const f = m.finish;
            const halfHeight = m.usableH / (2 * f.scale);
            assert.ok(f.scale <= m.contentW / 686 && f.scale <= m.usableH / 1280);
            assert.ok(m.gameplay.boardSize * f.zoom / 2 <= 345 * f.scale + 0.001);
            assert.ok(f.titleY - 41 >= 345 && f.nextY + 54 <= -345);
            assert.ok(f.extraY + 47 < f.nextY - 54 && f.extraY - 47 >= -halfHeight);
            assert.ok(f.starsY + 66 <= halfHeight && f.cornerY + 49 <= halfHeight);

        }
    });

    it('keeps the room model proportional, navigation tappable and decoration off Home', () => {
        for (const vp of viewports) {
            const { cloud } = LayoutMetrics.compute(vp.input);
            assert.equal('build' in cloud.home, false);
            assert.ok(cloud.home.play.w > cloud.rooms.build.w);
            assert.ok(cloud.home.play.h * cloud.scale >= 70);
            assert.ok(cloud.rooms.close.w * cloud.scale >= 56);
            assert.ok(Math.abs(cloud.rooms.model.w / cloud.rooms.model.h - 900 / 868) < 0.005);
            assert.ok(Math.abs(cloud.home.suitcase.w / cloud.home.suitcase.h - 838 / 825) < 0.005);
            assert.equal(cloud.rooms.left.y, cloud.rooms.right.y);
            assert.equal(cloud.rooms.left.x, -cloud.rooms.right.x);
        }
    });

    it('respects extra top and bottom safe areas without clipping the palette', () => {
        for (const [rootH, safeTop, safeBottom] of [[900, 0, 0], [1100, 130, 80], [1700, 98, 64]]) {
            const m = LayoutMetrics.compute({ rootW: 750, rootH, safeTop, safeBottom, safeLeft: 0, safeRight: 0 });
            const { scale, rooms, home } = m.cloud;
            const mid = (m.bottomEdge + m.topEdge) / 2;
            assert.ok(mid + (rooms.tray.y - rooms.tray.h / 2) * scale >= m.bottomEdge);
            assert.ok(mid + (home.daily.y + home.daily.h / 2) * scale <= m.topEdge);
        }
    });

    it('clamps contentW and boardSize inside safe horizontal bounds on narrow or high-inset viewports', () => {
        const narrowCases: Array<{ name: string; input: ViewportInput }> = [
            {
                name: 'NarrowSplit (480x900)',
                input: { rootW: 480, rootH: 900, safeTop: 0, safeBottom: 0, safeLeft: 0, safeRight: 0 },
            },
            {
                name: 'LargeHorizInset (750x1334, safeLeft=150, safeRight=150)',
                input: { rootW: 750, rootH: 1334, safeTop: 0, safeBottom: 0, safeLeft: 150, safeRight: 150 },
            },
        ];
        for (const vp of narrowCases) {
            const m = LayoutMetrics.compute(vp.input);
            const safeBounds = {
                left: m.leftBound,
                right: m.rightBound,
                bottom: m.bottomEdge,
                top: m.topEdge,
            };
            assert.ok(m.cloud.home.play.w * m.cloud.scale <= m.contentW);
            assertInsideBounds(m.gameplay.trayBox, safeBounds, `${vp.name} gameplay.trayBox`);
            assertInsideBounds(m.gameplay.boardBox, {
                left: -vp.input.rootW / 2 + vp.input.safeLeft,
                right: vp.input.rootW / 2 - vp.input.safeRight,
                bottom: m.bottomEdge,
                top: m.topEdge,
            }, `${vp.name} gameplay.boardBox`);
        }
    });

    it('applies layout centerX consistently to board and tray pieces for asymmetric safe insets', () => {
        const projectRoot = resolveProjectRoot();
        const appSrc = fs.readFileSync(path.join(projectRoot, 'assets/scripts/ClayPackApp.ts'), 'utf8');
        assert.equal(
            /boardLayer\.setPosition\(\s*gp\.boardBox\.x\b/.test(appSrc) || /boardLayer\.setPosition\(\s*this\.layout\.gameplay\.boardBox\.x\b/.test(appSrc),
            true,
            'boardLayer must use gp.boardBox.x rather than hardcoded 0 for asymmetric safe insets',
        );
        assert.equal(
            /gp\.trayBox\.x\s*-\s*trayW\s*\/\s*2|trayCenterX[\s\S]{0,120}gp\.trayBox\.x/.test(appSrc),
            true,
            'Tray piece homeX must align with gp.trayBox.x (centerX) rather than hardcoded 0',
        );
    });
});

describe('T9: Assets, 3-Room UX Rubric, Policy & Integration Verification', () => {
    it('verifies all 21 progressive room stage PNGs/.metas, unique UUIDs, removed legacy rooms_decor/, and UI icons with zero stray .json manifests', () => {
        const projectRoot = resolveProjectRoot();
        const resourcesDir = path.join(projectRoot, 'assets/resources');
        assert.equal(fs.existsSync(resourcesDir), true);

        // Verify zero stray .json manifests in assets/resources/
        const jsonFiles = collectFilesRecursive(resourcesDir).filter(f => f.toLowerCase().endsWith('.json'));
        assert.deepEqual(jsonFiles, [], `Found stray .json manifest(s) in assets/resources/: ${jsonFiles.join(', ')}`);

        // Verify legacy floating sticker directory & meta are completely removed
        assert.equal(fs.existsSync(path.join(resourcesDir, 'textures/rooms_decor')), false, 'Legacy textures/rooms_decor/ must be removed');
        assert.equal(fs.existsSync(path.join(resourcesDir, 'textures/rooms_decor.meta')), false, 'Legacy textures/rooms_decor.meta must be removed');

        // Verify all 21 progressive stage PNGs & .png.meta files (Stage 0..6 x 3 rooms) and unique UUIDs
        const seenUuids = new Set<string>();
        const expectedRoomFiles = new Set<string>();
        for (const room of ROOMS) {
            assert.equal(room.stagePaths.length, 7);
            assert.equal(room.stagePaths[0], room.backdropPath);
            for (let s = 0; s < room.stagePaths.length; s++) {
                const stagePath = room.stagePaths[s];
                const pngPath = path.join(resourcesDir, `${stagePath}.png`);
                const metaPath = `${pngPath}.meta`;
                assert.equal(fs.existsSync(pngPath), true, `Missing stage PNG: ${stagePath}.png`);
                assert.equal(fs.existsSync(metaPath), true, `Missing stage meta: ${stagePath}.png.meta`);
                expectedRoomFiles.add(path.basename(pngPath));
                expectedRoomFiles.add(path.basename(metaPath));

                const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as {
                    uuid?: string;
                    userData?: { type?: string; hasAlpha?: boolean };
                    subMetas?: Record<string, {
                        uuid?: string;
                        importer?: string;
                        userData?: { mipfilter?: string; packable?: boolean; width?: number; height?: number };
                    }>;
                };
                assert.equal(typeof meta.uuid, 'string', `${metaPath} missing uuid`);
                assert.ok((meta.uuid || '').length >= 32, `${metaPath} invalid uuid`);
                assert.equal(meta.userData?.type, 'sprite-frame', `${metaPath} userData.type must be sprite-frame`);
                assert.equal(meta.userData?.hasAlpha, false, `${metaPath} userData.hasAlpha must be false`);

                const texSub = meta.subMetas?.['6c48a'];
                const sfSub = meta.subMetas?.['f9941'];
                assert.ok(texSub, `${metaPath} missing 6c48a texture subMeta`);
                assert.equal(texSub.userData?.mipfilter, 'none', `${metaPath} mipfilter must be none`);
                assert.ok(sfSub, `${metaPath} missing f9941 spriteFrame subMeta`);
                assert.equal(sfSub.importer, 'sprite-frame', `${metaPath} f9941 importer must be sprite-frame`);
                assert.equal(sfSub.userData?.packable, false, `${metaPath} packable must be false`);
                assert.equal(sfSub.userData?.width, 1152, `${metaPath} width must be 1152`);
                assert.equal(sfSub.userData?.height, 864, `${metaPath} height must be 864`);

                for (const u of [meta.uuid!, texSub.uuid || '', sfSub.uuid || '']) {
                    assert.ok(u.length >= 32, `${metaPath} missing subMeta uuid`);
                    assert.equal(seenUuids.has(u), false, `Duplicate UUID ${u} in ${path.basename(metaPath)}`);
                    seenUuids.add(u);
                }
            }
        }
        assert.equal(seenUuids.size, 21 * 3);

        // Verify no unexpected .pac or stray files in textures/rooms/
        const roomsEntries = fs.readdirSync(path.join(resourcesDir, 'textures/rooms')).filter(n => !n.startsWith('.'));
        for (const entry of roomsEntries) {
            assert.equal(expectedRoomFiles.has(entry), true, `Unexpected file in textures/rooms/: ${entry}`);
        }

        // Verify UI AutoAtlas and chest/perk icons
        for (const rel of [
            'textures/ui_icons/icon_chest_closed.png',
            'textures/ui_icons/icon_chest_closed.png.meta',
            'textures/ui_icons/icon_chest_open.png',
            'textures/ui_icons/icon_chest_open.png.meta',
            'textures/ui_icons/icon_perk_bolt.png',
            'textures/ui_icons/icon_perk_bolt.png.meta',
            'textures/ui_icons/ui-icons-atlas.pac',
            'textures/ui_icons/ui-icons-atlas.pac.meta',
        ]) {
            assert.equal(fs.existsSync(path.join(resourcesDir, rel)), true, `Missing asset: ${rel}`);
        }
    });

    it('verifies all 3-room, chest, perk, anchor, and win i18n keys exist across zh/en/ja/ko with placeholder parity', () => {
        const dict = loadTranslationsDict();
        const requiredKeys = [
            'smartHintToast',
            'starterAnchorToast',
            'playFirst',
            'homeLevels',
            'homeRooms',
            'roomRewardAt',
            'roomRewardEarned',
            'growthBtn',
            'growthTitle',
            'growthActiveTitle',
            'growthThemesTitle',
            'growthRoomsTitle',
            'growthNoPerks',
            'growthNextChest',
            'themeEquipped',
            'themeUnlocked',
            'themeLockedByRoom',
            'themeLockedToast',
            'trayTheme_classic',
            'trayTheme_mint',
            'trayTheme_peach',
            'trayTheme_lavender',
            'perkStartTime',
            'perkComboTime',
            'perkHintTime',
            'perkHintExtra',
            'perkStarterAnchor',
            'perkBossBonusHint',
            'room_travel_name',
            'room_bakery_name',
            'room_vanity_name',
            'room_travel_tab',
            'room_bakery_tab',
            'room_vanity_tab',
            'room_travel_milestone_perk',
            'room_travel_milestone_perk_desc',
            'room_travel_perk',
            'room_travel_perk_desc',
            'room_bakery_milestone_perk',
            'room_bakery_milestone_perk_desc',
            'room_bakery_perk',
            'room_bakery_perk_desc',
            'room_vanity_milestone_perk',
            'room_vanity_milestone_perk_desc',
            'room_vanity_perk',
            'room_vanity_perk_desc',
            'roomTabLocked',
            'roomProgressLabel',
            'roomActivePerksLine',
            'roomNextChestLine',
            'roomNoPerksYet',
            'decorateBtn',
            'decorateNeedStars',
            'earnStarsToast',
            'allRoomsCompleteBtn',
            'allRoomsCompleteLine',
            'builtItemToast',
            'winStarsGained',
            'winBestReplay',
            'winMaxStarsReplay',
            'winReadyToDecorate',
            'winStarsMoreForItem',
            'winDecorateBtn',
            'roomStatusActive',
            'roomStatusSwitch',
            'roomStatusDone',
            'roomStatusLocked',
            'roomMilestoneShort',
            'roomCompletionShort',
            'chestMilestoneTitle',
            'chestCompletionTitle',
            'chestHintsReward',
            'chestPerkUnlocked',
            'chestThemeUnlocked',
            'chestRoomUnlocked',
            'chestClaimBtn',
        ];

        for (const room of ROOMS) {
            requiredKeys.push(room.nameKey, room.milestonePerkKey, `${room.milestonePerkKey}_desc`, room.completionPerkKey, `${room.completionPerkKey}_desc`);
            for (const item of room.items) {
                requiredKeys.push(item.nameKey);
            }
        }

        for (const key of requiredKeys) {
            for (const lang of ['zh', 'en', 'ja', 'ko'] as const) {
                const val = dict[lang][key];
                assert.equal(typeof val, 'string', `Missing ${lang}.${key}`);
                assert.ok(val.trim().length > 0, `Empty ${lang}.${key}`);
            }
        }

        for (const lang of ['zh', 'en', 'ja', 'ko'] as const) {
            assert.equal(dict[lang].smartHintToast.includes('{n}'), true, `${lang}.smartHintToast missing {n}`);
            assert.equal(dict[lang].smartHintToast.includes('{sec}'), true, `${lang}.smartHintToast missing {sec}`);
            assert.equal(dict[lang].decorateBtn.includes('{item}'), true, `${lang}.decorateBtn missing {item}`);
            assert.equal(dict[lang].decorateBtn.includes('{cost}'), true, `${lang}.decorateBtn missing {cost}`);
            assert.equal(dict[lang].winStarsGained.includes('{n}'), true, `${lang}.winStarsGained missing {n}`);
            assert.equal(dict[lang].winStarsGained.includes('{built}'), true, `${lang}.winStarsGained missing {built}`);
        }

        for (const themeId of ['classic', 'mint', 'peach', 'lavender'] as const) {
            assert.ok(TRAY_THEME_PALETTES[themeId], `Missing TRAY_THEME_PALETTES.${themeId}`);
        }
        for (const roomId of ['room_travel', 'room_bakery', 'room_vanity'] as const) {
            assert.ok(ROOM_THEME_ACCENTS[roomId], `Missing ROOM_THEME_ACCENTS.${roomId}`);
        }
    });

    it('enforces Rewarded-Video-Only policy with zero IAP, subscription, window.localStorage, or paid ad-removal in scripts', () => {
        const projectRoot = resolveProjectRoot();
        const scriptsDir = path.join(projectRoot, 'assets/scripts');
        const tsFiles = collectFilesRecursive(scriptsDir).filter(f => f.endsWith('.ts'));

        const forbiddenPatterns: Array<{ name: string; re: RegExp }> = [
            { name: 'inAppPurchase', re: /\binAppPurchase\b/i },
            { name: 'removeAds', re: /\bremoveAds\b/i },
            { name: 'storekit', re: /\bstorekit\b/i },
            { name: 'SKPayment', re: /\bSKPayment/ },
            { name: 'launchBillingFlow', re: /\blaunchBillingFlow\b/ },
            { name: 'BillingClient', re: /\bBillingClient\b/ },
            { name: 'purchaseProduct', re: /\bpurchaseProduct\b/i },
            { name: 'iapManager', re: /\biapManager\b/i },
            { name: 'subscription', re: /\bsubscription\b/i },
            { name: 'window.localStorage', re: /\bwindow\.localStorage\b/ },
        ];

        const hits: string[] = [];
        for (const file of tsFiles) {
            const rel = path.relative(projectRoot, file);
            const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
            lines.forEach((line, idx) => {
                for (const pat of forbiddenPatterns) {
                    if (pat.re.test(line)) {
                        hits.push(`${rel}:${idx + 1} (${pat.name})`);
                    }
                }
            });
        }
        assert.deepEqual(hits, [], `Forbidden symbols found: ${hits.join(', ')}`);

        const adServiceSrc = fs.readFileSync(path.join(scriptsDir, 'AdService.ts'), 'utf8');
        assert.equal(adServiceSrc.includes('showRewardedVideo'), true);
        assert.equal(/\bshowInterstitial\b|\bshowBanner\b/.test(adServiceSrc), false);
    });

    it('documents comparable-games research, perks, and 2x RV hint economy in docs/PROGRESSION_DESIGN.md', () => {
        const projectRoot = resolveProjectRoot();
        const docPath = path.join(projectRoot, 'docs/PROGRESSION_DESIGN.md');
        assert.equal(fs.existsSync(docPath), true, 'Missing docs/PROGRESSION_DESIGN.md');
        const doc = fs.readFileSync(docPath, 'utf8');

        assert.equal(/Comparable Games|benchmark/i.test(doc), true);
        assert.equal(doc.includes('+10s') && doc.includes('+20s') && doc.includes('+30s'), true);
        assert.equal(doc.includes('2x'), true);
        assert.equal(/Rewarded Video|RV-Only/i.test(doc), true);
    });

    it('verifies GrowthOverlay.ts, RoomChestModal, UiFactory.ts, and ClayPackApp.ts core UX & rendering invariants', () => {
        const projectRoot = resolveProjectRoot();
        const appSrc = fs.readFileSync(path.join(projectRoot, 'assets/scripts/ClayPackApp.ts'), 'utf8');
        const growthSrc = fs.readFileSync(path.join(projectRoot, 'assets/scripts/GrowthOverlay.ts'), 'utf8');
        const factorySrc = fs.readFileSync(path.join(projectRoot, 'assets/scripts/UiFactory.ts'), 'utf8');

        // 1. GrowthOverlay & RoomChestModal expose all 4 themes and all 3 rooms
        for (const themeId of ['classic', 'mint', 'peach', 'lavender'] as const) {
            assert.equal(growthSrc.includes(`'${themeId}'`), true, `GrowthOverlay missing theme ${themeId}`);
        }
        assert.equal(growthSrc.includes('export class GrowthOverlay'), true);
        assert.equal(growthSrc.includes('export class RoomChestModal'), true);
        assert.equal(growthSrc.includes('ROOMS.map'), true, 'GrowthOverlay must render all ROOMS');

        // 2. UiFactory caches sliced button frames per height, clones frames, and clamps wide-button icon/label separation
        assert.equal(factorySrc.includes('slicedBtnCache'), true, 'UiFactory must cache height-specific sliced button frames');
        assert.equal(factorySrc.includes('rawSf.clone()'), true, 'UiFactory must clone SpriteFrames before mutating 9-slice insets');
        assert.equal(
            (factorySrc.includes('w < 220') || factorySrc.includes('w <= 220')) && factorySrc.includes('lblX: 0'),
            true,
            'UiFactory must handle compact vs wide-button icon/label centering',
        );
        assert.equal(factorySrc.includes('applySpriteSafe'), true);
        assert.equal(factorySrc.includes('Sprite.SizeMode.CUSTOM'), true);
        assert.equal(factorySrc.includes('public preloadSprite('), true, 'UiFactory must expose preloadSprite');
        assert.equal(factorySrc.includes('public releaseSprite('), true, 'UiFactory must expose releaseSprite');
        assert.equal(factorySrc.includes('pendingLoads'), true, 'UiFactory must deduplicate pendingLoads');
        assert.equal(factorySrc.includes('cancelledLoads'), true, 'UiFactory must guard cancelledLoads on release');
        assert.equal(factorySrc.includes('ownedFallbackMap'), true, 'UiFactory must track ImageAsset fallbacks for full release');

        // 3. ClayPackApp preserves anti-farming combo guard, resize relayout, RV service, layout bounds, and progressive stage wiring
        assert.equal(appSrc.includes('rooms_decor'), false, 'ClayPackApp must not reference legacy rooms_decor');
        const cloud = fs.readFileSync(path.join(projectRoot, 'assets/scripts/CloudUI.ts'), 'utf8');
        assert.ok(cloud.includes('this.frames.get(image) !== path'), 'ignore stale frame callbacks');
        assert.ok(growthSrc.includes('items.includes(room.items[j].id)'), 'render stored room items');
        assert.ok(growthSrc.includes('this.building = true'), 'debounce decoration while landing');
        assert.ok(appSrc.includes('this.growthOverlay.land('));
        assert.ok(!growthSrc.includes('Graphics'));
        for (const [dir, names] of [
            ['clouds', ['travel', 'bakery', 'vanity', 'suitcase', 'sky0', 'sky1', 'sky2', 'sky3', 'awake', 'sleep', 'inhale']],
            ['atelier', [...Array.from({length: 18}, (_, i) => 'd' + (i + 1)),
                ...['zh', 'en', 'ja', 'ko'].flatMap(lang => ['home_' + lang, 'room_' + lang]),
                'mint', 'peach', 'lavender', 'classic', 'close', 'left', 'right', 'track', 'saucer']],
        ] as const) {
            for (const name of names) {
                const image = path.join(projectRoot, 'assets/resources/textures', dir, name + '.png');
                assert.ok(fs.existsSync(image + '.meta'), 'missing metadata for ' + name);
                const data = fs.readFileSync(image);
                if (!name.startsWith('sky')) assert.equal(data[25], 6, name + ' must be RGBA');
            }
        }
        assert.equal(/if\s*\(\s*!drag\.wasPlaced\s*\)/.test(appSrc), true, 'Missing !drag.wasPlaced combo anti-farming guard');
        assert.doesNotMatch(appSrc, /StreakChip|PerkChip|🔥/, 'No secondary status row during gameplay');
        assert.match(appSrc, /this.effectiveTimeLimit = getEffectiveTimeLimit/, 'Keep room bonuses in the clock');
        assert.equal(/view\.setResizeCallback\([\s\S]*?this\.relayout\(\)/.test(appSrc), true, 'view.setResizeCallback must invoke this.relayout()');
        assert.equal(/public\s+relayout\s*\(/.test(appSrc), true, 'Missing public relayout() method');
        assert.equal(appSrc.includes('AdService.showRewardedVideo'), true, 'Rewarded video must go through AdService.showRewardedVideo');
        assert.equal(appSrc.includes('dynamicAtlasManager.enabled = false'), true, 'Must disable dynamicAtlasManager at start()');

        // Regression: winDecorateBtn must advance currentLevelIndex and saveProgress() before showHomeScreen()
        const winDecorateMatch = appSrc.match(/private leaveWinForRooms\(\): void \{[\s\S]*?\n    \}/);
        assert.ok(winDecorateMatch, 'Missing path from completed board to home');
        assert.doesNotMatch(appSrc, /winProgPanel|winRankLabel|winThemeHintLabel|winHintRewardLabel|winXpBarFill/);
        const winDecorateBlock = winDecorateMatch[0];
        assert.equal(
            /this\.currentLevelIndex\s*=\s*\(this\.currentLevelIndex\s*\+\s*1\)\s*%\s*LEVELS\.length/.test(winDecorateBlock),
            true,
            'winDecorateBtn must advance currentLevelIndex before returning to Home',
        );
        assert.equal(/this\.saveProgress\(\)/.test(winDecorateBlock), true, 'winDecorateBtn must call saveProgress()');
        assert.equal(/this\.showHomeScreen\(\)/.test(winDecorateBlock), true, 'winDecorateBtn must transition to showHomeScreen()');
        const advIdx = winDecorateBlock.indexOf('this.currentLevelIndex');
        const saveIdx = winDecorateBlock.indexOf('this.saveProgress()');
        const homeIdx = winDecorateBlock.indexOf('this.showHomeScreen()');
        assert.ok(winDecorateBlock.indexOf('this.openGrowthOverlay()') > homeIdx);
        assert.ok(advIdx >= 0 && saveIdx > advIdx && homeIdx > saveIdx, 'winDecorateBtn must advance -> saveProgress -> showHomeScreen');

        // 4. Zero IAP / subscription / paid ad-removal in i18n keys or actionable strings
        const dict = loadTranslationsDict();
        for (const [lang, entries] of Object.entries(dict)) {
            for (const [key, val] of Object.entries(entries)) {
                assert.equal(
                    /\b(iap|inAppPurchase|removeAds|subscribe|subscription|vipPass)\b/i.test(key),
                    false,
                    `Forbidden IAP/subscription i18n key ${lang}.${key}`,
                );
                if (key !== 'privacyBody') {
                    assert.equal(
                        /\b(in-app purchase|remove ads|subscription|vip pass)\b/i.test(val),
                        false,
                        `Forbidden IAP/subscription copy in ${lang}.${key}`,
                    );
                }
            }
        }
    });
});

import { isIntroPack, nearestAngle, packingStars, snapRadius, trayX } from '../assets/scripts/PackingFeel';

describe('Soft landing: timing, movement and tray layout', () => {
    it('gives the first suitcase set unlimited time and keeps later clear rewards distinct', () => {
        assert.deepEqual(LEVELS.filter(l => isIntroPack(l.id)).map(l => l.id), [1, 2, 3, 4, 5]);
        assert.equal(packingStars('intro', 0, 180), 3);
        assert.equal(packingStars('timed', 40, 100), 3);
        assert.equal(packingStars('timed', 15, 100), 2);
        assert.equal(packingStars('timed', 14, 100), 1);
        assert.equal(packingStars('unhurried', 0, 100), 1);
        assert.equal(packingStars('revived', 1, 100), 2);
    });

    it('turns clockwise across zero, limits long snaps and centers partial rows', () => {
        for (let i = 0; i < 12; i++) {
            assert.equal(nearestAngle(-90 * i, (i + 1) % 4), -90 * (i + 1));
        }
        for (const cell of [40, 58, 84, 100, 132]) {
            assert.ok(snapRadius(cell) > Math.SQRT1_2 * cell && snapRadius(cell) <= 1.15 * cell);
        }
        assert.deepEqual([4, 5, 6].map(i => trayX(17, 120, 4, 7, i)), [-103, 17, 137]);
    });

    it('keeps the last good placement after an invalid drop and allows an explicit tray return', () => {
        for (const level of LEVELS) {
            const grid = new GridModel(level, ITEM_CATALOG);
            for (const p of level.pieces) {
                const { x, y, rot } = p.solution;
                assert.ok(grid.place(p.id, p.itemKey, x, y, rot));
                const saved = grid.getPlaced(p.id);
                assert.ok(grid.canPlace(p.id, p.itemKey, x, y, rot));
                assert.equal(grid.place(p.id, p.itemKey, -1, y, rot), false);
                assert.equal(grid.getPlaced(p.id), saved);
            }
            assert.ok(grid.isComplete(level.pieces.length));
            assert.ok(grid.remove(level.pieces[0].id));
            assert.equal(grid.getPlacedCount(), level.pieces.length - 1);
        }
    });
});

describe('Packing tray seams', () => {
    it('keeps a single lip along the outline in all four orientations', () => {
        for (const item of Object.values(ITEM_CATALOG)) {
            for (let turn = 0; turn < 4; ++turn) {
                const cells = rotateCells(item.cells, turn);
                const { w, h } = getCellsBounds(cells);
                const d = trayDistance(cells, w, h);
                for (const { x, y } of cells) {
                    for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
                        const adjacent = cells.some(c => c.x === x + dx && c.y === y + dy);
                        const depth = (inset: number) => d(x + 0.5 + (0.5 - inset) * dx, y + 0.5 + (0.5 - inset) * dy);
                        if (adjacent) {
                            assert.ok(depth(0) > 0.25, item.key + ' has an internal bevel');
                        } else {
                            assert.ok(Math.abs(depth(TRAY_GAP / 2) - TRAY_GAP / 2) < 1e-6, item.key);
                            assert.ok(depth(0) < TRAY_GAP / 2);
                        }
                    }
                }
            }
        }
    });
    it('covers each occupied cell once and keeps the L, T, U and stair cutouts transparent', () => {
        const seen = new Set<string>();
        for (const item of Object.values(ITEM_CATALOG)) {
            const { cells, key, hasBuiltInTray } = item;
            const { w, h } = getCellsBounds(cells);
            const wells = hasBuiltInTray ? trayWells(key, cells) : [];
            const signature = shapeKey(cells, w, h) + JSON.stringify(wells);
            if (seen.has(signature)) continue;
            seen.add(signature);
            const surface = moldTray(cells, w, h);
            const lip = moldTray(cells, w, h, wells);
            for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
                const occupied = cells.some(c => c.x === x && c.y === y);
                const count = wells.filter(a => x >= a.x && x < a.x + a.w && y >= a.y && y < a.y + a.h).length;
                assert.equal(count, occupied && hasBuiltInTray ? 1 : 0, key);
                const index = ((y + 0.5) * surface.height / h * surface.width + (x + 0.5) * surface.width / w) * 4 + 3;
                assert.equal(surface.data[index], occupied ? 255 : 0, key);
                assert.equal(lip.data[index], occupied && !count ? 255 : 0, key);
            }
        }
    });
});
