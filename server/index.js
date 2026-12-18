import http from "node:http";
import crypto from "node:crypto";
import express from "express";
import cors from "cors";
import { Server as SocketServer } from "socket.io";
import { Chess } from "chess.js";
import { initializeApp, cert, getApps } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { FieldValue, getFirestore } from "firebase-admin/firestore";

const PORT = Number(process.env.PORT || 8080);
const SERVER_STARTED_AT = new Date().toISOString();
const ORIGINS = (process.env.CLIENT_ORIGIN || "").split(",").map(x => x.trim()).filter(Boolean);
const SERVICE_ACCOUNT = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;

if (!getApps().length) {
  if (SERVICE_ACCOUNT) initializeApp({ credential: cert(JSON.parse(SERVICE_ACCOUNT)) });
  else initializeApp();
}
const auth = getAuth();
const db = getFirestore();
const app = express();
const server = http.createServer(app);
const io = new SocketServer(server, {
  cors: { origin: ORIGINS.length ? ORIGINS : false, credentials: true },
  transports: ["websocket", "polling"],
  pingInterval: 25000,
  pingTimeout: 20000,
});

app.use(cors({ origin: ORIGINS.length ? ORIGINS : false, credentials: true }));
app.use(express.json({ limit: "256kb" }));
app.disable("x-powered-by");

function fail(res, status, message) {
  return res.status(status).json({ error: message });
}
async function verifyToken(token) {
  if (!token) throw new Error("Missing Firebase ID token.");
  return auth.verifyIdToken(token, true);
}
async function requireAuth(req, res, next) {
  try {
    const header = req.headers.authorization || "";
    req.user = await verifyToken(header.startsWith("Bearer ") ? header.slice(7) : "");
    return next();
  } catch {
    return fail(res, 401, "A valid Firebase sign-in is required.");
  }
}
function safeText(value, max = 40) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}
function elo(rating, opponent, score) {
  return Math.round(rating + 32 * (score - 1 / (1 + 10 ** ((opponent - rating) / 400))));
}
function playerRoom(id) { return `player:${id}`; }
function ratingMode(value) {
  const mode = safeText(value || "rapid", 20).toLowerCase();
  return ["bullet", "blitz", "rapid"].includes(mode) ? mode : "rapid";
}

app.get("/health", (_req, res) => res.json({
  ok: true, service: "chessly-backend", websocket: true, started_at: SERVER_STARTED_AT, timestamp: new Date().toISOString()
}));
app.get("/api/health", (_req, res) => res.json({ ok: true }));


// Authenticated custom rooms. The room document and waiting game are created atomically.
const ROOM_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
app.post("/api/rooms", requireAuth, async (req, res) => {
  try {
    const uid = req.user.uid;
    const mode = ratingMode(req.body?.mode);
    const timeControl = safeText(req.body?.timeControl || "10+0", 12);
    if (!/^\d{1,2}\+\d{1,2}$/.test(timeControl)) return fail(res, 400, "Invalid time control.");
    const profileSnap = await db.collection("profiles").doc(uid).get();
    const hostName = safeText(profileSnap.data()?.name || req.user.name || req.user.email || "Player", 32);
    for (let attempt = 0; attempt < 12; attempt++) {
      const code = Array.from({ length: 6 }, () => ROOM_ALPHABET[crypto.randomInt(ROOM_ALPHABET.length)]).join("");
      const roomRef = db.collection("custom_rooms").doc(code);
      const gameRef = db.collection("multiplayer_games").doc();
      const created = await db.runTransaction(async tx => {
        const existing = await tx.get(roomRef);
        if (existing.exists) return false;
        tx.create(roomRef, {
          code, hostUid: uid, hostName, guestUid: null, gameId: gameRef.id,
          status: "waiting", mode, timeControl, createdAt: FieldValue.serverTimestamp()
        });
        tx.create(gameRef, {
          white_player_id: uid, black_player_id: null, status: "waiting",
          mode, time_control: timeControl, room_code: code,
          fen: new Chess().fen(), moves: [], turn: "w",
          created_at: FieldValue.serverTimestamp(), rating_applied: false
        });
        return true;
      });
      if (created) return res.status(201).json({ success: true, code, gameId: gameRef.id, status: "waiting", colour: "white", mode, timeControl });
    }
    return fail(res, 503, "Could not generate a unique room code. Try again.");
  } catch (error) {
    console.error("custom room create:", error);
    return fail(res, 500, "Could not create custom room.");
  }
});

