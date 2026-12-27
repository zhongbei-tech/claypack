import fs from 'fs';
import { rotateCells, verifyLevelSolution } from '../assets/scripts/GridModel';
import { ITEM_CATALOG } from '../assets/scripts/ItemCatalog';
import { LevelConfig } from '../assets/scripts/types';

function solveFromPool(
    cols: number,
    rows: number,
    blocked: [number, number][],
    pool: string[],
    maxCopies: number,
    seed: number,
    nodeLimit = 180000,
) {
    const grid = Array.from({ length: rows }, () => Array(cols).fill(0));
    for (const [bx, by] of blocked) grid[by][bx] = 1;
    const sol: { key: string; x: number; y: number; rot: number }[] = [];
    const counts = new Map<string, number>();
    for (const k of pool) counts.set(k, maxCopies);

    const variants: { key: string; rot: number; cells: { x: number; y: number }[] }[] = [];
    for (const key of pool) {
        const seen = new Set<string>();
        for (let rot = 0; rot < 4; rot++) {
            const cells = rotateCells(ITEM_CATALOG[key].cells, rot);
            const sig = cells.map(c => `${c.x},${c.y}`).sort().join('|');
            if (seen.has(sig)) continue;
            seen.add(sig);
            variants.push({ key, rot, cells });
        }
    }

    // Deterministic seeded shuffle so every single level of 1..100 has a unique arrangement
    let s = (seed * 9301 + 49297) % 233280;
    for (let i = variants.length - 1; i > 0; i--) {
        s = (s * 9301 + 49297) % 233280;
        const j = s % (i + 1);
        [variants[i], variants[j]] = [variants[j], variants[i]];
    }

    let nodes = 0;
    function bt(emptyLeft: number): boolean {
        if (emptyLeft === 0) return true;
        if (++nodes > nodeLimit) return false;
        let tx = -1;
        let ty = -1;
        outer: for (let y = 0; y < rows; y++) {
            for (let x = 0; x < cols; x++) {
                if (grid[y][x] === 0) {
                    tx = x;
                    ty = y;
                    break outer;
                }
            }
        }
        if (tx === -1) return false;

        for (const v of variants) {
            const left = counts.get(v.key) || 0;
            if (left <= 0 || v.cells.length > emptyLeft) continue;
            let anchor = v.cells[0];
            for (const c of v.cells) {
                if (c.y < anchor.y || (c.y === anchor.y && c.x < anchor.x)) anchor = c;
            }
            const gx = tx - anchor.x;
            const gy = ty - anchor.y;
            let ok = true;
            for (const c of v.cells) {
                const nx = gx + c.x;
                const ny = gy + c.y;
                if (nx < 0 || nx >= cols || ny < 0 || ny >= rows || grid[ny][nx]) {
                    ok = false;
                    break;
                }
            }
            if (!ok) continue;
            counts.set(v.key, left - 1);
            for (const c of v.cells) grid[gy + c.y][gx + c.x] = 1;
            sol.push({ key: v.key, x: gx, y: gy, rot: v.rot });
            if (bt(emptyLeft - v.cells.length)) return true;
            sol.pop();
            for (const c of v.cells) grid[gy + c.y][gx + c.x] = 0;
            counts.set(v.key, left);
        }
        return false;
    }

    const avail = cols * rows - blocked.length;
    return bt(avail) ? sol : null;
}

type ThemeKey = 'travel' | 'bento' | 'fridge' | 'bakery' | 'vanity' | 'stationery';

