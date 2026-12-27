import {
    Color,
    ImageAsset,
    Label,
    Node,
    Sprite,
    SpriteFrame,
    Rect,
    Size,
    Texture2D,
    Tween,
    UITransform,
    Vec3,
    assetManager,
    resources,
    tween,
} from 'cc';
import { moldTray, shapeKey, Well } from './TrayShape';
import { CellOffset } from './types';
import { RgbaColor, UI_COLORS } from './UiTheme';

export interface LabelOptions {
    x?: number;
    y?: number;
    w: number;
    h: number;
    text?: string;
    fontSize?: number;
    lineHeight?: number;
    bold?: boolean;
    color?: Color | RgbaColor;
    hAlign?: number;
    vAlign?: number;
    wrap?: boolean;
    overflow?: number;
}

export interface ClayButtonOptions {
    fontSize?: number;
    lineHeight?: number;
    iconSize?: number;
    onTouchDown?: () => void;
}

export class UiFactory {
    private solidSpriteFrame: SpriteFrame | null = null;
    private roundedCardSpriteFrame: SpriteFrame | null = null;
    private spriteCache = new Map<string, SpriteFrame>();
    private slicedBtnCache = new Map<string, SpriteFrame>();
    private pendingLoads = new Map<string, Array<{ onLoaded?: (sf: SpriteFrame) => void; onError?: () => void }>>();
    private cancelledLoads = new Set<string>();
    private ownedFallbackMap = new Map<string, { sf: SpriteFrame; tex: Texture2D; img: ImageAsset }>();
    private ownedAssets: Array<{ destroy?: () => boolean }> = [];
    private destroyed = false;
    private onInteraction?: () => void;

    constructor(onInteraction?: () => void) {
        this.onInteraction = onInteraction;
    }

    public setInteractionHook(hook?: () => void): void {
        this.onInteraction = hook;
    }

    public toColor(color: Color | RgbaColor): Color {
        if (color instanceof Color) return color;
        return new Color(color[0], color[1], color[2], color[3]);
    }

    public makeNode(name: string, parent: Node, w = 0, h = 0): Node {
        const n = new Node(name);
        const ut = n.addComponent(UITransform);
        if (w > 0 || h > 0) {
            ut.setContentSize(w, h);
        }
        parent.addChild(n);
        return n;
    }

    /** 2x2 opaque white SpriteFrame — immune to Cocos 3.8 Native Graphics active=false / Android EGL pause bugs. */
    public getSolidSpriteFrame(): SpriteFrame {
        if (this.solidSpriteFrame && this.solidSpriteFrame.isValid) {
            return this.solidSpriteFrame;
        }
        const size = 2;
        const data = new Uint8Array(size * size * 4);
        data.fill(255);
        const img = new ImageAsset();
        img.reset({
            _data: data,
            width: size,
            height: size,
            format: Texture2D.PixelFormat.RGBA8888,
            _compressed: false,
        });
        const tex = new Texture2D();
        tex.image = img;
        const sf = new SpriteFrame();
        sf.texture = tex;
        this.solidSpriteFrame = sf;
        this.ownedAssets.push(sf, tex, img);
        return sf;
    }

    /** 64x64 anti-aliased rounded white 9-slice SpriteFrame for rock-solid modal cards on Android & iOS native. */
    public getRoundedCardSpriteFrame(): SpriteFrame {
        if (this.roundedCardSpriteFrame && this.roundedCardSpriteFrame.isValid) {
            return this.roundedCardSpriteFrame;
        }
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
        img.reset({
            _data: data,
            width: size,
            height: size,
            format: Texture2D.PixelFormat.RGBA8888,
            _compressed: false,
        });
        const tex = new Texture2D();
        tex.image = img;
        const sf = new SpriteFrame();
        sf.texture = tex;
        sf.insetTop = 22;
        sf.insetBottom = 22;
        sf.insetLeft = 22;
        sf.insetRight = 22;
        this.roundedCardSpriteFrame = sf;
        this.ownedAssets.push(sf, tex, img);
        return sf;
    }

    public getTrayFrame(cells: CellOffset[], w: number, h: number, wells: Well[] = []): SpriteFrame {
        const key = 'mold/' + shapeKey(cells, w, h) + '/' + wells.map(a => a.w + 'x' + a.h).join(',');
        const cached = this.spriteCache.get(key);
        if (cached?.isValid) return cached;
        const { width, height, data } = moldTray(cells, w, h, wells);
        const img = new ImageAsset();
        img.reset({ _data: data, width, height, format: Texture2D.PixelFormat.RGBA8888, _compressed: false });
        const tex = new Texture2D();
        tex.image = img;
        const frame = new SpriteFrame();
        frame.texture = tex;
        this.ownedAssets.push(frame, tex, img);
        this.spriteCache.set(key, frame);
        return frame;
    }