app.post("/api/rooms/:code/join", requireAuth, async (req, res) => {
  try {
    const code = safeText(req.params.code, 8).toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(code)) return fail(res, 400, "Enter a valid six-character room code.");
    const uid = req.user.uid;
    const roomRef = db.collection("custom_rooms").doc(code);
    let joined;
    try {
      joined = await db.runTransaction(async tx => {
        const roomSnap = await tx.get(roomRef);
        if (!roomSnap.exists) throw new Error("ROOM_NOT_FOUND");
        const room = roomSnap.data();
        if (room.hostUid === uid) throw new Error("CANNOT_JOIN_OWN_ROOM");
        if (room.status !== "waiting" || room.guestUid) throw new Error("ROOM_NOT_AVAILABLE");
        const gameRef = db.collection("multiplayer_games").doc(room.gameId);
        const gameSnap = await tx.get(gameRef);
        if (!gameSnap.exists || gameSnap.data()?.status !== "waiting") throw new Error("ROOM_NOT_AVAILABLE");
        const hostIsWhite = crypto.randomInt(0, 2) === 0;
        const whiteUid = hostIsWhite ? room.hostUid : uid;
        const blackUid = hostIsWhite ? uid : room.hostUid;
        tx.update(roomRef, {
          guestUid: uid, whiteUid, blackUid, status: "active",
          joinedAt: FieldValue.serverTimestamp()
        });
        tx.update(gameRef, {
          white_player_id: whiteUid, black_player_id: blackUid,
          status: "active", turn: "w", started_at: FieldValue.serverTimestamp()
        });
        return {
          success: true, code, gameId: room.gameId, status: "active",
          colour: whiteUid === uid ? "white" : "black", mode: room.mode || "rapid",
          opponentUid: room.hostUid
        };
      });
    } catch (error) {
      const status = error.message === "ROOM_NOT_FOUND" ? 404 :
        error.message === "CANNOT_JOIN_OWN_ROOM" ? 403 : 409;
      return fail(res, status, error.message);
    }
    io.to(`game:${joined.gameId}`).emit("room:joined", {
      gameId: joined.gameId, code, status: "active"
    });
    delete joined.opponentUid;
    return res.json(joined);
  } catch (error) {
    console.error("custom room join:", error);
    return fail(res, 500, "Could not join custom room.");
  }
});

// Queue is server-owned: clients cannot choose their opponent or colour.
app.post("/api/matchmaking/join", requireAuth, async (req, res) => {
  try {
    const uid = req.user.uid;
    const mode = safeText(req.body?.mode || "rapid", 20);
    const timeControl = safeText(req.body?.timeControl || "10+0", 12);
    const queueRef = db.collection("matchmaking_queue").doc(uid);
    const gameRef = db.collection("multiplayer_games").doc();
    const profileSnap = await db.collection("profiles").doc(uid).get();
    const profile = profileSnap.data() || {};
    const rating = Number(profile.ratings?.[ratingMode(mode)]?.rating || profile.rating || 1200);

    const result = await db.runTransaction(async tx => {
      const existing = await tx.get(queueRef);
      if (existing.exists && existing.data()?.status === "waiting") {
        return { waiting: true, queueId: uid };
      }
      const candidates = await tx.get(
        db.collection("matchmaking_queue")
          .where("status", "==", "waiting")
          .where("mode", "==", mode)
          .where("timeControl", "==", timeControl)
          .limit(20)
      );
      const opponent = candidates.docs.find(d => d.id !== uid && d.data().uid !== uid);
      if (!opponent) {
        tx.set(queueRef, {
          uid, status: "waiting", mode, timeControl, rating,
          name: safeText(profile.name || req.user.name || "Player", 32),
          createdAt: FieldValue.serverTimestamp()
        });
        return { waiting: true, queueId: uid };
      }
      const opponentData = opponent.data();
      const hostIsWhite = crypto.randomInt(0, 2) === 0;
      const whiteId = hostIsWhite ? uid : opponentData.uid;
      const blackId = hostIsWhite ? opponentData.uid : uid;
      tx.update(opponent.ref, { status: "matched", gameId: gameRef.id });
      tx.set(queueRef, { uid, status: "matched", gameId: gameRef.id, mode, timeControl });
      tx.create(gameRef, {
        white_player_id: whiteId,
        black_player_id: blackId,
        status: "active",
        mode, time_control: timeControl,
        fen: new Chess().fen(), moves: [], turn: "w",
        created_at: FieldValue.serverTimestamp(),
        rating_applied: false
      });
      return {
        waiting: false, gameId: gameRef.id,
        opponentUid: opponentData.uid,
        colour: whiteId === uid ? "white" : "black"
      };
    });
    if (!result.waiting && result.opponentUid) {
      io.to(playerRoom(result.opponentUid)).emit("matchmaking:matched", {
        gameId: result.gameId,
        colour: result.colour === "white" ? "black" : "white"
      });
      delete result.opponentUid;
    }
    return res.status(200).json(result);
  } catch (error) {
    console.error("matchmaking join:", error);
    return fail(res, 500, "Could not join matchmaking.");
  }
});

