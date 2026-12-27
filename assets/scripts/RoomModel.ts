import type { RoomDecorItem, RoomDefinition, RoomId } from './types';

export type { RoomDecorItem, RoomDecorSprite, RoomDefinition, RoomId, RoomDiffRect } from './types';

export const ROOM_ITEMS_PER_ROOM = 6;
export const ROOM_MILESTONE_ITEM_COUNT = 3;

export const ROOMS: RoomDefinition[] = [
    {
        id: 'room_travel',
        nameKey: 'room_travel_name',
        backdropPath: 'textures/rooms/room_travel',
        stagePaths: [
            'textures/rooms/room_travel',
            'textures/rooms/room_travel_stage_1',
            'textures/rooms/room_travel_stage_2',
            'textures/rooms/room_travel_stage_3',
            'textures/rooms/room_travel_stage_4',
            'textures/rooms/room_travel_stage_5',
            'textures/rooms/room_travel_stage_6',
        ],
        fallbackBgHex: '#F3E7D7',
        accentHex: '#F26B5B',
        milestoneChestHints: 2,
        milestonePerkKey: 'room_travel_milestone_perk',
        chestHintReward: 3,
        completionPerkKey: 'room_travel_perk',
        unlocksThemeId: 'mint',
        items: [
            {
                id: 'r1_suitcase',
                roomId: 'room_travel',
                nameKey: 'decor_r1_suitcase',
                starCost: 1,
                hintReward: 0,
                stageIndex: 1,
                spotX: -0.1693,
                spotY: -0.1296,
                diffRect: { rx: -0.1693, ry: -0.1296, rw: 0.2865, rh: 0.2361 },
            },
            {
                id: 'r1_shelf_camera',
                roomId: 'room_travel',
                nameKey: 'decor_r1_shelf_camera',
                starCost: 2,
                hintReward: 0,
                stageIndex: 2,
                spotX: -0.2049,
                spotY: 0.1863,
                diffRect: { rx: -0.2049, ry: 0.1863, rw: 0.184, rh: 0.1088 },
            },
            {
                id: 'r1_bento_lunch',
                roomId: 'room_travel',
                nameKey: 'decor_r1_bento_lunch',
                starCost: 2,
                hintReward: 0,
                stageIndex: 3,
                spotX: 0.1319,
                spotY: -0.0336,
                diffRect: { rx: 0.1319, ry: -0.0336, rw: 0.1667, rh: 0.0949 },
            },
            {
                id: 'r1_wardrobe_pack',
                roomId: 'room_travel',
                nameKey: 'decor_r1_wardrobe_pack',
                starCost: 3,
                hintReward: 0,
                stageIndex: 4,
                spotX: 0.0035,
                spotY: -0.1956,
                diffRect: { rx: 0.0035, ry: -0.1956, rw: 0.2083, rh: 0.1736 },
            },
            {
                id: 'r1_travel_gear',
                roomId: 'room_travel',
                nameKey: 'decor_r1_travel_gear',
                starCost: 3,
                hintReward: 0,
                stageIndex: 5,
                spotX: 0.2031,
                spotY: -0.0613,
                diffRect: { rx: 0.2031, ry: -0.0613, rw: 0.125, rh: 0.0625 },
            },
            {
                id: 'r1_globe_finisher',
                roomId: 'room_travel',
                nameKey: 'decor_r1_globe_finisher',
                starCost: 4,
                hintReward: 0,
                stageIndex: 6,
                spotX: -0.1146,
                spotY: 0.2465,
                diffRect: { rx: -0.1146, ry: 0.2465, rw: 0.125, rh: 0.1505 },
            },
        ],
    },
    {
        id: 'room_bakery',
        nameKey: 'room_bakery_name',
        backdropPath: 'textures/rooms/room_bakery',
        stagePaths: [
            'textures/rooms/room_bakery',
            'textures/rooms/room_bakery_stage_1',
            'textures/rooms/room_bakery_stage_2',
            'textures/rooms/room_bakery_stage_3',
            'textures/rooms/room_bakery_stage_4',
            'textures/rooms/room_bakery_stage_5',
            'textures/rooms/room_bakery_stage_6',
        ],
        fallbackBgHex: '#FDF0E4',
        accentHex: '#F39C6B',
        milestoneChestHints: 3,
        milestonePerkKey: 'room_bakery_milestone_perk',
        chestHintReward: 4,
        completionPerkKey: 'room_bakery_perk',
        unlocksThemeId: 'peach',
        items: [
            {
                id: 'r2_cake_case',
                roomId: 'room_bakery',
                nameKey: 'decor_r2_cake_case',
                starCost: 3,
                hintReward: 0,
                stageIndex: 1,
                spotX: 0.1814,
                spotY: -0.1574,
                diffRect: { rx: 0.1814, ry: -0.1574, rw: 0.1997, rh: 0.1528 },
            },
            {
                id: 'r2_matcha_shelf',
                roomId: 'room_bakery',
                nameKey: 'decor_r2_matcha_shelf',
                starCost: 3,
                hintReward: 0,
                stageIndex: 2,
                spotX: -0.2153,
                spotY: 0.2326,
                diffRect: { rx: -0.2153, ry: 0.2326, rw: 0.1354, rh: 0.1227 },
            },
            {
                id: 'r2_pastry_tray',
                roomId: 'room_bakery',
                nameKey: 'decor_r2_pastry_tray',
                starCost: 4,
                hintReward: 0,
                stageIndex: 3,
                spotX: -0.1953,
                spotY: 0.1076,
                diffRect: { rx: -0.1953, ry: 0.1076, rw: 0.1476, rh: 0.0949 },
            },
            {
                id: 'r2_tart_stand',
                roomId: 'room_bakery',
                nameKey: 'decor_r2_tart_stand',
                starCost: 4,
                hintReward: 0,
                stageIndex: 4,
                spotX: 0.1823,
                spotY: -0.0949,
                diffRect: { rx: 0.1823, ry: -0.0949, rw: 0.1944, rh: 0.1065 },
            },
            {
                id: 'r2_fridge_corner',
                roomId: 'room_bakery',
                nameKey: 'decor_r2_fridge_corner',
                starCost: 5,
                hintReward: 0,
                stageIndex: 5,
                spotX: -0.1866,
                spotY: -0.1019,
                diffRect: { rx: -0.1866, ry: -0.1019, rw: 0.2135, rh: 0.3148 },
            },
            {
                id: 'r2_teapot_finisher',
                roomId: 'room_bakery',
                nameKey: 'decor_r2_teapot_finisher',
                starCost: 5,
                hintReward: 0,
                stageIndex: 6,
                spotX: -0.0339,
                spotY: -0.2361,
                diffRect: { rx: -0.0339, ry: -0.2361, rw: 0.2483, rh: 0.213 },
            },
        ],
    },
    {
        id: 'room_vanity',
        nameKey: 'room_vanity_name',
        backdropPath: 'textures/rooms/room_vanity',
        stagePaths: [
            'textures/rooms/room_vanity',
            'textures/rooms/room_vanity_stage_1',
            'textures/rooms/room_vanity_stage_2',
            'textures/rooms/room_vanity_stage_3',
            'textures/rooms/room_vanity_stage_4',
            'textures/rooms/room_vanity_stage_5',
            'textures/rooms/room_vanity_stage_6',
        ],
        fallbackBgHex: '#F2EBF8',
        accentHex: '#A67CE2',
        milestoneChestHints: 3,
        milestonePerkKey: 'room_vanity_milestone_perk',
        chestHintReward: 5,
        completionPerkKey: 'room_vanity_perk',
        unlocksThemeId: 'lavender',
        items: [
            {
                id: 'r3_vanity_mirror',
                roomId: 'room_vanity',
                nameKey: 'decor_r3_vanity_mirror',
                starCost: 4,
                hintReward: 0,
                stageIndex: 1,
                spotX: 0.1753,
                spotY: 0.0278,
                diffRect: { rx: 0.1753, ry: 0.0278, rw: 0.1493, rh: 0.1574 },
            },
            {
                id: 'r3_perfume_shelf',
                roomId: 'room_vanity',
                nameKey: 'decor_r3_perfume_shelf',
                starCost: 4,
                hintReward: 0,
                stageIndex: 2,
                spotX: -0.1788,
                spotY: 0.2326,
                diffRect: { rx: -0.1788, ry: 0.2326, rw: 0.1597, rh: 0.1227 },
            },
            {
                id: 'r3_makeup_case',
                roomId: 'room_vanity',
                nameKey: 'decor_r3_makeup_case',
                starCost: 5,
                hintReward: 0,
                stageIndex: 3,
                spotX: -0.1814,
                spotY: 0.0972,
                diffRect: { rx: -0.1814, ry: 0.0972, rw: 0.1615, rh: 0.1111 },
            },
            {
                id: 'r3_craft_station',
                roomId: 'room_vanity',
                nameKey: 'decor_r3_craft_station',
                starCost: 5,
                hintReward: 0,
                stageIndex: 4,
                spotX: 0.2465,
                spotY: -0.0185,
                diffRect: { rx: 0.2465, ry: -0.0185, rw: 0.1528, rh: 0.1343 },
            },
            {
                id: 'r3_plush_rug',
                roomId: 'room_vanity',
                nameKey: 'decor_r3_plush_rug',
                starCost: 6,
                hintReward: 0,
                stageIndex: 5,
                spotX: -0.0573,
                spotY: -0.1956,
                diffRect: { rx: -0.0573, ry: -0.1956, rw: 0.2083, rh: 0.1505 },
            },
            {
                id: 'r3_crown_finisher',
                roomId: 'room_vanity',
                nameKey: 'decor_r3_crown_finisher',
                starCost: 6,
                hintReward: 0,
                stageIndex: 6,
                spotX: 0.0825,
                spotY: -0.1933,
                diffRect: { rx: 0.0825, ry: -0.1933, rw: 0.1823, rh: 0.2153 },
            },
        ],
    },
];

