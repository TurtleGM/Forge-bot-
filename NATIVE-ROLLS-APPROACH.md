# Hijacking the Native Roll System

## The Idea

When you click an attack on a monster sheet in Foundry:
1. The click triggers a handler
2. That handler calls the **same underlying API** we want to use
3. The system opens the roll dialog (advantage/normal/disadvantage)
4. The roll uses the monster's baked-in modifiers and damage
5. The chat card appears with a "Roll Damage" button
6. Clicking damage uses the same native flow

**We don't simulate UI clicks.** We call the same JavaScript methods the click handlers call.

## API Found (dnd5e 5.3.x)

From `module/documents/macro.mjs`:

```js
export function rollItem(itemName, { activityName, event }={}) {
  let target = getMacroTarget(itemName, "Item");
  if ( activityName ) target = target?.system.activities?.getName(activityName);
  return target?.use({ event, legacy: false });
}
```

- **Item** and **Activity** both have `use({ event, legacy: false })`
- `getMacroTarget` uses `ChatMessage.getSpeaker()` to find the actor (selected token or speaker)
- When `activityName` is provided, we use that specific activity; otherwise the whole item
- The system's hotbar macro for "Use Item" generates: `dnd5e.documents.macro.rollItem("Claws", { event })`

## Approach for EBCE

1. **Get the monster:** `game.actors.get(monsterId)` (we have explicit monsterId)
2. **Get the item:** `monster.items.find(i => i.type === "weapon" && i.name === attackName)`
3. **Get the activity (optional):** `item.system.activities?.getName(attackName)` or `getByType("attack")[0]` for first attack
4. **Call use():** `await (activity ?? item).use({ event: new PointerEvent("click"), legacy: false })`
5. **Token selection:** The native flow may expect a selected attacker and targeted defender. We can try selecting both tokens before calling use(), so the attack dialog and damage application target correctly.

## Caveats

- **Dialog:** The native flow may open the attack configuration dialog (advantage/disadvantage). We can pass our `advantage`/`disadvantage` later if the API supports it; for now the GM may need to click through.
- **Damage:** After the attack roll, a chat message appears with "Roll Damage". The system applies damage when that's clicked. We could potentially call the damage activity's use() programmatically once we find how—or the GM clicks it.
- **Speaker:** If the system needs `ChatMessage.getSpeaker()`, we could create a temporary chat message with the monster as speaker before calling use().

## Why This Is Better

| Our current approach | Native approach |
|----------------------|-----------------|
| Parse formulas from description | Uses baked-in formulas |
| Manual Roll() + update HP | System handles damage application |
| We maintain damage types, crits, etc. | System handles everything |
| Breaks when dnd5e changes structure | We call the same API they use |
