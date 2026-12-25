#import "AdMobBridge.h"
#import <UIKit/UIKit.h>
#import <AppTrackingTransparency/AppTrackingTransparency.h>
#import <GoogleMobileAds/GoogleMobileAds.h>
#import <FirebaseCore/FirebaseCore.h>
#import <FirebaseAnalytics/FirebaseAnalytics.h>
#include "cocos/bindings/jswrapper/SeApi.h"
#include "cocos/application/ApplicationManager.h"
#include "cocos/base/Scheduler.h"

static NSString *const kClayPackRewardedUnitID = @"__NE_IOS_REWARD__";

@interface AdMobBridge () <GADFullScreenContentDelegate>
@property (nonatomic, strong, nullable) GADRewardedAd *rewardedAd;
@property (nonatomic, assign) BOOL isLoading;
@property (nonatomic, assign) BOOL earnedReward;
@property (nonatomic, assign) BOOL callbackSent;
@end

@implementation AdMobBridge

+ (instancetype)shared {
    static AdMobBridge *instance = nil;
    static dispatch_once_t onceToken;
    dispatch_once(&onceToken, ^{
        instance = [[AdMobBridge alloc] init];
    });
    return instance;
}

+ (void)configureAtLaunch {
    if ([FIRApp defaultApp] == nil) {
        [FIRApp configure];
    }
    [[GADMobileAds sharedInstance] startWithCompletionHandler:^(GADInitializationStatus *status) {
        [[AdMobBridge shared] preloadRewardedAd];
    }];
}

+ (void)requestTrackingAuthorizationIfNeeded {
    if (@available(iOS 14.5, *)) {
        dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(1.2 * NSEC_PER_SEC)), dispatch_get_main_queue(), ^{
            if (ATTrackingManager.trackingAuthorizationStatus == ATTrackingManagerAuthorizationStatusNotDetermined) {
                [ATTrackingManager requestTrackingAuthorizationWithCompletionHandler:^(ATTrackingManagerAuthorizationStatus status) {
                    [[AdMobBridge shared] preloadRewardedAd];
                }];
            }
        });
    }
}

- (void)preloadRewardedAd {
    if (self.isLoading || self.rewardedAd != nil) return;
    self.isLoading = YES;
    GADRequest *request = [GADRequest request];
    [GADRewardedAd loadWithAdUnitID:kClayPackRewardedUnitID
                            request:request
                  completionHandler:^(GADRewardedAd *ad, NSError *error) {
        self.isLoading = NO;
        if (error) {
            NSLog(@"[ClayPack AdMob] Rewarded load failed: %@", error.localizedDescription);
            return;
        }
        self.rewardedAd = ad;
        self.rewardedAd.fullScreenContentDelegate = self;
    }];
}

+ (UIViewController *)topViewController {
    UIWindow *keyWindow = nil;
    for (UIScene *scene in UIApplication.sharedApplication.connectedScenes) {
        if (scene.activationState == UISceneActivationStateForegroundActive && [scene isKindOfClass:[UIWindowScene class]]) {
            for (UIWindow *w in ((UIWindowScene *)scene).windows) {
                if (w.isKeyWindow) { keyWindow = w; break; }
            }
        }
    }
    UIViewController *vc = keyWindow.rootViewController;
    while (vc.presentedViewController) {
        vc = vc.presentedViewController;
    }
    return vc;
}

+ (void)notifyJSRewarded:(BOOL)rewarded reason:(NSString *)reason {
    NSString *js = [NSString stringWithFormat:@"window.__northendOnRewardedAdResult && window.__northendOnRewardedAdResult(%@, '%@');",
                    rewarded ? @"true" : @"false", reason ?: @"dismissed"];
    std::string script = [js UTF8String];
    CC_CURRENT_ENGINE()->getScheduler()->performFunctionInCocosThread([script]() {
        se::ScriptEngine::getInstance()->evalString(script.c_str());
    });
}

+ (void)showRewardedAd:(NSString *)placement {
    dispatch_async(dispatch_get_main_queue(), ^{
        AdMobBridge *mgr = [AdMobBridge shared];
        mgr.earnedReward = NO;
        mgr.callbackSent = NO;
        UIViewController *vc = [self topViewController];
        if (mgr.rewardedAd && vc) {
            GADRewardedAd *ad = mgr.rewardedAd;
            mgr.rewardedAd = nil;
            [ad presentFromRootViewController:vc userDidEarnRewardHandler:^{
                mgr.earnedReward = YES;
            }];
        } else {
            // Try loading on demand once
            [GADRewardedAd loadWithAdUnitID:kClayPackRewardedUnitID
                                    request:[GADRequest request]
                          completionHandler:^(GADRewardedAd *ad, NSError *error) {
                if (error || !ad) {
                    [self notifyJSRewarded:NO reason:@"unavailable"];
                    return;
                }
                ad.fullScreenContentDelegate = mgr;
                UIViewController *curVC = [self topViewController];
                if (!curVC) {
                    [self notifyJSRewarded:NO reason:@"unavailable"];
                    return;
                }
                [ad presentFromRootViewController:curVC userDidEarnRewardHandler:^{
                    mgr.earnedReward = YES;
                }];
            }];
        }
    });
}

- (void)adDidDismissFullScreenContent:(id<GADFullScreenPresentingAd>)ad {
    if (!self.callbackSent) {
        self.callbackSent = YES;
        [AdMobBridge notifyJSRewarded:self.earnedReward reason:(self.earnedReward ? @"completed" : @"dismissed")];
    }
    [self preloadRewardedAd];
}

- (void)ad:(id<GADFullScreenPresentingAd>)ad didFailToPresentFullScreenContentWithError:(NSError *)error {
    if (!self.callbackSent) {
        self.callbackSent = YES;
        [AdMobBridge notifyJSRewarded:NO reason:@"error"];
    }
    [self preloadRewardedAd];
}

+ (void)logAnalyticsEvent:(NSString *)eventName paramsJson:(NSString *)paramsJson {
    NSDictionary *dict = nil;
    if (paramsJson.length > 0) {
        NSData *data = [paramsJson dataUsingEncoding:NSUTF8StringEncoding];
        id obj = [NSJSONSerialization JSONObjectWithData:data options:0 error:nil];
        if ([obj isKindOfClass:[NSDictionary class]]) {
            dict = (NSDictionary *)obj;
        }
    }
    [FIRAnalytics logEventWithName:eventName parameters:dict];
}

@end
