import { Capacitor } from "@capacitor/core";
import { AdMob, AdmobConsentStatus } from "@capacitor-community/admob";

const APP_ID = "ca-app-pub-4928876343257599~9961706688";
const REWARDED_UNIT_ID = "ca-app-pub-4928876343257599/7002877562";
let sdkReady: Promise<boolean> | null = null;

async function initializeAdMob(): Promise<boolean> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== "android") return false;
  if (!sdkReady) {
    sdkReady = (async () => {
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
  return sdkReady;
}

/** Resolves true only when the native SDK reports an earned reward. */
export async function watchRewardedHintAd(): Promise<boolean> {
  if (!(await initializeAdMob())) return false;
  try {
    await AdMob.prepareRewardVideoAd({ adId: REWARDED_UNIT_ID, immersiveMode: true });
    const reward = await AdMob.showRewardVideoAd({ adId: REWARDED_UNIT_ID });
    return Number(reward.amount) > 0;
  } catch (error) {
    console.info("Rewarded ad was not completed or could not be shown", error);
    return false;
  }
}

export const ADMOB_ANDROID_APP_ID = APP_ID;