app.post("/api/matchmaking/cancel", requireAuth, async (req, res) => {
  const ref = db.collection("matchmaking_queue").doc(req.user.uid);
  await db.runTransaction(async tx => {
    const snap = await tx.get(ref);
    if (snap.exists && snap.data()?.status === "waiting") tx.delete(ref);
  });
  res.json({ success: true });
});

app.get("/api/games/:gameId", requireAuth, async (req, res) => {
  const snap = await db.collection("multiplayer_games").doc(req.params.gameId).get();
  if (!snap.exists) return fail(res, 404, "Game not found.");
  const game = snap.data();
  if (![game.white_player_id, game.black_player_id].includes(req.user.uid)) {
    return fail(res, 403, "You are not a player in this game.");
  }
  const [whiteProfile, blackProfile] = await Promise.all([
    db.collection("profiles").doc(game.white_player_id).get(),
    db.collection("profiles").doc(game.black_player_id).get()
  ]);
  const safeProfile = snap => ({
    name: safeText(snap.data()?.name || "Player", 32),
    rating: Number(snap.data()?.rating || 1200)
  });
  return res.json({
    id: snap.id, ...game,
    whitePlayer: safeProfile(whiteProfile),
    blackPlayer: safeProfile(blackProfile)
  });
});

async function applyGameMove(uid, gameId, moveInput) {
  const ref = db.collection("multiplayer_games").doc(gameId);
  return db.runTransaction(async tx => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new Error("GAME_NOT_FOUND");
    const game = snap.data();
    if (game.status !== "active") throw new Error("GAME_NOT_ACTIVE");
    const side = game.white_player_id === uid ? "w" : game.black_player_id === uid ? "b" : null;
    if (!side) throw new Error("NOT_A_PLAYER");
    const chess = new Chess(game.fen || new Chess().fen());
    if (chess.turn() !== side) throw new Error("NOT_YOUR_TURN");
    const moveSpec = {
      from: safeText(moveInput?.from, 2),
      to: safeText(moveInput?.to, 2)
    };
    if (moveInput?.promotion) moveSpec.promotion = safeText(moveInput.promotion, 1);
    const move = chess.move(moveSpec);
    if (!move) throw new Error("ILLEGAL_MOVE");
    const moves = [...(Array.isArray(game.moves) ? game.moves : []), {
      from: move.from, to: move.to, san: move.san, promotion: move.promotion || null,
      by: uid, at: Date.now()
    }];
    const finished = chess.isGameOver();
    let winner = null;
    if (chess.isCheckmate()) winner = side === "w" ? "white" : "black";
    const update = {
      fen: chess.fen(), moves, turn: chess.turn(),
      last_move_at: FieldValue.serverTimestamp()
    };
    if (finished) Object.assign(update, {
      status: "finished", winner, result: winner || "draw",
      finished_at: FieldValue.serverTimestamp()
    });
    tx.update(ref, update);
    return { gameId, fen: chess.fen(), move: moves[moves.length - 1], status: finished ? "finished" : "active", winner, turn: chess.turn() };
  });
}

