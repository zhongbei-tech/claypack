import fs from 'fs';
import { LEVELS } from '../assets/scripts/LevelData';
import { ITEM_CATALOG } from '../assets/scripts/ItemCatalog';
import { rotateCells, getCellsBounds } from '../assets/scripts/GridModel';

// Export resolved level geometry + compute objective difficulty score for all 100 levels
interface LevelAudit {
    id: number;
    theme: string;
    grid: string;
    playableCells: number;
    pieces: number;
    fixedCount: number;
    lockedCount: number;
    tetroCount: number;
    pentoCount: number;
    timeLimit: number;
    secPerPiece: number;
    searchNodes: number;
    difficultyScore: number;
    tier: string;
}

function measureSearchHardness(lvIdx: number): number {
    const lv = LEVELS[lvIdx];
    const grid = Array.from({ length: lv.rows }, () => Array(lv.cols).fill(0));
    for (const b of lv.blocked || []) grid[b.y][b.x] = 1;

    // Count how many placements/backtracks an exact-cover solver takes to find 2 solutions (measures tightness)
    const pieces = lv.pieces.map(p => ({
        key: p.itemKey,
        locked: !!p.lockedRot,
        fixedRot: p.initialRot,
    }));

    const used = new Array(pieces.length).fill(false);
    let nodes = 0;
    let sols = 0;

    function bt(rem: number): void {
        if (sols >= 3 || nodes >= 15000) return;
        if (rem === 0) {
            sols++;
            return;
        }
        nodes++;
        let tx = -1;
        let ty = -1;
        outer: for (let y = 0; y < lv.rows; y++) {
            for (let x = 0; x < lv.cols; x++) {
                if (grid[y][x] === 0) {
                    tx = x;
                    ty = y;
                    break outer;
                }
            }
        }
        if (tx === -1) return;

        const triedKey = new Set<string>();
        for (let i = 0; i < pieces.length; i++) {
            if (used[i]) continue;
            const p = pieces[i];
            const ksig = `${p.key}:${p.locked ? p.fixedRot : 'free'}`;
            if (triedKey.has(ksig)) continue;
            triedKey.add(ksig);

            const def = ITEM_CATALOG[p.key];
            const rots = p.locked ? [p.fixedRot] : [0, 1, 2, 3];
            const seenRot = new Set<string>();
            for (const rot of rots) {
                const cells = rotateCells(def.cells, rot);
                const sig = cells.map(c => `${c.x},${c.y}`).sort().join('|');
                if (seenRot.has(sig)) continue;
                seenRot.add(sig);

                let anchor = cells[0];
                for (const c of cells) {
                    if (c.y < anchor.y || (c.y === anchor.y && c.x < anchor.x)) anchor = c;
                }
                const gx = tx - anchor.x;
                const gy = ty - anchor.y;
                let ok = true;
                for (const c of cells) {
                    const nx = gx + c.x;
                    const ny = gy + c.y;
                    if (nx < 0 || nx >= lv.cols || ny < 0 || ny >= lv.rows || grid[ny][nx]) {
                        ok = false;
                        break;
                    }
                }
                if (!ok) continue;
                used[i] = true;
                for (const c of cells) grid[gy + c.y][gx + c.x] = 1;
                bt(rem - 1);
                for (const c of cells) grid[gy + c.y][gx + c.x] = 0;
                used[i] = false;
                if (sols >= 3 || nodes >= 15000) return;
            }
        }
    }
    bt(pieces.length);
    return nodes;
}

const audits: LevelAudit[] = [];
const renderPayload: any[] = [];

