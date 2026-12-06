#!/data/data/com.termux/files/usr/bin/bash
set -Eeuo pipefail

cd "$HOME/chessapp"

echo "=== CHESSLY ANDROID APK BUILDER ==="

if [ ! -f package.json ]; then
  echo "ERROR: package.json not found. Run this from ~/chessapp."
  exit 1
fi

if ! command -v node >/dev/null; then
  echo "Install Node.js first: pkg install nodejs"
  exit 1
fi

echo "[1/7] Backing up project..."
tar --exclude=node_modules --exclude=.git \
  -czf "$HOME/chessly-before-android-$(date +%Y%m%d-%H%M%S).tar.gz" .

echo "[2/7] Installing Capacitor..."
npm install @capacitor/core@^7 @capacitor/android@^7
npm install -D @capacitor/cli@^7

echo "[3/7] Configuring local WebView..."
node --input-type=module <<'JS'
import fs from 'node:fs';

const p = JSON.parse(fs.readFileSync('package.json', 'utf8'));
p.scripts = p.scripts || {};
p.scripts.build = p.scripts.build || 'vite build';
fs.writeFileSync('package.json', JSON.stringify(p, null, 2) + '\n');

fs.writeFileSync('capacitor.config.ts', `
import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.chessly.app',
  appName: 'Chessly',
  webDir: 'dist',
  bundledWebRuntime: false
};

export default config;
`);
JS

echo "[4/7] Making Vite assets relative for APK..."
if [ -f vite.config.ts ]; then
  node --input-type=module <<'JS'
import fs from 'node:fs';
const p = 'vite.config.ts';
let s = fs.readFileSync(p, 'utf8');
if (!/base\s*:/.test(s)) {
  s = s.replace(/defineConfig\(\s*\{/, "defineConfig({\n  base: './',");
}
fs.writeFileSync(p, s);
JS
elif [ -f vite.config.js ]; then
  node --input-type=module <<'JS'
import fs from 'node:fs';
const p = 'vite.config.js';
let s = fs.readFileSync(p, 'utf8');
if (!/base\s*:/.test(s)) {
  s = s.replace(/defineConfig\(\s*\{/, "defineConfig({\n  base: './',");
}
fs.writeFileSync(p, s);
JS
fi

echo "[5/7] Building web application..."
npm run build

if [ ! -f dist/index.html ]; then
  echo "ERROR: dist/index.html missing. Web build did not produce expected output."
  exit 1
fi

echo "[6/7] Creating Android WebView project..."
if [ ! -d android ]; then
  npx cap add android
fi

npx cap sync android

echo "[7/7] Creating GitHub Actions APK builder..."
mkdir -p .github/workflows

cat > .github/workflows/build-android-apk.yml <<'YAML'
name: Build Chessly Android APK

on:
  workflow_dispatch:
  push:
    branches: [main, master]

permissions:
  contents: read

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout
        uses: actions/checkout@v4

      - name: Setup Node
        uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm

      - name: Setup Java
        uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: '21'

      - name: Install dependencies
        run: npm ci

      - name: Build Chessly
        run: npm run build

      - name: Sync Android assets
        run: npx cap sync android

      - name: Build APK
        working-directory: android
        run: |
          chmod +x gradlew
          ./gradlew assembleDebug

      - name: Upload APK
        uses: actions/upload-artifact@v4
        with:
          name: Chessly-Android-APK
          path: android/app/build/outputs/apk/debug/app-debug.apk
YAML

echo
echo "=== ANDROID PROJECT CREATED ==="
echo "Android project: $HOME/chessapp/android"
echo "APK workflow: .github/workflows/build-android-apk.yml"
echo

if git remote get-url origin >/dev/null 2>&1; then
  git add package.json package-lock.json capacitor.config.ts \
    android .github/workflows/build-android-apk.yml vite.config.ts vite.config.js 2>/dev/null || true
  git commit -m "Add offline-capable Android WebView APK" || true
  echo "Pushing to GitHub..."
  git push
  echo
  echo "Open your GitHub repository > Actions."
  echo "Download Chessly-Android-APK from the completed workflow."
else
  echo "No GitHub remote configured."
  echo "Add your GitHub repository as origin, then run:"
  echo "git add . && git commit -m 'Build Chessly Android APK'"
  echo "git push -u origin main"
fi