    // Share the source texture. A region is a UV window, never a copy of the pixels.
    public region(path: string, frame: SpriteFrame, rect: Rect): SpriteFrame {
        const key = [path, rect.x, rect.y, rect.width, rect.height].join('/');
        const cached = this.spriteCache.get(key);
        if (cached?.isValid) return cached;
        const sub = new SpriteFrame();
        sub.reset({ texture: frame.texture, rect, originalSize: new Size(rect.width, rect.height) });
        this.spriteCache.set(key, sub);
        this.ownedAssets.push(sub);
        return sub;
    }

    /** Always sets CUSTOM sizeMode before assigning spriteFrame so Cocos never resets UITransform size. */
    public applySpriteSafe(sprite: Sprite, frame: SpriteFrame): void {
        if (!sprite || !sprite.isValid || !frame || !frame.isValid) return;
        sprite.sizeMode = Sprite.SizeMode.CUSTOM;
        sprite.spriteFrame = frame;
    }

    private startSpriteLoad(
        path: string,
        initialEntry?: { onLoaded?: (sf: SpriteFrame) => void; onError?: () => void },
    ): void {
        const list = initialEntry ? [initialEntry] : [];
        this.pendingLoads.set(path, list);

        resources.load(`${path}/spriteFrame`, SpriteFrame, (err, sf) => {
            if (!err && sf) {
                const callbacks = this.pendingLoads.get(path) || [];
                this.pendingLoads.delete(path);

                if (this.destroyed || this.cancelledLoads.has(path)) {
                    this.cancelledLoads.delete(path);
                    try {
                        assetManager.releaseAsset(sf);
                    } catch {
                        // ignore release errors
                    }
                    return;
                }

                this.spriteCache.set(path, sf);
                for (let i = 0; i < callbacks.length; i++) {
                    callbacks[i].onLoaded?.(sf);
                }
                return;
            }

            resources.load(path, ImageAsset, (err2, img) => {
                const callbacks = this.pendingLoads.get(path) || [];
                this.pendingLoads.delete(path);

                if (!err2 && img) {
                    if (this.destroyed || this.cancelledLoads.has(path)) {
                        this.cancelledLoads.delete(path);
                        try {
                            assetManager.releaseAsset(img);
                        } catch {
                            // ignore release errors
                        }
                        return;
                    }

                    const tex = new Texture2D();
                    tex.image = img;
                    const frame = new SpriteFrame();
                    frame.texture = tex;
                    this.spriteCache.set(path, frame);
                    this.ownedAssets.push(frame, tex);
                    this.ownedFallbackMap.set(path, { sf: frame, tex, img });
                    for (let i = 0; i < callbacks.length; i++) {
                        callbacks[i].onLoaded?.(frame);
                    }
                    return;
                }

                if (this.destroyed || this.cancelledLoads.has(path)) {
                    this.cancelledLoads.delete(path);
                    return;
                }
                for (let i = 0; i < callbacks.length; i++) {
                    callbacks[i].onError?.();
                }
            });
        });
    }

    public loadSprite(path: string, onLoaded: (sf: SpriteFrame) => void, onError?: () => void): void {
        if (!path || this.destroyed) {
            onError?.();
            return;
        }
        this.cancelledLoads.delete(path);
        const cached = this.spriteCache.get(path);
        if (cached && cached.isValid) {
            onLoaded(cached);
            return;
        }
        const pending = this.pendingLoads.get(path);
        if (pending) {
            pending.push({ onLoaded, onError });
            return;
        }
        this.startSpriteLoad(path, { onLoaded, onError });
    }

    public preloadSprite(path: string): void {
        if (!path || this.destroyed) return;
        this.cancelledLoads.delete(path);
        const cached = this.spriteCache.get(path);
        if (cached && cached.isValid) return;
        if (this.pendingLoads.has(path)) return;
        this.startSpriteLoad(path);
    }

