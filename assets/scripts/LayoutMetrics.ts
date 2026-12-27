import {
    ACTION_GAP,
    DESIGN_H,
    DESIGN_W,
    MAX_CONTENT_W,
    MAX_MODAL_W,
    MODAL_CTA_W,
    MODAL_INNER_PAD,
    SIDE_MARGIN,
} from './UiTheme';

export interface ViewportInput {
    rootW: number;
    rootH: number;
    safeTop: number;
    safeBottom: number;
    safeLeft: number;
    safeRight: number;
}

export interface RectBox {
    x: number;
    y: number;
    w: number;
    h: number;
}

// Local clay scene coordinates. Keep the model and the controls in proportion
// on tablets and distribute extra portrait height between groups.
export function cloudLayout(width: number, height: number) {
    const scale = Math.min(width / 686, height / 1280);
    const air = Math.min(160, Math.max(0, (height / scale - 1280) / 2));
    const box = (x: number, y: number, w: number, h: number): RectBox => ({ x, y, w, h });
    const hud = 580 + air;
    const nav = -554 - air * 0.85;
    return {
        scale,
        home: {
            stars: box(-260, hud, 164, 82), hints: box(-82, hud, 164, 82),
            daily: box(296, hud, 94, 94),
            title: box(-12, 414 + air * 0.54, 552, 178),
            suitcase: box(0, 6 + air * 0.07, 604, 596),
            play: box(0, -380 - air * 0.4, 452, 116),
            levels: box(-186, nav, 164, 136), rooms: box(0, nav, 164, 136), settings: box(186, nav, 164, 136),
        },
        rooms: {
            close: box(295, hud, 94, 94),
            title: box(0, 462 + air * 0.70, 490, 176),
            model: box(0, 76 + air * 0.25, 558, 538),
            left: box(-297, 82 + air * 0.25, 92, 92),
            right: box(297, 82 + air * 0.25, 92, 92),
            caption: box(0, -236 - air * 0.10, 560, 54),
            progress: box(0, -314 - air * 0.22, 468, 90),
            build: box(0, -419 - air * 0.43, 410, 90),
            tray: box(0, nav, 642, 156),
        },
    };
}

export interface GameplayLayoutMetrics {
    hudY: number;
    levelBtn: RectBox;
    readout: RectBox;
    hintBtn: RectBox;
    pauseBtn: RectBox;
    boardSize: number;
    boardCenterY: number;
    boardBox: RectBox;
    trayW: number;
    trayH: number;
    trayCenterY: number;
    trayBox: RectBox;
    tipY: number;
    tipBox: RectBox;
}

// The completed board stays live. Title and controls occupy its two margins.
export function finishLayout(contentW: number, usableH: number, boardSize: number) {
    const scale = Math.min(contentW / 686, usableH / 1280);
    const air = Math.min(120, (usableH / scale - 1280) * 0.27);
    return {
        scale, zoom: Math.min(1.24, 690 * scale / boardSize),
        starsY: 510 + air, titleY: 395 + air,
        nextY: -422 - air, extraY: -544 - air,
        cornerY: usableH / (2 * scale) - 50,
    };
}

export interface ModalLayoutMetrics {
    modalW: number;
    modalInnerW: number;
    modalCtaW: number;
    chestModalW: number;
    chestModalH: number;
    pauseModalW: number;
    pauseModalH: number;
    timeUpModalW: number;
    timeUpModalH: number;
    settingsModalW: number;
    settingsModalH: number;
    privacyModalW: number;
    privacyModalH: number;
}

export interface AppLayoutMetrics {
    rootW: number;
    rootH: number;
    leftBound: number;
    rightBound: number;
    contentW: number;
    centerX: number;
    topEdge: number;
    bottomEdge: number;
    usableH: number;
    cloud: ReturnType<typeof cloudLayout>;
    finish: ReturnType<typeof finishLayout>;
    gameplay: GameplayLayoutMetrics;
    modal: ModalLayoutMetrics;
}

export function computeResolutionPolicy(frameW: number, frameH: number): 'FIXED_WIDTH' | 'FIXED_HEIGHT' {
    const safeW = Number.isFinite(frameW) && frameW > 0 ? frameW : DESIGN_W;
    const safeH = Number.isFinite(frameH) && frameH > 0 ? frameH : DESIGN_H;
    const aspect = safeW / safeH;
    const designAspect = DESIGN_W / DESIGN_H;
    return aspect > designAspect ? 'FIXED_HEIGHT' : 'FIXED_WIDTH';
}