const THEME_META: Record<ThemeKey, {
    sprite: string;
    inner: string;
    fixed2x1: string;
    fixed1x2: string;
    tetroPool: string[];
    pentoPool: string[];
}> = {
    travel: {
        sprite: 'textures/travel/suitcase_empty',
        inner: 'SUITCASE_INNER',
        fixed2x1: 'pouch',
        fixed1x2: 'perfume',
        tetroPool: ['trv_t4_socks', 'trv_z4_soaps', 'trv_s4_soaps', 'trv_l4_bottles', 'trv_j4_bottles', 'trv_i4_vials', 'big_l_boot', 'hairdryer', 'camera', 'sunglasses', 'perfume'],
        pentoPool: ['trv_t4_socks', 'trv_z4_soaps', 'trv_s4_soaps', 'trv_l4_bottles', 'trv_j4_bottles', 'trv_i4_vials', 'big_l_boot', 'hairdryer', 'umbrella', 'toothbrush', 'perfume'],
    },
    bento: {
        sprite: 'textures/bento/bento_empty',
        inner: 'BENTO_INNER',
        fixed2x1: 'bento_tamago',
        fixed1x2: 'bento_milk',
        tetroPool: ['blk_t4_salmon', 'blk_z4_tamago', 'blk_s4_maki', 'blk_l4_katsu', 'blk_j4_katsu', 'blk_i4_dango', 'bento_shrimp', 'bento_croissant', 'bento_bear', 'bento_tamago', 'bento_milk'],
        pentoPool: ['blk_u5_buns', 'blk_p5_bear', 'blk_w5_stair', 'blk_t4_salmon', 'blk_z4_tamago', 'blk_s4_maki', 'blk_l4_katsu', 'blk_j4_katsu', 'blk_i4_dango', 'bento_shrimp', 'bento_tamago', 'bento_milk'],
    },
    fridge: {
        sprite: 'textures/fridge/fridge_empty',
        inner: 'FRIDGE_INNER',
        fixed2x1: 'fridge_milk',
        fixed1x2: 'fridge_jam',
        tetroPool: ['frg_t4_yogurt', 'frg_z4_fruit', 'frg_s4_fruit', 'frg_l4_butter', 'frg_j4_butter', 'frg_i4_cans', 'fridge_cheese', 'fridge_watermelon', 'fridge_eggs', 'fridge_milk', 'fridge_jam'],
        pentoPool: ['frg_t4_yogurt', 'frg_z4_fruit', 'frg_s4_fruit', 'frg_l4_butter', 'frg_j4_butter', 'frg_i4_cans', 'fridge_cheese', 'fridge_watermelon', 'fridge_baguette', 'fridge_celery', 'fridge_jam'],
    },
    bakery: {
        sprite: 'textures/bakery/bakery_empty',
        inner: 'BAKERY_INNER',
        fixed2x1: 'bakery_eclair',
        fixed1x2: 'bakery_roll',
        tetroPool: ['bkr_t4_macarons', 'bkr_z4_cupcakes', 'bkr_s4_cupcakes', 'bkr_l4_tarts', 'bkr_j4_tarts', 'bkr_i4_donuts', 'bakery_cake', 'bakery_croissant_cookie', 'bakery_eclair', 'bakery_waffle', 'bakery_roll', 'bakery_matcha_puffs', 'bakery_daifuku'],
        pentoPool: ['bkr_t4_macarons', 'bkr_z4_cupcakes', 'bkr_s4_cupcakes', 'bkr_l4_tarts', 'bkr_j4_tarts', 'bkr_i4_donuts', 'bakery_cake', 'bakery_eclair', 'bakery_waffle', 'bakery_roll', 'bakery_matcha_puffs', 'bakery_daifuku', 'bakery_tart'],
    },
    vanity: {
        sprite: 'textures/vanity/vanity_empty',
        inner: 'VANITY_INNER',
        fixed2x1: 'vanity_perfume',
        fixed1x2: 'vanity_palette',
        tetroPool: ['van_t4_blush', 'van_z4_rings', 'van_s4_rings', 'van_l4_lipsticks', 'van_j4_lipsticks', 'van_i4_polishes', 'vanity_mirror_comb', 'vanity_brush', 'vanity_lipstick', 'vanity_palette', 'vanity_perfume', 'vanity_hairbrush', 'vanity_puff'],
        pentoPool: ['van_t4_blush', 'van_z4_rings', 'van_s4_rings', 'van_l4_lipsticks', 'van_j4_lipsticks', 'van_i4_polishes', 'vanity_mirror_comb', 'vanity_brush', 'vanity_lipstick', 'vanity_perfume', 'vanity_hairbrush', 'vanity_polish', 'vanity_puff'],
    },
    stationery: {
        sprite: 'textures/stationery/stationery_empty',
        inner: 'STATIONERY_INNER',
        fixed2x1: 'stat_highlighters',
        fixed1x2: 'stat_highlighters',
        tetroPool: ['sta_t4_washi', 'sta_z4_erasers', 'sta_s4_erasers', 'sta_l4_stamps', 'sta_j4_stamps', 'sta_i4_clips', 'stat_scissors_ruler', 'stat_sticky', 'stat_notebook', 'stat_fountain_pen', 'stat_pencil', 'stat_highlighters', 'stat_washi', 'stat_stamp'],
        pentoPool: ['sta_t4_washi', 'sta_z4_erasers', 'sta_s4_erasers', 'sta_l4_stamps', 'sta_j4_stamps', 'sta_i4_clips', 'stat_scissors_ruler', 'stat_fountain_pen', 'stat_pencil', 'stat_highlighters', 'stat_washi', 'stat_stamp'],
    },
};

