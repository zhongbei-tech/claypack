import { GameData } from './GameData';
import {
    _decorator,
    Component,
    Node,
    UITransform,
    Sprite,
    SpriteFrame,
    ImageAsset,
    Texture2D,
    Label,
    Color,
    Graphics,
    Vec3,
    Vec2,
    EventTouch,
    resources,
    tween,
    view,
    screen,
    ResolutionPolicy,
    UIOpacity,
    AudioSource,
    AudioClip,
    profiler,
    dynamicAtlasManager,
    sys,
} from 'cc';
import { GridModel, rotateCells, getCellsBounds } from './GridModel';
import { ITEM_CATALOG } from './ItemCatalog';
import { LEVELS } from './LevelData';
import { LevelConfig, LevelPieceSpec } from './types';
import { I18n } from './i18n';
import { AdService } from './AdService';
import { AnalyticsService } from './AnalyticsService';
import { AudioService } from './AudioService';
import { HapticsKit, LifecycleGuard, RewardedAdService, SafeAreaAdapter, StudioSplash, Toast } from './shared';

const { ccclass } = _decorator;

const ITEM_TILE_COLORS: Record<string, [number, number, number]> = {
    sweater: [220, 234, 245],
    camera: [220, 236, 228],
    umbrella: [245, 235, 208],
    hairdryer: [245, 222, 228],
    sunglasses: [246, 225, 214],
    sandals: [244, 228, 214],
    pouch: [234, 224, 244],
    perfume: [244, 224, 232],
    toothbrush: [231, 224, 242],
    lotion: [220, 240, 234],
    big_l_boot: [239, 225, 206],
    passport: [222, 238, 232],
    clock: [245, 238, 212],
    // Bento theme
    bento_bear: [245, 233, 212],
    bento_tamago: [248, 238, 204],
    bento_salmon: [248, 224, 212],
    bento_shrimp: [246, 228, 204],
    bento_croissant: [244, 226, 200],
    bento_dango: [242, 232, 236],
    bento_chopsticks: [218, 238, 230],
    bento_milk: [244, 234, 238],
    // Fridge theme
    fridge_eggs: [244, 236, 222],
    fridge_cheese: [248, 238, 200],
    fridge_milk: [216, 234, 246],
    // Bakery theme
    bakery_cake: [250, 226, 232],
    bakery_croissant_cookie: [248, 234, 212],
    bakery_eclair: [242, 228, 218],
    bakery_waffle: [248, 236, 208],
    bakery_roll: [250, 224, 234],
    bakery_matcha_puffs: [226, 240, 220],
    bakery_daifuku: [250, 232, 236],
    bakery_tart: [248, 226, 224],
    // Vanity theme
    vanity_palette: [246, 226, 236],
    vanity_mirror_comb: [234, 224, 246],
    vanity_brush: [248, 228, 234],
    vanity_lipstick: [248, 224, 228],
    vanity_perfume: [236, 226, 248],
    vanity_hairbrush: [222, 240, 236],
    vanity_puff: [250, 230, 236],
    vanity_polish: [248, 230, 222],
    // Stationery theme
    stat_sticky: [248, 242, 214],
    stat_scissors_ruler: [236, 226, 244],
    stat_fountain_pen: [232, 224, 246],
    stat_pencil: [220, 240, 234],
    stat_notebook: [248, 228, 226],
    stat_highlighters: [244, 236, 216],
    stat_washi: [248, 228, 236],
    stat_stamp: [244, 232, 216],
    fridge_soda: [248, 224, 220],
    fridge_watermelon: [246, 224, 228],
    fridge_celery: [222, 240, 220],
    fridge_baguette: [244, 228, 204],
    fridge_jam: [246, 220, 224],
    // Hardcore Tetromino & Pentomino pastel palette (distinct per piece so player reads interlocking shapes instantly!)
    hard_t4_camera: [214, 236, 226],
    hard_z4_scarf: [248, 232, 206],
    hard_s4_glasses: [248, 222, 214],
    hard_l4_boot: [238, 220, 200],
    hard_j4_dryer: [246, 218, 228],
    hard_i4_umbrella: [246, 238, 202],
    hard_u5_pillow: [212, 232, 246],
    hard_p5_sweater: [218, 228, 246],
    hard_w5_sandals: [246, 226, 212],
    hard_f5_tshirt: [220, 238, 218],
    hard_y5_brush: [232, 220, 244],
    hard_x5_clock: [248, 236, 208],
    bento_t4_bear: [245, 231, 210],
    bento_z4_salmon: [248, 222, 212],
    bento_s4_tamago: [248, 238, 200],
    bento_l4_shrimp: [246, 224, 198],
    bento_j4_croissant: [242, 222, 196],
    bento_i4_dango: [244, 226, 236],
    bento_p5_bear: [240, 226, 206],
    bento_u5_croissant: [246, 232, 208],
    bento_w5_shrimp: [248, 226, 206],
    bento_y5_chopsticks: [216, 238, 228],
    bento_f5_milk: [236, 228, 244],
    fridge_t4_eggs: [244, 234, 218],
    fridge_z4_cheese: [248, 238, 198],
    fridge_s4_watermelon: [248, 220, 226],
    fridge_l4_milk: [214, 234, 246],
    fridge_j4_jam: [246, 218, 222],
    fridge_i4_baguette: [244, 226, 200],
    fridge_p5_soda: [248, 224, 218],
    fridge_u5_cheese: [248, 236, 206],
    fridge_w5_watermelon: [246, 222, 230],
    fridge_f5_celery: [220, 240, 218],
    fridge_y5_baguette: [240, 224, 198],
    fridge_x5_eggs: [234, 228, 244],
};

interface PieceView {
    spec: LevelPieceSpec;
    node: Node;
    spriteNode: Node;
    shadowNode: Node;
    rot: number;
    homePos: Vec3;
    homeScale: number;
    isPlaced: boolean;
}

@ccclass('ClayPackApp')
export class ClayPackApp extends Component {
    private currentLevelIndex = 0;
    private level!: LevelConfig;
    private grid!: GridModel;

    private rootW = 750;
    private rootH = 1334;

    private boardSize = 780;
    private boardCenterY = 205;
    private cellSize = 80;
    private gridOriginX = 0;
    private gridOriginY = 0;

    private bgLayer!: Node;
    private boardLayer!: Node;
    private previewGraphics!: Graphics;
    private gridGuideGraphics!: Graphics;
    private piecesLayer!: Node;
    private dragLayer!: Node;
    private touchCaptureNode!: Node;
    private hudLayer!: Node;
    private winLayer!: Node;
    private timeUpLayer!: Node;
    private levelSelectLayer!: Node;
    private homeLayer!: Node;
    private pauseLayer!: Node;
    private settingsLayer!: Node;
    private privacyLayer!: Node;
    private privacyTitleLabel!: Label;
    private privacyBodyLabel!: Label;
    private privacyGotItLabel!: Label;
    private levelGridContainer!: Node;
    private levelPageLabel!: Label;
    private homeTitleLabel!: Label;
    private homePlayLabel!: Label;
    private homeStarsLabel!: Label;
    private homeThemeLabel!: Label;
    private settingsSoundLabel!: Label;
    private settingsLangLabel!: Label;
    private settingsTitleLabel!: Label;
    private settingsPrivacyLabel!: Label;
    private pauseTitleLabel!: Label;
    private pauseResumeLabel!: Label;
    private pauseResetLabel!: Label;
    private hintBtnLabel!: Label;
    private homeThemeDots: Sprite[] = [];
    private tipLabel!: Label;
    private levelSelectPage = 0;
    private maxUnlockedIndex = 0;

    private levelLabel!: Label;
    private progressLabel!: Label;
    private timerLabel!: Label;
    private streakLabel!: Label;
    private winTitleLabel!: Label;
    private winThemeHintLabel!: Label;
    private winStarNodes: Node[] = [];
    private nextBtnLabel!: Label;
    private soundIconSprite!: Sprite;
    private bgmSource!: AudioSource;
    private bgmStarted = false;
    private remainingTime = 60;
    private timerRunning = false;
    private usedReviveThisRun = false;
    private comboCount = 0;
    private lastSnapTime = 0;
    private winStreak = 0;
    private levelStars: Record<number, number> = {};
    private spriteCache = new Map<string, SpriteFrame>();

    private pieceViews: Map<string, PieceView> = new Map();
    private activeDrag: {
        pv: PieceView;
        startWorld: Vec2;
        startNodePos: Vec3;
        lastRawPos: Vec3;
        lastSnapKey: string;
        moved: boolean;
        wasPlaced: boolean;
        prevGridX: number;
        prevGridY: number;
        prevRot: number;
    } | null = null;

    private wasTimerRunningBeforePause = false;
    private solidSpriteFrame: SpriteFrame | null = null;
    private roundedCardSpriteFrame: SpriteFrame | null = null;

    /** 2x2 opaque white SpriteFrame — immune to Cocos 3.8 Native Graphics active=false / Android EGL pause bugs. */
    private getSolidSpriteFrame(): SpriteFrame {
        if (this.solidSpriteFrame) return this.solidSpriteFrame;
        const size = 2;
        const data = new Uint8Array(size * size * 4);
        data.fill(255);
        const img = new ImageAsset();
        img.reset({ _data: data, width: size, height: size, format: Texture2D.PixelFormat.RGBA8888, _compressed: false });
        const tex = new Texture2D();
        tex.image = img;
        const sf = new SpriteFrame();
        sf.texture = tex;
        this.solidSpriteFrame = sf;
        return sf;
    }

    /** 64x64 anti-aliased rounded white 9-slice SpriteFrame for rock-solid modal cards on Android & iOS native. */
    private getRoundedCardSpriteFrame(): SpriteFrame {
        if (this.roundedCardSpriteFrame) return this.roundedCardSpriteFrame;
        const size = 64;
        const r = 20;
        const data = new Uint8Array(size * size * 4);
        for (let y = 0; y < size; y++) {
            for (let x = 0; x < size; x++) {
                const dx = Math.max(0, r - (x + 0.5), (x + 0.5) - (size - r));
                const dy = Math.max(0, r - (y + 0.5), (y + 0.5) - (size - r));
                const dist = Math.sqrt(dx * dx + dy * dy);
                const alpha = dist <= r - 0.8 ? 255 : dist >= r + 0.8 ? 0 : Math.round(((r + 0.8 - dist) / 1.6) * 255);
                const idx = (y * size + x) * 4;
                data[idx] = 255;
                data[idx + 1] = 255;
                data[idx + 2] = 255;
                data[idx + 3] = alpha;
            }
        }
        const img = new ImageAsset();
        img.reset({ _data: data, width: size, height: size, format: Texture2D.PixelFormat.RGBA8888, _compressed: false });
        const tex = new Texture2D();
        tex.image = img;
        const sf = new SpriteFrame();
        sf.texture = tex;
        sf.insetTop = 22;
        sf.insetBottom = 22;
        sf.insetLeft = 22;
        sf.insetRight = 22;
        this.roundedCardSpriteFrame = sf;
        return sf;
    }

    private addSolidBg(node: Node, color: Color): Sprite {
        const tf = node.getComponent(UITransform)!;
        const w = tf.width;
        const h = tf.height;
        const sp = node.addComponent(Sprite);
        sp.sizeMode = Sprite.SizeMode.CUSTOM;
        sp.type = Sprite.Type.SIMPLE;
        sp.spriteFrame = this.getSolidSpriteFrame();
        sp.color = color;
        tf.setContentSize(w, h);
        return sp;
    }

