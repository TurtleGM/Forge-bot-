# How to Add Effects & Sounds to EBCE Bot

## 1. Where to put files

```
foundry-module/ebce-dd-bot/
├── sounds/          ← Audio files (.ogg, .webm)
│   ├── heal-minor.ogg
│   ├── heal-mid.ogg
│   ├── heal-major.ogg
│   ├── heal-greater.ogg
│   ├── attack-hit.ogg
│   ├── attack-miss.ogg
│   ├── shield.ogg
│   └── roar.ogg
├── effects/         ← Optional: animated visuals for Sequencer (.webm)
│   ├── heal-mid.webm
│   └── ...
└── ...
```

These folders are included when you deploy to Forge. Foundry loads them from:

- **Sounds:** `modules/ebce-dd-bot/sounds/<filename>`
- **Effects:** `modules/ebce-dd-bot/effects/<filename>`

---

## 2. Naming conventions

### Sounds

| Name | Command | Notes |
|------|---------|-------|
| `heal-minor.ogg` | !healminor | Soft, small |
| `heal-mid.ogg` | !healmid | Medium |
| `heal-major.ogg` | !healmajor | Strong |
| `heal-greater.ogg` | !healgreater | Full, big |
| `attack-hit.ogg` | Attack hits | Impact |
| `attack-miss.ogg` | Attack misses | Whoosh or miss |
| `shield.ogg` | !shield | Barrier/drum |
| `roar.ogg` | !roar | Growl/roar |

You can add more (e.g. `recharge.ogg`, `rerollsave.ogg`) if you want sounds for those.

### Effects (for Sequencer)

Match the heal tiers: `heal-minor.webm`, `heal-mid.webm`, etc.

---

## 3. Where to add code hooks

| Command | File | Place |
|---------|------|--------|
| **Heal** | `scripts/monsterCommands.js` | After `actor.update(...)` in `runHealFlow`, for each healed token |
| **Attack** | `macros/EBCE-Attack.js` | After `playHitMissAnim()` |
| **Shield** | `scripts/monsterCommands.js` | After `actor.createEmbeddedDocuments(...)` in `runShieldFlow` |
| **Roar** | `scripts/monsterCommands.js` | In `runRoarFlow` (after or with the scale animation) |

---

## 4. Example: playing a sound

```javascript
// Global (everyone hears) — use game.audio (Foundry's AudioHelper)
const src = "modules/ebce-dd-bot/sounds/heal-mid.ogg";
if (game.audio?.play) {
  game.audio.play({ src, volume: 0.7 }, true);  // true = play for all clients
}
```

---

## 5. Deploy to Forge

1. Add your files to `sounds/` (and `effects/` if used)
2. Run `Deploy module to Forge.bat` (or zip `foundry-module\ebce-dd-bot`)
3. Upload via Forge Import Wizard
4. Restart Foundry and reload the world

---

## 6. Getting audio files

- **Freesound.org** – search "heal magic", "sword hit", "roar monster"
- **OpenGameArt.org** – search "spell", "impact"
- Use `.ogg` for best size/quality in Foundry
