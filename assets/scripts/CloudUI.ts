import { AudioService } from './AudioService';
import { Color, Label, Node, Sprite, Tween, tween, UIOpacity, UITransform, Vec3 } from 'cc';
import { AppLayoutMetrics, RectBox } from './LayoutMetrics';
import { UiFactory } from './UiFactory';
import { I18n } from './i18n';

export function place(node: Node, { x, y, w, h }: RectBox): void {
    node.setPosition(x, y, 0);
    node.getComponent(UITransform)!.setContentSize(w, h);
}

export function press(node: Node, action: () => void): void {
    const settle = () => {
        Tween.stopAllByTarget(node);
        tween(node).to(0.16, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' }).start();
    };
    node.on(Node.EventType.TOUCH_START, () => {
        Tween.stopAllByTarget(node);
        tween(node).to(0.065, { scale: new Vec3(0.94, 0.90, 1) }).start();
    });
    node.on(Node.EventType.TOUCH_CANCEL, settle);
    node.on(Node.EventType.TOUCH_END, () => { settle(); action(); });
}

// All displayed text and counters are live. Only the hand-lettered logos are localized sprites.
export class CloudUI {
    readonly stage: Node;
    private sky: Sprite;
    private logo: Sprite;
    private readonly puffs: Node[] = [];
    private readonly frames = new WeakMap<Sprite, string>();

    constructor(readonly ui: UiFactory, parent: Node, private readonly page: 'home' | 'room') {
        const background = ui.makeNode('Sky', parent, 3000, 3000);
        ui.addSolidBg(background, [248, 239, 218, 255]);
        this.sky = ui.createIconSprite(parent, 'Daylight', '', 0, 0, 750, 1334);
        this.stage = ui.makeNode('CloudStage', parent, 686, 1280);
        this.background(page === 'home' ? 0 : 1);
        for (let i = 0; i < 4; i++) {
            const width = [176, 152, 138, 162][i];
            const cloud = this.art(this.stage, i % 2 ? 'puff' : 'cloud', 0, 0, width, width * 0.65).node;
            this.puffs.push(cloud);
        }
        const stars = page === 'home' ? [[-316, 478, 26], [-236, 217, 55], [319, 239, 30], [-302, 76, 20]]
            : [[-284, 480, 39], [-171, 350, 21], [282, 252, 38], [-302, -70, 29]];
        for (const [x, y, size] of stars) this.art(this.stage, 'sun', x, y, size, size).node.angle = x % 27;
        this.logo = ui.createIconSprite(this.stage, 'Logo', '', 0, 0, 1);
    }

    art(parent: Node, name: string, x: number, y: number, w: number, h = w): Sprite {
        return this.ui.createIconSprite(parent, name, 'textures/atelier/' + name, x, y, w, h);
    }

    setImage(image: Sprite, path: string, fit?: RectBox): void {
        this.frames.set(image, path);
        this.ui.loadSprite(path, frame => {
            if (!image.isValid || this.frames.get(image) !== path) return;
            this.ui.applySpriteSafe(image, frame);
            if (fit) {
                const size = frame.originalSize;
                const scale = Math.min(fit.w / size.width, fit.h / size.height);
                place(image.node, { ...fit, w: size.width * scale, h: size.height * scale });
            }
        });
    }

    background(index: number): void {
        this.setImage(this.sky, 'textures/clouds/sky' + index);
    }

    title(layout: AppLayoutMetrics): void {
        const fit = this.page === 'home' ? layout.cloud.home.title : layout.cloud.rooms.title;
        this.setImage(this.logo, 'textures/atelier/' + this.page + '_' + I18n.getLang(), fit);
    }

    layout(layout: AppLayoutMetrics): void {
        const { scale } = layout.cloud;
        this.stage.setScale(scale, scale, 1);
        this.stage.setPosition(layout.centerX, (layout.topEdge + layout.bottomEdge) / 2, 0);
        this.sky.node.getComponent(UITransform)!.setContentSize(layout.rootW + 2, layout.rootH + 2);
        this.title(layout);
        this.puffs.forEach((node, i) => {
            const dx = Math.min(466, layout.rootW / scale * 0.48);
            const x = (i % 2 ? 1 : -1) * (dx + (i > 1 ? 24 : 0));
            const y = (this.page === 'home' ? [186, 52, -115, -174] : [322, 367, -197, -236])[i];
            Tween.stopAllByTarget(node);
            node.setPosition(x, y, 0);
            const time = 5 + i * 0.6;
            tween(node).repeatForever(tween<Node>()
                .to(time, { position: new Vec3(x + (i % 2 ? -22 : 22), y + 7) }, { easing: 'sineInOut' })
                .to(time, { position: new Vec3(x, y) }, { easing: 'sineInOut' })).start();
        });
    }

    button(name: string, skin: string, box: RectBox, tap: () => void): Node {
        const node = this.ui.makeNode(name, this.stage, box.w, box.h);
        place(node, box);
        const icon = ['close', 'left', 'right'].includes(skin);
        const w = icon ? 76 : box.w;
        const h = icon ? 76 : box.h;
        const shade = this.art(node, skin, 0, -5, w, h);
        shade.color = new Color(102, 56, 22, 32);
        this.art(node, skin, 0, 0, w, h);
        press(node, tap);
        return node;
    }

    label(parent: Node, x: number, y: number, w: number, h: number, size: number): Label {
        const label = this.ui.createLabel(parent, 'Text', { x, y, w, h, fontSize: size, bold: true });
        label.color = new Color(108, 67, 43);
        return label;
    }
}

export class CloudHome {
    readonly scene: CloudUI;
    readonly play: Node;
    readonly daily: Node;
    readonly rooms: Node;
    private readonly stars: Label;
    private readonly hints: Label;
    private readonly playLabel: Label;
    private readonly dailyStatus: Label;
    private readonly dailyOpacity: UIOpacity;
    private readonly nav: { node: Node; text: Label; key: string }[];
    private readonly suitcase: Node;

    constructor(ui: UiFactory, parent: Node, layout: AppLayoutMetrics, actions: {
        play: () => void; rooms: () => void; settings: () => void; levels: () => void; daily: () => void;
    }) {
        const scene = this.scene = new CloudUI(ui, parent, 'home');
        const stage = scene.stage;
        const home = layout.cloud.home;
        const counter = (name: string, iconW: number) => {
            const pill = ui.makeNode(name, stage, 164, 82);
            scene.art(pill, 'cream', 7, 0, 146, 60);
            scene.art(pill, name, -45, 0, iconW, 70);
            return scene.label(pill, 29, 0, 82, 58, 36);
        };
        this.stars = counter('star', 72);
        this.hints = counter('hint', 51);
        press(this.stars.node.parent!, actions.rooms);
        this.daily = ui.makeNode('DailyGift', stage, 94, 94);
        this.dailyOpacity = scene.art(this.daily, 'gift', 0, 3, 72, 76).node.addComponent(UIOpacity);
        this.dailyStatus = scene.label(this.daily, 0, -53, 92, 32, 22);
        press(this.daily, actions.daily);
        scene.art(stage, 'plane', 298, 340, 63, 49);
        this.suitcase = ui.makeNode('Packed', stage, 604, 596);
        const shadow = ui.createIconSprite(this.suitcase, 'Shadow', 'textures/clouds/suitcase', 0, -10, 604, 596);
        shadow.color = new Color(100, 61, 31, 25);
        ui.createIconSprite(this.suitcase, 'Case', 'textures/clouds/suitcase', 0, 0, 604, 596);
        this.addKitten(ui);
        this.play = scene.button('Play', 'coral', home.play, actions.play);
        scene.art(this.play, 'play', -167, 1, 40, 46);
        this.playLabel = scene.label(this.play, 24, 2, 315, 82, 42);
        this.playLabel.color = new Color(255, 250, 226);
        const nav = (icon: string, key: string, tap: () => void) => {
            const node = ui.makeNode(icon, stage, 164, 136);
            scene.art(node, icon, 0, 22, 72, icon === 'cottage' ? 65 : 72);
            press(node, tap);
            return { node, key, text: scene.label(node, 0, -40, 158, 48, 28) };
        };
        this.nav = [nav('levels', 'homeLevels', actions.levels), nav('cottage', 'homeRooms', actions.rooms),
            nav('settings', 'settingsTitle', actions.settings)];
        this.rooms = this.nav[1].node;
        this.layout(layout);
    }

    private addKitten(ui: UiFactory): void {
        // Anchor the three photographed poses at the blanket, so paws stay put.
        const kitten = ui.makeNode('Kitten', this.suitcase, 222, 156);
        kitten.setPosition(-116, -12, 0);
        const pose = (name: string, height: number, offset: number) =>
            ui.createIconSprite(kitten, name, 'textures/clouds/' + name, 0, offset, 222, height).node;
        const shade = pose('sleep', 134, -6);
        shade.getComponent(Sprite)!.color = new Color(92, 46, 15, 72);
        const sleep = pose('sleep', 134, 0);
        const breath = pose('inhale', 133, 2).addComponent(UIOpacity);
        breath.opacity = 0;
        const awake = pose('awake', 147, 7);
        awake.active = false;
        tween(breath).repeatForever(tween<UIOpacity>()
            .to(1.6, { opacity: 255 }, { easing: 'sineInOut' })
            .to(1.9, { opacity: 0 }, { easing: 'sineInOut' }).delay(0.3)).start();
        kitten.on(Node.EventType.TOUCH_END, () => {
            if (awake.active || !awake.getComponent(Sprite)?.spriteFrame) return;
            AudioService.playSnap('fabric');
            breath.node.active = sleep.active = false;
            awake.active = true;
            tween(awake)
                .to(0.18, { position: new Vec3(0, 11) }, { easing: 'quadOut' })
                .delay(1.15)
                .to(0.22, { position: new Vec3(0, 7) }, { easing: 'sineInOut' })
                .call(() => {
                    awake.active = false;
                    breath.node.active = sleep.active = true;
                }).start();
        });
    }

    layout(layout: AppLayoutMetrics): void {
        this.scene.layout(layout);
        const h = layout.cloud.home;
        place(this.stars.node.parent!, h.stars);
        place(this.hints.node.parent!, h.hints);
        place(this.daily, h.daily);
        place(this.play, h.play);
        this.nav.forEach(({ node }, i) => place(node, [h.levels, h.rooms, h.settings][i]));
        Tween.stopAllByTarget(this.suitcase);
        place(this.suitcase, h.suitcase);
        const y = h.suitcase.y;
        tween(this.suitcase).repeatForever(tween<Node>()
            .to(3.4, { position: new Vec3(0, y + 7) }, { easing: 'sineInOut' })
            .to(3.4, { position: new Vec3(0, y) }, { easing: 'sineInOut' })).start();
    }

    refresh(layout: AppLayoutMetrics, level: number, stars: number, hints: number, daily: string): void {
        this.scene.title(layout);
        this.stars.string = String(stars);
        this.hints.string = String(hints);
        this.playLabel.string = I18n.t(level === 1 ? 'playFirst' : 'playContinue', { n: level });
        this.dailyStatus.string = daily;
        this.dailyOpacity.opacity = daily ? 180 : 255;
        for (const entry of this.nav) entry.text.string = I18n.t(entry.key);
    }
}