for (let i = 0; i < LEVELS.length; i++) {
    const lv = LEVELS[i];
    const playableCells = lv.cols * lv.rows - (lv.blocked?.length || 0);
    const lockedCount = lv.pieces.filter(p => p.lockedRot).length;
    const fixedCount = lv.fixedItems?.length || 0;
    let tetroCount = 0;
    let pentoCount = 0;
    for (const p of lv.pieces) {
        const def = ITEM_CATALOG[p.itemKey];
        const isSquare = def.cells.length === 4 && def.cells.every(c => c.x < 2 && c.y < 2);
        if (def.cells.length === 4 && !isSquare) tetroCount++;
        if (def.cells.length >= 5) pentoCount++;
    }
    const secPerPiece = +(lv.timeLimit / lv.pieces.length).toFixed(2);
    const searchNodes = measureSearchHardness(i);

    // Objective 0-100 difficulty score
    const areaScore = Math.min(24, ((playableCells - 18) / 26) * 24);
    const shapeScore = Math.min(26, tetroCount * 2.2 + pentoCount * 5.2);
    const lockScore = Math.min(18, lockedCount * 4.5);
    const obsScore = Math.min(12, fixedCount * 3.5);
    const timeScore = Math.min(12, Math.max(0, (8.5 - secPerPiece) * 3.0));
    const searchScore = Math.min(8, Math.log10(Math.max(10, searchNodes)) * 2.0);
    const score = Math.round(Math.max(10, Math.min(99, areaScore + shapeScore + lockScore + obsScore + timeScore + searchScore)));

    const tier =
        score < 30 ? 'Tutorial' :
        score < 55 ? 'Medium' :
        score < 75 ? 'Hard' :
        score < 88 ? 'Very Hard' : 'Master';

    audits.push({
        id: lv.id,
        theme: lv.theme,
        grid: `${lv.cols}x${lv.rows}`,
        playableCells,
        pieces: lv.pieces.length,
        fixedCount,
        lockedCount,
        tetroCount,
        pentoCount,
        timeLimit: lv.timeLimit,
        secPerPiece,
        searchNodes,
        difficultyScore: score,
        tier,
    });

    renderPayload.push({
        id: lv.id,
        theme: lv.theme,
        containerSprite: lv.containerSprite,
        innerRect: lv.innerRect,
        cols: lv.cols,
        rows: lv.rows,
        fixedItems: (lv.fixedItems || []).map(f => {
            const def = ITEM_CATALOG[f.itemKey];
            return {
                itemKey: f.itemKey,
                spritePath: def.spritePath,
                cells: def.cells,
                baseBounds: getCellsBounds(def.cells),
                hasBuiltInTray: !!def.hasBuiltInTray,
                x: f.x,
                y: f.y,
                rot: f.rot,
            };
        }),
        pieces: lv.pieces.map(p => {
            const def = ITEM_CATALOG[p.itemKey];
            return {
                id: p.id,
                itemKey: p.itemKey,
                spritePath: def.spritePath,
                cells: def.cells,
                baseBounds: getCellsBounds(def.cells),
                hasBuiltInTray: !!def.hasBuiltInTray,
                x: p.solution.x,
                y: p.solution.y,
                rot: p.solution.rot,
            };
        }),
    });
}

fs.writeFileSync('/Users/echo/.gemini/antigravity/brain/c3c79e2f-493e-4118-8a0d-822f1b0c161d/scratch/audit_scores.json', JSON.stringify(audits, null, 2));
fs.writeFileSync('/Users/echo/.gemini/antigravity/brain/c3c79e2f-493e-4118-8a0d-822f1b0c161d/scratch/audit_render_payload.json', JSON.stringify(renderPayload));

// Print concise band summary
const bands = [
    ['Lv 1-3 (Tutorial)', audits.slice(0, 3)],
    ['Lv 4-25 (Tier 1)', audits.slice(3, 25)],
    ['Lv 26-50 (Tier 2)', audits.slice(25, 50)],
    ['Lv 51-80 (Tier 3)', audits.slice(50, 80)],
    ['Lv 81-100 (Master)', audits.slice(80, 100)],
] as const;

for (const [label, arr] of bands) {
    const scores = arr.map(a => a.difficultyScore);
    const avg = (scores.reduce((s, v) => s + v, 0) / scores.length).toFixed(1);
    console.log(`${label.padEnd(20)} | min=${Math.min(...scores)} avg=${avg} max=${Math.max(...scores)}`);
}