async function settleTournamentGame(gameId) {
  const gameRef = db.collection("multiplayer_games").doc(gameId);
  await db.runTransaction(async tx => {
    const gameSnap = await tx.get(gameRef);
    if (!gameSnap.exists) return;
    const game = gameSnap.data();
    if (!game.tournament_id || !game.tournament_match_id || game.status !== "finished") return;
    if (game.winner !== "white" && game.winner !== "black") return;
    const tournamentRef = db.collection("tournaments").doc(game.tournament_id);
    const tournamentSnap = await tx.get(tournamentRef);
    if (!tournamentSnap.exists || tournamentSnap.data().status !== "active") return;
    const tournament = tournamentSnap.data();
    const rounds = Array.isArray(tournament.rounds) ? tournament.rounds.map(round => [...round]) : [];
    const roundIndex = Number(tournament.currentRound || 1) - 1;
    const round = rounds[roundIndex];
    if (!round) return;
    const matchIndex = round.findIndex(match => match.id === game.tournament_match_id);
    if (matchIndex < 0 || round[matchIndex].status === "completed") return;
    const match = round[matchIndex];
    const whiteUid = game.white_player_id;
    const blackUid = game.black_player_id;
    if (![match.playerA, match.playerB].includes(whiteUid) || ![match.playerA, match.playerB].includes(blackUid)) return;
    const winnerUid = game.winner === "white" ? whiteUid : blackUid;
    const loserUid = winnerUid === whiteUid ? blackUid : whiteUid;
    const winnerRef = tournamentRef.collection("players").doc(winnerUid);
    const loserRef = tournamentRef.collection("players").doc(loserUid);
    const [winnerSnap, loserSnap] = await Promise.all([tx.get(winnerRef), tx.get(loserRef)]);
    round[matchIndex] = { ...match, winnerId: winnerUid, status: "completed", gameId };
    const roundFinished = round.every(item => item.status === "completed");
    const advancing = roundFinished ? round.map(item => item.winnerId).filter(Boolean) : [];
    let roster = new Map();
    let championSnap = null;
    if (roundFinished && advancing.length === 1) {
      championSnap = await tx.get(tournamentRef.collection("players").doc(advancing[0]));
    } else if (roundFinished) {
      const rosterSnaps = await Promise.all(advancing.map(id => tx.get(tournamentRef.collection("players").doc(id))));
      roster = new Map(rosterSnaps.map(s => [s.id, s.exists ? s.data() : {}]));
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
        finishedAt: FieldValue.serverTimestamp()
      });
      tx.set(tournamentRef.collection("players").doc(championId), { status: "winner" }, { merge: true });
    } else if (roundFinished) {
      const next = [];
      for (let i = 0; i < advancing.length; i += 2) {
        const aId = advancing[i], bId = advancing[i + 1] || null;
        const a = roster.get(aId) || {}, b = bId ? roster.get(bId) || {} : null;
        const pairingId = crypto.randomUUID();
        const pairing = {
          id: pairingId, playerA: aId, playerAName: a.name || "Player",
          playerB: bId, playerBName: b ? b.name || "Player" : "BYE",
          winnerId: bId ? null : aId, status: bId ? "pending" : "completed"
        };
        if (bId) {
          const gameRefNext = db.collection("multiplayer_games").doc();
          const aIsWhite = crypto.randomInt(0, 2) === 0;
          tx.create(gameRefNext, {
            white_player_id: aIsWhite ? aId : bId,
            black_player_id: aIsWhite ? bId : aId,
            status: "active", mode: "tournament", time_control: "10+0",
            fen: new Chess().fen(), moves: [], turn: "w",
            tournament_id: tournamentRef.id, tournament_match_id: pairingId,
            created_at: FieldValue.serverTimestamp(), rating_applied: false
          });
          pairing.gameId = gameRefNext.id;
        }
        next.push(pairing);
      }
      rounds.push(next);
      tx.update(tournamentRef, { rounds, currentRound: Number(tournament.currentRound || 1) + 1 });
    } else {
      tx.update(tournamentRef, { rounds });
    }
  });
}

