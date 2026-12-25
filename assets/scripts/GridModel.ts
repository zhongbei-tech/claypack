import { CellOffset, ItemDef, LevelConfig, LevelPieceSpec, PlacedPieceState } from './types';

/** Rotate polyomino cells clockwise by rot * 90 degrees and normalize min(x,y) to (0,0). */
export function rotateCells(cells: CellOffset[], rot: number): CellOffset[] {
    const r = ((rot % 4) + 4) % 4;
    let cur = cells.map(c => ({ x: c.x, y: c.y }));
    for (let i = 0; i < r; i++) {
        // Clockwise in grid coords (x right, y down): (x, y) -> (-y, x)
        cur = cur.map(c => ({ x: -c.y, y: c.x }));
    }
    let minX = Infinity;
    let minY = Infinity;
    for (const c of cur) {
        if (c.x < minX) minX = c.x;
        if (c.y < minY) minY = c.y;
    }
    return cur.map(c => ({ x: c.x - minX, y: c.y - minY }));
}

export function getCellsBounds(cells: CellOffset[]): { w: number; h: number } {
    let maxX = 0;
    let maxY = 0;
    for (const c of cells) {
        if (c.x > maxX) maxX = c.x;
        if (c.y > maxY) maxY = c.y;
    }
    return { w: maxX + 1, h: maxY + 1 };
}

export class GridModel {
    public readonly cols: number;
    public readonly rows: number;
    private readonly blockedSet: Set<string>;
    private readonly placed: Map<string, PlacedPieceState> = new Map();
    private readonly catalog: Record<string, ItemDef>;

    constructor(level: LevelConfig, catalog: Record<string, ItemDef>) {
        this.cols = level.cols;
        this.rows = level.rows;
        this.catalog = catalog;
        this.blockedSet = new Set((level.blocked || []).map(c => `${c.x},${c.y}`));
    }

    public clear(): void {
        this.placed.clear();
    }

    public getPlaced(pieceId: string): PlacedPieceState | undefined {
        return this.placed.get(pieceId);
    }

    public getAllPlaced(): PlacedPieceState[] {
        return Array.from(this.placed.values());
    }

    public getPlacedCount(): number {
        return this.placed.size;
    }

    public isBlocked(x: number, y: number): boolean {
        return this.blockedSet.has(`${x},${y}`);
    }

    /** Returns occupied cell map (cellKey -> pieceId), optionally ignoring one piece (e.g. while dragging). */
    public buildOccupancy(ignorePieceId?: string): Map<string, string> {
        const map = new Map<string, string>();
        for (const p of this.placed.values()) {
            if (p.id === ignorePieceId) continue;
            const def = this.catalog[p.itemKey];
            if (!def) continue;
            const cells = rotateCells(def.cells, p.rot);
            for (const c of cells) {
                map.set(`${p.x + c.x},${p.y + c.y}`, p.id);
            }
        }
        return map;
    }

    public canPlace(pieceId: string, itemKey: string, gridX: number, gridY: number, rot: number): boolean {
        const def = this.catalog[itemKey];
        if (!def) return false;
        const cells = rotateCells(def.cells, rot);
        const occ = this.buildOccupancy(pieceId);

        for (const c of cells) {
            const tx = gridX + c.x;
            const ty = gridY + c.y;
            if (tx < 0 || tx >= this.cols || ty < 0 || ty >= this.rows) return false;
            const key = `${tx},${ty}`;
            if (this.blockedSet.has(key)) return false;
            if (occ.has(key)) return false;
        }
        return true;
    }

    public place(pieceId: string, itemKey: string, gridX: number, gridY: number, rot: number, lockedByHint = false): boolean {
        if (!this.canPlace(pieceId, itemKey, gridX, gridY, rot)) return false;
        this.placed.set(pieceId, {
            id: pieceId,
            itemKey,
            x: gridX,
            y: gridY,
            rot: ((rot % 4) + 4) % 4,
            lockedByHint,
        });
        return true;
    }

    public remove(pieceId: string): boolean {
        return this.placed.delete(pieceId);
    }

    public isComplete(totalPieces: number): boolean {
        return this.placed.size >= totalPieces;
    }

    /** Pick an unplaced (or non-solution-placed) piece to hint, preferring larger pieces first. */
    public pickHintPiece(pieces: LevelPieceSpec[]): LevelPieceSpec | null {
        const candidates = pieces.filter(p => {
            const cur = this.placed.get(p.id);
            if (!cur) return true;
            return !(cur.x === p.solution.x && cur.y === p.solution.y && cur.rot === (((p.solution.rot % 4) + 4) % 4));
        });
        if (candidates.length === 0) return null;
        candidates.sort((a, b) => {
            const ca = this.catalog[a.itemKey]?.cells.length || 0;
            const cb = this.catalog[b.itemKey]?.cells.length || 0;
            return cb - ca;
        });
        return candidates[0];
    }

    /** Force-apply a hint piece into its reference solution slot, evicting any colliding non-locked pieces. */
    public applyHint(piece: LevelPieceSpec): string[] {
        const def = this.catalog[piece.itemKey];
        if (!def) return [];
        const targetCells = new Set(
            rotateCells(def.cells, piece.solution.rot).map(c => `${piece.solution.x + c.x},${piece.solution.y + c.y}`)
        );
        const evicted: string[] = [];
        for (const [otherId, state] of Array.from(this.placed.entries())) {
            if (otherId === piece.id) continue;
            const oDef = this.catalog[state.itemKey];
            if (!oDef) continue;
            const oCells = rotateCells(oDef.cells, state.rot);
            const collides = oCells.some(c => targetCells.has(`${state.x + c.x},${state.y + c.y}`));
            if (collides) {
                this.placed.delete(otherId);
                evicted.push(otherId);
            }
        }
        this.placed.delete(piece.id);
        this.place(piece.id, piece.itemKey, piece.solution.x, piece.solution.y, piece.solution.rot, true);
        return evicted;
    }
}

/** Static mathematical verifier for level definitions. */
export function verifyLevelSolution(level: LevelConfig, catalog: Record<string, ItemDef>): { ok: boolean; error?: string; fillRatio: number } {
    const model = new GridModel(level, catalog);
    let totalItemCells = 0;
    for (const p of level.pieces) {
        const def = catalog[p.itemKey];
        if (!def) return { ok: false, error: `Unknown itemKey: ${p.itemKey}`, fillRatio: 0 };
        totalItemCells += def.cells.length;
        const ok = model.place(p.id, p.itemKey, p.solution.x, p.solution.y, p.solution.rot);
        if (!ok) {
            return { ok: false, error: `Piece ${p.id} (${p.itemKey}) fails solution placement at (${p.solution.x},${p.solution.y}) rot=${p.solution.rot}`, fillRatio: 0 };
        }
    }
    const playableCells = level.cols * level.rows - (level.blocked?.length || 0);
    return { ok: true, fillRatio: totalItemCells / playableCells };
}
