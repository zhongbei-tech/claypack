package com.cocos.game;

import android.app.Activity;
import android.os.Bundle;
import android.util.Log;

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
import com.google.firebase.analytics.FirebaseAnalytics;

import org.json.JSONObject;

import java.lang.ref.WeakReference;
import java.util.Iterator;

/**
 * ClayPack Native Android AdMob (Rewarded Video ONLY) + Firebase Analytics Bridge.
 * Package: tech.zhongbei.claypack
 * AdMob App ID: __NE_ANDROID_APP__
 * Rewarded Unit ID: __NE_ANDROID_REWARD__
 */
public class AdMobBridge {
    private static final String TAG = "ClayPackAdMob";
    private static final String REWARDED_UNIT_ID = "__NE_ANDROID_REWARD__";

    private static WeakReference<Activity> sActivityRef;
    private static RewardedAd sRewardedAd;
    private static boolean sIsLoading = false;
    private static boolean sEarnedReward = false;
    private static boolean sCallbackSent = false;
    private static FirebaseAnalytics sAnalytics;

    public static void init(Activity activity) {
        sActivityRef = new WeakReference<>(activity);
        sAnalytics = FirebaseAnalytics.getInstance(activity);
        MobileAds.initialize(activity, status -> preloadRewardedAd());
    }

    private static void preloadRewardedAd() {
        Activity act = sActivityRef != null ? sActivityRef.get() : null;
        if (act == null || sIsLoading || sRewardedAd != null) return;
        sIsLoading = true;
        act.runOnUiThread(() -> RewardedAd.load(
            act,
            REWARDED_UNIT_ID,
            new AdRequest.Builder().build(),
            new RewardedAdLoadCallback() {
                @Override
                public void onAdLoaded(@NonNull RewardedAd ad) {
                    sIsLoading = false;
                    sRewardedAd = ad;
                }

                @Override
                public void onAdFailedToLoad(@NonNull LoadAdError err) {
                    sIsLoading = false;
                    Log.w(TAG, "Rewarded preload failed: " + err.getMessage());
                }
            }
        ));
    }

    private static void notifyJS(boolean rewarded, String reason) {
        final String js = "window.__northendOnRewardedAdResult && window.__northendOnRewardedAdResult("
            + (rewarded ? "true" : "false") + ", '" + reason + "');";
        CocosHelper.runOnGameThread(() -> CocosJavascriptJavaBridge.evalString(js));
    }

    public static void showRewardedAd(final String placement) {
        Activity act = sActivityRef != null ? sActivityRef.get() : null;
        if (act == null) {
            notifyJS(false, "unavailable");
            return;
        }
        act.runOnUiThread(() -> {
            sEarnedReward = false;
            sCallbackSent = false;
            if (sRewardedAd != null) {
                presentAd(act, sRewardedAd);
                sRewardedAd = null;
            } else {
                RewardedAd.load(act, REWARDED_UNIT_ID, new AdRequest.Builder().build(), new RewardedAdLoadCallback() {
                    @Override
                    public void onAdLoaded(@NonNull RewardedAd ad) {
                        presentAd(act, ad);
                    }

                    @Override
                    public void onAdFailedToLoad(@NonNull LoadAdError err) {
                        notifyJS(false, "unavailable");
                    }
                });
            }
        });
    }

    private static void presentAd(Activity act, RewardedAd ad) {
        ad.setFullScreenContentCallback(new FullScreenContentCallback() {
            @Override
            public void onAdDismissedFullScreenContent() {
                if (!sCallbackSent) {
                    sCallbackSent = true;
                    notifyJS(sEarnedReward, sEarnedReward ? "completed" : "dismissed");
                }
                preloadRewardedAd();
            }

            @Override
            public void onAdFailedToShowFullScreenContent(@NonNull AdError err) {
                if (!sCallbackSent) {
                    sCallbackSent = true;
                    notifyJS(false, "error");
                }
                preloadRewardedAd();
            }
        });
        ad.show(act, rewardItem -> sEarnedReward = true);
    }

    public static void logAnalyticsEvent(String eventName, String paramsJson) {
        if (sAnalytics == null) return;
        Bundle bundle = new Bundle();
        try {
            if (paramsJson != null && !paramsJson.isEmpty()) {
                JSONObject obj = new JSONObject(paramsJson);
                Iterator<String> keys = obj.keys();
                while (keys.hasNext()) {
                    String k = keys.next();
                    Object v = obj.opt(k);
                    if (v instanceof Number) {
                        bundle.putDouble(k, ((Number) v).doubleValue());
                    } else if (v != null) {
                        bundle.putString(k, String.valueOf(v));
                    }
                }
            }
        } catch (Exception ignored) {
        }
        sAnalytics.logEvent(eventName, bundle);
    }
}
