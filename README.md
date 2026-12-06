# Chess Arena Companion

Build an app like chess.com woth blitz bullet and Fischer Random and more gamemodes and also add elo and add machines own coded models trainee only in chess that you can play vs and coaches that can help you ir learn or play vs them add 100+ bots you could play vs and account creation pfp image and name and country and you can play multiplayer too and hide the lovable badge with css with the id lovable-badge

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://chess-arena-companion.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/7e492ab8-23e0-428b-b1ef-861cb768bd20).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```


## Launch locally (Android / Termux)

1. Install Node.js and unzip the project.
2. Run `npm install` in this folder.
3. Run `npm run dev -- --host 0.0.0.0 --port 5173`.
4. Open `http://localhost:5173` in your phone browser.

The home route now renders the included Chessly components. Local bot games use the bundled heuristic engine. Account and multiplayer features require Firebase Authentication and Cloud Firestore configured for the Firebase project.
