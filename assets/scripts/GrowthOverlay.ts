import { Color, Label, Node, Sprite, Tween, UITransform, Vec3, tween } from 'cc';
import { I18n } from './i18n';
import { AppLayoutMetrics, ModalLayoutMetrics } from './LayoutMetrics';
import { ProgressionState, TRAY_THEME_REQUIRED_ROOMS, isTrayThemeUnlocked } from './ProgressionModel';
import {
    ROOMS, ROOM_ITEMS_PER_ROOM, ROOM_MILESTONE_ITEM_COUNT, getRoomBuiltCount,
    getRoomById, getNextBuildableItem, isRoomUnlocked,
} from './RoomModel';
import { ChestReward, RoomId, TrayThemeId } from './types';
import { CloudUI, place, press } from './CloudUI';
import { UiFactory } from './UiFactory';
import { UI_COLORS } from './UiTheme';
import { AudioService } from './AudioService';

const ORDERED_THEMES: readonly TrayThemeId[] = ['classic', 'mint', 'peach', 'lavender'];
export interface GrowthOverlayCallbacks {
    onSelectRoom: (roomId: RoomId) => void;
    onSelectTheme: (themeId: TrayThemeId) => void;
    onLockedTheme: (themeId: TrayThemeId, requiredRoomId: RoomId) => void;
    onBuild: () => void;
    onClose: () => void;
}
export interface RoomChestModalCallbacks { onClose?: () => void; }

// Contact point at the base of each prop, measured on the 390 x 376 room cutout.
// The fourth coordinate is the height. Later items must not cover the sleeping cat.
type Prop = [number, number, number, number];
const furniture: Record<RoomId, Prop[]> = {
    room_travel: [
        [173, 283, 102, 99], [232, 120, 39, 42], [85, 268, 61, 52],
        [284, 298, 62, 54], [222, 311, 55, 38], [193, 219, 58, 82],
    ],
    room_bakery: [
        [144, 293, 109, 103], [164, 115, 26, 36], [171, 188, 61, 35],
        [240, 130, 47, 55], [310, 260, 70, 94], [311, 149, 44, 34],
    ],
    room_vanity: [
        [230, 186, 76, 105], [309, 147, 45, 38], [280, 208, 42, 45],
        [93, 265, 89, 91], [155, 305, 95, 57], [163, 117, 40, 41],
    ],
};

export class GrowthOverlay {
    readonly rootNode: Node;
    private readonly scene: CloudUI;
    private readonly closeBtnNode: Node;
    private readonly left: Node;
    private readonly right: Node;
    private readonly model: Node;
    private readonly caption: Label;
    private readonly build: Node;
    private readonly buildLabel: Label;
    private readonly note: Label;
    private readonly track: Node;
    private readonly slots: Sprite[];
    private readonly tray: Node;
    private readonly palette: Node;
    private readonly themes: { node: Node; lock: Node; tick: Node }[];
    private readonly details: Node;
    private readonly rewards: Label[];
    private readonly models: { node: Node; props: Node[] }[];
    private current!: ProgressionState;
    private index = 0;
    private layout: AppLayoutMetrics;
    private preview = false;
    private building = false;
    private canBuild = true;