    private addRoundedCardBg(node: Node, color: Color): Sprite {
        const tf = node.getComponent(UITransform)!;
        const w = tf.width;
        const h = tf.height;
        const sp = node.addComponent(Sprite);
        sp.sizeMode = Sprite.SizeMode.CUSTOM;
        sp.type = Sprite.Type.SLICED;
        sp.spriteFrame = this.getRoundedCardSpriteFrame();
        sp.color = color;
        tf.setContentSize(w, h);
        return sp;
    }

    private applyResponsiveResolution() {
        const frame = screen.windowSize;
        const aspect = frame.height > 0 ? frame.width / frame.height : 750 / 1334;
        const designAspect = 750 / 1334;
        // Phones (tall): FIXED_WIDTH; iPads / tablets / landscape (wider than 9:16): FIXED_HEIGHT so top HUD & bottom tray NEVER clip!
        const policy = aspect > designAspect ? ResolutionPolicy.FIXED_HEIGHT : ResolutionPolicy.FIXED_WIDTH;
        view.setDesignResolutionSize(750, 1334, policy);
    }

    start() {
        GameData.start();
        // Prevent Cocos 3.8 WebGL dynamic-atlas texture slot recycling from scrambling Label glyphs
        dynamicAtlasManager.enabled = false;
        AdService.init();
        AudioService.init(this.node);
        profiler.hideStats();
        this.applyResponsiveResolution();
        view.setResizeCallback(() => {
            this.applyResponsiveResolution();
        });
        const vs = view.getVisibleSize();
        this.rootW = Math.max(750, vs.width);
        this.rootH = Math.max(1334, vs.height);

        LifecycleGuard.subscribe({
            onPause: () => {
                this.wasTimerRunningBeforePause = this.timerRunning;
                this.timerRunning = false;
                if (this.bgmSource?.playing) {
                    this.bgmSource.pause();
                }
                if (
                    !RewardedAdService.isShowing &&
                    this.homeLayer &&
                    !this.homeLayer.active &&
                    !this.winLayer.active &&
                    !this.timeUpLayer.active &&
                    !this.pauseLayer.active &&
                    !this.levelSelectLayer.active
                ) {
                    this.openPauseOverlay();
                }
            },
            onResume: () => {
                if (this.wasTimerRunningBeforePause && !this.pauseLayer?.active && !this.homeLayer?.active) {
                    this.timerRunning = true;
                }
                if (this.bgmStarted && !AudioService.muted && this.bgmSource?.clip && !this.bgmSource.playing) {
                    this.bgmSource.play();
                }
            },
        });

        this.loadSavedProgress();
        this.buildStaticLayers();
        this.initBgm();
        this.loadLevel(Math.min(this.currentLevelIndex, LEVELS.length - 1));
        this.showHomeScreen();

        // Native iOS/Android already shows the full-screen NORTHEND GAMES LaunchScreen
        // (seamless via AppDelegate splashOverlay); skip duplicate StudioSplash on native
        // so the logo never jumps/shrinks between native LaunchScreen and Cocos scene.
        if (!sys.isNative) {
            void StudioSplash.play({
                theme: 'light',
                region: 'auto',
            });
        }
    }

    private loadSavedProgress() {
        try {
            const savedCur = parseInt(localStorage.getItem('claypack_cur') || '0', 10);
            const savedMax = parseInt(localStorage.getItem('claypack_max') || '0', 10);
            const savedStreak = parseInt(localStorage.getItem('claypack_streak') || '0', 10);
            const savedStars = JSON.parse(localStorage.getItem('claypack_stars') || '{}');
            if (!Number.isNaN(savedCur) && savedCur >= 0 && savedCur < LEVELS.length) {
                this.currentLevelIndex = savedCur;
            }
            if (!Number.isNaN(savedMax) && savedMax >= 0) {
                this.maxUnlockedIndex = Math.min(savedMax, LEVELS.length - 1);
            }
            if (this.currentLevelIndex > this.maxUnlockedIndex) {
                this.maxUnlockedIndex = this.currentLevelIndex;
            }
            if (!Number.isNaN(savedStreak) && savedStreak >= 0) {
                this.winStreak = savedStreak;
            }
            if (savedStars && typeof savedStars === 'object') {
                this.levelStars = savedStars;
            }
        } catch {
            // ignore storage restrictions
        }
    }

    private saveProgress() {
        try {
            localStorage.setItem('claypack_cur', String(this.currentLevelIndex));
            localStorage.setItem('claypack_max', String(this.maxUnlockedIndex));
            localStorage.setItem('claypack_streak', String(this.winStreak));
            localStorage.setItem('claypack_stars', JSON.stringify(this.levelStars));
        } catch {
            // ignore storage restrictions
        }
    }

    update(dt: number) {
        if (!this.timerRunning) return;
        this.remainingTime -= dt;
        if (this.remainingTime <= 0) {
            this.remainingTime = 0;
            this.timerRunning = false;
            this.refreshTimerLabel();
            this.onTimeUp();
        } else {
            this.refreshTimerLabel();
        }
    }

    private initBgm() {
        this.bgmSource = this.node.addComponent(AudioSource);
        this.bgmSource.loop = true;
        this.bgmSource.volume = 0.42;
        resources.load('audio/bgm_cozy', AudioClip, (err, clip) => {
            if (!err && clip && this.bgmSource.isValid) {
                this.bgmSource.clip = clip;
                if (!AudioService.muted) {
                    this.bgmSource.play();
                    this.bgmStarted = true;
                }
            }
        });
    }

    private ensureBgmStarted() {
        if (!this.bgmStarted && this.bgmSource?.clip && !AudioService.muted) {
            this.bgmSource.play();
            this.bgmStarted = true;
        }
    }

    private makeNode(name: string, parent: Node, w = 0, h = 0): Node {
        const n = new Node(name);
        const ut = n.addComponent(UITransform);
        if (w > 0 || h > 0) ut.setContentSize(w, h);
        parent.addChild(n);
        return n;
    }

    private loadSprite(path: string, onLoaded: (sf: SpriteFrame) => void) {
        const cached = this.spriteCache.get(path);
        if (cached && cached.isValid) {
            onLoaded(cached);
            return;
        }
        resources.load(`${path}/spriteFrame`, SpriteFrame, (err, sf) => {
            if (!err && sf) {
                this.spriteCache.set(path, sf);
                onLoaded(sf);
                return;
            }
            resources.load(path, ImageAsset, (err2, img) => {
                if (!err2 && img) {
                    const tex = new Texture2D();
                    tex.image = img;
                    const frame = new SpriteFrame();
                    frame.texture = tex;
                    this.spriteCache.set(path, frame);
                    onLoaded(frame);
                }
            });
        });
    }

    private buildStaticLayers() {
        // Oversized warm cream backdrop (Sprite-backed so it never disappears on Android EGL resume)
        const bgSpan = 3000;
        this.bgLayer = this.makeNode('BgLayer', this.node, bgSpan, bgSpan);
        this.addSolidBg(this.bgLayer, new Color(245, 239, 228, 255));

        this.boardLayer = this.makeNode('BoardLayer', this.node, this.boardSize, this.boardSize);
        this.boardLayer.setPosition(0, this.boardCenterY, 0);

        // Tray card at bottom for unplaced pieces (placed above BoardLayer so larger container backdrop never clips tray top)
        const trayCard = this.makeNode('TrayCard', this.node, 690, 420);
        trayCard.setPosition(0, -375, 0);
        this.addRoundedCardBg(trayCard, new Color(238, 228, 209, 255));

        const guideNode = this.makeNode('GridGuide', this.node);
        this.gridGuideGraphics = guideNode.addComponent(Graphics);

        const previewNode = this.makeNode('SnapPreview', this.node);
        this.previewGraphics = previewNode.addComponent(Graphics);

        this.piecesLayer = this.makeNode('PiecesLayer', this.node);
        this.dragLayer = this.makeNode('DragLayer', this.node);
        this.touchCaptureNode = this.makeNode('TouchCapture', this.node, 3000, 3000);
        this.bindBoardTouchEvents();
        this.hudLayer = this.makeNode('HudLayer', this.node, this.rootW, this.rootH);
        this.winLayer = this.makeNode('WinLayer', this.node, this.rootW, this.rootH);
        this.winLayer.active = false;
        this.timeUpLayer = this.makeNode('TimeUpLayer', this.node, this.rootW, this.rootH);
        this.timeUpLayer.active = false;
        this.homeLayer = this.makeNode('HomeLayer', this.node, this.rootW, this.rootH);
        this.homeLayer.active = false;
        this.pauseLayer = this.makeNode('PauseLayer', this.node, this.rootW, this.rootH);
        this.pauseLayer.active = false;
        this.levelSelectLayer = this.makeNode('LevelSelectLayer', this.node, this.rootW, this.rootH);
        this.levelSelectLayer.active = false;
        this.settingsLayer = this.makeNode('SettingsLayer', this.node, this.rootW, this.rootH);
        this.settingsLayer.active = false;
        this.privacyLayer = this.makeNode('PrivacyLayer', this.node, this.rootW, this.rootH);
        this.privacyLayer.active = false;

        this.buildHud();
        this.buildWinOverlay();
        this.buildTimeUpOverlay();
        this.buildLevelSelectOverlay();
        this.buildPauseOverlay();
        this.buildHomeScreen();
        this.buildSettingsOverlay();
        this.buildPrivacyOverlay();
    }

    private buildHud() {
        const safeInsets = SafeAreaAdapter.getInsets();
        const topY = Math.min(this.rootH / 2 - Math.max(108, safeInsets.top + 68), 650);

        // Level pill (tap to open 100-level selector)
        const lvlNode = this.makeNode('LevelLabel', this.hudLayer, 150, 56);
        lvlNode.setPosition(-282, topY, 0);
        this.levelLabel = lvlNode.addComponent(Label);
        this.levelLabel.fontSize = 34;
        this.levelLabel.isBold = true;
        this.levelLabel.color = new Color(92, 74, 58, 255);
        lvlNode.on(Node.EventType.TOUCH_END, () => {
            this.openLevelSelect();
        });

        // Countdown timer
        const timerNode = this.makeNode('TimerLabel', this.hudLayer, 120, 56);
        timerNode.setPosition(-148, topY, 0);
        this.timerLabel = timerNode.addComponent(Label);
        this.timerLabel.fontSize = 32;
        this.timerLabel.isBold = true;
        this.timerLabel.color = new Color(112, 92, 72, 255);

        // Progress counter (e.g. 3 / 7)
        const progNode = this.makeNode('ProgressLabel', this.hudLayer, 108, 56);
        progNode.setPosition(-36, topY, 0);
        this.progressLabel = progNode.addComponent(Label);
        this.progressLabel.fontSize = 28;
        this.progressLabel.color = new Color(148, 124, 102, 255);

        // Compact streak indicator below level pill when streak >= 2
        const streakNode = this.makeNode('StreakLabel', this.hudLayer, 150, 34);
        streakNode.setPosition(-282, topY - 40, 0);
        this.streakLabel = streakNode.addComponent(Label);
        this.streakLabel.fontSize = 22;
        this.streakLabel.isBold = true;
        this.streakLabel.color = new Color(224, 118, 72, 255);

        // Minimalist polymer clay HUD buttons (Hint + Pause; Reset & Sound live cleanly inside Pause!)
        const hintBtn = this.createClayButton(this.hudLayer, 'HintBtn', 162, topY, 176, 84, 'textures/ui/btn_coral', I18n.t('hint'), 'textures/ui/icon_hint', () => this.onHintClick());
        this.hintBtnLabel = hintBtn.getComponentInChildren(Label)!;
        this.createClayIconButton(this.hudLayer, 'PauseBtn', 310, topY, 84, 'textures/ui/icon_pause', () => this.openPauseOverlay());

        // Subtle one-line interaction hint
        const tipNode = this.makeNode('TipLabel', this.hudLayer, 600, 36);
        tipNode.setPosition(0, -148, 0);
        this.tipLabel = tipNode.addComponent(Label);
        this.tipLabel.string = I18n.t('tapRotate');
        this.tipLabel.fontSize = 24;
        this.tipLabel.color = new Color(160, 140, 118, 255);
    }

