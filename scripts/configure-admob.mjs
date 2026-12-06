import { readFile } from "node:fs/promises";

const appId = process.env.ADMOB_ANDROID_APP_ID?.trim();
if (!appId) {
  console.warn("ADMOB_ANDROID_APP_ID is not configured; rewarded ads will remain unavailable in this build.");
  process.exit(0);
}
if (!/^ca-app-pub-\\d+~\\d+$/.test(appId)) {
  throw new Error("ADMOB_ANDROID_APP_ID must be a real AdMob Android app ID (ca-app-pub-…~…).");
}
const manifestPath = "android/app/src/main/AndroidManifest.xml";
let manifest = await readFile(manifestPath, "utf8");
const metadata = `<meta-data android:name="com.google.android.gms.ads.APPLICATION_ID" android:value="${appId}" />`;
if (manifest.includes('android:name="com.google.android.gms.ads.APPLICATION_ID"')) {
  manifest = manifest.replace(/<meta-data\\b(?=[^>]*android:name="com\\.google\\.android\\.gms\\.ads\\.APPLICATION_ID")[^>]*\\/>/, metadata);
} else {
  manifest = manifest.replace(/<application\\b[^>]*>/, match => match + "\\n        " + metadata);
}
await (await import("node:fs/promises")).writeFile(manifestPath, manifest);
console.log("Configured the AdMob Android application ID.");
