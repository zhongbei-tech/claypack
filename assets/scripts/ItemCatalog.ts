import { ItemDef } from './types';

function rectCells(w: number, h: number) {
    const out: { x: number; y: number }[] = [];
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            out.push({ x, y });
        }
    }
    return out;
}

export const ITEM_CATALOG: Record<string, ItemDef> = {
    sweater: {
        key: 'sweater',
        spritePath: 'textures/travel/sweater',
        cells: rectCells(2, 2),
        material: 'fabric',
    },
    camera: {
        key: 'camera',
        spritePath: 'textures/travel/camera',
        cells: rectCells(2, 2),
        material: 'clay',
    },
    umbrella: {
        key: 'umbrella',
        spritePath: 'textures/travel/umbrella',
        cells: rectCells(1, 3),
        material: 'wood',
    },
    hairdryer: {
        key: 'hairdryer',
        spritePath: 'textures/travel/hairdryer',
        // L-shape: top nozzle (0,0)-(1,0), handle going down (0,1)
        cells: [
            { x: 0, y: 0 },
            { x: 1, y: 0 },
            { x: 0, y: 1 },
        ],
        material: 'clay',
    },
    sunglasses: {
        key: 'sunglasses',
        spritePath: 'textures/travel/sunglasses',
        cells: rectCells(2, 1),
        material: 'clay',
    },
    sandals: {
        key: 'sandals',
        spritePath: 'textures/travel/sandals',
        cells: rectCells(2, 2),
        material: 'fabric',
    },
    pouch: {
        key: 'pouch',
        spritePath: 'textures/travel/pouch',
        cells: rectCells(2, 1),
        material: 'fabric',
    },
    perfume: {
        key: 'perfume',
        spritePath: 'textures/travel/perfume',
        cells: rectCells(1, 2),
        material: 'glass',
    },
    passport: {
        key: 'passport',
        spritePath: 'textures/travel/passport',
        cells: rectCells(1, 1),
        material: 'fabric',
    },
    clock: {
        key: 'clock',
        spritePath: 'textures/travel/clock',
        cells: rectCells(1, 1),
        material: 'clay',
    },
    toothbrush: {
        key: 'toothbrush',
        spritePath: 'textures/travel/toothbrush',
        cells: rectCells(3, 1),
        material: 'clay',
    },
    lotion: {
        key: 'lotion',
        spritePath: 'textures/travel/lotion',
        cells: rectCells(1, 2),
        material: 'glass',
    },
    t_shirt: {
        key: 't_shirt',
        spritePath: 'textures/travel/t_shirt',
        // T-shape (4 cells): top bar (0,0)-(1,0)-(2,0), stem (1,1)
        cells: [
            { x: 0, y: 0 },
            { x: 1, y: 0 },
            { x: 2, y: 0 },
            { x: 1, y: 1 },
        ],
        material: 'fabric',
    },
    z_scarf: {
        key: 'z_scarf',
        spritePath: 'textures/travel/z_scarf',
        // Z-shape (4 cells): (0,0)-(1,0) stepping down to (1,1)-(2,1)
        cells: [
            { x: 0, y: 0 },
            { x: 1, y: 0 },
            { x: 1, y: 1 },
            { x: 2, y: 1 },
        ],
        material: 'fabric',
    },
    big_l_boot: {
        key: 'big_l_boot',
        spritePath: 'textures/travel/big_l_boot',
        // Exact 2x2 L-shape matching 770x781 (0.99:1) artwork!
        cells: [
            { x: 0, y: 0 },
            { x: 0, y: 1 },
            { x: 1, y: 1 },
        ],
        material: 'clay',
    },
    u_pillow: {
        key: 'u_pillow',
        spritePath: 'textures/travel/u_pillow',
        // U-shape (5 cells): opening upward at (1,0)
        cells: [
            { x: 0, y: 0 },
            { x: 2, y: 0 },
            { x: 0, y: 1 },
            { x: 1, y: 1 },
            { x: 2, y: 1 },
        ],
        material: 'fabric',
    },

    // === Theme 2: Miniature Polymer Clay Bento Box ===
    bento_bear: {
        key: 'bento_bear',
        spritePath: 'textures/bento/bento_bear',
        cells: rectCells(2, 2),
        material: 'fabric',
    },
    bento_tamago: {
        key: 'bento_tamago',
        spritePath: 'textures/bento/bento_tamago',
        cells: rectCells(2, 1),
        material: 'clay',
    },
    bento_salmon: {
        key: 'bento_salmon',
        spritePath: 'textures/bento/bento_salmon',
        cells: rectCells(2, 1),
        material: 'clay',
    },
    bento_shrimp: {
        key: 'bento_shrimp',
        spritePath: 'textures/bento/bento_shrimp',
        cells: [{ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }],
        material: 'clay',
    },
    bento_croissant: {
        key: 'bento_croissant',
        spritePath: 'textures/bento/bento_croissant',
        cells: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }],
        material: 'clay',
    },
    bento_dango: {
        key: 'bento_dango',
        spritePath: 'textures/bento/bento_dango',
        cells: rectCells(1, 3),
        material: 'wood',
    },
    bento_chopsticks: {
        key: 'bento_chopsticks',
        spritePath: 'textures/bento/bento_chopsticks',
        cells: rectCells(3, 1),
        material: 'wood',
    },
    bento_milk: {
        key: 'bento_milk',
        spritePath: 'textures/bento/bento_milk',
        cells: rectCells(1, 2),
        material: 'glass',
    },

    // === Theme 3: Miniature Polymer Clay Fridge Restock Bin ===
    fridge_eggs: {
        key: 'fridge_eggs',
        spritePath: 'textures/fridge/fridge_eggs',
        cells: rectCells(2, 2),
        material: 'clay',
    },
    fridge_cheese: {
        key: 'fridge_cheese',
        spritePath: 'textures/fridge/fridge_cheese',
        cells: [{ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }],
        material: 'clay',
    },
    fridge_milk: {
        key: 'fridge_milk',
        spritePath: 'textures/fridge/fridge_milk',
        cells: rectCells(1, 2),
        material: 'clay',
    },
    fridge_soda: {
        key: 'fridge_soda',
        spritePath: 'textures/fridge/fridge_soda',
        cells: rectCells(2, 2),
        material: 'glass',
    },
    fridge_watermelon: {
        key: 'fridge_watermelon',
        spritePath: 'textures/fridge/fridge_watermelon',
        cells: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }],
        material: 'clay',
    },
    fridge_celery: {
        key: 'fridge_celery',
        spritePath: 'textures/fridge/fridge_celery',
        cells: rectCells(1, 2),
        material: 'fabric',
    },
    fridge_baguette: {
        key: 'fridge_baguette',
        spritePath: 'textures/fridge/fridge_baguette',
        cells: rectCells(3, 1),
        material: 'wood',
    },
    fridge_jam: {
        key: 'fridge_jam',
        spritePath: 'textures/fridge/fridge_jam',
        cells: rectCells(1, 2),
        material: 'glass',
    },

    // === TRUE FULL-COVERAGE SCULPTED POLYMER CLAY BENTO TETROMINOES (4-cell) ===
    blk_t4_salmon: {
        key: 'blk_t4_salmon',
        spritePath: 'textures/bento_blocks/t4_salmon',
        cells: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }, { x: 1, y: 1 }],
        material: 'clay',
        hasBuiltInTray: true,
    },
    blk_z4_tamago: {
        key: 'blk_z4_tamago',
        spritePath: 'textures/bento_blocks/z4_tamago',
        cells: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 1 }],
        material: 'clay',
        hasBuiltInTray: true,
    },
    blk_s4_maki: {
        key: 'blk_s4_maki',
        spritePath: 'textures/bento_blocks/s4_maki',
        cells: [{ x: 1, y: 0 }, { x: 2, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }],
        material: 'clay',
        hasBuiltInTray: true,
    },
    blk_l4_katsu: {
        key: 'blk_l4_katsu',
        spritePath: 'textures/bento_blocks/l4_katsu',
        cells: [{ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 0, y: 2 }, { x: 1, y: 2 }],
        material: 'clay',
        hasBuiltInTray: true,
    },
    blk_j4_katsu: {
        key: 'blk_j4_katsu',
        spritePath: 'textures/bento_blocks/j4_katsu',
        cells: [{ x: 1, y: 0 }, { x: 1, y: 1 }, { x: 1, y: 2 }, { x: 0, y: 2 }],
        material: 'clay',
        hasBuiltInTray: true,
    },
    blk_i4_dango: {
        key: 'blk_i4_dango',
        spritePath: 'textures/bento_blocks/i4_dango',
        cells: [{ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 0, y: 2 }, { x: 0, y: 3 }],
        material: 'wood',
        hasBuiltInTray: true,
    },

    // === TRUE FULL-COVERAGE SCULPTED POLYMER CLAY BENTO PENTOMINOES (5-cell, introduced Lv 7+) ===
    blk_u5_buns: {
        key: 'blk_u5_buns',
        spritePath: 'textures/bento_blocks/u5_buns',
        cells: [{ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }, { x: 2, y: 1 }],
        material: 'clay',
        hasBuiltInTray: true,
    },
    blk_p5_bear: {
        key: 'blk_p5_bear',
        spritePath: 'textures/bento_blocks/p5_bear',
        cells: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }, { x: 0, y: 2 }],
        material: 'clay',
        hasBuiltInTray: true,
    },
    blk_w5_stair: {
        key: 'blk_w5_stair',
        spritePath: 'textures/bento_blocks/w5_stair',
        cells: [{ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }, { x: 1, y: 2 }, { x: 2, y: 2 }],
        material: 'clay',
        hasBuiltInTray: true,
    },

    // === TRUE FULL-COVERAGE SCULPTED POLYMER CLAY TRAVEL TETROMINOES (4-cell) ===
    trv_t4_socks: {
        key: 'trv_t4_socks',
        spritePath: 'textures/travel_blocks/t4_socks',
        cells: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }, { x: 1, y: 1 }],
        material: 'fabric',
        hasBuiltInTray: true,
    },
    trv_z4_soaps: {
        key: 'trv_z4_soaps',
        spritePath: 'textures/travel_blocks/z4_soaps',
        cells: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 1 }],
        material: 'clay',
        hasBuiltInTray: true,
    },
    trv_s4_soaps: {
        key: 'trv_s4_soaps',
        spritePath: 'textures/travel_blocks/s4_soaps',
        cells: [{ x: 1, y: 0 }, { x: 2, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }],
        material: 'clay',
        hasBuiltInTray: true,
    },
    trv_l4_bottles: {
        key: 'trv_l4_bottles',
        spritePath: 'textures/travel_blocks/l4_bottles',
        cells: [{ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 0, y: 2 }, { x: 1, y: 2 }],
        material: 'glass',
        hasBuiltInTray: true,
    },
    trv_j4_bottles: {
        key: 'trv_j4_bottles',
        spritePath: 'textures/travel_blocks/j4_bottles',
        cells: [{ x: 1, y: 0 }, { x: 1, y: 1 }, { x: 1, y: 2 }, { x: 0, y: 2 }],
        material: 'glass',
        hasBuiltInTray: true,
    },
    trv_i4_vials: {
        key: 'trv_i4_vials',
        spritePath: 'textures/travel_blocks/i4_vials',
        cells: [{ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 0, y: 2 }, { x: 0, y: 3 }],
        material: 'glass',
        hasBuiltInTray: true,
    },

    // === TRUE FULL-COVERAGE SCULPTED POLYMER CLAY FRIDGE TETROMINOES (4-cell) ===
    frg_t4_yogurt: {
        key: 'frg_t4_yogurt',
        spritePath: 'textures/fridge_blocks/t4_yogurt',
        cells: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }, { x: 1, y: 1 }],
        material: 'clay',
        hasBuiltInTray: true,
    },
    frg_z4_fruit: {
        key: 'frg_z4_fruit',
        spritePath: 'textures/fridge_blocks/z4_fruit',
        cells: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 1 }],
        material: 'glass',
        hasBuiltInTray: true,
    },
    frg_s4_fruit: {
        key: 'frg_s4_fruit',
        spritePath: 'textures/fridge_blocks/s4_fruit',
        cells: [{ x: 1, y: 0 }, { x: 2, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }],
        material: 'glass',
        hasBuiltInTray: true,
    },
    frg_l4_butter: {
        key: 'frg_l4_butter',
        spritePath: 'textures/fridge_blocks/l4_butter',
        cells: [{ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 0, y: 2 }, { x: 1, y: 2 }],
        material: 'clay',
        hasBuiltInTray: true,
    },
    frg_j4_butter: {
        key: 'frg_j4_butter',
        spritePath: 'textures/fridge_blocks/j4_butter',
        cells: [{ x: 1, y: 0 }, { x: 1, y: 1 }, { x: 1, y: 2 }, { x: 0, y: 2 }],
        material: 'clay',
        hasBuiltInTray: true,
    },
    frg_i4_cans: {
        key: 'frg_i4_cans',
        spritePath: 'textures/fridge_blocks/i4_cans',
        cells: [{ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 0, y: 2 }, { x: 0, y: 3 }],
        material: 'glass',
        hasBuiltInTray: true,
    },

    // === THEME 4: BAKERY (马卡龙甜品礼盒) ===
    bakery_cake: { key: 'bakery_cake', spritePath: 'textures/bakery/bakery_cake', cells: rectCells(2, 2), material: 'clay' },
    bakery_croissant_cookie: { key: 'bakery_croissant_cookie', spritePath: 'textures/bakery/bakery_croissant_cookie', cells: rectCells(2, 2), material: 'clay' },
    bakery_eclair: { key: 'bakery_eclair', spritePath: 'textures/bakery/bakery_eclair', cells: rectCells(2, 1), material: 'clay' },
    bakery_waffle: { key: 'bakery_waffle', spritePath: 'textures/bakery/bakery_waffle', cells: rectCells(2, 1), material: 'clay' },
    bakery_roll: { key: 'bakery_roll', spritePath: 'textures/bakery/bakery_roll', cells: rectCells(1, 2), material: 'clay' },
    bakery_matcha_puffs: { key: 'bakery_matcha_puffs', spritePath: 'textures/bakery/bakery_matcha_puffs', cells: rectCells(1, 2), material: 'clay' },
    bakery_daifuku: { key: 'bakery_daifuku', spritePath: 'textures/bakery/bakery_daifuku', cells: rectCells(1, 1), material: 'clay' },
    bakery_tart: { key: 'bakery_tart', spritePath: 'textures/bakery/bakery_tart', cells: rectCells(1, 1), material: 'clay' },
    bkr_t4_macarons: { key: 'bkr_t4_macarons', spritePath: 'textures/bakery_blocks/t4_macarons', cells: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }, { x: 1, y: 1 }], material: 'clay', hasBuiltInTray: true },
    bkr_z4_cupcakes: { key: 'bkr_z4_cupcakes', spritePath: 'textures/bakery_blocks/z4_cupcakes', cells: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 1 }], material: 'clay', hasBuiltInTray: true },
    bkr_s4_cupcakes: { key: 'bkr_s4_cupcakes', spritePath: 'textures/bakery_blocks/s4_cupcakes', cells: [{ x: 1, y: 0 }, { x: 2, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }], material: 'clay', hasBuiltInTray: true },
    bkr_l4_tarts: { key: 'bkr_l4_tarts', spritePath: 'textures/bakery_blocks/l4_tarts', cells: [{ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 0, y: 2 }, { x: 1, y: 2 }], material: 'clay', hasBuiltInTray: true },
    bkr_j4_tarts: { key: 'bkr_j4_tarts', spritePath: 'textures/bakery_blocks/j4_tarts', cells: [{ x: 1, y: 0 }, { x: 1, y: 1 }, { x: 1, y: 2 }, { x: 0, y: 2 }], material: 'clay', hasBuiltInTray: true },
    bkr_i4_donuts: { key: 'bkr_i4_donuts', spritePath: 'textures/bakery_blocks/i4_donuts', cells: [{ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 0, y: 2 }, { x: 0, y: 3 }], material: 'clay', hasBuiltInTray: true },

    // === THEME 5: VANITY (少女梳妆首饰盒) ===
    vanity_palette: { key: 'vanity_palette', spritePath: 'textures/vanity/vanity_palette', cells: rectCells(1, 2), material: 'clay' },
    vanity_mirror_comb: { key: 'vanity_mirror_comb', spritePath: 'textures/vanity/vanity_mirror_comb', cells: rectCells(2, 2), material: 'glass' },
    vanity_brush: { key: 'vanity_brush', spritePath: 'textures/vanity/vanity_brush', cells: rectCells(3, 1), material: 'fabric' },
    vanity_lipstick: { key: 'vanity_lipstick', spritePath: 'textures/vanity/vanity_lipstick', cells: rectCells(3, 1), material: 'clay' },
    vanity_perfume: { key: 'vanity_perfume', spritePath: 'textures/vanity/vanity_perfume', cells: rectCells(1, 2), material: 'glass' },
    vanity_hairbrush: { key: 'vanity_hairbrush', spritePath: 'textures/vanity/vanity_hairbrush', cells: rectCells(1, 2), material: 'wood' },
    vanity_puff: { key: 'vanity_puff', spritePath: 'textures/vanity/vanity_puff', cells: rectCells(1, 1), material: 'fabric' },
    vanity_polish: { key: 'vanity_polish', spritePath: 'textures/vanity/vanity_polish', cells: rectCells(1, 2), material: 'glass' },
    van_t4_blush: { key: 'van_t4_blush', spritePath: 'textures/vanity_blocks/t4_blush', cells: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }, { x: 1, y: 1 }], material: 'clay', hasBuiltInTray: true },
    van_z4_rings: { key: 'van_z4_rings', spritePath: 'textures/vanity_blocks/z4_rings', cells: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 1 }], material: 'glass', hasBuiltInTray: true },
    van_s4_rings: { key: 'van_s4_rings', spritePath: 'textures/vanity_blocks/s4_rings', cells: [{ x: 1, y: 0 }, { x: 2, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }], material: 'glass', hasBuiltInTray: true },
    van_l4_lipsticks: { key: 'van_l4_lipsticks', spritePath: 'textures/vanity_blocks/l4_lipsticks', cells: [{ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 0, y: 2 }, { x: 1, y: 2 }], material: 'clay', hasBuiltInTray: true },
    van_j4_lipsticks: { key: 'van_j4_lipsticks', spritePath: 'textures/vanity_blocks/j4_lipsticks', cells: [{ x: 1, y: 0 }, { x: 1, y: 1 }, { x: 1, y: 2 }, { x: 0, y: 2 }], material: 'clay', hasBuiltInTray: true },
    van_i4_polishes: { key: 'van_i4_polishes', spritePath: 'textures/vanity_blocks/i4_polishes', cells: [{ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 0, y: 2 }, { x: 0, y: 3 }], material: 'glass', hasBuiltInTray: true },

    // === THEME 6: STATIONERY (手账文具盒) ===
    stat_sticky: { key: 'stat_sticky', spritePath: 'textures/stationery/stat_sticky', cells: rectCells(2, 2), material: 'clay' },
    stat_scissors_ruler: { key: 'stat_scissors_ruler', spritePath: 'textures/stationery/stat_scissors_ruler', cells: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }], material: 'wood' },
    stat_fountain_pen: { key: 'stat_fountain_pen', spritePath: 'textures/stationery/stat_fountain_pen', cells: rectCells(3, 1), material: 'clay' },
    stat_pencil: { key: 'stat_pencil', spritePath: 'textures/stationery/stat_pencil', cells: rectCells(3, 1), material: 'wood' },
    stat_notebook: { key: 'stat_notebook', spritePath: 'textures/stationery/stat_notebook', cells: rectCells(2, 2), material: 'clay' },
    stat_highlighters: { key: 'stat_highlighters', spritePath: 'textures/stationery/stat_highlighters', cells: rectCells(1, 2), material: 'clay' },
    stat_washi: { key: 'stat_washi', spritePath: 'textures/stationery/stat_washi', cells: rectCells(1, 1), material: 'clay' },
    stat_stamp: { key: 'stat_stamp', spritePath: 'textures/stationery/stat_stamp', cells: rectCells(1, 1), material: 'wood' },
    sta_t4_washi: { key: 'sta_t4_washi', spritePath: 'textures/stationery_blocks/t4_washi', cells: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }, { x: 1, y: 1 }], material: 'clay', hasBuiltInTray: true },
    sta_z4_erasers: { key: 'sta_z4_erasers', spritePath: 'textures/stationery_blocks/z4_erasers', cells: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 1 }], material: 'clay', hasBuiltInTray: true },
    sta_s4_erasers: { key: 'sta_s4_erasers', spritePath: 'textures/stationery_blocks/s4_erasers', cells: [{ x: 1, y: 0 }, { x: 2, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }], material: 'clay', hasBuiltInTray: true },
    sta_l4_stamps: { key: 'sta_l4_stamps', spritePath: 'textures/stationery_blocks/l4_stamps', cells: [{ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 0, y: 2 }, { x: 1, y: 2 }], material: 'wood', hasBuiltInTray: true },
    sta_j4_stamps: { key: 'sta_j4_stamps', spritePath: 'textures/stationery_blocks/j4_stamps', cells: [{ x: 1, y: 0 }, { x: 1, y: 1 }, { x: 1, y: 2 }, { x: 0, y: 2 }], material: 'wood', hasBuiltInTray: true },
    sta_i4_clips: { key: 'sta_i4_clips', spritePath: 'textures/stationery_blocks/i4_clips', cells: [{ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 0, y: 2 }, { x: 0, y: 3 }], material: 'clay', hasBuiltInTray: true },
};
