# NIGHTFALL

An original, browser-based survival horror project for one killer and up to five survivors. The first location is The Abandoned Sanatorium.

**v0.2.0 · Playable multiplayer alpha.** Gather 2–6 friends in a private room, choose one of four killers and play a full timed round in the sanatorium. The server decides movement, hits, progress and results. The map and animated characters use original alpha artwork. The game requires a desktop browser with WebGL 2 and a mouse and keyboard.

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

Expect service `nightfall`, status `online` and protocol `3`. If the indicator stays offline, check that the server process is running, ports 2567 and 5173 are free, and the browser origin is allowed. The frontend retries while its menu is visible. A localhost link only works on the machine running the project. Run tests and builds outside of live development matches because rebuilding shared code can restart the development server.

## Try 2–6 players

1. Choose **Play → Create private room**. Enter a name and, optionally, a 4–8 digit PIN. Press **Create room**.
2. Copy the eight-character room code. Open the same frontend URL in one to five more tabs. Choose **Play → Join private room**. Use a different name in each tab. Enter the code and the PIN if one was set.
3. The creator is the first host and killer. The host can assign the role to someone else, choose a 6, 9 or 12 minute round and switch between **Night shift** (alternating doors open) and **Lockdown** (doors closed). The killer or host chooses the power. Changes clear ready flags.
4. Click **Ready** in each tab. Once at least two players have joined and everyone is ready, the host can click **Start match**. Empty slots do not count. A disconnected player must reconnect and ready up again or let their seat expire.
5. Everyone clicks **Enter grounds** after the briefing. The three-second countdown begins when all the clients have loaded their assets. During the briefing the host can return everyone to the lobby. Dropping out before the countdown also resets the lobby.
6. Click in the scene for mouse look. If the browser denies pointer lock, drag to turn. Esc releases the pointer and opens settings. **The match continues while options are open.** If your browser loses focus, choose Resume.
7. During play, a network drop pauses the round and holds that player's seat for 30 seconds. An explicit **Leave room** frees the seat immediately. If the killer leaves or expires, survivors win. If the host leaves, another member becomes host. Only the host returns everyone to the same room after the results.

The code is an invitation. Anyone with it can join an open seat unless the host sets a PIN. Share the PIN separately and never reuse a personal password. Names do not authenticate people. A PIN is held in server memory and excluded from synchronized state. A short-lived reconnection ticket stays in tab storage. Display name and preferences stay in local browser storage.

## Playing a round

Both roles use WASD, Shift to sprint, E to interact and Tab to hold up the map. Choose Settings → Customize controls to rebind actions. Try Low with shadows off on slower devices.

**Graphics** — High enables wet tiles, soft pools of light, rain, cached moon shadows and antialiasing. Ultra adds moving shadows and increases pixel density. Medium lowers the render resolution and keeps normal maps. Low drops normal maps, shadows and rain. Antialiasing is chosen when the match canvas opens. Other preset changes apply during the match.

Adaptive resolution is enabled by default. It gradually reduces the 3D resolution when frame rate stays below 50 FPS and restores it after sustained recovery. The HUD stays at native resolution. Turn this off in Settings for a fixed resolution. For a slower laptop, start with Medium and leave adaptive resolution enabled.

**Survivors** start in the courtyard. Toggle crouch with Ctrl for quiet movement and toggle the flashlight with F. Tap E to open or close a door, hide in a locker or climb out. Hold E at gold relay locations on the map, then hold E at the south service gate for 2.5 seconds to escape. Relay progress persists if interrupted. Green squares are one-use medical cabinets. Hold E for three seconds to heal there or to rescue a downed friend. Two hits down a survivor. A teammate has 28 seconds to rescue them while at least one survivor is still standing.

| Party size | Survivors | Relays required out of six | Escapes needed |
| --- | --- | --- | --- |
| 2 | 1 | 2 | 1 |
| 3 | 2 | 2 | 1 |
| 4 | 3 | 3 | 2 |
| 5 | 4 | 3 | 2 |
| 6 | 5 | 4 | 3 |

The round ends when the clock runs out or nobody else can escape. If at least half of the original survivors escaped, their team wins. Otherwise the killer wins. Escaped and eliminated players can watch teammates while the round continues.

