# Firebase multiplayer setup

1. In Firebase Console, open project `chey-c2f06`.
2. Enable Authentication → Sign-in method → **Google**. Chessly now uses Google sign-in for registered accounts; guest mode remains available for offline play.
3. Add both `chey-c2f06.firebaseapp.com` and the deployed Chessly website hostname under Authentication → Settings → Authorized domains. The Android email-link handler uses the Firebase Hosting host `chey-c2f06.firebaseapp.com` and `/__/auth/links`; do not enter a bare host as `VITE_FIREBASE_CONTINUE_URL` unless the app normalizes it to HTTPS.
4. Create the Cloud Firestore database.
5. Publish the repository's `firestore.rules` using Firebase Console or Firebase CLI. This permits signed-in users to read public player profiles and only edit their own profile and match documents.
6. In GitHub, open **Settings → Secrets and variables → Actions**. Add `VITE_FIREBASE_API_KEY` as a repository secret (required). Add `VITE_FIREBASE_APP_ID` and `VITE_FIREBASE_MESSAGING_SENDER_ID` as secrets or variables. Add the remaining `VITE_FIREBASE_*` values as repository variables if they are not already configured:
   - `VITE_FIREBASE_AUTH_DOMAIN`
   - `VITE_FIREBASE_DATABASE_URL`
   - `VITE_FIREBASE_PROJECT_ID`
   - `VITE_FIREBASE_STORAGE_BUCKET`
   - `VITE_FIREBASE_CONTINUE_URL`
7. Register Android package `com.chessly.app` in Firebase Project Settings. Add the SHA-1 and SHA-256 fingerprints printed by the Android build workflow. Enable Google as an Authentication provider. Chessly uses the Web OAuth client ID from the supplied Firebase configuration for native Google Credential Manager sign-in, then exchanges the Google ID token with Firebase JS Auth. The Android OAuth client must match package `com.chessly.app` and the SHA-1 of the APK signing certificate. If you change the signing key, add its SHA-1 to the Android OAuth client in Google Cloud Console. The Web OAuth client ID is public and is configured as `VITE_GOOGLE_WEB_CLIENT_ID` (the supplied client ID is also the code fallback).
8. Reload Chessly, choose **Continue with Google**, finish onboarding, then open Multiplayer or Leaderboard.

Player profiles are stored in `profiles/{firebaseUid}`. Multiplayer rooms are stored in `multiplayer_games/{roomId}` and synchronized with Firestore listeners. The current client applies Elo changes after a completed room match; production competitive ratings should be validated and committed by a trusted server function to prevent modified clients from forging results. Do not loosen the rules to public writes or put Admin SDK credentials in browser code.
