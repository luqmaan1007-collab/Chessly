import type { Auth, User } from "firebase/auth";

export const auth: Auth;
export const EMAIL_STORAGE_KEY: string;
export function initializeFirebaseAuth(): Promise<void>;
export function sendEmailSignInLink(email: string): Promise<{ success: true; message: string }>;
export function isEmailSignInLink(linkUrl?: string): boolean;
export function completeEmailSignIn(
  email: string,
  linkUrl?: string,
): Promise<
  | { needsEmail: true; message: string }
  | { success: true; uid: string; email: string | null; user: User; isNewUser: boolean; idToken: string }
>;
export function getFirebaseIdToken(): Promise<string | null>;
export function observeFirebaseUser(callback: (user: User | null) => void): () => void;
export function logoutFirebase(): Promise<void>;
