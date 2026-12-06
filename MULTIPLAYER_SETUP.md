# Firebase multiplayer setup

1. In Firebase Console, open project `chey-c2f06`.
2. Enable Authentication → Sign-in method → Email link (passwordless).
3. Add both `chey-c2f06.firebaseapp.com` and the deployed Chessly website hostname under Authentication → Settings → Authorized domains. The Android email-link handler uses the Firebase Hosting host `chey-c2f06.firebaseapp.com` and `/__/auth/links`; do not enter a bare host as `VITE_FIREBASE_CONTINUE_URL` unless the app normalizes it to HTTPS.
4. Create the Cloud Firestore database.
5. Publish the repository's `firestore.rules` using Firebase Console or Firebase CLI. This permits signed-in users to read public player profiles and only edit their own profile and match documents.
6. In GitHub, open **Settings → Secrets and variables → Actions**. Add `VITE_FIREBASE_API_KEY` as a repository secret (required). Add `VITE_FIREBASE_APP_ID` and `VITE_FIREBASE_MESSAGING_SENDER_ID` as secrets or variables. Add the remaining `VITE_FIREBASE_*` values as repository variables if they are not already configured:
   - `VITE_FIREBASE_AUTH_DOMAIN`
   - `VITE_FIREBASE_DATABASE_URL`
   - `VITE_FIREBASE_PROJECT_ID`
   - `VITE_FIREBASE_STORAGE_BUCKET`
   - `VITE_FIREBASE_CONTINUE_URL`
7. Register Android package `com.chessly.app` in Firebase Project Settings. Add the SHA-1 and SHA-256 fingerprints printed by the Android build workflow. This is required for verified email-link App Links. The APK workflow generates the Capacitor Android project and adds the verified intent filter for `https://chey-c2f06.firebaseapp.com/__/auth/links`; the app receives the URL through Capacitor App `appUrlOpen` and completes sign-in using the locally saved email.
8. Reload Chessly, sign in with an email link, finish onboarding, then open Multiplayer or Leaderboard.

Player profiles are stored in `profiles/{firebaseUid}`. Multiplayer rooms are stored in `multiplayer_games/{roomId}` and synchronized with Firestore listeners. The current client applies Elo changes after a completed room match; production competitive ratings should be validated and committed by a trusted server function to prevent modified clients from forging results. Do not loosen the rules to public writes or put Admin SDK credentials in browser code.
