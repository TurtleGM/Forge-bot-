# EBCE D&D BOT – Test Macros

Create these macros in Foundry (**Macro Directory** → **Create Macro**). Set **Type** to **Script** and paste the code below.

---

## EBCE.TableReport

**Name:** `EBCE.TableReport`

Runs on `!table`, `!next`, `!status`. Gathers combat state, posts a report to chat, and stores the snapshot for other macros.

```javascript
const api = game.modules.get("ebce-dd-bot")?.api;
if (!api?.gatherTableSnapshot) {
  ChatMessage.create({ content: "EBCE Table Reader not loaded." });
  return;
}

const snapshot = api.gatherTableSnapshot();
api.tableSnapshot = snapshot;

let msg = "<h3>EBCE Table Report</h3>";
msg += `<p><strong>Combat:</strong> ${snapshot.hasCombat ? `Round ${snapshot.round}, Turn ${snapshot.turn}` : "None"}</p>`;
msg += `<p><strong>On table:</strong> ${snapshot.counts.players} player(s), ${snapshot.counts.monsters} monster(s)</p>`;

if (snapshot.hasCombat && snapshot.turnOrder.length) {
  msg += "<p><strong>Turn order:</strong></p><ul>";
  snapshot.turnOrder.forEach((c, i) => {
    const mark = i === snapshot.turn ? " ← NEXT" : "";
    msg += `<li>${c.name} (${c.isMonster ? "monster" : "player"})${mark}</li>`;
  });
  msg += "</ul>";
}

if (snapshot.nextInTurn) {
  const n = snapshot.nextInTurn;
  msg += `<p><strong>Current turn:</strong> ${n.name} (${n.isMonster ? "Monster" : "Player"})</p>`;
  msg += `<p>HP: ${n.hp.value}/${n.hp.max}, AC: ${n.ac}</p>`;
  if (n.firstAttack) {
    msg += `<p>Attack 1: ${n.firstAttack.name} (${n.firstAttack.formula || "—"}, +${n.firstAttack.attackBonus} to hit)</p>`;
  }
}

if (snapshot.monsters.length) {
  msg += "<p><strong>Monsters:</strong></p><ul>";
  snapshot.monsters.forEach((m) => {
    msg += `<li>${m.name} | HP ${m.hp.value}/${m.hp.max} | AC ${m.ac} | Attacks: ${m.attacks.map((a) => a.name).join(", ")}</li>`;
  });
  msg += "</ul>";
}

if (snapshot.players.length) {
  msg += "<p><strong>Players:</strong></p><ul>";
  snapshot.players.forEach((p) => {
    msg += `<li>${p.name} | HP ${p.hp.value}/${p.hp.max} | AC ${p.ac}</li>`;
  });
  msg += "</ul>";
}

ChatMessage.create({ content: msg });
```

---

## EBCE.BotCommand (placeholder)

**Name:** `EBCE.BotCommand`

Handles other `!` commands. Keep minimal for now:

```javascript
// context: { command, user, args }
const { command, user } = context || {};
ChatMessage.create({
  content: `EBCE Bot received !${command} from ${user}. Add your logic here.`,
});
```

---

## Using the stored snapshot in other macros

```javascript
const snapshot = game.modules.get("ebce-dd-bot")?.api?.tableSnapshot;
if (!snapshot) {
  ui.notifications.warn("Run !table first to gather data.");
  return;
}

// Examples:
// snapshot.nextMonster   – monster next in turn
// snapshot.nextPlayer    – player next in turn
// snapshot.monsters      – all monsters in combat
// snapshot.players       – all players in combat
// snapshot.firstAttack   – first attack of next combatant
```

---

## EBCE.Attack

**Name:** `EBCE.Attack`

Runs when `!attack` is triggered. Rolls the monster's attack against a chosen target, compares to AC, rolls damage on hit, and updates HP. Called by the EBCE bridge with attack context.

**Context (from bridge):** `monsterId`, `monsterName`, `attackName`, `targetId`, `targetName`, `targetAC`, `advantage`, `disadvantage`, `tokenId`

This is the **default** attack macro used by `!attack`. It rolls dice and applies damage. Paste from `macros/EBCE-Attack.js`.

