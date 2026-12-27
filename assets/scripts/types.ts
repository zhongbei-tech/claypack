export interface CellOffset {
    x: number;
    y: number;
}

export type MaterialSfx = 'clay' | 'glass' | 'fabric' | 'wood';

export interface ItemDef {
    key: string;
    spritePath: string;
    /** Base polyomino cells at rotation 0 (origin normalized to top-left 0,0) */
    cells: CellOffset[];
    material: MaterialSfx;
    /** Artwork contains a molded tray. Sample each compartment inside its original border. */
    hasBuiltInTray?: boolean;
}

export interface LevelPieceSpec {
    /** Unique instance id within the level */
    id: string;
    /** Reference key in ITEM_CATALOG */
    itemKey: string;
    /** Initial rotation (0, 1, 2, 3 -> 0°, 90°, 180°, 270°) in the tray */
    initialRot: number;
    /** If true, piece cannot be rotated (must be placed in its fixed orientation) */
    lockedRot?: boolean;
    /** Verified reference solution placement for Hint & solvability check */
    solution: {
        x: number;
        y: number;
        rot: number;
    };
}

export interface FixedObstacleSpec {
    itemKey: string;
    x: number;
    y: number;
    rot: number;
}

export interface LevelConfig {
    id: number;
    theme: string;
    containerSprite: string;
    /** Normalized inner packing rectangle inside the 1:1 container image (0..1) */
    innerRect: {
        x: number;
        y: number;
        w: number;
        h: number;
    };
    cols: number;
    rows: number;
    /** Countdown time limit in seconds */
    timeLimit: number;
    /** Optional blocked cells for irregular containers / fixed decorative items */
    blocked?: CellOffset[];
    /** Decorative unmovable clay items rendered over blocked cells instead of ugly X marks */
    fixedItems?: FixedObstacleSpec[];
    pieces: LevelPieceSpec[];
}

export interface PlacedPieceState {
    id: string;
    itemKey: string;
    x: number;
    y: number;
    rot: number;
    lockedByHint?: boolean;
}

export type RoomId = 'room_travel' | 'room_bakery' | 'room_vanity';

export type TrayThemeId = 'classic' | 'mint' | 'peach' | 'lavender';

export interface RoomDecorSprite {
    /** Resources texture path (without /spriteFrame suffix). */
    path: string;
    /** Normalized X center in 4:3 roomStageBox (-0.5 .. +0.5). */
    rx: number;
    /** Normalized Y center in 4:3 roomStageBox (-0.5 .. +0.5). */
    ry: number;
    /** Normalized width relative to roomStageBox.w. */
    rw: number;
    /** Normalized height relative to roomStageBox.h. */
    rh: number;
    /** Optional rotation in degrees. */
    rot?: number;
}

export interface RoomDiffRect {
    /** Normalized X center in 4:3 roomStageBox (-0.5 .. +0.5). */
    rx: number;
    /** Normalized Y center in 4:3 roomStageBox (-0.5 .. +0.5). */
    ry: number;
    /** Normalized width relative to roomStageBox.w (0..1). */
    rw: number;
    /** Normalized height relative to roomStageBox.h (0..1). */
    rh: number;
}

export interface RoomDecorItem {
    id: string;
    roomId: RoomId;
    nameKey: string;
    starCost: number;
    hintReward: number;
    /** Progressive stage index (1..6) corresponding to RoomDefinition.stagePaths[stageIndex]. */
    stageIndex: number;
    /** Normalized spot center for placeholder badge / build sparkle burst. */
    spotX: number;
    spotY: number;
    /** Calibrated diff bounding box of this item in Stage k vs Stage k-1 (optional, used for diff glow). */
    diffRect?: RoomDiffRect;
    /** @deprecated Legacy sticker overlays removed in favor of progressive stagePaths. */
    sprites?: RoomDecorSprite[];
}

export interface RoomDefinition {
    id: RoomId;
    nameKey: string;
    /** Stage 0 empty base path (without /spriteFrame suffix). */
    backdropPath: string;
    /** Ordered stage paths [Stage 0, Stage 1, ..., Stage 6] (length = ROOM_ITEMS_PER_ROOM + 1 = 7). */
    stagePaths: readonly string[];
    fallbackBgHex: string;
    accentHex: string;
    milestoneChestHints: number;
    milestonePerkKey: string;
    chestHintReward: number;
    completionPerkKey: string;
    unlocksThemeId: 'mint' | 'peach' | 'lavender';
    items: RoomDecorItem[];
}

export interface ActivePerks {
    startTimeBonusSec: number;   // 0 | 10 | 20 | 30
    comboBonusSec: number;       // 0 | 2
    hintTimeBonusSec: number;    // 15 | 25
    hintExtraPieces: number;     // 0 | 1
    starterAnchorCount: number;  // 0 | 1 (applies when level.pieces.length >= 6)
    bossBonusHint: number;       // 0 | 1
}

export interface ChestReward {
    kind: 'milestone' | 'completion';
    roomId: RoomId;
    hintsGranted: number;
    perkKey: string;
    unlockedThemeId?: TrayThemeId;
    unlockedRoomId?: RoomId | null;
}

export interface BuildRoomItemResult {
    built: boolean;
    reason?: 'room_locked' | 'room_complete' | 'insufficient_stars';
    state: ProgressionState;
    item: RoomDecorItem | null;
    roomId: RoomId;
    builtCountInRoom: number;
    milestoneChest: ChestReward | null;
    roomChest: ChestReward | null;
    totalHintsGranted: number;
}

export interface WinRewardSession {
    levelId: number;
    baseHints: number;
    bonusHintsAwarded: number;
    totalHintsAwarded: number;
    multiplierClaimed: boolean;
    adInFlight: boolean;
}

export interface ProgressionState {
    hints: number;                         // 0..999 (INITIAL_HINTS = 2)
    starBalance: number;                   // spendable stars for room decoration (>= 0)
    totalStarsEarned: number;              // cumulative spendable stars earned
    builtRoomItems: string[];              // ordered unique valid RoomDecorItem IDs
    claimedMilestoneChests: RoomId[];      // rooms whose 3/6 milestone chest was claimed
    claimedRoomChests: RoomId[];           // rooms whose 6/6 completion chest was claimed
    activeRoomId: RoomId;                  // selected room on Home ('room_travel' | 'room_bakery' | 'room_vanity')
    equippedTrayTheme: TrayThemeId;        // 'classic' | 'mint' | 'peach' | 'lavender'
    totalClears: number;
    clearedLevelIds: number[];
    bestLevelStars: Record<number, number>; // canonical levelId -> 1..3 (synced with claypack_stars)
    claimedStarMilestones: number[];       // every 15 cumulative earned stars -> +1 Hint
    dailyStreak: number;
    dailyLastClaimDate: string;            // 'YYYY-MM-DD'
    dailyGoalDate: string;                 // 'YYYY-MM-DD'
    dailyClearsToday: number;
    dailyGoalClaimedToday: boolean;
}
