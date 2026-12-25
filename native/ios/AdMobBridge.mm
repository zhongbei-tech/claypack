// iOS AdMob Bridge for Cocos Creator 3.8.6 (GoogleMobileAds SDK)

#import <Foundation/Foundation.h>
#import <UIKit/UIKit.h>
#import <StoreKit/StoreKit.h>
#import <AppTrackingTransparency/AppTrackingTransparency.h>
#import <GoogleMobileAds/GoogleMobileAds.h>
#import <UserMessagingPlatform/UserMessagingPlatform.h>
#include "cocos/bindings/jswrapper/SeApi.h"
#include "cocos/application/ApplicationManager.h"
#include <string>

static NSString *rewardedUnitId(void) {
    return [NSBundle.mainBundle objectForInfoDictionaryKey:@"NorthendReward"];
}

@interface AdMobBridge : NSObject <GADFullScreenContentDelegate>
+ (instancetype)shared;
+ (void)preloadAds;
+ (void)showRewardedAd:(NSString *)placement;
+ (void)logAnalyticsEvent:(NSString *)eventName paramsJson:(NSString *)paramsJson;
+ (void)showRewardedAd:(NSString *)placement callback:(NSString *)cbName;
+ (void)showPrivacyOptions;
+ (BOOL)isPrivacyOptionsRequired;
+ (void)requestReview:(NSString *)unused;
+ (void)requestTrackingAuthorizationIfNeeded;
+ (void)loadAds;
@end

@implementation AdMobBridge {
    GADRewardedAd *_rewardedAd;
    BOOL _rewardedLoading;
    NSString *_pendingRewardCb;
    BOOL _rewardEarned;
    BOOL _consentFlowStarted;
    BOOL _adsInitializationStarted;
}

+ (NSString *)launchValue:(NSString *)key {
    NSString *value = [[NSUserDefaults standardUserDefaults] stringForKey:key];
    return value ?: @"";
}

+ (instancetype)shared {
    static AdMobBridge *instance = nil;
    static dispatch_once_t onceToken;
    dispatch_once(&onceToken, ^{
        instance = [[AdMobBridge alloc] init];
    });
    return instance;
}

+ (UIViewController *)rootVC {
    UIWindow *keyWindow = nil;
    for (UIWindowScene *scene in UIApplication.sharedApplication.connectedScenes) {
        if ([scene isKindOfClass:[UIWindowScene class]] &&
            scene.activationState == UISceneActivationStateForegroundActive) {
            for (UIWindow *w in scene.windows) {
                if (w.isKeyWindow) { keyWindow = w; break; }
            }
            if (!keyWindow) keyWindow = scene.windows.firstObject;
            if (keyWindow) break;
        }
    }
    UIViewController *vc = keyWindow.rootViewController;
    while (vc.presentedViewController) {
        vc = vc.presentedViewController;
    }
    return vc;
}

+ (void)evalJsCallback:(NSString *)cbName ok:(BOOL)ok {
    if (!cbName || cbName.length == 0) return;
    NSString *js = [NSString stringWithFormat:@"globalThis['%@'] && globalThis['%@'](%@);",
                    cbName, cbName, ok ? @"true" : @"false"];
    std::string script([js UTF8String]);
    if (CC_CURRENT_ENGINE() && CC_CURRENT_ENGINE()->getScheduler()) {
        CC_CURRENT_ENGINE()->getScheduler()->performFunctionInCocosThread([script]() {
            se::ScriptEngine::getInstance()->evalString(script.c_str());
        });
    }
}

+ (void)preloadAds {
    AdMobBridge *s = [self shared];
    if (!s->_consentFlowStarted) {
        s->_consentFlowStarted = YES;
        dispatch_async(dispatch_get_main_queue(), ^{
            UMPRequestParameters *parameters = [[UMPRequestParameters alloc] init];
            [UMPConsentInformation.sharedInstance
                requestConsentInfoUpdateWithParameters:parameters
                                     completionHandler:^(NSError *requestError) {
                if (requestError) {
                    if (UMPConsentInformation.sharedInstance.canRequestAds) {
                        [self requestTrackingAuthorizationIfNeeded];
                    }
                    return;
                }
                [UMPConsentForm loadAndPresentIfRequiredFromViewController:nil
                    completionHandler:^(NSError *formError) {
                        if (UMPConsentInformation.sharedInstance.canRequestAds) {
                            [self requestTrackingAuthorizationIfNeeded];
                        }
                    }];
            }];
        });
        return;
    }
    if (!UMPConsentInformation.sharedInstance.canRequestAds) return;

    if (!s->_adsInitializationStarted) {
        s->_adsInitializationStarted = YES;
        [GADMobileAds.sharedInstance startWithCompletionHandler:^(GADInitializationStatus *status) {
            [self loadAds];
        }];
        return;
    }
    [self loadAds];
}

+ (void)requestTrackingAuthorizationIfNeeded {
    if (@available(iOS 14, *)) {
        if (ATTrackingManager.trackingAuthorizationStatus == ATTrackingManagerAuthorizationStatusNotDetermined) {
            [ATTrackingManager requestTrackingAuthorizationWithCompletionHandler:^(ATTrackingManagerAuthorizationStatus status) {
                dispatch_async(dispatch_get_main_queue(), ^{ [self preloadAds]; });
            }];
            return;
        }
    }
    [self preloadAds];
}

