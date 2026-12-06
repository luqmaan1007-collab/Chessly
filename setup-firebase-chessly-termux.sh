#!/usr/bin/env bash
set -Eeuo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT"

fail() { echo "ERROR: $*" >&2; exit 1; }

[[ -f package.json && -f src/firebase-auth.ts && -f firestore.rules ]] || fail "Run this script from the extracted Chessly project folder."
[[ -f .env.local ]] || fail ".env.local is missing. Restore your existing VITE_FIREBASE_* configuration."

for key in VITE_FIREBASE_API_KEY VITE_FIREBASE_AUTH_DOMAIN VITE_FIREBASE_PROJECT_ID VITE_FIREBASE_APP_ID; do
  grep -q "^${key}=" .env.local || fail "Missing ${key} in .env.local"
done

command -v node >/dev/null 2>&1 || fail "Node.js is not installed."
command -v npm >/dev/null 2>&1 || fail "npm is not installed."

NODE_VERSION="$(node -p 'Number(process.versions.node.split(".")[0])')"
(( NODE_VERSION >= 20 )) || fail "Node.js 20 or newer is required. Current: $(node -v)"

IS_ANDROID=0
if [[ "$(uname -s 2>/dev/null || true)" == "Linux" ]] && { [[ -n "${PREFIX:-}" && "$PREFIX" == *com.termux* ]] || [[ -d /data/data/com.termux ]]; }; then
  IS_ANDROID=1
fi

echo "=== Chessly Firebase setup ==="
echo "Node: $(node -v) | Platform: $(node -p 'process.platform + "/" + process.arch')"

if (( IS_ANDROID )); then
  echo "[1/3] Preparing a clean Android/Termux dependency install..."
  # Vite 8 uses Rolldown's platform-specific native binding. A stale lockfile or
  # partially installed optional package can leave the Android binding unusable.
  rm -rf node_modules package-lock.json
  npm cache clean --force >/dev/null 2>&1 || true
  npm install --include=optional --no-audit --no-fund
else
  echo "[1/3] Installing dependencies..."
  npm install --include=optional --no-audit --no-fund
fi

echo "[2/3] Building Chessly..."
if ! npm run build; then
  if (( IS_ANDROID )); then
    echo
    echo "Build failed on Android. Retrying once with a completely fresh optional-dependency install..."
    rm -rf node_modules package-lock.json
    npm cache clean --force >/dev/null 2>&1 || true
    npm install --include=optional --no-audit --no-fund
    npm run build || fail "Build still fails after a clean Android install. Send the complete error output; do not run npm audit fix --force."
  else
    fail "Production build failed. See the error above."
  fi
fi

echo "[3/3] Checking Firebase CLI..."
if command -v firebase >/dev/null 2>&1 && [[ "${DEPLOY_FIRESTORE_RULES:-0}" == "1" ]]; then
  firebase deploy --only firestore:rules
else
  echo "Firestore rules are ready in firestore.rules."
  echo "To deploy: install Firebase CLI, run 'firebase login', then 'firebase deploy --only firestore:rules'."
fi

echo
echo "Local dependency installation and production build completed."
echo "Firebase Console: enable Email Link sign-in, create Firestore, and authorize your app domain."
