# EBCE Bot – Channel Point Refund Setup

Step-by-step setup so viewers get their channel points back when a command fails.

---

## Prerequisites

- Channel point rewards created and mapped in `COOLDOWN_REWARD_IDS` (you’ve done this ✓)
- Bot running and able to connect to Twitch

---

## Step 1: Enable EventSub in `.env`

Edit `ebce-bot/.env` and set:

```
USE_EVENTSUB_REDEMPTIONS=true
```

EventSub supplies the `redemption_id` required for refunds. Without it, the bot can’t tell Twitch which redemption to cancel.

---

## Step 2: Add OAuth Scopes

Your bot’s Twitch token must include `chat:read` `chat:edit` `channel:manage:redemptions`. See **TWITCH-OAUTH-SCOPES.md** for the full list.

### Option A: Twitch OAuth Token Generator

1. Go to **https://twitchtokengenerator.com/**
2. Choose **Custom Scope Token**
3. Add: `chat:read chat:edit channel:manage:redemptions`
4. Generate and copy both **Access Token** and **Refresh Token**
5. Put them in `.env` as `TWITCH_BOT_ACCESS_TOKEN` and `TWITCH_BOT_REFRESH_TOKEN`

### Option B: Manual OAuth URL

Build a URL like this (replace values):

```
https://id.twitch.tv/oauth2/authorize?client_id=YOUR_CLIENT_ID&redirect_uri=YOUR_REDIRECT_URI&response_type=token&scope=chat:read+chat:edit+channel:manage:redemptions
```

- `YOUR_CLIENT_ID` = from Twitch Developer Console
- `YOUR_REDIRECT_URI` = must match your app (e.g. `http://localhost`)
- Append any other scopes you need with `+`

Open the URL, approve, and copy the token from the redirect URL (`access_token=...`).

### Option C: Twitch CLI

```bash
twitch token -s "chat:read chat:edit channel:manage:redemptions"
```

Use the returned access token in `.env`.

---

## Step 3: Restart the Bot

Restart the bot after changing `.env`:

```bash
cd ebce-bot
npm run start
```

Check logs for:

- `EventSub: WebSocket connected`
- `EventSub: Subscribed to channel point redemptions`

---

## Step 4: Test Refunds

### Test 1: Cooldown Refund

1. Set `COOLDOWN_ENABLED=true` in `.env` and restart the bot.
2. Redeem an attack reward.
3. Redeem it again quickly (while on cooldown).
3. Points should be refunded.
4. Bot log: `Refund: Successfully refunded channel points`

### Test 2: No Combat Refund

1. Stop combat in Foundry (or don’t start any).
2. Redeem a combat reward (attack, shield, heal, etc.).
3. Foundry chat: “Combat is not active… Channel points refunded.”
4. Points should be refunded.

### Test 3: GM Absent Refund

1. Close the GM’s Foundry tab (or have no GM polling).
2. Redeem a reward.
3. Points should be refunded.

---

## Troubleshooting

| Symptom | Check |
|---------|--------|
| **401 Invalid OAuth token** | Token expired or revoked. The bot auto-refreshes at startup if `TWITCH_BOT_REFRESH_TOKEN` is valid. If refresh fails, generate a new token at [twitchtokengenerator.com](https://twitchtokengenerator.com/) (Custom Scope Token) with `chat:read`, `chat:edit`, `channel:manage:redemptions` — copy both **Access Token** and **Refresh Token** to `.env`. |
| No refund, no errors | `USE_EVENTSUB_REDEMPTIONS=true` and bot restarted? |
| Refund: Twitch API rejected (403) | Token missing `channel:manage:redemptions` |
| Refund: Missing required fields | Reward not in `COOLDOWN_REWARD_IDS` or EventSub not providing `redemption_id` |
| EventSub won’t connect | Token scopes and network reachability |

---

## When Refunds Run

| Situation | Who Refunds |
|-----------|-------------|
| Cooldown blocks on bot | Bot → Helix API |
| No combat | Foundry → `channel.refund` → Bot → Helix API |
| GM not polling | Foundry → `channel.refund` → Bot → Helix API |
| No monster / no player | Foundry → `channel.refund` → Bot → Helix API |
| No target in range | Foundry → `channel.refund` → Bot → Helix API |
