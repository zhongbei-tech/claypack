import { CloudHome, place, press } from './CloudUI';
import { GameData } from './GameData';
import {
    _decorator,
    Component,
    Node,
    UITransform,
    Sprite,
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
    Tween,
} from 'cc';
import { I18n } from './i18n';
import { AdService } from './AdService';
import { AnalyticsService } from './AnalyticsService';
import { AudioService } from './AudioService';
import { GridModel, SmartHintResult, rotateCells, getCellsBounds } from './GridModel';
import { ITEM_CATALOG } from './ItemCatalog';
import { LEVELS } from './LevelData';
import {
    MAX_HINTS,
    DAILY_GOAL_TARGET,
    MAX_COMBO_TIME_BONUS_PER_LEVEL,
    ProgressionState,
    TrayThemeId,
    WinRewardSession,
    beginDoubleHintAd,
    buildNextRoomItem,
    canClaimDailyCheckIn,
    claimDailyCheckIn,
    completeLevelSession,
    consumeHint,
    createDefaultProgressionState,
    equipTrayTheme,
    formatLocalDateStr,
    getActivePerksFromRooms,
    getEffectiveTimeLimit,
    resolveDoubleHintAd,
    setActiveRoom,
    syncDailyGoalState,
} from './ProgressionModel';
import {
    getGlobalNextBuildableItem,
    getNextBuildableItem,
    getRoomById,
} from './RoomModel';
import { ChestReward, LevelConfig, LevelPieceSpec, RoomId } from './types';
import { ProgressionStorage } from './ProgressionStorage';
import { AppLayoutMetrics, LayoutMetrics, computeResolutionPolicy } from './LayoutMetrics';
import { TRAY_THEME_PALETTES, UI_COLORS } from './UiTheme';
import { UiFactory } from './UiFactory';
import { GrowthOverlay, RoomChestModal } from './GrowthOverlay';
import { HapticsKit, LifecycleGuard, RewardedAdService, SafeAreaAdapter, StudioSplash, Toast } from './shared';

import { TRAY_GAP } from './TrayShape';
import { clayPad, drawPiece } from './ClayPads';
import { PackPace, isIntroPack, nearestAngle, packingStars, snapRadius, trayX } from './PackingFeel';

const { ccclass } = _decorator;

interface PieceView {
    spec: LevelPieceSpec;
    node: Node;
    spriteNode: Node;
    shadowNode: Node;
    rot: number;
    homePos: Vec3;
    homeScale: number;
    baseCellSize: number;
    isPlaced: boolean;
}

interface FixedItemView {
    node: Node;
    itemKey: string;
    gx: number;
    gy: number;
    rot: number;
    baseCellSize: number;
}

@ccclass('ClayPackApp')
export class ClayPackApp extends Component {
    private currentLevelIndex = 0;
    private level!: LevelConfig;
    private grid!: GridModel;

    private rootW = 750;
    private rootH = 1334;
    private layout!: AppLayoutMetrics;
    private ui!: UiFactory;

    private boardSize = 700;
    private boardCenterY = 140;
    private cellSize = 80;
    private gridOriginX = 0;
    private gridOriginY = 0;

    // Layers
    private bgLayer!: Node;
    private bgLayerSprite!: Sprite;
    private packingLayer!: Node;
    private boardLayer!: Node;
    private containerSpriteNode: Node | null = null;
    private trayCardNode!: Node;
    private trayCardBg!: Sprite;
    private snapPreview!: Sprite;
    private gridGuide!: Node;
    private readonly emptySlots = new Map<string, Node>();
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
    private growthOverlay!: GrowthOverlay;
    private chestModal!: RoomChestModal;

    // Home UI refs (3-Room 4:3 Diorama + Progress + Fixed Action Stack)
    private cloudHome!: CloudHome;

    // Gameplay HUD refs
    private hudLevelBtn!: Node;
    private levelLabel!: Label;
    private timerLabel!: Label;
    private hudHintBtn!: Node;
    private hintBtnLabel!: Label;
    private hintVideoIcon!: Node;
    private hudPauseBtn!: Node;
    private tipLabel!: Label;

    private winStage!: Node;
    private winStarRow!: Node;
    private winStarNodes: Node[] = [];
    private winTitleLabel!: Label;
    private winDoubleHintBtn!: Node;
    private winDoubleHintLabel!: Label;
    private winDecorateBtn!: Node;
    private winRoomBadge!: Node;
    private winNextBtn!: Node;
    private nextBtnLabel!: Label;

    // TimeUp modal refs
    private timeUpCard!: Node;
    private timeUpTitleLabel!: Label;
    private timeUpAddBtn!: Node;
    private timeUpAddLabel!: Label;
    private timeUpContinueBtn!: Node;
    private timeUpContinueLabel!: Label;

    // Pause modal refs
    private pauseCard!: Node;
    private pauseTitleLabel!: Label;
    private pauseResumeBtn!: Node;
    private pauseResumeLabel!: Label;
    private pauseResetBtn!: Node;
    private pauseResetLabel!: Label;
    private pauseSoundBtn!: Node;
    private pauseHomeBtn!: Node;
    private soundIconSprite!: Sprite;

    // Settings modal refs
    private settingsCard!: Node;
    private settingsTitleLabel!: Label;
    private settingsCloseBtn!: Node;
    private settingsSoundBtn!: Node;
    private settingsSoundLabel!: Label;
    private settingsLangBtn!: Node;
    private settingsLangLabel!: Label;
    private settingsPrivacyBtn!: Node;
    private settingsPrivacyLabel!: Label;

    // Privacy modal refs
    private privacyCard!: Node;
    private privacyTitleLabel!: Label;
    private privacyCloseBtn!: Node;
    private privacyPanel!: Node;
    private privacyBodyLabel!: Label;
    private privacyOkBtn!: Node;
    private privacyGotItLabel!: Label;

    // Level Select modal refs
    private levelSelectCard!: Node;
    private levelSelectTitleLabel!: Label;
    private levelSelectCloseBtn!: Node;
    private levelGridContainer!: Node;
    private levelPrevBtn!: Node;
    private levelPageLabel!: Label;
    private levelNextBtn!: Node;
    private levelSelectPage = 0;
    private maxUnlockedIndex = 0;

    // Audio & Progression state
    private bgmSource!: AudioSource;
    private bgmStarted = false;
    private remainingTime = 60;
    private effectiveTimeLimit = 60;
    private comboBonusUsedSec = 0;
    private timerRunning = false;
    private timerMintFlashUntil = 0;
    private pace: PackPace = 'timed';
    private hasInteracted = false;
    private elapsedPlaying = 0;
    private comboCount = 0;
    private lastSnapTime = 0;
    private winStreak = 0;
    private levelStars: Record<number, number> = {};
    private progression: ProgressionState = createDefaultProgressionState();
    private winSession: WinRewardSession | null = null;
    private winProcessedForRun = false;
    private hintAdInFlight = false;
    private reviveAdInFlight = false;
    private runId = 0;

