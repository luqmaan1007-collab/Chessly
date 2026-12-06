import { readFile, writeFile } from "node:fs/promises";

const configuredAppId = process.env.ADMOB_ANDROID_APP_ID?.trim();
const appId = configuredAppId || "ca-app-pub-4928876343257599~9961706688";
if (!/^ca-app-pub-\\d+~\\d+$/.test(appId)) {
  throw new Error("ADMOB_ANDROID_APP_ID must be a valid AdMob Android app ID (ca-app-pub-…~…).");
}
const manifestPath = "android/app/src/main/AndroidManifest.xml";
let manifest = await readFile(manifestPath, "utf8");
const metadata = `<meta-data android:name="com.google.android.gms.ads.APPLICATION_ID" android:value="${appId}" />`;
if (manifest.includes('android:name="com.google.android.gms.ads.APPLICATION_ID"')) {
  manifest = manifest.replace(/<meta-data\\b(?=[^>]*android:name="com\\.google\\.android\\.gms\\.ads\\.APPLICATION_ID")[^>]*\\/>/, metadata);
} else {
  manifest = manifest.replace(/<application\\b[^>]*>/, match => match + "\\n        " + metadata);
}
await writeFile(manifestPath, manifest);
console.log("Production AdMob application ID configured in Android manifest.");