    private getTotalStars(): number {
        let sum = 0;
        for (const v of Object.values(this.levelStars)) sum += Number(v) || 0;
        return sum;
    }

    private buildHomeScreen() {
        const bgNode = this.makeNode('HomeBg', this.homeLayer, 3000, 3000);
        this.addSolidBg(bgNode, new Color(245, 239, 228, 255));
        this.homeLayer.getComponent(UITransform)!.setContentSize(3000, 3000);
        // Block touches from passing through to gameplay board behind Home
        this.homeLayer.on(Node.EventType.TOUCH_START, () => {});

        const safeInsets = SafeAreaAdapter.getInsets();
        const topY = Math.min(this.rootH / 2 - Math.max(108, safeInsets.top + 68), 650);

        // Total stars clay pill at top-center
        const starPill = this.makeNode('StarPill', this.homeLayer, 236, 58);
        starPill.setPosition(0, topY, 0);
        this.addRoundedCardBg(starPill, new Color(236, 224, 204, 255));
        const starIc = this.makeNode('StarIc', starPill, 34, 34);
        starIc.setPosition(-76, 0, 0);
        const starIcSp = starIc.addComponent(Sprite);
        starIcSp.sizeMode = Sprite.SizeMode.CUSTOM;
        this.loadSprite('textures/ui/icon_star', (sf) => {
            if (starIcSp.isValid) starIcSp.spriteFrame = sf;
        });
        const starLblNode = this.makeNode('StarLbl', starPill, 148, 44);
        starLblNode.setPosition(18, 0, 0);
        this.homeStarsLabel = starLblNode.addComponent(Label);
        this.homeStarsLabel.fontSize = 28;
        this.homeStarsLabel.lineHeight = 36;
        this.homeStarsLabel.isBold = true;
        this.homeStarsLabel.color = new Color(110, 84, 58, 255);

        // Generous Gallery Hero Showcase (512x512 packed polymer clay suitcase with soft framed mat)
        const heroShadow = this.makeNode('HeroShadow', this.homeLayer, 540, 540);
        heroShadow.setPosition(0, 178, 0);
        this.addRoundedCardBg(heroShadow, new Color(165, 142, 118, 52));

        const heroMat = this.makeNode('HeroMat', this.homeLayer, 532, 532);
        heroMat.setPosition(0, 192, 0);
        this.addRoundedCardBg(heroMat, new Color(252, 248, 240, 255));

        const heroNode = this.makeNode('HeroArt', this.homeLayer, 504, 504);
        heroNode.setPosition(0, 192, 0);
        const heroSp = heroNode.addComponent(Sprite);
        heroSp.sizeMode = Sprite.SizeMode.CUSTOM;
        this.loadSprite('textures/ui/home_hero', (sf) => {
            if (heroSp.isValid) heroSp.spriteFrame = sf;
        });

        // Bold Game Title (generous lineHeight=84 so descenders like 'y'/'p' NEVER clip!)
        const titleNode = this.makeNode('HomeTitle', this.homeLayer, 660, 96);
        titleNode.setPosition(0, -124, 0);
        this.homeTitleLabel = titleNode.addComponent(Label);
        this.homeTitleLabel.string = I18n.t('title');
        this.homeTitleLabel.fontSize = 62;
        this.homeTitleLabel.lineHeight = 84;
        this.homeTitleLabel.isBold = true;
        this.homeTitleLabel.color = new Color(86, 66, 48, 255);

        const themeNode = this.makeNode('HomeTheme', this.homeLayer, 560, 44);
        themeNode.setPosition(0, -182, 0);
        this.homeThemeLabel = themeNode.addComponent(Label);
        this.homeThemeLabel.fontSize = 27;
        this.homeThemeLabel.lineHeight = 36;
        this.homeThemeLabel.color = new Color(152, 124, 98, 255);

        // 6-Theme World Progress Dots (GPU-safe Sprites — never vanish on Android EGL resume)
        this.homeThemeDots = [];
        for (let i = 0; i < 6; i++) {
            const dotNode = this.makeNode(`ThemeDot_${i}`, this.homeLayer, 16, 16);
            dotNode.setPosition((i - 2.5) * 34, -226, 0);
            this.homeThemeDots.push(this.addRoundedCardBg(dotNode, new Color(218, 208, 194, 180)));
        }

        // Big 9-Sliced Mint CTA: Play / Continue (zero stretched endcaps!)
        const playBtn = this.createClayButton(this.homeLayer, 'HomePlayBtn', 0, -326, 372, 108, 'textures/ui/btn_mint', I18n.t('playContinue', { n: 1 }), 'textures/ui/icon_play', () => {
            this.ensureBgmStarted();
            this.homeLayer.active = false;
            this.loadLevel(this.currentLevelIndex);
        });
        this.homePlayLabel = playBtn.getComponentInChildren(Label)!;

        // Bottom clean row: Levels Grid + Settings
        this.createClayIconButton(this.homeLayer, 'HomeLevelsBtn', -74, -456, 94, 'textures/ui/icon_grid', () => {
            this.openLevelSelect();
        });
        this.createClayIconButton(this.homeLayer, 'HomeSettingsBtn', 74, -456, 94, 'textures/ui/icon_settings', () => {
            this.openSettingsOverlay();
        });
    }

    private showHomeScreen() {
        this.timerRunning = false;
        this.pauseLayer.active = false;
        this.winLayer.active = false;
        this.timeUpLayer.active = false;
        this.levelSelectLayer.active = false;
        this.settingsLayer.active = false;
        this.privacyLayer.active = false;
        this.homeLayer.active = true;
        this.refreshHomeScreen();
    }

    private refreshHomeScreen() {
        const curLv = LEVELS[Math.min(this.currentLevelIndex, LEVELS.length - 1)];
        this.homeTitleLabel.string = I18n.t('title');
        this.homePlayLabel.string = I18n.t('playContinue', { n: curLv.id });
        this.homeStarsLabel.string = `${this.getTotalStars()} / ${LEVELS.length * 3}`;
        this.homeThemeLabel.string = I18n.t(`theme_${curLv.theme}`);
        this.homeTitleLabel.updateRenderData(true);
        this.homePlayLabel.updateRenderData(true);
        this.homeStarsLabel.updateRenderData(true);
        this.homeThemeLabel.updateRenderData(true);

        const themeColors: [number, number, number][] = [
            [168, 212, 198], // travel mint
            [228, 174, 134], // bento wood
            [156, 196, 224], // fridge sky
            [236, 172, 186], // bakery blush
            [196, 174, 224], // vanity lavender
            [164, 208, 188], // stationery sage
        ];
        const unlockedThemes = Math.min(6, Math.floor(this.maxUnlockedIndex / 5) + 1);
        const curThemeIdx = Math.floor((curLv.id - 1) / 5) % 6;
        this.homeThemeDots.forEach((sp, idx) => {
            const c = themeColors[idx];
            const unlocked = idx < unlockedThemes;
            const isCur = idx === curThemeIdx;
            const sz = isCur ? 22 : 14;
            sp.node.getComponent(UITransform)!.setContentSize(sz, sz);
            sp.color = unlocked ? new Color(c[0], c[1], c[2], 255) : new Color(218, 208, 194, 180);
        });
    }

    private buildPauseOverlay() {
        const dimNode = this.makeNode('Dim', this.pauseLayer, 3000, 3000);
        this.addSolidBg(dimNode, new Color(56, 42, 32, 165));
        this.pauseLayer.getComponent(UITransform)!.setContentSize(3000, 3000);
        this.pauseLayer.on(Node.EventType.TOUCH_START, () => {});

        const card = this.makeNode('Card', this.pauseLayer, 600, 500);
        this.addRoundedCardBg(card, new Color(252, 247, 238, 255));

        const titleNode = this.makeNode('PauseTitle', card, 460, 72);
        titleNode.setPosition(0, 172, 0);
        this.pauseTitleLabel = titleNode.addComponent(Label);
        this.pauseTitleLabel.string = I18n.t('pauseTitle');
        this.pauseTitleLabel.fontSize = 44;
        this.pauseTitleLabel.lineHeight = 58;
        this.pauseTitleLabel.isBold = true;
        this.pauseTitleLabel.color = new Color(92, 74, 58, 255);

        const resumeBtn = this.createClayButton(card, 'ResumeBtn', 0, 56, 330, 102, 'textures/ui/btn_mint', I18n.t('resume'), 'textures/ui/icon_play', () => {
            this.pauseLayer.active = false;
            this.timerRunning = true;
        });
        this.pauseResumeLabel = resumeBtn.getComponentInChildren(Label)!;

        const resetBtn = this.createClayButton(card, 'PauseResetBtn', 0, -64, 330, 98, 'textures/ui/btn_coral', I18n.t('reset'), 'textures/ui/icon_reset', () => {
            this.pauseLayer.active = false;
            this.loadLevel(this.currentLevelIndex);
        });
        this.pauseResetLabel = resetBtn.getComponentInChildren(Label)!;

        const soundBtn = this.createClayIconButton(card, 'PauseSoundBtn', -76, -176, 92, 'textures/ui/icon_sound_on', () => {
            this.toggleSound();
        });
        this.soundIconSprite = soundBtn.getChildByName('Icon')!.getComponent(Sprite)!;

        this.createClayIconButton(card, 'PauseHomeBtn', 76, -176, 92, 'textures/ui/icon_home', () => {
            this.showHomeScreen();
        });
    }

