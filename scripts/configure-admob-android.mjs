import fs from "node:fs";
import path from "node:path";

const manifestPath = path.join("android", "app", "src", "main", "AndroidManifest.xml");
const stringsPath = path.join("android", "app", "src", "main", "res", "values", "strings.xml");
if (!fs.existsSync(manifestPath) || !fs.existsSync(stringsPath)) {
  throw new Error("Capacitor Android project files are missing; run npx cap add android first.");
}
let manifest = fs.readFileSync(manifestPath, "utf8");
const appMeta = '<meta-data android:name="com.google.android.gms.ads.APPLICATION_ID" android:value="@string/admob_app_id" />';
if (!manifest.includes("com.google.android.gms.ads.APPLICATION_ID")) {
  manifest = manifest.replace("</application>", "    " + appMeta + "\n  </application>");
  if (!manifest.includes(appMeta)) throw new Error("Could not inject AdMob app ID metadata into AndroidManifest.xml");
}
fs.writeFileSync(manifestPath, manifest);
let strings = fs.readFileSync(stringsPath, "utf8");
const appId = '<string name="admob_app_id">ca-app-pub-4928876343257599~9961706688</string>';
if (!strings.includes('name="admob_app_id"')) {
  strings = strings.replace("</resources>", "    " + appId + "\n</resources>");
  if (!strings.includes(appId)) throw new Error("Could not inject AdMob app ID resource");
}
fs.writeFileSync(stringsPath, strings);
console.log("Production AdMob application ID configured in Android manifest/resources.");
