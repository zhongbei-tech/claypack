#import <Foundation/Foundation.h>

NS_ASSUME_NONNULL_BEGIN

/**
 * ClayPack Native iOS AdMob (Rewarded Video ONLY) + Firebase Analytics + ATT Bridge.
 * Bundle ID: tech.zhongbei.claypack
 * AdMob App ID: __NE_IOS_APP__
 * Rewarded Unit ID: __NE_IOS_REWARD__
 */
@interface AdMobBridge : NSObject

+ (void)configureAtLaunch;
+ (void)requestTrackingAuthorizationIfNeeded;
+ (void)showRewardedAd:(NSString *)placement;
+ (void)logAnalyticsEvent:(NSString *)eventName paramsJson:(NSString *)paramsJson;

@end

NS_ASSUME_NONNULL_END
