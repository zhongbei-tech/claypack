import {
    ALL_ROOM_IDS,
    ALL_ROOM_ITEM_IDS,
    ROOM_MILESTONE_ITEM_COUNT,
    getHighestUnlockedRoom,
    getNextBuildableItem,
    getNextRoomId,
    getRoomBuiltCount,
    getRoomById,
    isRoomCompleted,
    isRoomUnlocked,
} from './RoomModel';
import type {
    ActivePerks,
    BuildRoomItemResult,
    ChestReward,
    ProgressionState,
    RoomId,
    TrayThemeId,
    WinRewardSession,
} from './types';

export type {
    ActivePerks,
    BuildRoomItemResult,
    ChestReward,
    ProgressionState,
    RoomId,
    TrayThemeId,
    WinRewardSession,
} from './types';

export const INITIAL_HINTS = 2;
export const MAX_HINTS = 999;
export const DAILY_GOAL_TARGET = 3;
export const STAR_MILESTONE_STEP = 15;
export const DAILY_GOAL_BONUS_HINTS = 1;
export const MAX_COMBO_TIME_BONUS_PER_LEVEL = 20;

const VALID_TRAY_THEMES: readonly TrayThemeId[] = ['classic', 'mint', 'peach', 'lavender'];

export const TRAY_THEME_REQUIRED_ROOMS: Record<TrayThemeId, RoomId | null> = {
    classic: null,
    mint: 'room_travel',
    peach: 'room_bakery',
    lavender: 'room_vanity',
};

export interface CompleteLevelParams {
    levelId: number;
    stars: number;
    todayStr?: string;
}

export interface CompleteLevelOutcome {
    state: ProgressionState;
    isFirstClear: boolean;
    prevBestStars: number;
    newBestStars: number;
    spendableStarsGained: number;
    baseHints: number;
    starMilestoneHints: number;
    newStarMilestones: number[];
    dailyGoalHints: number;
    dailyGoalJustCompleted: boolean;
    totalHintsGranted: number;
    winSession: WinRewardSession;
}

export interface DailyCheckInOutcome {
    claimed: boolean;
    bonusHints: number;
    newStreak: number;
    state: ProgressionState;
}

export interface DoubleHintOutcome {
    granted: number;
    totalForWin: number;
    state: ProgressionState;
}

export interface ConsumeHintOutcome {
    consumed: boolean;
    state: ProgressionState;
}

const MS_PER_DAY = 86400000;
const DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

export function createDefaultProgressionState(): ProgressionState {
    return {
        hints: INITIAL_HINTS,
        starBalance: 0,
        totalStarsEarned: 0,
        builtRoomItems: [],
        claimedMilestoneChests: [],
        claimedRoomChests: [],
        activeRoomId: 'room_travel',
        equippedTrayTheme: 'classic',
        totalClears: 0,
        clearedLevelIds: [],
        bestLevelStars: {},
        claimedStarMilestones: [],
        dailyStreak: 0,
        dailyLastClaimDate: '',
        dailyGoalDate: '',
        dailyClearsToday: 0,
        dailyGoalClaimedToday: false,
    };
}

/**
 * Derives all active in-match gameplay perks purely from built room decor items:
 * - room_travel 3/6 -> +10s Start Time
 * - room_travel 6/6 -> 3x Combo +2s
 * - room_bakery 3/6 -> Smart Hint +25s (else +15s)
 * - room_bakery 6/6 -> 1x Starter Anchor Piece (on >=6pc levels) + +20s Start Time
 * - room_vanity 3/6 -> Smart Hint +1 Extra Piece
 * - room_vanity 6/6 -> +30s Start Time + Boss (Lv%5===0) +1 Bonus Hint
 */