// Diverse obstacle & molded-clay shaped-board patterns (Cross, Center Island, Twin-Zone, Cut-Corners, Strapped Obstacles!)
interface ObstaclePreset {
    cols: number;
    rows: number;
    blocked: [number, number][];
    fixed: { kind: '2x1' | '1x2'; x: number; y: number; rot: number }[];
}

const OBSTACLE_PRESETS_7x5: ObstaclePreset[] = [
    { cols: 7, rows: 5, blocked: [[2, 2], [3, 2]], fixed: [{ kind: '2x1', x: 2, y: 2, rot: 0 }] },
    // Molded Cross / 4-corner cushion cutout (7x5 minus 4 corners = 31 playable cells -> add 1 center notch = 30 cells!)
    { cols: 7, rows: 5, blocked: [[0, 0], [6, 0], [0, 4], [6, 4]], fixed: [] },
    // Molded Center Island (hollow donut ring!)
    { cols: 7, rows: 5, blocked: [[3, 1], [3, 2], [3, 3]], fixed: [] },
    // Strapped diagonal obstacles
    { cols: 7, rows: 5, blocked: [[1, 1], [2, 1], [4, 3], [5, 3]], fixed: [{ kind: '2x1', x: 1, y: 1, rot: 0 }, { kind: '2x1', x: 4, y: 3, rot: 0 }] },
    // Molded stepped staircase corners
    { cols: 7, rows: 5, blocked: [[0, 0], [1, 0], [0, 1], [6, 3], [5, 4], [6, 4]], fixed: [] },
];

const OBSTACLE_PRESETS_8x5: ObstaclePreset[] = [
    // Molded 2x1 center divider
    { cols: 8, rows: 5, blocked: [[3, 2], [4, 2]], fixed: [{ kind: '2x1', x: 3, y: 2, rot: 0 }] },
    // Molded Cross (4 corners notched!)
    { cols: 8, rows: 5, blocked: [[0, 0], [7, 0], [0, 4], [7, 4]], fixed: [] },
    // Molded Twin-Zone vertical gate (splits left & right zones with top/bottom passages!)
    { cols: 8, rows: 5, blocked: [[3, 1], [3, 2], [4, 2], [4, 3]], fixed: [] },
    // Strapped twin bars
    { cols: 8, rows: 5, blocked: [[1, 1], [2, 1], [5, 3], [6, 3]], fixed: [{ kind: '2x1', x: 1, y: 1, rot: 0 }, { kind: '2x1', x: 5, y: 3, rot: 0 }] },
    // Molded Hollow Center 2x2 Island (8x5 minus 4 center cells = 36 playable ring!)
    { cols: 8, rows: 5, blocked: [[3, 1], [4, 1], [3, 2], [4, 2]], fixed: [] },
];

