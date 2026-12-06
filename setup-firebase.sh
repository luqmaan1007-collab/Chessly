
#!/data/data/com.termux/files/usr/bin/bash
set -Eeuo pipefail

PROJECT="chey-c2f06"

echo "=================================="
echo "     CHESSLY FIREBASE SETUP"
echo "=================================="

if [ ! -f package.json ]; then
  echo "ERROR: Run this from ~/chessapp"
  exit 1
fi

echo "[1/6] Installing Firebase SDK..."
npm install firebase

echo "[2/6] Creating environment configuration..."

touch .env.local

set_env() {
  local key="$1"
  local value="$2"

  if grep -q "^${key}=" .env.local; then
    sed -i "s|^${key}=.*|${key}=${value}|" .env.local
  else
    echo "${key}=${value}" >> .env.local
  fi
}

set_env VITE_FIREBASE_API_KEY \
  "AIzaSyAWNXzlegPcauuvvpLRHFHmZt1WVVPuMUs"

set_env VITE_FIREBASE_AUTH_DOMAIN \
  "chey-c2f06.firebaseapp.com"

set_env VITE_FIREBASE_DATABASE_URL \
  "https://chey-c2f06-default-rtdb.firebaseio.com"

set_env VITE_FIREBASE_PROJECT_ID \
  "chey-c2f06"

set_env VITE_FIREBASE_STORAGE_BUCKET \
  "chey-c2f06.firebasestorage.app"

set_env VITE_FIREBASE_MESSAGING_SENDER_ID \
  "955664702668"

set_env VITE_FIREBASE_APP_ID \
  "1:955664702668:web:7f3731f3921945b0397669"

echo "[3/6] Creating Firebase authentication module..."

mkdir -p src

if [ -f src/firebase-auth.js ]; then
  cp src/firebase-auth.js \
    "src/firebase-auth.js.backup.$(date +%s)"
fi

cat > src/firebase-auth.js <<'EOF'
import { initializeApp, getApps } from "firebase/app";

import {
  getAuth,
  setPersistence,
  browserLocalPersistence,
  sendSignInLinkToEmail,
  isSignInWithEmailLink,
  signInWithEmailLink,
  signOut,
  onAuthStateChanged
} from "firebase/auth";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  databaseURL: import.meta.env.VITE_FIREBASE_DATABASE_URL,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId:
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID
};

const app = getApps().length
  ? getApps()[0]
  : initializeApp(firebaseConfig);

export const auth = getAuth(app);

export const EMAIL_STORAGE_KEY = "chessly_email_for_signin";

export async function initializeFirebaseAuth() {
  await setPersistence(auth, browserLocalPersistence);
}

export async function sendEmailSignInLink(email) {
  const normalizedEmail = email.trim().toLowerCase();

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    throw new Error("Enter a valid email address.");
  }

  const actionCodeSettings = {
    url: `${window.location.origin}/finishSignUp`,
    handleCodeInApp: true
  };

  await sendSignInLinkToEmail(
    auth,
    normalizedEmail,
    actionCodeSettings
  );

  localStorage.setItem(
    EMAIL_STORAGE_KEY,
    normalizedEmail
  );

  return {
    success: true,
    message: "Sign-in link sent. Check your email."
  };
}

export function isEmailSignInLink() {
  return isSignInWithEmailLink(
    auth,
    window.location.href
  );
}

export async function completeEmailSignIn(email) {
  if (!isEmailSignInLink()) {
    throw new Error("This is not a valid sign-in link.");
  }

  const normalizedEmail = (
    email ||
    localStorage.getItem(EMAIL_STORAGE_KEY) ||
    ""
  ).trim().toLowerCase();

  if (!normalizedEmail) {
    return {
      needsEmail: true,
      message: "Enter the email address that received the link."
    };
  }

  const result = await signInWithEmailLink(
    auth,
    normalizedEmail,
    window.location.href
  );

  localStorage.removeItem(EMAIL_STORAGE_KEY);

  window.history.replaceState(
    {},
    document.title,
    window.location.pathname
  );

  return {
    success: true,
    uid: result.user.uid,
    email: result.user.email,
    user: result.user,
    isNewUser: result._tokenResponse?.isNewUser === true,
    idToken: await result.user.getIdToken()
  };
}

export async function getFirebaseIdToken() {
  if (!auth.currentUser) return null;
  return auth.currentUser.getIdToken();
}

export function observeFirebaseUser(callback) {
  return onAuthStateChanged(auth, callback);
}

export async function logoutFirebase() {
  await signOut(auth);
}
EOF

echo "[4/6] Protecting environment configuration..."

touch .gitignore

if ! grep -qxF ".env.local" .gitignore; then
  echo ".env.local" >> .gitignore
fi

echo "[5/6] Creating sign-in integration example..."

cat > src/chessly-login-example.js <<'EOF'
import {
  initializeFirebaseAuth,
  sendEmailSignInLink,
  completeEmailSignIn,
  isEmailSignInLink,
  auth
} from "./firebase-auth.js";

export async function requestChesslyLogin(email) {
  await initializeFirebaseAuth();
  return sendEmailSignInLink(email);
}

export async function finishChesslyLogin(email) {
  await initializeFirebaseAuth();

  if (!isEmailSignInLink()) {
    return { success: false, message: "No sign-in link detected." };
  }

  return completeEmailSignIn(email);
}

export { auth };
EOF

echo "[6/6] Checking installation..."

node -e "import('firebase/app').then(() => console.log('Firebase SDK installed successfully'))"

echo
echo "=================================="
echo "      CHESSLY SETUP COMPLETE"
echo "=================================="
echo
echo "Created:"
echo "  src/firebase-auth.js"
echo "  src/chessly-login-example.js"
echo "  .env.local"
echo
echo "Firebase project: $PROJECT"
echo
echo "IMPORTANT:"
echo "Enable Email/Password + Email link in Firebase Console."
echo "Add your app domain to Authorized domains."
echo
echo "Run: npm run dev -- --host 0.0.0.0"

