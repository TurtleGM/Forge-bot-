# EBCE D&D BOT (Service)

Bridge Twitch chat, The Forge-hosted Foundry VTT worlds, and OBS overlays.

## Prerequisites

- Node.js 20+
- OBS WebSocket v5 (Tools → WebSocket Server Settings)
- Foundry module `ebce-dd-bot` imported into your Forge world
- Twitch application with the required scopes (chat read/edit, channel point redemptions, moderation)

## Setup

1. Copy `.env.example` to `.env` and fill in all secrets.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Start the service in watch mode:
   ```bash
   npm run dev
   ```
4. In Foundry, open **Module Settings → EBCE D&D BOT** and enter:
   - Bot URL: `https://<your-hostname>/foundry`
   - Shared secret: same value as `FOUNDRY_SHARED_SECRET`

## Project Layout

- `src/index.ts` boots the HTTP server and adapters.
- `src/config/env.ts` validates environment variables using Zod.
- `src/adapters/` contains Twitch and OBS clients.
- `src/http/` exposes endpoints that the Foundry module calls.
- `src/services/eventBus.ts` is a thin wrapper over Node’s `EventEmitter`.
- `src/types/messages.ts` defines the canonical payload contract shared across services.

## Development Tips

- Use `LOG_LEVEL=debug` for verbose output.
- The `/healthz` route reports bot readiness; Forge uses `/foundry/events` for heartbeats.
- Pending bot directives for Foundry are queued in memory and delivered when the world polls `/foundry/tasks`.

## Next Steps

- Persist refresh tokens and outbound task queues in durable storage (Redis, SQLite, etc.).
- Harden request authentication (mutual TLS, rotating secrets, or signed payloads).
- Expand Twitch integrations (subscriptions, EventSub webhooks) as needed.
