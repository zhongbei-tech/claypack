import { RewardedAdService } from './shared/RewardedAdService';
import { AnalyticsService } from './AnalyticsService';

/**
 * Native bridges read local build settings for ClayPack (tech.zhongbei.claypack).
 * Workspace Policy: Rewarded video ONLY. No interstitials, no banners, no IAP.
 */
export const ADMOB_CONFIG = {
    iosAppId: '',
    iosRewardedUnitId: '',
    androidAppId: '',
    androidRewardedUnitId: '',
    wxRewardedUnitId: 'adunit-claypack-rewarded',
} as const;

export class AdService {
    private static _initialized = false;

    public static init(): void {
        if (this._initialized) return;
        this._initialized = true;
        RewardedAdService.init({
            iosAdUnitId: ADMOB_CONFIG.iosRewardedUnitId,
            androidAdUnitId: ADMOB_CONFIG.androidRewardedUnitId,
            wxAdUnitId: ADMOB_CONFIG.wxRewardedUnitId,
            iosBridgeClass: 'AdMobBridge',
            androidBridgeClass: 'com/claypack/bridge/AdMobBridge',
            timeoutMs: 25000,
            webMockGrantReward: true,
        });
    }

    public static async showRewardedVideo(placement: string): Promise<boolean> {
        this.init();
        AnalyticsService.logEvent('ad_rewarded_request', { placement });
        const result = await RewardedAdService.show(placement);
        AnalyticsService.logEvent('ad_rewarded_result', {
            placement,
            rewarded: result.rewarded,
            reason: result.reason || 'unknown',
        });
        return result.rewarded;
    }
}
