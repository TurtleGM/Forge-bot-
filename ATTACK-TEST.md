# !attack Test Flow

End-to-end test for the attack command.

## Prerequisites

1. **Bot running** – `Start the bot.bat` or `npm run dev`
2. **ngrok** (if bot is remote) – `Start bot and ngrok.bat`
3. **Foundry** – World open, combat active, tokens on map
4. **EBCE.Attack macro** – Create in Foundry (see MACROS.md)

## Create EBCE.Attack Macro

1. Foundry → **Macro Directory** → **Create Macro**
2. **Name:** `EBCE.Attack`
3. **Type:** Script
4. Paste the code from `foundry-module/ebce-dd-bot/macros/EBCE-Attack.js` or MACROS.md

## Flow

1. **!attack** (Twitch chat or Foundry chat)
2. Bot receives → queues task
3. Foundry polls → gets task
4. Foundry runs **!table** + **!tablesource** (silent)
5. Snapshot includes:
   - Current monster (next in turn)
   - `targetDistances` (players/non-monsters with distance in ft)
   - Monster attacks with reach
6. **Target selection:** Closest in-range target (distance ≤ reach)
7. **Checks:**
   - Monster can take actions (not incapacitated/stunned)
   - At least one target in range
8. **If no legal target:** "The monster flails wildly", then !table update
9. **If legal:** Run EBCE.Attack macro:
   - Roll attack (with advantage/disadvantage from conditions)
   - Compare to target AC
   - **Miss:** Post miss to chat
   - **Hit:** Roll damage, subtract from target HP, post to chat
10. **Final:** Run !table (silent) to refresh state
11. Post "EBCE Attack complete. [Monster] attacked [Target]. Table updated."

## Expected Output (Chat)

- Attack roll: "Aural Hunter attacks Andrew with Claws: 1d20 + 6 = 18 vs AC 15. **HIT!** Damage: 2d8+3 = 12. Andrew 45 → 33 HP."
- Or: "**MISS!**"
- Or: "The monster flails wildly—no legal target in range!"
- Or: "The monster flails wildly—it cannot take actions!"
- Finally: "EBCE Attack complete. Aural Hunter attacked Andrew. Table updated."

## Troubleshooting

| Problem | Check |
|--------|-------|
| No task received | Bot URL, shared secret, poll interval |
| "No monster in turn" | Combat active? Monster next? |
| "No legal target" | Tokens on canvas? In combat? Distance ≤ reach? |
| "Could not find actor" | Actor IDs – snapshot vs world |
| Wrong damage | Attack formula from description – D&D 5e v4 activities |

## Files Changed

- `tableReader.js` – `targetDistances`, `measureDistanceFt`, grid
- `main.js` – `runAttackFlow`, handle `attack` command
- `foundry.ts` – Enqueue `chat.command` from Foundry
- `conditionEffects.js` – Already had `canTakeActions`, `getAttackModifiers`
- `EBCE-Attack.js` – Macro script (MACROS.md)