**The killer** starts inside facing the central hall. Left-click to strike within 2.45 m with a clear line of sight. Tap E to search a locker or operate a door. Right-click to use the selected power.

| Killer | Power | Cooldown |
| --- | --- | --- |
| The Warden | Death knell reveals survivors outside lockers within 28 m for 5 seconds. Follow the eye markers or hold Tab. | 22 s |
| The Riven | Blood rush accelerates movement for 4 seconds without draining stamina. | 19 s |
| The Groundskeeper | Briar wire places a snare underfoot. Maintain up to three. A catch slows and reveals a survivor for 6 seconds. | 13 s |
| The Veil | Hush suppresses the warning heartbeat and conceals the killer beyond 4 m for 8 seconds. Attacking ends it early. | 26 s |

### In-game views

![Survivor entering reception](docs/survivor.png)

![First-person view of the central hall](docs/killer.png)

## Checks

From the repository root, run

```powershell
npm.cmd run typecheck
npm.cmd run build
npm.cmd test
npm.cmd run test:escape
npm.cmd run test:expiry
$env:TEST_BROWSER = 'chrome'
npm.cmd run test:e2e
```

- The server suite opens real WebSocket connections on a random local port. Logs include expected errors for invalid names, versions, PINs and room access. Read the final pass and fail counts.
- The escape test drives a survivor from spawn to two relays and the exit using only normal client messages. It checks results and starts a second briefing. Allow about 40 seconds.
- The expiry test uses a real 30-second reservation and exercises shutdown with a client connected.
- Browser tests build the client separately into `apps/web/dist-test`, use ports 2678 and 4174, and open up to seven independent browser contexts. Close other processes using those ports before running the suite.
- Use `$env:TEST_BROWSER = 'msedge'` for installed Edge. For a fresh Playwright-managed engine, run `npx.cmd playwright install chromium --only-shell` and set `$env:TEST_BROWSER = 'chromium'`. For Firefox, run `npx.cmd playwright install firefox` and set `$env:TEST_BROWSER = 'firefox'`. Repeat `npm.cmd run test:e2e` for each engine. These downloads are only for development tests.
- To run the compiled apps manually, use `npm.cmd run build`, then `npm.cmd start` in one terminal and `npm.cmd run preview -w @nightfall/web` in a second terminal. Visit [localhost:4173](http://localhost:4173).

### Test Vercel Services on Windows

After `npm.cmd ci` at the repository root, start both services without logging in or linking a project.

```powershell
npm.cmd run build:shared
npx.cmd --yes vercel@69.10.0 dev --local --listen 127.0.0.1:3000
```

Open [the local site](http://127.0.0.1:3000). By default the Node development entry point starts a real Colyseus room host on an available loopback port. Leave `GAME_SERVER_URL` and `VITE_GAME_SERVER_URL` unset for this test. To use another local port, include that browser origin in `WEB_ORIGINS`.

Run the following in a second PowerShell window at the repository root. The test uses the running Vercel preview and installed Chrome. Stop the preview with Ctrl+C when done.

```powershell
Invoke-RestMethod 'http://127.0.0.1:3000/api/health'
$env:TEST_SERVICES = '1'
$env:TEST_BROWSER = 'chrome'
npx.cmd playwright test
Remove-Item Env:TEST_SERVICES
```

## Project structure

| Path | Responsibility |
| --- | --- |
| `apps/web/src/App.tsx`, `Menu.tsx`, `Panels.tsx` | React menu, forms, settings, help and credits |
| `apps/web/src/Atmosphere.tsx`, `preferences.ts` | Original storm loop, 30 Hz rain and embers, saved Zustand settings |
| `apps/web/src/network.ts`, `Lobby.tsx` | Colyseus SDK, health and protocol checks, reconnection, snapshots and six slots |
| `apps/web/src/game/Hunt.tsx`, `controls.ts`, `sound.ts` | Loading, HUD, map, pause, input, spatial effects and chase mix |
| `apps/web/src/game/Stage.tsx`, `motion.ts` | Three.js camera, render loop, snapshot interpolation, frame timing and adaptive resolution |
| `apps/web/src/game/figure.ts`, `weapon.ts` | Character skinning, animation blending, movement speed and first-person weapon models |
| `apps/web/src/game/scenery.ts`, `lighting.ts` | PBR environment, ambient shading, wet tiles and instanced lighting effects |
| `apps/web/tools/build-cast.mjs`, `apps/web/public/` | Character generator and shipped assets |
| `apps/server/src/index.ts`, `server.ts` | Node entry point, Colyseus router, origin checks, message limits and WebSocket transport |
| `apps/server/src/vercel.ts`, `vercel-dev.ts` | Vercel HTTP service and its local development entry point |
| `apps/server/src/PrivateRoom.ts` | Authoritative room membership, PIN validation, role changes, readiness and host migration |
| `apps/server/src/Match.ts`, `Physics.ts` | Fixed-step game rules, ability cooldowns, visibility filtering and Rapier collisions |
| `packages/shared/src/match.ts`, `world.ts` | Input and snapshot types, killer definitions, locations, collision and sight geometry |
| `packages/shared/src/index.ts` | Versioned TypeScript contract, validation rules and public constants |
| `tests/`, `playwright.config.ts` | Server and browser integration tests |
| `vercel.json`, `render.yaml` | Separate hosting configurations using the same repository root |

The root lockfile pins the React 19, Vite 8, Zustand 5, TypeScript 7 and Colyseus 0.18 packages. Use `npm ci` from the root. Each production build compiles `@nightfall/shared` before the app that imports it.

### Network boundaries

The server generates live-room codes with Node's random integer API and checks for collisions. Public joins are disabled. It accepts create, join-by-ID and reconnect requests. The server caps rooms at six seats and limits WebSocket messages to 50 per client per second with a 4 KiB payload ceiling. A service-wide ceiling of 120 matchmaking requests per minute is sized for a small friend group. Add dedicated per-client abuse controls before wider distribution.

During play the client sends direction, yaw and key states plus discrete action requests. The server expires stale movement after 450 ms, simulates at 30 Hz, and sends filtered snapshots at 15 Hz over Colyseus. Clients interpolate remote motion using simulation ticks, with up to 40 ms of velocity projection for the local camera. The server still decides collisions and hits. High latency can delay movement and strikes. This alpha has no rollback or lag compensation.

Clients request a ready state for themselves or a killer reassignment. The server checks payloads and host identity, updates a Colyseus schema, and replicates changes. Reload and temporary network recovery use [Colyseus reconnection](https://docs.colyseus.io/room/reconnection). Rooms are ephemeral and bound to **one Node process**. A restart, deploy or sleep clears them. Do not scale to multiple instances without a shared driver, presence service and a routing plan.

### Configuration

Copy an app's `.env.example` to `.env` in that same app only if overriding defaults. Restart after changes. Never commit a real environment file.

| Variable | Where | Value |
| --- | --- | --- |
| `GAME_SERVER_URL` | Vercel Node service, at runtime | Set to the Render HTTPS origin, e.g. `https://your-service.onrender.com`. Use only the origin, without credentials, paths or query strings. |
| `VITE_GAME_SERVER_URL` | Web, at build time | Leave **unset** on Vercel. Only set for a standalone build that intentionally bypasses the API. The default is the site's own `/api`. |
| `WEB_ORIGINS` | Server | Comma-separated exact frontend origins including scheme and any nonstandard port. Required in production. |
| `NODE_ENV` | Server | Use `production` on Render. |
| `HOST` | Server | Local default `127.0.0.1`. Use `0.0.0.0` on Render. |
| `PORT` | Server | Local default 2567. Render supplies the production port. |

### Verify the production API bundle

Only Render runs `apps/server/dist/index.js`. Vercel type-checks the server with `--noEmit` and bundles `src/vercel.ts` directly. Keep the Vercel server output directory at `.` so a previous Render build in `dist` cannot replace the HTTP handler.

After a local `vercel build --prod` in a linked project, run `node --test tests/vercel-output.mjs` to check the packaged handler without contacting Render.

## Hosting the game

One [Vercel Services project](https://vercel.com/docs/services) serves the site and matchmaking API. One Render process owns the live rooms. Players only need the Vercel URL and a browser.

| Browser request | Destination |
| --- | --- |
| `GET /api/health` | Vercel `server` checks Render's `/health` |
| `POST /api/matchmake/{create,joinById,reconnect}/...` | Vercel `server` forwards the reservation to Render's `/matchmake/...` |
| All remaining `/api/*` requests | Vercel `server` rejects unsupported routes or methods |
| Other paths | Vercel `web` serves Vite's static build |
| Gameplay and live state updates | Colyseus opens a secure WebSocket directly to the Render host returned in the reservation |

Both Vercel services are public. There are no [internal bindings](https://vercel.com/docs/services/bindings) because the static client runs in the browser and Render is external. The [WebSocket lifetime and instance routing on Vercel](https://vercel.com/docs/functions/websockets) make a single persistent host useful for these in-memory rooms. The Vercel API stores no room state. Keep credentials out of the repository and all Vite variables.

1. **GitHub** — Import [the project](https://github.com/Adityasharma0810/dead_by_daylight) into Vercel and Render from `main`. Both platforms need the **repository root** so the shared package and lockfile are available.
2. **Vercel** — [Open New Project](https://vercel.com/new), import `Adityasharma0810/dead_by_daylight`, keep the root at `./` and use the checked-in `vercel.json`. Leave install and build overrides disabled. Vercel should detect `web` (Vite) and `server` (Node). Let Vercel discover the root `package-lock.json`. Both services build by npm workspace name because the Node builder can start in `apps/server/src`. Deploy once to obtain the production origin, such as `https://your-project.vercel.app`. Until step 4, `/api/health` returns 503 and the menu shows Server offline.
3. **Render** — [Open this repository's Render Blueprint](https://render.com/deploy?repo=https%3A%2F%2Fgithub.com%2FAdityasharma0810%2Fdead_by_daylight). Enter the production Vercel origin for `WEB_ORIGINS`, review the free web service and deploy. The [Blueprint](https://render.com/docs/blueprint-spec) in `render.yaml` builds with `npm ci --include=dev && npm run build:server`, starts with `npm start` and checks `/health`. The server [binds the assigned port](https://render.com/docs/web-services#port-binding). Verify that `https://your-service.onrender.com/health` returns the expected JSON.
4. **Connect** — Under Vercel → Settings → Environment Variables, set `GAME_SERVER_URL` for Production to the Render HTTPS origin. Remove any old `VITE_GAME_SERVER_URL` override, then [redeploy](https://vercel.com/docs/environment-variables/managing-environment-variables). Add any additional trusted frontend origins explicitly on Render.
5. **Verify** — Check that `https://your-project.vercel.app/api/health` returns the same online status and protocol as Render. Create a private room and join from a second browser. In developer tools, confirm that seat requests go to the Vercel domain and the [WebSocket](https://render.com/docs/websocket) connects to the Render domain. Test six players and reconnection from separate networks. Local browser tests cannot establish public performance.

[Render's free web services](https://render.com/docs/free) can sleep after 15 minutes without inbound traffic. Waking can take about a minute. If the first connection times out, wait for the online indicator and retry. Use an always-on instance for uninterrupted sessions.

## Development phases

| Phase | Status and next check |
| --- | --- |
| 1 · Foundation | Implemented. Build both apps and verify real browser-to-server communication. |
| 2 · Lobby | 2–6 ready players, killer assignment, duration and map variant, briefing, asset barrier and countdown. |
| 3 · Environment | One interconnected map with two initial door layouts, forest, hospital and basement. Improve prop detail and profile on target laptops. |
| 4 · Characters | Five original rigged GLBs, distinct masks and gear, speed-matched movement, two camera modes and rebindable controls. |
| 5 · Gameplay | Four killer powers, relay and gate objectives, downing, rescue, elimination, results and rematches. Balance after group playtests. |
| 6 · Audio and polish | Positional effects, ambience, chase audio, HUD, four graphics presets. Test on more devices and GPUs. |
| 7 · Deployment | Publish, test six remote players and measure real-world performance. |

See [artwork and replacement notes](docs/artwork.md) for the original image prompt, audio treatment, approved asset formats and loading plan. Vite emits third-party notices in `apps/web/dist/licenses.md`.
