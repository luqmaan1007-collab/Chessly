import { readFileSync, writeFileSync } from "node:fs";

const manifestPath = "android/app/src/main/AndroidManifest.xml";
let manifest = readFileSync(manifestPath, "utf8");

// Capacitor templates may use either ".MainActivity" or a fully-qualified
// activity name, depending on the Android template/plugin version.
const activityPattern = /<activity\\b(?=[^>]*\\bandroid:name=["'][^"']*MainActivity["'])[^>]*>/;
const activity = manifest.match(activityPattern);

if (!activity) {
  const activities = [...manifest.matchAll(/<activity\\b[^>]*>/g)]
    .map(([tag]) => tag)
    .join("\\n");
  throw new Error(
    "Could not find Capacitor MainActivity in AndroidManifest.xml. " +
    "Found activity declarations: " + (activities || "(none)")
  );
}

const host = "chey-c2f06.firebaseapp.com";
const pathPrefix = "/__/auth/links";
const hasMatchingLink = manifest.includes('android:host="' + host + '"') &&
  manifest.includes('android:pathPrefix="' + pathPrefix + '"');

if (!hasMatchingLink) {
  const intentFilter = `
            <intent-filter android:autoVerify="true">
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data
                    android:scheme="https"
                    android:host="${host}"
                    android:pathPrefix="${pathPrefix}" />
            </intent-filter>`;
  manifest = manifest.replace(activity[0], activity[0] + intentFilter);
  writeFileSync(manifestPath, manifest);
}

console.log("Firebase App Link intent filter configured for " + host + pathPrefix);