async function settleGame(gameId) {
  const ref = db.collection("multiplayer_games").doc(gameId);
  await db.runTransaction(async tx => {
    const snap = await tx.get(ref);
    if (!snap.exists) return;
    const game = snap.data();
    if (game.status !== "finished" || game.rating_applied) return;
    if (!game.white_player_id || !game.black_player_id) return;
    const whiteRef = db.collection("profiles").doc(game.white_player_id);
    const blackRef = db.collection("profiles").doc(game.black_player_id);
    const [whiteSnap, blackSnap] = await Promise.all([tx.get(whiteRef), tx.get(blackRef)]);
    const white = whiteSnap.data() || {}, black = blackSnap.data() || {};
    const mode = ratingMode(game.mode);
    const wr = Number(white.ratings?.[mode]?.rating || white.rating || 1200);
    const br = Number(black.ratings?.[mode]?.rating || black.rating || 1200);
    const score = game.winner === "white" ? 1 : game.winner === "black" ? 0 : 0.5;
    const wNext = elo(wr, br, score), bNext = elo(br, wr, 1 - score);
    const updateMode = (profile, next, won, lost, draw) => {
      const old = profile.ratings?.[mode] || {};
      return {
        rating: next,
        gamesPlayed: Number(old.gamesPlayed || 0) + 1,
        wins: Number(old.wins || 0) + (won ? 1 : 0),
        losses: Number(old.losses || 0) + (lost ? 1 : 0),
        draws: Number(old.draws || 0) + (draw ? 1 : 0)
      };
    };
    const whiteWon = game.winner === "white", blackWon = game.winner === "black";
    const draw = !game.winner || game.winner === "draw";
    tx.set(whiteRef, {
      rating: wNext, games_played: FieldValue.increment(1),
      ratings: { ...(white.ratings || {}), [mode]: updateMode(white, wNext, whiteWon, blackWon, draw) },
      updated_at: FieldValue.serverTimestamp()
    }, { merge: true });
    tx.set(blackRef, {
      rating: bNext, games_played: FieldValue.increment(1),
      ratings: { ...(black.ratings || {}), [mode]: updateMode(black, bNext, blackWon, whiteWon, draw) },
      updated_at: FieldValue.serverTimestamp()
    }, { merge: true });
    tx.update(ref, { rating_applied: true, rating_mode: mode });
  });
  await settleTournamentGame(gameId);
}

io.use(async (socket, next) => {
  try {
    socket.data.user = await verifyToken(socket.handshake.auth?.token);
    next();
  } catch {
    next(new Error("unauthorized"));
  }
});
io.on("connection", socket => {
  const uid = socket.data.user.uid;
  socket.join(playerRoom(uid));
  const presenceRef = db.collection("presence").doc(uid);
  presenceRef.set({
    online: true, connectionCount: FieldValue.increment(1),
    lastSeen: FieldValue.serverTimestamp()
  }, { merge: true }).catch(error => console.error("presence connect:", error));
  socket.on("disconnect", async () => {
    try {
      await db.runTransaction(async tx => {
        const snap = await tx.get(presenceRef);
        const count = Math.max(0, Number(snap.data()?.connectionCount || 1) - 1);
        tx.set(presenceRef, {
          online: count > 0, connectionCount: count,
          lastSeen: FieldValue.serverTimestamp()
        }, { merge: true });
      });
    } catch (error) { console.error("presence disconnect:", error); }
  });
  socket.on("room:join", async ({ gameId } = {}, ack = () => {}) => {
    try {
      const id = safeText(gameId, 100);
      if (!id) return ack({ ok: false, error: "Game ID is required." });
      const snap = await db.collection("multiplayer_games").doc(id).get();
      if (!snap.exists) return ack({ ok: false, error: "Room not found." });
      const game = snap.data();
      if (!["waiting", "active"].includes(game.status) ||
          ![game.white_player_id, game.black_player_id].includes(uid)) {
        return ack({ ok: false, error: "Room access denied." });
      }
      socket.join(`game:${snap.id}`);
      return ack({ ok: true, game: { id: snap.id, ...game }, roomCode: game.room_code || null });
    } catch {
      return ack({ ok: false, error: "Could not enter custom room." });
    }
  });
  socket.on("game:join", async ({ gameId } = {}, ack = () => {}) => {
    try {
      const snap = await db.collection("multiplayer_games").doc(safeText(gameId, 100)).get();
      if (!snap.exists || ![snap.data().white_player_id, snap.data().black_player_id].includes(uid)) {
        return ack({ ok: false, error: "Game not found or access denied." });
      }
      socket.join(`game:${snap.id}`);
      ack({ ok: true, game: { id: snap.id, ...snap.data() } });
    } catch { ack({ ok: false, error: "Could not join game room." }); }
  });
  socket.on("game:move", async (payload = {}, ack = () => {}) => {
    try {
      const result = await applyGameMove(uid, safeText(payload.gameId, 100), payload.move);
      if (result.status === "finished") await settleGame(result.gameId);
      io.to(`game:${result.gameId}`).emit("game:updated", result);
      ack({ ok: true, ...result });
    } catch (error) {
      ack({ ok: false, error: error.message || "Move rejected." });
    }
  });
  socket.on("game:resign", async ({ gameId } = {}, ack = () => {}) => {
    try {
      const ref = db.collection("multiplayer_games").doc(safeText(gameId, 100));
      const result = await db.runTransaction(async tx => {
        const snap = await tx.get(ref);
        if (!snap.exists) throw new Error("GAME_NOT_FOUND");
        const g = snap.data();
        if (g.status !== "active") throw new Error("GAME_NOT_ACTIVE");
        const winner = g.white_player_id === uid ? "black" : g.black_player_id === uid ? "white" : null;
        if (!winner) throw new Error("NOT_A_PLAYER");
        tx.update(ref, { status: "finished", winner, result: winner, termination: "resignation", finished_at: FieldValue.serverTimestamp() });
        return { gameId: ref.id, status: "finished", winner };
      });
      await settleGame(result.gameId);
      io.to(`game:${result.gameId}`).emit("game:updated", result);
      ack({ ok: true, ...result });
    } catch (error) { ack({ ok: false, error: error.message }); }
  });
});

