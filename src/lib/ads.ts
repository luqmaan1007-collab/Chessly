import { Capacitor } from "@capacitor/core";
import { AdMob, MaxAdContentRating } from "@capacitor-community/admob";

let initialization: Promise<void> | null = null;

export async function showRewardedHintAd(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) {
    throw new Error("Rewarded ads are available in the Android app, not the browser preview.");
  }
  const production = import.meta.env["VITE_ADMOB_MODE"] === "production";
  const productionId = import.meta.env["VITE_ADMOB_REWARDED_AD_UNIT_ID"] as string | undefined;
  const testId = import.meta.env["VITE_ADMOB_REWARDED_TEST_AD_UNIT_ID"] as string | undefined;
  const adId = production ? productionId : (testId || "ca-app-pub-3940256099942544/5224354917");
  if (!adId || !/^ca-app-pub-\d+\/\d+$/.test(adId)) {
    throw new Error("The production AdMob rewarded-ad unit ID is missing or invalid.");
  }
  initialization ??= AdMob.initialize({
    tagForUnderAgeOfConsent: true,
    maxAdContentRating: MaxAdContentRating.Teen,
  });
  await initialization;
  await AdMob.prepareRewardVideoAd({ adId, isTesting: !production, npa: true });
  const reward = await AdMob.showRewardVideoAd();
  return Number(reward.amount) > 0;
}
