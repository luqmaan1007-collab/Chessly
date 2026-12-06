import {
  initializeFirebaseAuth,
  sendEmailSignInLink,
  completeEmailSignIn,
  isEmailSignInLink,
  logoutFirebase,
  observeFirebaseUser,
  getFirebaseIdToken
} from "./firebase-auth.ts";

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