// Tournament service: server creates pairings and validates membership/results.
app.get("/api/tournaments", requireAuth, async (_req, res) => {
  const snap = await db.collection("tournaments").orderBy("createdAt", "desc").limit(30).get();
  const tournaments = await Promise.all(snap.docs.map(async doc => {
    const players = await doc.ref.collection("players").get();
    return {
      id: doc.id, ...doc.data(),
      players: players.docs.map(player => ({ id: player.id, ...player.data() }))
    };
  }));
  res.json({ tournaments });
});

app.post("/api/tournaments", requireAuth, async (req, res) => {
  const name = safeText(req.body?.name, 70);
  const capacity = Math.min(128, Math.max(2, Number(req.body?.capacity || 16)));
  if (!name) return fail(res, 400, "Tournament name is required.");
  const ref = db.collection("tournaments").doc();
  await ref.set({
    name, hostId: req.user.uid, capacity, status: "registration",
    currentRound: 0, rounds: [], createdAt: FieldValue.serverTimestamp()
  });
  await ref.collection("players").doc(req.user.uid).set({
    uid: req.user.uid, name: safeText(req.user.name || req.user.email || "Host", 32),
    status: "registered", wins: 0, losses: 0, joinedAt: FieldValue.serverTimestamp()
  });
  res.status(201).json({ id: ref.id, name, status: "registration", capacity });
});
app.post("/api/tournaments/:id/join", requireAuth, async (req, res) => {
  try {
    const ref = db.collection("tournaments").doc(safeText(req.params.id, 100));
    await db.runTransaction(async tx => {
      const snap = await tx.get(ref);
      if (!snap.exists) throw new Error("NOT_FOUND");
      const t = snap.data();
      if (t.status !== "registration") throw new Error("REGISTRATION_CLOSED");
      const playersRef = ref.collection("players");
      const players = await tx.get(playersRef);
      if (players.size >= Number(t.capacity || 16)) throw new Error("FULL");
      const playerRef = playersRef.doc(req.user.uid);
      const existing = await tx.get(playerRef);
      if (!existing.exists) tx.set(playerRef, {
        uid: req.user.uid, name: safeText(req.user.name || req.user.email || "Player", 32),
        status: "registered", wins: 0, losses: 0, joinedAt: FieldValue.serverTimestamp()
      });
    });
    res.json({ success: true });
  } catch (e) { res.status(e.message === "NOT_FOUND" ? 404 : 409).json({ error: e.message }); }
});
app.post("/api/tournaments/:id/start", requireAuth, async (req, res) => {
  try {
    const ref = db.collection("tournaments").doc(safeText(req.params.id, 100));
    const rounds = await db.runTransaction(async tx => {
      const snap = await tx.get(ref);
      if (!snap.exists) throw new Error("NOT_FOUND");
      const t = snap.data();
      if (t.hostId !== req.user.uid) throw new Error("FORBIDDEN");
      if (t.status !== "registration") throw new Error("ALREADY_STARTED");
      const playersSnap = await tx.get(ref.collection("players"));
      const players = playersSnap.docs.map(d => ({ uid: d.id, ...d.data() }));
      if (players.length < 2) throw new Error("NEED_TWO_PLAYERS");
      for (let i = players.length - 1; i > 0; i--) {
        const j = crypto.randomInt(i + 1); [players[i], players[j]] = [players[j], players[i]];
      }
      const firstRound = [];
      for (let i = 0; i < players.length; i += 2) {
        const a = players[i], b = players[i + 1] || null;
        const pairingId = crypto.randomUUID();
        const pairing = {
          id: pairingId, playerA: a.uid, playerAName: a.name || "Player",
          playerB: b?.uid || null, playerBName: b?.name || "BYE",
          winnerId: b ? null : a.uid, status: b ? "pending" : "completed"
        };
        if (b) {
          const gameRef = db.collection("multiplayer_games").doc();
          const aIsWhite = crypto.randomInt(0, 2) === 0;
          tx.create(gameRef, {
            white_player_id: aIsWhite ? a.uid : b.uid,
            black_player_id: aIsWhite ? b.uid : a.uid,
            status: "active", mode: "tournament", time_control: "10+0",
            fen: new Chess().fen(), moves: [], turn: "w",
            tournament_id: ref.id, tournament_match_id: pairingId,
            created_at: FieldValue.serverTimestamp(), rating_applied: false
          });
          pairing.gameId = gameRef.id;
        }
        firstRound.push(pairing);
      }
      tx.update(ref, { status: "active", currentRound: 1, rounds: [firstRound], startedAt: FieldValue.serverTimestamp() });
      for (const p of players) tx.set(ref.collection("players").doc(p.uid), { status: "active" }, { merge: true });
      return [firstRound];
    });
    res.json({ success: true, rounds });
  } catch (e) { res.status(e.message === "FORBIDDEN" ? 403 : 409).json({ error: e.message }); }
});
app.get("/api/tournaments/:id", requireAuth, async (req, res) => {
  const ref = db.collection("tournaments").doc(safeText(req.params.id, 100));
  const snap = await ref.get();
  if (!snap.exists) return fail(res, 404, "Tournament not found.");
  const players = await ref.collection("players").get();
  res.json({ id: snap.id, ...snap.data(), players: players.docs.map(d => ({ id: d.id, ...d.data() })) });
});

