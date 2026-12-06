#!/usr/bin/env bash
set -Eeuo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT"

echo "=== Chessly Firebase setup ==="

if [[ ! -f package.json || ! -f src/firebase-auth.ts || ! -f firestore.rules ]]; then
  echo "ERROR: Run this script from the extracted Chessly Firebase project folder."
  exit 1
fi

if [[ ! -f .env.local ]]; then
  echo "ERROR: .env.local is missing. Restore your existing VITE_FIREBASE_* configuration."
  exit 1
fi

for key in VITE_FIREBASE_API_KEY VITE_FIREBASE_AUTH_DOMAIN VITE_FIREBASE_PROJECT_ID VITE_FIREBASE_APP_ID; do
  if ! grep -q "^${key}=" .env.local; then
    echo "ERROR: Missing ${key} in .env.local"
    exit 1
  fi
done

echo "[1/3] Installing dependencies..."
npm install

echo "[2/3] Building Chessly..."
npm run build

echo "[3/3] Checking Firebase CLI..."
if command -v firebase >/dev/null 2>&1 && [[ "${DEPLOY_FIRESTORE_RULES:-0}" == "1" ]]; then
  firebase deploy --only firestore:rules
else
  echo "Firestore rules are ready in firestore.rules."
  echo "To deploy them: install Firebase CLI, run 'firebase login', then:"
  echo "  firebase deploy --only firestore:rules"
fi

echo
echo "Local setup and production build completed."
echo "Firebase Console still needs Email Link sign-in enabled and Firestore created."
