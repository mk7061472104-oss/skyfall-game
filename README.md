# SKYFALL V2 — Android PWA + APK source

This project includes one shared web game that can be hosted as a Progressive Web App (PWA) and packaged as an Android APK with Capacitor.

## Important: multiplayer server
The game is not a static-only app. Rooms and live multiplayer require the Node.js + Socket.IO server in `server.js` to be running on an internet host that supports WebSockets. Deploy it to an HTTPS address first, e.g. `https://your-domain.example`.

For browser/PWA use, the client connects to the same origin automatically.
For an APK, edit `public/config.js` and set:
```js
window.SKYFALL_SERVER_URL = "https://your-domain.example";
```
Use your real deployed URL. The APK's game assets are bundled locally; the Socket.IO server remains online.

## A. Run and test locally
Requirements: Node.js 18+.
```bash
npm install
npm start
```
Open `http://localhost:3000`. For two-player testing, open the same address in two browser windows/devices on the same network. A phone cannot reach the computer's `localhost`; use the computer's LAN IP and allow the port through its firewall.

## B. Install as Android PWA
1. Deploy the Node app over HTTPS.
2. Open its HTTPS URL in Android Chrome.
3. Use Chrome menu → **Install app** or **Add to Home screen**.
4. Launch SKYFALL from the home screen. Landscape orientation is requested by the manifest.
PWA service worker caches the app shell; an active online connection is still required for multiplayer.

## C. Build a standalone Android APK
Requirements:
- Windows, macOS or Linux computer (an Android phone alone is not enough for this build workflow).
- Node.js 18+, Android Studio, Android SDK, and a compatible JDK (Android Studio's bundled JDK is recommended).
- Deploy the multiplayer server and configure `public/config.js` first.

Commands from this project directory:
```bash
npm install
npx cap add android
npx cap sync android
npx cap open android
```
Android Studio opens the native project. Wait for Gradle sync, choose **Build → Build Bundle(s) / APK(s) → Build APK(s)**. The debug APK is normally at:
`android/app/build/outputs/apk/debug/app-debug.apk`

For command-line build:
- macOS/Linux: `cd android && ./gradlew assembleDebug`
- Windows: `cd android && gradlew.bat assembleDebug`

To make a signed release APK, use Android Studio **Build → Generate Signed Bundle / APK** and create or select your own keystore. Keep the keystore private and backed up.

## Android touch controls
- Left virtual stick: move.
- Drag on the right side of the screen: rotate/aim camera.
- FIRE: shoot.
- LOOT: collect the nearest item.
- SPRINT: hold to move faster.
The layout accounts for Android safe areas and requests landscape mode.

## Project layout
- `server.js`: Express static host, Socket.IO multiplayer rooms, game state and combat.
- `public/index.html`: game lobby and HUD.
- `public/game.js`: Three.js game and touch/desktop input.
- `public/config.js`: remote multiplayer server URL for APK builds.
- `public/manifest.webmanifest`: PWA install metadata.
- `public/sw.js`: app-shell service worker.
- `capacitor.config.json`: Capacitor Android wrapper configuration.

## Known prototype limits
This remains an early playable prototype. There is no production anti-cheat, account system, matchmaking, reconnect/resume, persistent stats, full physics, building collision, or advanced animation. The loot/weapon hit logic is deliberately simple. Test on real devices and add server validation, collision, security and performance work before public release.