    public releaseSprite(path: string): void {
        if (!path) return;
        if (this.pendingLoads.has(path)) {
            this.cancelledLoads.add(path);
            return;
        }
        const sf = this.spriteCache.get(path);
        this.spriteCache.delete(path);

        const fb = this.ownedFallbackMap.get(path);
        if (fb) {
            this.ownedFallbackMap.delete(path);
            this.ownedAssets = this.ownedAssets.filter((a) => a !== fb.sf && a !== fb.tex);
            try {
                fb.sf.destroy?.();
            } catch {
                // ignore
            }
            try {
                fb.tex.destroy?.();
            } catch {
                // ignore
            }
            try {
                assetManager.releaseAsset(fb.img);
            } catch {
                // ignore
            }
            return;
        }

        if (sf) {
            try {
                assetManager.releaseAsset(sf);
            } catch {
                // ignore
            }
        }
    }

    public loadSpriteWithFallback(path: string, fallbackPath: string, onLoaded: (sf: SpriteFrame) => void): void {
        this.loadSprite(path, onLoaded, () => {
            if (fallbackPath && fallbackPath !== path) {
                this.loadSprite(fallbackPath, onLoaded);
            }
        });
    }

    public addSolidBg(node: Node, color: Color | RgbaColor): Sprite {
        const tf = node.getComponent(UITransform) || node.addComponent(UITransform);
        const w = tf.width;
        const h = tf.height;
        const sp = node.getComponent(Sprite) || node.addComponent(Sprite);
        sp.type = Sprite.Type.SIMPLE;
        this.applySpriteSafe(sp, this.getSolidSpriteFrame());
        sp.color = this.toColor(color);
        tf.setContentSize(w, h);
        return sp;
    }

    public addRoundedCardBg(node: Node, color: Color | RgbaColor): Sprite {
        const tf = node.getComponent(UITransform) || node.addComponent(UITransform);
        const w = tf.width;
        const h = tf.height;
        const sp = node.getComponent(Sprite) || node.addComponent(Sprite);
        sp.type = Sprite.Type.SLICED;
        this.applySpriteSafe(sp, this.getRoundedCardSpriteFrame());
        sp.color = this.toColor(color);
        tf.setContentSize(w, h);
        return sp;
    }

    public createCard(
        parent: Node,
        name: string,
        x: number,
        y: number,
        w: number,
        h: number,
        color: Color | RgbaColor = UI_COLORS.cardBg,
    ): { node: Node; bg: Sprite } {
        const node = this.makeNode(name, parent, w, h);
        node.setPosition(x, y, 0);
        const bg = this.addRoundedCardBg(node, color);
        return { node, bg };
    }

    public createLabel(parent: Node, name: string, opts: LabelOptions): Label {
        const node = this.makeNode(name, parent, opts.w, opts.h);
        node.setPosition(opts.x ?? 0, opts.y ?? 0, 0);
        const lbl = node.addComponent(Label);
        lbl.string = opts.text ?? '';
        lbl.fontSize = opts.fontSize ?? 26;
        lbl.lineHeight = opts.lineHeight ?? Math.round((opts.fontSize ?? 26) * 1.32);
        lbl.isBold = opts.bold ?? false;
        lbl.overflow = opts.overflow ?? Label.Overflow.SHRINK;
        lbl.horizontalAlign = opts.hAlign ?? Label.HorizontalAlign.CENTER;
        lbl.verticalAlign = opts.vAlign ?? Label.VerticalAlign.CENTER;
        lbl.enableWrapText = opts.wrap ?? false;
        lbl.color = this.toColor(opts.color ?? UI_COLORS.textPrimary);
        return lbl;
    }

    public createIconSprite(
        parent: Node,
        name: string,
        iconPath: string,
        x: number,
        y: number,
        w: number,
        h = w,
    ): Sprite {
        const iconNode = this.makeNode(name, parent, w, h);
        iconNode.setPosition(x, y, 0);
        const sp = iconNode.addComponent(Sprite);
        sp.sizeMode = Sprite.SizeMode.CUSTOM;
        if (iconPath) {
            this.loadSprite(iconPath, (sf) => {
                if (sp.isValid) {
                    this.applySpriteSafe(sp, sf);
                }
            });
        }
        return sp;
    }

