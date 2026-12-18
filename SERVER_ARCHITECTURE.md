# Chessly server architecture

The dedicated backend lives in `server/` and is deployed independently from the frontend.

```text
Chessly Web / Android / iOS
          |
          | Firebase ID token (HTTPS + Socket.IO)
          v
   Chessly Backend (server/)
      |       |        |
      |       |        +-- Leaderboard / profile reads
      |       +----------- Tournament registration / brackets
      +------------------- Matchmaking / game rooms / legal moves
          |
          v
   Firebase Authentication + Cloud Firestore
```

The backend is authoritative for matchmaking assignments, legal move validation, finished-game state and Elo updates. Firebase remains the identity provider and persistent data store. The service is a deployable codebase, not a live deployment: add the Firebase service-account secret and allowed client origin to the hosting provider, deploy the container, then configure the frontend with the resulting HTTPS/WSS origin.
