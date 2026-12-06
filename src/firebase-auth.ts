import { initializeApp, getApps } from "firebase/app";
import type { Auth, User } from "firebase/auth";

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

let authInstance: Auth | null = null;

function getClientAuth(): Auth {
  if (typeof window === "undefined") {
    throw new Error("Firebase Authentication is only available in the browser.");
  }
  if (!authInstance) {
    const app = getApps().length ? getApps()[0]! : initializeApp(firebaseConfig);
    authInstance = getAuth(app);
  }
  return authInstance;
}

export const EMAIL_STORAGE_KEY = "chessly_email_for_signin";

export async function initializeFirebaseAuth() {
  await setPersistence(getClientAuth(), browserLocalPersistence);
}

export async function sendEmailSignInLink(email: string) {
  const normalizedEmail = email.trim().toLowerCase();

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    throw new Error("Enter a valid email address.");
  }

  const actionCodeSettings = {
    url: `${window.location.origin}/finishSignUp`,
    handleCodeInApp: true
  };

  await sendSignInLinkToEmail(
    getClientAuth(),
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
    getClientAuth(),
    window.location.href
  );
}

export async function completeEmailSignIn(email?: string) {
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
    getClientAuth(),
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
    idToken: await result.user.getIdToken()
  };
}

export async function getFirebaseIdToken(): Promise<string | null> {
  const currentUser = getClientAuth().currentUser;
  if (!currentUser) return null;
  return currentUser.getIdToken();
}

export function observeFirebaseUser(callback: (user: User | null) => void) {
  return onAuthStateChanged(getClientAuth(), callback);
}

export async function logoutFirebase() {
  await signOut(getClientAuth());
}