    constructor(parent: Node, private readonly ui: UiFactory, layout: AppLayoutMetrics,
        private readonly callbacks: GrowthOverlayCallbacks) {
        this.layout = layout;
        const root = this.rootNode = ui.makeNode('GrowthLayer', parent, 3000, 3000);
        root.active = false;
        root.on(Node.EventType.TOUCH_START, () => {});
        const scene = this.scene = new CloudUI(ui, root, 'room');
        const stage = scene.stage;
        const boxes = layout.cloud.rooms;
        this.closeBtnNode = scene.button('Close', 'close', boxes.close, () => {
            if (this.building) return;
            this.close();
            callbacks.onClose();
        });
        this.model = ui.makeNode('Room', stage, 558, 538);
        this.models = ROOMS.map(({ id }, room) => {
            const node = ui.makeNode(id, this.model, 558, 538);
            node.active = false;
            const file = 'textures/clouds/' + id.replace('room_', '');
            const shadow = ui.createIconSprite(node, 'Shadow', file, 0, -8, 558, 538);
            shadow.color = new Color(108, 55, 22, 30);
            ui.createIconSprite(node, 'House', file, 0, 0, 558, 538);
            const props = furniture[id].map(([x, y, w, h], i) => {
                const key = 'd' + (room * ROOM_ITEMS_PER_ROOM + i + 1);
                const ratio = 558 / 390;
                const prop = ui.makeNode(key, node, w * ratio, h * ratio);
                prop.setPosition((x - 195) * ratio, (188 - y) * ratio, 0);
                const shade = scene.art(prop, key, 0, h * ratio / 2 - 3, w * ratio, h * ratio);
                shade.color = new Color(82, 42, 17, 43);
                scene.art(prop, key, 0, h * ratio / 2, w * ratio, h * ratio);
                return prop;
            });
            if (id === 'room_travel') props[5].setSiblingIndex(2);
            // Put the rug below the desk, with the ottoman resting on it.
            if (id === 'room_vanity') {
                props[4].setSiblingIndex(2);
                scene.art(props[4], 'stool', 1, 71, 77, 75);
            }
            return { node, props };
        });
        this.left = scene.button('Previous', 'left', boxes.left, () => this.turn(-1));
        this.right = scene.button('Next', 'right', boxes.right, () => this.turn(1));
        this.caption = scene.label(stage, 0, 0, 560, 54, 35);
        this.track = ui.makeNode('Progress', stage, 468, 90);
        scene.art(this.track, 'track', -17, 0, 432, 75);
        this.slots = Array.from({ length: ROOM_ITEMS_PER_ROOM }, (_, i) =>
            scene.art(this.track, 'empty', -190 + i * 62, 0, 43, 42));
        scene.art(this.track, 'parcel', 198, 4, 82, 90);
        press(this.track, () => {
            this.details.active = !this.details.active;
            this.palette.active = !this.details.active;
            AudioService.playPickup();
        });
        this.build = scene.button('PlaceItem', 'green', boxes.build, () => {
            if (!this.building && !this.preview && this.canBuild) callbacks.onBuild();
        });
        this.buildLabel = scene.label(this.build, 0, 1, 355, 64, 30);
        this.buildLabel.color = new Color(51, 84, 67);
        this.note = scene.label(stage, 0, 0, 620, 66, 25);
        this.tray = ui.makeNode('Tray', stage, 642, 156);
        scene.art(this.tray, 'saucer', 0, -2, 642, 155);
        this.palette = ui.makeNode('Palette', this.tray, 642, 156);
        this.themes = ORDERED_THEMES.map((id, i) => {
            const node = ui.makeNode(id, this.palette, 142, 138);
            node.setPosition((i - 1.5) * 150, 0, 0);
            const shade = scene.art(node, id, 0, -6, 124, 110);
            shade.color = new Color(109, 55, 30, 55);
            scene.art(node, id, 0, 1, 124, 110);
            const lock = scene.art(node, 'lock', 0, 20, 32, 41).node;
            const tick = scene.art(node, 'tick', 0, 21, 57, 46).node;
            press(node, () => {
                if (isTrayThemeUnlocked(id, this.current.builtRoomItems)) callbacks.onSelectTheme(id);
                else callbacks.onLockedTheme(id, TRAY_THEME_REQUIRED_ROOMS[id] ?? 'room_travel');
            });
            return { node, lock, tick };
        });
        this.details = ui.makeNode('Rewards', this.tray, 642, 156);
        this.rewards = [0, 1].map(i => scene.label(this.details, 0, 29 - i * 58, 572, 50, 25));
        press(this.details, () => { this.details.active = false; this.palette.active = true; });
        this.relayout(layout);
    }

