# Lastlight

A personal workload campaign presented as an explorable low-poly 3D settlement. Captains represent manually controlled coding sessions. Frontline sessions recruit fighters and reclaim territory; defense sessions repair and fortify the outpost. Sub-agents multiply output, and sustained work increases recruitment. End day pauses all sessions, simulates an invasion, and saves a morning report.

This version does not read Claude Code or Codex activity automatically. Manual sessions remain active until paused. The campaign catches up when opened, up to seven offline days. The night-view button changes lighting only.

## Development

Use Node 22.13 or newer. Run `npm install`, then `npm run dev`. The portable preview is served at `http://127.0.0.1:5173`. Apply the SQL in `drizzle/` to the local D1 database before using the campaign API. Hosted Sites applies these migrations during publication.

Run `npx tsc --noEmit` for type checking and `npm run build` for a Cloudflare Worker build. Site identity and the logical D1 `DB` binding are in `.openai/hosting.json`.

## Source

- `app/page.tsx`: Floating UI, captain controls, and browser agent tool.
- `components/world.tsx`: Three.js world, animation, camera, picking, and WebGL fallback.
- `lib/game.ts`: Recruitment, construction, expansion, pressure, and night simulation.
- `app/api/campaign/route.ts`: Saved campaign operations with optimistic concurrency.
- `db/schema.ts` and `db/campaign.ts`: D1 schema and prepared queries.

## Art

The design was inspired by [Bot Crossing](https://emra.ai/product/bot-crossing). The bundled model packs are CC0 art by Kay Lousberg and Kenney, obtained from the public [Bot Crossing repository](https://github.com/Station-Sciences/bot-crossing). See `public/models/CREDITS.md` for the original pack links and license. Bot Crossing branding and application code are not included.
