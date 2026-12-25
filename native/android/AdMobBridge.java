package com.claypack.bridge;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;

import androidx.annotation.NonNull;

import com.cocos.lib.CocosHelper;
import com.cocos.lib.CocosJavascriptJavaBridge;
import com.google.android.gms.ads.AdError;
import com.google.android.gms.ads.AdRequest;
import com.google.android.gms.ads.FullScreenContentCallback;
import com.google.android.gms.ads.LoadAdError;
import com.google.android.gms.ads.MobileAds;
import com.google.android.gms.ads.rewarded.RewardedAd;
import com.google.android.gms.ads.rewarded.RewardedAdLoadCallback;
import com.google.android.ump.ConsentInformation;
import com.google.android.ump.ConsentRequestParameters;
import com.google.android.ump.UserMessagingPlatform;

public class AdMobBridge {
    private static String getRewardedUnitId() {
        return sActivity.getString(tech.zhongbei.claypack.R.string.ne_reward);
    }

    private static Activity sActivity;
    private static RewardedAd sRewardedAd;
    private static boolean sRewardedLoading = false;
    private static ConsentInformation sConsentInformation;
    private static boolean sCanRequestAds = false;
    private static boolean sAdsInitializationStarted = false;

    public static void init(Activity activity) {
        sActivity = activity;
        sConsentInformation = UserMessagingPlatform.getConsentInformation(activity);
        ConsentRequestParameters params = new ConsentRequestParameters.Builder().build();
        // UMP requires a fresh consent-information update at every launch.
        sConsentInformation.requestConsentInfoUpdate(
            activity,
            params,
            () -> UserMessagingPlatform.loadAndShowConsentFormIfRequired(
                activity,
                formError -> {
                    sCanRequestAds = sConsentInformation.canRequestAds();
                    initializeAdsIfAllowed();
                }
            ),
            requestError -> {
                // An update can fail offline. UMP retains any valid prior choice.
                sCanRequestAds = sConsentInformation.canRequestAds();
                initializeAdsIfAllowed();
            }
        );
    }

    private static void initializeAdsIfAllowed() {
        if (sActivity == null || !sCanRequestAds) return;
        if (sAdsInitializationStarted) {
            preloadAds();
            return;
        }
        sAdsInitializationStarted = true;
        MobileAds.initialize(sActivity, initializationStatus -> preloadAds());
    }

    public static void showPrivacyOptions() {
        if (sActivity == null || sConsentInformation == null) return;
        sActivity.runOnUiThread(() -> UserMessagingPlatform.showPrivacyOptionsForm(
            sActivity,
            formError -> {
                sCanRequestAds = sConsentInformation.canRequestAds();
                if (!sCanRequestAds) {
                    sRewardedAd = null;
                }
                if (sCanRequestAds) preloadAds();
            }
        ));
    }

    public static boolean isPrivacyOptionsRequired() {
        return sConsentInformation != null
            && sConsentInformation.getPrivacyOptionsRequirementStatus()
                == ConsentInformation.PrivacyOptionsRequirementStatus.REQUIRED;
    }

    public static void preloadAds() {
        if (sActivity == null || !sCanRequestAds) return;
        sActivity.runOnUiThread(() -> {
            AdRequest req = new AdRequest.Builder().build();
            if (sRewardedAd == null && !sRewardedLoading) {
                sRewardedLoading = true;
                RewardedAd.load(sActivity, getRewardedUnitId(), req, new RewardedAdLoadCallback() {
                    @Override
                    public void onAdLoaded(@NonNull RewardedAd ad) {
                        sRewardedAd = ad;
                        sRewardedLoading = false;
                        android.util.Log.i("ClayPackAdMob", "RewardedAd preloaded successfully");
                    }

                    @Override
                    public void onAdFailedToLoad(@NonNull LoadAdError err) {
                        sRewardedAd = null;
                        sRewardedLoading = false;
                        android.util.Log.w("ClayPackAdMob", "RewardedAd preload failed: code=" + err.getCode() + " msg=" + err.getMessage());
                    }
                });
            }
        });
    }

    private static void evalJs(String cbName, boolean ok) {
        CocosHelper.runOnGameThread(() -> CocosJavascriptJavaBridge.evalString(
            "globalThis['" + cbName + "'] && globalThis['" + cbName + "'](" + (ok ? "true" : "false") + ");"
        ));
    }

    public static void showRewardedAd(String placement) {
        showRewardedAd(placement, "__northendOnRewardedAdResult");
    }

    public static void logAnalyticsEvent(String eventName, String paramsJson) {
        android.util.Log.d("ClayPackAdMob", "analytics: " + eventName + " " + paramsJson);
    }

    public static void showRewardedAd(String placement, String cbName) {
        if (sActivity == null || !sCanRequestAds) {
            android.util.Log.w("ClayPackAdMob", "showRewardedAd blocked: sActivity=" + (sActivity != null) + " sCanRequestAds=" + sCanRequestAds);
            evalJs(cbName, false);
            return;
        }
        sActivity.runOnUiThread(() -> {
            if (sRewardedAd != null) {
                presentRewardedAd(sRewardedAd, cbName);
                sRewardedAd = null;
                return;
            }
            // On-demand fallback load when preload wasn't ready yet
            android.util.Log.i("ClayPackAdMob", "RewardedAd not cached; loading on demand for " + placement);
            RewardedAd.load(sActivity, getRewardedUnitId(), new AdRequest.Builder().build(), new RewardedAdLoadCallback() {
                @Override
                public void onAdLoaded(@NonNull RewardedAd ad) {
                    presentRewardedAd(ad, cbName);
                }

                @Override
                public void onAdFailedToLoad(@NonNull LoadAdError err) {
                    android.util.Log.w("ClayPackAdMob", "On-demand RewardedAd failed: code=" + err.getCode() + " msg=" + err.getMessage());
                    evalJs(cbName, false);
                }
            });
        });
    }

    private static void presentRewardedAd(RewardedAd ad, String cbName) {
        final boolean[] earned = { false };
        ad.setFullScreenContentCallback(new FullScreenContentCallback() {
            @Override
            public void onAdDismissedFullScreenContent() {
                evalJs(cbName, earned[0]);
                preloadAds();
            }

            @Override
            public void onAdFailedToShowFullScreenContent(@NonNull AdError adError) {
                android.util.Log.w("ClayPackAdMob", "RewardedAd show failed: " + adError.getMessage());
                evalJs(cbName, false);
                preloadAds();
            }
        });
        ad.show(sActivity, rewardItem -> earned[0] = true);
    }

    public static void requestReview() {
        if (sActivity == null) return;
        sActivity.runOnUiThread(() -> {
            String pkg = sActivity.getPackageName();
            try {
                sActivity.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=" + pkg)));
            } catch (Exception e) {
                sActivity.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("https://play.google.com/store/apps/details?id=" + pkg)));
            }
        });
    }
}
