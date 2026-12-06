import { getApps, initializeApp } from "firebase/app";
import type { Auth, User } from "firebase/auth";
import { Capacitor } from "@capacitor/core";
import { SocialLogin } from "@capgo/capacitor-social-login";
import {
  browserLocalPersistence,
  GoogleAuthProvider,
  getAuth,
  isSignInWithEmailLink,
  onAuthStateChanged,
  sendSignInLinkToEmail,
  setPersistence,
  signInWithEmailLink,
  signInWithCredential,
  signInWithPopup,
  signOut,
} from "firebase/auth";

const projectId = import.meta.env["VITE_FIREBASE_PROJECT_ID"] || "chey-c2f06";
const firebaseConfig = {
  apiKey: import.meta.env["VITE_FIREBASE_API_KEY"],
  authDomain: import.meta.env["VITE_FIREBASE_AUTH_DOMAIN"] || `${projectId}.firebaseapp.com`,
  databaseURL: import.meta.env["VITE_FIREBASE_DATABASE_URL"],
  projectId,
  storageBucket: import.meta.env["VITE_FIREBASE_STORAGE_BUCKET"],
  messagingSenderId: import.meta.env["VITE_FIREBASE_MESSAGING_SENDER_ID"],
  appId: import.meta.env["VITE_FIREBASE_APP_ID"],
};

let authInstance: Auth | null = null;
let socialLoginInitialization: Promise<void> | null = null;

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

export async function signInWithGoogleFirebase(): Promise<void> {
  const auth = getClientAuth();
  await setPersistence(auth, browserLocalPersistence);

  if (Capacitor.isNativePlatform()) {
    if (!socialLoginInitialization) {
      socialLoginInitialization = SocialLogin.initialize({
        google: {
          webClientId: import.meta.env["VITE_GOOGLE_WEB_CLIENT_ID"] || "955664702668-nnelbppva8sbfmre9i3e3u0e3hn8lkat.apps.googleusercontent.com",
          mode: "online",
        },
      }).then(() => undefined);
    }
    await socialLoginInitialization;
    const response = await SocialLogin.login({ provider: "google", options: {} });
    const googleResult = response.result as { responseType?: string; idToken?: string };
    if (googleResult.responseType !== "online" || !googleResult.idToken) {
      throw new Error("Google did not return an ID token. Verify the Android package name and signing SHA-1 in Google Cloud Console.");
    }
    const credential = GoogleAuthProvider.credential(googleResult.idToken);
    await signInWithCredential(auth, credential);
    return;
  }

  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  await signInWithPopup(auth, provider);
}


export async function initializeFirebaseAuth(): Promise<void> {
  const auth = getClientAuth();
  await setPersistence(auth, browserLocalPersistence);
  // Do not let the app render the signed-out screen until Firebase has
  // restored the persisted user from native/web storage.
  await auth.authStateReady();
}

export async function sendEmailSignInLink(email: string): Promise<{ success: true; message: string }> {
  const normalizedEmail = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    throw new Error("Enter a valid email address.");
  }

  const configuredContinueUrl = import.meta.env["VITE_FIREBASE_CONTINUE_URL"]?.trim();
  const fallbackHost = firebaseConfig.authDomain || `${projectId}.firebaseapp.com`;
  let continueUrl = `https://${fallbackHost}/finishSignUp`;

  if (configuredContinueUrl) {
    try {
      const candidate = new URL(
        configuredContinueUrl.includes("://") ? configuredContinueUrl : `https://${configuredContinueUrl}`,
      );
      if (candidate.protocol !== "https:" || !candidate.hostname) {
        throw new Error("The Firebase continue URL must be a complete HTTPS URL with a hostname.");
      }
      continueUrl = candidate.toString();
    } catch {
      throw new Error("VITE_FIREBASE_CONTINUE_URL must be a full HTTPS URL, for example https://chey-c2f06.firebaseapp.com/finishSignUp. Add its hostname to Firebase Authentication → Settings → Authorized domains.");
    }
  }

  await sendSignInLinkToEmail(getClientAuth(), normalizedEmail, {
    url: continueUrl,
    handleCodeInApp: true,
    android: {
      packageName: "com.chessly.app",
      installApp: false,
      minimumVersion: "1",
    },
  });

  localStorage.setItem(EMAIL_STORAGE_KEY, normalizedEmail);
  return { success: true, message: "Sign-in link sent. Check your email." };
}

export function isEmailSignInLink(linkUrl = window.location.href): boolean {
  return isSignInWithEmailLink(getClientAuth(), linkUrl);
}

export async function completeEmailSignIn(email?: string, linkUrl = window.location.href) {
  if (!isEmailSignInLink(linkUrl)) {
    throw new Error("This is not a valid sign-in link.");
  }

  const normalizedEmail = (email || localStorage.getItem(EMAIL_STORAGE_KEY) || "").trim().toLowerCase();
  if (!normalizedEmail) {
    return { needsEmail: true as const, message: "Enter the email address that received the link." };
  }

  const result = await signInWithEmailLink(getClientAuth(), normalizedEmail, linkUrl);
  localStorage.removeItem(EMAIL_STORAGE_KEY);

  if (linkUrl === window.location.href) {
    window.history.replaceState({}, document.title, window.location.pathname);
  }

  return {
    success: true as const,
    uid: result.user.uid,
    email: result.user.email,
    user: result.user as User,
    idToken: await result.user.getIdToken(),
  };
}

export async function getFirebaseIdToken(): Promise<string | null> {
  const currentUser = getClientAuth().currentUser;
  if (!currentUser) return null;
  return currentUser.getIdToken();
}

export function observeFirebaseUser(callback: (user: User | null) => void): () => void {
  return onAuthStateChanged(getClientAuth(), callback);
}

export async function logoutFirebase(): Promise<void> {
  await signOut(getClientAuth());
}
