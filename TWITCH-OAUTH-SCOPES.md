# EBCE Bot – Required Twitch OAuth Scopes

All scopes your OAuth token **must** have for the bot to work. Generate once with everything below and you won’t need to regenerate.

---

## Required scopes (3)

| Scope | Purpose |
|-------|---------|
| `chat:read` | Read chat messages (IRC) – required for `!attack`, `!shield`, etc. |
| `chat:edit` | Send chat messages (IRC) – needed for future features like cooldown replies |
| `channel:manage:redemptions` | Channel point redemptions via EventSub + refunds when commands fail |

---

## Scope details

### `chat:read`
- **Used by:** tmi.js (IRC connection)
- **Purpose:** Lets the bot see messages in your channel and parse `!commands`
- **Without it:** Bot can’t read chat; no commands work

### `chat:edit`
- **Used by:** tmi.js (IRC) when sending messages
- **Purpose:** Lets the bot send messages (e.g. future “Command on cooldown” replies)
- **Without it:** Bot can read but not reply in chat

### `channel:manage:redemptions`
- **Used by:** EventSub (redemptions), Helix API (refunds)
- **Purpose:**
  - Subscribe to channel point redemptions via EventSub (no ngrok)
  - Get `redemption_id` for refunds
  - Cancel redemptions (refund points) when command fails (cooldown, no combat, no GM, etc.)
- **Without it:** EventSub redemptions fail; refunds don’t work
- **Note:** Includes read access; you don’t need `channel:read:redemptions` separately

---

## Optional scope (future use)

| Scope | Purpose |
|-------|---------|
| `user:manage:whispers` | Send whispers to viewers (e.g. “@user Command on cooldown”) |

If you add “Twitch reply on cooldown” via whispers, include this when generating your token.

---

## How to generate

### twitchtokengenerator.com (recommended)

1. Go to **https://twitchtokengenerator.com/**
2. Choose **Custom Scope Token**
3. Add these scopes (space-separated):

   ```
   chat:read chat:edit channel:manage:redemptions
   ```

   For whisper support (optional):

   ```
   chat:read chat:edit channel:manage:redemptions user:manage:whispers
   ```

4. Generate and copy both:
   - **Access Token** → `TWITCH_BOT_ACCESS_TOKEN`
   - **Refresh Token** → `TWITCH_BOT_REFRESH_TOKEN`
5. Paste both into `ebce-bot/.env`

### Manual OAuth URL

```
https://id.twitch.tv/oauth2/authorize?client_id=YOUR_CLIENT_ID&redirect_uri=YOUR_REDIRECT_URI&response_type=token&scope=chat:read+chat:edit+channel:manage:redemptions
```

Replace `YOUR_CLIENT_ID` and `YOUR_REDIRECT_URI`. Scopes are `+` separated. After approving, copy `access_token` and `refresh_token` from the redirect URL.

---

## What the bot does *not* need

- `channel:read:redemptions` – covered by `channel:manage:redemptions`
- `user:read:chat` / `user:write:chat` – those are for EventSub/API chat; this bot uses IRC (`chat:read` / `chat:edit`)
- `channel:bot` – for Cloud Chatbots; this is an Installed Chatbot (runs on your machine)
- Any analytics, subscriptions, clips, etc.