    private turn(step: number): void {
        if (this.building) return;
        this.index = (this.index + step + ROOMS.length) % ROOMS.length;
        const id = ROOMS[this.index].id;
        this.preview = !isRoomUnlocked(id, this.current.builtRoomItems);
        if (!this.preview && id !== this.current.activeRoomId) this.callbacks.onSelectRoom(id);
        else AudioService.playPickup();
        this.details.active = false;
        this.palette.active = true;
        this.refresh(this.current);
        const { x, y } = this.layout.cloud.rooms.model;
        Tween.stopAllByTarget(this.model);
        this.model.setPosition(x + step * 50, y, 0);
        tween(this.model).to(0.26, { position: new Vec3(x, y) }, { easing: 'quadOut' }).start();
    }

    public relayout(layout: AppLayoutMetrics): void {
        this.layout = layout;
        this.scene.layout(layout);
        const boxes = layout.cloud.rooms;
        Tween.stopAllByTarget(this.model);
        place(this.model, boxes.model);
        place(this.left, boxes.left);
        place(this.right, boxes.right);
        place(this.closeBtnNode, boxes.close);
        place(this.caption.node, boxes.caption);
        place(this.track, boxes.progress);
        place(this.build, boxes.build);
        place(this.note.node, { ...boxes.build, w: 620 });
        place(this.tray, boxes.tray);
    }

    public refresh(state: ProgressionState): void {
        this.current = state;
        if (!this.isOpen()) return;
        const room = ROOMS[this.index];
        const items = state.builtRoomItems;
        const built = getRoomBuiltCount(room.id, items);
        this.scene.title(this.layout);
        this.scene.background(this.index + 1);
        this.models.forEach(({ node, props }, i) => {
            node.active = i === this.index;
            if (node.active) props.forEach((prop, j) => prop.active = items.includes(room.items[j].id));
        });
        this.caption.string = I18n.t('roomProgressLabel', { room: I18n.t(room.nameKey), built });
        const next = getNextBuildableItem(room.id, items);
        this.build.active = !!next && state.starBalance >= next.starCost && this.canBuild;
        this.note.node.active = !this.build.active;
        if (next) {
            this.buildLabel.string = I18n.t('decorateBtn', { item: I18n.t(next.nameKey), cost: next.starCost });
            this.note.string = this.canBuild
                ? I18n.t('winStarsMoreForItem', { need: next.starCost - state.starBalance, item: I18n.t(next.nameKey) })
                : '';
        } else this.note.string = this.preview ? I18n.t('roomTabLocked') : I18n.t('roomStatusDone');
        this.slots.forEach((sp, i) => this.scene.setImage(sp, 'textures/atelier/' +
            (i < built ? ['sun', 'berry', 'blossom'][this.index] : 'empty')));
        this.themes.forEach(({ tick, lock }, i) => {
            lock.active = !isTrayThemeUnlocked(ORDERED_THEMES[i], items);
            tick.active = state.equippedTrayTheme === ORDERED_THEMES[i];
        });
        this.rewards.forEach((label, i) => {
            const count = i === 0 ? ROOM_MILESTONE_ITEM_COUNT : ROOM_ITEMS_PER_ROOM;
            const perk = I18n.t(i === 0 ? room.milestonePerkKey : room.completionPerkKey);
            label.string = I18n.t(built >= count ? 'roomRewardEarned' : 'roomRewardAt', { count }) + '    ' + perk;
        });
    }