    private computeClayButtonMetrics(
        w: number,
        h: number,
        text: string,
        hasIcon: boolean,
        iconSize: number,
    ): { iconX: number; lblX: number; lblW: number } {
        if (!hasIcon) {
            return { iconX: 0, lblX: 0, lblW: Math.max(40, w - 32) };
        }
        const rightEdge = w / 2 - 16;
        if (w < 220) {
            const iconX = -w / 2 + 34;
            const iconRight = iconX + Math.max(20, iconSize / 2 + 8, iconSize * 0.56);
            const lblW = Math.max(40, rightEdge - iconRight);
            const lblX = (iconRight + rightEdge) / 2;
            return { iconX, lblX, lblW };
        }
        const iconX = -Math.min(w / 2 - 44, Math.max(84, text.length * 14 + 28));
        const iconRight = iconX + iconSize / 2 + 8;
        const estTextW = Math.min(w - 96, Math.max(40, text.length * 15));
        const centeredHalfW = Math.min(rightEdge, -iconRight);
        if (centeredHalfW >= 30 && estTextW <= centeredHalfW * 2) {
            const lblW = Math.max(60, Math.min(w - 96, Math.floor(centeredHalfW * 2)));
            return { iconX, lblX: 0, lblW };
        }
        const lblW = Math.max(40, rightEdge - iconRight);
        const lblX = Math.max(iconRight + lblW / 2, (iconRight + rightEdge) / 2);
        return { iconX, lblX, lblW };
    }

    private applySlicedButtonFrame(bgNode: Node, bgSp: Sprite, bgSpritePath: string, w: number, h: number): void {
        const cacheKey = `${bgSpritePath}:${Math.round(h)}`;
        const applyFrame = (btnSf: SpriteFrame) => {
            if (!bgSp.isValid || !bgNode.isValid || !btnSf.isValid) return;
            const origH = btnSf.originalSize.height || 238;
            const s = h / origH;
            bgNode.setScale(s, s, 1);
            bgNode.getComponent(UITransform)!.setContentSize(Math.max(1, w / s), origH);
            this.applySpriteSafe(bgSp, btnSf);
        };

        const cachedBtn = this.slicedBtnCache.get(cacheKey);
        if (cachedBtn && cachedBtn.isValid) {
            applyFrame(cachedBtn);
            return;
        }

        this.loadSprite(bgSpritePath, (rawSf) => {
            if (!bgSp.isValid || !bgNode.isValid) return;
            let btnSf = this.slicedBtnCache.get(cacheKey);
            if (!btnSf || !btnSf.isValid) {
                btnSf = rawSf.clone();
                const origH = rawSf.originalSize.height || 238;
                const origW = rawSf.originalSize.width || 422;
                const cap = Math.round(origH * 0.48);
                const inset = Math.min(cap, Math.floor(origW * 0.42));
                btnSf.insetLeft = inset;
                btnSf.insetRight = inset;
                btnSf.insetTop = 0;
                btnSf.insetBottom = 0;
                this.slicedBtnCache.set(cacheKey, btnSf);
                this.ownedAssets.push(btnSf);
            }
            applyFrame(btnSf);
        });
    }

    public createClayButton(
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
        opts?: ClayButtonOptions,
    ): Node {
        const btn = this.makeNode(name, parent, w, h);
        btn.setPosition(x, y, 0);

        const bgNode = this.makeNode('Bg', btn, w, h);
        const bgSp = bgNode.addComponent(Sprite);
        bgSp.type = Sprite.Type.SLICED;
        bgSp.sizeMode = Sprite.SizeMode.CUSTOM;
        this.applySlicedButtonFrame(bgNode, bgSp, bgSpritePath, w, h);

        const iconSize = opts?.iconSize ?? 36;
        const metrics = this.computeClayButtonMetrics(w, h, text, !!iconPath, iconSize);

        if (iconPath) {
            this.createIconSprite(btn, 'Icon', iconPath, metrics.iconX, 2, iconSize, iconSize);
        }

        const fontSize = opts?.fontSize ?? 26;
        const lineHeight = opts?.lineHeight ?? Math.round(fontSize * 1.38);
        const textColor = bgSpritePath.endsWith('/green')
            ? new Color(34, 72, 57, 255)
            : bgSpritePath.endsWith('/coral') ? new Color(255, 252, 236) : UI_COLORS.textPrimary;

        this.createLabel(btn, 'Label', {
            x: metrics.lblX,
            y: 2,
            w: metrics.lblW,
            h: Math.max(24, h - 10),
            text,
            fontSize,
            lineHeight,
            bold: true,
            color: textColor,
        });

        btn.on(Node.EventType.TOUCH_END, () => {
            this.onInteraction?.();
            opts?.onTouchDown?.();
            Tween.stopAllByTarget(btn);
            tween(btn)
                .to(0.06, { scale: new Vec3(0.92, 0.92, 1) })
                .to(0.09, { scale: new Vec3(1, 1, 1) })
                .start();
            onClick();
        });

        return btn;
    }

