# Bot Invasion (Lastlight)

An experimental workload game on a hostile planet. Your landed spaceship is the ALPHA bot factory: each coding chat and detected sub-agent deploys an ALPHA to build its own battle bot factory. Completed factories manufacture fighters automatically. More working agents mean more factories, repairs, and battle bots, but enemy reinforcements never run out and their pressure keeps increasing.

Every agent has the same ALPHA role. ALPHAs build and rebuild their assigned factory, repair damaged factories, and help maintain the ship. They do not recruit fighters directly or switch between builder and fighter jobs. An unboosted ALPHA finishes a factory in about five minutes; a completed factory produces one battle bot per minute while it survives, even if its ALPHA stops working or is destroyed. Sustained work can increase construction and repair speed by up to 50%.

Idle or blocked ALPHAs remain vulnerable. The landing zone is open: enemies can reach and destroy factories, kill ALPHAs, and damage the ship. Battle bots provide the defense. Resuming work in a fallen ALPHA's chat redeploys it from the ship; a new chat deploys a new ALPHA with its own factory site. Repeated activity updates do not revive an ALPHA that was destroyed while its chat still reports working: the chat must leave and then return to working. Demo ALPHAs can be redeployed by starting their work again.

Stopping work does not stop the battle. Completed factories continue producing until enemies destroy them, and the invasion starts at three enemies for every fighter and ALPHA (including sub-agents), based on the largest living population reached. Time adds up to 10% more reinforcements while siege damage pressure continues increasing. Casualties do not shrink the horde. The siege continues while the browser is closed or hidden. Destroyed factories stop production until their ALPHAs rebuild them. Once the ship's hull reaches zero, the landing is permanently lost and no more ALPHAs can spawn. Use **Start a new landing** to restart the game.


The web app uses React, Three.js, Vinext/Vite and a Cloudflare D1-compatible local database. The optional Node companion connects activity from coding tools on the same computer. Demo ALPHAs work without the companion or a coding-tool account. The repository and macOS launcher retain the original Lastlight name.

This is a single-campaign prototype: all visitors to one backend share a saved landing. The campaign API has no per-user authorization. Use a local instance or an appropriately access-controlled host before connecting real sessions. A public source repository does not provide privacy for a running instance.

## Run the web app locally

Prerequisites: Node.js **22.13 or newer**, npm, and a browser with WebGL. Install dependencies from the committed lockfile. No paid API, cloud database, API key or Cloudflare login is needed for local development.

```sh
npm ci
cp -n .openai/hosting.example.json .openai/hosting.json
npm run build
npx --no-install wrangler d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_bent_talkback.sql
npm run dev
```

Open `http://127.0.0.1:5173`. Copy the hosting template only on a new clone; keep an existing local hosting file. The template contains the logical `DB` binding, not a production database ID or account credential. The initial build generates the Wrangler configuration used by the local migration command. Run that initial SQL once for a fresh database, then apply any later migrations in order. `npm run db:generate` generates SQL after schema changes; it does not apply migrations.

Local D1 campaign data lives in ignored `.wrangler/` state. Keep the same persistence directory for migrations and the application. `npm run build` produces `dist/`; `npm start` serves that built Worker locally with Wrangler (normally on port 8787). Use the port-5173 development server for the real-agent bridge, because that origin is allowlisted by the companion.

The optional [`.env.example`](.env.example) documents companion path overrides and local tooling settings. Copy it to `.env` only if needed. The app has no application secrets to configure: D1 is provided as a runtime binding, not a connection-string variable. Hosted Sites authentication, connector access and publication depend on that platform and are outside the local setup above; this repository does not provide a general standalone hosting or account setup flow.

## Connect your real agents

1. Use Node 22.13 or newer, which supplies the built-in SQLite reader. The companion has no npm dependencies; it can run before installing the web app. Open `Start-Lastlight-Companion.command` on macOS, or run `npm run companion` / `node companion/server.mjs` from this folder. If macOS blocks the launcher, run the Node command in a terminal.
2. Open the local development site or your access-controlled Bot Invasion site and click **Connect real agents → Connect agents**. Allow local network access if the browser asks. Leave the companion terminal and site open.
3. Working Codex and Claude Code sessions appear automatically as ALPHAs. Paused, idle, or waiting sessions deploy only after they start working. Once deployed, an ALPHA stays visible while its session is paused or waiting. A detected unanswered input request gives its ALPHA an amber question marker and a waving animation. Select it and use **Open in Codex/Claude Code** to answer in the original app. CLI Claude sessions may need to be opened manually.
4. Live activity and sub-agent counts are read-only. **Use demo ALPHAs** restores the manual roster, where you can start or pause work and add chats or sub-agents.

The companion binds only to `127.0.0.1:7148`. Its browser origin allowlist contains the original hosted site and `http://127.0.0.1:5173` / `http://localhost:5173`; another host or port requires updating `allowed` in `companion/server.mjs`. It provides `GET /health` and a read-only `GET /api/agents` metadata feed. Requests without an Origin header are also accepted locally, so the allowlist is a browser-origin restriction, not authentication for other programs on your computer. Stop the terminal with Ctrl-C to stop the companion. If port 7148 is occupied, stop the existing companion before retrying.

