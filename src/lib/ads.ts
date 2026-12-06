import { Capacitor } from "@capacitor/core";
import { AdMob, AdmobConsentStatus } from "@capacitor-community/admob";

const REWARDED_UNIT_ID = "ca-app-pub-4928876343257599/7002877562";
let initialization: Promise<boolean> | null = null;

async function initializeAdMob(): Promise<boolean> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== "android") return false;
  if (!initialization) {
    initialization = (async () => {
      try {
        let consent = await AdMob.requestConsentInfo();
        if (consent.isConsentFormAvailable && consent.status === AdmobConsentStatus.REQUIRED) {
          consent = await AdMob.showConsentForm();
        }
        if ("canRequestAds" in consent && !consent.canRequestAds) return false;
        await AdMob.initialize();
        return true;
      } catch (error) {
        console.warn("AdMob consent/initialization unavailable", error);
        return false;
      }
    })();
  }
  return initialization;
}

/** Resolves true only when the Android SDK confirms an earned production reward. */
export async function showRewardedHintAd(): Promise<boolean> {
  if (!(await initializeAdMob())) return false;
  try {
    await AdMob.prepareRewardVideoAd({ adId: REWARDED_UNIT_ID, immersiveMode: true });
    // The plugin promise resolves only after the SDK awards the reward.
    // Do not reject a real reward just because the configured numeric amount is zero.
    await AdMob.showRewardVideoAd();
    return true;
  } catch (error) {
    console.info("Rewarded ad was not completed or could not be shown", error);
    return false;
  }
}
