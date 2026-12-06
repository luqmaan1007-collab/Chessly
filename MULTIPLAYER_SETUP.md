# Firebase multiplayer setup

1. In Firebase Console, open project `chey-c2f06`.
2. Enable Authentication → Sign-in method → Email link (passwordless).
3. Add the deployed Chessly hostname under Authentication → Settings → Authorized domains.
4. Create the Cloud Firestore database.
5. Publish the repository's `firestore.rules` using Firebase Console or Firebase CLI.
6. Confirm the `VITE_FIREBASE_*` environment variables are configured for the deployment.
7. Reload Chessly, sign in with an email link, finish onboarding, then open Multiplayer.

Player profiles are stored in `profiles/{firebaseUid}`. Multiplayer rooms are stored in `multiplayer_games/{roomId}` and synchronized with Firestore listeners. Do not loosen the rules to public writes or put Admin SDK credentials in browser code.
