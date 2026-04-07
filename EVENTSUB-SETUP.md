# EventSub WebSocket Setup — Channel Point Redemptions

This guide walks you through enabling EventSub for channel point redemptions. EventSub gives you a `redemption_id` for each redemption, which you'll need if you ever want to **refund** points (e.g., when a command can't run).

---

## What You Get

| Current (tmi.js)        | With EventSub                          |
|------------------------|----------------------------------------|
| Redemptions via IRC    | Redemptions via WebSocket              |
| No `redemption_id`     | Has `redemption_id` (for refunds)       |
| Same flow otherwise    | Same flow — still emits `twitch:redeem` |

**No server or ngrok required.** Your bot connects out to Twitch, just like tmi.js.

---

## Step 1: Check Your OAuth Scopes

EventSub needs a **user access token** with one of:

- `channel:read:redemptions` — read redemptions
- `channel:manage:redemptions` — read + update (needed for refunds later)

1. Open [Twitch Applications](https://dev.twitch.tv/console/apps)
2. Select your app → **Manage**
3. Under **OAuth Redirect URLs**, make sure your redirect is set
4. Generate a new token with the right scope:
   - Go to: `https://id.twitch.tv/oauth2/authorize?client_id=YOUR_CLIENT_ID&redirect_uri=YOUR_REDIRECT_URI&response_type=code&scope=channel:read:redemptions`
   - Replace `YOUR_CLIENT_ID` and `YOUR_REDIRECT_URI`
   - Log in, authorize, and copy the `code` from the callback URL
5. Exchange the code for an access token:
   ```
   POST https://id.twitch.tv/oauth2/token
   client_id, client_secret, code, grant_type=authorization_code, redirect_uri
   ```
6. Put the new `access_token` and `refresh_token` in `.env` as `TWITCH_BOT_ACCESS_TOKEN` and `TWITCH_BOT_REFRESH_TOKEN`

---

## Step 2: Enable EventSub in .env

Edit `ebce-bot/.env` and add:

```
USE_EVENTSUB_REDEMPTIONS=true
```

Leave it `false` if you want to keep using tmi.js for redemptions.

---

## Step 3: Restart the Bot

```bash
cd ebce-bot
npm run dev
```

You should see log lines like:

```
EventSub: Connecting to Twitch...
EventSub: WebSocket connected
EventSub: Got session, subscribing...
EventSub: Subscribed to channel point redemptions
```

---

## Step 4: Test a Redemption

1. Make sure Foundry is open with combat active (or whatever your rewards need)
2. Redeem a channel point reward in your Twitch chat
3. The command should run as before
4. Check logs — you should see something like:
   ```
   EventSub: Redemption received { rewardId: "...", user: "YourViewer", redemptionId: "..." }
   ```

---

## Troubleshooting

### "Failed to subscribe: 401"
Your access token is invalid or expired. Generate a new token with `channel:read:redemptions` (or `channel:manage:redemptions`).

### "Failed to subscribe: 403"
Missing scope. Re-authorize with `channel:read:redemptions` or `channel:manage:redemptions`.

### "Subscription revoked"
Twitch revoked the subscription. Common causes:
- Token was revoked by the user
- Token expired and wasn't refreshed
- EventSub API version changed

### Redemptions not showing
1. Confirm `USE_EVENTSUB_REDEMPTIONS=true`
2. Confirm `COOLDOWN_REWARD_IDS` maps your reward UUIDs (see [CHANNEL-POINTS-SETUP.md](CHANNEL-POINTS-SETUP.md))
3. If you had tmi.js redemptions working before, turning EventSub on disables tmi.js for redemptions to avoid duplicates

### Duplicate redemptions
If you see each redemption twice, EventSub and tmi.js might both be active. Ensure `USE_EVENTSUB_REDEMPTIONS=true` so tmi.js skips redemption messages.

---

## Next: Refunds (Optional)

To refund points when a command can't run:

1. **Create rewards via the Helix API** instead of the Twitch dashboard (dashboard-created rewards return 403 when you try to cancel).
2. Use the `redemptionId` from EventSub payloads.
3. Call:
   ```
   PATCH https://api.twitch.tv/helix/channel_points/custom_rewards/redemptions
   ?broadcaster_id=X&reward_id=Y&id=REDEMPTION_ID
   Body: {"status": "CANCELED"}
   ```
4. With `channel:manage:redemptions` scope.

Until then, you can still **warn** in chat (e.g., "No combat — Monster Heal wouldn't work") without refunding. The `redemptionId` is available in the payload when you add that logic.
