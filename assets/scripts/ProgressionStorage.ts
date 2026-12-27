import { sys } from 'cc';
import { StorageKit, StorageSchema } from './shared/StorageKit';
import {
    ProgressionState,
    createDefaultProgressionState,
    getTotalStarsFromBest,
    migrateFromLegacy,
    migrateFromV1,
    normalizeProgressionState,
} from './ProgressionModel';

export const PROGRESSION_STORAGE_KEY = 'claypack_progression_v1';
export const PROGRESSION_STORAGE_VERSION = 2;

export const LEGACY_STORAGE_KEYS = {
    cur: 'claypack_cur',
    max: 'claypack_max',
    streak: 'claypack_streak',
    stars: 'claypack_stars',
    lang: 'claypack_lang',
} as const;

export interface LegacyProgressData {
    currentLevelIndex: number;
    maxUnlockedIndex: number;
    winStreak: number;
    levelStars: Record<number, number>;
}

export const PROGRESSION_SCHEMA: StorageSchema<ProgressionState> = {
    key: PROGRESSION_STORAGE_KEY,
    version: PROGRESSION_STORAGE_VERSION,
    createDefault: createDefaultProgressionState,
    migrate: (oldData: unknown) => migrateFromV1(oldData),
};

export class ProgressionStorage {
    public static hasSavedProgression(): boolean {
        try {
            return sys.localStorage.getItem(PROGRESSION_STORAGE_KEY) !== null;
        } catch {
            return false;
        }
    }

    public static load(): ProgressionState {
        const raw = StorageKit.load(PROGRESSION_SCHEMA);
        return normalizeProgressionState(raw);
    }

    public static save(state: ProgressionState): boolean {
        return StorageKit.save(PROGRESSION_SCHEMA, normalizeProgressionState(state));
    }

    private static mergeHigherLegacyStars(
        state: ProgressionState,
        levelStars: Record<number, number> | null | undefined,
    ): ProgressionState {
        if (!levelStars || typeof levelStars !== 'object') {
            return state;
        }
        let delta = 0;
        const nextBest: Record<number, number> = { ...state.bestLevelStars };
        const clearedSet = new Set<number>(state.clearedLevelIds);

        for (const [k, v] of Object.entries(levelStars)) {
            const levelId = Number(k);
            const rawStars = Number(v);
            if (!Number.isInteger(levelId) || levelId < 1 || !Number.isFinite(rawStars) || rawStars <= 0) {
                continue;
            }
            const clamped = Math.max(1, Math.min(3, Math.floor(rawStars)));
            const prev = typeof nextBest[levelId] === 'number' ? nextBest[levelId] : 0;
            if (clamped > prev) {
                delta += clamped - prev;
                nextBest[levelId] = clamped;
            }
            clearedSet.add(levelId);
        }

        if (delta === 0 && clearedSet.size === state.clearedLevelIds.length) {
            return state;
        }

        const merged = normalizeProgressionState({
            ...state,
            starBalance: state.starBalance + delta,
            totalStarsEarned: Math.max(state.totalStarsEarned + delta, getTotalStarsFromBest(nextBest)),
            bestLevelStars: nextBest,
            clearedLevelIds: Array.from(clearedSet).sort((a, b) => a - b),
        });
        ProgressionStorage.save(merged);
        return merged;
    }