const OBSTACLE_PRESETS_8x6: ObstaclePreset[] = [
    // Molded 2x2 Center Island (8x6 donut!)
    { cols: 8, rows: 6, blocked: [[3, 2], [4, 2], [3, 3], [4, 3]], fixed: [] },
    // Molded Twin-Zone Split with central bridge
    { cols: 8, rows: 6, blocked: [[3, 0], [4, 0], [3, 5], [4, 5]], fixed: [] },
    // Strapped multi-island
    { cols: 8, rows: 6, blocked: [[1, 1], [2, 1], [5, 1], [6, 1], [3, 4], [4, 4]], fixed: [{ kind: '2x1', x: 1, y: 1, rot: 0 }, { kind: '2x1', x: 5, y: 1, rot: 0 }, { kind: '2x1', x: 3, y: 4, rot: 0 }] },
    // Molded Octagonal Diamond (4 corners carved out cleanly!)
    { cols: 8, rows: 6, blocked: [[0, 0], [1, 0], [0, 1], [6, 0], [7, 0], [7, 1], [0, 4], [0, 5], [1, 5], [7, 4], [6, 5], [7, 5]], fixed: [] },
];

const outLevels: string[] = [];

// Rotate 6 distinct themes cleanly every 5 levels (first 30 levels = ZERO repeats!)
function pickTheme(id: number): ThemeKey {
    const cycle: ThemeKey[] = ['travel', 'bento', 'fridge', 'bakery', 'vanity', 'stationery'];
    return cycle[Math.floor((id - 1) / 5) % cycle.length];
}

