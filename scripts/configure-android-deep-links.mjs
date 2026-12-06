import { readFileSync, writeFileSync } from "node:fs";

const manifestPath = "android/app/src/main/AndroidManifest.xml";
let manifest = readFileSync(manifestPath, "utf8");

const activityPattern = /<activity\\b(?=[^>]*android:name=["']\\.MainActivity["'])[^>]*>/;
const activity = manifest.match(activityPattern);
if (!activity) {
  throw new Error("Could not find the generated Capacitor MainActivity in AndroidManifest.xml.");
}

const host = "chey-c2f06.firebaseapp.com";
if (!manifest.includes('android:host="' + host + '"') || !manifest.includes('android:pathPrefix="/__/auth/links"')) {
  const intentFilter = `
            <intent-filter android:autoVerify="true">
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data
                    android:scheme="https"
                    android:host="${host}"
                    android:pathPrefix="/__/auth/links" />
            </intent-filter>`;
  manifest = manifest.replace(activity[0], activity[0] + intentFilter);
  writeFileSync(manifestPath, manifest);
}

console.log("Firebase email-link App Link intent filter configured for " + host + "/__/auth/links");
