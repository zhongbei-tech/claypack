/** Shared timing and placement rules. The first suitcase set is untimed. */
export const isIntroPack = (id: number): boolean => id <= 5;

export type PackPace = 'intro' | 'timed' | 'unhurried' | 'revived';

export function packingStars(pace: PackPace, remaining: number, limit: number): number {
    if (pace === 'intro') return 3;
    if (pace === 'unhurried') return 1;
    if (pace === 'revived') return 2;
    const ratio = remaining / Math.max(1, limit);
    return ratio >= 0.4 ? 3 : ratio >= 0.15 ? 2 : 1;
}

/** Always turn clockwise, including 270° → 360°. */
export function nearestAngle(current: number, rot: number): number {
    const target = -rot * 90;
    return target + 360 * Math.round((current - target) / 360);
}

export function trayX(center: number, slot: number, cols: number, count: number, index: number): number {
    const col = index % cols;
    const rowCount = Math.min(cols, count - index + col);
    return center + (col - (rowCount - 1) / 2) * slot;
}

export function snapRadius(cell: number): number {
    return Math.min(cell * 1.15, Math.max(65, cell * 0.84));
}
