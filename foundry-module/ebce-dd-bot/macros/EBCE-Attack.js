/**
 * EBCE.Attack macro - paste into Foundry Macro (Script type)
 * Rolls monster attack vs target, compares to AC, rolls damage on hit, updates HP.
 */
// Foundry may pass scope as "scope" or "context"
const ctx = (typeof scope === "object" && scope) ? scope : (typeof context === "object" && context) ? context : {};
const {
  actor: passedMonster,
  target: passedTarget,
  token: monsterTokenDoc,
  targetToken: targetTokenDoc,
  targetTokenId,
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

// Fallback: resolve actor from token or world
function getActor(actorId, tokId) {
  if (actorId && canvas?.tokens?.placeables) {
    const tok = canvas.tokens.placeables.find((t) => (t.document?.id ?? t.id) === tokId || t.actor?.id === actorId);
    if (tok?.actor) return tok.actor;
  }
  let a = game.actors?.get(actorId);
  if (a) return a;
  if (canvas?.scene?.actors?.get) a = canvas.scene.actors.get(actorId);
  return a ?? null;
}

const monster = passedMonster ?? getActor(monsterId, tokenId);
const target = passedTarget ?? getActor(targetId);
if (!monster || !target) {
  ChatMessage.create({ content: "<em>EBCE Attack: Could not find actor.</em>" });
  return;
}

const attackItem = monster.items?.find((i) => i.type === "weapon" && (i.name === attackName || attackName === "Attack" || !attackName));
const bonus = attackBonus ?? (attackItem ? Number(attackItem.system?.attackBonus ?? 0) : 0);
const displayName = attackItem?.name ?? attackName ?? "Attack";

// Get token placeables for animations
function getTokenPlaceable(tokenDocOrId) {
  if (!canvas?.tokens?.placeables) return null;
  const id = typeof tokenDocOrId === "string" ? tokenDocOrId : tokenDocOrId?.id ?? tokenDocOrId?.document?.id;
  if (!id) return null;
  return canvas.tokens.placeables.find((t) => (t.document?.id ?? t.id) === id) ?? null;
}
const monsterTokenPl = getTokenPlaceable(monsterTokenDoc ?? tokenId);
const targetTokenPl = getTokenPlaceable(targetTokenDoc ?? targetTokenId) ?? (target ? canvas.tokens.placeables.find((t) => t.actor?.id === target.id) : null);

if (game.settings.get("ebce-dd-bot", "debug")) {
  if (!monsterTokenPl) console.debug("EBCE Attack: monster token placeable not found for animations", { tokenId, monsterTokenDoc: monsterTokenDoc?.id });
  if (!targetTokenPl) console.debug("EBCE Attack: target token placeable not found for animations", { targetTokenId, targetTokenDoc: targetTokenDoc?.id });
}

// Simple animations: attack = monster pulses; hit = target flashes red; miss = target flashes gray
async function playAttackAnim() {
  if (!monsterTokenPl?.animate) return;
  try {
    const opts = { duration: 150 };
    await monsterTokenPl.animate({ texture: { scaleX: 1.2, scaleY: 1.2 } }, opts);
    await monsterTokenPl.animate({ texture: { scaleX: 1, scaleY: 1 } }, opts);
  } catch (_) { /* ignore if animate not supported */ }
}
async function playHitMissAnim(isHit) {
  if (!targetTokenPl?.document) return;
  try {
    const tint = isHit ? 0xFF3333 : 0xAAAAAA;
    const orig = targetTokenPl.document.texture?.tint ?? 0xFFFFFF;
    await targetTokenPl.document.update({ "texture.tint": tint });
    await new Promise((r) => setTimeout(r, 180));
    await targetTokenPl.document.update({ "texture.tint": orig });
  } catch (_) { /* ignore */ }
}

// Roll attack
const attackDice = advantage && !disadvantage ? "2d20kh1" : disadvantage && !advantage ? "2d20kl1" : "1d20";
const attackRoll = new Roll(`${attackDice} + ${bonus}`);
await attackRoll.evaluate();

const total = attackRoll.total;
const hit = total >= (targetAC ?? 10);

// Play attack animation
playAttackAnim();

// Post attack roll to chat (triggers Dice So Nice)
const speaker = ChatMessage.getSpeaker({ actor: monster });
await attackRoll.toMessage({
  speaker,
  flavor: `${monsterName} attacks ${targetName} with ${displayName}`
});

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

  // Post damage roll to chat (triggers Dice So Nice)
  await damageRoll.toMessage({
    speaker,
    flavor: `Damage to ${targetName}`
  });

  // Hit animation on target
  await playHitMissAnim(true);

  try {
    const Ah = game.audio?.constructor;
    if (typeof Ah?.play === "function") Ah.play({ src: "modules/ebce-dd-bot/sounds/attack-hit.ogg", volume: 0.8, channel: "interface", autoplay: true, loop: false }, true);
  } catch (_) {}

  msg += `<strong>HIT!</strong> Damage: ${damageFormula} = <strong>${dmgTotal}</strong>. ${targetName} ${oldVal} → ${newVal} HP.</div>`;
} else {
  await playHitMissAnim(false);
  try {
    const Ah = game.audio?.constructor;
    if (typeof Ah?.play === "function") Ah.play({ src: "modules/ebce-dd-bot/sounds/attack-miss.ogg", volume: 0.8, channel: "interface", autoplay: true, loop: false }, true);
  } catch (_) {}
  msg += `<strong>MISS!</strong></div>`;
}

ChatMessage.create({ content: msg });