const ALL_ITEM_ID_LIST: string[] = [];
const ITEM_BY_ID: Map<string, RoomDecorItem> = new Map();
for (let r = 0; r < ROOMS.length; r++) {
    const roomItems = ROOMS[r].items;
    for (let i = 0; i < roomItems.length; i++) {
        const item = roomItems[i];
        ALL_ITEM_ID_LIST.push(item.id);
        ITEM_BY_ID.set(item.id, item);
    }
}

export const ALL_ROOM_ITEM_IDS: Set<string> = new Set(ALL_ITEM_ID_LIST);

export const ALL_ROOM_IDS: Set<RoomId> = new Set(ROOMS.map((room) => room.id));

export function getRoomById(roomId: string): RoomDefinition {
    for (let i = 0; i < ROOMS.length; i++) {
        if (ROOMS[i].id === roomId) {
            return ROOMS[i];
        }
    }
    return ROOMS[0];
}

export function getRoomItemById(itemId: string): RoomDecorItem | null {
    return ITEM_BY_ID.get(itemId) || null;
}

export function isRoomCompleted(roomId: RoomId, builtRoomItems: string[]): boolean {
    const room = getRoomById(roomId);
    if (!Array.isArray(builtRoomItems)) return false;
    for (let i = 0; i < room.items.length; i++) {
        if (builtRoomItems.indexOf(room.items[i].id) === -1) {
            return false;
        }
    }
    return true;
}

