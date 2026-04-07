/**
 * EBCE.Attack-Native macro - Uses dnd5e's native item.use() instead of manual rolls.
 * Paste into Foundry Macro (Script type).
 *
 * This hijacks the same API that clicking an attack on the sheet uses:
 * - Opens the attack roll dialog (advantage/normal/disadvantage)
 * - Uses the monster's built-in to-hit and damage formulas
 * - Chat card will have "Roll Damage" for the GM to click (or we may automate later)
 *
 * Requires: monsterId, monsterName, attackName, targetId, targetName, advantage, disadvantage
 */
const ctx = typeof context === "object" ? context : {};
const {
  monsterId,
  monsterName,
  attackName,
  targetId,
  targetName,
  advantage,
  disadvantage,
} = ctx;

// Resolve actor from world, scene, or token (handles unlinked/scene actors)
function getActor(actorId, tokenId) {
  let a = game.actors?.get(actorId);
  if (a) return a;
  if (canvas?.scene?.actors?.get) a = canvas.scene.actors.get(actorId);
  if (a) return a;
  if (tokenId && canvas?.tokens?.placeables) {
    const tok = canvas.tokens.placeables.find((t) => t.id === tokenId || t.document?.id === tokenId);
    if (tok?.actor) return tok.actor;
  }
  const tok = canvas.tokens?.placeables?.find((t) => t.actor?.id === actorId);
  return tok?.actor ?? null;
}

const monster = getActor(monsterId, ctx.tokenId);
const targetActor = getActor(targetId);
if (!monster) {
  ChatMessage.create({ content: "<em>EBCE Attack: Could not find monster actor.</em>" });
  return;
}

// Find the weapon item by name
const item = monster.items?.find(
  (i) => i.type === "weapon" && (i.name === attackName || attackName === "Attack" || !attackName)
);
if (!item) {
  ChatMessage.create({
    content: `<em>EBCE Attack: No weapon "${attackName ?? "Attack"}" found on ${monsterName}.</em>`,
  });
  return;
}

// dnd5e v4: items have system.activities. Use specific activity or first attack.
let target = item;
if (item.system?.activities) {
  const acts = item.system.activities;
  const byName = typeof acts.getName === "function" ? acts.getName(attackName ?? item.name) : null;
  const byType = typeof acts.getByType === "function" ? acts.getByType("attack")?.[0] : null;
  target = byName ?? byType ?? item;
}

// Optional: select monster and target tokens so the native flow applies damage correctly
const placeables = canvas?.tokens?.placeables ?? [];
const monsterToken = ctx.tokenId
  ? placeables.find((t) => t.document?.id === ctx.tokenId)
  : placeables.find((t) => t.actor?.id === monsterId);
const targetToken = placeables.find((t) => t.actor?.id === targetId);
if (monsterToken?.control) {
  monsterToken.control({ releaseOthers: false });
}
if (targetToken?.setTarget) {
  targetToken.setTarget(true);
}

// Create a synthetic click event (some flows check event.altKey for advantage, etc.)
const event = new PointerEvent("click", {
  bubbles: true,
  cancelable: true,
  // altKey = advantage, ctrlKey = disadvantage (dnd5e convention may vary)
  altKey: Boolean(advantage && !disadvantage),
  ctrlKey: Boolean(disadvantage && !advantage),
});

try {
  await target.use({ event, legacy: false });
  ChatMessage.create({
    content: `<em>EBCE Attack: ${monsterName} used ${item.name} vs ${targetName}. Check the chat for roll & damage.</em>`,
  });
} catch (err) {
  console.error("EBCE Attack-Native:", err);
  ChatMessage.create({
    content: `<em>EBCE Attack: Native use failed: ${err?.message ?? err}. Fall back to EBCE.Attack macro.</em>`,
  });
}