export function getActivePerksFromRooms(builtRoomItems: string[]): ActivePerks {
    const safeItems = Array.isArray(builtRoomItems) ? builtRoomItems : [];
    const travelCount = getRoomBuiltCount('room_travel', safeItems);
    const bakeryCount = getRoomBuiltCount('room_bakery', safeItems);
    const vanityCount = getRoomBuiltCount('room_vanity', safeItems);

    let startTimeBonusSec = 0;
    if (vanityCount >= 6) {
        startTimeBonusSec = 30;
    } else if (bakeryCount >= 6) {
        startTimeBonusSec = 20;
    } else if (travelCount >= 3) {
        startTimeBonusSec = 10;
    }

    const comboBonusSec = travelCount >= 6 ? 2 : 0;
    const hintTimeBonusSec = bakeryCount >= 3 ? 25 : 15;
    const starterAnchorCount = bakeryCount >= 6 ? 1 : 0;
    const hintExtraPieces = vanityCount >= 3 ? 1 : 0;
    const bossBonusHint = vanityCount >= 6 ? 1 : 0;

    return {
        startTimeBonusSec,
        comboBonusSec,
        hintTimeBonusSec,
        hintExtraPieces,
        starterAnchorCount,
        bossBonusHint,
    };
}

/** Returns true iff `themeId` is a valid workbench theme unlocked by completing its required room. */
export function isTrayThemeUnlocked(themeId: TrayThemeId, builtRoomItems: string[]): boolean {
    if (VALID_TRAY_THEMES.indexOf(themeId) === -1) return false;
    const requiredRoom = TRAY_THEME_REQUIRED_ROOMS[themeId];
    if (!requiredRoom) return true;
    return isRoomCompleted(requiredRoom, builtRoomItems);
}

/** Lists all workbench themes unlocked by the current `builtRoomItems`. */
export function getUnlockedTrayThemes(builtRoomItems: string[]): TrayThemeId[] {
    return VALID_TRAY_THEMES.filter((id) => isTrayThemeUnlocked(id, builtRoomItems));
}

/** Computes effective level time limit including room-perk starting prep bonus. */
export function getEffectiveTimeLimit(baseTimeLimit: number, builtRoomItems: string[]): number {
    const safeBase = Number.isFinite(baseTimeLimit) ? Math.floor(baseTimeLimit) : 0;
    return Math.max(1, safeBase + getActivePerksFromRooms(builtRoomItems).startTimeBonusSec);
}

/** Equips a workbench theme if valid and unlocked for `state.builtRoomItems`. */
export function equipTrayTheme(
    state: ProgressionState,
    themeId: TrayThemeId,
): { equipped: boolean; state: ProgressionState } {
    if (!isTrayThemeUnlocked(themeId, state.builtRoomItems)) {
        return { equipped: false, state };
    }
    if (state.equippedTrayTheme === themeId) {
        return { equipped: true, state };
    }
    return {
        equipped: true,
        state: {
            ...state,
            equippedTrayTheme: themeId,
        },
    };
}

/** Switches the active room on Home if `roomId` is valid and unlocked. */
export function setActiveRoom(
    state: ProgressionState,
    roomId: RoomId,
): { switched: boolean; state: ProgressionState } {
    if (!ALL_ROOM_IDS.has(roomId) || !isRoomUnlocked(roomId, state.builtRoomItems)) {
        return { switched: false, state };
    }
    if (state.activeRoomId === roomId) {
        return { switched: true, state };
    }
    return {
        switched: true,
        state: {
            ...state,
            activeRoomId: roomId,
        },
    };
}

/**
 * Purchases and places the next sequential decor item in `roomId`.
 * Validates room unlock, item availability, and `starBalance >= starCost`.
 * Awards 3/6 Milestone Chest and 6/6 Room Completion Chest idempotently.
 */