export function getRoomBuiltCount(roomId: RoomId, builtRoomItems: string[]): number {
    const room = getRoomById(roomId);
    if (!Array.isArray(builtRoomItems)) return 0;
    let count = 0;
    for (let i = 0; i < room.items.length; i++) {
        if (builtRoomItems.indexOf(room.items[i].id) !== -1) {
            count++;
        }
    }
    return count;
}

export function isRoomUnlocked(roomId: RoomId, builtRoomItems: string[]): boolean {
    let idx = -1;
    for (let i = 0; i < ROOMS.length; i++) {
        if (ROOMS[i].id === roomId) {
            idx = i;
            break;
        }
    }
    if (idx <= 0) return true;
    const prevRoom = ROOMS[idx - 1];
    return isRoomCompleted(prevRoom.id, builtRoomItems);
}

export function getHighestUnlockedRoom(builtRoomItems: string[]): RoomDefinition {
    let highest = ROOMS[0];
    for (let i = 0; i < ROOMS.length; i++) {
        const room = ROOMS[i];
        if (isRoomUnlocked(room.id, builtRoomItems)) {
            highest = room;
        }
    }
    return highest;
}

export function getNextBuildableItem(roomId: RoomId, builtRoomItems: string[]): RoomDecorItem | null {
    const room = getRoomById(roomId);
    if (!isRoomUnlocked(room.id, builtRoomItems)) return null;
    const safeItems = Array.isArray(builtRoomItems) ? builtRoomItems : [];
    for (let i = 0; i < room.items.length; i++) {
        const item = room.items[i];
        if (safeItems.indexOf(item.id) === -1) {
            return item;
        }
    }
    return null;
}

export function getGlobalNextBuildableItem(builtRoomItems: string[]): RoomDecorItem | null {
    for (let i = 0; i < ROOMS.length; i++) {
        const room = ROOMS[i];
        if (!isRoomUnlocked(room.id, builtRoomItems)) break;
        const next = getNextBuildableItem(room.id, builtRoomItems);
        if (next) return next;
    }
    return null;
}

export function getNextRoomId(roomId: RoomId): RoomId | null {
    for (let i = 0; i < ROOMS.length; i++) {
        if (ROOMS[i].id === roomId) {
            return i + 1 < ROOMS.length ? ROOMS[i + 1].id : null;
        }
    }
    return null;
}

export function getRoomStageIndex(roomId: RoomId, builtRoomItems: string[]): number {
    const built = getRoomBuiltCount(roomId, builtRoomItems);
    return Math.max(0, Math.min(ROOM_ITEMS_PER_ROOM, built));
}

export function getRoomStagePath(roomId: RoomId, stageIndex: number): string {
    const room = getRoomById(roomId);
    const safeIdx = Number.isFinite(stageIndex) ? Math.floor(stageIndex) : 0;
    const clamped = Math.max(0, Math.min(room.stagePaths.length - 1, safeIdx));
    return room.stagePaths[clamped];
}
