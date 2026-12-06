
#!/data/data/com.termux/files/usr/bin/bash
set -Eeuo pipefail

ROOT="$PWD"
STAMP="$(date +%Y%m%d-%H%M%S)"
BACKUP="$ROOT/firebase-auth-backup-$STAMP"

echo "========================================"
echo " CHESSLY LOGIN INTEGRATION"
echo "========================================"

if [ ! -f package.json ]; then
  echo "ERROR: package.json not found."
  echo "Run this inside ~/chessapp"
  exit 1
fi

if [ ! -f src/firebase-auth.js ]; then
  echo "ERROR: src/firebase-auth.js not found."
  echo "Run setup-firebase.sh first."
  exit 1
fi

mkdir -p "$BACKUP"

echo "[1/6] Backing up existing source..."

cp -a src "$BACKUP/src"

if [ -f .env.local ]; then
  cp .env.local "$BACKUP/.env.local"
fi

echo "[2/6] Checking existing project structure..."

find src -maxdepth 4 -type f \
  \( -name '*.jsx' -o -name '*.tsx' -o -name '*.js' -o -name '*.ts' \) \
  | sort > "$BACKUP/source-files.txt"

echo "Existing source files:"
cat "$BACKUP/source-files.txt"

echo
echo "[3/6] Creating shared login controller..."

cat > src/chessly-auth-controller.js <<'EOF'
import {
  auth,
  initializeFirebaseAuth,
  sendEmailSignInLink,
  completeEmailSignIn,
  isEmailSignInLink,
  logoutFirebase,
  observeFirebaseUser,
  getFirebaseIdToken
} from "./firebase-auth.js";

export async function initializeChesslyLogin() {
  await initializeFirebaseAuth();
}

export async function requestChesslyLogin(email) {
  return sendEmailSignInLink(email);
}

export async function completeChesslyLogin(email) {
  return completeEmailSignIn(email);
}

export function chesslyHasSignInLink() {
  return isEmailSignInLink();
}

export function watchChesslyUser(callback) {
  return observeFirebaseUser(callback);
}

export async function getChesslyToken() {
  return getFirebaseIdToken();
}

export async function logoutChessly() {
  await logoutFirebase();
}

export { auth };
EOF

echo "[4/6] Creating email completion page..."

cat > src/ChesslyFinishSignUp.jsx <<'EOF'
import React, { useEffect, useState } from "react";

import {
  initializeChesslyLogin,
  completeChesslyLogin,
  chesslyHasSignInLink
} from "./chessly-auth-controller.js";

export default function ChesslyFinishSignUp() {
  const [email, setEmail] = useState(
    () => localStorage.getItem("chessly_email_for_signin") || ""
  );

  const [status, setStatus] = useState("Checking sign-in link...");
  const [needsEmail, setNeedsEmail] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;

    async function check() {
      try {
        await initializeChesslyLogin();

        if (!chesslyHasSignInLink()) {
          if (active) {
            setStatus("This sign-in link is invalid or expired.");
          }
          return;
        }

        const savedEmail =
          localStorage.getItem("chessly_email_for_signin");

        if (!savedEmail) {
          if (active) {
            setNeedsEmail(true);
            setStatus("Enter the email address that received the link.");
          }
          return;
        }

        const result = await completeChesslyLogin(savedEmail);

        if (active) {
          setStatus("Signed in successfully!");
          window.location.replace("/");
        }
      } catch (error) {
        if (active) setStatus(error.message);
      }
    }

    check();

    return () => {
      active = false;
    };
  }, []);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);

    try {
      await initializeChesslyLogin();
      await completeChesslyLogin(email);
      setStatus("Signed in successfully!");
      window.location.replace("/");
    } catch (error) {
      setStatus(error.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main style={{
      minHeight: "100vh",
      display: "grid",
      placeItems: "center",
      padding: 24,
      background: "#101014",
      color: "white",
      fontFamily: "system-ui"
    }}>
      <section style={{
        width: "100%",
        maxWidth: 420,
        padding: 28,
        borderRadius: 20,
        background: "#1d1d25",
        boxSizing: "border-box"
      }}>
        <h1>Chessly</h1>
        <h2>Complete sign in</h2>
        <p>{status}</p>

        {needsEmail && (
          <form onSubmit={submit}>
            <input
              type="email"
              required
              value={email}
              onChange={event => setEmail(event.target.value)}
              placeholder="Your email address"
              style={{
                width: "100%",
                padding: 14,
                borderRadius: 10,
                boxSizing: "border-box",
                marginBottom: 12
              }}
            />

            <button
              type="submit"
              disabled={busy}
              style={{
                width: "100%",
                padding: 14,
                borderRadius: 10,
                cursor: "pointer"
              }}
            >
              {busy ? "Signing in..." : "Confirm email and sign in"}
            </button>
          </form>
        )}
      </section>
    </main>
  );
}
EOF

echo "[5/6] Creating integration instructions..."

cat > "$BACKUP/INTEGRATION.txt" <<'EOF'
CHESSLY FIREBASE AUTH INTEGRATION

Created:
- src/chessly-auth-controller.js
- src/ChesslyFinishSignUp.jsx

IMPORTANT:
Existing login screens have NOT been automatically rewritten.
Their source must be inspected before replacing their authentication logic.

For each existing email login screen:

import {
  requestChesslyLogin
} from "./chessly-auth-controller.js";

await requestChesslyLogin(email);

Show a message telling the user to check their email.

For completion routing:

import ChesslyFinishSignUp from "./ChesslyFinishSignUp.jsx";

Render this component at /finishSignUp.

Preserve:
- Existing Supabase client
- Supabase database queries
- Multiplayer code
- Elo calculations
- Guest login
- Game history
- Existing profile components

After Firebase login, use getChesslyToken() to obtain the
Firebase ID token for Supabase third-party authentication.

Do not disable Supabase RLS.
Do not replace Supabase authentication until the
Firebase third-party provider integration is configured.
EOF

echo "[6/6] Checking for a build script..."

if node -e "process.exit(require('./package.json').scripts?.build ? 0 : 1)"; then
  npm run build || {
    echo
    echo "Build failed. Your original source backup is:"
    echo "$BACKUP"
    exit 1
  }
else
  echo "No build script found. Skipping build."
fi

echo
echo "========================================"
echo " PREPARATION COMPLETE"
echo "========================================"
echo
echo "New files:"
echo "src/chessly-auth-controller.js"
echo "src/ChesslyFinishSignUp.jsx"
echo
echo "Backup:"
echo "$BACKUP"
echo
echo "Existing login screens still need their"
echo "specific components connected."

