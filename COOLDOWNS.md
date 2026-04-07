# EBCE Bot – Command Cooldowns

When `COOLDOWN_ENABLED=true` in your `.env`, the bot **blocks** Twitch chat commands from reaching Foundry until the cooldown expires.

## Default cooldowns (seconds)

| Command | Default | Notes |
|---------|--------|------|
| `!attack` | 45 | Most restrictive |
| `!heal` | 30 | |
| `!shield`, `!raiseac` | 20 | |
| `!recharge` | 30 | |
| `!rerollsave` | 25 | |
| `!roar` | 10 | Shortest |

## Escalating penalty

If you use the same command again **within 120 seconds**, the cooldown increases by +15 seconds each time. Example: first `!attack` → 45s; second within 2 min → 60s; third → 75s.

## Important

- **Twitch chat** – Cooldown applies. If blocked, the bot logs `"Cooldown active — not queuing Twitch command"` and Foundry never receives the task.
- **Foundry chat** – Cooldown does **not** apply. Commands typed in Foundry chat bypass the bot and go straight to the queue.

## Disable for testing

Set in `ebce-bot/.env`:

```
COOLDOWN_ENABLED=false
```

## Adjust cooldowns

Edit `ebce-bot/.env`:

```
COOLDOWN_BASE_ATTACK=10
COOLDOWN_BASE_HEAL=15
```

See `.env.example` for all cooldown variables.
