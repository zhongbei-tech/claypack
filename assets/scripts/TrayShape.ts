import { CellOffset } from './types';

// Distances are in cells. Every exposed side retreats by the same amount,
// independently of the length of the piece or which way it is facing.
export const TRAY_GAP = 0.038;
const RADIUS = 0.135;
const RESOLUTION = 88;

export function shapeKey(cells: CellOffset[], w: number, h: number): string {
    return w + 'x' + h + ':' + cells.map(c => c.x + c.y * w).sort((a, b) => a - b).join('.');
}

// A quarter cell belongs to its nearest grid vertex. The four incident
// squares determine whether that vertex is straight, convex, reentrant or flat.
export function trayDistance(cells: CellOffset[], w: number, h: number) {
    const mask = new Uint8Array((w + 1) * (h + 1));
    for (const {x, y} of cells) {
        const i = y * (w + 1) + x;
        mask[i] |= 1;
        mask[i + 1] |= 2;
        mask[i + w + 1] |= 4;
        mask[i + w + 2] |= 8;
    }
    const corner = (u: number, v: number) => {
        const dx = Math.max(0, RADIUS - u), dy = Math.max(0, RADIUS - v);
        return Math.max(RADIUS, Math.min(u, v)) - Math.sqrt(dx * dx + dy * dy);
    };
    return (x: number, y: number): number => {
        const i = Math.round(x), j = Math.round(y);
        const u = x - i, v = y - j;
        switch (mask[i + j * (w + 1)]) {
            case 0: return -0.5;
            case 15: return 0.5;
            case 3: return v;
            case 12: return -v;
            case 5: return u;
            case 10: return -u;
            case 1: return corner(u, v);
            case 2: return corner(-u, v);
            case 4: return corner(u, -v);
            case 8: return corner(-u, -v);
            case 14: return -corner(u, v);
            case 13: return -corner(-u, v);
            case 11: return -corner(u, -v);
            case 7: return -corner(-u, -v);
            case 6: return Math.max(corner(-u, v), corner(u, -v));
            default: return Math.max(corner(u, v), corner(-u, -v));
        }
    };
}

const clamp = (t: number) => Math.max(0, Math.min(1, t));
const smooth = (t: number) => { const x = clamp(t); return x * x * (3 - 2 * x); };

export interface Well extends CellOffset { w: number; h: number; }

// Leave the toast face and the skewer intact. All other molded sets have
// individual compartments. The same rectangles drive the rim and the UVs.
export function trayWells(key: string, cells: CellOffset[]): Well[] {
    if (key === 'blk_p5_bear') return [{ x: 0, y: 0, w: 2, h: 2 }, { x: 0, y: 2, w: 1, h: 1 }];
    if (key === 'blk_i4_dango') return [{ x: 0, y: 0, w: 1, h: 4 }];
    return cells.map(c => ({ ...c, w: 1, h: 1 }));
}

function wellDepth(x: number, y: number, well: Well): number {
    const dx = Math.max(0, Math.abs(x - well.x - well.w / 2) - well.w / 2 + 0.215);
    const dy = Math.max(0, Math.abs(y - well.y - well.h / 2) - well.h / 2 + 0.215);
    return 0.135 - Math.sqrt(dx * dx + dy * dy);
}

// A single continuous molded lip. Internal cell edges have no bevel or seam.
// One grayscale frame per footprint is shared across all colors and rotations.
export function moldTray(cells: CellOffset[], w: number, h: number, wells: Well[] = []) {
    const width = w * RESOLUTION, height = h * RESOLUTION;
    const data = new Uint8Array(width * height * 4);
    const distance = trayDistance(cells, w, h);
    const step = 1 / RESOLUTION;
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const u = (x + 0.5) * step, v = (y + 0.5) * step;
            const d = distance(u, v) - TRAY_GAP / 2;
            const i = (y * width + x) * 4;
            const light = d < 0.19 ? (distance(u + step, v + step) - distance(u - step, v - step)) * 0.35 / step : 0;
            const ridge = smooth(d / 0.055), inner = smooth((d - 0.055) / 0.085);
            const base = 181 + 70 * ridge - 21 * inner + 10 * smooth((d - 0.13) / 0.17);
            const shade = (1 - ridge) * 38 - 29 * smooth((d - 0.045) / 0.055) * (1 - smooth((d - 0.1) / 0.09));
            let opening = -1;
            for (const well of wells) opening = Math.max(opening, wellDepth(u, v, well));
            const value = Math.min(255, Math.round(base + light * shade - 45 * smooth((opening + 0.028) / 0.046)));
            data[i] = value;
            data[i + 1] = value;
            data[i + 2] = value;
            data[i + 3] = Math.round(255 * clamp(Math.min(d, -opening) / step + 0.5));
        }
    }
    return { width, height, data };
}
