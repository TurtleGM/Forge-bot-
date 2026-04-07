# EBCE D&D BOT (Foundry Module)

This lightweight module relays Foundry world events to the EBCE D&D BOT service and executes incoming directives (macros, socket messages, OBS cues).

## Installation on The Forge

1. Zip the `ebce-dd-bot` directory.
2. In The Forge Game Manager, open your world → Import Wizard → **Additional Assets**.
3. Upload the ZIP. Once complete, launch the world and enable “EBCE D&D BOT” from **Module Management**.

## Configuration

Open **Configure Settings → Module Settings → EBCE D&D BOT** and set:

- **Bot URL** – e.g., `https://your-bot-host/foundry`
- **Shared Secret** – must match `FOUNDRY_SHARED_SECRET` in the bot service
- **Poll Interval** – how often (in seconds) the module fetches queued tasks
- **Forward Commands** – toggles whether `!` chat commands are sent to the bot
- **Forward Redeems** – toggles relaying channel point-driven macros

## Features

- Sends world state events (chat commands, macro completions, GM toggles) to the bot.
- Polls `/foundry/tasks` for pending directives (e.g., roll macro, ping chat, emit socket events).
- Provides a macro helper `game.modules.get('ebce-dd-bot').api.enqueueTask(payload)` for custom use.

## Notes

- SocketLib is optional; HTTP polling is the default. If SocketLib is installed, the module will use it for push-style updates.
- All outbound requests attach the shared secret via the `x-foundry-secret` header.
- Heartbeats run automatically every 30 seconds so you can monitor connectivity from the bot logs.