    /**
     * Inspects the raw `PROGRESSION_STORAGE_KEY` envelope BEFORE calling `StorageKit.load`
     * so `claypack_stars` is preserved during `v1 -> v2`, `v0 -> v2`, and `v1.0.9 -> v2` upgrades.
     */
    public static loadOrMigrate(
        maxUnlockedIndex: number,
        levelStars: Record<number, number> | null | undefined,
    ): ProgressionState {
        let rawStr: string | null = null;
        try {
            rawStr = sys.localStorage.getItem(PROGRESSION_STORAGE_KEY);
        } catch {
            rawStr = null;
        }

        if (!rawStr) {
            const migrated = migrateFromLegacy(maxUnlockedIndex, levelStars);
            const hasLegacyProgress =
                (typeof maxUnlockedIndex === 'number' && Number.isFinite(maxUnlockedIndex) && maxUnlockedIndex > 0) ||
                migrated.clearedLevelIds.length > 0;
            if (hasLegacyProgress) {
                ProgressionStorage.save(migrated);
            }
            return migrated;
        }

        let parsed: unknown = null;
        try {
            parsed = JSON.parse(rawStr);
        } catch {
            const fallback = migrateFromLegacy(maxUnlockedIndex, levelStars);
            const hasLegacyProgress =
                (typeof maxUnlockedIndex === 'number' && Number.isFinite(maxUnlockedIndex) && maxUnlockedIndex > 0) ||
                fallback.clearedLevelIds.length > 0;
            if (hasLegacyProgress) {
                ProgressionStorage.save(fallback);
            }
            return fallback;
        }

        if (
            parsed &&
            typeof parsed === 'object' &&
            typeof (parsed as Record<string, unknown>).v === 'number' &&
            'data' in (parsed as Record<string, unknown>)
        ) {
            const env = parsed as { v: number; data: unknown };
            if (env.v === PROGRESSION_STORAGE_VERSION) {
                const loaded = ProgressionStorage.load();
                return ProgressionStorage.mergeHigherLegacyStars(loaded, levelStars);
            }
            if (env.v <= 1) {
                const migrated = migrateFromV1(env.data, levelStars);
                ProgressionStorage.save(migrated);
                return migrated;
            }
            const normalized = normalizeProgressionState(env.data);
            return ProgressionStorage.mergeHigherLegacyStars(normalized, levelStars);
        }

        // Legacy unversioned JSON payload (v0)
        const migratedV0 = migrateFromV1(parsed, levelStars);
        ProgressionStorage.save(migratedV0);
        return migratedV0;
    }

    public static readLegacyProgress(totalLevels = 100): LegacyProgressData {
        const result: LegacyProgressData = {
            currentLevelIndex: 0,
            maxUnlockedIndex: 0,
            winStreak: 0,
            levelStars: {},
        };
        try {
            const savedCur = parseInt(sys.localStorage.getItem(LEGACY_STORAGE_KEYS.cur) || '0', 10);
            const savedMax = parseInt(sys.localStorage.getItem(LEGACY_STORAGE_KEYS.max) || '0', 10);
            const savedStreak = parseInt(sys.localStorage.getItem(LEGACY_STORAGE_KEYS.streak) || '0', 10);
            const savedStarsRaw = sys.localStorage.getItem(LEGACY_STORAGE_KEYS.stars);

            const maxIdxLimit = Math.max(0, totalLevels - 1);
            if (!Number.isNaN(savedCur) && savedCur >= 0 && savedCur <= maxIdxLimit) {
                result.currentLevelIndex = savedCur;
            }
            if (!Number.isNaN(savedMax) && savedMax >= 0) {
                result.maxUnlockedIndex = Math.min(savedMax, maxIdxLimit);
            }
            if (result.currentLevelIndex > result.maxUnlockedIndex) {
                result.maxUnlockedIndex = result.currentLevelIndex;
            }
            if (!Number.isNaN(savedStreak) && savedStreak >= 0) {
                result.winStreak = savedStreak;
            }
            if (savedStarsRaw) {
                const parsed = JSON.parse(savedStarsRaw);
                if (parsed && typeof parsed === 'object') {
                    for (const [k, v] of Object.entries(parsed)) {
                        const lvlId = Number(k);
                        const stars = Number(v);
                        if (Number.isInteger(lvlId) && lvlId >= 1 && Number.isFinite(stars) && stars > 0) {
                            result.levelStars[lvlId] = Math.max(1, Math.min(3, Math.floor(stars)));
                        }
                    }
                }
            }
        } catch {
            // ignore storage restrictions or malformed JSON
        }
        return result;
    }

    public static writeLegacyProgress(data: LegacyProgressData): boolean {
        try {
            sys.localStorage.setItem(LEGACY_STORAGE_KEYS.cur, String(data.currentLevelIndex));
            sys.localStorage.setItem(LEGACY_STORAGE_KEYS.max, String(data.maxUnlockedIndex));
            sys.localStorage.setItem(LEGACY_STORAGE_KEYS.streak, String(data.winStreak));
            sys.localStorage.setItem(LEGACY_STORAGE_KEYS.stars, JSON.stringify(data.levelStars || {}));
            return true;
        } catch {
            return false;
        }
    }

    public static clear(): void {
        StorageKit.clear(PROGRESSION_STORAGE_KEY);
    }
}