export function buildNextRoomItem(state: ProgressionState, roomId: RoomId): BuildRoomItemResult {
    const currentCount = getRoomBuiltCount(roomId, state.builtRoomItems);
    if (!ALL_ROOM_IDS.has(roomId) || !isRoomUnlocked(roomId, state.builtRoomItems)) {
        return {
            built: false,
            reason: 'room_locked',
            state,
            item: null,
            roomId,
            builtCountInRoom: currentCount,
            milestoneChest: null,
            roomChest: null,
            totalHintsGranted: 0,
        };
    }

    const nextItem = getNextBuildableItem(roomId, state.builtRoomItems);
    if (!nextItem) {
        return {
            built: false,
            reason: 'room_complete',
            state,
            item: null,
            roomId,
            builtCountInRoom: currentCount,
            milestoneChest: null,
            roomChest: null,
            totalHintsGranted: 0,
        };
    }

    if (state.starBalance < nextItem.starCost) {
        return {
            built: false,
            reason: 'insufficient_stars',
            state,
            item: nextItem,
            roomId,
            builtCountInRoom: currentCount,
            milestoneChest: null,
            roomChest: null,
            totalHintsGranted: 0,
        };
    }

    const nextStarBalance = state.starBalance - nextItem.starCost;
    const nextBuiltItems = [...state.builtRoomItems, nextItem.id];
    const builtCountInRoom = getRoomBuiltCount(roomId, nextBuiltItems);
    const room = getRoomById(roomId);

    let totalHintsGranted = Math.max(0, Math.floor(Number.isFinite(nextItem.hintReward) ? nextItem.hintReward : 0));
    const nextClaimedMilestones = [...state.claimedMilestoneChests];
    const nextClaimedRoomChests = [...state.claimedRoomChests];
    let milestoneChest: ChestReward | null = null;
    let roomChest: ChestReward | null = null;

    if (builtCountInRoom >= ROOM_MILESTONE_ITEM_COUNT && nextClaimedMilestones.indexOf(roomId) === -1) {
        nextClaimedMilestones.push(roomId);
        totalHintsGranted += room.milestoneChestHints;
        milestoneChest = {
            kind: 'milestone',
            roomId,
            hintsGranted: room.milestoneChestHints,
            perkKey: room.milestonePerkKey,
        };
    }

    if (builtCountInRoom >= room.items.length && nextClaimedRoomChests.indexOf(roomId) === -1) {
        nextClaimedRoomChests.push(roomId);
        totalHintsGranted += room.chestHintReward;
        roomChest = {
            kind: 'completion',
            roomId,
            hintsGranted: room.chestHintReward,
            perkKey: room.completionPerkKey,
            unlockedThemeId: room.unlocksThemeId,
            unlockedRoomId: getNextRoomId(roomId),
        };
    }

    const nextHints = Math.min(MAX_HINTS, Math.max(0, state.hints + totalHintsGranted));

    return {
        built: true,
        state: {
            ...state,
            hints: nextHints,
            starBalance: nextStarBalance,
            builtRoomItems: nextBuiltItems,
            claimedMilestoneChests: nextClaimedMilestones,
            claimedRoomChests: nextClaimedRoomChests,
            activeRoomId: roomId,
        },
        item: nextItem,
        roomId,
        builtCountInRoom,
        milestoneChest,
        roomChest,
        totalHintsGranted,
    };
}

/** Formats local calendar date as 'YYYY-MM-DD'. */
export function formatLocalDateStr(date: Date = new Date()): string {
    const y = date.getFullYear();
    const m = date.getMonth() + 1;
    const d = date.getDate();
    const mm = m < 10 ? `0${m}` : `${m}`;
    const dd = d < 10 ? `0${d}` : `${d}`;
    return `${y}-${mm}-${dd}`;
}

/**
 * Parses 'YYYY-MM-DD' into integer UTC days (`Math.floor(Date.UTC(y, m - 1, d) / 86400000)`),
 * immune to DST transitions. Returns null if malformed or invalid calendar date.
 */
export function parseDateDaysUTC(dateStr: string): number | null {
    if (typeof dateStr !== 'string') return null;
    const match = DATE_REGEX.exec(dateStr);
    if (!match) return null;
    const y = parseInt(match[1], 10);
    const m = parseInt(match[2], 10);
    const d = parseInt(match[3], 10);
    if (m < 1 || m > 12 || d < 1 || d > 31) return null;
    const dt = new Date(Date.UTC(y, m - 1, d));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
        return null;
    }
    return Math.floor(dt.getTime() / MS_PER_DAY);
}

/** Returns true iff daily check-in can be claimed on `todayStr` (strictly forward day or never claimed). */
export function canClaimDailyCheckIn(state: ProgressionState, todayStr: string): boolean {
    const todayDays = parseDateDaysUTC(todayStr);
    if (todayDays === null) return false;
    if (!state.dailyLastClaimDate) return true;
    const lastDays = parseDateDaysUTC(state.dailyLastClaimDate);
    if (lastDays === null) return true;
    return todayDays - lastDays > 0;
}

/** Preview of bonus hints (`1` or `2`, or `0` if already claimed / clock rollback) for UI display. */
export function getNextDailyCheckInBonus(state: ProgressionState, todayStr: string): number {
    const todayDays = parseDateDaysUTC(todayStr);
    if (todayDays === null) return 0;
    const lastDays = state.dailyLastClaimDate ? parseDateDaysUTC(state.dailyLastClaimDate) : null;
    if (lastDays !== null && todayDays - lastDays <= 0) return 0;
    const nextStreak = lastDays !== null && (todayDays - lastDays) === 1
        ? Math.max(0, state.dailyStreak) + 1
        : 1;
    return nextStreak >= 3 ? 2 : 1;
}