app.get("/api/profile/stats", requireAuth, async (req, res) => {
  try {
    const snap = await db.collection("profiles").doc(req.user.uid).get();
    const profile = snap.data() || {};
    const ratings = {};
    for (const mode of ["bullet", "blitz", "rapid"]) {
      const item = profile.ratings?.[mode] || {};
      ratings[mode] = {
        rating: Number(item.rating || profile.rating || 1200),
        gamesPlayed: Number(item.gamesPlayed || 0),
        wins: Number(item.wins || 0),
        losses: Number(item.losses || 0),
        draws: Number(item.draws || 0)
      };
    }
    return res.json({
      uid: req.user.uid,
      overall: { rating: Number(profile.rating || 1200), gamesPlayed: Number(profile.games_played || 0) },
      ratings
    });
  } catch (error) {
    console.error("profile stats:", error);
    return fail(res, 500, "Could not load rating statistics.");
  }
});

app.get("/api/leaderboard", requireAuth, async (req, res) => {
  const limit = Math.min(100, Math.max(1, Number(req.query.limit || 50)));
  const snap = await db.collection("profiles").orderBy("rating", "desc").limit(limit).get();
  res.json({ players: snap.docs.map(d => ({ id: d.id, name: safeText(d.data().name || "Player", 32), rating: Number(d.data().rating || 1200), gamesPlayed: Number(d.data().games_played || 0) })) });
});

app.use((err, _req, res, _next) => {
  console.error(err);
  return fail(res, 500, "Internal server error.");
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Chessly backend listening on 0.0.0.0:${PORT}`);
});
