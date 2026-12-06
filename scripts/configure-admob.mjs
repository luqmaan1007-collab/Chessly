import { readFile, writeFile } from "node:fs/promises";

const mode = process.env.VITE_ADMOB_MODE || "test";
const configuredAppId = process.env.ADMOB_ANDROID_APP_ID?.trim();
const appId = configuredAppId || (mode === "test" ? "ca-app-pub-3940256099942544~3347511713" : "");
if (!appId) {
  throw new Error("Production AdMob builds require ADMOB_ANDROID_APP_ID.");
}
if (!/^ca-app-pub-\d+~\d+$/.test(appId)) {
  throw new Error("ADMOB_ANDROID_APP_ID must be a real AdMob Android app ID (ca-app-pub-…~…).");
}
const manifestPath = "android/app/src/main/AndroidManifest.xml";
let manifest = await readFile(manifestPath, "utf8");
const metadata = \`<meta-data android:name="com.google.android.gms.ads.APPLICATION_ID" android:value="\${appId}" />\`;
if (manifest.includes('android:name="com.google.android.gms.ads.APPLICATION_ID"')) {
  manifest = manifest.replace(/<meta-data\b(?=[^>]*android:name="com\.google\.android\.gms\.ads\.APPLICATION_ID")[^>]*\/>/, metadata);
} else {
  manifest = manifest.replace(/<application\b[^>]*>/, match => match + "\n        " + metadata);
}
await writeFile(manifestPath, manifest);
console.log(configuredAppId ? "Configured the production AdMob application ID." : "Configured Google's demo AdMob app ID for this debug build.");
