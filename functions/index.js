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


async function deleteFirestoreDocumentTree(documentRef) {
  // Firestore document deletion does not cascade. Walk every child collection
  // explicitly so player records and any future nested data are removed too.
  const childCollections = await documentRef.listCollections();
  for (const childCollection of childCollections) {
    while (true) {
      const children = await childCollection.limit(100).get();
      if (children.empty) break;
      for (const child of children.docs) {
        await deleteFirestoreDocumentTree(child.ref);
      }
    }
  }
  await documentRef.delete();
}

exports.deleteChesslyTournament = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in first.");
  const tournamentId = typeof request.data?.tournamentId === "string" ? request.data.tournamentId.trim() : "";
  if (!tournamentId) throw new HttpsError("invalid-argument", "Tournament ID is required.");

  const tournamentRef = db.collection("tournaments").doc(tournamentId);
  try {
    const [snap, profileSnap] = await Promise.all([
      tournamentRef.get(),
      db.collection("profiles").doc(request.auth.uid).get(),
    ]);
    if (!snap.exists) throw new HttpsError("not-found", "Tournament not found.");

    const tournament = snap.data() || {};
    const claims = request.auth.token || {};
    const verifiedOwnerEmail =
      String(claims.email || "").toLowerCase() === OWNER_EMAIL &&
      claims.email_verified === true;
    const profile = profileSnap.exists ? profileSnap.data() : {};
    const isOwner = verifiedOwnerEmail || claims.owner === true || claims.role === "owner";
    const isAdmin = isOwner || claims.admin === true || claims.moderator === true ||
      claims.role === "admin" || claims.role === "moderator" || profile.is_admin === true;
    const isHost = tournament.hostId === request.auth.uid;
    if (!isHost && !isAdmin) {
      throw new HttpsError("permission-denied", "Only the host, a Chessly administrator, or the verified owner can delete this tournament.");
    }

    // Delete every linked match, including matches created with the tournament-
    // prefixed document ID even if an older record lacks tournament_id.
    const gameRefs = new Map();
    const linkedGames = await db.collection("multiplayer_games")
      .where("tournament_id", "==", tournamentId)
      .get();
    for (const game of linkedGames.docs) gameRefs.set(game.ref.path, game.ref);

    const rounds = Array.isArray(tournament.rounds) ? tournament.rounds : [];
    for (const round of rounds) {
      if (!Array.isArray(round)) continue;
      for (const match of round) {
        if (typeof match?.gameId === "string" && match.gameId) {
          const gameRef = db.collection("multiplayer_games").doc(match.gameId);
          gameRefs.set(gameRef.path, gameRef);
        }
        if (typeof match?.id === "string" && match.id) {
          const gameRef = db.collection("multiplayer_games").doc("tournament-" + match.id);
          gameRefs.set(gameRef.path, gameRef);
        }
      }
    }

    for (const gameRef of gameRefs.values()) {
      await deleteFirestoreDocumentTree(gameRef);
    }
    await deleteFirestoreDocumentTree(tournamentRef);
    return { success: true, deletedMatches: gameRefs.size };
  } catch (error) {
    if (error instanceof HttpsError) throw error;
    console.error("deleteChesslyTournament failed", {
      tournamentId,
      uid: request.auth.uid,
      code: error && error.code,
      message: error && error.message,
      stack: error && error.stack,
    });
    const detail = error && error.message ? String(error.message).slice(0, 220) : "unknown Firestore error";
    throw new HttpsError("internal", `Tournament deletion failed: ${detail}`);
  }
});

