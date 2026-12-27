import { RoomId, TrayThemeId } from './types';

export type RgbaColor = readonly [number, number, number, number];

export interface TrayThemePalette {
    readonly bg: RgbaColor;
    readonly tray: RgbaColor;
    readonly pill: RgbaColor;
    readonly accent: RgbaColor;
}

export interface RoomThemeAccent {
    readonly bg: RgbaColor;
    readonly accent: RgbaColor;
    readonly pill: RgbaColor;
}

export const UI_COLORS = {
    cardBg: [252, 247, 238, 255] as RgbaColor,
    recessedBg: [243, 235, 221, 255] as RgbaColor,
    pillBg: [236, 224, 204, 255] as RgbaColor,
    trackBg: [216, 202, 182, 255] as RgbaColor,
    trackFillMint: [112, 192, 158, 255] as RgbaColor,
    trackFillCoral: [240, 126, 108, 255] as RgbaColor,
    scrimDark: [56, 42, 32, 168] as RgbaColor,
    textPrimary: [88, 68, 50, 255] as RgbaColor,
    textSecondary: [142, 118, 94, 255] as RgbaColor,
    textAccentCoral: [204, 98, 72, 255] as RgbaColor,
    textAccentMint: [58, 158, 114, 255] as RgbaColor,
    textAccentGold: [188, 124, 34, 255] as RgbaColor,
    textOnButton: [255, 255, 255, 255] as RgbaColor,
    chipBg: [244, 236, 222, 255] as RgbaColor,
    lockedCardBg: [235, 228, 217, 255] as RgbaColor,
    unlockedCardBg: [246, 241, 232, 255] as RgbaColor,
    equippedCardBg: [226, 243, 234, 255] as RgbaColor,
    coralAccentBg: [240, 126, 108, 255] as RgbaColor,
    mintAccentBg: [112, 192, 158, 255] as RgbaColor,
    roomTabActiveBg: [112, 192, 158, 255] as RgbaColor,
    roomTabInactiveBg: [236, 224, 204, 255] as RgbaColor,
    roomTabLockedBg: [226, 218, 206, 255] as RgbaColor,
    chestBannerBg: [255, 242, 214, 255] as RgbaColor,
    hotspotRingBg: [255, 248, 234, 238] as RgbaColor,
    heroShadow: [165, 142, 118, 52] as RgbaColor,
    heroMat: [252, 248, 240, 255] as RgbaColor,
} as const;

export const ROOM_THEME_ACCENTS: Record<RoomId, RoomThemeAccent> = {
    room_travel: {
        bg: [243, 231, 215, 255],
        accent: [242, 107, 91, 255],
        pill: [238, 222, 202, 255],
    },
    room_bakery: {
        bg: [253, 240, 228, 255],
        accent: [243, 156, 107, 255],
        pill: [248, 228, 212, 255],
    },
    room_vanity: {
        bg: [242, 235, 248, 255],
        accent: [166, 124, 226, 255],
        pill: [234, 224, 244, 255],
    },
};

export const TRAY_THEME_PALETTES: Record<TrayThemeId, TrayThemePalette> = {
    classic: {
        bg: [245, 239, 228, 255],
        tray: [238, 228, 209, 255],
        pill: [236, 224, 204, 255],
        accent: [112, 192, 158, 255],
    },
    mint: {
        bg: [236, 245, 239, 255],
        tray: [216, 235, 224, 255],
        pill: [222, 238, 228, 255],
        accent: [86, 178, 140, 255],
    },
    peach: {
        bg: [250, 240, 235, 255],
        tray: [244, 224, 214, 255],
        pill: [245, 228, 220, 255],
        accent: [232, 128, 108, 255],
    },
    lavender: {
        bg: [242, 239, 249, 255],
        tray: [226, 220, 240, 255],
        pill: [230, 224, 242, 255],
        accent: [152, 130, 204, 255],
    },
};

export const DESIGN_W = 750;
export const DESIGN_H = 1334;
export const SIDE_MARGIN = 32;
export const MAX_CONTENT_W = 686;
export const MAX_MODAL_W = 640;
export const MODAL_INNER_PAD = 32;
export const MODAL_CTA_W = 480;
export const ACTION_GAP = 16;