    private pieceViews: Map<string, PieceView> = new Map();
    private fixedItemViews: FixedItemView[] = [];
    private activeDrag: {
        pv: PieceView;
        touchId: number;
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
    private wasTimerRunningBeforeGrowth = false;

    private isAdBusy(): boolean {
        return this.reviveAdInFlight || this.hintAdInFlight || !!this.winSession?.adInFlight || RewardedAdService.isShowing;
    }

    private isAnyModalOpen(): boolean {
        return (
            this.winLayer.active ||
            this.timeUpLayer.active ||
            this.pauseLayer.active ||
            this.homeLayer.active ||
            this.settingsLayer.active ||
            this.levelSelectLayer.active ||
            this.privacyLayer.active ||
            this.growthOverlay.isOpen() ||
            (this.chestModal?.isOpen() ?? false)
        );
    }

    private applyResponsiveResolution(): void {
        const frame = screen.windowSize;
        const policyMode = computeResolutionPolicy(frame.width, frame.height);
        const policy = policyMode === 'FIXED_HEIGHT'
            ? ResolutionPolicy.FIXED_HEIGHT
            : ResolutionPolicy.FIXED_WIDTH;
        view.setDesignResolutionSize(750, 1334, policy);
    }

    private computeCurrentLayout(): AppLayoutMetrics {
        const vs = view.getVisibleSize();
        this.rootW = Math.max(480, vs.width || 750);
        this.rootH = Math.max(640, vs.height || 1334);
        const insets = SafeAreaAdapter.getInsets();
        this.layout = LayoutMetrics.compute({
            rootW: this.rootW,
            rootH: this.rootH,
            safeTop: insets.top,
            safeBottom: insets.bottom,
            safeLeft: insets.left,
            safeRight: insets.right,
        });
        this.boardSize = this.layout.gameplay.boardSize;
        this.boardCenterY = this.layout.gameplay.boardCenterY;
        return this.layout;
    }

    start(): void {
        GameData.start();
        // Prevent Cocos 3.8 WebGL dynamic-atlas texture slot recycling from scrambling Label glyphs
        dynamicAtlasManager.enabled = false;
        this.ui = new UiFactory(() => this.ensureBgmStarted());
        AdService.init();
        AudioService.init(this.node);
        profiler.hideStats();
        this.applyResponsiveResolution();
        this.computeCurrentLayout();

        view.setResizeCallback(() => {
            this.applyResponsiveResolution();
            this.relayout();
        });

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
                    !this.isAnyModalOpen()
                ) {
                    this.openPauseOverlay();
                }
            },
            onResume: () => {
                if (
                    this.wasTimerRunningBeforePause &&
                    !this.pauseLayer?.active &&
                    !this.homeLayer?.active &&
                    !this.growthOverlay?.isOpen() &&
                    !(this.chestModal?.isOpen() ?? false)
                ) {
                    this.timerRunning = true;
                }
                if (this.bgmStarted && !AudioService.muted && this.bgmSource?.clip && !this.bgmSource.playing) {
                    this.bgmSource.play();
                }
            },
        });

        this.loadSavedProgress();
        this.buildStaticLayers();
        this.applyTrayThemeVisuals();
        this.initBgm();
        this.loadLevel(Math.min(this.currentLevelIndex, LEVELS.length - 1));
        this.showHomeScreen();

        // Native iOS/Android already shows the full-screen NORTHEND GAMES LaunchScreen
        if (!sys.isNative) {
            void StudioSplash.play({
                theme: 'light',
                region: 'auto',
            });
        }
    }

    protected onDestroy(): void {
        view.setResizeCallback(null as unknown as () => void);
        this.growthOverlay?.destroy();
        this.chestModal?.destroy();
        this.ui?.destroy();
    }

    private loadSavedProgress(): void {
        const legacy = ProgressionStorage.readLegacyProgress(LEVELS.length);
        this.currentLevelIndex = legacy.currentLevelIndex;
        this.maxUnlockedIndex = legacy.maxUnlockedIndex;
        this.winStreak = legacy.winStreak;
        this.progression = ProgressionStorage.loadOrMigrate(this.maxUnlockedIndex, legacy.levelStars);
        this.levelStars = { ...this.progression.bestLevelStars };
    }

    private saveProgress(): void {
        ProgressionStorage.writeLegacyProgress({
            currentLevelIndex: this.currentLevelIndex,
            maxUnlockedIndex: this.maxUnlockedIndex,
            winStreak: this.winStreak,
            levelStars: this.levelStars,
        });
        ProgressionStorage.save(this.progression);
    }

    update(dt: number): void {
        if (!this.timerRunning || !this.hasInteracted) return;
        this.elapsedPlaying += dt;
        if (this.pace === 'intro' || this.pace === 'unhurried') return;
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

    private initBgm(): void {
        this.bgmSource = this.node.addComponent(AudioSource);
        this.bgmSource.loop = true;
        this.bgmSource.volume = 0.29;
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

    private ensureBgmStarted(): void {
        if (!this.bgmStarted && this.bgmSource?.clip && !AudioService.muted) {
            this.bgmSource.play();
            this.bgmStarted = true;
        }
    }

    private buildStaticLayers(): void {
        const bgSpan = Math.max(3000, this.rootW + 200, this.rootH + 200);
        this.bgLayer = this.ui.makeNode('BgLayer', this.node, bgSpan, bgSpan);
        this.bgLayerSprite = this.ui.addSolidBg(this.bgLayer, TRAY_THEME_PALETTES.classic.bg);

        const gp = this.layout.gameplay;
        this.packingLayer = this.ui.makeNode('PackingLayer', this.node);
        this.boardLayer = this.ui.makeNode('BoardLayer', this.packingLayer, this.boardSize, this.boardSize);
        this.boardLayer.setPosition(gp.boardBox.x, this.boardCenterY, 0);

        const tray = this.ui.createCard(
            this.packingLayer,
            'TrayCard',
            gp.trayBox.x,
            gp.trayCenterY,
            gp.trayW,
            gp.trayH,
            TRAY_THEME_PALETTES.classic.tray,
        );
        this.trayCardNode = tray.node;
        this.trayCardBg = tray.bg;
        this.ui.loadSprite('textures/soft/oat', sf => this.ui.applySpriteSafe(tray.bg, sf));
        this.trayCardNode.addComponent(UIOpacity);

        this.gridGuide = this.ui.makeNode('GridGuide', this.packingLayer);

        const previewNode = this.ui.makeNode('SnapPreview', this.packingLayer);
        this.snapPreview = previewNode.addComponent(Sprite);
        previewNode.active = false;

        this.piecesLayer = this.ui.makeNode('PiecesLayer', this.packingLayer);
        this.dragLayer = this.ui.makeNode('DragLayer', this.node);
        this.dragLayer.addComponent(UIOpacity).opacity = 226;
        this.touchCaptureNode = this.ui.makeNode('TouchCapture', this.node, bgSpan, bgSpan);
        this.bindBoardTouchEvents();

        this.hudLayer = this.ui.makeNode('HudLayer', this.node, this.rootW, this.rootH);
        this.winLayer = this.ui.makeNode('WinLayer', this.node, bgSpan, bgSpan);
        this.winLayer.active = false;
        this.timeUpLayer = this.ui.makeNode('TimeUpLayer', this.node, bgSpan, bgSpan);
        this.timeUpLayer.active = false;
        this.homeLayer = this.ui.makeNode('HomeLayer', this.node, bgSpan, bgSpan);
        this.homeLayer.active = false;
        this.pauseLayer = this.ui.makeNode('PauseLayer', this.node, bgSpan, bgSpan);
        this.pauseLayer.active = false;
        this.levelSelectLayer = this.ui.makeNode('LevelSelectLayer', this.node, bgSpan, bgSpan);
        this.levelSelectLayer.active = false;
        this.settingsLayer = this.ui.makeNode('SettingsLayer', this.node, bgSpan, bgSpan);
        this.settingsLayer.active = false;
        this.privacyLayer = this.ui.makeNode('PrivacyLayer', this.node, bgSpan, bgSpan);
        this.privacyLayer.active = false;

        this.buildHud();
        this.buildWinOverlay();
        this.buildTimeUpOverlay();
        this.buildLevelSelectOverlay();
        this.buildPauseOverlay();
        this.buildHomeScreen();
        this.buildSettingsOverlay();
        this.buildPrivacyOverlay();

        this.growthOverlay = new GrowthOverlay(this.node, this.ui, this.layout, {
            onBuild: () => this.onBuildRoomItemClick(),
            onSelectRoom: (roomId) => this.handleSelectRoom(roomId),
            onSelectTheme: (themeId) => this.handleSelectTrayTheme(themeId),
            onLockedTheme: (themeId, requiredRoomId) => {
                const roomName = I18n.t(getRoomById(requiredRoomId).nameKey);
                const themeName = I18n.t(`trayTheme_${themeId}`);
                Toast.show(I18n.t('themeLockedToast', { room: roomName, theme: themeName }));
            },
            onClose: () => {
                if (this.wasTimerRunningBeforeGrowth && !this.isAnyModalOpen()) {
                    this.timerRunning = true;
                }
                this.wasTimerRunningBeforeGrowth = false;
            },
        });

        this.chestModal = new RoomChestModal(this.node, this.ui, this.layout.modal, {
            onClose: () => {
                this.refreshHomeScreen();
            },
        });
    }

    private handleSelectRoom(roomId: RoomId): void {
        const res = setActiveRoom(this.progression, roomId);
        if (!res.switched) return;
        this.progression = res.state;
        this.saveProgress();
        this.growthOverlay?.refresh(this.progression);
        this.applyTrayThemeVisuals();
        this.refreshHomeScreen();
        AudioService.playPickup();
        HapticsKit.impact('light');
    }

    private handleSelectTrayTheme(themeId: TrayThemeId): void {
        const res = equipTrayTheme(this.progression, themeId);
        if (!res.equipped) return;
        this.progression = res.state;
        this.saveProgress();
        this.applyTrayThemeVisuals();
        this.growthOverlay.refresh(this.progression);
        this.refreshHomeScreen();
        AudioService.playPickup();
        HapticsKit.impact('light');
    }

    private openGrowthOverlay(): void {
        if (this.isAdBusy() || (this.winProcessedForRun && !this.homeLayer.active)) return;
        this.wasTimerRunningBeforeGrowth = this.timerRunning;
        this.timerRunning = false;
        this.cancelDrag();
        this.growthOverlay.open(this.progression, this.homeLayer.active);
    }

    private applyTrayThemeVisuals(): void {
        const palette = TRAY_THEME_PALETTES[this.progression.equippedTrayTheme] ?? TRAY_THEME_PALETTES.classic;
        if (this.bgLayerSprite?.isValid) {
            this.bgLayerSprite.color = this.ui.toColor(palette.bg);
        }
        if (this.trayCardBg?.isValid) {
            this.trayCardBg.color = this.progression.equippedTrayTheme === 'classic'
                ? new Color(255, 255, 255, 255) : this.ui.toColor(palette.tray);
        }
    }

    private layoutHudRow(): void {
        const gp = this.layout.gameplay;
        place(this.hudLevelBtn, gp.levelBtn);
        place(this.timerLabel.node, gp.readout);
        place(this.hudHintBtn, gp.hintBtn);
        place(this.hudPauseBtn, gp.pauseBtn);
        // Artwork scales inside full-height touch targets.
        const scale = gp.levelBtn.h / 100;
        for (const btn of [this.hudLevelBtn, this.hudHintBtn, this.hudPauseBtn]) {
            btn.getChildByName('Face')!.setScale(scale, scale, 1);
        }
    }

    private buildHud(): void {
        const gp = this.layout.gameplay;
        const button = (name: string, action: () => void) => {
            const node = this.ui.makeNode(name, this.hudLayer);
            this.ui.makeNode('Face', node);
            press(node, () => {
                if (this.winProcessedForRun || this.isAnyModalOpen() || this.isAdBusy()) return;
                this.ensureBgmStarted();
                action();
            });
            return node;
        };
        this.hudLevelBtn = button('SelectLevel', () => this.openLevelSelect());
        const level = this.hudLevelBtn.getChildByName('Face')!;
        this.ui.createIconSprite(level, 'Levels', 'textures/atelier/levels', -73, 0, 52, 52);
        this.levelLabel = this.ui.createLabel(level, 'Level', {
            x: 42, w: 140, h: 60, fontSize: 31, bold: true,
            hAlign: Label.HorizontalAlign.LEFT, color: UI_COLORS.textPrimary,
        });
        this.timerLabel = this.ui.createLabel(this.hudLayer, 'Readout', {
            w: gp.readout.w, h: gp.readout.h, fontSize: 38, bold: true,
        });

        this.hudHintBtn = button('HintBtn', () => this.onHintClick());
        const hint = this.hudHintBtn.getChildByName('Face')!;
        this.ui.createIconSprite(hint, 'Bulb', 'textures/atelier/hint', -28, 0, 46, 64);
        this.hintBtnLabel = this.ui.createLabel(hint, 'Count', {
            x: 27, w: 64, h: 58, fontSize: 32, bold: true,
        });
        this.hintVideoIcon = this.ui.createIconSprite(hint, 'RewardedVideo', 'textures/ui/icon_video', 24, 0, 32, 36).node;
        this.hudPauseBtn = button('PauseBtn', () => this.openPauseOverlay());
        this.ui.createIconSprite(this.hudPauseBtn.getChildByName('Face')!, 'Pause', 'textures/ui/icon_pause', 0, 0, 46, 49);
        this.layoutHudRow();

        // Subtle one-line interaction hint strictly between Board bottom and Tray top
        this.tipLabel = this.ui.createLabel(this.hudLayer, 'TipLabel', {
            x: gp.tipBox.x,
            y: gp.tipBox.y,
            w: gp.tipBox.w,
            h: gp.tipBox.h,
            text: I18n.t('tapRotate'),
            fontSize: 22,
            lineHeight: 28,
            bold: false,
            color: UI_COLORS.textSecondary,
        });
    }

    private buildHomeScreen(): void {
        this.homeLayer.on(Node.EventType.TOUCH_START, () => this.ensureBgmStarted());
        this.cloudHome = new CloudHome(this.ui, this.homeLayer, this.layout, {
            play: () => this.loadLevel(this.currentLevelIndex),
            levels: () => this.openLevelSelect(),
            rooms: () => this.openGrowthOverlay(),
            settings: () => this.openSettingsOverlay(),
            daily: () => this.onDailyCheckInClick(),
        });
    }

    private onBuildRoomItemClick(): void {
        if (this.isAdBusy() || !this.homeLayer.active || !this.growthOverlay.isOpen()) return;
        const res = buildNextRoomItem(this.progression, this.progression.activeRoomId);
        if (!res.built) return;

        this.progression = res.state;
        this.saveProgress();

        AnalyticsService.logEvent('room_decor_build', {
            room_id: res.roomId,
            item_id: res.item ? res.item.id : '',
            built_count: res.builtCountInRoom,
            star_balance: this.progression.starBalance,
            hints_granted: res.totalHintsGranted,
        });

        this.applyTrayThemeVisuals();
        this.refreshHomeScreen();
        const chest: ChestReward | null = res.roomChest || res.milestoneChest;
        this.growthOverlay.land(this.progression, () => {
            HapticsKit.impact('light');
            if (chest) {
                AudioService.playWin();
                this.chestModal.open(chest, this.layout.modal);
            }
        });
    }

    private onDailyCheckInClick(): void {
        const todayStr = formatLocalDateStr();
        if (!canClaimDailyCheckIn(this.progression, todayStr)) {
            Toast.show(this.progression.dailyGoalClaimedToday ? I18n.t('dailyGoalDone')
                : I18n.t('dailyGoalProgress', { cur: this.progression.dailyClearsToday, target: DAILY_GOAL_TARGET }));
            return;
        }
        const outcome = claimDailyCheckIn(this.progression, todayStr);
        if (!outcome.claimed) return;
        this.progression = outcome.state;
        this.saveProgress();
        AnalyticsService.logEvent('daily_checkin_claim', {
            streak: outcome.newStreak,
            bonus_hints: outcome.bonusHints,
            total_hints: this.progression.hints,
        });
        AudioService.playWin();
        HapticsKit.impact('success');
        Toast.show(I18n.t('dailyCheckInToast', { n: outcome.bonusHints, days: outcome.newStreak }));
        this.refreshHomeScreen();
    }

    private showHomeScreen(): void {
        this.timerRunning = false;
        this.winProcessedForRun = false;
        this.winSession = null;
        this.ui.closeModal(this.pauseLayer);
        this.ui.closeModal(this.winLayer);
        this.ui.closeModal(this.timeUpLayer);
        this.ui.closeModal(this.levelSelectLayer);
        this.ui.closeModal(this.settingsLayer);
        this.ui.closeModal(this.privacyLayer);
        this.growthOverlay.close();
        this.chestModal?.close();
        this.homeLayer.active = true;
        this.applyTrayThemeVisuals();
        this.refreshHomeScreen();
    }

    private refreshHomeScreen(): void {
        const todayStr = formatLocalDateStr();
        const syncedGoal = syncDailyGoalState(this.progression, todayStr);
        if (syncedGoal !== this.progression) {
            this.progression = syncedGoal;
            this.saveProgress();
        }

        const state = this.progression;
        const daily = canClaimDailyCheckIn(state, todayStr) ? '' : state.dailyGoalClaimedToday
            ? '✓' : `${Math.min(state.dailyClearsToday, DAILY_GOAL_TARGET)}/${DAILY_GOAL_TARGET}`;
        this.cloudHome.refresh(this.layout, LEVELS[Math.min(this.currentLevelIndex, LEVELS.length - 1)].id,
            state.starBalance, state.hints, daily);
    }

    private buildPauseOverlay(): void {
        const bgSpan = Math.max(3000, this.rootW + 200, this.rootH + 200);
        const dimNode = this.ui.makeNode('Dim', this.pauseLayer, bgSpan, bgSpan);
        this.ui.addSolidBg(dimNode, UI_COLORS.scrimDark);
        this.pauseLayer.on(Node.EventType.TOUCH_START, () => {});

        const m = this.layout.modal;
        const card = this.ui.createCard(
            this.pauseLayer,
            'Card',
            0,
            0,
            m.pauseModalW,
            m.pauseModalH,
            UI_COLORS.cardBg,
        );
        this.pauseCard = card.node;

        const s = m.pauseModalH / 500;
        this.pauseTitleLabel = this.ui.createLabel(this.pauseCard, 'PauseTitle', {
            x: 0,
            y: Math.round(172 * s),
            w: m.modalInnerW,
            h: 72,
            text: I18n.t('pauseTitle'),
            fontSize: 42,
            lineHeight: 54,
            bold: true,
            color: UI_COLORS.textPrimary,
        });

        this.pauseResumeBtn = this.ui.createClayButton(
            this.pauseCard,
            'ResumeBtn',
            0,
            Math.round(56 * s),
            m.modalCtaW,
            Math.round(96 * s),
            'textures/atelier/green',
            I18n.t('resume'),
            '',
            () => {
                this.ui.closeModal(this.pauseLayer);
                this.timerRunning = true;
            },
            { fontSize: 28, iconSize: 34 },
        );
        this.pauseResumeLabel = this.pauseResumeBtn.getChildByName('Label')!.getComponent(Label)!;

        this.pauseResetBtn = this.ui.createClayButton(
            this.pauseCard,
            'PauseResetBtn',
            0,
            Math.round(-60 * s),
            m.modalCtaW,
            Math.round(92 * s),
            'textures/atelier/cream',
            I18n.t('reset'),
            '',
            () => {
                if (this.isAdBusy()) return;
                this.ui.closeModal(this.pauseLayer);
                this.loadLevel(this.currentLevelIndex);
            },
            { fontSize: 28, iconSize: 34 },
        );
        this.pauseResetLabel = this.pauseResetBtn.getChildByName('Label')!.getComponent(Label)!;

        const iconBtnSize = Math.round(94 * s);
        this.pauseSoundBtn = this.ui.createClayIconButton(
            this.pauseCard,
            'PauseSoundBtn',
            -80,
            Math.round(-172 * s),
            iconBtnSize,
            AudioService.muted ? 'textures/ui/icon_sound_off' : 'textures/ui/icon_sound_on',
            () => this.toggleSound(),
        );
        this.soundIconSprite = this.pauseSoundBtn.getChildByName('Icon')!.getComponent(Sprite)!;

        this.pauseHomeBtn = this.ui.createClayIconButton(
            this.pauseCard,
            'PauseHomeBtn',
            80,
            Math.round(-172 * s),
            iconBtnSize,
            'textures/atelier/cottage',
            () => {
                if (this.isAdBusy()) return;
                this.showHomeScreen();
            },
        );
    }

    private pauseHeading(): string {
        return this.level ? I18n.t('pauseTitle') + '   ' + this.pieceCount() : I18n.t('pauseTitle');
    }

    private openPauseOverlay(): void {
        if (this.winProcessedForRun || this.isAdBusy()) return;
        if (this.isAnyModalOpen()) return;
        this.timerRunning = false;
        this.cancelDrag();
        this.pauseTitleLabel.string = this.pauseHeading();
        this.ui.openModal(this.pauseLayer, true);
    }

    private buildSettingsOverlay(): void {
        this.ui.createIconSprite(this.settingsLayer, 'Daylight', 'textures/clouds/sky0',
            0, 0, this.rootW + 2, this.rootH + 2);
        this.settingsLayer.on(Node.EventType.TOUCH_START, () => {});

        const m = this.layout.modal;
        const card = this.ui.createCard(
            this.settingsLayer,
            'Card',
            0,
            0,
            m.settingsModalW,
            m.settingsModalH,
            UI_COLORS.cardBg,
        );
        this.settingsCard = card.node;
        const s = m.settingsModalH / 520;

        this.settingsTitleLabel = this.ui.createLabel(this.settingsCard, 'SettingsTitle', {
            x: 0,
            y: Math.round(190 * s),
            w: Math.max(200, m.modalInnerW - 120),
            h: 64,
            text: I18n.t('settingsTitle'),
            fontSize: 40,
            lineHeight: 52,
            bold: true,
            color: UI_COLORS.textPrimary,
        });

        this.settingsCloseBtn = this.ui.createClayIconButton(
            this.settingsCard,
            'SettingsCloseBtn',
            m.modalInnerW / 2 - 26,
            Math.round(190 * s),
            Math.min(72, Math.round(72 * s)),
            'textures/atelier/close',
            () => this.ui.closeModal(this.settingsLayer),
        );

        this.settingsSoundBtn = this.ui.createClayButton(
            this.settingsCard,
            'SetSoundBtn',
            0,
            Math.round(74 * s),
            m.modalCtaW,
            Math.round(92 * s),
            'textures/atelier/cream',
            I18n.t('soundOn'),
            '',
            () => {
                this.toggleSound();
                this.refreshSettingsLabels();
            },
            { fontSize: 28 },
        );
        this.settingsSoundLabel = this.settingsSoundBtn.getChildByName('Label')!.getComponent(Label)!;

        this.settingsLangBtn = this.ui.createClayButton(
            this.settingsCard,
            'SetLangBtn',
            0,
            Math.round(-44 * s),
            m.modalCtaW,
            Math.round(92 * s),
            'textures/atelier/cream',
            I18n.t('langName'),
            '',
            () => {
                I18n.cycleLang();
                this.refreshAllLocalizedText();
            },
            { fontSize: 26 },
        );
        this.settingsLangLabel = this.settingsLangBtn.getChildByName('Label')!.getComponent(Label)!;

        this.settingsPrivacyBtn = this.ui.createClayButton(
            this.settingsCard,
            'SetPrivacyBtn',
            0,
            Math.round(-162 * s),
            m.modalCtaW,
            Math.round(92 * s),
            'textures/atelier/cream',
            I18n.t('privacyTitle'),
            '',
            () => this.openPrivacyOverlay(),
            { fontSize: 28 },
        );
        this.settingsPrivacyLabel = this.settingsPrivacyBtn.getChildByName('Label')!.getComponent(Label)!;
    }

    private buildPrivacyOverlay(): void {
        this.ui.createIconSprite(this.privacyLayer, 'Daylight', 'textures/clouds/sky0',
            0, 0, this.rootW + 2, this.rootH + 2);
        this.privacyLayer.on(Node.EventType.TOUCH_START, () => {});

        const m = this.layout.modal;
        const card = this.ui.createCard(
            this.privacyLayer,
            'Card',
            0,
            0,
            m.privacyModalW,
            m.privacyModalH,
            UI_COLORS.cardBg,
        );
        this.privacyCard = card.node;
        const s = m.privacyModalH / 860;

        this.privacyTitleLabel = this.ui.createLabel(this.privacyCard, 'PrivacyTitle', {
            x: 0,
            y: Math.round(362 * s),
            w: Math.max(200, m.modalInnerW - 180),
            h: 64,
            text: I18n.t('privacyTitle'),
            fontSize: 36,
            lineHeight: 48,
            bold: true,
            color: UI_COLORS.textPrimary,
        });

        this.privacyCloseBtn = this.ui.createClayIconButton(
            this.privacyCard,
            'PrivacyCloseBtn',
            m.modalInnerW / 2 - 26,
            Math.round(362 * s),
            Math.min(72, Math.round(72 * s)),
            'textures/atelier/close',
            () => this.openSettingsOverlay(),
        );

        const panel = this.ui.createCard(
            this.privacyCard,
            'ReadingPanel',
            0,
            Math.round(20 * s),
            m.modalInnerW,
            Math.round(560 * s),
            UI_COLORS.recessedBg,
        );
        this.privacyPanel = panel.node;

        this.privacyBodyLabel = this.ui.createLabel(this.privacyPanel, 'PrivacyBody', {
            x: 0,
            y: 0,
            w: m.modalInnerW - 52,
            h: Math.round(512 * s),
            text: I18n.t('privacyBody'),
            fontSize: 23,
            lineHeight: 33,
            color: UI_COLORS.textPrimary,
            hAlign: Label.HorizontalAlign.LEFT,
            vAlign: Label.VerticalAlign.TOP,
            wrap: true,
        });

        this.privacyOkBtn = this.ui.createClayButton(
            this.privacyCard,
            'PrivacyOkBtn',
            0,
            Math.round(-342 * s),
            Math.min(340, m.modalCtaW),
            Math.round(94 * s),
            'textures/atelier/green',
            I18n.t(GameData.available ? 'dataOptions' : 'gotIt'),
            '',
            () => { if (!GameData.manage()) this.openSettingsOverlay(); },
            { fontSize: 28 },
        );
        this.privacyGotItLabel = this.privacyOkBtn.getChildByName('Label')!.getComponent(Label)!;
    }

    private openPrivacyOverlay(): void {
        this.ui.closeModal(this.settingsLayer);
        this.privacyTitleLabel.string = I18n.t('privacyTitle');
        this.privacyBodyLabel.string = I18n.t('privacyBody');
        this.privacyGotItLabel.string = I18n.t(GameData.available ? 'dataOptions' : 'gotIt');
        this.privacyTitleLabel.updateRenderData(true);
        this.privacyBodyLabel.updateRenderData(true);
        this.privacyGotItLabel.updateRenderData(true);
        this.ui.openModal(this.privacyLayer, false);
    }

    private openSettingsOverlay(): void {
        this.ui.closeModal(this.privacyLayer);
        this.refreshSettingsLabels();
        this.ui.openModal(this.settingsLayer, false);
    }

    private refreshSettingsLabels(): void {
        this.settingsTitleLabel.string = I18n.t('settingsTitle');
        this.settingsSoundLabel.string = AudioService.muted ? I18n.t('soundOff') : I18n.t('soundOn');
        this.settingsLangLabel.string = I18n.t('langName');
        this.settingsPrivacyLabel.string = I18n.t('privacyTitle');
        this.settingsTitleLabel.updateRenderData(true);
        this.settingsSoundLabel.updateRenderData(true);
        this.settingsLangLabel.updateRenderData(true);
        this.settingsPrivacyLabel.updateRenderData(true);
    }

    private refreshAllLocalizedText(): void {
        this.refreshSettingsLabels();
        this.refreshHomeScreen();
        this.refreshHud();
        if (this.growthOverlay?.isOpen()) {
            this.growthOverlay.refresh(this.progression);
        }
        if (this.chestModal?.isOpen()) {
            this.chestModal.refresh();
        }
        if (this.pauseTitleLabel) {
            this.pauseTitleLabel.string = this.pauseHeading();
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
        if (this.timeUpTitleLabel) {
            this.timeUpTitleLabel.string = I18n.t('timeUpTitle');
            this.timeUpTitleLabel.updateRenderData(true);
        }
        if (this.timeUpAddLabel) {
            this.timeUpAddLabel.string = I18n.t('addTime');
            this.timeUpAddLabel.updateRenderData(true);
        }
        if (this.timeUpContinueLabel) {
            this.timeUpContinueLabel.string = I18n.t('continueSlow');
            this.timeUpContinueLabel.updateRenderData(true);
        }
        if (this.levelSelectTitleLabel) {
            this.levelSelectTitleLabel.string = I18n.t('selectLevel');
            this.levelSelectTitleLabel.updateRenderData(true);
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
        if (this.winLayer?.active) this.refreshWinOverlayProgression();
    }

    private buildWinOverlay(): void {
        this.winLayer.on(Node.EventType.TOUCH_START, () => {});
        const stage = this.winStage = this.ui.makeNode('Finish', this.winLayer, 686, 1280);
        stage.addComponent(UIOpacity);
        const art = (node: Node, key: string, x: number, y: number, w: number, h = w) =>
            this.ui.createIconSprite(node, key, 'textures/atelier/' + key, x, y, w, h).node;
        this.winStarRow = this.ui.makeNode('Stars', stage);
        for (let i = 0; i < 3; ++i) {
            this.winStarNodes.push(art(this.winStarRow, i === 0 ? 'star' : 'sun', 0, 0, i === 0 ? 132 : 94));
        }
        art(this.winStarRow, 'sparkle', -207, 15, 28, 31);
        art(this.winStarRow, 'sparkle', 199, -18, 21, 24);
        this.winTitleLabel = this.ui.createLabel(stage, 'Title', {
            w: 530, h: 82, fontSize: 52, bold: true, color: new Color(104, 65, 44),
        });

        this.winDecorateBtn = this.ui.makeNode('Rooms', stage, 98, 98);
        art(this.winDecorateBtn, 'cottage', 0, 0, 62, 56);
        this.winRoomBadge = art(this.winDecorateBtn, 'sun', 25, 22, 29);
        press(this.winDecorateBtn, () => this.leaveWinForRooms());

        this.winNextBtn = this.ui.createClayButton(stage, 'Next', 0, 0, 398, 108,
            'textures/atelier/coral', '', '', () => {
                if (this.isAdBusy() || !this.winLayer.active) return;
                this.loadLevel((this.currentLevelIndex + 1) % LEVELS.length);
            }, { fontSize: 40 });
        this.nextBtnLabel = this.winNextBtn.getChildByName('Label')!.getComponent(Label)!;

        this.winDoubleHintBtn = this.ui.makeNode('OptionalHint', stage, 336, 94);
        art(this.winDoubleHintBtn, 'hint', 91, 0, 28, 39);
        this.winDoubleHintLabel = this.ui.createLabel(this.winDoubleHintBtn, 'VideoLabel', {
            x: -22, w: 182, h: 56, fontSize: 25, color: new Color(119, 87, 66),
        });
        press(this.winDoubleHintBtn, () => this.onDoubleHintClick());
        this.layoutWin();
    }

    private leaveWinForRooms(): void {
        if (this.isAdBusy() || !this.winLayer.active) return;
        const target = this.nextDecoration();
        const ready = target && this.progression.starBalance >= target.starCost;
        if (ready && target.roomId !== this.progression.activeRoomId) {
            const switched = setActiveRoom(this.progression, target.roomId);
            if (switched.switched) this.progression = switched.state;
        }
        this.currentLevelIndex = (this.currentLevelIndex + 1) % LEVELS.length;
        this.saveProgress();
        this.showHomeScreen();
        if (ready) this.openGrowthOverlay();
    }

    private nextDecoration() {
        const state = this.progression;
        return getNextBuildableItem(state.activeRoomId, state.builtRoomItems) ||
            getGlobalNextBuildableItem(state.builtRoomItems);
    }

    private layoutWin(): void {
        const { finish: f, topEdge, bottomEdge, centerX } = this.layout;
        this.winStage.setScale(f.scale, f.scale, 1);
        this.winStage.setPosition(centerX, (topEdge + bottomEdge) / 2);
        this.winStarRow.setPosition(0, f.starsY);
        this.winTitleLabel.node.setPosition(0, f.titleY);
        this.winDecorateBtn.setPosition(-291, f.cornerY);
        this.winNextBtn.setPosition(0, f.nextY);
        this.winDoubleHintBtn.setPosition(0, f.extraY);
    }

    private refreshWinOverlayProgression(): void {
        const session = this.winSession;
        if (!session) return;
        const nextItem = this.nextDecoration();
        this.winRoomBadge.active = !!nextItem && this.progression.starBalance >= nextItem.starCost;
        this.winTitleLabel.string = I18n.t('clearTitle');
        this.nextBtnLabel.string = I18n.t(this.currentLevelIndex === LEVELS.length - 1 ? 'replayAll' : 'nextLevel');
        const bonus = Math.min(MAX_HINTS - this.progression.hints, session.baseHints);
        this.winDoubleHintBtn.active = !session.multiplierClaimed && bonus > 0;
        this.winDoubleHintLabel.string = I18n.t('doubleHintBtn', { n: bonus });
    }

    private finishPose() {
        const { finish: { zoom }, topEdge, bottomEdge, centerX } = this.layout;
        return {
            position: new Vec3(centerX * (1 - zoom), (topEdge + bottomEdge) / 2 - this.boardCenterY * zoom, 0),
            scale: new Vec3(zoom, zoom, 1),
        };
    }

    private celebrate(stars: number): void {
        this.refreshWinOverlayProgression();
        this.ui.openModal(this.winLayer, false);
        const fade = this.winStage.getComponent(UIOpacity)!;
        Tween.stopAllByTarget(fade);
        fade.opacity = 0;
        tween(fade).to(0.28, { opacity: 255 }, { easing: 'quadOut' }).start();
        this.winStarNodes.forEach((star, i) => {
            Tween.stopAllByTarget(star);
            star.active = i < stars;
            if (!star.active) return;
            const x = stars === 1 ? 0 : stars === 2 ? (i ? 59 : -59) : [0, -119, 119][i];
            star.setPosition(x, stars === 3 && i !== 0 ? -22 : 0);
            star.angle = x * -0.09;
            star.setScale(0.01, 0.01, 1);
            const size = stars === 2 && i === 0 ? 0.8 : 1;
            tween(star).delay(i * 0.095).to(0.32, { scale: new Vec3(size, size, 1) }, { easing: 'backOut' }).start();
        });
    }

    private async onDoubleHintClick(): Promise<void> {
        const session = this.winSession;
        if (!session || session.multiplierClaimed || session.adInFlight || this.isAdBusy()) return;
        if (!beginDoubleHintAd(session)) return;

        const capturedRunId = this.runId;
        let rewarded = false;
        try {
            rewarded = await AdService.showRewardedVideo('win_double_hints');
        } finally {
            if (capturedRunId !== this.runId) {
                session.adInFlight = false;
            }
        }

        if (capturedRunId !== this.runId || !this.winLayer.active || this.winSession !== session) {
            session.adInFlight = false;
            return;
        }

        const outcome = resolveDoubleHintAd(this.progression, session, rewarded);
        this.progression = outcome.state;

        if (!rewarded || outcome.granted <= 0) {
            Toast.show(I18n.t('adLoading'));
            this.refreshWinOverlayProgression();
            return;
        }

        this.saveProgress();
        AnalyticsService.logEvent('win_double_hint_claim', {
            level_id: session.levelId,
            base_hints: session.baseHints,
            granted: outcome.granted,
            total_for_win: outcome.totalForWin,
            total_hints: this.progression.hints,
        });
        this.scheduleOnce(() => {
            if (this.runId !== capturedRunId) return;
            AudioService.playWin();
            HapticsKit.impact('success');
        }, 0.23);
        Toast.show(I18n.t('doubleHintToast', { n: outcome.granted }));
        this.refreshWinOverlayProgression();
        this.refreshHud();
    }

    private buildTimeUpOverlay(): void {
        const bgSpan = Math.max(3000, this.rootW + 200, this.rootH + 200);
        const dimNode = this.ui.makeNode('Dim', this.timeUpLayer, bgSpan, bgSpan);
        this.ui.addSolidBg(dimNode, UI_COLORS.scrimDark);
        this.timeUpLayer.on(Node.EventType.TOUCH_START, () => {});

        const m = this.layout.modal;
        const card = this.ui.createCard(
            this.timeUpLayer,
            'Card',
            0,
            0,
            m.timeUpModalW,
            m.timeUpModalH,
            UI_COLORS.cardBg,
        );
        this.timeUpCard = card.node;
        const s = m.timeUpModalH / 430;

        this.timeUpTitleLabel = this.ui.createLabel(this.timeUpCard, 'TimeUpTitle', {
            x: 0,
            y: Math.round(118 * s),
            w: m.modalInnerW,
            h: 76,
            text: I18n.t('timeUpTitle'),
            fontSize: 44,
            lineHeight: 56,
            bold: true,
            color: UI_COLORS.textPrimary,
        });

        this.timeUpAddBtn = this.ui.createClayButton(
            this.timeUpCard,
            'AddTimeBtn',
            0,
            Math.round(-118 * s),
            m.modalCtaW,
            Math.round(88 * s),
            'textures/atelier/cream',
            I18n.t('addTime'),
            'textures/ui/icon_video',
            async () => {
                if (this.isAdBusy() || this.winProcessedForRun) return;
                const capturedRunId = this.runId;
                this.reviveAdInFlight = true;
                let ok = false;
                try {
                    ok = await AdService.showRewardedVideo('revive_time');
                } catch {
                    // The untimed continuation remains available when the SDK rejects.
                } finally {
                    if (capturedRunId === this.runId) this.reviveAdInFlight = false;
                }
                if (capturedRunId !== this.runId || this.winProcessedForRun || !this.timeUpLayer.active) return;
                if (!ok) {
                    Toast.show(I18n.t('adLoading'));
                    return;
                }
                this.pace = 'revived';
                this.remainingTime = 60;
                this.ui.closeModal(this.timeUpLayer);
                this.timerRunning = true;
                this.refreshTimerLabel();
            },
            { fontSize: 28, iconSize: 34 },
        );
        this.timeUpAddLabel = this.timeUpAddBtn.getChildByName('Label')!.getComponent(Label)!;

        this.timeUpContinueBtn = this.ui.createClayButton(
            this.timeUpCard,
            'ContinueBtn',
            0,
            0,
            m.modalCtaW,
            Math.round(98 * s),
            'textures/atelier/green',
            I18n.t('continueSlow'),
            '',
            () => {
                if (this.isAdBusy() || !this.timeUpLayer.active) return;
                this.pace = 'unhurried';
                this.ui.closeModal(this.timeUpLayer);
                this.timerRunning = true;
                this.refreshTimerLabel();
                this.refreshHud();
            },
            { fontSize: 26 },
        );
        this.timeUpContinueLabel = this.timeUpContinueBtn.getChildByName('Label')!.getComponent(Label)!;
    }

    private buildLevelSelectOverlay(): void {
        this.levelSelectLayer.on(Node.EventType.TOUCH_START, () => {});
        this.ui.createIconSprite(this.levelSelectLayer, 'Daylight', 'textures/clouds/sky0',
            0, 0, this.rootW + 2, this.rootH + 2);
        const page = this.levelSelectCard = this.ui.makeNode('LevelPage', this.levelSelectLayer, 686, 1280);
        this.levelSelectTitleLabel = this.ui.createLabel(page, 'Title', {
            y: 493, w: 466, h: 76, text: I18n.t('selectLevel'),
            fontSize: 48, bold: true, color: new Color(102, 65, 43),
        });
        const control = (key: string, x: number, y: number, tap: () => void) => {
            const btn = this.ui.makeNode(key, page, 100, 100);
            btn.setPosition(x, y, 0);
            this.ui.createIconSprite(btn, 'Icon', 'textures/atelier/' + key, 0, 0, 78, 78);
            press(btn, tap);
            return btn;
        };
        this.levelSelectCloseBtn = control('close', 289, 548, () => {
            this.ui.closeModal(this.levelSelectLayer);
            if (!this.homeLayer.active) {
                this.timerRunning = !this.winLayer.active && !this.timeUpLayer.active && !this.pauseLayer.active;
            }
        });
        this.levelGridContainer = this.ui.makeNode('LevelGrid', page, 620, 830);
        const turn = (delta: number) => {
            const count = Math.ceil(LEVELS.length / 20);
            this.levelSelectPage = (this.levelSelectPage + delta + count) % count;
            this.renderLevelSelectPage();
        };
        this.levelPrevBtn = control('left', -172, -498, () => turn(-1));
        this.levelNextBtn = control('right', 172, -498, () => turn(1));
        this.levelPageLabel = this.ui.createLabel(page, 'Range', {
            y: -498, w: 208, h: 62, fontSize: 34, bold: true, color: UI_COLORS.textPrimary,
        });
        this.layoutLevelSelect();
    }

    private layoutLevelSelect(): void {
        const { cloud: { scale }, centerX, topEdge, bottomEdge } = this.layout;
        this.levelSelectCard.setScale(scale, scale, 1);
        this.levelSelectCard.setPosition(centerX, (topEdge + bottomEdge) / 2, 0);
    }

    private openLevelSelect(): void {
        if ((!this.homeLayer.active && this.winProcessedForRun) || this.isAdBusy()) return;
        this.timerRunning = false;
        this.cancelDrag();
        this.levelSelectPage = Math.floor(this.currentLevelIndex / 20);
        this.renderLevelSelectPage();
        this.ui.openModal(this.levelSelectLayer, false);
    }

    private renderLevelSelectPage(): void {
        this.levelGridContainer.destroyAllChildren();
        this.levelGridContainer.removeAllChildren();
        const start = this.levelSelectPage * 20;
        const end = Math.min(LEVELS.length, start + 20);
        this.levelPageLabel.string = `${start + 1} – ${end}`;
        for (let idx = start; idx < end; idx++) {
            const local = idx - start;
            const btn = this.ui.makeNode(`LvBtn_${idx}`, this.levelGridContainer, 146, 150);
            btn.setPosition((local % 4 - 1.5) * 155, (2 - Math.floor(local / 4)) * 166, 0);
            const locked = idx > this.maxUnlockedIndex;
            const current = idx === this.currentLevelIndex;
            const id = LEVELS[idx].id;
            const best = locked ? 0 : this.progression.bestLevelStars[id] || this.levelStars[id] || 0;
            const tile = locked ? 'oat' : current ? 'peach' : 'mint';
            const size = current ? 138 : 126;
            const bg = this.ui.createIconSprite(btn, 'Tile', 'textures/soft/' + tile, 0, 0, size, size);
            if (locked) bg.node.addComponent(UIOpacity).opacity = 186;
            this.ui.createLabel(btn, 'Number', {
                y: best ? 15 : 0, w: 106, h: 61, text: String(idx + 1), fontSize: locked ? 34 : 42,
                bold: !locked, color: locked ? new Color(122, 103, 84) : UI_COLORS.textPrimary,
            });
            for (let i = 0; i < best; i++) {
                this.ui.createIconSprite(btn, 'Star', 'textures/atelier/sun', (i - (best - 1) / 2) * 30, -30, 28, 28);
            }
            if (locked && (idx === this.maxUnlockedIndex + 1 || idx === start)) {
                this.ui.createIconSprite(btn, 'Lock', 'textures/atelier/lock', 43, 41, 33, 36);
            }
            if (locked) continue;
            press(btn, () => {
                if (this.isAdBusy()) return;
                this.ui.closeModal(this.levelSelectLayer);
                this.loadLevel(idx);
            });
        }
    }

    private toggleSound(): void {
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
        this.ui.loadSprite(iconPath, (sf) => {
            if (this.soundIconSprite?.isValid) {
                this.ui.applySpriteSafe(this.soundIconSprite, sf);
            }
        });
    }

    private loadLevel(index: number): void {
        this.runId += 1;
        this.winProcessedForRun = false;
        this.hudLayer.active = true;
        Tween.stopAllByTarget(this.packingLayer);
        this.packingLayer.setPosition(0, 0, 0);
        this.packingLayer.setScale(1, 1, 1);
        const trayOpacity = this.trayCardNode.getComponent(UIOpacity)!;
        Tween.stopAllByTarget(trayOpacity);
        trayOpacity.opacity = 255;
        this.hintAdInFlight = false;
        this.reviveAdInFlight = false;
        this.winSession = null;
        this.timerMintFlashUntil = 0;

        this.currentLevelIndex = index;
        this.saveProgress();
        this.level = LEVELS[index];
        AnalyticsService.logEvent('level_start', {
            level_id: this.level.id,
            theme: this.level.theme,
        });
        this.grid = new GridModel(this.level, ITEM_CATALOG);
        this.ui.closeModal(this.winLayer);
        this.ui.closeModal(this.timeUpLayer);
        this.ui.closeModal(this.levelSelectLayer);
        this.ui.closeModal(this.pauseLayer);
        this.homeLayer.active = false;
        this.ui.closeModal(this.settingsLayer);
        this.ui.closeModal(this.privacyLayer);
        this.growthOverlay.close();
        this.chestModal?.close();

        const perks = getActivePerksFromRooms(this.progression.builtRoomItems);
        this.effectiveTimeLimit = getEffectiveTimeLimit(this.level.timeLimit, this.progression.builtRoomItems);
        this.remainingTime = this.effectiveTimeLimit;
        this.comboBonusUsedSec = 0;

        this.timerRunning = true;
        this.pace = isIntroPack(this.level.id) ? 'intro' : 'timed';
        this.hasInteracted = false;
        this.elapsedPlaying = 0;
        this.comboCount = 0;
        this.lastSnapTime = 0;
        this.activeDrag = null;
        this.snapPreview.node.active = false;
        for (const layer of [this.piecesLayer, this.dragLayer, this.boardLayer]) {
            for (const child of layer.children.slice()) child.destroy();
        }
        this.containerSpriteNode = null;
        this.pieceViews.clear();
        this.fixedItemViews = [];

        this.updateBoardGeometry();

        const boxNode = this.ui.makeNode('ContainerSprite', this.boardLayer, this.boardSize, this.boardSize);
        this.containerSpriteNode = boxNode;
        const boxSp = boxNode.addComponent(Sprite);
        boxSp.sizeMode = Sprite.SizeMode.CUSTOM;
        this.ui.loadSprite(this.level.containerSprite, (sf) => {
            if (boxSp.isValid) this.ui.applySpriteSafe(boxSp, sf);
        });

        this.applyTrayThemeVisuals();
        this.drawSubtleGridGuide();
        this.spawnFixedObstacles();
        this.spawnPieces();

        if (perks.starterAnchorCount > 0 && this.level.pieces.length >= 6) {
            const anchorRes = this.grid.applyStarterAnchorPerk(this.level.pieces, perks.starterAnchorCount);
            for (let i = 0; i < anchorRes.picks.length; i++) {
                const pick = anchorRes.picks[i];
                const pv = this.pieceViews.get(pick.spec.id);
                if (pv) {
                    this.snapPieceToGrid(pv, pick.spec.solution.x, pick.spec.solution.y, pick.spec.solution.rot);
                    this.markPieceHintLocked(pv);
                }
            }
        }

        this.refreshHud();
    }

    private updateBoardGeometry(): void {
        const gp = this.layout.gameplay;
        // The square source art includes generous margins around the actual case.
        const zoom = this.level.theme === 'fridge' ? 1.07 : 1.22;
        this.boardSize = gp.boardSize * zoom;
        this.boardCenterY = gp.boardCenterY;
        this.boardLayer.setPosition(gp.boardBox.x, this.boardCenterY, 0);
        this.boardLayer.getComponent(UITransform)?.setContentSize(gp.boardSize, gp.boardSize);

        const innerW = this.boardSize * this.level.innerRect.w;
        const innerH = this.boardSize * this.level.innerRect.h;
        this.cellSize = Math.min(innerW / this.level.cols, innerH / this.level.rows);

        const totalGridW = this.cellSize * this.level.cols;
        const totalGridH = this.cellSize * this.level.rows;
        const innerCenterX = gp.boardBox.x + (this.level.innerRect.x + this.level.innerRect.w / 2 - 0.5) * this.boardSize;
        const innerCenterY = this.boardCenterY + (0.5 - (this.level.innerRect.y + this.level.innerRect.h / 2)) * this.boardSize;

        this.gridOriginX = innerCenterX - totalGridW / 2;
        this.gridOriginY = innerCenterY + totalGridH / 2;
    }

    private drawSubtleGridGuide(): void {
        this.emptySlots.clear();
        for (const child of this.gridGuide.children.slice()) child.destroy();

        const fixedCovered = new Set<string>();
        for (const fix of this.level.fixedItems || []) {
            const def = ITEM_CATALOG[fix.itemKey];
            if (!def) continue;
            for (const c of rotateCells(def.cells, fix.rot)) {
                fixedCovered.add(`${fix.x + c.x},${fix.y + c.y}`);
            }
        }

        const cs = this.cellSize;
        for (let r = 0; r < this.level.rows; r++) {
            for (let c = 0; c < this.level.cols; c++) {
                const x = this.gridOriginX + (c + 0.5) * cs;
                const y = this.gridOriginY - (r + 0.5) * cs;
                if (fixedCovered.has(`${c},${r}`)) continue;
                if (this.grid.isBlocked(c, r)) {
                    this.ui.createIconSprite(this.gridGuide, 'Stopper', 'textures/soft/stop_' + this.level.theme, x, y, cs * 0.96);
                } else {
                    const width = cs * (1 - TRAY_GAP);
                    const pad = clayPad(this.ui, this.gridGuide, 'oat', cs, x, y, width, width, 137);
                    this.emptySlots.set(c + ',' + r, pad);
                }
            }
        }
    }

    private syncEmptySlots(): void {
        const occupied = this.grid.buildOccupancy(this.activeDrag?.pv.spec.id);
        this.emptySlots.forEach((slot, key) => { slot.active = !occupied.has(key); });
    }

    private spawnFixedObstacles(): void {
        for (const fix of this.level.fixedItems || []) {
            const def = ITEM_CATALOG[fix.itemKey];
            if (!def) continue;
            const baseBounds = getCellsBounds(def.cells);
            const pxW = baseBounds.w * this.cellSize;
            const pxH = baseBounds.h * this.cellSize;

            const fNode = this.ui.makeNode(`Fixed_${fix.itemKey}`, this.piecesLayer, pxW, pxH);
            fNode.setPosition(this.gridToWorldCenter(fix.itemKey, fix.x, fix.y, fix.rot));
            fNode.angle = -fix.rot * 90;

            drawPiece(this.ui, fNode, def, baseBounds.w, baseBounds.h, this.cellSize);

            const strapWidth = Math.max(pxW, pxH) * 0.74;
            const strapKey = this.level.theme === 'bento' || this.level.theme === 'fridge' ? 'cocoa' : 'tan';
            const strap = this.ui.createIconSprite(fNode, 'Strap', 'textures/soft/strap_' + strapKey,
                0, 0, strapWidth, strapWidth * 0.35);
            strap.node.angle = fix.rot * 90;

            this.fixedItemViews.push({
                node: fNode,
                itemKey: fix.itemKey,
                gx: fix.x,
                gy: fix.y,
                rot: fix.rot,
                baseCellSize: this.cellSize,
            });
        }
    }

    private computeTraySlotMetrics(count: number): {
        cols: number;
        rows: number;
        slotW: number;
        slotH: number;
        trayW: number;
        trayCenterX: number;
        trayCenterY: number;
    } {
        const gp = this.layout.gameplay;
        const innerTrayW = Math.max(240, gp.trayW - 32);
        const innerTrayH = Math.max(180, gp.trayH - 28);
        const cols = count <= 8 ? 4 : count <= 12 ? 5 : 6;
        const rows = Math.ceil(count / cols);
        const slotW = innerTrayW / cols;
        const slotH = innerTrayH / Math.max(2, rows);
        return {
            cols,
            rows,
            slotW,
            slotH,
            trayW: innerTrayW,
            trayCenterX: gp.trayBox.x,
            trayCenterY: gp.trayCenterY,
        };
    }

    private spawnPieces(): void {
        const gp = this.layout.gameplay;
        const count = this.level.pieces.length;
        const trayMetrics = this.computeTraySlotMetrics(count);
        const { cols, rows, slotW, slotH, trayCenterY } = trayMetrics;

        this.level.pieces.forEach((spec, idx) => {
            const def = ITEM_CATALOG[spec.itemKey];
            const row = Math.floor(idx / cols);
            const homeX = trayX(gp.trayBox.x, slotW, cols, this.level.pieces.length, idx);
            const homeY = trayCenterY + (rows - 1 - row - (rows - 1) / 2) * slotH;

            const baseBounds = getCellsBounds(def.cells);
            const pxW = baseBounds.w * this.cellSize;
            const pxH = baseBounds.h * this.cellSize;

            const homeScale = Math.min((slotW - 14) / Math.max(pxW, pxH), (slotH - 14) / Math.max(pxW, pxH), 0.93);

            const pNode = this.ui.makeNode(`Piece_${spec.id}`, this.piecesLayer, pxW, pxH);
            pNode.setPosition(homeX, homeY, 0);
            pNode.setScale(homeScale, homeScale, 1);
            pNode.angle = -spec.initialRot * 90;

            const { spriteNode, shadowNode } = drawPiece(this.ui, pNode, def, baseBounds.w, baseBounds.h, this.cellSize);

            if (spec.lockedRot && def.cells.length > 0) {
                const c0 = def.cells[0];
                const lx = -(baseBounds.w * this.cellSize) / 2 + (c0.x + 0.5) * this.cellSize;
                const ly = (baseBounds.h * this.cellSize) / 2 - (c0.y + 0.5) * this.cellSize;
                const badgeSize = Math.max(34, Math.min(44, this.cellSize * 0.48));
                const lockNode = this.ui.makeNode('LockBadge', pNode, badgeSize, badgeSize);
                lockNode.setPosition(lx, ly, 0);
                lockNode.angle = spec.initialRot * 90;
                const lockSp = lockNode.addComponent(Sprite);
                lockSp.sizeMode = Sprite.SizeMode.CUSTOM;
                this.ui.loadSprite('textures/ui/icon_lock', (sf) => {
                    if (lockSp.isValid) this.ui.applySpriteSafe(lockSp, sf);
                });
            }

            const pv: PieceView = {
                spec,
                node: pNode,
                spriteNode,
                shadowNode,
                rot: spec.initialRot,
                homePos: new Vec3(homeX, homeY, 0),
                homeScale,
                baseCellSize: this.cellSize,
                isPlaced: false,
            };
            this.pieceViews.set(spec.id, pv);
        });
    }

    private getBoardScaleForPiece(pv: PieceView): number {
        return pv.baseCellSize > 0 ? this.cellSize / pv.baseCellSize : 1;
    }

    private showMiniToast(text: string, pos: Vec3): void {
        const toast = this.ui.makeNode('MiniToast', this.dragLayer, 230, 44);
        const minX = this.layout ? this.layout.leftBound + 115 : -230;
        const maxX = this.layout ? this.layout.rightBound - 115 : 230;
        const clampedX = Math.max(minX, Math.min(maxX, pos.x));
        toast.setPosition(clampedX, pos.y + 72, 0);
        const bg = toast.addComponent(Graphics);
        bg.fillColor = new Color(82, 58, 38, 230);
        bg.roundRect(-115, -22, 230, 44, 22);
        bg.fill();
        this.ui.createLabel(toast, 'Lbl', {
            x: 0,
            y: 0,
            w: 220,
            h: 40,
            text,
            fontSize: 21,
            lineHeight: 28,
            bold: true,
            color: [255, 246, 230, 255],
        });
        const op = toast.addComponent(UIOpacity);
        op.opacity = 255;
        tween(toast)
            .by(0.85, { position: new Vec3(0, 26, 0) }, { easing: 'quadOut' })
            .call(() => toast.destroy())
            .start();
        tween(op).delay(0.45).to(0.4, { opacity: 0 }).start();
    }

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
            const cellW = pv.baseCellSize * scaleX;
            const cellH = pv.baseCellSize * scaleY;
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

            const maxTol = pv.isPlaced ? 20 : Math.min(59, this.cellSize * 0.85);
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

    private cancelDrag(): void {
        const drag = this.activeDrag;
        if (!drag) return;
        this.activeDrag = null;
        this.snapPreview.node.active = false;
        const pv = drag.pv;
        const shadow = pv.shadowNode.getComponent(UIOpacity);
        if (shadow) shadow.opacity = 55;
        this.syncEmptySlots();
        if (drag.wasPlaced) {
            this.snapPieceToGrid(pv, drag.prevGridX, drag.prevGridY, drag.prevRot);
        } else {
            this.returnPieceHome(pv);
        }
    }

    private bindBoardTouchEvents(): void {
        const uiTf = this.touchCaptureNode.getComponent(UITransform)!;

        this.touchCaptureNode.on(Node.EventType.TOUCH_START, (e: EventTouch) => {
            if (this.activeDrag) return;
            if (this.winProcessedForRun || this.isAdBusy() || this.isAnyModalOpen()) {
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

            // Keep the previous placement committed until a valid drop replaces it.
            // GridModel.canPlace ignores the moving piece's own occupied cells.
            this.hasInteracted = true;
            pv.node.parent = this.dragLayer;
            const shadowOp = pv.shadowNode.getComponent(UIOpacity);
            if (shadowOp) shadowOp.opacity = 160;
            const dragScale = this.getBoardScaleForPiece(pv) * 1.035;
            Tween.stopAllByTarget(pv.node);
            tween(pv.node)
                .to(0.055, { scale: new Vec3(dragScale * 0.96, dragScale * 1.06, 1) }, { easing: 'quadOut' })
                .to(0.09, { scale: new Vec3(dragScale, dragScale, 1) }, { easing: 'sineOut' })
                .start();

            const startNodePos = pv.node.position.clone();
            this.activeDrag = {
                pv,
                touchId: e.getID(),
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
            if (wasPlaced) this.syncEmptySlots();
        });

        this.touchCaptureNode.on(Node.EventType.TOUCH_MOVE, (e: EventTouch) => {
            if (!this.activeDrag || this.activeDrag.touchId !== e.getID()) return;
            const drag = this.activeDrag;
            const pv = drag.pv;
            const cur = e.getUILocation();
            const dx = cur.x - drag.startWorld.x;
            const dy = cur.y - drag.startWorld.y;
            if (Math.hypot(dx, dy) > 12) drag.moved = true;

            if (drag.moved) {
                const liftOffsetY = Math.min(84, this.cellSize * 0.8, Math.hypot(dx, dy) * 0.65);
                const rawPos = new Vec3(
                    drag.startNodePos.x + dx,
                    drag.startNodePos.y + dy + liftOffsetY,
                    0,
                );
                drag.lastRawPos.set(rawPos);

                const snap = this.findBestSnapTarget(pv, rawPos);
                if (snap && snap.valid) {
                    const maxR = snapRadius(this.cellSize);
                    const closeness = Math.max(0, Math.min(1, 1 - snap.dist / maxR));
                    const pull = 0.24 + 0.52 * closeness;
                    pv.node.setPosition(
                        rawPos.x + (snap.worldCenter.x - rawPos.x) * pull,
                        rawPos.y + (snap.worldCenter.y - rawPos.y) * pull,
                        0,
                    );
                    const snapKey = `${snap.gx},${snap.gy}`;
                    if (snapKey !== drag.lastSnapKey) {
                        drag.lastSnapKey = snapKey;
                        if (AudioService.playHoverSnap()) HapticsKit.impact('light');
                    }
                } else {
                    pv.node.setPosition(rawPos);
                    drag.lastSnapKey = '';
                }
                this.updateSnapPreview(pv, snap);
            }
        });

        const finishTouch = (e: EventTouch) => {
            if (!this.activeDrag || this.activeDrag.touchId !== e.getID()) return;
            const drag = this.activeDrag;
            const pv = drag.pv;
            this.activeDrag = null;
            this.snapPreview.node.active = false;

            const shadowOp = pv.shadowNode.getComponent(UIOpacity);
            if (shadowOp) shadowOp.opacity = 55;

            if (!drag.moved) {
                if (pv.spec.lockedRot) {
                    AudioService.playReject();
                    HapticsKit.impact('warning');
                    const curPos = drag.wasPlaced
                        ? this.gridToWorldCenter(pv.spec.itemKey, drag.prevGridX, drag.prevGridY, pv.rot)
                        : pv.homePos;
                    pv.node.parent = this.piecesLayer;
                    const targetScale = drag.wasPlaced ? this.getBoardScaleForPiece(pv) : pv.homeScale;
                    Tween.stopAllByTarget(pv.node);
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
                    if (this.grid.place(pv.spec.id, pv.spec.itemKey, drag.prevGridX, drag.prevGridY, nextRot)) {
                        this.snapPieceToGrid(pv, drag.prevGridX, drag.prevGridY, nextRot);
                    } else {
                        this.snapPieceToGrid(pv, drag.prevGridX, drag.prevGridY, drag.prevRot);
                    }
                } else {
                    pv.rot = nextRot;
                    pv.node.parent = this.piecesLayer;
                    Tween.stopAllByTarget(pv.node);
                    tween(pv.node)
                        .to(0.11, { angle: nearestAngle(pv.node.angle, pv.rot), scale: new Vec3(pv.homeScale, pv.homeScale, 1) }, { easing: 'backOut' })
                        .start();
                }
                this.refreshHud();
                return;
            }

            const snap = this.findBestSnapTarget(pv, drag.lastRawPos);
            if (snap && snap.valid && this.grid.place(pv.spec.id, pv.spec.itemKey, snap.gx, snap.gy, pv.rot)) {
                const def = ITEM_CATALOG[pv.spec.itemKey];
                this.snapPieceToGrid(pv, snap.gx, snap.gy, pv.rot);

                // Exploit-free Combo Rhythm: ONLY fresh tray-to-board placements (!drag.wasPlaced) advance combo & grant +2s
                if (!drag.wasPlaced) {
                    const nowMs = Date.now();
                    this.comboCount = nowMs - this.lastSnapTime <= 2800 ? this.comboCount + 1 : 1;
                    this.lastSnapTime = nowMs;

                    if (this.comboCount > 0 && this.comboCount % 3 === 0) {
                        const perks = getActivePerksFromRooms(this.progression.builtRoomItems);
                        if (
                            (this.pace === 'timed' || this.pace === 'revived') &&
                            perks.comboBonusSec > 0 &&
                            this.comboBonusUsedSec < MAX_COMBO_TIME_BONUS_PER_LEVEL &&
                            this.timerRunning
                        ) {
                            const addSec = Math.min(
                                perks.comboBonusSec,
                                MAX_COMBO_TIME_BONUS_PER_LEVEL - this.comboBonusUsedSec,
                            );
                            if (addSec > 0) {
                                this.remainingTime = Math.min(this.effectiveTimeLimit, this.remainingTime + addSec);
                                this.comboBonusUsedSec += addSec;
                                this.timerMintFlashUntil = Date.now() + 750;
                                this.refreshTimerLabel();
                                this.showMiniToast(
                                    I18n.t('comboTimeToast', { n: addSec }),
                                    this.gridToWorldCenter(pv.spec.itemKey, snap.gx, snap.gy, pv.rot),
                                );
                            }
                        }
                    }
                }
                const combo = drag.wasPlaced ? 0 : this.comboCount;
                const run = this.runId;
                this.scheduleOnce(() => {
                    if (run !== this.runId || !pv.node.isValid || this.isAnyModalOpen()) return;
                    AudioService.playSnap(def.material, combo);
                    HapticsKit.impact('medium');
                }, 0.06);
                this.refreshHud();
                this.checkWin();
            } else {
                const tray = this.layout.gameplay.trayBox;
                const inTray = Math.abs(drag.lastRawPos.x - tray.x) <= tray.w / 2 &&
                    drag.lastRawPos.y <= tray.y + tray.h / 2 + 80;
                if (drag.wasPlaced && !inTray) {
                    this.snapPieceToGrid(pv, drag.prevGridX, drag.prevGridY, drag.prevRot);
                } else {
                    if (drag.wasPlaced) this.grid.remove(pv.spec.id);
                    this.returnPieceHome(pv);
                }
                this.refreshHud();
            }
        };

        this.touchCaptureNode.on(Node.EventType.TOUCH_END, finishTouch);
        this.touchCaptureNode.on(Node.EventType.TOUCH_CANCEL, (e: EventTouch) => {
            if (this.activeDrag?.touchId === e.getID()) this.cancelDrag();
        });
    }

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

        const boardMargin = 1.65;
        if (
            fx < -boardMargin ||
            fy < -boardMargin ||
            fx > this.level.cols - bounds.w + boardMargin ||
            fy > this.level.rows - bounds.h + boardMargin
        ) {
            return null;
        }

        const magnetRadius = snapRadius(this.cellSize);
        let bestGx = -1;
        let bestGy = -1;
        let bestDist = Infinity;
        let bestCenter: Vec3 | null = null;

        const maxGx = this.level.cols - bounds.w;
        const maxGy = this.level.rows - bounds.h;
        const range = magnetRadius / this.cellSize;
        for (let gy = Math.max(0, Math.ceil(fy - range)); gy <= Math.min(maxGy, fy + range); gy++) {
            for (let gx = Math.max(0, Math.ceil(fx - range)); gx <= Math.min(maxGx, fx + range); gx++) {
                if (!this.grid.canPlace(pv.spec.id, pv.spec.itemKey, gx, gy, pv.rot)) continue;
                const wc = this.gridToWorldCenter(pv.spec.itemKey, gx, gy, pv.rot);
                const d = Math.hypot(rawPos.x - wc.x, rawPos.y - wc.y);
                // Keep the previous cell at a boundary until its neighbor is clearly closer.
                const sticky = this.activeDrag?.lastSnapKey === `${gx},${gy}`;
                const score = d - (sticky ? 0.1 * this.cellSize : 0);
                if (d <= magnetRadius && score < bestDist) {
                    bestDist = score;
                    bestGx = gx;
                    bestGy = gy;
                    bestCenter = wc;
                }
            }
        }

        if (bestCenter) {
            return { gx: bestGx, gy: bestGy, valid: true, worldCenter: bestCenter, dist: Math.hypot(rawPos.x - bestCenter.x, rawPos.y - bestCenter.y) };
        }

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
    ): void {
        const preview = this.snapPreview;
        const node = preview.node;
        node.active = false;
        if (!cand) return;
        const cells = ITEM_CATALOG[pv.spec.itemKey].cells;
        const { w, h } = getCellsBounds(cells);
        const rotated = pv.rot % 2 !== 0;
        if (cand.gx < 0 || cand.gy < 0 || cand.gx + (rotated ? h : w) > this.level.cols ||
            cand.gy + (rotated ? w : h) > this.level.rows) return;
        node.angle = -pv.rot * 90;
        node.setPosition(this.gridToWorldCenter(pv.spec.itemKey, cand.gx, cand.gy, pv.rot));
        node.getComponent(UITransform)!.setContentSize(w * this.cellSize, h * this.cellSize);
        this.ui.applySpriteSafe(preview, this.ui.getTrayFrame(cells, w, h));
        preview.color = cand.valid ? new Color(100, 192, 154, 182) : new Color(231, 169, 93, 90);
        node.active = true;
    }

    private gridToWorldCenter(itemKey: string, gx: number, gy: number, rot: number): Vec3 {
        const def = ITEM_CATALOG[itemKey];
        const bounds = getCellsBounds(rotateCells(def.cells, rot));
        const cx = this.gridOriginX + (gx + bounds.w / 2) * this.cellSize;
        const cy = this.gridOriginY - (gy + bounds.h / 2) * this.cellSize;
        return new Vec3(cx, cy, 0);
    }

    private snapPieceToGrid(pv: PieceView, gx: number, gy: number, rot: number): void {
        Tween.stopAllByTarget(pv.node);
        pv.isPlaced = true;
        pv.rot = rot;
        pv.node.parent = this.piecesLayer;
        const target = this.gridToWorldCenter(pv.spec.itemKey, gx, gy, rot);
        const bs = this.getBoardScaleForPiece(pv);
        tween(pv.node)
            .to(0.085, { position: target, angle: nearestAngle(pv.node.angle, rot), scale: new Vec3(bs * 1.08, bs * 0.94, 1) }, { easing: 'quadOut' })
            .to(0.075, { scale: new Vec3(bs * 0.97, bs * 1.04, 1) }, { easing: 'quadInOut' })
            .to(0.07, { scale: new Vec3(bs, bs, 1) }, { easing: 'backOut' })
            .start();
    }

    private returnPieceHome(pv: PieceView): void {
        Tween.stopAllByTarget(pv.node);
        pv.isPlaced = false;
        pv.node.parent = this.piecesLayer;
        tween(pv.node)
            .to(0.16, {
                position: pv.homePos,
                angle: nearestAngle(pv.node.angle, pv.rot),
                scale: new Vec3(pv.homeScale, pv.homeScale, 1),
            }, { easing: 'quadOut' })
            .start();
    }

    private markPieceHintLocked(pv: PieceView): void {
        const sp = pv.spriteNode.getComponent(Sprite);
        if (sp) {
            sp.color = new Color(255, 240, 192, 255);
        }
        if (!pv.node.getChildByName('HintLockBadge')) {
            const def = ITEM_CATALOG[pv.spec.itemKey];
            const firstCell = def?.cells[0] || { x: 0, y: 0 };
            const baseBounds = def ? getCellsBounds(def.cells) : { w: 1, h: 1 };
            const lx = -(baseBounds.w * pv.baseCellSize) / 2 + (firstCell.x + 0.5) * pv.baseCellSize;
            const ly = (baseBounds.h * pv.baseCellSize) / 2 - (firstCell.y + 0.5) * pv.baseCellSize;
            const badgeSize = Math.max(26, Math.min(34, pv.baseCellSize * 0.38));
            const badge = this.ui.makeNode('HintLockBadge', pv.node, badgeSize, badgeSize);
            badge.setPosition(lx + pv.baseCellSize * 0.22, ly - pv.baseCellSize * 0.22, 0);
            badge.angle = pv.rot * 90;
            const badgeSp = badge.addComponent(Sprite);
            badgeSp.sizeMode = Sprite.SizeMode.CUSTOM;
            badgeSp.color = new Color(246, 188, 66, 240);
            this.ui.loadSprite('textures/ui/icon_lock', (sf) => {
                if (badgeSp.isValid) this.ui.applySpriteSafe(badgeSp, sf);
            });
        }
    }

    private async onHintClick(): Promise<void> {
        if (this.winProcessedForRun || this.activeDrag !== null || this.isAdBusy() || this.isAnyModalOpen()) {
            return;
        }

        const hasUnsolved = this.level.pieces.some((p) => !this.grid.isPieceAtSolution(p));
        if (!hasUnsolved) return;

        const perks = getActivePerksFromRooms(this.progression.builtRoomItems);
        let source: 'inventory' | 'rewarded_ad' = 'inventory';
        let result: SmartHintResult;

        if (this.progression.hints > 0) {
            result = this.grid.applySmartHint(this.level.pieces, perks.hintExtraPieces);
            if (result.placedIds.length === 0) return;

            const consumed = consumeHint(this.progression);
            if (!consumed.consumed) return;
            this.progression = consumed.state;
            this.saveProgress();
        } else {
            source = 'rewarded_ad';
            const capturedRunId = this.runId;
            const wasTimerRunning = this.timerRunning;
            this.timerRunning = false;
            this.hintAdInFlight = true;
            let rewarded = false;
            try {
                rewarded = await AdService.showRewardedVideo('hint_pack');
            } finally {
                this.hintAdInFlight = false;
            }

            if (capturedRunId !== this.runId || this.winProcessedForRun || this.isAnyModalOpen()) {
                return;
            }

            if (!rewarded) {
                if (wasTimerRunning) this.timerRunning = true;
                Toast.show(I18n.t('adLoading'));
                return;
            }

            if (wasTimerRunning) this.timerRunning = true;
            result = this.grid.applySmartHint(this.level.pieces, perks.hintExtraPieces);
            if (result.placedIds.length === 0) return;
        }

        AnalyticsService.logEvent('hint_used', {
            level_id: this.level.id,
            source,
            placed: result.placedIds.length,
            evicted: result.evictedIds.length,
            remaining: this.progression.hints,
        });

        this.applySmartHintEffects(result);
    }

    private applySmartHintEffects(result: SmartHintResult): void {
        for (const evId of result.evictedIds) {
            const evPv = this.pieceViews.get(evId);
            if (evPv) this.returnPieceHome(evPv);
        }

        const capturedRunId = this.runId;
        result.picks.forEach((pick, idx) => {
            const pv = this.pieceViews.get(pick.spec.id);
            if (!pv) return;
            const snapOne = () => {
                if (capturedRunId !== this.runId || !pv.node.isValid) return;
                const def = ITEM_CATALOG[pick.spec.itemKey];
                if (def) AudioService.playSnap(def.material, idx);
                HapticsKit.impact('medium');
                this.snapPieceToGrid(pv, pick.spec.solution.x, pick.spec.solution.y, pick.spec.solution.rot);
                this.markPieceHintLocked(pv);
            };
            if (idx === 0) {
                snapOne();
            } else {
                this.scheduleOnce(snapOne, idx * 0.09);
            }
        });

        const perks = getActivePerksFromRooms(this.progression.builtRoomItems);
        this.hasInteracted = true;
        const timed = this.pace === 'timed' || this.pace === 'revived';
        if (this.timerRunning && timed) {
            this.remainingTime = Math.min(this.effectiveTimeLimit, this.remainingTime + perks.hintTimeBonusSec);
            this.timerMintFlashUntil = Date.now() + 750;
            this.refreshTimerLabel();
        }

        if (!this.grid.isComplete(this.level.pieces.length)) {
            Toast.show(I18n.t(timed ? 'smartHintToast' : 'relaxedHint', { n: result.placedIds.length, sec: perks.hintTimeBonusSec }));
        }
        this.refreshHud();

        if (this.grid.isComplete(this.level.pieces.length) && !this.winProcessedForRun) {
            this.winProcessedForRun = true;
            this.timerRunning = false;
            const winDelay = Math.max(0, (result.picks.length - 1) * 0.09 + 0.14);
            if (winDelay === 0) {
                this.executeWinFlow();
            } else {
                this.scheduleOnce(() => {
                    if (capturedRunId === this.runId) {
                        this.executeWinFlow();
                    }
                }, winDelay);
            }
        }
    }

    private refreshHud(): void {
        if (!this.level || !this.grid) return;
        this.levelLabel.string = I18n.t('level', { n: this.level.id });
        this.tipLabel.node.active = this.level.id === 1 && this.grid.getPlacedCount() === 0 && !this.levelStars[1];
        this.syncEmptySlots();
        const hints = this.progression.hints;
        this.hintBtnLabel.node.active = hints > 0;
        this.hintBtnLabel.string = String(hints);
        this.hintVideoIcon.active = hints <= 0;
        this.refreshTimerLabel();
    }

    private pieceCount(): string {
        return this.grid.getPlacedCount() + ' / ' + this.level.pieces.length;
    }

    private refreshTimerLabel(): void {
        if (this.pace === 'intro' || this.pace === 'unhurried') {
            this.timerLabel.string = this.pieceCount();
            this.timerLabel.color = this.ui.toColor(UI_COLORS.textSecondary);
            return;
        }
        const sec = Math.max(0, Math.ceil(this.remainingTime));
        if (sec >= 60) {
            const m = Math.floor(sec / 60);
            const s = sec % 60;
            this.timerLabel.string = `${m}:${s < 10 ? '0' : ''}${s}`;
        } else {
            this.timerLabel.string = `${sec}s`;
        }
        if (Date.now() < this.timerMintFlashUntil) {
            this.timerLabel.color = this.ui.toColor(UI_COLORS.textAccentMint);
        } else {
            this.timerLabel.color = sec <= 15
                ? new Color(214, 86, 76, 255)
                : this.ui.toColor(UI_COLORS.textPrimary);
        }
    }

    private onTimeUp(): void {
        if (this.winProcessedForRun || this.winLayer.active || this.homeLayer.active) return;
        AnalyticsService.logEvent('packing_time_up', {
            level_id: this.level.id,
            theme: this.level.theme,
            placed: this.grid.getPlacedCount(),
            total: this.level.pieces.length,
        });
        this.cancelDrag();
        this.ui.openModal(this.timeUpLayer, true);
    }

    private checkWin(): void {
        if (this.winProcessedForRun || !this.grid.isComplete(this.level.pieces.length)) return;
        this.winProcessedForRun = true;
        this.timerRunning = false;
        this.executeWinFlow();
    }

    private executeWinFlow(): void {
        const capturedRunId = this.runId;
        this.winStreak++;
        this.hudLayer.active = false;
        tween(this.packingLayer).delay(0.21)
            .to(0.5, this.finishPose(), { easing: 'sineInOut' }).start();
        tween(this.trayCardNode.getComponent(UIOpacity)!)
            .to(0.34, { opacity: 0 }, { easing: 'quadOut' }).start();
        const earnedStars = packingStars(this.pace, this.remainingTime, this.level.timeLimit);

        if (this.currentLevelIndex + 1 > this.maxUnlockedIndex && this.currentLevelIndex + 1 < LEVELS.length) {
            this.maxUnlockedIndex = this.currentLevelIndex + 1;
        }

        const outcome = completeLevelSession(this.progression, {
            levelId: this.level.id,
            stars: earnedStars,
            todayStr: formatLocalDateStr(),
        });
        this.progression = outcome.state;
        this.levelStars = { ...this.progression.bestLevelStars };
        this.winSession = outcome.winSession;

        this.saveProgress();
        AnalyticsService.logEvent('level_complete', {
            level_id: this.level.id,
            theme: this.level.theme,
            stars: earnedStars,
            duration_sec: Math.round(this.elapsedPlaying),
            base_hints: outcome.baseHints,
            stars_gained: outcome.spendableStarsGained,
            star_balance: this.progression.starBalance,
        });
        this.refreshHud();
        this.scheduleOnce(() => {
            if (this.runId !== capturedRunId) return;
            AudioService.playWin();
            HapticsKit.impact('success');
        }, 0.23);

        // The completed box is also the reward screen. Remove interaction-only overlays.
        const retire = (node: Node | null) => {
            if (!node) return;
            const fade = node.getComponent(UIOpacity) ?? node.addComponent(UIOpacity);
            tween(fade).to(0.18, { opacity: 0 }).start();
        };
        this.fixedItemViews.forEach(fix => retire(fix.node.getChildByName('Strap')));
        this.pieceViews.forEach(pv => {
            retire(pv.node.getChildByName('LockBadge'));
            retire(pv.node.getChildByName('HintLockBadge'));
            const face = pv.spriteNode.getComponent(Sprite);
            if (face) face.color = Color.WHITE;
            this.scheduleOnce(() => {
                if (capturedRunId !== this.runId || !pv.node.isValid) return;
                const bs = this.getBoardScaleForPiece(pv);
                tween(pv.node)
                    .to(0.08, { scale: new Vec3(bs * 1.025, bs * 1.025, 1) })
                    .to(0.11, { scale: new Vec3(bs, bs, 1) }, { easing: 'backOut' })
                    .start();
            }, 0.25 + 0.32 * (this.grid.getPlaced(pv.spec.id)?.x ?? 0) / this.level.cols);
        });

        this.scheduleOnce(() => {
            if (capturedRunId === this.runId && this.winProcessedForRun && this.winSession) this.celebrate(earnedStars);
        }, 0.68);
    }

    public relayout(): void {
        if (!this.ui) return;
        this.computeCurrentLayout();
        Tween.stopAllByTarget(this.packingLayer);
        this.packingLayer.setPosition(0, 0, 0);
        this.packingLayer.setScale(1, 1, 1);
        const bgSpan = Math.max(3000, this.rootW + 200, this.rootH + 200);

        const resizeFullscreenLayer = (layer: Node | undefined) => {
            if (!layer || !layer.isValid) return;
            layer.getComponent(UITransform)?.setContentSize(bgSpan, bgSpan);
            layer.getChildByName('Daylight')?.getComponent(UITransform)?.setContentSize(this.rootW + 2, this.rootH + 2);
            const dim = layer.getChildByName('Dim');
            dim?.getComponent(UITransform)?.setContentSize(bgSpan, bgSpan);
        };

        this.bgLayer?.getComponent(UITransform)?.setContentSize(bgSpan, bgSpan);
        this.touchCaptureNode?.getComponent(UITransform)?.setContentSize(bgSpan, bgSpan);
        this.hudLayer?.getComponent(UITransform)?.setContentSize(this.rootW, this.rootH);
        resizeFullscreenLayer(this.homeLayer);
        resizeFullscreenLayer(this.winLayer);
        resizeFullscreenLayer(this.timeUpLayer);
        resizeFullscreenLayer(this.pauseLayer);
        resizeFullscreenLayer(this.levelSelectLayer);
        resizeFullscreenLayer(this.settingsLayer);
        resizeFullscreenLayer(this.privacyLayer);
        resizeFullscreenLayer(this.growthOverlay?.rootNode);
        resizeFullscreenLayer(this.chestModal?.rootNode);

        this.cloudHome?.layout(this.layout);

        // 2. Relayout Gameplay HUD, TrayCard & TipLabel
        const gp = this.layout.gameplay;
        if (this.hudLevelBtn?.isValid) this.layoutHudRow();
        if (this.tipLabel?.node?.isValid) {
            this.tipLabel.node.setPosition(gp.tipBox.x, gp.tipBox.y, 0);
            this.tipLabel.node.getComponent(UITransform)?.setContentSize(gp.tipBox.w, gp.tipBox.h);
        }
        if (this.trayCardNode?.isValid) {
            this.trayCardNode.setPosition(gp.trayBox.x, gp.trayBox.y, 0);
            this.trayCardNode.getComponent(UITransform)?.setContentSize(gp.trayBox.w, gp.trayBox.h);
        }

        // 3. Relayout Board, Fixed Items & Pieces (canceling any activeDrag cleanly)
        if (this.level && this.grid) {
            this.cancelDrag();
            this.updateBoardGeometry();
            if (this.containerSpriteNode?.isValid) {
                this.containerSpriteNode.getComponent(UITransform)?.setContentSize(this.boardSize, this.boardSize);
            }
            this.drawSubtleGridGuide();

            for (const fixView of this.fixedItemViews) {
                if (!fixView.node.isValid) continue;
                const scale = fixView.baseCellSize > 0 ? this.cellSize / fixView.baseCellSize : 1;
                fixView.node.setPosition(this.gridToWorldCenter(fixView.itemKey, fixView.gx, fixView.gy, fixView.rot));
                fixView.node.setScale(scale, scale, 1);
            }

            const trayMetrics = this.computeTraySlotMetrics(this.level.pieces.length);
            const { cols, rows, slotW, slotH, trayCenterY } = trayMetrics;

            this.level.pieces.forEach((spec, idx) => {
                const pv = this.pieceViews.get(spec.id);
                const def = ITEM_CATALOG[spec.itemKey];
                if (!pv || !pv.node.isValid || !def) return;

                const row = Math.floor(idx / cols);
                const homeX = trayX(gp.trayBox.x, slotW, cols, this.level.pieces.length, idx);
                const homeY = trayCenterY + (rows - 1 - row - (rows - 1) / 2) * slotH;
                const baseBounds = getCellsBounds(def.cells);
                const basePxW = baseBounds.w * pv.baseCellSize;
                const basePxH = baseBounds.h * pv.baseCellSize;
                const homeScale = Math.min(
                    (slotW - 14) / Math.max(1, Math.max(basePxW, basePxH)),
                    (slotH - 14) / Math.max(1, Math.max(basePxW, basePxH)),
                    0.93 * (this.cellSize / Math.max(1, pv.baseCellSize)),
                );

                pv.homePos.set(homeX, homeY, 0);
                pv.homeScale = homeScale;

                Tween.stopAllByTarget(pv.node);
                pv.node.parent = this.piecesLayer;
                const placed = this.grid.getPlaced(spec.id);
                if (placed) {
                    pv.isPlaced = true;
                    pv.rot = placed.rot;
                    const bs = this.getBoardScaleForPiece(pv);
                    pv.node.setPosition(this.gridToWorldCenter(spec.itemKey, placed.x, placed.y, placed.rot));
                    pv.node.setScale(bs, bs, 1);
                    pv.node.angle = -placed.rot * 90;
                } else {
                    pv.isPlaced = false;
                    pv.node.setPosition(pv.homePos);
                    pv.node.setScale(pv.homeScale, pv.homeScale, 1);
                    pv.node.angle = -pv.rot * 90;
                }
            });

            this.refreshHud();
        }

        // 4. Relayout Modals
        this.relayoutModals();
    }

    private relayoutModals(): void {
        const m = this.layout.modal;
        this.growthOverlay?.relayout(this.layout);
        this.chestModal?.relayout(m);

        if (this.winStage?.isValid) this.layoutWin();
        if (this.winProcessedForRun && this.winSession) {
            const pose = this.finishPose();
            this.packingLayer.setPosition(pose.position);
            this.packingLayer.setScale(pose.scale);
        }

        // TimeUp modal
        if (this.timeUpCard?.isValid) {
            const s = m.timeUpModalH / 430;
            this.timeUpCard.getComponent(UITransform)?.setContentSize(m.timeUpModalW, m.timeUpModalH);
            this.timeUpTitleLabel.node.setPosition(0, Math.round(118 * s), 0);
            this.timeUpTitleLabel.node.getComponent(UITransform)?.setContentSize(m.modalInnerW, 76);
            this.ui.layoutClayButton(this.timeUpAddBtn, 0, Math.round(-118 * s), m.modalCtaW, Math.round(88 * s));
            this.ui.layoutClayButton(this.timeUpContinueBtn, 0, 0, m.modalCtaW, Math.round(98 * s));
        }

        // Pause modal
        if (this.pauseCard?.isValid) {
            const s = m.pauseModalH / 500;
            this.pauseCard.getComponent(UITransform)?.setContentSize(m.pauseModalW, m.pauseModalH);
            this.pauseTitleLabel.node.setPosition(0, Math.round(172 * s), 0);
            this.pauseTitleLabel.node.getComponent(UITransform)?.setContentSize(m.modalInnerW, 72);
            this.ui.layoutClayButton(this.pauseResumeBtn, 0, Math.round(56 * s), m.modalCtaW, Math.round(96 * s));
            this.ui.layoutClayButton(this.pauseResetBtn, 0, Math.round(-60 * s), m.modalCtaW, Math.round(92 * s));
            const iconBtnSize = Math.round(94 * s);
            this.pauseSoundBtn.setPosition(-80, Math.round(-172 * s), 0);
            this.pauseSoundBtn.getComponent(UITransform)?.setContentSize(iconBtnSize, iconBtnSize);
            this.pauseSoundBtn.getChildByName('Icon')?.getComponent(UITransform)?.setContentSize(iconBtnSize * 0.68, iconBtnSize * 0.68);
            this.pauseHomeBtn.setPosition(80, Math.round(-172 * s), 0);
            this.pauseHomeBtn.getComponent(UITransform)?.setContentSize(iconBtnSize, iconBtnSize);
            this.pauseHomeBtn.getChildByName('Icon')?.getComponent(UITransform)?.setContentSize(iconBtnSize * 0.68, iconBtnSize * 0.68);
        }

        // Settings modal
        if (this.settingsCard?.isValid) {
            const s = m.settingsModalH / 520;
            this.settingsCard.getComponent(UITransform)?.setContentSize(m.settingsModalW, m.settingsModalH);
            this.settingsTitleLabel.node.setPosition(0, Math.round(190 * s), 0);
            this.settingsTitleLabel.node.getComponent(UITransform)?.setContentSize(Math.max(200, m.modalInnerW - 120), 64);
            this.settingsCloseBtn.setPosition(m.modalInnerW / 2 - 26, Math.round(190 * s), 0);
            this.ui.layoutClayButton(this.settingsSoundBtn, 0, Math.round(74 * s), m.modalCtaW, Math.round(92 * s));
            this.ui.layoutClayButton(this.settingsLangBtn, 0, Math.round(-44 * s), m.modalCtaW, Math.round(92 * s));
            this.ui.layoutClayButton(this.settingsPrivacyBtn, 0, Math.round(-162 * s), m.modalCtaW, Math.round(92 * s));
        }

        // Privacy modal
        if (this.privacyCard?.isValid) {
            const s = m.privacyModalH / 860;
            this.privacyCard.getComponent(UITransform)?.setContentSize(m.privacyModalW, m.privacyModalH);
            this.privacyTitleLabel.node.setPosition(0, Math.round(362 * s), 0);
            this.privacyTitleLabel.node.getComponent(UITransform)?.setContentSize(Math.max(200, m.modalInnerW - 180), 64);
            this.privacyCloseBtn.setPosition(m.modalInnerW / 2 - 26, Math.round(362 * s), 0);
            this.privacyPanel.setPosition(0, Math.round(20 * s), 0);
            this.privacyPanel.getComponent(UITransform)?.setContentSize(m.modalInnerW, Math.round(560 * s));
            this.privacyBodyLabel.node.getComponent(UITransform)?.setContentSize(m.modalInnerW - 52, Math.round(512 * s));
            this.ui.layoutClayButton(this.privacyOkBtn, 0, Math.round(-342 * s), Math.min(340, m.modalCtaW), Math.round(94 * s));
        }

        if (this.levelSelectCard?.isValid) this.layoutLevelSelect();
    }
}
