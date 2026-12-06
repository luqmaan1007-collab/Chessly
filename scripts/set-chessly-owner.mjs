import { applicationDefault, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

const email = (process.env.CHESSLY_OWNER_EMAIL || "").trim().toLowerCase();
if (!email || email !== "luqmaan1007@hotmail.com") {
  throw new Error("Set CHESSLY_OWNER_EMAIL=luqmaan1007@hotmail.com to run this one-time owner setup.");
}
if (!process.env.GOOGLE_APPLICATION_CREDENTIALS) {
  throw new Error("Set GOOGLE_APPLICATION_CREDENTIALS to a service-account JSON file kept outside this repository.");
}

initializeApp({ credential: applicationDefault(), projectId: "chey-c2f06" });
const auth = getAuth();
const user = await auth.getUserByEmail(email);
const existing = user.customClaims || {};
await auth.setCustomUserClaims(user.uid, { ...existing, admin: true, moderator: true, chesslyOwner: true });
console.log("Chessly owner role assigned to:", user.email);
console.log("The owner must refresh their Firebase ID token by signing out and back in.");