export function computeAppLayout(input: ViewportInput): AppLayoutMetrics {
    const rootW = Math.max(320, Number.isFinite(input.rootW) ? input.rootW : DESIGN_W);
    const rootH = Math.max(480, Number.isFinite(input.rootH) ? input.rootH : DESIGN_H);
    const safeTop = Math.max(0, Number.isFinite(input.safeTop) ? input.safeTop : 0);
    const safeBottom = Math.max(0, Number.isFinite(input.safeBottom) ? input.safeBottom : 0);
    const safeLeft = Math.max(0, Number.isFinite(input.safeLeft) ? input.safeLeft : 0);
    const safeRight = Math.max(0, Number.isFinite(input.safeRight) ? input.safeRight : 0);

    const leftBound = -rootW / 2 + safeLeft + SIDE_MARGIN;
    const rightBound = rootW / 2 - safeRight - SIDE_MARGIN;
    const contentW = Math.min(MAX_CONTENT_W, Math.max(240, rightBound - leftBound));
    const centerX = (leftBound + rightBound) / 2;

    const topEdge = rootH / 2 - Math.max(24, safeTop + 18);
    const bottomEdge = -rootH / 2 + Math.max(24, safeBottom + 18);
    const usableH = Math.max(200, topEdge - bottomEdge);

    // 2. Gameplay Layout
    // One row, with the clock centered on the board even on asymmetric safe areas.
    const rowScale = contentW / MAX_CONTENT_W;
    const hudY = topEdge - 50 * rowScale;
    const control = (x: number, w: number): RectBox => ({
        x: centerX + x * rowScale, y: hudY, w: w * rowScale, h: 100 * rowScale,
    });
    const levelBtn = control(-231, 224);
    const readout = control(0, 164);
    const hintBtn = control(165, 136);
    const pauseBtn = control(293, 100);
    const availH = hudY - levelBtn.h / 2 - 12 - bottomEdge;
    const tipH = 32;
    const gap = 12;
    const availForBoardAndTray = availH - tipH - gap * 2;
    const maxBoardSafeW = Math.max(120, Math.min(720, rootW - safeLeft - safeRight, contentW + 34));
    let boardSize = Math.min(maxBoardSafeW, Math.round(availForBoardAndTray * 0.61));
    const trayW = contentW;
    const trayH = Math.min(460, Math.max(300, availForBoardAndTray - boardSize));
    if (boardSize + trayH > availForBoardAndTray) {
        boardSize = Math.max(120, availForBoardAndTray - trayH);
    }
    const trayCenterY = bottomEdge + trayH / 2;
    const tipY = bottomEdge + trayH + gap + tipH / 2;
    const spare = Math.max(0, availForBoardAndTray - boardSize - trayH);
    const boardCenterY = tipY + tipH / 2 + gap + boardSize / 2 + spare * 0.52;

    const gameplay: GameplayLayoutMetrics = {
        hudY,
        levelBtn,
        readout,
        hintBtn,
        pauseBtn,
        boardSize,
        boardCenterY,
        boardBox: { x: centerX, y: boardCenterY, w: boardSize, h: boardSize },
        trayW,
        trayH,
        trayCenterY,
        trayBox: { x: centerX, y: trayCenterY, w: trayW, h: trayH },
        tipY,
        tipBox: { x: centerX, y: tipY, w: contentW, h: tipH },
    };

    // 3. Unified Modal Layout
    const modalW = Math.min(MAX_MODAL_W, contentW);
    const modalInnerW = modalW - MODAL_INNER_PAD * 2;
    const modalCtaW = Math.min(MODAL_CTA_W, modalInnerW);
    const maxModalH = Math.max(360, usableH - 48);

    const chestModalW = modalW;
    const chestModalH = Math.min(540, maxModalH);

    const modal: ModalLayoutMetrics = {
        modalW,
        modalInnerW,
        modalCtaW,
        chestModalW,
        chestModalH,
        pauseModalW: modalW,
        pauseModalH: Math.min(500, maxModalH),
        timeUpModalW: modalW,
        timeUpModalH: Math.min(430, maxModalH),
        settingsModalW: modalW,
        settingsModalH: Math.min(520, maxModalH),
        privacyModalW: modalW,
        privacyModalH: Math.min(860, maxModalH),
    };

    return {
        rootW,
        rootH,
        leftBound,
        rightBound,
        contentW,
        centerX,
        topEdge,
        bottomEdge,
        usableH,
        cloud: cloudLayout(contentW, usableH),
        finish: finishLayout(contentW, usableH, boardSize),
        gameplay,
        modal,
    };
}

export const LayoutMetrics = {
    compute: computeAppLayout,
    computeResolutionPolicy,
};
