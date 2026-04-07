# Condition Effects System

D&D 5e conditions are interpreted for attack modifiers, targeting, and automation. The table snapshot includes each actor's `conditions` array; this system defines how those conditions affect rolls and decisions.

## Files

- **`ebce-bot/src/lib/conditionEffects.ts`** – Condition config and utilities (bot/Node)
- **`foundry-module/ebce-dd-bot/scripts/conditionEffects.js`** – Same logic for Foundry macros

## Condition Config

Each condition in `CONDITION_EFFECTS` may define:

| Property | Meaning |
|----------|---------|
| `whenAttacking` | Modifier on this creature's attack rolls |
| `whenTargeted` | Modifier on attacks against this creature |
| `proneSpecial` | Prone-only: melee within 5 ft = advantage, ranged = disadvantage |
| `cannotSee` | Creature cannot see (affects sight-based targeting) |
| `cannotTakeActions` | Incapacitated-type effects |
| `cannotMove` | Speed 0 (grappled, restrained, etc.) |

## Usage

### Attack Modifiers (bot)

```ts
import { getAttackModifiers } from "./lib/conditionEffects.js";

const attackerConditions = ["Blinded"];  // monster has blinded
const targetConditions = ["Prone", "Restrained"];  // player has prone + restrained

const result = getAttackModifiers(attackerConditions, targetConditions, {
  isRanged: false,
  distanceFt: 5,
  attackerReachFt: 5,
});

// result.net: 0 (advantage from target Restrained, disadvantage from attacker Blinded = cancel)
// result.summary: "normal (+ target Restrained; - Blinded (attacker))"
```

Use `result.net` when rolling: positive = roll with advantage, negative = disadvantage.

### Macros (Foundry)

```js
import { getAttackModifiers, canTakeActions } from "../scripts/conditionEffects.js";

const snapshot = game.modules.get("ebce-dd-bot")?.api?.tableSnapshot;
const monster = snapshot?.nextInTurn;
const player = snapshot?.players?.[0];

if (monster?.firstAttack && player) {
  const mod = getAttackModifiers(
    monster.conditions ?? [],
    player.conditions ?? [],
    { isRanged: false, distanceFt: 5, attackerReachFt: monster.firstAttack.reach ?? 5 }
  );
  console.log(`Attack modifier: ${mod.summary}`);
}
```

### Helper Functions

- **`getAttackModifiers(attackerConds, targetConds, context)`** – Advantage/disadvantage for an attack
- **`canTakeActions(conditions)`** – False if incapacitated/stunned/etc.
- **`canSee(conditions)`** – False if blinded
- **`canMove(conditions)`** – False if grappled/restrained
- **`normalizeConditionId(name)`** – Map "Grappled" or "grappled" to canonical id

## Adding New Conditions

1. Add the condition to `CONDITION_EFFECTS` in both `conditionEffects.ts` and `conditionEffects.js`.
2. Use the canonical id (lowercase, e.g. `restrained`).
3. Set the appropriate flags (`whenAttacking`, `whenTargeted`, etc.) per D&D 5e rules.

## Snapshot Output

When the current turn is a monster, the formatted snapshot includes a **Targeting (condition modifiers)** section:

```
Targeting (condition modifiers):
  Aural Hunter vs Andrew → normal
  Aural Hunter vs Bella → advantage (target Prone (melee within 5 ft))
```

This shows how conditions would affect attacks before you proceed with dice or automation.
