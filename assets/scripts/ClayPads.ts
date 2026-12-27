import { Color, Node, Rect, Sprite, UIOpacity, UITransform } from 'cc';
import { trayWells } from './TrayShape';
import { ItemDef } from './types';
import { UiFactory } from './UiFactory';

const hues = ['custard', 'peach', 'mint', 'lavender', 'sky', 'rose', 'oat'];
const preferred: Record<string, string> = {
    big_l_boot: 'custard', camera: 'mint', perfume: 'rose', pouch: 'honey', hairdryer: 'rose',
    umbrella: 'sky', toothbrush: 'lavender', sunglasses: 'peach', clock: 'custard',
};

function clayHue(key: string): string {
    return preferred[key] || hues[Array.from(key).reduce((sum, c) => sum + c.charCodeAt(0), 0) % hues.length];
}

/** Keep the bevel at a constant fraction of one cell, even on a long piece. */
export function clayPad(ui: UiFactory, parent: Node, hue: string, cell: number,
    x: number, y: number, w: number, h: number, alpha = 255): Node {
    const scale = cell / 144;
    const node = ui.makeNode('Pad', parent, w / scale, h / scale);
    node.setScale(scale, scale, 1);
    node.setPosition(x, y, 0);
    const sp = node.addComponent(Sprite);
    sp.type = Sprite.Type.SLICED;
    sp.color = new Color(255, 255, 255, alpha);
    ui.loadSprite('textures/soft/' + hue, sf => ui.applySpriteSafe(sp, sf));
    return node;
}

const tints: Record<string, string> = {
    custard: '#FFF2C7', peach: '#FFD6BD', mint: '#CDF2D9', lavender: '#EBDAFF',
    sky: '#CDE9FF', rose: '#FFD5DF', oat: '#FFF1DC', honey: '#FFE3AE',
};

const trayColors: Record<string, string> = {
    blk: 'oat', bkr: 'rose', frg: 'sky', trv: 'oat', van: 'lavender', sta: 'mint',
};

// The artwork includes transparent padding and an outer lip, so the cell pitch
// is shorter than texture width / cols. Measure between compartment centers.
const pitches: Record<string, [number, number]> = {
    blk_t4_salmon: [0.89, 0.90], blk_z4_tamago: [0.89, 0.90], blk_s4_maki: [0.89, 0.9],
    blk_j4_katsu: [0.90, 0.89], blk_l4_katsu: [0.90, 0.89], blk_p5_bear: [0.91, 0.87],
    blk_i4_dango: [0.875, 0.90], blk_u5_buns: [0.93, 0.91], blk_w5_stair: [0.93, 0.93],
};

// [scale, center X, center Y] in grid units. Keep opaque pixels clear of
// the concave corner even when a neighboring piece fills the cutout.
const fitByKey: Record<string, [number, number, number]> = {
    big_l_boot: [0.74, -0.219, -0.055],
    hairdryer: [0.82, -0.055, 0.04],
    bento_shrimp: [0.85, 0, 0],
    bento_croissant: [0.82, -0.04, 0.04],
    fridge_cheese: [0.82, -0.04, -0.04],
    fridge_watermelon: [0.82, -0.04, 0.04],
    t_shirt: [0.70, 0, 0], z_scarf: [0.77, 0, 0],
};

export function drawPiece(ui: UiFactory, parent: Node, def: ItemDef, w: number, h: number, cell: number) {
    const { key, cells, spritePath, hasBuiltInTray } = def;
    const wells = hasBuiltInTray ? trayWells(key, cells) : [];
    const pw = w * cell, ph = h * cell;
    const shadowNode = ui.makeNode('Shadow', parent, pw, ph);
    const shadow = shadowNode.addComponent(Sprite);
    shadow.color = new Color(82, 48, 24, 82);
    shadowNode.addComponent(UIOpacity).opacity = 55;
    shadowNode.setPosition(cell * 0.012, -cell * 0.022);
    ui.applySpriteSafe(shadow, ui.getTrayFrame(cells, w, h));

    const trayNode = ui.makeNode('TileBacking', parent, pw, ph);
    const tray = trayNode.addComponent(Sprite);
    const hue = hasBuiltInTray ? trayColors[key.split('_')[0]] || 'oat' : clayHue(key);
    tray.color = new Color().fromHEX(tints[hue]);
    ui.applySpriteSafe(tray, ui.getTrayFrame(cells, w, h, wells));

    if (hasBuiltInTray) {
        // Each original compartment sits behind a rounded opening. Source
        // borders can never extend into a neighbor, even at an inside corner.
        const contents = ui.makeNode('Contents', parent, pw, ph);
        contents.setSiblingIndex(trayNode.getSiblingIndex());
        ui.loadSprite(spritePath, sf => {
            if (!contents.isValid) return;
            const pitch = pitches[key] || [0.928, 0.928];
            const { x, y, width, height } = sf.rect;
            for (const well of wells) {
                const cx = well.x + (well.w - w) / 2, cy = well.y + (well.h - h) / 2;
                const sx = width * pitch[0] / w, sy = height * pitch[1] / h;
                const sw = well.w - 0.116, sh = well.h - 0.116;
                const rect = new Rect(x + width / 2 + (cx - sw / 2) * sx,
                    y + height / 2 + (cy - sh / 2) * sy, sw * sx, sh * sy);
                const food = ui.makeNode('Inlay', contents, sw * cell, sh * cell);
                food.setPosition(cx * cell, -cy * cell);
                ui.applySpriteSafe(food.addComponent(Sprite), ui.region(spritePath, sf, rect));
            }
        });
        return { spriteNode: trayNode, shadowNode };
    }

    const spriteNode = ui.makeNode('Sprite', parent, pw, ph);
    const sprite = spriteNode.addComponent(Sprite);
    const [scale, x, y] = fitByKey[key] || [0.82, 0, 0];
    spriteNode.setPosition(x * cell, y * cell);
    ui.loadSprite(spritePath, sf => {
        if (!sprite.isValid) return;
        const { width, height } = sf.originalSize;
        const fit = scale * Math.min(pw / width, ph / height);
        spriteNode.getComponent(UITransform)!.setContentSize(width * fit, height * fit);
        ui.applySpriteSafe(sprite, sf);
    });
    return { spriteNode, shadowNode };
}