+ (void)loadAds {
    AdMobBridge *s = [self shared];
    if (!UMPConsentInformation.sharedInstance.canRequestAds) return;

    if (!s->_rewardedAd && !s->_rewardedLoading) {
        s->_rewardedLoading = YES;
        [GADRewardedAd loadWithAdUnitID:rewardedUnitId()
                                request:[GADRequest request]
                      completionHandler:^(GADRewardedAd *ad, NSError *error) {
            s->_rewardedLoading = NO;
            if (!error && ad) {
                ad.fullScreenContentDelegate = s;
                s->_rewardedAd = ad;
            } else if (error) {
                NSLog(@"[ClayPackAdMob] Rewarded preload failed: %@", error.localizedDescription);
            }
        }];
    }
}

+ (void)showPrivacyOptions {
    dispatch_async(dispatch_get_main_queue(), ^{
        UIViewController *vc = [self rootVC];
        if (!vc) return;
        [UMPConsentForm presentPrivacyOptionsFormFromViewController:vc
            completionHandler:^(NSError *error) {
                AdMobBridge *s = [self shared];
                if (!UMPConsentInformation.sharedInstance.canRequestAds) {
                    s->_rewardedAd = nil;
                } else {
                    [self preloadAds];
                }
            }];
    });
}

+ (BOOL)isPrivacyOptionsRequired {
    return UMPConsentInformation.sharedInstance.privacyOptionsRequirementStatus ==
        UMPPrivacyOptionsRequirementStatusRequired;
}

+ (void)showRewardedAd:(NSString *)placement {
    [self showRewardedAd:placement callback:@"__northendOnRewardedAdResult"];
}

+ (void)logAnalyticsEvent:(NSString *)eventName paramsJson:(NSString *)paramsJson {
    NSLog(@"[ClayPackAnalytics] %@ %@", eventName, paramsJson ?: @"{}");
}

+ (void)showRewardedAd:(NSString *)placement callback:(NSString *)cbName {
    dispatch_async(dispatch_get_main_queue(), ^{
        AdMobBridge *s = [self shared];
        if (!UMPConsentInformation.sharedInstance.canRequestAds) {
            [self preloadAds];
            [self evalJsCallback:cbName ok:NO];
            return;
        }
        UIViewController *vc = [self rootVC];
        if (!vc) {
            [self evalJsCallback:cbName ok:NO];
            return;
        }
        if (s->_rewardedAd) {
            GADRewardedAd *ad = s->_rewardedAd;
            s->_rewardedAd = nil;
            s->_pendingRewardCb = [cbName copy];
            s->_rewardEarned = NO;

            [ad presentFromRootViewController:vc userDidEarnRewardHandler:^{
                s->_rewardEarned = YES;
            }];
            return;
        }
        // On-demand load fallback when preload isn't cached yet
        [GADRewardedAd loadWithAdUnitID:rewardedUnitId()
                                request:[GADRequest request]
                      completionHandler:^(GADRewardedAd *ad, NSError *error) {
            if (error || !ad) {
                NSLog(@"[ClayPackAdMob] On-demand rewarded failed: %@", error.localizedDescription);
                [self evalJsCallback:cbName ok:NO];
                return;
            }
            UIViewController *curVC = [self rootVC];
            if (!curVC) {
                [self evalJsCallback:cbName ok:NO];
                return;
            }
            ad.fullScreenContentDelegate = s;
            s->_pendingRewardCb = [cbName copy];
            s->_rewardEarned = NO;
            [ad presentFromRootViewController:curVC userDidEarnRewardHandler:^{
                s->_rewardEarned = YES;
            }];
        }];
    });
}

- (void)adDidDismissFullScreenContent:(id<GADFullScreenPresentingAd>)ad {
    if (_pendingRewardCb) {
        NSString *cb = _pendingRewardCb;
        BOOL ok = _rewardEarned;
        _pendingRewardCb = nil;
        _rewardEarned = NO;
        [AdMobBridge evalJsCallback:cb ok:ok];
    }
    [AdMobBridge preloadAds];
}

- (void)ad:(id<GADFullScreenPresentingAd>)ad didFailToPresentFullScreenContentWithError:(NSError *)error {
    if (_pendingRewardCb) {
        NSString *cb = _pendingRewardCb;
        _pendingRewardCb = nil;
        _rewardEarned = NO;
        [AdMobBridge evalJsCallback:cb ok:NO];
    }
    [AdMobBridge preloadAds];
}

+ (void)requestReview:(NSString *)unused {
    dispatch_async(dispatch_get_main_queue(), ^{
        if (@available(iOS 14.0, *)) {
            UIWindowScene *scene = (UIWindowScene *)UIApplication.sharedApplication.connectedScenes.anyObject;
            if (scene) [SKStoreReviewController requestReviewInScene:scene];
        } else {
            [SKStoreReviewController requestReview];
        }
    });
}

@end