It reads Codex state databases and transcripts under `~/.codex`, plus Claude Code CLI files under `~/.claude` and the detected Claude desktop session store, without changing those files. Optional `CODEX_HOME`, `CLAUDE_CONFIG_DIR` and `BOT_CROSSING_CLAUDE_DESKTOP` overrides are described in `.env.example`. Set them in the shell before starting, or use `node --env-file=.env companion/server.mjs`; the macOS launcher and `npm run companion` do not automatically load `.env`.

When you connect, the browser sends session IDs, titles, project folder names, tool, status, sub-agent counts and conversation deep links to the campaign API, where that metadata is saved with game progress. Full transcripts, raw question text, full project paths and credential files are not fields in the feed. **Titles may contain private text:** the Claude adapter can derive a title from the first prompt or a transcript summary. Use demo mode when that metadata should stay out of a hosted campaign. Keep original sessions, exported activity snapshots and database backups outside the checkout; never add them as fixtures or documentation examples.

Check the companion without exposing session metadata:

```sh
curl --fail http://127.0.0.1:7148/health
npm run test:companion
```

The health endpoint confirms the server is running; scanner warnings are shown by the app after connection. No agents can mean there are no recent local sessions, a path override is wrong, or a tool's local file format changed. Use the path overrides to point at the stores you already use, and restart after changing them. Tests use synthetic events and temporary files, not your real sessions.

This integration uses local files, not a supported cross-app event subscription. It tracks sessions active or updated in the last 24 hours (up to 24 chats). Explicit input tools are detected; plain-text questions or approval dialogs may be missed when not recorded in the session logs. Quiet Codex working sessions become idle after 30 minutes. Live construction and repairs require the browser bridge and expire within 25 seconds of its last update. Changes between polls cannot be reconstructed exactly. Normal ChatGPT chats, ChatGPT cloud agents and sessions on another computer are not connected by signing in.

Campaign progress catches up when opened, up to seven offline days. Factories and enemies continue during catch-up, while live ALPHAs stop building and repairing when their activity lease expires. Demo sessions remain active until paused. **Stop for the night** pauses ALPHA work and simulates an overnight invasion, then saves a report. Connected ALPHAs follow their actual activity again on the next poll. A new live landing starts with no ALPHAs and deploys only working sessions on the next activity update. The night-view button changes lighting only.

## Combat

The initial landing brings 24 battle bots and a ship with 100 hull. Each battle bot and ALPHA has three health points. Enemy strikes remove one point each; simultaneous hits accumulate, and the third point lost destroys the bot. Factory health, bot wounds and deaths, and the ship's hull are saved. Replacement battle bots receive fresh IDs and full health. Combat submissions can safely retry without dealing damage twice.

Enemy reinforcement lanes deploy across a 30-minute spread, each with a 70–120 second approach. Pending reinforcements cannot attack or be targeted before they deploy. Surviving enemies keep fighting across the landing zone; they do not disappear at the end of a timed assault. Reinforcements replace defeated enemies and grow with the campaign's pressure, so the invasion has no fixed 24-enemy cap. Enemies take eight hits and strike every eight seconds, with battle bot sword attacks every 2.6 seconds and rifle shots every 3.8 seconds. Every battle bot has a visible body, without a display cap. Three-bot squads and solo scouts patrol the planet, engage nearby enemies, and regroup after combat. New battle bots deploy directly from their factories onto the battlefield. There are no perimeter walls or gates; enemies can move freely toward the ALPHAs, factories and ship.

## Development checks

```sh
npx --no-install tsc --noEmit
npm run build
node --test tests/*.test.mjs companion/tests/scanner.test.mjs
```

The game/API tests require the installed TypeScript dependency. Companion tests only need Node and do not start the server or scan real stores. `npm run lint` is also available. Local hosting identity belongs in the ignored `.openai/hosting.json`; the safe template and logical D1 `DB` binding stay in source control. `.env*`, local sessions, runtime databases, logs, dependencies and generated outputs are ignored. `build/`, `db/`, `drizzle/meta/` and `public/models/` contain source helpers, schema metadata and licensed assets and must remain tracked.

- `app/page.tsx`: floating controls and browser-to-companion bridge.
- `components/world.tsx`: Three.js planet, factories, bots, animations, camera and picking.
- `lib/robot-model.ts`: original rounded robot shells, expressive faces, articulated limbs and role equipment, with shared geometry and materials.
- `lib/game.ts`: ALPHA activity, factory production, ship survival, save migration and invasion simulation.
- `lib/horde.ts`: persistent enemy journeys, patrols, targeting and movement across the open battlefield.
- `app/api/campaign/route.ts`: saved operations with optimistic concurrency.
- `db/campaign.ts`: D1 storage and catch-up.
- `companion/`: read-only local Codex/Claude Code scanner and HTTP server.

## Credits

Inspired by [Bot Crossing](https://emra.ai/product/bot-crossing). Model packs are CC0 art by Kay Lousberg and Kenney, obtained from the public [Bot Crossing repository](https://github.com/Station-Sciences/bot-crossing). See `public/models/CREDITS.md` for links and licenses. The Claude Code scanner and filesystem helpers are adapted from Bot Crossing's MIT-licensed server; its license is preserved in `companion/BOT-CROSSING-LICENSE`.