    /** Repositions & resizes an existing `createClayButton` node during `relayout()` without duplicating listeners. */
    public layoutClayButton(
        btn: Node,
        x: number,
        y: number,
        w: number,
        h: number,
        bgSpritePath?: string,
    ): void {
        if (!btn || !btn.isValid) return;
        btn.setPosition(x, y, 0);
        btn.getComponent(UITransform)?.setContentSize(w, h);

        const bgNode = btn.getChildByName('Bg');
        const bgSp = bgNode?.getComponent(Sprite);
        if (bgNode && bgSp && bgSpritePath) {
            this.applySlicedButtonFrame(bgNode, bgSp, bgSpritePath, w, h);
        } else if (bgNode && bgSp && bgSp.spriteFrame) {
            const origH = bgSp.spriteFrame.originalSize.height || 238;
            const s = h / origH;
            bgNode.setScale(s, s, 1);
            bgNode.getComponent(UITransform)?.setContentSize(Math.max(1, w / s), origH);
        }

        const iconNode = btn.getChildByName('Icon');
        const lblNode = btn.getChildByName('Label');
        const lbl = lblNode?.getComponent(Label);
        const iconSize = iconNode?.getComponent(UITransform)?.width ?? 36;
        const metrics = this.computeClayButtonMetrics(w, h, lbl?.string ?? '', !!iconNode, iconSize);

        if (iconNode) {
            iconNode.setPosition(metrics.iconX, 2, 0);
        }
        if (lblNode) {
            lblNode.setPosition(metrics.lblX, 2, 0);
            lblNode.getComponent(UITransform)?.setContentSize(metrics.lblW, Math.max(24, h - 10));
        }
    }

    public createClayIconButton(
        parent: Node,
        name: string,
        x: number,
        y: number,
        size: number,
        iconPath: string,
        onClick: () => void,
    ): Node {
        const btn = this.makeNode(name, parent, size, size);
        btn.setPosition(x, y, 0);

        const iconSize = iconPath.endsWith('/close') ? size : size * 0.68;
        this.createIconSprite(btn, 'Icon', iconPath, 0, 0, iconSize, iconSize);

        btn.on(Node.EventType.TOUCH_END, () => {
            this.onInteraction?.();
            Tween.stopAllByTarget(btn);
            tween(btn)
                .to(0.06, { scale: new Vec3(0.9, 0.9, 1) })
                .to(0.09, { scale: new Vec3(1, 1, 1) })
                .start();
            onClick();
        });

        return btn;
    }

    public setProgressBarFill(fillNode: Node, trackW: number, trackH: number, ratio: number): void {
        if (!fillNode || !fillNode.isValid) return;
        const clamped = Math.max(0, Math.min(1, Number.isFinite(ratio) ? ratio : 0));
        if (clamped <= 0) {
            fillNode.active = false;
            return;
        }
        fillNode.active = true;
        const fillW = Math.max(Math.min(trackW, 16), Math.round(trackW * clamped));
        fillNode.getComponent(UITransform)?.setContentSize(fillW, trackH);
        fillNode.setPosition(-trackW / 2 + fillW / 2, 0, 0);
    }

    public openModal(layer: Node, animate = true): void {
        if (!layer || !layer.isValid) return;
        Tween.stopAllByTarget(layer);
        layer.active = true;
        if (animate) {
            layer.setScale(0.94, 0.94, 1);
            tween(layer).to(0.14, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' }).start();
        } else {
            layer.setScale(1, 1, 1);
        }
    }

    public closeModal(layer: Node): void {
        if (!layer || !layer.isValid) return;
        Tween.stopAllByTarget(layer);
        layer.active = false;
        layer.setScale(1, 1, 1);
    }

    public destroy(): void {
        this.destroyed = true;
        this.pendingLoads.clear();
        this.cancelledLoads.clear();
        this.slicedBtnCache.clear();
        this.spriteCache.clear();
        this.solidSpriteFrame = null;
        this.roundedCardSpriteFrame = null;
        for (const fb of this.ownedFallbackMap.values()) {
            try {
                assetManager.releaseAsset(fb.img);
            } catch {
                // ignore
            }
        }
        this.ownedFallbackMap.clear();
        for (const asset of this.ownedAssets) {
            try {
                asset.destroy?.();
            } catch {
                // ignore already destroyed assets
            }
        }
        this.ownedAssets = [];
    }
}
