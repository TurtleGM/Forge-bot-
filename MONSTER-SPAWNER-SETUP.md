# EBCE Monster Spawner – Setup Guide

The `!summon` command lets viewers spawn a random monster onto the table from a CR-tiered folder. Channel points can be mapped to summon tiers.

---

## What You Need

### 1. Actor Folder Structure in Forge/Foundry

1. Open your **Actors** tab in Foundry.
2. Create a folder (e.g. **Summon folder**).
3. Inside it, create four subfolders with these exact names:
   - **Mini CR**
   - **Small CR**
   - **Medium CR**
   - **Moderate CR**
4. Add NPC/monster actors to each subfolder. Only actors with type `npc` or `monster` (or unowned non-player) are used.

### 2. Module Settings

In **Game Settings → Module Settings → EBCE D&D BOT**:

- **Summon Folder Name**: The name of your parent folder (default: `Summon folder`). Must match exactly.

### 3. Channel Point Mapping (Optional)

To allow channel point redemptions for summon:

1. Create a Twitch reward (e.g. "Summon Monster").
2. Get its UUID from the Creator Dashboard.
3. Add to `COOLDOWN_REWARD_IDS` in `ebce-bot/.env`:
   ```json
   {"your-reward-uuid":"summon"}
   ```
4. For tier selection: enable **Require Viewer Input** and ask viewers to type `mini`, `small`, `medium`, or `moderate`.

### 4. EventSub (Recommended for Refunds)

Use `USE_EVENTSUB_REDEMPTIONS=true` in `.env` so redemptions include `redemption_id`, enabling refunds when summon fails.

---

## Commands

| Command | Tier | Effect |
|---------|------|--------|
| `!summon mini` | Mini CR | Spawns random monster from Mini CR folder |
| `!summon small` | Small CR | Spawns random monster from Small CR folder |
| `!summon medium` | Medium CR | Spawns random monster from Medium CR folder |
| `!summon moderate` | Moderate CR | Spawns random monster from Moderate CR folder |

---

## Checklist Before Session

- [ ] Created **Summon folder** in Actors.
- [ ] Created subfolders: **Mini CR**, **Small CR**, **Medium CR**, **Moderate CR**.
- [ ] Added at least one monster actor per subfolder.
- [ ] Set **Summon Folder Name** in Module Settings (if different from default).
- [ ] (Optional) Mapped summon reward in `COOLDOWN_REWARD_IDS` if using channel points.
- [ ] Verified `!summon mini` works in chat when a scene is open.
