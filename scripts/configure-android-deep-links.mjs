import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";

const manifestPath = "android/app/src/main/AndroidManifest.xml";
let manifest = readFileSync(manifestPath, "utf8");

const activityPattern = /<activity\b(?=[^>]*android:name=["']\.MainActivity["'])[^>]*>/;
const activity = manifest.match(activityPattern);
if (!activity) {
  throw new Error("Could not find the generated Capacitor MainActivity in AndroidManifest.xml.");
}

const host = "chey-c2f06.firebaseapp.com";
if (!manifest.includes('android:host="' + host + '"') || !manifest.includes('android:pathPrefix="/__/auth/links"')) {
  const intentFilter = '\n            <intent-filter android:autoVerify="true">\n                <action android:name="android.intent.action.VIEW" />\n                <category android:name="android.intent.category.DEFAULT" />\n                <category android:name="android.intent.category.BROWSABLE" />\n                <data\n                    android:scheme="https"\n                    android:host="' + host + '"\n                    android:pathPrefix="/__/auth/links" />\n            </intent-filter>';
  manifest = manifest.replace(activity[0], activity[0] + intentFilter);
  writeFileSync(manifestPath, manifest);
}

console.log("Firebase email-link App Link intent filter configured for " + host + "/__/auth/links");

const googleServicesSource = "google-services.json";
const googleServicesTarget = "android/app/google-services.json";
if (!existsSync(googleServicesSource)) {
  throw new Error("google-services.json is missing from the repository root.");
}
copyFileSync(googleServicesSource, googleServicesTarget);

const variablesPath = "android/variables.gradle";
if (!existsSync(variablesPath)) {
  throw new Error("Could not find generated Android variables.gradle.");
}
let variables = readFileSync(variablesPath, "utf8");
if (!variables.includes("rgcfaIncludeGoogle")) {
  const extBlock = /ext\\s*\\{/;
  if (!extBlock.test(variables)) throw new Error("Could not find ext block in android/variables.gradle.");
  variables = variables.replace(extBlock, "ext {\\n    rgcfaIncludeGoogle = true\\n    androidxCredentialsVersion = '1.3.0'");
  writeFileSync(variablesPath, variables);
}
console.log("Firebase Google services and native Google Sign-In configured.");