/**
 * Claims daily check-in reward for `todayStr`.
 * Strict no-op on same-day repeat or clock rollback (`diffDays <= 0`).
 */
export function claimDailyCheckIn(state: ProgressionState, todayStr: string): DailyCheckInOutcome {
    const todayDays = parseDateDaysUTC(todayStr);
    if (todayDays === null) {
        return { claimed: false, bonusHints: 0, newStreak: state.dailyStreak, state };
    }

    const lastDays = state.dailyLastClaimDate ? parseDateDaysUTC(state.dailyLastClaimDate) : null;
    if (lastDays !== null) {
        const diffDays = todayDays - lastDays;
        if (diffDays <= 0) {
            return { claimed: false, bonusHints: 0, newStreak: state.dailyStreak, state };
        }
    }

    const diffDays = lastDays === null ? Infinity : (todayDays - lastDays);
    const nextStreak = diffDays === 1 ? Math.max(0, state.dailyStreak) + 1 : 1;
    const bonusHints = nextStreak >= 3 ? 2 : 1;
    const nextHints = Math.min(MAX_HINTS, Math.max(0, state.hints + bonusHints));

    return {
        claimed: true,
        bonusHints,
        newStreak: nextStreak,
        state: {
            ...state,
            hints: nextHints,
            dailyStreak: nextStreak,
            dailyLastClaimDate: todayStr,
        },
    };
}

/**
 * Forward-only daily goal date sync: resets `dailyClearsToday` and `dailyGoalClaimedToday`
 * only when `dailyGoalDate` is empty or `todayDays > goalDays`. Never resets on clock rollback.
 */
export function syncDailyGoalState(state: ProgressionState, todayStr: string): ProgressionState {
    const todayDays = parseDateDaysUTC(todayStr);
    if (todayDays === null) return state;
    const goalDays = state.dailyGoalDate ? parseDateDaysUTC(state.dailyGoalDate) : null;
    if (goalDays === null || todayDays > goalDays) {
        return {
            ...state,
            dailyGoalDate: todayStr,
            dailyClearsToday: 0,
            dailyGoalClaimedToday: false,
        };
    }
    return state;
}

/**
 * Base hint reward granted immediately upon completing a level:
 * - Normal clear: 1
 * - Boss first clear (isFirstClear && levelId % 5 === 0): 2
 * - Plus bossBonusHint (+1 from Master Studio perk) on EVERY win where levelId % 5 === 0
 */
export function calculateBaseHintReward(levelId: number, isFirstClear: boolean, bossBonusHint = 0): number {
    const safeId = Math.max(1, Math.floor(Number.isFinite(levelId) ? levelId : 1));
    const isBoss = safeId % 5 === 0;
    const base = isFirstClear && isBoss ? 2 : 1;
    const bonus = isBoss && Number.isFinite(bossBonusHint) && bossBonusHint > 0
        ? Math.floor(bossBonusHint)
        : 0;
    return base + bonus;
}

export function createWinRewardSession(levelId: number, baseHints: number): WinRewardSession {
    const safeLevelId = Math.max(1, Math.floor(Number.isFinite(levelId) ? levelId : 1));
    const safeBase = Math.max(0, Math.floor(Number.isFinite(baseHints) ? baseHints : 0));
    return {
        levelId: safeLevelId,
        baseHints: safeBase,
        bonusHintsAwarded: 0,
        totalHintsAwarded: safeBase,
        multiplierClaimed: false,
        adInFlight: false,
    };
}

export function beginDoubleHintAd(session: WinRewardSession): boolean {
    if (session.multiplierClaimed || session.adInFlight) return false;
    session.adInFlight = true;
    return true;
}

