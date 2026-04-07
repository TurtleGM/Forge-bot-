# EBCE Bot – Custom Effect Files

Drop PNG, WebP, JPG, WebM, or GIF files in this folder. When a command fires, the matching effect plays over the target token at **59% opacity** for about 2.5 seconds.

**Extensions tried in order:** `.png`, `.webp`, `.jpg`, `.webm`, `.gif`

**Important:** Foundry does not reliably support GIF for Tile textures. Use **PNG** or **WebP** for best compatibility. If you have .gif files, convert them to .png (e.g. with an online converter or image editor).

---

## Full list – effect filenames

| Effect filename | Command(s) | Target |
|-----------------|------------|--------|
| `attack.png` | !attack | Player being attacked |
| `shield.png` | !shield, !raiseac, !defend | Monster |
| `recharge.png` | !recharge | Monster |
| `heal.png` | !heal, !healminor, !healmid, !healmajor, !healgreater | Each monster healed |
| `rerollsave.png` | !rerollsave, !save, !breaksave | Monster |
| `roar.png` | !roar, !intimidate, !taunt | Monster |
| `savagery.png` | !savagery | Monster |
| `pshield.png` | !pshield, !pshieldplayer, !shieldplayer | Next player in turn |
| `pheal.png` | !pheal, !phealplayers, !healplayers | Each player healed |
| `enrage.png` | !enrage | Next player in turn |
| `refresh.png` | !refresh | Next player in turn |
| `confuse.png` | !confuse | Next player in turn |

---

## Examples

| To add effect for… | Put this file in `effects/` |
|--------------------|----------------------------|
| Monster attack hits player | `attack.png` |
| Monster shields | `shield.png` |
| Monster recharges | `recharge.png` |
| Monster heals | `heal.png` |
| Monster rerolls save | `rerollsave.png` |
| Monster roars | `roar.png` |
| Monster savagery | `savagery.png` |
| Player shield | `pshield.png` |
| Player heal | `pheal.png` |
| Enrage (player attack bonus) | `enrage.png` |
| Refresh (reroll save) | `refresh.png` |
| Confuse (penalty) | `confuse.png` |

---

## Notes

- If a file is missing, the command still runs; no effect is shown.
- **Effect files must exist** in this folder (e.g. `shield.png`) and be included when you deploy to The Forge. Run `Deploy module to Forge.bat` after adding files.
- Enable **Debug** in Module Settings → EBCE D&D BOT to see console messages when an effect file cannot be found.
- Heal commands play the effect on **each** healed token.
- All effects use the same opacity (59%) and duration (~2.5 seconds).
