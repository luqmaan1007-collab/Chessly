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
