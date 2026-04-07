# EBCE Bot: Effects & Sounds Guide

How to add visual effects and sounds to commands (!attack, !heal, !shield, etc.).

---

## Current State

| Command | Current FX |
|---------|------------|
| **Attack** | Token pulse; target flashes red (hit) or gray (miss) |
| **Heal** | None (chat message only) |
| **Shield** | Active effect (+AC); no visual/sound |
| **Recharge** | Dice roll to chat; no FX |
| **Reroll Save** | Dice roll to chat; no FX |
| **Roar** | Token scale pulse; random flavor text |

---

## Option A: Built-in Foundry Only (No Extra Modules)

**Pros:** No dependencies, works everywhere  
**Cons:** Limited visuals, you supply sound files

### Sounds

Foundry can play sounds in several ways:

1. **Global sound** (everyone hears the same):
   ```javascript
   // game.audio = Foundry's AudioHelper; second param = play for all clients
   game.audio?.play({ src: "modules/ebce-dd-bot/sounds/heal-minor.ogg", volume: 0.8 }, true);
   ```

2. **Positional sound** (emitted at a token position) — Foundry v12+:
   ```javascript
   if (canvas?.sounds?.playAtPosition) {
     const origin = token.center ?? { x: token.x, y: token.y };
     await canvas.sounds.playAtPosition("modules/ebce-dd-bot/sounds/heal.ogg", origin, 30);
   } else {
     game.audio?.play({ src: "modules/ebce-dd-bot/sounds/heal.ogg", volume: 0.8 }, true);
   }
   ```

Put files in `foundry-module/ebce-dd-bot/sounds/`. See **SETUP-EFFECTS-SOUNDS.md** for folder layout, naming, and integration steps.

Paths in Foundry: `modules/ebce-dd-bot/sounds/<filename>` (e.g. `heal-mid.ogg`).

Free sources: Freesound.org, OpenGameArt.org.

### Visuals (Built-in)

- **Token tint:** `token.document.update({ "texture.tint": 0x00FF00 })` — green flash for heal
- **Token scale:** `token.animate({ texture: { scaleX: 1.2, scaleY: 1.2 } })` — pulse (already used for attack/roar)
- **Sequenced tint:** flash green briefly, then reset

---

## Option B: Sequencer Module (Recommended for Rich FX)

**Sequencer** is the usual way to chain effects in Foundry.

Install: [Sequencer](https://foundryvtt.com/packages/sequencer) by otigon

### Basic Sequencer Usage

```javascript
// Heal effect at token
await new Sequence()
  .effect()
    .file("path/to/heal-effect.webm")  // or JB2A path
    .atLocation(token)
    .scale(0.5)
  .sound()
    .file("sounds/heal-mid.ogg")
    .atLocation(token)
  .play();
```

### Sounds in Sequencer

- `.sound().file("path").atLocation(token)` — plays at token
- Can chain multiple effects and sounds with `.wait()` and `.delay()`

---

## Option C: JB2A Animated Assets (Premium-Looking FX)

**JB2A** provides spell/effect animations (heal beams, fire, hits, etc.).

- **Free:** [JB2A - Free](https://foundryvtt.com/packages/JB2A_DnD5e)
- **Patreon:** More variants and polish

Paths look like:
- `jb2a.heal.cure_wounds.400`
- `jb2a.impact.generic.orange`

Requires **Sequencer** (or **Token Magic FX**). Works well with **Automated JB2A Animations**.

---

## Implementation Steps

### 1. Add Sound Files

1. Create `foundry-module/ebce-dd-bot/sounds/`
2. Add: `heal-minor.ogg`, `heal-mid.ogg`, `heal-major.ogg`, `heal-greater.ogg`, `attack-hit.ogg`, `attack-miss.ogg`, `shield.ogg`, `roar.ogg`
3. In `module.json`, list the sounds or reference them by path: `modules/ebce-dd-bot/sounds/heal-mid.ogg`

### 2. Create a Shared FX Helper

Add `scripts/effectsHelper.js` that:

- Detects if Sequencer is available (`game.modules.get("sequencer")?.active`)
- Exposes:
  - `playHealEffect(tokens, tier)` — minor/mid/major/greater
  - `playAttackEffect(attackerToken, targetToken, hit)`
  - `playShieldEffect(token)`
  - `playRoarEffect(token)`
- Falls back to built-in `token.animate` + `AudioHelper.play` when Sequencer is not present

### 3. Wire Into Flows

| Flow | Where to Call |
|------|---------------|
| **Heal** | `monsterCommands.js` → `runHealFlow` after HP updates |
| **Attack** | `EBCE-Attack.js` macro — already has animations; add sounds |
| **Shield** | `monsterCommands.js` → `runShieldFlow` after effect creation |
| **Roar** | `monsterCommands.js` → `runRoarFlow` — add sound |
| **Recharge** | `runRechargeFlow` — optional sparkle + sound |
| **Reroll Save** | `runRerollSaveFlow` — optional dice/success sound |

### 4. Heal-Specific: Per-Target Effects

Heal affects multiple monsters. Options:

- **Sequencer:** Loop over healed tokens, play effect + sound at each
- **Built-in:** `token.animate` green tint pulse on each healed token

### 5. Tiered Heal Intensity

Map tier → effect strength:

| Tier   | Sound   | Visual                          |
|--------|---------|---------------------------------|
| Minor  | Soft    | Small green glow, short duration |
| Mid    | Medium  | Medium glow                     |
| Major  | Strong  | Large glow, longer              |
| Greater| Epic   | Full heal burst, longest        |

---

## Quick Start: Minimal Addition (No Modules)

1. Add `sounds/` with at least `heal-mid.ogg` and `attack-hit.ogg`
2. In `runHealFlow`, after HP updates:
   - Get token for each healed combatant
   - `game.audio?.play({ src: "modules/ebce-dd-bot/sounds/heal-mid.ogg", volume: 0.7 }, true)`
   - Optional: brief green tint on each healed token
3. In `EBCE-Attack.js`, after hit/miss:
   - `game.audio?.play({ src: "modules/ebce-dd-bot/sounds/attack-hit.ogg", volume: 0.8 }, true)` on hit
   - Or use `attack-miss.ogg` on miss

---

## Optional Module Dependencies

If you want richer effects, add to `module.json`:

```json
"relationships": {
  "recommends": [
    { "id": "sequencer", "reason": "Enables animated spell/effect sequences" }
  ],
  "optional": [
    { "id": "JB2A_DnD5e", "reason": "Premium heal/attack animations (free version)" }
  ]
}
```

The FX helper should check for these and gracefully fall back when they’re not installed.