export function resolveDoubleHintAd(
    state: ProgressionState,
    session: WinRewardSession,
    rewarded: boolean,
): DoubleHintOutcome {
    session.adInFlight = false;
    if (!rewarded || session.multiplierClaimed) {
        return {
            granted: 0,
            totalForWin: session.totalHintsAwarded,
            state,
        };
    }

    const granted = Math.max(0, Math.floor(session.baseHints));
    session.multiplierClaimed = true;
    session.bonusHintsAwarded = granted;
    session.totalHintsAwarded = session.baseHints + granted;

    const nextHints = Math.min(MAX_HINTS, Math.max(0, state.hints + granted));
    return {
        granted,
        totalForWin: session.totalHintsAwarded,
        state: {
            ...state,
            hints: nextHints,
        },
    };
}

export function consumeHint(state: ProgressionState): ConsumeHintOutcome {
    if (state.hints <= 0) {
        return { consumed: false, state };
    }
    return {
        consumed: true,
        state: {
            ...state,
            hints: Math.min(MAX_HINTS, Math.max(0, state.hints - 1)),
        },
    };
}

export function getTotalStarsFromBest(bestLevelStars: Record<number, number> | null | undefined): number {
    if (!bestLevelStars || typeof bestLevelStars !== 'object') return 0;
    let total = 0;
    for (const val of Object.values(bestLevelStars)) {
        if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
            total += Math.max(1, Math.min(3, Math.floor(val)));
        }
    }
    return total;
}

/**
 * Pure level completion transition:
 * - Anti-farming spendable stars: awards `max(0, newBest - prevBest)` to `starBalance` & `totalStarsEarned`
 * - Updates canonical `bestLevelStars[levelId]`, `clearedLevelIds`, and `totalClears`
 * - Credits `baseHints` (including `bossBonusHint` on every `levelId % 5 === 0` win)
 * - Advances forward-only daily goal & awards +1 Hint once per day at 3 clears
 * - Awards +1 Hint per newly crossed 15-star milestone (from cumulative `totalStarsEarned`)
 * - Initializes `WinRewardSession` for optional 2x Hints RV
 */
export function completeLevelSession(state: ProgressionState, params: CompleteLevelParams): CompleteLevelOutcome {
    const levelId = Math.max(1, Math.floor(Number.isFinite(params.levelId) ? params.levelId : 1));
    const clampedStars = Math.max(1, Math.min(3, Math.floor(Number.isFinite(params.stars) ? params.stars : 1)));
    const todayStr = params.todayStr || formatLocalDateStr();

    const prevBestStars = state.bestLevelStars && typeof state.bestLevelStars[levelId] === 'number'
        ? Math.max(0, Math.min(3, Math.floor(state.bestLevelStars[levelId])))
        : 0;
    const newBestStars = Math.max(prevBestStars, clampedStars);
    const spendableStarsGained = Math.max(0, newBestStars - prevBestStars);

    const nextBestLevelStars: Record<number, number> = { ...(state.bestLevelStars || {}) };
    nextBestLevelStars[levelId] = newBestStars;

    const isFirstClear = state.clearedLevelIds.indexOf(levelId) === -1;
    const clearedLevelIds = isFirstClear
        ? [...state.clearedLevelIds, levelId].sort((a, b) => a - b)
        : [...state.clearedLevelIds];

    const perks = getActivePerksFromRooms(state.builtRoomItems);
    const baseHints = calculateBaseHintReward(levelId, isFirstClear, perks.bossBonusHint);

    // Daily goal (forward-only date sync)
    const syncedGoal = syncDailyGoalState(state, todayStr);
    const dailyGoalDate = syncedGoal.dailyGoalDate;
    const dailyClearsToday = syncedGoal.dailyClearsToday + 1;
    let dailyGoalClaimedToday = syncedGoal.dailyGoalClaimedToday;
    let dailyGoalHints = 0;
    let dailyGoalJustCompleted = false;

    if (!dailyGoalClaimedToday && dailyClearsToday >= DAILY_GOAL_TARGET) {
        dailyGoalClaimedToday = true;
        dailyGoalHints = DAILY_GOAL_BONUS_HINTS;
        dailyGoalJustCompleted = true;
    }

    // Cumulative stars & 15-star milestones
    const prevTotalStars = Math.max(
        getTotalStarsFromBest(state.bestLevelStars),
        Math.max(0, Math.floor(Number.isFinite(state.totalStarsEarned) ? state.totalStarsEarned : 0)),
    );
    const nextTotalStarsEarned = prevTotalStars + spendableStarsGained;
    const nextStarBalance = Math.max(0, Math.floor(Number.isFinite(state.starBalance) ? state.starBalance : 0)) + spendableStarsGained;

    const claimedSet = new Set(state.claimedStarMilestones);
    const newStarMilestones: number[] = [];
    for (let m = STAR_MILESTONE_STEP; m <= nextTotalStarsEarned; m += STAR_MILESTONE_STEP) {
        if (!claimedSet.has(m)) {
            claimedSet.add(m);
            newStarMilestones.push(m);
        }
    }
    const starMilestoneHints = newStarMilestones.length;
    const claimedStarMilestones = Array.from(claimedSet).sort((a, b) => a - b);

    const totalHintsGranted = baseHints + starMilestoneHints + dailyGoalHints;
    const nextHints = Math.min(MAX_HINTS, Math.max(0, state.hints + totalHintsGranted));
    const safeTheme = state.equippedTrayTheme && isTrayThemeUnlocked(state.equippedTrayTheme, state.builtRoomItems)
        ? state.equippedTrayTheme
        : 'classic';

    const nextState: ProgressionState = {
        hints: nextHints,
        starBalance: nextStarBalance,
        totalStarsEarned: nextTotalStarsEarned,
        builtRoomItems: [...state.builtRoomItems],
        claimedMilestoneChests: [...state.claimedMilestoneChests],
        claimedRoomChests: [...state.claimedRoomChests],
        activeRoomId: state.activeRoomId,
        equippedTrayTheme: safeTheme,
        totalClears: state.totalClears + 1,
        clearedLevelIds,
        bestLevelStars: nextBestLevelStars,
        claimedStarMilestones,
        dailyStreak: state.dailyStreak,
        dailyLastClaimDate: state.dailyLastClaimDate,
        dailyGoalDate,
        dailyClearsToday,
        dailyGoalClaimedToday,
    };

    const winSession = createWinRewardSession(levelId, baseHints);

    return {
        state: nextState,
        isFirstClear,
        prevBestStars,
        newBestStars,
        spendableStarsGained,
        baseHints,
        starMilestoneHints,
        newStarMilestones,
        dailyGoalHints,
        dailyGoalJustCompleted,
        totalHintsGranted,
        winSession,
    };
}