    public land(state: ProgressionState, complete: () => void): void {
        this.building = true;
        this.refresh(state);
        const count = getRoomBuiltCount(ROOMS[this.index].id, state.builtRoomItems);
        const prop = this.models[this.index].props[count - 1];
        const target = prop.position.clone();
        const slot = this.slots[count - 1].node;
        prop.setPosition(target.x, target.y + 52, 0);
        prop.setScale(0.72, 0.72, 1);
        tween(prop).to(0.21, { position: target, scale: new Vec3(1, 1, 1) }, { easing: 'quadIn' })
            .call(() => {
                AudioService.playSnap('clay');
                tween(slot).to(0.09, { scale: new Vec3(1.26, 1.26, 1) })
                    .to(0.19, { scale: new Vec3(1, 1, 1) }, { easing: 'quadOut' }).start();
            })
            .to(0.07, { scale: new Vec3(1.07, 0.92, 1) })
            .to(0.18, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' })
            .call(() => { this.building = false; complete(); }).start();
    }

    public open(state: ProgressionState, canBuild: boolean): void {
        this.index = Math.max(0, ROOMS.findIndex(r => r.id === state.activeRoomId));
        this.preview = false;
        this.canBuild = canBuild;
        this.details.active = false;
        this.palette.active = true;
        this.ui.openModal(this.rootNode, false);
        this.refresh(state);
    }

    public close(): void { this.ui.closeModal(this.rootNode); }
    public isOpen(): boolean { return this.rootNode.active; }
    public destroy(): void { if (this.rootNode?.isValid) this.rootNode.destroy(); }
}

export class RoomChestModal {
    public readonly rootNode: Node;
    private readonly ui: UiFactory;
    private readonly callbacks?: RoomChestModalCallbacks;

    private cardNode!: Node;
    private titleLabel!: Label;
    private chestSprite!: Sprite;
    private hintsLabel!: Label;
    private perkDescLabel!: Label;
    private bonusRowLabel!: Label;
    private claimBtnNode!: Node;
    private claimBtnLabel!: Label;

    private currentReward: ChestReward | null = null;
    private lastLayout: ModalLayoutMetrics;

    constructor(
        parent: Node,
        ui: UiFactory,
        modalLayout: ModalLayoutMetrics,
        callbacks?: RoomChestModalCallbacks,
    ) {
        this.ui = ui;
        this.callbacks = callbacks;
        this.lastLayout = modalLayout;

        this.rootNode = this.ui.makeNode('RoomChestLayer', parent, 3000, 3000);
        this.rootNode.active = false;
        this.build(modalLayout);
    }

    private build(layout: ModalLayoutMetrics): void {
        const dimNode = this.ui.makeNode('Dim', this.rootNode, 3000, 3000);
        this.ui.addSolidBg(dimNode, UI_COLORS.scrimDark);
        this.rootNode.on(Node.EventType.TOUCH_START, () => {});

        const w = layout.chestModalW;
        const h = layout.chestModalH;
        const s = h / 540;

        const card = this.ui.createCard(this.rootNode, 'Card', 0, 0, w, h, UI_COLORS.cardBg);
        this.cardNode = card.node;

        this.chestSprite = this.ui.createIconSprite(this.cardNode, 'Gift', 'textures/atelier/gift', 0, 0, 126, 134);
        this.titleLabel = this.ui.createLabel(this.cardNode, 'ChestTitle', {
            w: layout.modalInnerW, h: 60,
            fontSize: 38, bold: true, color: UI_COLORS.textPrimary,
        });
        this.perkDescLabel = this.ui.createLabel(this.cardNode, 'Perk', {
            w: layout.modalInnerW, h: 72,
            fontSize: 26, lineHeight: 34, wrap: true, color: UI_COLORS.textPrimary,
        });
        this.hintsLabel = this.ui.createLabel(this.cardNode, 'Hints', {
            w: layout.modalInnerW, h: 44,
            fontSize: 26, bold: true, color: new Color(46, 112, 84),
        });
        this.bonusRowLabel = this.ui.createLabel(this.cardNode, 'Unlocked', {
            w: layout.modalInnerW, h: 74,
            fontSize: 22, lineHeight: 29, wrap: true, color: UI_COLORS.textSecondary,
        });

        this.claimBtnNode = this.ui.createClayButton(
            this.cardNode,
            'ChestClaimBtn',
            0,
            Math.round(-207 * s),
            layout.modalCtaW,
            Math.round(84 * s),
            'textures/atelier/green',
            I18n.t('chestClaimBtn'),
            '',
            () => {
                this.close();
                this.callbacks?.onClose?.();
            },
            { fontSize: 26 },
        );
        this.claimBtnLabel = this.claimBtnNode.getChildByName('Label')!.getComponent(Label)!;
        this.relayout(layout);
    }

