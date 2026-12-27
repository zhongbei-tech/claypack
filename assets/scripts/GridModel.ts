import { CellOffset, ItemDef, LevelConfig, LevelPieceSpec, PlacedPieceState } from './types';

export interface SmartHintPick {
    spec: LevelPieceSpec;
    evictedIds: string[];
}

export interface SmartHintResult {
    picks: SmartHintPick[];
    placedIds: string[];
    evictedIds: string[];
}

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

    /** Returns true iff piece is currently placed at its exact reference solution (x, y, normalized rot). */
    public isPieceAtSolution(piece: LevelPieceSpec): boolean {
        const cur = this.placed.get(piece.id);
        if (!cur) return false;
        const solRot = ((piece.solution.rot % 4) + 4) % 4;
        return cur.x === piece.solution.x && cur.y === piece.solution.y && cur.rot === solRot;
    }

    /** Pick an unplaced (or non-solution-placed) piece to hint, preferring larger pieces first. */
    public pickHintPiece(pieces: LevelPieceSpec[]): LevelPieceSpec | null {
        const candidates = pieces.filter(p => !this.isPieceAtSolution(p));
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

    /**
     * Impactful multi-piece "Smart Pack" hint:
     * - Places 2 pieces (levels with <= 8 pieces) or 3 pieces (levels with >= 9 pieces),
     *   or all remaining unsolved pieces when <= 2 remain.
     * - Never evicts pieces already placed at their exact solution.
     * - Greedily scores candidates to resolve bottlenecks with minimal evictions.
     * - Marks placed pieces lockedByHint = true and guarantees placedIds & evictedIds are disjoint.
     */
    public applySmartHint(pieces: LevelPieceSpec[], extraPieces = 0): SmartHintResult {
        const unsolved = pieces.filter(p => !this.isPieceAtSolution(p));
        if (unsolved.length === 0) {
            return { picks: [], placedIds: [], evictedIds: [] };
        }

        const baseCount = pieces.length >= 9 ? 3 : 2;
        const extra = Math.max(0, Math.floor(Number.isFinite(extraPieces) ? extraPieces : 0));
        const targetCount = unsolved.length <= 2
            ? unsolved.length
            : Math.min(unsolved.length, baseCount + extra);

        const solutionIds = new Set<string>();
        for (const p of pieces) {
            if (this.isPieceAtSolution(p)) {
                solutionIds.add(p.id);
            }
        }

        const remaining = [...unsolved];
        const picks: SmartHintPick[] = [];
        const placedIds: string[] = [];
        const placedSet = new Set<string>();
        const evictedSet = new Set<string>();

        for (let step = 0; step < targetCount && remaining.length > 0; step++) {
            const occ = this.buildOccupancy();
            let bestIdx = -1;
            let bestScore = -Infinity;
            let bestCollidingIds: Set<string> | null = null;

            for (let i = 0; i < remaining.length; i++) {
                const spec = remaining[i];
                const def = this.catalog[spec.itemKey];
                if (!def) continue;

                const targetCells = rotateCells(def.cells, spec.solution.rot);
                const collidingIds = new Set<string>();
                let hitsSolutionPiece = false;

                for (const c of targetCells) {
                    const tx = spec.solution.x + c.x;
                    const ty = spec.solution.y + c.y;
                    if (tx < 0 || tx >= this.cols || ty < 0 || ty >= this.rows || this.blockedSet.has(`${tx},${ty}`)) {
                        hitsSolutionPiece = true;
                        break;
                    }
                    const occupantId = occ.get(`${tx},${ty}`);
                    if (occupantId && occupantId !== spec.id) {
                        if (solutionIds.has(occupantId)) {
                            hitsSolutionPiece = true;
                            break;
                        }
                        collidingIds.add(occupantId);
                    }
                }

                if (hitsSolutionPiece) continue;

                const evictionCount = collidingIds.size;
                let score = 0;
                if (evictionCount === 0) {
                    score += 100;
                } else {
                    score -= 25 * evictionCount;
                }
                if (spec.lockedRot) {
                    score += 20;
                }
                score += 10 * def.cells.length;
                if (!this.placed.has(spec.id)) {
                    score += 5;
                }

                if (score > bestScore) {
                    bestScore = score;
                    bestIdx = i;
                    bestCollidingIds = collidingIds;
                }
            }

            if (bestIdx < 0 || !bestCollidingIds) break;

            const bestSpec = remaining.splice(bestIdx, 1)[0];
            const pickEvicted = Array.from(bestCollidingIds);
            for (const evId of pickEvicted) {
                this.placed.delete(evId);
                evictedSet.add(evId);
            }

            this.placed.delete(bestSpec.id);
            const ok = this.place(
                bestSpec.id,
                bestSpec.itemKey,
                bestSpec.solution.x,
                bestSpec.solution.y,
                bestSpec.solution.rot,
                true,
            );

            if (ok) {
                solutionIds.add(bestSpec.id);
                placedIds.push(bestSpec.id);
                placedSet.add(bestSpec.id);
                picks.push({ spec: bestSpec, evictedIds: pickEvicted });
            }
        }

        const evictedIds = Array.from(evictedSet).filter(id => !placedSet.has(id));
        return { picks, placedIds, evictedIds };
    }

    /**
     * Starter Anchor Perk:
     * Deterministically pre-places up to `min(floor(anchorCount), pieces.length - 5)` solution pieces
     * at level start (only when `anchorCount > 0` and `pieces.length >= 6`), prioritizing
     * `lockedRot` first, largest `cells.length` second, and lowest piece index as tie-breaker.
     */
    public applyStarterAnchorPerk(pieces: LevelPieceSpec[], anchorCount: number): SmartHintResult {
        if (!Number.isFinite(anchorCount) || anchorCount <= 0 || pieces.length < 6) {
            return { picks: [], placedIds: [], evictedIds: [] };
        }

        const maxAnchors = Math.min(Math.floor(anchorCount), pieces.length - 5);
        if (maxAnchors <= 0) {
            return { picks: [], placedIds: [], evictedIds: [] };
        }

        const indexedCandidates: Array<{ spec: LevelPieceSpec; idx: number; cellCount: number }> = [];
        for (let i = 0; i < pieces.length; i++) {
            const spec = pieces[i];
            if (this.isPieceAtSolution(spec)) continue;
            const def = this.catalog[spec.itemKey];
            if (!def) continue;
            indexedCandidates.push({ spec, idx: i, cellCount: def.cells.length });
        }

        indexedCandidates.sort((a, b) => {
            const lockA = a.spec.lockedRot ? 1 : 0;
            const lockB = b.spec.lockedRot ? 1 : 0;
            if (lockB !== lockA) return lockB - lockA;
            if (b.cellCount !== a.cellCount) return b.cellCount - a.cellCount;
            return a.idx - b.idx;
        });

        const picks: SmartHintPick[] = [];
        const placedIds: string[] = [];

        for (let i = 0; i < indexedCandidates.length && placedIds.length < maxAnchors; i++) {
            const spec = indexedCandidates[i].spec;
            if (!this.canPlace(spec.id, spec.itemKey, spec.solution.x, spec.solution.y, spec.solution.rot)) {
                continue;
            }
            const ok = this.place(
                spec.id,
                spec.itemKey,
                spec.solution.x,
                spec.solution.y,
                spec.solution.rot,
                true,
            );
            if (ok) {
                placedIds.push(spec.id);
                picks.push({ spec, evictedIds: [] });
            }
        }

        return { picks, placedIds, evictedIds: [] };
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
