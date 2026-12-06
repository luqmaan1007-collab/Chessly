# Chessly moderation and AdMob setup

## Deploy Firestore safety rules

After merging/deploying the branch, deploy the updated rules to the Firebase project:

```bash
npx firebase-tools deploy --only firestore:rules --project chey-c2f06
```

Player reports are private: the reporter can read their own report and users with a trusted Firebase custom claim can read the moderation queue. Only moderators can change report status. User block records are private to the account that created them.

## Grant moderator access

The moderation screen is shown only when the signed-in Firebase ID token contains `moderator: true` or `admin: true`. Set this claim only from a trusted server using the Firebase Admin SDK; never from the client app.

Example for a trusted, access-controlled server script:

```js
await admin.auth().setCustomUserClaims(uid, { moderator: true });
```

The user must sign out and back in (or refresh their ID token) before the claim appears in the app. Do not put an Admin SDK service-account key in this repository or the Android app.

## AdMob rewarded hints

Chessly grants 3 hints initially. Each completed rewarded ad grants one ad-watch credit; the second completed ad refills the 3 hints. Closing an ad without earning its reward grants no credit.

The Android debug workflow intentionally uses Google's demo rewarded ad unit in test mode. This protects the AdMob account from invalid-traffic flags while the debug APK is being tested. The published production build must use your own real AdMob identifiers:

- GitHub Actions secret/variable `ADMOB_ANDROID_APP_ID`: Android app ID (`ca-app-pub-…~…`)
- GitHub Actions secret/variable `VITE_ADMOB_REWARDED_AD_UNIT_ID`: rewarded ad unit ID (`ca-app-pub-…/…`)
- Set `VITE_ADMOB_MODE=production` only for a signed production release build.

Production requests are configured as non-personalized and with the Teen maximum ad content rating. The app also requests under-age-of-consent treatment. These SDK settings do not replace the publisher's consent, privacy-policy, and age-appropriate-app obligations. Never click production ads while testing. AdMob publisher account eligibility requirements still apply; do not misstate age or bypass them.

## Set the Chessly owner

The designated owner account is `luqmaan1007@hotmail.com`. To grant it the trusted owner, admin, and moderator claims once, use a Firebase Admin service-account key stored outside the repository:

```bash
export GOOGLE_APPLICATION_CREDENTIALS="/absolute/path/to/chey-c2f06-service-account.json"
export CHESSLY_OWNER_EMAIL="luqmaan1007@hotmail.com"
node scripts/set-chessly-owner.mjs
```

The account must already exist in Firebase Authentication. The script looks up that exact email in project `chey-c2f06`, preserves any existing custom claims, and adds `admin: true`, `moderator: true`, and `chesslyOwner: true`. After running it, sign out and back in to refresh the ID token. Never commit or upload the service-account key.
