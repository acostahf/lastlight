# Bot Invasion

A private workload game on a hostile planet. Your landed spaceship is the ALPHA bot factory: each coding chat and detected sub-agent deploys an ALPHA to build its own battle bot factory. Completed factories manufacture fighters automatically. More working agents mean more factories, repairs, and battle bots, but enemy reinforcements never run out and their pressure keeps increasing.

Every agent has the same ALPHA role. ALPHAs build and rebuild their assigned factory, repair damaged factories, and help maintain the ship. They do not recruit fighters directly or switch between builder and fighter jobs. An unboosted ALPHA finishes a factory in about five minutes; a completed factory produces one battle bot per minute while it survives, even if its ALPHA stops working or is destroyed. Sustained work can increase construction and repair speed by up to 50%.

Idle or blocked ALPHAs remain vulnerable. The landing zone is open: enemies can reach and destroy factories, kill ALPHAs, and damage the ship. Battle bots provide the defense. Resuming work in a fallen ALPHA's chat redeploys it from the ship; a new chat deploys a new ALPHA with its own factory site. Repeated activity updates do not revive an ALPHA that was destroyed while its chat still reports working: the chat must leave and then return to working. Demo ALPHAs can be redeployed by starting their work again.

Stopping work does not stop the battle. Completed factories continue producing until enemies destroy them, and the invasion starts at three enemies for every fighter and ALPHA (including sub-agents), based on the largest living population reached. Time adds up to 10% more reinforcements while siege damage pressure continues increasing. Casualties do not shrink the horde. The siege continues while the browser is closed or hidden. Destroyed factories stop production until their ALPHAs rebuild them. Once the ship's hull reaches zero, the landing is permanently lost and no more ALPHAs can spawn. Use **Start a new landing** to restart the game.

## Connect your real agents

1. Use Node 22.13 or newer. Open `Start-Lastlight-Companion.command` on macOS, or run `node companion/server.mjs` from this folder. The launcher keeps its existing filename.
2. Open your private Bot Invasion site and click **Connect real agents → Connect agents**. Allow local network access if the browser asks. Leave the companion terminal and site open.
3. Working Codex and Claude Code sessions appear automatically as ALPHAs. Paused, idle, or waiting sessions deploy only after they start working. Once deployed, an ALPHA stays visible while its session is paused or waiting. A detected unanswered input request gives its ALPHA an amber question marker and a waving animation. Select it and use **Open in Codex/Claude Code** to answer in the original app. CLI Claude sessions may need to be opened manually.
4. Live activity and sub-agent counts are read-only. **Use demo ALPHAs** restores the manual roster, where you can start or pause work and add chats or sub-agents.

The companion binds only to `127.0.0.1:7148`, permits only this site's origin and the local development origin, and exposes a read-only metadata feed. It reads local Codex session databases/transcripts and Claude Code session files without changing them. Only session IDs/titles, the project folder's name, tool, status, sub-agent count and conversation deep link are sent to your private campaign. Conversation messages, question text, full project paths and credentials are not uploaded. Stop the terminal to stop the companion.

This integration uses local files, not a supported cross-app event subscription. It tracks sessions active or updated in the last 24 hours (up to 24 chats). Explicit input tools are detected; plain-text questions or approval dialogs may be missed when not recorded in the session logs. Quiet Codex working sessions become idle after 30 minutes. Live construction and repairs require the browser bridge and expire within 25 seconds of its last update. Changes between polls cannot be reconstructed exactly. Normal ChatGPT chats, ChatGPT cloud agents and sessions on another computer are not connected by signing in.

Campaign progress catches up when opened, up to seven offline days. Factories and enemies continue during catch-up, while live ALPHAs stop building and repairing when their activity lease expires. Demo sessions remain active until paused. **Stop for the night** pauses ALPHA work and simulates an overnight invasion, then saves a report. Connected ALPHAs follow their actual activity again on the next poll. A new live landing starts with no ALPHAs and deploys only working sessions on the next activity update. The night-view button changes lighting only.

## Combat

The initial landing brings 24 battle bots and a ship with 100 hull. Each battle bot and ALPHA has three health points. Enemy strikes remove one point each; simultaneous hits accumulate, and the third point lost destroys the bot. Factory health, bot wounds and deaths, and the ship's hull are saved. Replacement battle bots receive fresh IDs and full health. Combat submissions can safely retry without dealing damage twice.

Enemy reinforcement lanes deploy across a 30-minute spread, each with a 70–120 second approach. Pending reinforcements cannot attack or be targeted before they deploy. Surviving enemies keep fighting across the landing zone; they do not disappear at the end of a timed assault. Reinforcements replace defeated enemies and grow with the campaign's pressure, so the invasion has no fixed 24-enemy cap. Enemies take eight hits and strike every eight seconds, with battle bot sword attacks every 2.6 seconds and rifle shots every 3.8 seconds. Every battle bot has a visible body, without a display cap. Three-bot squads and solo scouts patrol the planet, engage nearby enemies, and regroup after combat. New battle bots deploy directly from their factories onto the battlefield. There are no perimeter walls or gates; enemies can move freely toward the ALPHAs, factories and ship.

## Development

Run `npm install`, then `npm run dev`. Preview is served at `http://127.0.0.1:5173`. Apply the SQL in `drizzle/` to local D1 before using the campaign API. Hosted Sites applies these migrations during publication.

Run `npx tsc --noEmit`, `npm run build`, and `node --test tests/*.test.mjs companion/tests/scanner.test.mjs`. Site identity and the logical D1 `DB` binding are in `.openai/hosting.json`.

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
