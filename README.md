# NIGHTFALL

An original, browser-based survival horror project for one killer and up to five survivors. The first location is The Abandoned Sanatorium.

**v0.1.0 · Private lobby preview.** The host can start with 2–6 players once everyone is connected and ready. The server takes one killer and one to five survivors into a shared match briefing. This preview ends there. The 3D world, movement and combat are still in development.

![The running NIGHTFALL main menu](docs/menu.jpg)

## Run on Windows

Use Node.js 24 with npm, or Node 22.18+ in a compatible release. Development also passed on Node 26.13.1 and npm 11.20.0. Only the developer or host needs Node. Players use their browser.

Run these commands in PowerShell from a fresh checkout. Change the first path if you cloned elsewhere.

```powershell
Set-Location 'D:\ead_by_daylight_webbased'
npm.cmd ci
npm.cmd run dev
```

Open [localhost:5173](http://localhost:5173) in Chrome, Edge or Firefox. No environment files are needed for local development. Use the arrow keys and Enter or click an item. Escape goes back. Ambience starts after an interaction. The buttons at top right control mute and fullscreen.

The development command watches the shared package, the server and the frontend. Use Ctrl+C in that terminal to stop them. To check the server from another PowerShell window, run

```powershell
Invoke-RestMethod 'http://127.0.0.1:2567/health'
```

Expect service `nightfall`, status `online` and protocol `2`. If the indicator stays offline, check that the server process is running, ports 2567 and 5173 are free, and the browser origin is allowed. The frontend retries while its menu is visible. A localhost link only works on the machine running the project.

## Try 2–6 players

1. Choose **Play → Create private room**. Enter a name and, optionally, a 4–8 digit PIN. Press **Create room**.
2. Copy the eight-character room code. Open the same frontend URL in one to five more tabs. Choose **Play → Join private room**. Use a different name in each tab. Enter the code and the PIN if one was set.
3. The creator is the first host and killer. The host can choose a different killer. A role change clears all ready flags.
4. Click **Ready** in each tab. Once at least two players have joined and everyone is ready, the host can click **Start match**. Empty slots do not count. A disconnected player must reconnect and ready up again or let their seat expire.
5. Check each player's role in the briefing. The host can select **Back to lobby** to reset readiness. If anyone leaves or disconnects during the briefing, the room also returns to the lobby.
6. Use **Leave room** on the host to transfer ownership immediately. Closing a tab without leaving reserves its seat for 30 seconds first.

The code is an invitation. Anyone with it can join an open seat unless the host sets a PIN. Share the PIN separately and never reuse a personal password. Names do not authenticate people. A PIN is held in server memory and excluded from synchronized state. A short-lived reconnection ticket stays in tab storage. Display name and preferences stay in local browser storage.

## Checks

From the repository root, run

```powershell
npm.cmd run typecheck
npm.cmd run build
npm.cmd test
npm.cmd run test:expiry
$env:TEST_BROWSER = 'chrome'
npm.cmd run test:e2e
```

- The server suite opens real WebSocket connections on a random local port. Logs include expected errors for invalid names, versions, PINs and room access. Read the final pass and fail counts.
- The expiry test uses a real 30-second reservation and exercises shutdown with a client connected.
- Browser tests build the client separately into `apps/web/dist-test`, use ports 2678 and 4174, and open up to seven independent browser contexts. Close other processes using those ports before running the suite.
- Use `$env:TEST_BROWSER = 'msedge'` for installed Edge. For a fresh Playwright-managed engine, run `npx.cmd playwright install chromium --only-shell` and set `$env:TEST_BROWSER = 'chromium'`. For Firefox, run `npx.cmd playwright install firefox` and set `$env:TEST_BROWSER = 'firefox'`. Repeat `npm.cmd run test:e2e` for each engine. These downloads are only for development tests.
- To run the compiled apps manually, use `npm.cmd run build`, then `npm.cmd start` in one terminal and `npm.cmd run preview -w @nightfall/web` in a second terminal. Visit [localhost:4173](http://localhost:4173).

## Project structure

| Path | Responsibility |
| --- | --- |
| `apps/web/src/App.tsx`, `Menu.tsx`, `Panels.tsx` | React menu, forms, settings, help and credits |
| `apps/web/src/Atmosphere.tsx`, `preferences.ts` | Original storm loop, 30 Hz rain and embers, saved Zustand settings |
| `apps/web/src/network.ts`, `Lobby.tsx` | Colyseus SDK, health and protocol checks, reconnection, snapshots and six slots |
| `apps/server/src/index.ts`, `server.ts` | Node entry point, Colyseus router, origin checks, message limits and WebSocket transport |
| `apps/server/src/PrivateRoom.ts` | Authoritative room membership, PIN validation, role changes, readiness and host migration |
| `packages/shared/src/index.ts` | Versioned TypeScript contract, validation rules and public constants |
| `tests/`, `playwright.config.ts` | Server and browser integration tests |
| `vercel.json`, `render.yaml` | Separate hosting configurations using the same repository root |

The root lockfile pins the React 19, Vite 8, Zustand 5, TypeScript 7 and Colyseus 0.18 packages. Use `npm ci` from the root. Each production build compiles `@nightfall/shared` before the app that imports it.

### Network boundaries

The server generates live-room codes with Node's random integer API and checks for collisions. Public joins are disabled. It accepts create, join-by-ID and reconnect requests. The server caps rooms at six seats and limits WebSocket messages to 12 per client per second with a 4 KiB payload ceiling. A service-wide ceiling of 120 matchmaking requests per minute is sized for a small friend group. Add dedicated per-client abuse controls before wider distribution.

Clients request a ready state for themselves or a killer reassignment. The server checks payloads and host identity, updates a Colyseus schema, and replicates changes. Reload and temporary network recovery use [Colyseus reconnection](https://docs.colyseus.io/room/reconnection). Rooms are ephemeral and bound to **one Node process**. A restart, deploy or sleep clears them. Do not scale to multiple instances without a shared driver, presence service and a routing plan.

### Configuration

Copy an app's `.env.example` to `.env` in that same app only if overriding defaults. Restart after changes. Never commit a real environment file.

| Variable | Where | Value |
| --- | --- | --- |
| `VITE_GAME_SERVER_URL` | Web, at build time | Local default `http://127.0.0.1:2567`. Set the public HTTPS origin of the game server for hosting. No path, credentials or secrets. |
| `WEB_ORIGINS` | Server | Comma-separated exact frontend origins including scheme and any nonstandard port. Required in production. |
| `NODE_ENV` | Server | Use `production` on Render. |
| `HOST` | Server | Local default `127.0.0.1`. Use `0.0.0.0` on Render. |
| `PORT` | Server | Local default 2567. Render supplies the production port. |

## Hosting the lobby

These are deployment instructions. The repository ships without live service URLs, account credentials or a GitHub remote.

1. **GitHub** — Create an empty private repository, add it as `origin` and push `main`. Import that repository into Vercel and Render. Both platforms need the **repository root** so the shared package and lockfile are available.
2. **Vercel** — Choose the project name and note its production origin, such as `https://your-project.vercel.app`. Use the Other preset. [Build overrides](https://vercel.com/docs/builds/configure-a-build) in `vercel.json` install with `npm ci --include=dev`, run `npm run build:web` and publish only `apps/web/dist`.
3. **Render** — Use [Blueprint](https://render.com/docs/blueprint-spec) with `render.yaml` or a single Node Web Service. Enter the Vercel origin for `WEB_ORIGINS`. Use `npm ci --include=dev && npm run build:server`, start with `npm start` and set the health check to `/health`. The server [binds the assigned port](https://render.com/docs/web-services#port-binding). Verify that `https://your-service.onrender.com/health` returns the expected JSON.
4. **Connect** — Set Vercel's `VITE_GAME_SERVER_URL` to the Render HTTPS origin, then rebuild the frontend. The SDK uses HTTPS for seat reservations and [WSS for the live connection](https://render.com/docs/websocket). Add any additional trusted Vercel origins explicitly on Render.
5. **Verify** — Visit the public HTTPS frontend on separate networks. Confirm the health indicator, a successful WSS connection in developer tools, the six-player workflow above and reconnect behavior. Measure latency from each city. Local browser tests cannot establish public performance.

[Render's free web services](https://render.com/docs/free) can sleep after 15 minutes without inbound traffic. Waking can take about a minute. If the first connection times out, wait for the online indicator and retry. Use an always-on instance for uninterrupted sessions.

## Development phases

| Phase | Status and next check |
| --- | --- |
| 1 · Foundation | Implemented. Build both apps and verify real browser-to-server communication. |
| 2 · Lobby | The host can launch a briefing for 2–6 ready players. Next add match configuration, map selection and the transition from briefing to the loaded 3D map. |
| 3 · Environment | Build The Abandoned Sanatorium with Three.js, React Three Fiber, Drei and Rapier. Measure rendering and load times on target laptops. |
| 4 · Characters | Add licensed rigged GLBs, animations, cameras, configurable controls and synchronized movement. Test prediction and collision under latency. |
| 5 · Gameplay | Implement the hunt, objectives, rescues, escape and results. Validate movement, hits, cooldowns and outcomes on the server. |
| 6 · Audio and polish | Add positional effects, chase audio and graphics presets for the 3D scene. Current effects presets affect the menu only. |
| 7 · Deployment | Publish, test six remote players and measure real-world performance. |

See [artwork and replacement notes](docs/artwork.md) for the original image prompt, audio treatment, approved asset formats and loading plan. Vite emits third-party notices in `apps/web/dist/licenses.md`.