exports.recordTournamentMatchResult = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in first.");
  const gameId = typeof request.data?.gameId === "string" ? request.data.gameId : "";
  if (!gameId) throw new HttpsError("invalid-argument", "Match ID is required.");
  const gameRef = db.collection("multiplayer_games").doc(gameId);
  const gameSnap = await gameRef.get();
  if (!gameSnap.exists) throw new HttpsError("not-found", "Match not found.");
  const game = gameSnap.data();
  const uid = request.auth.uid;
  if (uid !== game.white_player_id && uid !== game.black_player_id) {
    throw new HttpsError("permission-denied", "Only players in this match can submit its result.");
  }
  const tournamentId = game.tournament_id;
  const tournamentMatchId = game.tournament_match_id;
  if (!tournamentId || !tournamentMatchId) return { success: true, skipped: true };
  if (game.status !== "finished") throw new HttpsError("failed-precondition", "The match is not finished yet.");
  if (game.winner !== "white" && game.winner !== "black") {
    throw new HttpsError("failed-precondition", "A drawn tournament match must be replayed or resolved by its host.");
  }

  const tournamentRef = db.collection("tournaments").doc(tournamentId);
  const whiteUid = game.white_player_id;
  const blackUid = game.black_player_id;
  const winnerUid = game.winner === "white" ? whiteUid : blackUid;
  const loserUid = game.winner === "white" ? blackUid : whiteUid;
  const winnerRef = tournamentRef.collection("players").doc(winnerUid);
  const loserRef = tournamentRef.collection("players").doc(loserUid);

  await db.runTransaction(async (tx) => {
    const [tournamentSnap, winnerSnap, loserSnap] = await Promise.all([
      tx.get(tournamentRef), tx.get(winnerRef), tx.get(loserRef),
    ]);
    if (!tournamentSnap.exists) throw new HttpsError("not-found", "Tournament not found.");
    const tournament = tournamentSnap.data();
    if (tournament.status !== "active") throw new HttpsError("failed-precondition", "Tournament is not active.");
    const rounds = Array.isArray(tournament.rounds) ? tournament.rounds.map(round => [...round]) : [];
    const roundIndex = Number(tournament.currentRound || 1) - 1;
    const round = rounds[roundIndex];
    if (!round) throw new HttpsError("failed-precondition", "Current tournament round is missing.");
    const matchIndex = round.findIndex(match => match.id === tournamentMatchId);
    if (matchIndex < 0) throw new HttpsError("not-found", "Tournament pairing not found.");
    const match = round[matchIndex];
    if (match.status === "completed") return;
    if (![match.playerA, match.playerB].includes(whiteUid) || ![match.playerA, match.playerB].includes(blackUid)) {
      throw new HttpsError("permission-denied", "This match does not belong to that tournament pairing.");
    }

    round[matchIndex] = { ...match, winnerId: winnerUid, status: "completed", gameId };
    const roundFinished = round.every(item => item.status === "completed");
    let championSnap = null;
    let advancing = [];
    let roster = new Map();
    if (roundFinished) {
      advancing = round.map(item => item.winnerId).filter(Boolean);
      if (advancing.length === 1) {
        championSnap = await tx.get(tournamentRef.collection("players").doc(advancing[0]));
      } else {
        const rosterSnaps = await Promise.all(advancing.map(id => tx.get(tournamentRef.collection("players").doc(id))));
        roster = new Map(rosterSnaps.map(s => [s.id, s.exists ? s.data() : {}]));
      }
    }

    const winnerData = winnerSnap.exists ? winnerSnap.data() : {};
    const loserData = loserSnap.exists ? loserSnap.data() : {};
    tx.set(winnerRef, { wins: Number(winnerData.wins || 0) + 1, status: "active" }, { merge: true });
    tx.set(loserRef, { losses: Number(loserData.losses || 0) + 1, status: "eliminated" }, { merge: true });

    if (roundFinished && advancing.length === 1) {
      const championId = advancing[0];
      tx.update(tournamentRef, {
        rounds, status: "finished", championId,
        championName: championSnap && championSnap.exists ? championSnap.data().name : "Champion",
      });
      tx.set(tournamentRef.collection("players").doc(championId), { status: "winner" }, { merge: true });
    } else if (roundFinished) {
      const next = [];
      for (let i = 0; i < advancing.length; i += 2) {
        const aId = advancing[i];
        const bId = advancing[i + 1] || null;
        const a = roster.get(aId) || {};
        const b = bId ? roster.get(bId) || {} : null;
        next.push({
          id: require("crypto").randomUUID(),
          playerA: aId,
          playerAName: a.name || "Player",
          playerB: bId,
          playerBName: b ? b.name || "Player" : "BYE",
          winnerId: bId ? null : aId,
          status: bId ? "pending" : "completed",
        });
      }
      rounds.push(next);
      tx.update(tournamentRef, { rounds, currentRound: Number(tournament.currentRound || 1) + 1 });
    } else {
      tx.update(tournamentRef, { rounds });
    }
  });
  return { success: true };
});