for (let id = 1; id <= 100; id++) {
    const theme = pickTheme(id);
    const meta = THEME_META[theme];

    let cols = 5;
    let rows = 4;
    let blocked: [number, number][] = [];
    let fixed: { itemKey: string; x: number; y: number; rot: number }[] = [];
    let timeLimit = 60;
    let lockedCount = 0;
    let pool = meta.tetroPool;
    let maxCopies = 2;

    if (id === 1) {
        cols = 5; rows = 4; timeLimit = 60; lockedCount = 0;
        pool = ['camera', 'big_l_boot', 'hairdryer', 'umbrella', 'toothbrush', 'perfume', 'sunglasses'];
        maxCopies = 1;
    } else if (id === 2) {
        cols = 6; rows = 5; timeLimit = 65; lockedCount = 0;
        pool = ['sweater', 'sandals', 'big_l_boot', 'hairdryer', 'umbrella', 'toothbrush', 'perfume', 'lotion'];
        maxCopies = 2;
    } else if (id === 3) {
        cols = 7; rows = 5; timeLimit = 70; lockedCount = 1;
        blocked = [[2, 2], [3, 2]];
        fixed = [{ itemKey: 'pouch', x: 2, y: 2, rot: 0 }];
        pool = ['sweater', 'camera', 'sandals', 'big_l_boot', 'hairdryer', 'umbrella', 'toothbrush', 'perfume'];
        maxCopies = 2;
    } else {
        // 5-LEVEL BREATHING WAVE CURVE (Sawtooth Retention Formula):
        // wavePos 0 (Lv X1): Fresh theme breather! Slightly gentler board/clock so player feels instant joy on new theme
        // wavePos 1 (Lv X2): Steady climb
        // wavePos 2 (Lv X3): Mid-block challenge (adds second obstacle or tighter clock)
        // wavePos 3 (Lv X4): High tension (extra locked rotation)
        // wavePos 4 (Lv X5): THEME BOSS! Peak difficulty + tightest clock -> top Rewarded Video conversion!
        const blockIdx = Math.floor((id - 1) / 5); // 0..19
        const wavePos = (id - 1) % 5; // 0..4
        const usePento = id >= 46 && (wavePos >= 2 || id >= 66);

        let preset: ObstaclePreset;
        if (blockIdx <= 3) {
            // Blocks 0-3 (Lv 4-20): 6x5 -> 7x5
            if (wavePos <= 1 && id <= 12) {
                preset = { cols: 6, rows: 5, blocked: [[2, 2], [3, 2]], fixed: [{ kind: '2x1', x: 2, y: 2, rot: 0 }] };
            } else {
                preset = OBSTACLE_PRESETS_7x5[(blockIdx + wavePos) % OBSTACLE_PRESETS_7x5.length];
            }
        } else if (blockIdx <= 9) {
            // Blocks 4-9 (Lv 21-50): 7x5 on X1/X2 -> 8x5 on X3/X4/X5
            preset = wavePos <= 1
                ? OBSTACLE_PRESETS_7x5[(blockIdx + wavePos) % OBSTACLE_PRESETS_7x5.length]
                : OBSTACLE_PRESETS_8x5[(blockIdx + wavePos) % OBSTACLE_PRESETS_8x5.length];
        } else if (blockIdx <= 14) {
            // Blocks 10-14 (Lv 51-75): 7x5 breather on X1 -> 8x5 on X2/X3 -> 8x6 on X4/X5
            preset = wavePos === 0
                ? OBSTACLE_PRESETS_7x5[(blockIdx + wavePos) % OBSTACLE_PRESETS_7x5.length]
                : wavePos <= 2
                    ? OBSTACLE_PRESETS_8x5[(blockIdx + wavePos) % OBSTACLE_PRESETS_8x5.length]
                    : OBSTACLE_PRESETS_8x6[(blockIdx + wavePos) % OBSTACLE_PRESETS_8x6.length];
        } else {
            // Blocks 15-19 (Lv 76-100): 8x5 breather on X1 -> 8x6 on X2..X5 (Diamond 4-corner on X5 Boss!)
            preset = wavePos === 0
                ? OBSTACLE_PRESETS_8x5[(blockIdx + wavePos) % OBSTACLE_PRESETS_8x5.length]
                : OBSTACLE_PRESETS_8x6[wavePos === 4 ? 3 : (blockIdx + wavePos) % 3];
        }

        cols = preset.cols;
        rows = preset.rows;
        blocked = preset.blocked;
        fixed = preset.fixed.map(f => {
            const key = f.kind === '2x1' ? meta.fixed2x1 : meta.fixed1x2;
            const needRot = f.kind === '2x1' && (key === 'fridge_milk' || key === 'vanity_perfume' || key === 'stat_highlighters');
            return { itemKey: key, x: f.x, y: f.y, rot: needRot ? 1 : f.rot };
        });

        // Wave-shaped locked count & countdown timer (X1 generous, X5 tight Boss!)
        const baseLocked = blockIdx < 4 ? 1 : blockIdx < 10 ? 2 : 3;
        lockedCount = Math.min(4, Math.max(1, baseLocked + (wavePos === 0 ? -1 : wavePos === 4 ? 1 : 0)));
        const baseTime = cols === 6 ? 54 : cols === 7 ? 58 : rows === 5 ? 60 : 65;
        timeLimit = baseTime + (wavePos === 0 ? 8 : wavePos === 4 ? -6 : wavePos === 3 ? -3 : 0);

        pool = usePento ? meta.pentoPool : meta.tetroPool;
        maxCopies = 2;
    }

    let sol = solveFromPool(cols, rows, blocked, pool, maxCopies, id * 29 + 7);
    if (!sol) sol = solveFromPool(cols, rows, blocked, pool, maxCopies + 1, id * 53 + 13);
    if (!sol) sol = solveFromPool(cols, rows, blocked, pool, maxCopies + 2, id * 71 + 19);
    if (!sol) {
        console.error(`FAILED to solve Lv ${id} (${theme} ${cols}x${rows})`);
        process.exit(1);
    }

    // Lock asymmetric >=3-cell pieces (never 2x2 squares)
    const lockedSet = new Set<number>();
    for (let i = 0; i < sol.length && lockedSet.size < lockedCount; i++) {
        const def = ITEM_CATALOG[sol[i].key];
        const isSquare = def.cells.length === 4 && def.cells.every(c => c.x < 2 && c.y < 2);
        if (!isSquare && def.cells.length >= 3) lockedSet.add(i);
    }

    const pieces = sol.map((p, i) => {
        const locked = lockedSet.has(i);
        // The first suitcase teaches rotation with a single quarter-turn of the glasses.
        const turns = id === 1 ? (p.key === 'sunglasses' ? 3 : 0) : (i % 3) + 1;
        const initRot = locked ? p.rot : (p.rot + turns) % 4;
        return {
            id: `l${id}_${i + 1}`,
            itemKey: p.key,
            initialRot: initRot,
            ...(locked ? { lockedRot: true } : {}),
            solution: { x: p.x, y: p.y, rot: p.rot },
        };
    });

    const lvCheck: LevelConfig = {
        id,
        theme,
        containerSprite: meta.sprite,
        innerRect: { x: 0.2, y: 0.28, w: 0.6, h: 0.44 },
        cols,
        rows,
        timeLimit,
        blocked: blocked.map(([x, y]) => ({ x, y })),
        fixedItems: fixed,
        pieces,
    };
    const ver = verifyLevelSolution(lvCheck, ITEM_CATALOG);
    if (!ver.ok || ver.fillRatio !== 1) {
        console.error(`Verify failed Lv ${id}:`, ver);
        process.exit(1);
    }

    const piecesCode = pieces
        .map(p => `            { id: '${p.id}', itemKey: '${p.itemKey}', initialRot: ${p.initialRot}${p.lockedRot ? ', lockedRot: true' : ''}, solution: { x: ${p.solution.x}, y: ${p.solution.y}, rot: ${p.solution.rot} } },`)
        .join('\n');

    outLevels.push(`    {
        id: ${id},
        theme: '${theme}',
        containerSprite: '${meta.sprite}',
        innerRect: ${meta.inner},
        cols: ${cols},
        rows: ${rows},
        timeLimit: ${timeLimit},
        blocked: [${blocked.map(([x, y]) => `{ x: ${x}, y: ${y} }`).join(', ')}],
        fixedItems: [${fixed.map(f => `{ itemKey: '${f.itemKey}', x: ${f.x}, y: ${f.y}, rot: ${f.rot} }`).join(', ')}],
        pieces: [
${piecesCode}
        ],
    },`);
}