function sanitizePositiveIntArray(raw: unknown, step = 1): number[] {
    if (!Array.isArray(raw)) return [];
    const set = new Set<number>();
    for (let i = 0; i < raw.length; i++) {
        const item = raw[i];
        if (typeof item === 'number' && Number.isFinite(item)) {
            const n = Math.floor(item);
            if (n >= step && (step <= 1 || n % step === 0)) {
                set.add(n);
            }
        }
    }
    return Array.from(set).sort((a, b) => a - b);
}

function sanitizeBestLevelStars(raw: unknown): Record<number, number> {
    const clean: Record<number, number> = {};
    if (!raw || typeof raw !== 'object') return clean;
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
        const levelId = Number(k);
        const stars = Number(v);
        if (Number.isInteger(levelId) && levelId >= 1 && Number.isFinite(stars) && stars > 0) {
            clean[levelId] = Math.max(1, Math.min(3, Math.floor(stars)));
        }
    }
    return clean;
}

function sanitizeBuiltRoomItems(raw: unknown): string[] {
    if (!Array.isArray(raw)) return [];
    const seen = new Set<string>();
    const result: string[] = [];
    for (let i = 0; i < raw.length; i++) {
        const item = raw[i];
        if (typeof item === 'string' && ALL_ROOM_ITEM_IDS.has(item) && !seen.has(item)) {
            seen.add(item);
            result.push(item);
        }
    }
    return result;
}

function sanitizeRoomIdArray(raw: unknown): RoomId[] {
    if (!Array.isArray(raw)) return [];
    const seen = new Set<RoomId>();
    const result: RoomId[] = [];
    for (let i = 0; i < raw.length; i++) {
        const entry = raw[i];
        if (typeof entry === 'string' && ALL_ROOM_IDS.has(entry as RoomId) && !seen.has(entry as RoomId)) {
            seen.add(entry as RoomId);
            result.push(entry as RoomId);
        }
    }
    return result;
}

