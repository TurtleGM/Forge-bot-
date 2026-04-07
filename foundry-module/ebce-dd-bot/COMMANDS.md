# EBCE D&D BOT – Monster Commands

Some commands affect monsters; others (pshield, enrage, confuse, refresh) target players. Targeting is **random** among valid options.

---

## !attack

Only monsters that **can attack** (have at least one player in range) will act. If multiple monsters can attack, one is chosen **at random**. The attacking monster then picks a target **at random** among players in reach (not necessarily the closest). If no monster has a valid target (e.g., Death Worms not yet engaged), the command reports that none can attack. Targeting uses **tile-based reach**: 5 ft = adjacent tiles only, 10 ft = one tile beyond adjacent.

---

## !pshield / !enrage / !confuse / !refresh (player commands)

These commands **randomly** target one player in combat. Each use picks a (possibly different) player at random.

- **!pshield** – +AC for N rounds (like monster shield)
- **!enrage** – +2 to next attack
- **!confuse** – -2 to next attack or ability check  
- **!refresh** – grants another save against a condition (GM handles the roll)

---

## !shield / !raiseac / !defend

Raises the monster's AC for a number of rounds. The bonus appears on the table and expires automatically.

**Syntax:** `!shield [bonus] [rounds]`  
**Examples:**
- `!shield` – +2 AC for 2 rounds (default)
- `!shield 3 4` – +3 AC for 4 rounds

---

## !recharge

Rolls 1d6 to attempt to recharge special abilities (breath weapons, etc.) that use "Recharge 5–6" or "Recharge 6". Dice are shown via Dice So Nice.

**Syntax:** `!recharge`

---

## !heal / !heal minor / !heal mid / !heal major / !heal greater

Distributes a **heal pool** to **all monsters** in combat. Higher max-HP monsters receive a larger share. No targeting—healing is blanketed.

**Tiers:**

| Command          | Pool | Examples                         |
|------------------|------|----------------------------------|
| !heal minor      | 10   | `!heal minor`, `!healminor`      |
| !heal mid        | 25   | `!heal mid`, `!healmid`         |
| !heal major      | 50   | `!heal major`, `!healmajor`     |
| !heal greater   | 100  | `!heal greater`, `!healgreater` |

Channel point redemptions with "heal"/"donation" in the reward ID trigger this flow; amount can come from user input or the donations endpoint.

---

## !rerollsave / !save / !breaksave

Monster rerolls a saving throw against one of its current conditions/debuffs. The roll appears in chat. On success, the condition may need to be removed manually.

**Syntax:** `!rerollsave`

---

## !savagery

The next monster in turn gains **+4 to hit** and **+1d8 damage** on their next attack. The bonus lasts 1 round and expires automatically after use (or at end of round).

**Syntax:** `!savagery`

---

## !roar / !intimidate / !taunt

Cinematic only – no mechanical effect. Plays a token animation and posts a flavor message.

**Syntax:** `!roar`

---

## !summon mini | small | medium | moderate

Summons a **random monster** from your Summon folder and places it on the table. If combat is active, adds the creature to the encounter and rolls initiative.

**Setup:** In Module Settings, set **Summon Folder Name** (default: "Summon folder"). In the Actors tab, create an Actor folder with that name, then add four subfolders: **Mini CR**, **Small CR**, **Medium CR**, **Moderate CR**. Drop NPC/monster actors into each subfolder according to their CR range.

**Syntax:**
- `!summon mini` – random monster from Mini CR subfolder
- `!summon small` – random monster from Small CR subfolder
- `!summon medium` – random monster from Medium CR subfolder
- `!summon moderate` – random monster from Moderate CR subfolder

The summoned token appears near the center of the scene. If there is an active combat, the creature is added and initiative is rolled (1d20 + Dex mod). Chatter attribution is included.

---

## Chatter Attribution

When a command is triggered by a Twitch chatter (or Foundry chat user), a small note credits them in the output, e.g. *"(Commanded by Fran)"* or *"(The attack was spurred by Fran)"*. The phrasing is randomized per command so chatters feel their contribution is recognized.

---

## Channel Point Redemptions

Map Twitch channel point rewards to commands via `COOLDOWN_REWARD_IDS` in the bot's `.env`. See **CHANNEL-POINTS-SETUP.md** for setup. Redemptions trigger the same flows as chat commands and include chatter attribution.
