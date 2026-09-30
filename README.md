# Lastlight

A private workload campaign presented as an explorable low-poly 3D settlement. Local coding sessions become captains. Frontline captains recruit the fighters patrolling outside. Build & repair captains construct a shared survival town and maintain its defenses. Active sub-agents multiply output, and sustained work increases recruitment.

## Connect your real agents

1. Use Node 22.13 or newer. Open `Start-Lastlight-Companion.command` on macOS, or run `node companion/server.mjs` from this folder.
2. Open your private Lastlight site and click **Connect real agents → Connect agents**. Allow local network access if the browser asks. Leave the companion terminal and site open.
3. Recent Codex and Claude Code sessions appear automatically. A working captain recruits or builds. A detected unanswered input request gives its captain an amber question marker and a waving animation. Select it and use **Open in Codex/Claude Code** to answer in the original app. CLI Claude sessions may need to be opened manually.
4. You can assign each captain to Frontline or Base defense. Live activity and sub-agent counts are read-only. **Use demo captains** restores the manual roster.

The companion binds only to `127.0.0.1:7148`, permits only this site's origin and the local development origin, and exposes a read-only metadata feed. It reads local Codex session databases/transcripts and Claude Code session files without changing them. Only session IDs/titles, the project folder's name, tool, status, sub-agent count and conversation deep link are sent to your private campaign. Conversation messages, question text, full project paths and credentials are not uploaded. Stop the terminal to stop the companion.

This first integration uses local files, not a supported cross-app event subscription. It tracks sessions active or updated in the last 24 hours (up to 24 captains). Explicit input tools are detected; plain-text questions or approval dialogs may be missed when not recorded in the session logs. Quiet Codex working sessions become idle after 30 minutes. Live earnings require the browser bridge and expire within 25 seconds of its last update. Changes between polls cannot be reconstructed exactly. If the site is closed, the horde can continue during catch-up but agents do not keep earning. Normal ChatGPT chats, ChatGPT cloud agents and sessions on another computer are not connected by signing in.

Demo sessions remain active until paused. Campaign progress catches up when opened, up to seven offline days. End day simulates an overnight invasion and saves a morning report. Connected agents resume following their actual activity on the next poll. The night-view button changes lighting only. The base always remains recoverable. A 24-zombie horde approaches across the expanded woods on staggered 42–60 second journeys, leaving roughly 3–7 attackers at the perimeter before combat losses. Armed defenders target nearby zombies with rifle shots and sword strikes; zombies take eight hits, with sword attacks every 2.6 seconds and rifle shots every 3.8 seconds. Every campaign fighter has one visible body, with no 24-defender display cap. Fighters have three health points shown overhead. Zombie strikes remove one point each, including simultaneous attackers; the third hit kills the fighter. Wounds and deaths are saved by fighter ID, and replacement recruits get fresh IDs and full health. Combat submissions can safely retry without dealing damage twice. Ordinary clock catch-up no longer invents fighter casualties; End day still simulates the overnight invasion. Fighter models are batched for efficient drawing. Three-person squads and solo scouts follow looping routes from the perimeter into the outer woods, engage nearby infected, and resume their route after combat. Squad members spread out during fights and regroup at patrol waypoints. New defenders arrive at the gate and join their patrol. Working frontline captains and their sub-agents patrol outside. Paused, idle, and waiting captains stay inside the base; defense captains work inside the outpost. Frontline captains recruit 120 fighters/hour before bonuses, while build & repair captains complete shared town projects, strengthen defenses, and repair town integrity. The town has no placement grid: shelters, supplies, water, food, a clinic, and watch posts grow along paths. Each finished facility adds three defense points and restores four integrity points; one unboosted builder finishes a project in about five minutes. Existing campaigns migrate their sector progress into town buildings without resetting captains or fighters. Reduced-motion mode shows the assault without movement.

## Development

Run `npm install`, then `npm run dev`. Preview is served at `http://127.0.0.1:5173`. Apply the SQL in `drizzle/` to local D1 before using the campaign API. Hosted Sites applies these migrations during publication.

Run `npx tsc --noEmit`, `npm run build`, and `node --test tests/horde.test.mjs companion/tests/scanner.test.mjs`. Site identity and the logical D1 `DB` binding are in `.openai/hosting.json`.

- `app/page.tsx`: floating controls and browser-to-companion bridge.
- `components/world.tsx`: Three.js world, working/waving animations, camera and picking.
- `lib/game.ts`: live metadata validation, recruitment leases, construction and night simulation.
- `app/api/campaign/route.ts`: saved operations with optimistic concurrency.
- `db/campaign.ts`: D1 storage and catch-up.
- `companion/`: read-only local Codex/Claude Code scanner and HTTP server.

## Credits

Inspired by [Bot Crossing](https://emra.ai/product/bot-crossing). Model packs are CC0 art by Kay Lousberg and Kenney, obtained from the public [Bot Crossing repository](https://github.com/Station-Sciences/bot-crossing). See `public/models/CREDITS.md` for links and licenses. The Claude Code scanner and filesystem helpers are adapted from Bot Crossing's MIT-licensed server; its license is preserved in `companion/BOT-CROSSING-LICENSE`.