/** Sanitizes and clamps any raw/corrupted progression payload into a valid v2 ProgressionState. */
export function normalizeProgressionState(raw: unknown): ProgressionState {
    if (!raw || typeof raw !== 'object') {
        return createDefaultProgressionState();
    }
    const r = raw as Record<string, unknown>;

    const hints = typeof r.hints === 'number' && Number.isFinite(r.hints)
        ? Math.max(0, Math.min(MAX_HINTS, Math.floor(r.hints)))
        : INITIAL_HINTS;

    const builtRoomItems = sanitizeBuiltRoomItems(r.builtRoomItems);

    const claimedMilestoneChests = sanitizeRoomIdArray(r.claimedMilestoneChests).filter(
        (roomId) => getRoomBuiltCount(roomId, builtRoomItems) >= ROOM_MILESTONE_ITEM_COUNT,
    );
    const claimedRoomChests = sanitizeRoomIdArray(r.claimedRoomChests).filter(
        (roomId) => isRoomCompleted(roomId, builtRoomItems),
    );

    const activeRoomId: RoomId =
        typeof r.activeRoomId === 'string' &&
        ALL_ROOM_IDS.has(r.activeRoomId as RoomId) &&
        isRoomUnlocked(r.activeRoomId as RoomId, builtRoomItems)
            ? (r.activeRoomId as RoomId)
            : getHighestUnlockedRoom(builtRoomItems).id;

    const rawTheme = r.equippedTrayTheme;
    const equippedTrayTheme: TrayThemeId =
        typeof rawTheme === 'string' && isTrayThemeUnlocked(rawTheme as TrayThemeId, builtRoomItems)
            ? (rawTheme as TrayThemeId)
            : 'classic';

    const bestLevelStars = sanitizeBestLevelStars(r.bestLevelStars);
    const clearedSet = new Set<number>(sanitizePositiveIntArray(r.clearedLevelIds, 1));
    for (const key of Object.keys(bestLevelStars)) {
        clearedSet.add(Number(key));
    }
    const clearedLevelIds = Array.from(clearedSet).sort((a, b) => a - b);

    const rawTotalClears = typeof r.totalClears === 'number' && Number.isFinite(r.totalClears)
        ? Math.max(0, Math.floor(r.totalClears))
        : 0;
    const totalClears = Math.max(clearedLevelIds.length, rawTotalClears);

    const starsFromBest = getTotalStarsFromBest(bestLevelStars);
    const rawTotalStarsEarned = typeof r.totalStarsEarned === 'number' && Number.isFinite(r.totalStarsEarned)
        ? Math.max(0, Math.floor(r.totalStarsEarned))
        : 0;
    const totalStarsEarned = Math.max(starsFromBest, rawTotalStarsEarned);

    const starBalance = typeof r.starBalance === 'number' && Number.isFinite(r.starBalance)
        ? Math.max(0, Math.floor(r.starBalance))
        : 0;

    const claimedStarMilestones = sanitizePositiveIntArray(r.claimedStarMilestones, STAR_MILESTONE_STEP);

    const dailyStreak = typeof r.dailyStreak === 'number' && Number.isFinite(r.dailyStreak)
        ? Math.max(0, Math.floor(r.dailyStreak))
        : 0;

    const dailyLastClaimDate = typeof r.dailyLastClaimDate === 'string' && parseDateDaysUTC(r.dailyLastClaimDate) !== null
        ? r.dailyLastClaimDate
        : '';

    const dailyGoalDate = typeof r.dailyGoalDate === 'string' && parseDateDaysUTC(r.dailyGoalDate) !== null
        ? r.dailyGoalDate
        : '';

    const dailyClearsToday = typeof r.dailyClearsToday === 'number' && Number.isFinite(r.dailyClearsToday)
        ? Math.max(0, Math.floor(r.dailyClearsToday))
        : 0;

    const dailyGoalClaimedToday = typeof r.dailyGoalClaimedToday === 'boolean'
        ? r.dailyGoalClaimedToday
        : false;

    return {
        hints,
        starBalance,
        totalStarsEarned,
        builtRoomItems,
        claimedMilestoneChests,
        claimedRoomChests,
        activeRoomId,
        equippedTrayTheme,
        totalClears,
        clearedLevelIds,
        bestLevelStars,
        claimedStarMilestones,
        dailyStreak,
        dailyLastClaimDate,
        dailyGoalDate,
        dailyClearsToday,
        dailyGoalClaimedToday,
    };
}