    private openPauseOverlay() {
        if (this.winLayer.active || this.timeUpLayer.active || this.homeLayer.active) return;
        this.timerRunning = false;
        this.activeDrag = null;
        this.previewGraphics.clear();
        this.pauseLayer.active = true;
        this.pauseLayer.setScale(0.94, 0.94, 1);
        tween(this.pauseLayer).to(0.14, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' }).start();
    }

    private buildSettingsOverlay() {
        const dimNode = this.makeNode('Dim', this.settingsLayer, 3000, 3000);
        this.addSolidBg(dimNode, new Color(56, 42, 32, 165));
        this.settingsLayer.getComponent(UITransform)!.setContentSize(3000, 3000);
        this.settingsLayer.on(Node.EventType.TOUCH_START, () => {});

        const card = this.makeNode('Card', this.settingsLayer, 600, 520);
        this.addRoundedCardBg(card, new Color(252, 247, 238, 255));

        const titleNode = this.makeNode('SettingsTitle', card, 380, 68);
        titleNode.setPosition(0, 190, 0);
        this.settingsTitleLabel = titleNode.addComponent(Label);
        this.settingsTitleLabel.string = I18n.t('settingsTitle');
        this.settingsTitleLabel.fontSize = 42;
        this.settingsTitleLabel.lineHeight = 56;
        this.settingsTitleLabel.isBold = true;
        this.settingsTitleLabel.color = new Color(92, 74, 58, 255);

        this.createClayIconButton(card, 'SettingsCloseBtn', 236, 192, 80, 'textures/ui/icon_close', () => {
            this.settingsLayer.active = false;
        });

        const soundBtn = this.createClayButton(card, 'SetSoundBtn', 0, 74, 400, 96, 'textures/ui/btn_cream', I18n.t('soundOn'), 'textures/ui/icon_sound_on', () => {
            this.toggleSound();
            this.refreshSettingsLabels();
        });
        this.settingsSoundLabel = soundBtn.getComponentInChildren(Label)!;

        const langBtn = this.createClayButton(card, 'SetLangBtn', 0, -44, 400, 96, 'textures/ui/btn_cream', I18n.t('langName'), '', () => {
            I18n.cycleLang();
            this.refreshAllLocalizedText();
        });
        this.settingsLangLabel = langBtn.getComponentInChildren(Label)!;

        const privBtn = this.createClayButton(card, 'SetPrivacyBtn', 0, -162, 400, 96, 'textures/ui/btn_cream', I18n.t('privacyTitle'), 'textures/ui/icon_privacy', () => {
            this.openPrivacyOverlay();
        });
        this.settingsPrivacyLabel = privBtn.getComponentInChildren(Label)!;
    }

    private buildPrivacyOverlay() {
        const dimNode = this.makeNode('Dim', this.privacyLayer, 3000, 3000);
        this.addSolidBg(dimNode, new Color(56, 42, 32, 175));
        this.privacyLayer.getComponent(UITransform)!.setContentSize(3000, 3000);
        this.privacyLayer.on(Node.EventType.TOUCH_START, () => {});

        const card = this.makeNode('Card', this.privacyLayer, 620, 860);
        this.addRoundedCardBg(card, new Color(252, 247, 238, 255));

        const shieldNode = this.makeNode('Shield', card, 48, 48);
        shieldNode.setPosition(-126, 362, 0);
        const shieldSp = shieldNode.addComponent(Sprite);
        shieldSp.sizeMode = Sprite.SizeMode.CUSTOM;
        this.loadSprite('textures/ui/icon_privacy', (sf) => {
            if (shieldSp.isValid) shieldSp.spriteFrame = sf;
        });

        const titleNode = this.makeNode('PrivacyTitle', card, 340, 64);
        titleNode.setPosition(18, 362, 0);
        this.privacyTitleLabel = titleNode.addComponent(Label);
        this.privacyTitleLabel.string = I18n.t('privacyTitle');
        this.privacyTitleLabel.fontSize = 38;
        this.privacyTitleLabel.lineHeight = 52;
        this.privacyTitleLabel.isBold = true;
        this.privacyTitleLabel.color = new Color(92, 74, 58, 255);

        this.createClayIconButton(card, 'PrivacyCloseBtn', 246, 364, 80, 'textures/ui/icon_close', () => {
            this.privacyLayer.active = false;
        });

        // Clean recessed reading panel
        const panel = this.makeNode('ReadingPanel', card, 540, 560);
        panel.setPosition(0, 20, 0);
        this.addRoundedCardBg(panel, new Color(243, 235, 221, 255));

        const bodyNode = this.makeNode('PrivacyBody', panel, 488, 512);
        this.privacyBodyLabel = bodyNode.addComponent(Label);
        this.privacyBodyLabel.string = I18n.t('privacyBody');
        this.privacyBodyLabel.fontSize = 23;
        this.privacyBodyLabel.lineHeight = 33;
        this.privacyBodyLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
        this.privacyBodyLabel.verticalAlign = Label.VerticalAlign.TOP;
        this.privacyBodyLabel.enableWrapText = true;
        this.privacyBodyLabel.overflow = Label.Overflow.SHRINK;
        this.privacyBodyLabel.color = new Color(96, 76, 58, 255);

        const okBtn = this.createClayButton(card, 'PrivacyOkBtn', 0, -342, 310, 98, 'textures/ui/btn_mint', I18n.t(GameData.available ? 'dataOptions' : 'gotIt'), '', () => {
            if (!GameData.manage('https://auth.zhongbei.tech/legal/privacy?app=claypack&locale=en-US')) this.privacyLayer.active = false;
        });
        this.privacyGotItLabel = okBtn.getComponentInChildren(Label)!;
    }

    private openPrivacyOverlay() {
        this.privacyTitleLabel.string = I18n.t('privacyTitle');
        this.privacyBodyLabel.string = I18n.t('privacyBody');
        this.privacyGotItLabel.string = I18n.t(GameData.available ? 'dataOptions' : 'gotIt');
        this.privacyTitleLabel.updateRenderData(true);
        this.privacyBodyLabel.updateRenderData(true);
        this.privacyGotItLabel.updateRenderData(true);
        this.privacyLayer.active = true;
        this.privacyLayer.setScale(0.94, 0.94, 1);
        tween(this.privacyLayer).to(0.14, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' }).start();
    }

    private openSettingsOverlay() {
        this.privacyLayer.active = false;
        this.refreshSettingsLabels();
        this.settingsLayer.active = true;
    }

    private refreshSettingsLabels() {
        this.settingsTitleLabel.string = I18n.t('settingsTitle');
        this.settingsSoundLabel.string = AudioService.muted ? I18n.t('soundOff') : I18n.t('soundOn');
        this.settingsLangLabel.string = I18n.t('langName');
        this.settingsPrivacyLabel.string = I18n.t('privacyTitle');
        this.settingsTitleLabel.updateRenderData(true);
        this.settingsSoundLabel.updateRenderData(true);
        this.settingsLangLabel.updateRenderData(true);
        this.settingsPrivacyLabel.updateRenderData(true);
    }

    private refreshAllLocalizedText() {
        this.refreshSettingsLabels();
        this.refreshHomeScreen();
        this.refreshHud();
        if (this.hintBtnLabel) {
            this.hintBtnLabel.string = I18n.t('hint');
            this.hintBtnLabel.updateRenderData(true);
        }
        if (this.pauseTitleLabel) {
            this.pauseTitleLabel.string = I18n.t('pauseTitle');
            this.pauseTitleLabel.updateRenderData(true);
        }
        if (this.pauseResumeLabel) {
            this.pauseResumeLabel.string = I18n.t('resume');
            this.pauseResumeLabel.updateRenderData(true);
        }
        if (this.pauseResetLabel) {
            this.pauseResetLabel.string = I18n.t('reset');
            this.pauseResetLabel.updateRenderData(true);
        }
        if (this.tipLabel) {
            this.tipLabel.string = I18n.t('tapRotate');
            this.tipLabel.updateRenderData(true);
        }
        if (this.privacyBodyLabel) {
            this.privacyTitleLabel.string = I18n.t('privacyTitle');
            this.privacyBodyLabel.string = I18n.t('privacyBody');
            this.privacyGotItLabel.string = I18n.t(GameData.available ? 'dataOptions' : 'gotIt');
            this.privacyTitleLabel.updateRenderData(true);
            this.privacyBodyLabel.updateRenderData(true);
            this.privacyGotItLabel.updateRenderData(true);
        }
    }

    private buildWinOverlay() {
        const dimNode = this.makeNode('Dim', this.winLayer, 3000, 3000);
        this.addSolidBg(dimNode, new Color(56, 42, 32, 155));
        this.winLayer.getComponent(UITransform)!.setContentSize(3000, 3000);
        this.winLayer.on(Node.EventType.TOUCH_START, () => {});

        const card = this.makeNode('Card', this.winLayer, 600, 440);
        this.addRoundedCardBg(card, new Color(252, 247, 238, 255));

        // Celebration clay stars (1-3 dynamic earned stars)
        this.winStarNodes = [];
        [-106, 0, 106].forEach((sx, i) => {
            const starN = this.makeNode(`Star_${i}`, card, i === 1 ? 94 : 74, i === 1 ? 94 : 74);
            starN.setPosition(sx, i === 1 ? 156 : 140, 0);
            const sp = starN.addComponent(Sprite);
            sp.sizeMode = Sprite.SizeMode.CUSTOM;
            this.loadSprite('textures/ui/icon_star', (sf) => {
                if (sp.isValid) sp.spriteFrame = sf;
            });
            this.winStarNodes.push(starN);
        });

        const titleNode = this.makeNode('WinTitle', card, 520, 76);
        titleNode.setPosition(0, 52, 0);
        this.winTitleLabel = titleNode.addComponent(Label);
        this.winTitleLabel.string = I18n.t('clearTitle');
        this.winTitleLabel.fontSize = 46;
        this.winTitleLabel.isBold = true;
        this.winTitleLabel.color = new Color(92, 74, 58, 255);

        const themeHintNode = this.makeNode('WinThemeHint', card, 520, 42);
        themeHintNode.setPosition(0, -10, 0);
        this.winThemeHintLabel = themeHintNode.addComponent(Label);
        this.winThemeHintLabel.fontSize = 25;
        this.winThemeHintLabel.color = new Color(156, 126, 98, 255);

        const nextBtn = this.createClayButton(card, 'NextBtn', 0, -108, 300, 108, 'textures/ui/btn_mint', I18n.t('nextLevel'), '', () => {
            const next = (this.currentLevelIndex + 1) % LEVELS.length;
            this.loadLevel(next);
        });
        this.nextBtnLabel = nextBtn.getComponentInChildren(Label)!;
    }

    private buildTimeUpOverlay() {
        const dimNode = this.makeNode('Dim', this.timeUpLayer, 3000, 3000);
        this.addSolidBg(dimNode, new Color(56, 42, 32, 165));
        this.timeUpLayer.getComponent(UITransform)!.setContentSize(3000, 3000);
        this.timeUpLayer.on(Node.EventType.TOUCH_START, () => {});

        const card = this.makeNode('Card', this.timeUpLayer, 600, 420);
        this.addRoundedCardBg(card, new Color(252, 247, 238, 255));

        const titleNode = this.makeNode('TimeUpTitle', card, 500, 82);
        titleNode.setPosition(0, 114, 0);
        const titleLbl = titleNode.addComponent(Label);
        titleLbl.string = I18n.t('timeUpTitle');
        titleLbl.fontSize = 48;
        titleLbl.isBold = true;
        titleLbl.color = new Color(204, 96, 84, 255);

        // Rewarded Video +60s Continue button (preserves current board AND protects win streak!)
        this.createClayButton(card, 'AddTimeBtn', 0, -2, 310, 104, 'textures/ui/btn_coral', I18n.t('addTime'), 'textures/ui/icon_video', async () => {
            const ok = await AdService.showRewardedVideo('revive_time');
            if (!ok) {
                Toast.show(I18n.t('adLoading'));
                return;
            }
            this.usedReviveThisRun = true;
            this.remainingTime = 60;
            this.timeUpLayer.active = false;
            this.timerRunning = true;
            this.refreshTimerLabel();
        });

        // Reset button
        this.createClayButton(card, 'RetryBtn', 0, -120, 240, 86, 'textures/ui/btn_cream', I18n.t('reset'), '', () => {
            this.winStreak = 0;
            this.saveProgress();
            this.loadLevel(this.currentLevelIndex);
        });
    }

    private buildLevelSelectOverlay() {
        const dimNode = this.makeNode('Dim', this.levelSelectLayer, 3000, 3000);
        this.addSolidBg(dimNode, new Color(56, 42, 32, 165));
        this.levelSelectLayer.getComponent(UITransform)!.setContentSize(3000, 3000);
        this.levelSelectLayer.on(Node.EventType.TOUCH_START, () => {});

        const card = this.makeNode('Card', this.levelSelectLayer, 650, 830);
        this.addRoundedCardBg(card, new Color(252, 247, 238, 255));

        const titleNode = this.makeNode('Title', card, 400, 64);
        titleNode.setPosition(0, 348, 0);
        const tLbl = titleNode.addComponent(Label);
        tLbl.string = I18n.t('selectLevel');
        tLbl.fontSize = 40;
        tLbl.isBold = true;
        tLbl.color = new Color(92, 74, 58, 255);

        this.createClayIconButton(card, 'CloseSelect', 260, 348, 80, 'textures/ui/icon_close', () => {
            this.levelSelectLayer.active = false;
            this.timerRunning = !this.winLayer.active && !this.timeUpLayer.active;
        });

        this.levelGridContainer = this.makeNode('LevelGrid', card, 590, 560);
        this.levelGridContainer.setPosition(0, 16, 0);

        // Prev / Next page controls (20 levels per page -> 5 pages for 100 levels)
        this.createClayButton(card, 'PrevPage', -180, -338, 148, 80, 'textures/ui/btn_cream', '<', '', () => {
            const totalPages = Math.max(1, Math.ceil(LEVELS.length / 20));
            this.levelSelectPage = (this.levelSelectPage - 1 + totalPages) % totalPages;
            this.renderLevelSelectPage();
        });
        const pageNode = this.makeNode('PageLabel', card, 160, 54);
        pageNode.setPosition(0, -338, 0);
        this.levelPageLabel = pageNode.addComponent(Label);
        this.levelPageLabel.fontSize = 30;
        this.levelPageLabel.isBold = true;
        this.levelPageLabel.color = new Color(112, 92, 72, 255);
        this.createClayButton(card, 'NextPage', 180, -338, 148, 80, 'textures/ui/btn_cream', '>', '', () => {
            const totalPages = Math.max(1, Math.ceil(LEVELS.length / 20));
            this.levelSelectPage = (this.levelSelectPage + 1) % totalPages;
            this.renderLevelSelectPage();
        });
    }

    private openLevelSelect() {
        this.timerRunning = false;
        this.levelSelectPage = Math.floor(this.currentLevelIndex / 20);
        this.renderLevelSelectPage();
        this.levelSelectLayer.active = true;
    }

    private renderLevelSelectPage() {
        this.levelGridContainer.removeAllChildren();
        const perPage = 20;
        const totalPages = Math.max(1, Math.ceil(LEVELS.length / perPage));
        const startIdx = this.levelSelectPage * perPage;
        const endIdx = Math.min(LEVELS.length, startIdx + perPage);
        this.levelPageLabel.string = `${startIdx + 1} - ${endIdx}`;

        const cols = 4;
        const cellW = 142;
        const cellH = 104;
        for (let idx = startIdx; idx < endIdx; idx++) {
            const local = idx - startIdx;
            const c = local % cols;
            const r = Math.floor(local / cols);
            const bx = -((cols - 1) * cellW) / 2 + c * cellW;
            const by = 212 - r * cellH;
            const isLocked = idx > this.maxUnlockedIndex;
            const isCur = idx === this.currentLevelIndex;
            const isCleared = idx < this.maxUnlockedIndex;
            const bgPath = isLocked
                ? 'textures/ui/btn_cream'
                : isCur
                    ? 'textures/ui/btn_coral'
                    : isCleared
                        ? 'textures/ui/btn_mint'
                        : 'textures/ui/btn_cream';
            const btn = this.createClayButton(
                this.levelGridContainer,
                `LvBtn_${idx}`,
                bx,
                by,
                126,
                80,
                bgPath,
                `${idx + 1}`,
                isLocked ? 'textures/ui/icon_lock' : '',
                () => {
                    if (isLocked) {
                        AudioService.playReject();
                        HapticsKit.impact('warning');
                        const origX = bx;
                        tween(btn)
                            .to(0.04, { position: new Vec3(origX - 6, by, 0) })
                            .to(0.05, { position: new Vec3(origX + 6, by, 0) })
                            .to(0.04, { position: new Vec3(origX, by, 0) })
                            .start();
                        Toast.show(I18n.t('levelLocked'));
                        return;
                    }
                    this.levelSelectLayer.active = false;
                    this.loadLevel(idx);
                },
            );
            if (isLocked) {
                const op = btn.addComponent(UIOpacity);
                op.opacity = 150;
            }
        }
    }

    private createClayButton(
        parent: Node,
        name: string,
        x: number,
        y: number,
        w: number,
        h: number,
        bgSpritePath: string,
        text: string,
        iconPath: string,
        onClick: () => void,
    ): Node {
        const btn = this.makeNode(name, parent, w, h);
        btn.setPosition(x, y, 0);

        // True aspect-preserving 3-slice pill: scale height uniformly to h so semicircular clay endcaps stay 100% round!
        const bgNode = this.makeNode('Bg', btn, w, h);
        const bgSp = bgNode.addComponent(Sprite);
        bgSp.type = Sprite.Type.SLICED;
        bgSp.sizeMode = Sprite.SizeMode.CUSTOM;
        this.loadSprite(bgSpritePath, (sf) => {
            if (bgSp.isValid) {
                const origH = sf.originalSize.height || 238;
                const origW = sf.originalSize.width || 422;
                const s = h / origH;
                const cap = Math.round(origH * 0.48);
                sf.insetLeft = Math.min(cap, Math.floor(origW * 0.42));
                sf.insetRight = sf.insetLeft;
                sf.insetTop = 0;
                sf.insetBottom = 0;
                bgNode.setScale(s, s, 1);
                bgNode.getComponent(UITransform)!.setContentSize(Math.max(origW, w / s), origH);
                bgSp.spriteFrame = sf;
            }
        });

        if (iconPath) {
            const iconNode = this.makeNode('Icon', btn, 36, 36);
            iconNode.setPosition(-w * 0.30, 2, 0);
            const iconSp = iconNode.addComponent(Sprite);
            iconSp.sizeMode = Sprite.SizeMode.CUSTOM;
            this.loadSprite(iconPath, (sf) => {
                if (iconSp.isValid) iconSp.spriteFrame = sf;
            });
        }

        const lblNode = this.makeNode('Label', btn, w - (iconPath ? 74 : 32), h);
        lblNode.setPosition(iconPath ? 20 : 0, 2, 0);
        const lbl = lblNode.addComponent(Label);
        lbl.string = text;
        lbl.fontSize = 26;
        lbl.lineHeight = 36;
        lbl.isBold = true;
        // High-contrast chocolate-brown text on light cream clay buttons; crisp white on mint/coral!
        lbl.color = bgSpritePath.includes('btn_cream')
            ? new Color(92, 72, 54, 255)
            : new Color(255, 255, 255, 255);

        btn.on(Node.EventType.TOUCH_END, () => {
            this.ensureBgmStarted();
            tween(btn).to(0.06, { scale: new Vec3(0.92, 0.92, 1) }).to(0.09, { scale: new Vec3(1, 1, 1) }).start();
            onClick();
        });
        return btn;
    }

    private createClayIconButton(parent: Node, name: string, x: number, y: number, size: number, iconPath: string, onClick: () => void): Node {
        const btn = this.makeNode(name, parent, size, size);
        btn.setPosition(x, y, 0);

        const bgSp = btn.addComponent(Sprite);
        bgSp.sizeMode = Sprite.SizeMode.CUSTOM;
        this.loadSprite('textures/ui/btn_circle', (sf) => {
            if (bgSp.isValid) bgSp.spriteFrame = sf;
        });

        const iconNode = this.makeNode('Icon', btn, size * 0.56, size * 0.56);
        const iconSp = iconNode.addComponent(Sprite);
        iconSp.sizeMode = Sprite.SizeMode.CUSTOM;
        this.loadSprite(iconPath, (sf) => {
            if (iconSp.isValid) iconSp.spriteFrame = sf;
        });

        btn.on(Node.EventType.TOUCH_END, () => {
            this.ensureBgmStarted();
            tween(btn).to(0.06, { scale: new Vec3(0.9, 0.9, 1) }).to(0.09, { scale: new Vec3(1, 1, 1) }).start();
            onClick();
        });
        return btn;
    }

    private toggleSound() {
        AudioService.muted = !AudioService.muted;
        if (this.bgmSource) {
            if (AudioService.muted) {
                this.bgmSource.pause();
            } else {
                this.bgmSource.play();
                this.bgmStarted = true;
            }
        }
        const iconPath = AudioService.muted ? 'textures/ui/icon_sound_off' : 'textures/ui/icon_sound_on';
        this.loadSprite(iconPath, (sf) => {
            if (this.soundIconSprite?.isValid) this.soundIconSprite.spriteFrame = sf;
        });
    }

    private loadLevel(index: number) {
        this.currentLevelIndex = index;
        this.saveProgress();
        this.level = LEVELS[index];
        AnalyticsService.logEvent('level_start', {
            level_id: this.level.id,
            theme: this.level.theme,
        });
        this.grid = new GridModel(this.level, ITEM_CATALOG);
        this.winLayer.active = false;
        this.timeUpLayer.active = false;
        this.levelSelectLayer.active = false;
        this.pauseLayer.active = false;
        this.homeLayer.active = false;
        this.settingsLayer.active = false;
        this.remainingTime = this.level.timeLimit;
        this.timerRunning = true;
        this.usedReviveThisRun = false;
        this.comboCount = 0;
        this.lastSnapTime = 0;
        this.activeDrag = null;
        this.previewGraphics.clear();
        this.piecesLayer.removeAllChildren();
        this.dragLayer.removeAllChildren();
        this.boardLayer.removeAllChildren();
        this.pieceViews.clear();

        // Compute grid pixel geometry inside the suitcase inner packing floor
        const innerW = this.boardSize * this.level.innerRect.w;
        const innerH = this.boardSize * this.level.innerRect.h;
        this.cellSize = Math.min(innerW / this.level.cols, innerH / this.level.rows);

        const totalGridW = this.cellSize * this.level.cols;
        const totalGridH = this.cellSize * this.level.rows;
        const innerCenterX = (this.level.innerRect.x + this.level.innerRect.w / 2 - 0.5) * this.boardSize;
        const innerCenterY = this.boardCenterY + (0.5 - (this.level.innerRect.y + this.level.innerRect.h / 2)) * this.boardSize;

        // Top-left corner of cell (0,0) in root coordinates (y goes down for grid rows)
        this.gridOriginX = innerCenterX - totalGridW / 2;
        this.gridOriginY = innerCenterY + totalGridH / 2;

        // Load empty clay suitcase sprite
        const boxNode = this.makeNode('ContainerSprite', this.boardLayer, this.boardSize, this.boardSize);
        const boxSp = boxNode.addComponent(Sprite);
        boxSp.sizeMode = Sprite.SizeMode.CUSTOM;
        this.loadSprite(this.level.containerSprite, (sf) => {
            if (boxSp.isValid) boxSp.spriteFrame = sf;
        });

        this.drawSubtleGridGuide();
        this.spawnFixedObstacles();
        this.spawnPieces();
        this.refreshHud();
        this.refreshTimerLabel();
    }

    private drawSubtleGridGuide() {
        const g = this.gridGuideGraphics;
        g.clear();

        // Collect cells already covered by decorative fixedItems so we only draw molded clay dividers on empty carved cutouts
        const fixedCovered = new Set<string>();
        for (const fix of this.level.fixedItems || []) {
            const def = ITEM_CATALOG[fix.itemKey];
            if (!def) continue;
            for (const c of rotateCells(def.cells, fix.rot)) {
                fixedCovered.add(`${fix.x + c.x},${fix.y + c.y}`);
            }
        }

        const dividerPalette: Record<string, [number, number, number]> = {
            travel: [226, 214, 196],
            bento: [228, 214, 194],
            fridge: [188, 212, 230],
            bakery: [242, 208, 216],
            vanity: [216, 202, 234],
            stationery: [198, 224, 212],
        };
        const rgb = dividerPalette[this.level.theme] || [226, 214, 196];

        for (let r = 0; r < this.level.rows; r++) {
            for (let c = 0; c < this.level.cols; c++) {
                const x = this.gridOriginX + c * this.cellSize;
                const y = this.gridOriginY - (r + 1) * this.cellSize;
                if (this.grid.isBlocked(c, r)) {
                    if (!fixedCovered.has(`${c},${r}`)) {
                        // Molded 3D polymer clay cutout divider (carves shaped boards organically without ugly X marks!)
                        const pad = 4;
                        g.fillColor = new Color(Math.max(0, rgb[0] - 28), Math.max(0, rgb[1] - 26), Math.max(0, rgb[2] - 24), 235);
                        g.roundRect(x + pad, y + pad - 4, this.cellSize - pad * 2, this.cellSize - pad * 2, 12);
                        g.fill();
                        g.fillColor = new Color(rgb[0], rgb[1], rgb[2], 242);
                        g.roundRect(x + pad, y + pad, this.cellSize - pad * 2, this.cellSize - pad * 2, 12);
                        g.fill();
                        g.strokeColor = new Color(255, 250, 244, 140);
                        g.lineWidth = 2;
                        g.roundRect(x + pad + 4, y + pad + 4, this.cellSize - (pad + 4) * 2, this.cellSize - (pad + 4) * 2, 9);
                        g.stroke();
                    }
                    continue;
                }
                g.strokeColor = new Color(168, 146, 122, 42);
                g.lineWidth = 2;
                g.roundRect(x + 3, y + 3, this.cellSize - 6, this.cellSize - 6, 8);
                g.stroke();
            }
        }
    }

    /** Render fixed unmovable clay items (strapped inside the suitcase) over blocked obstacle cells. */
    private spawnFixedObstacles() {
        for (const fix of this.level.fixedItems || []) {
            const def = ITEM_CATALOG[fix.itemKey];
            if (!def) continue;
            const baseBounds = getCellsBounds(def.cells);
            const pxW = baseBounds.w * this.cellSize;
            const pxH = baseBounds.h * this.cellSize;

            const fNode = this.makeNode(`Fixed_${fix.itemKey}`, this.piecesLayer, pxW, pxH);
            fNode.setPosition(this.gridToWorldCenter(fix.itemKey, fix.x, fix.y, fix.rot));
            fNode.angle = -fix.rot * 90;

            // Warm clay tile backing
            const tileNode = this.makeNode('TileBacking', fNode, pxW, pxH);
            this.drawPolyominoTile(tileNode, def.cells, baseBounds.w, baseBounds.h, [224, 212, 198]);

            // Fixed clay item sprite
            const visW = pxW * 0.86;
            const visH = pxH * 0.86;
            const spNode = this.makeNode('Sprite', fNode, visW, visH);
            const sp = spNode.addComponent(Sprite);
            sp.sizeMode = Sprite.SizeMode.CUSTOM;
            this.loadSprite(def.spritePath, (sf) => {
                if (!sp.isValid) return;
                const origW = sf.originalSize.width || visW;
                const origH = sf.originalSize.height || visH;
                const fit = Math.min(visW / origW, visH / origH);
                spNode.getComponent(UITransform)!.setContentSize(origW * fit, origH * fit);
                sp.spriteFrame = sf;
            });

            // Subtle cream luggage strap & brass clasp across the fixed item so player sees it's strapped down
            const strap = this.makeNode('Strap', fNode, pxW, pxH).addComponent(Graphics);
            strap.fillColor = new Color(214, 196, 172, 225);
            strap.roundRect(-pxW * 0.44, -8, pxW * 0.88, 16, 6);
            strap.fill();
            strap.fillColor = new Color(184, 152, 108, 255);
            strap.roundRect(-12, -11, 24, 22, 5);
            strap.fill();
        }
    }

    private spawnPieces() {
        const count = this.level.pieces.length;
        const cols = count <= 8 ? 4 : count <= 12 ? 5 : 6;
        const rows = Math.ceil(count / cols);
        const slotW = 660 / cols;
        const slotH = 390 / Math.max(2, rows);

        this.level.pieces.forEach((spec, idx) => {
            const def = ITEM_CATALOG[spec.itemKey];
            const col = idx % cols;
            const row = Math.floor(idx / cols);
            const homeX = -330 + slotW * (col + 0.5);
            const homeY = -375 + (rows - 1 - row - (rows - 1) / 2) * slotH;

            const baseBounds = getCellsBounds(def.cells);
            const pxW = baseBounds.w * this.cellSize;
            const pxH = baseBounds.h * this.cellSize;

            const homeScale = Math.min((slotW - 22) / Math.max(pxW, pxH), (slotH - 18) / Math.max(pxW, pxH), 0.72);

            const pNode = this.makeNode(`Piece_${spec.id}`, this.piecesLayer, pxW, pxH);
            pNode.setPosition(homeX, homeY, 0);
            pNode.setScale(homeScale, homeScale, 1);
            pNode.angle = -spec.initialRot * 90;

            // For individual items, draw connected pastel clay tile backing.
            // For sculpted clay mini-tray blocks (hasBuiltInTray), the artwork itself IS the 3D clay tray!
            if (!def.hasBuiltInTray) {
                const tileNode = this.makeNode('TileBacking', pNode, pxW, pxH);
                this.drawPolyominoTile(tileNode, def.cells, baseBounds.w, baseBounds.h, ITEM_TILE_COLORS[spec.itemKey] || [242, 234, 220], !!spec.lockedRot);
            }

            // Soft dynamic lift shadow + full-coverage sculpted clay sprite (fit-contain, zero distortion)
            const inset = def.hasBuiltInTray ? 0.97 : 0.9;
            const visW = pxW * inset;
            const visH = pxH * inset;
            const shadowNode = this.makeNode('Shadow', pNode, visW, visH);
            shadowNode.setPosition(4, -6, 0);
            const shadowSp = shadowNode.addComponent(Sprite);
            shadowSp.sizeMode = Sprite.SizeMode.CUSTOM;
            shadowSp.color = new Color(65, 48, 34, 58);
            const shadowOp = shadowNode.addComponent(UIOpacity);
            shadowOp.opacity = 55;

            const spNode = this.makeNode('Sprite', pNode, visW, visH);

            // If rotation is locked, mount our polymer clay padlock Sprite cleanly centered in cell[0]
            if (spec.lockedRot && def.cells.length > 0) {
                const c0 = def.cells[0];
                const lx = -(baseBounds.w * this.cellSize) / 2 + (c0.x + 0.5) * this.cellSize;
                const ly = (baseBounds.h * this.cellSize) / 2 - (c0.y + 0.5) * this.cellSize;
                const badgeSize = Math.max(34, Math.min(44, this.cellSize * 0.48));
                const lockNode = this.makeNode('LockBadge', pNode, badgeSize, badgeSize);
                lockNode.setPosition(lx, ly, 0);
                // Counter-rotate so the clay padlock always stays upright!
                lockNode.angle = spec.initialRot * 90;
                const lockSp = lockNode.addComponent(Sprite);
                lockSp.sizeMode = Sprite.SizeMode.CUSTOM;
                this.loadSprite('textures/ui/icon_lock', (sf) => {
                    if (lockSp.isValid) lockSp.spriteFrame = sf;
                });
            }
            const sp = spNode.addComponent(Sprite);
            sp.sizeMode = Sprite.SizeMode.CUSTOM;

            this.loadSprite(def.spritePath, (sf) => {
                if (sp.isValid) {
                    const origW = sf.originalSize.width || visW;
                    const origH = sf.originalSize.height || visH;
                    const fit = Math.min(visW / origW, visH / origH);
                    const fw = origW * fit;
                    const fh = origH * fit;
                    spNode.getComponent(UITransform)!.setContentSize(fw, fh);
                    shadowNode.getComponent(UITransform)!.setContentSize(fw, fh);
                    sp.spriteFrame = sf;
                    shadowSp.spriteFrame = sf;
                }
            });

            const pv: PieceView = {
                spec,
                node: pNode,
                spriteNode: spNode,
                shadowNode,
                rot: spec.initialRot,
                homePos: new Vec3(homeX, homeY, 0),
                homeScale,
                isPlaced: false,
            };
            this.pieceViews.set(spec.id, pv);
        });
    }

    private drawPolyominoTile(tileNode: Node, cells: { x: number; y: number }[], bw: number, bh: number, rgb: [number, number, number], lockedRot = false) {
        const g = tileNode.addComponent(Graphics);
        const cs = this.cellSize;
        const ox = -(bw * cs) / 2;
        const oy = (bh * cs) / 2;
        const pad = 4;
        const rad = 14;
        const cellSet = new Set(cells.map(c => `${c.x},${c.y}`));

        const drawConnected = (offsetY: number, color: Color) => {
            g.fillColor = color;
            for (const c of cells) {
                const x = ox + c.x * cs;
                const y = oy - (c.y + 1) * cs + offsetY;
                g.roundRect(x + pad, y + pad, cs - pad * 2, cs - pad * 2, rad);
                g.fill();
                // Bridge right neighbor into one cohesive clay piece
                if (cellSet.has(`${c.x + 1},${c.y}`)) {
                    g.rect(x + cs - pad - rad, y + pad, (pad + rad) * 2, cs - pad * 2);
                    g.fill();
                }
                // Bridge bottom neighbor into one cohesive clay piece
                if (cellSet.has(`${c.x},${c.y + 1}`)) {
                    g.rect(x + pad, y - pad - rad, cs - pad * 2, (pad + rad) * 2);
                    g.fill();
                }
            }
        };

        // 1. Subtle 3D polymer clay bevel thickness underneath
        const rimColor = new Color(Math.max(0, rgb[0] - 28), Math.max(0, rgb[1] - 26), Math.max(0, rgb[2] - 24), 245);
        drawConnected(-5, rimColor);

        // 2. Main soft pastel clay tile top surface
        const topColor = new Color(rgb[0], rgb[1], rgb[2], 242);
        drawConnected(0, topColor);

        // 3. Subtle cell subdivision insets so player reads exact grid units instantly
        g.strokeColor = lockedRot
            ? new Color(188, 128, 72, 185)
            : new Color(Math.max(0, rgb[0] - 22), Math.max(0, rgb[1] - 20), Math.max(0, rgb[2] - 18), 95);
        g.lineWidth = lockedRot ? 3 : 2;
        for (const c of cells) {
            const x = ox + c.x * cs;
            const y = oy - (c.y + 1) * cs;
            g.roundRect(x + pad + 4, y + pad + 4, cs - (pad + 4) * 2, cs - (pad + 4) * 2, rad - 3);
            g.stroke();
        }
    }

    /** Brief floating pill toast near a tapped locked piece so players immediately know why it won't rotate. */
    private showMiniToast(text: string, pos: Vec3) {
        const toast = this.makeNode('MiniToast', this.dragLayer, 230, 44);
        const clampedX = Math.max(-230, Math.min(230, pos.x));
        toast.setPosition(clampedX, pos.y + 72, 0);
        const bg = toast.addComponent(Graphics);
        bg.fillColor = new Color(82, 58, 38, 230);
        bg.roundRect(-115, -22, 230, 44, 22);
        bg.fill();
        const lblNode = this.makeNode('Lbl', toast, 220, 40);
        const lbl = lblNode.addComponent(Label);
        lbl.string = text;
        lbl.fontSize = 21;
        lbl.isBold = true;
        lbl.color = new Color(255, 246, 230, 255);
        const op = toast.addComponent(UIOpacity);
        op.opacity = 255;
        tween(toast)
            .by(0.85, { position: new Vec3(0, 26, 0) }, { easing: 'quadOut' })
            .call(() => toast.destroy())
            .start();
        tween(op).delay(0.45).to(0.4, { opacity: 0 }).start();
    }

    /**
     * Fuzzy nearest-piece picker so small items in the bottom tray or tight board corners
     * are effortless to grab even if the player's finger lands slightly outside the sprite.
     */
    private pickNearestPiece(localPos: Vec3): PieceView | null {
        let bestPv: PieceView | null = null;
        let bestDist = Infinity;
        let bestCenterDist = Infinity;
        let bestCells = Infinity;

        for (const pv of this.pieceViews.values()) {
            const prevState = this.grid.getPlaced(pv.spec.id);
            if (prevState?.lockedByHint) continue;

            const def = ITEM_CATALOG[pv.spec.itemKey];
            if (!def) continue;
            const rotCells = rotateCells(def.cells, pv.rot);
            const bounds = getCellsBounds(rotCells);
            const scaleX = Math.abs(pv.node.scale.x) || 1;
            const scaleY = Math.abs(pv.node.scale.y) || 1;
            const cellW = this.cellSize * scaleX;
            const cellH = this.cellSize * scaleY;
            const cx = pv.node.position.x;
            const cy = pv.node.position.y;

            let minCellDist = Infinity;
            for (const c of rotCells) {
                const cellCx = cx + (c.x + 0.5 - bounds.w / 2) * cellW;
                const cellCy = cy - (c.y + 0.5 - bounds.h / 2) * cellH;
                const cdx = Math.max(0, Math.abs(localPos.x - cellCx) - cellW / 2);
                const cdy = Math.max(0, Math.abs(localPos.y - cellCy) - cellH / 2);
                const d = Math.hypot(cdx, cdy);
                if (d < minCellDist) minCellDist = d;
            }

            // Generous grab tolerance in the bottom tray; moderate tolerance on the board
            const maxTol = pv.isPlaced ? 28 : 78;
            if (minCellDist > maxTol) continue;

            const centerDist = Math.hypot(localPos.x - cx, localPos.y - cy);
            const isBetter =
                minCellDist < bestDist - 0.5 ||
                (Math.abs(minCellDist - bestDist) <= 0.5 &&
                    (rotCells.length < bestCells ||
                        (rotCells.length === bestCells && centerDist < bestCenterDist)));

            if (isBetter) {
                bestPv = pv;
                bestDist = minCellDist;
                bestCenterDist = centerDist;
                bestCells = rotCells.length;
            }
        }
        return bestPv;
    }

    private bindBoardTouchEvents() {
        const uiTf = this.touchCaptureNode.getComponent(UITransform)!;

        this.touchCaptureNode.on(Node.EventType.TOUCH_START, (e: EventTouch) => {
            if (
                this.winLayer.active ||
                this.timeUpLayer.active ||
                this.pauseLayer.active ||
                this.homeLayer.active ||
                this.settingsLayer.active ||
                this.levelSelectLayer.active ||
                this.privacyLayer.active
            ) {
                return;
            }

            const uiLoc = e.getUILocation();
            const localPos = uiTf.convertToNodeSpaceAR(new Vec3(uiLoc.x, uiLoc.y, 0));
            const pv = this.pickNearestPiece(localPos);
            if (!pv) return;

            const prevState = this.grid.getPlaced(pv.spec.id);
            if (prevState?.lockedByHint) return;

            AudioService.playPickup();
            HapticsKit.impact('light');
            this.ensureBgmStarted();
            const wasPlaced = !!prevState;
            const prevGridX = prevState ? prevState.x : -1;
            const prevGridY = prevState ? prevState.y : -1;
            const prevRot = pv.rot;

            if (wasPlaced) {
                this.grid.remove(pv.spec.id);
                pv.isPlaced = false;
                this.refreshHud();
            }

            pv.node.parent = this.dragLayer;
            const shadowOp = pv.shadowNode.getComponent(UIOpacity);
            if (shadowOp) shadowOp.opacity = 160;
            tween(pv.node).to(0.08, { scale: new Vec3(1.07, 1.07, 1) }).start();

            const startNodePos = pv.node.position.clone();
            this.activeDrag = {
                pv,
                startWorld: uiLoc.clone(),
                startNodePos,
                lastRawPos: startNodePos.clone(),
                lastSnapKey: '',
                moved: false,
                wasPlaced,
                prevGridX,
                prevGridY,
                prevRot,
            };
        });

        this.touchCaptureNode.on(Node.EventType.TOUCH_MOVE, (e: EventTouch) => {
            if (!this.activeDrag) return;
            const drag = this.activeDrag;
            const pv = drag.pv;
            const cur = e.getUILocation();
            const dx = cur.x - drag.startWorld.x;
            const dy = cur.y - drag.startWorld.y;
            if (Math.hypot(dx, dy) > 12) drag.moved = true;

            if (drag.moved) {
                const liftOffsetY = 65;
                const rawPos = new Vec3(
                    drag.startNodePos.x + dx,
                    drag.startNodePos.y + dy + liftOffsetY,
                    0,
                );
                drag.lastRawPos.set(rawPos);

                const snap = this.findBestSnapTarget(pv, rawPos);
                if (snap && snap.valid) {
                    // Strong magnetic pull toward the locked slot so the piece feels drawn in
                    const maxR = this.cellSize * 1.38;
                    const closeness = Math.max(0, Math.min(1, 1 - snap.dist / maxR));
                    const pull = 0.28 + 0.36 * closeness;
                    pv.node.setPosition(
                        rawPos.x + (snap.worldCenter.x - rawPos.x) * pull,
                        rawPos.y + (snap.worldCenter.y - rawPos.y) * pull,
                        0,
                    );
                    const snapKey = `${snap.gx},${snap.gy}`;
                    if (snapKey !== drag.lastSnapKey) {
                        drag.lastSnapKey = snapKey;
                        AudioService.playHoverSnap();
                        HapticsKit.impact('light');
                    }
                } else {
                    pv.node.setPosition(rawPos);
                    drag.lastSnapKey = '';
                }
                this.updateSnapPreview(pv, snap);
            }
        });

        const finishTouch = () => {
            if (!this.activeDrag) return;
            const drag = this.activeDrag;
            const pv = drag.pv;
            this.activeDrag = null;
            this.previewGraphics.clear();

            const shadowOp = pv.shadowNode.getComponent(UIOpacity);
            if (shadowOp) shadowOp.opacity = 55;

            // Tap without dragging -> rotate 90° clockwise (unless rotation is locked!)
            if (!drag.moved) {
                if (pv.spec.lockedRot) {
                    AudioService.playReject();
                    HapticsKit.impact('warning');
                    const curPos = drag.wasPlaced
                        ? this.gridToWorldCenter(pv.spec.itemKey, drag.prevGridX, drag.prevGridY, pv.rot)
                        : pv.homePos;
                    if (drag.wasPlaced) {
                        this.grid.place(pv.spec.id, pv.spec.itemKey, drag.prevGridX, drag.prevGridY, pv.rot);
                        pv.isPlaced = true;
                    }
                    pv.node.parent = this.piecesLayer;
                    const targetScale = drag.wasPlaced ? 1.0 : pv.homeScale;
                    tween(pv.node)
                        .to(0.04, { position: new Vec3(curPos.x - 6, curPos.y, 0), scale: new Vec3(targetScale, targetScale, 1) })
                        .to(0.05, { position: new Vec3(curPos.x + 6, curPos.y, 0) })
                        .to(0.04, { position: curPos })
                        .start();
                    this.showMiniToast(I18n.t('lockedNoRotate'), curPos);
                    this.refreshHud();
                    return;
                }
                AudioService.playRotate();
                HapticsKit.impact('light');
                const nextRot = (pv.rot + 1) % 4;
                if (drag.wasPlaced) {
                    // Try rotating in place; if blocked, return to tray rotated
                    pv.rot = nextRot;
                    if (this.grid.place(pv.spec.id, pv.spec.itemKey, drag.prevGridX, drag.prevGridY, nextRot)) {
                        this.snapPieceToGrid(pv, drag.prevGridX, drag.prevGridY, nextRot);
                    } else {
                        this.returnPieceHome(pv);
                    }
                } else {
                    pv.rot = nextRot;
                    pv.node.parent = this.piecesLayer;
                    tween(pv.node)
                        .to(0.11, { angle: -pv.rot * 90, scale: new Vec3(pv.homeScale, pv.homeScale, 1) }, { easing: 'backOut' })
                        .start();
                }
                this.refreshHud();
                return;
            }

            // Drag release -> strong magnetic snap to nearest valid slot
            const snap = this.findBestSnapTarget(pv, drag.lastRawPos);
            if (snap && snap.valid && this.grid.place(pv.spec.id, pv.spec.itemKey, snap.gx, snap.gy, pv.rot)) {
                const nowMs = Date.now();
                this.comboCount = nowMs - this.lastSnapTime <= 2800 ? this.comboCount + 1 : 0;
                this.lastSnapTime = nowMs;
                const def = ITEM_CATALOG[pv.spec.itemKey];
                AudioService.playSnap(def.material, this.comboCount);
                HapticsKit.impact('medium');
                this.snapPieceToGrid(pv, snap.gx, snap.gy, pv.rot);
                this.refreshHud();
                this.checkWin();
            } else {
                AudioService.playReject();
                HapticsKit.impact('warning');
                this.returnPieceHome(pv);
                this.refreshHud();
            }
        };

        this.touchCaptureNode.on(Node.EventType.TOUCH_END, finishTouch);
        this.touchCaptureNode.on(Node.EventType.TOUCH_CANCEL, finishTouch);
    }

    /**
     * Multi-cell magnetic search: finds the nearest valid grid placement within 1.38 cells
     * so pieces effortlessly pull into open pockets near walls or neighboring items.
     */
    private findBestSnapTarget(
        pv: PieceView,
        rawPos: Vec3,
    ): { gx: number; gy: number; valid: boolean; worldCenter: Vec3; dist: number } | null {
        const def = ITEM_CATALOG[pv.spec.itemKey];
        const rotCells = rotateCells(def.cells, pv.rot);
        const bounds = getCellsBounds(rotCells);
        const pieceW = bounds.w * this.cellSize;
        const pieceH = bounds.h * this.cellSize;

        const topLeftX = rawPos.x - pieceW / 2;
        const topLeftY = rawPos.y + pieceH / 2;

        const fx = (topLeftX - this.gridOriginX) / this.cellSize;
        const fy = (this.gridOriginY - topLeftY) / this.cellSize;

        // If dragged far away (e.g. back down into the tray), do not snap
        const boardMargin = 1.65;
        if (
            fx < -boardMargin ||
            fy < -boardMargin ||
            fx > this.level.cols - bounds.w + boardMargin ||
            fy > this.level.rows - bounds.h + boardMargin
        ) {
            return null;
        }

        const magnetRadius = this.cellSize * 1.38;
        let bestGx = -1;
        let bestGy = -1;
        let bestDist = Infinity;
        let bestCenter: Vec3 | null = null;

        const maxGx = this.level.cols - bounds.w;
        const maxGy = this.level.rows - bounds.h;
        for (let gy = 0; gy <= maxGy; gy++) {
            for (let gx = 0; gx <= maxGx; gx++) {
                if (!this.grid.canPlace(pv.spec.id, pv.spec.itemKey, gx, gy, pv.rot)) continue;
                const wc = this.gridToWorldCenter(pv.spec.itemKey, gx, gy, pv.rot);
                const d = Math.hypot(rawPos.x - wc.x, rawPos.y - wc.y);
                if (d <= magnetRadius && d < bestDist) {
                    bestDist = d;
                    bestGx = gx;
                    bestGy = gy;
                    bestCenter = wc;
                }
            }
        }

        if (bestCenter) {
            return { gx: bestGx, gy: bestGy, valid: true, worldCenter: bestCenter, dist: bestDist };
        }

        // Fallback invalid preview at nearest rounded cell when hovering directly over occupied cells
        const rgx = Math.round(fx);
        const rgy = Math.round(fy);
        if (rgx < -1 || rgy < -1 || rgx > this.level.cols || rgy > this.level.rows) return null;
        return {
            gx: rgx,
            gy: rgy,
            valid: false,
            worldCenter: this.gridToWorldCenter(pv.spec.itemKey, rgx, rgy, pv.rot),
            dist: Infinity,
        };
    }

    private updateSnapPreview(
        pv: PieceView,
        cand: { gx: number; gy: number; valid: boolean } | null,
    ) {
        const g = this.previewGraphics;
        g.clear();
        if (!cand) return;

        const def = ITEM_CATALOG[pv.spec.itemKey];
        const cells = rotateCells(def.cells, pv.rot);
        const ok = cand.valid;
        g.fillColor = ok ? new Color(102, 206, 144, 138) : new Color(235, 112, 102, 118);
        g.strokeColor = ok ? new Color(255, 255, 255, 210) : new Color(255, 224, 220, 150);
        g.lineWidth = ok ? 3 : 2;

        for (const c of cells) {
            const tx = cand.gx + c.x;
            const ty = cand.gy + c.y;
            if (tx < 0 || tx >= this.level.cols || ty < 0 || ty >= this.level.rows) continue;
            const px = this.gridOriginX + tx * this.cellSize;
            const py = this.gridOriginY - (ty + 1) * this.cellSize;
            g.roundRect(px + 4, py + 4, this.cellSize - 8, this.cellSize - 8, 11);
            g.fill();
            g.stroke();
        }
    }

    private gridToWorldCenter(itemKey: string, gx: number, gy: number, rot: number): Vec3 {
        const def = ITEM_CATALOG[itemKey];
        const bounds = getCellsBounds(rotateCells(def.cells, rot));
        const cx = this.gridOriginX + (gx + bounds.w / 2) * this.cellSize;
        const cy = this.gridOriginY - (gy + bounds.h / 2) * this.cellSize;
        return new Vec3(cx, cy, 0);
    }

    private snapPieceToGrid(pv: PieceView, gx: number, gy: number, rot: number) {
        pv.isPlaced = true;
        pv.rot = rot;
        pv.node.parent = this.piecesLayer;
        const target = this.gridToWorldCenter(pv.spec.itemKey, gx, gy, rot);
        tween(pv.node)
            .to(0.085, { position: target, angle: -rot * 90, scale: new Vec3(1.08, 0.94, 1) }, { easing: 'quadOut' })
            .to(0.075, { scale: new Vec3(0.97, 1.04, 1) }, { easing: 'quadInOut' })
            .to(0.07, { scale: new Vec3(1.0, 1.0, 1) }, { easing: 'backOut' })
            .start();
    }

    private returnPieceHome(pv: PieceView) {
        pv.isPlaced = false;
        pv.node.parent = this.piecesLayer;
        tween(pv.node)
            .to(0.16, {
                position: pv.homePos,
                angle: -pv.rot * 90,
                scale: new Vec3(pv.homeScale, pv.homeScale, 1),
            }, { easing: 'quadOut' })
            .start();
    }

    private async onHintClick() {
        if (this.winLayer.active || this.timeUpLayer.active) return;
        const candidate = this.grid.pickHintPiece(this.level.pieces);
        if (!candidate) return;

        const rewarded = await AdService.showRewardedVideo('hint_pack');
        if (!rewarded) {
            Toast.show(I18n.t('adLoading'));
            return;
        }

        const evicted = this.grid.applyHint(candidate);
        for (const evId of evicted) {
            const evPv = this.pieceViews.get(evId);
            if (evPv) this.returnPieceHome(evPv);
        }

        const pv = this.pieceViews.get(candidate.id);
        if (pv) {
            AudioService.playSnap(ITEM_CATALOG[candidate.itemKey].material);
            this.snapPieceToGrid(pv, candidate.solution.x, candidate.solution.y, candidate.solution.rot);
        }
        this.refreshHud();
        this.checkWin();
    }

    private refreshHud() {
        this.levelLabel.string = I18n.t('level', { n: this.level.id });
        this.progressLabel.string = `${this.grid.getPlacedCount()} / ${this.level.pieces.length}`;
        if (this.streakLabel) {
            this.streakLabel.string = this.winStreak >= 2 ? `🔥 ${this.winStreak}` : '';
        }
    }

    private refreshTimerLabel() {
        const sec = Math.max(0, Math.ceil(this.remainingTime));
        if (sec >= 60) {
            const m = Math.floor(sec / 60);
            const s = sec % 60;
            this.timerLabel.string = `${m}:${s < 10 ? '0' : ''}${s}`;
        } else {
            this.timerLabel.string = `${sec}s`;
        }
        this.timerLabel.color = sec <= 15 ? new Color(214, 86, 76, 255) : new Color(112, 92, 72, 255);
    }

    private onTimeUp() {
        AnalyticsService.logEvent('level_fail', {
            level_id: this.level.id,
            theme: this.level.theme,
            placed: this.grid.getPlacedCount(),
            total: this.level.pieces.length,
        });
        AudioService.playReject();
        this.activeDrag = null;
        this.previewGraphics.clear();
        this.timeUpLayer.active = true;
        this.timeUpLayer.setScale(0.92, 0.92, 1);
        tween(this.timeUpLayer).to(0.18, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' }).start();
    }

    private checkWin() {
        if (!this.grid.isComplete(this.level.pieces.length)) return;
        this.timerRunning = false;
        this.winStreak++;
        const ratio = this.remainingTime / Math.max(1, this.level.timeLimit);
        const earnedStars = this.usedReviveThisRun ? 1 : ratio >= 0.4 ? 3 : ratio >= 0.15 ? 2 : 1;
        this.levelStars[this.level.id] = Math.max(this.levelStars[this.level.id] || 0, earnedStars);

        if (this.currentLevelIndex + 1 > this.maxUnlockedIndex && this.currentLevelIndex + 1 < LEVELS.length) {
            this.maxUnlockedIndex = this.currentLevelIndex + 1;
        }
        this.saveProgress();
        AnalyticsService.logEvent('level_complete', {
            level_id: this.level.id,
            theme: this.level.theme,
            stars: earnedStars,
            duration_sec: Math.round(Math.max(0, this.level.timeLimit - this.remainingTime)),
        });
        this.refreshHud();
        AudioService.playWin();
        HapticsKit.impact('success');

        // Staggered left-to-right Q-bounce celebration wave across all packed pieces!
        const placedList = Array.from(this.pieceViews.values()).sort((a, b) => a.node.position.x - b.node.position.x);
        placedList.forEach((pv, idx) => {
            this.scheduleOnce(() => {
                if (!pv.node.isValid) return;
                tween(pv.node)
                    .to(0.08, { scale: new Vec3(1.09, 1.09, 1) })
                    .to(0.11, { scale: new Vec3(1.0, 1.0, 1) }, { easing: 'backOut' })
                    .start();
            }, idx * 0.035);
        });

        // Theme teaser text ("N more to unlock: Bento Box")
        const curBlockEnd = Math.ceil(this.level.id / 5) * 5;
        const leftInBlock = curBlockEnd - this.level.id;
        const nextBlockLv = LEVELS[curBlockEnd];
        if (nextBlockLv) {
            const nextThemeName = I18n.t(`theme_${nextBlockLv.theme}`);
            this.winThemeHintLabel.string =
                leftInBlock === 0
                    ? I18n.t('newThemeNext', { theme: nextThemeName })
                    : I18n.t('nextThemeIn', { n: leftInBlock, theme: nextThemeName });
        } else {
            this.winThemeHintLabel.string = '';
        }

        this.nextBtnLabel.string = this.currentLevelIndex >= LEVELS.length - 1 ? I18n.t('replayAll') : I18n.t('nextLevel');
        this.scheduleOnce(() => {
            this.winLayer.active = true;
            this.winTitleLabel.string = I18n.t('clearTitle');
            this.winTitleLabel.updateRenderData(true);
            this.winThemeHintLabel.updateRenderData(true);
            this.nextBtnLabel.updateRenderData(true);
            this.winLayer.setScale(0.92, 0.92, 1);
            tween(this.winLayer).to(0.18, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' }).start();
            // Pop earned clay stars one by one; dim unearned stars
            this.winStarNodes.forEach((sn, idx) => {
                const sp = sn.getComponent(Sprite);
                const earned = idx < earnedStars;
                if (sp) sp.color = earned ? new Color(255, 255, 255, 255) : new Color(180, 168, 152, 110);
                sn.setScale(0.2, 0.2, 1);
                tween(sn)
                    .delay(0.08 + idx * 0.11)
                    .to(0.18, { scale: new Vec3(earned ? 1.05 : 0.85, earned ? 1.05 : 0.85, 1) }, { easing: 'backOut' })
                    .to(0.08, { scale: new Vec3(earned ? 1 : 0.85, earned ? 1 : 0.85, 1) })
                    .start();
            });
        }, 0.36);
    }
}