```javascript
const ctx = typeof context === "object" ? context : {};
const {
  monsterId,
  monsterName,
  attackName,
  attackFormula,
  attackBonus,
  targetId,
  targetName,
  targetAC,
  advantage,
  disadvantage,
  tokenId,
} = ctx;

// Resolve actor from world, scene, or token (handles unlinked/scene actors)
function getActor(actorId, tokId) {
  let a = game.actors?.get(actorId);
  if (a) return a;
  if (canvas?.scene?.actors?.get) a = canvas.scene.actors.get(actorId);
  if (a) return a;
  if (tokId && canvas?.tokens?.placeables) {
    const tok = canvas.tokens.placeables.find((t) => t.id === tokId || t.document?.id === tokId);
    if (tok?.actor) return tok.actor;
  }
  const tok = canvas.tokens?.placeables?.find((t) => t.actor?.id === actorId);
  return tok?.actor ?? null;
}

const monster = getActor(monsterId, tokenId);
const target = getActor(targetId);
if (!monster || !target) {
  ChatMessage.create({ content: `<em>EBCE Attack: Could not find actor.</em>` });
  return;
}

const attackItem = monster.items?.find((i) => i.type === "weapon" && (i.name === attackName || attackName === "Attack" || !attackName));
const bonus = attackBonus ?? (attackItem ? Number(attackItem.system?.attackBonus ?? 0) : 0);
const displayName = attackItem?.name ?? attackName ?? "Attack";

const attackDice = advantage && !disadvantage ? "2d20kh1" : disadvantage && !advantage ? "2d20kl1" : "1d20";
const attackRoll = new Roll(`${attackDice} + ${bonus}`);
await attackRoll.evaluate();

const total = attackRoll.total;
const hit = total >= (targetAC ?? 10);

let msg = `<div class="ebce-attack"><strong>${monsterName}</strong> attacks <strong>${targetName}</strong> with ${displayName}: `;
msg += `${attackRoll.formula} = <strong>${total}</strong> vs AC ${targetAC}. `;

if (hit) {
  let damageFormula = attackFormula;
  if (!damageFormula && attackItem) {
    const sys = attackItem.system || {};
    const dmg = sys.damage || {};
    const parts = dmg.parts || [];
    const formulas = parts.map((p) => (Array.isArray(p) ? p[0] : String(p))).filter(Boolean);
    damageFormula = formulas[0] || sys.description?.value?.match?.(/\[\[\/damage\s+(.+?)(?:\s+type=|\]\])/)?.[1]?.trim?.() || dmg.value;
  }
  damageFormula = damageFormula || "1d4";

  const damageRoll = new Roll(damageFormula);
  await damageRoll.evaluate();
  const dmgTotal = damageRoll.total;

  const hp = target.system?.attributes?.hp;
  const oldVal = hp?.value ?? 0;
  const newVal = Math.max(0, oldVal - dmgTotal);
  await target.update({ "system.attributes.hp.value": newVal });

  msg += `<strong>HIT!</strong> Damage: ${damageFormula} = <strong>${dmgTotal}</strong>. ${targetName} ${oldVal} → ${newVal} HP.</div>`;
} else {
  msg += `<strong>MISS!</strong></div>`;
}

ChatMessage.create({ content: msg });
```

---

## EBCE.Attack-Native (optional – uses dnd5e native rolls)

**Name:** `EBCE.Attack-Native`

Alternative attack macro that **calls the same API** the monster sheet uses when you click an attack. Uses `item.use()` / `activity.use()` so rolls come from the system’s built‑in formulas and damage application.

**To try it:** Create this macro, then in `main.js` change `runMacroByName("EBCE.Attack", ...)` to `runMacroByName("EBCE.Attack-Native", ...)`.

**Pros:** Native roll dialog, proper damage types, crits, HP updates via the system.  
**Cons:** May open an attack dialog; “Roll Damage” may need a manual click unless we automate it later.

See `NATIVE-ROLLS-APPROACH.md` for details.

```javascript
// See: foundry-module/ebce-dd-bot/macros/EBCE-Attack-Native.js
// Paste the contents of that file into the macro.
```

---

## EBCE.ChannelPoint (placeholder)

**Name:** `EBCE.ChannelPoint`

For channel point redemptions. Fill in later:

```javascript
const { rewardId, user, input } = context || {};
ChatMessage.create({
  content: `Channel point redeemed by ${user}: reward ${rewardId}${input ? ` — ${input}` : ""}`,
});
```
