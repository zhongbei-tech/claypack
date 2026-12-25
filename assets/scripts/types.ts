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
    /** True when the artwork itself already has a sculpted clay mini-tray filling all cells (no programmatic tile backing needed!) */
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