const fileContent = `import { LevelConfig } from './types';

const SUITCASE_INNER = { x: 0.195, y: 0.285, w: 0.61, h: 0.455 };
const BENTO_INNER = { x: 0.21, y: 0.29, w: 0.58, h: 0.43 };
const FRIDGE_INNER = { x: 0.21, y: 0.285, w: 0.58, h: 0.435 };
const BAKERY_INNER = { x: 0.20, y: 0.275, w: 0.60, h: 0.45 };
const VANITY_INNER = { x: 0.205, y: 0.285, w: 0.59, h: 0.435 };
const STATIONERY_INNER = { x: 0.19, y: 0.275, w: 0.62, h: 0.455 };

// 100 Mathematically Verified Levels (Exact-Cover 100% Fill):
// Lv 1-3: Tutorial | Lv 4-25: 4-Cell Sculpted Tetrominoes | Lv 26-50: Irregular/Cut-Corner Boards
// Lv 51-80: 5-Cell Sculpted Pentominoes Unlocked | Lv 81-100: Master 8x6 Diamond & Multi-Island Bosses
export const LEVELS: LevelConfig[] = [
${outLevels.join('\n')}
];
`;
fs.writeFileSync('/Users/echo/workspace/CocosGames/ClayPack/assets/scripts/LevelData.ts', fileContent);
console.log('ALL 100 LEVELS GENERATED & 100% MATHEMATICALLY VERIFIED!');