/**
 * One-time migration from legacy v1.0.9 keys (`claypack_max`, `claypack_stars`) into v2.
 * Populates canonical `bestLevelStars`, sets `starBalance` & `totalStarsEarned` to total earned stars,
 * pre-marks reached 15-star milestones, and grants starter hints.
 */
export function migrateFromLegacy(
    maxUnlockedIndex: number,
    levelStars: Record<number, number> | null | undefined,
): ProgressionState {
    const safeMaxUnlocked = typeof maxUnlockedIndex === 'number' && Number.isFinite(maxUnlockedIndex)
        ? Math.max(0, Math.floor(maxUnlockedIndex))
        : 0;

    const bestLevelStars = sanitizeBestLevelStars(levelStars);
    const clearedLevelIds = Object.keys(bestLevelStars)
        .map((k) => Number(k))
        .sort((a, b) => a - b);
    const totalStars = getTotalStarsFromBest(bestLevelStars);

    if (safeMaxUnlocked === 0 && totalStars === 0) {
        return createDefaultProgressionState();
    }

    const starterHints = Math.max(INITIAL_HINTS, Math.min(5, 2 + Math.floor(safeMaxUnlocked / 10)));
    const claimedStarMilestones: number[] = [];
    for (let m = STAR_MILESTONE_STEP; m <= totalStars; m += STAR_MILESTONE_STEP) {
        claimedStarMilestones.push(m);
    }

    return {
        ...createDefaultProgressionState(),
        hints: starterHints,
        starBalance: totalStars,
        totalStarsEarned: totalStars,
        totalClears: clearedLevelIds.length,
        clearedLevelIds,
        bestLevelStars,
        claimedStarMilestones,
    };
}

/**
 * Migrates a v1 (XP/Rank era) progression payload into v2 3-Room schema:
 * - Preserves `hints`, `clearedLevelIds`, `totalClears`, `claimedStarMilestones`, `dailyStreak`, `dailyGoal*`
 * - Populates `bestLevelStars` from `levelStars` (`claypack_stars`)
 * - Sets `totalStarsEarned` & `starBalance` = sum of `bestLevelStars`
 */
export function migrateFromV1(
    rawV1: unknown,
    levelStars?: Record<number, number> | null,
): ProgressionState {
    const r = rawV1 && typeof rawV1 === 'object' ? (rawV1 as Record<string, unknown>) : {};
    const bestLevelStars = sanitizeBestLevelStars(levelStars);

    // Merge any existing bestLevelStars if present on raw payload
    const existingBest = sanitizeBestLevelStars(r.bestLevelStars);
    for (const [k, v] of Object.entries(existingBest)) {
        const lid = Number(k);
        if (!bestLevelStars[lid] || v > bestLevelStars[lid]) {
            bestLevelStars[lid] = v;
        }
    }

    const totalStars = getTotalStarsFromBest(bestLevelStars);
    const v1Cleared = sanitizePositiveIntArray(r.clearedLevelIds, 1);
    const clearedSet = new Set<number>(v1Cleared);
    for (const k of Object.keys(bestLevelStars)) {
        clearedSet.add(Number(k));
    }
    const clearedLevelIds = Array.from(clearedSet).sort((a, b) => a - b);

    let claimedStarMilestones: number[];
    if (Array.isArray(r.claimedStarMilestones)) {
        claimedStarMilestones = sanitizePositiveIntArray(r.claimedStarMilestones, STAR_MILESTONE_STEP);
    } else {
        claimedStarMilestones = [];
        for (let m = STAR_MILESTONE_STEP; m <= totalStars; m += STAR_MILESTONE_STEP) {
            claimedStarMilestones.push(m);
        }
    }

    return normalizeProgressionState({
        ...r,
        starBalance: typeof r.starBalance === 'number' && Number.isFinite(r.starBalance) && Array.isArray(r.builtRoomItems)
            ? r.starBalance
            : totalStars,
        totalStarsEarned: totalStars,
        builtRoomItems: Array.isArray(r.builtRoomItems) ? r.builtRoomItems : [],
        claimedMilestoneChests: Array.isArray(r.claimedMilestoneChests) ? r.claimedMilestoneChests : [],
        claimedRoomChests: Array.isArray(r.claimedRoomChests) ? r.claimedRoomChests : [],
        clearedLevelIds,
        bestLevelStars,
        claimedStarMilestones,
    });
}