    public relayout(layout: ModalLayoutMetrics): void {
        this.lastLayout = layout;
        if (!this.cardNode || !this.cardNode.isValid) return;

        const w = layout.chestModalW;
        const h = layout.chestModalH;
        const s = h / 540;

        this.cardNode.getComponent(UITransform)?.setContentSize(w, h);
        const row = (node: Node, y: number, height: number, width = layout.modalInnerW) => {
            node.setPosition(0, Math.round(y * s), 0);
            node.getComponent(UITransform)?.setContentSize(width, Math.round(height * s));
        };
        row(this.chestSprite.node, 177, 132, 125 * s);
        row(this.titleLabel.node, 74, 60);
        row(this.perkDescLabel.node, 4, 72);
        row(this.hintsLabel.node, -58, 44);
        row(this.bonusRowLabel.node, -119, 74);
        this.ui.layoutClayButton(this.claimBtnNode, 0, Math.round(-207 * s), layout.modalCtaW, Math.round(84 * s));
    }

    public refresh(reward?: ChestReward): void {
        const r = reward || this.currentReward;
        if (!r) return;
        this.currentReward = r;

        this.titleLabel.string = I18n.t(r.kind === 'completion' ? 'chestCompletionTitle' : 'chestMilestoneTitle');
        this.hintsLabel.string = r.hintsGranted ? I18n.t('chestHintsReward', { n: r.hintsGranted }) : '';

        this.perkDescLabel.string = I18n.t(`${r.perkKey}_desc`);

        if (r.kind === 'completion') {
            const extras: string[] = [];
            if (r.unlockedThemeId) {
                extras.push(I18n.t('chestThemeUnlocked', { theme: I18n.t(`trayTheme_${r.unlockedThemeId}`) }));
            }
            if (r.unlockedRoomId) {
                extras.push(I18n.t('chestRoomUnlocked', { room: I18n.t(getRoomById(r.unlockedRoomId).nameKey) }));
            } else {
                extras.push(I18n.t('allRoomsCompleteLine'));
            }
            this.bonusRowLabel.string = extras.join('\n');
            this.bonusRowLabel.node.active = true;
        } else {
            this.bonusRowLabel.string = '';
            this.bonusRowLabel.node.active = false;
        }

        this.claimBtnLabel.string = I18n.t('chestClaimBtn');

        this.titleLabel.updateRenderData(true);
        this.hintsLabel.updateRenderData(true);
        this.perkDescLabel.updateRenderData(true);
        this.bonusRowLabel.updateRenderData(true);
        this.claimBtnLabel.updateRenderData(true);
    }

    public open(reward: ChestReward, modalLayout?: ModalLayoutMetrics): void {
        if (modalLayout && modalLayout !== this.lastLayout) {
            this.relayout(modalLayout);
        }
        this.refresh(reward);
        this.ui.openModal(this.rootNode, true);
    }

    public close(): void {
        this.ui.closeModal(this.rootNode);
    }

    public isOpen(): boolean {
        return !!this.rootNode && this.rootNode.isValid && this.rootNode.active;
    }

    public destroy(): void {
        if (this.rootNode && this.rootNode.isValid) {
            Tween.stopAllByTarget(this.rootNode);
            this.rootNode.destroy();
        }
    }
}
