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
