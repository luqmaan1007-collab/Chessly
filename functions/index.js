const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { initializeApp } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");

initializeApp();
const auth = getAuth();
const db = getFirestore();
const OWNER_EMAIL = "luqmaan1007@hotmail.com";

exports.ensureChesslyOwner = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in first.");
  const email = String(request.auth.token.email || "").toLowerCase();
  if (email !== OWNER_EMAIL || request.auth.token.email_verified !== true) {
    throw new HttpsError("permission-denied", "This account is not the verified Chessly owner.");
  }
  const account = await auth.getUser(request.auth.uid);
  await auth.setCustomUserClaims(account.uid, {
    ...(account.customClaims || {}),
    owner: true,
    admin: true,
    moderator: true,
  });
  await db.collection("profiles").doc(account.uid).set({
    is_owner: true,
    is_admin: true,
    updated_at: new Date().toISOString(),
  }, { merge: true });
  return { owner: true };
});

exports.manageChesslyUser = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in first.");
  const actor = request.auth.token;
  const isOwner = actor.owner === true || actor.role === "owner";
  const isAdmin = isOwner || actor.admin === true || actor.moderator === true || actor.role === "admin";
  if (!isAdmin) throw new HttpsError("permission-denied", "Administrator access required.");

  const uid = typeof request.data?.uid === "string" ? request.data.uid : "";
  const action = request.data?.action;
  if (!uid || uid === request.auth.uid) throw new HttpsError("invalid-argument", "Choose another valid player.");
  if (!["promote", "demote", "ban", "unban"].includes(action)) {
    throw new HttpsError("invalid-argument", "Unknown moderation action.");
  }
  if ((action === "promote" || action === "demote") && !isOwner) {
    throw new HttpsError("permission-denied", "Only the owner can grant or remove administrator roles.");
  }

  const target = await auth.getUser(uid);
  const targetClaims = target.customClaims || {};
  const targetIsOwner = targetClaims.owner === true || targetClaims.role === "owner";
  const targetIsAdmin = targetIsOwner || targetClaims.admin === true || targetClaims.moderator === true;
  if (targetIsOwner) throw new HttpsError("failed-precondition", "The owner account cannot be modified.");
  if (targetIsAdmin && !isOwner) throw new HttpsError("permission-denied", "Only the owner can moderate another administrator.");

  const nextClaims = { ...targetClaims };
  if (action === "promote") {
    nextClaims.admin = true;
    nextClaims.moderator = true;
  } else if (action === "demote") {
    delete nextClaims.admin;
    delete nextClaims.moderator;
    delete nextClaims.role;
  } else if (action === "ban") {
    nextClaims.banned = true;
    await db.collection("banned_users").doc(uid).set({
      uid,
      bannedBy: request.auth.uid,
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
  } else if (action === "unban") {
    delete nextClaims.banned;
    await db.collection("banned_users").doc(uid).delete();
  }

  await auth.setCustomUserClaims(uid, nextClaims);
  if (action === "ban") {
    await auth.updateUser(uid, { disabled: true });
    await auth.revokeRefreshTokens(uid);
  } else if (action === "unban") {
    await auth.updateUser(uid, { disabled: false });
  }
  const profileUpdate = {
    is_admin: nextClaims.admin === true || nextClaims.moderator === true,
    is_owner: false,
    updated_at: new Date().toISOString(),
  };
  if (action === "ban" || action === "unban") profileUpdate.banned = action === "ban";
  await db.collection("profiles").doc(uid).set(profileUpdate, { merge: true });
  return { success: true };
});
