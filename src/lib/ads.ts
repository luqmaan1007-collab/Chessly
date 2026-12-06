import { Capacitor } from "@capacitor/core";
import { AdMob, AdmobConsentStatus } from "@capacitor-community/admob";

const REWARDED_UNIT_ID =
  import.meta.env["VITE_ADMOB_REWARDED_AD_UNIT_ID"] ||
  "ca-app-pub-4928876343257599/7002877562";
let initialization: Promise<boolean> | null = null;

async function initializeAdMob(): Promise<boolean> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== "android") {
    throw new Error("Rewarded ads are available in the Android app, not the web preview.");
  }
  if (!initialization) {
    initialization = (async () => {
      let consent = await AdMob.requestConsentInfo();
      if (consent.isConsentFormAvailable && consent.status === AdmobConsentStatus.REQUIRED) {
        consent = await AdMob.showConsentForm();
      }
      if ("canRequestAds" in consent && !consent.canRequestAds) {
        throw new Error("AdMob consent is not complete, so ads cannot be requested yet.");
      }
      await AdMob.initialize();
      return true;
    })().catch((error) => {
      initialization = null;
      throw error;
    });
  }
  return initialization;
}

/** Returns the SDK reward item; callers grant hints only after a real earned reward. */
export async function showRewardedHintAd(): Promise<boolean> {
  await initializeAdMob();
  try {
    await AdMob.prepareRewardVideoAd({ adId: REWARDED_UNIT_ID, immersiveMode: true });
    const reward = await AdMob.showRewardVideoAd();
    return Number(reward.amount) > 0;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn("Rewarded ad did not complete:", error);
    throw new Error(message || "The rewarded ad was cancelled or failed to load.");
  }
}
