# EBCE Bot – Channel Point Redemptions

Link Twitch channel points to bot commands so viewers can spend points to trigger attacks, heals, shields, etc.

---

## Step 1: Create Channel Point Rewards in Twitch

1. Go to [Twitch Creator Dashboard](https://dashboard.twitch.tv/) → **Channel** → **Channel Points** → **Rewards**
2. Click **Create Custom Reward**
3. Create rewards for each command you want. Examples:

| Reward Title      | Cost  | Command it triggers |
|-------------------|-------|---------------------|
| Monster Attack    | 100   | !attack             |
| Heal Monsters     | 50    | !heal               |
| Shield Monster    | 75    | !shield             |
| Monster Roar      | 25    | !roar               |
| Savage Strike     | 150   | !savagery           |
| Heal Players      | 100   | !pheal              |
| Shield Player     | 75    | !pshield            |
| Enrage Player     | 75    | !enrage             |
| Confuse Player    | 50    | !confuse            |

4. **Optional but recommended:** Enable **Require Viewer Input** for rewards. Some Twitch setups only send redemption messages to the bot when the reward has user input. If redemptions aren't detected, enable this and use a simple prompt (e.g. "Type anything").
5. For **Heal Monsters** with input, ask for tier: `minor`, `mid`, `major`, or `greater`. The viewer types the tier when redeeming.
6. Save each reward.

---

## Step 2: Get the Reward UUIDs

Twitch assigns a unique UUID to each reward. You need these IDs to map rewards to commands.

### Option A: Twitch Creator Dashboard (easiest)

1. In **Channel Points** → **Rewards**, click the **⋮** menu next to a reward
2. Choose **Copy reward link** or view reward details
3. The URL format is: `https://www.twitch.tv/rewards/XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXXX`
4. The UUID is the part after `/rewards/` (e.g. `a1b2c3d4-1234-5678-90ab-cdef12345678`)

### Option B: Twitch Helix API

If you have API access, you can get rewards via:

```
GET https://api.twitch.tv/helix/channel_points/custom_rewards?broadcaster_id=YOUR_USER_ID
```

Use your Twitch Client ID and auth token.

### Option C: Bot logs (if reward IDs appear in debug)

With `LOG_LEVEL=debug`, redeem a reward and check the bot logs for the `rewardId` in the payload.

---

## Step 3: Configure COOLDOWN_REWARD_IDS in .env

Edit `ebce-bot/.env` and set `COOLDOWN_REWARD_IDS` to a JSON object mapping each reward UUID to its command:

```
COOLDOWN_REWARD_IDS={"a1b2c3d4-1234-5678-90ab-cdef12345678":"attack","b2c3d4e5-2345-6789-01bc-def123456789":"heal","c3d4e5f6-3456-7890-12cd-ef1234567890":"shield"}
```

**Format:** `{"reward-uuid":"command","another-uuid":"command",...}`

**Valid commands:**

| Command     | Effect                          |
|-------------|---------------------------------|
| `attack`    | Monster attacks a player        |
| `heal`      | Heal pool to all monsters       |
| `shield`    | Monster +AC                     |
| `recharge`  | Monster recharge roll           |
| `rerollsave`| Monster reroll save vs condition|
| `roar`      | Monster roar (flavor)            |
| `savagery`  | Monster +4 hit, +1d8 damage     |
| `pshield`   | Random player +AC               |
| `pheal`     | Heal all players                |
| `enrage`    | Random player +2 attack          |
| `refresh`   | Random player extra save         |
| `confuse`   | Random player -2 attack         |

**Example (replace with your real UUIDs):**

```
COOLDOWN_REWARD_IDS={"abc12345-1111-2222-3333-444444444444":"attack","def67890-5555-6666-7777-888888888888":"heal","ghi11111-9999-aaaa-bbbb-cccccccccccc":"shield"}
```

---

## Step 4: Restart the Bot

After editing `.env`, restart the bot so it loads the new mapping.

---

## Step 5: Test

1. Make sure Foundry is open with a GM client and combat is active.
2. Redeem a channel point reward in your Twitch chat.
3. The corresponding command should run in Foundry (attack, heal, shield, etc.).
4. Check bot logs if nothing happens: `Cooldown active` means cooldown blocked it; missing or wrong UUID means the mapping may be incorrect.

---

## Refunds When Commands Don't Fire

If a viewer redeems channel points but the command cannot run (cooldown, no combat, no GM, no target), the bot can **refund** their points.

### Requirements

1. **EventSub for redemptions** – Set `USE_EVENTSUB_REDEMPTIONS=true` in `ebce-bot/.env`. Twitch’s EventSub provides the `redemption_id` needed for refunds. The tmi.js redeem event does not include it.
2. **Twitch scope** – Your bot OAuth token must include `channel:manage:redemptions` so the Helix API can cancel redemptions.
3. **COOLDOWN_REWARD_IDS** – The reward must be mapped so the bot knows it’s a command redemption.

### When Refunds Happen

- **Cooldown block** – Bot refunds immediately when cooldown blocks a mapped reward.
- **No combat** – Combat-only commands (attack, shield, heal, etc.) are rejected when no combat is active; Foundry requests a refund.
- **GM absent** – If no GM client is polling Foundry, the command isn’t run and a refund is requested.
- **No valid target** – Attack fails (no monster, no target in range, etc.); Foundry requests a refund.
- **Monster/player command failures** – Shield, heal, pshield, etc. fail when there’s no valid target; Foundry requests a refund.

---

## Heal with Viewer Input

For the **heal** reward, you can enable **Require Viewer Input** in Twitch. Viewers type `minor`, `mid`, `major`, or `greater` when redeeming. That input is passed through as the heal tier. If they don’t type anything, `minor` is used.

---

## Unmapped Rewards

If a reward is **not** in `COOLDOWN_REWARD_IDS`, it is sent as a raw `channel.redeem` event. Foundry will try to run the **EBCE.ChannelPoint** macro (if it exists) with the reward payload. Create that macro if you want custom handling for rewards that aren’t mapped to commands.
