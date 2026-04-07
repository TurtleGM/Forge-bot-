/**
 * EBCE D&D BOT - Monster-only commands
 * shield, recharge, heal, rerollsave, roar
 * All require nextAttackInTurn to be a monster.
 */

import { playEffectOverToken } from "./effectOverlay.js";
import { getChatterAttribution } from "./chatterFlavor.js";
import { playModuleSound } from "./soundPlayer.js";

const MODULE_ID = "ebce-dd-bot";
const SHIELD_FLAG = "ebceShield";
const SAVAGERY_FLAG = "ebceSavagery";

/**
 * Get the attack monster from snapshot. Returns null if no monster.
 * @param {Object} s - api.tableSnapshot
 */
export function getAttackMonster(s) {
  const monster = s?.nextAttackInTurn ?? s?.nextInTurn;
  if (!monster?.isMonster) return null;
  return monster;
}

/**
 * Shield / Raise AC - temporary AC bonus for N rounds
 * !shield [bonus] [rounds]  e.g. !shield 2 3 = +2 AC for 3 rounds
 */
export async function runShieldFlow(payload, s, combat) {
  const monster = getAttackMonster(s);
  if (!monster) {
    await ChatMessage.create({ content: "<em>EBCE Shield: No monster in combat.</em>" });
    return false;
  }
  if (game.settings.get(MODULE_ID, "debug")) {
    const poolSize = s?.monsters?.length ?? 0;
    console.debug("EBCE D&D BOT | !shield target selection", {
      monsterPoolSize: poolSize,
      chosenMonster: monster.name,
      selectionMethod: "initiative (next monster in turn)",
    });
  }
  const p = payload?.payload ?? {};
  const args = p.args ?? [];
  const bonus = Math.max(1, parseInt(args[0], 10) || 2);
  const rounds = Math.max(1, parseInt(args[1], 10) || 2);

  const combatant = s?.nextAttackCombatant ?? null;
  const actor = combatant?.actor ?? game.actors?.get(monster.id);
  if (!actor) {
    await ChatMessage.create({ content: "<em>EBCE Shield: Could not find monster actor.</em>" });
    return false;
  }

  const startRound = combat?.round ?? game.combat?.round ?? 0;
  const effectData = {
    name: `EBCE Shield (+${bonus} AC)`,
    icon: "icons/svg/shield.svg",
    origin: actor.uuid,
    duration: { startRound, rounds },
    changes: [
      { key: "system.attributes.ac.bonus", mode: CONST.ACTIVE_EFFECT_MODES.ADD, value: `+${bonus}` },
    ],
    flags: { [MODULE_ID]: { [SHIELD_FLAG]: true, bonus, rounds } },
  };
  await actor.createEmbeddedDocuments("ActiveEffect", [effectData]);

  const attribution = getChatterAttribution(payload, "shield");
  await ChatMessage.create({
    content: `<em><strong>${monster.name}</strong> braces for impact! +${bonus} AC for ${rounds} round(s). The bonus is shown on the table and will expire automatically.</em>${attribution}`,
  });

  const tok = combatant?.token?.object ?? combatant?.token?.document ?? combatant?.token;
  if (tok) playEffectOverToken(tok, "shield");
  playModuleSound("shield");
}

/**
 * Savagery - +4 to the next attack and +1d8 damage. Lasts 1 round.
 * !savagery
 */
export async function runSavageryFlow(payload, s, combat) {
  const monster = getAttackMonster(s);
  if (!monster) {
    await ChatMessage.create({ content: "<em>EBCE Savagery: No monster in combat.</em>" });
    return false;
  }
  if (game.settings.get(MODULE_ID, "debug")) {
    const poolSize = s?.monsters?.length ?? 0;
    console.debug("EBCE D&D BOT | !savagery target selection", {
      monsterPoolSize: poolSize,
      chosenMonster: monster.name,
      selectionMethod: "initiative (next monster in turn)",
    });
  }
  const combatant = s?.nextAttackCombatant ?? null;
  const actor = combatant?.actor ?? game.actors?.get(monster.id);
  if (!actor) {
    await ChatMessage.create({ content: "<em>EBCE Savagery: Could not find monster actor.</em>" });
    return false;
  }

  const startRound = combat?.round ?? game.combat?.round ?? 0;
  const effectData = {
    name: "EBCE Savagery (+4 attack, +1d8 damage)",
    icon: "icons/svg/sword.svg",
    origin: actor.uuid,
    duration: { startRound, rounds: 1 },
    changes: [
      { key: "system.bonuses.mwak.attack", mode: CONST.ACTIVE_EFFECT_MODES.ADD, value: "+4" },
      { key: "system.bonuses.rwak.attack", mode: CONST.ACTIVE_EFFECT_MODES.ADD, value: "+4" },
      { key: "system.bonuses.msak.attack", mode: CONST.ACTIVE_EFFECT_MODES.ADD, value: "+4" },
      { key: "system.bonuses.rsak.attack", mode: CONST.ACTIVE_EFFECT_MODES.ADD, value: "+4" },
      { key: "system.bonuses.mwak.damage", mode: CONST.ACTIVE_EFFECT_MODES.ADD, value: "1d8" },
      { key: "system.bonuses.rwak.damage", mode: CONST.ACTIVE_EFFECT_MODES.ADD, value: "1d8" },
      { key: "system.bonuses.msak.damage", mode: CONST.ACTIVE_EFFECT_MODES.ADD, value: "1d8" },
      { key: "system.bonuses.rsak.damage", mode: CONST.ACTIVE_EFFECT_MODES.ADD, value: "1d8" },
    ],
    flags: { [MODULE_ID]: { [SAVAGERY_FLAG]: true } },
  };
  await actor.createEmbeddedDocuments("ActiveEffect", [effectData]);

  const attribution = getChatterAttribution(payload, "savagery");
  await ChatMessage.create({
    content: `<em><strong>${monster.name}</strong> enters a savage frenzy! +4 to hit and +1d8 damage on their next attack.</em>${attribution}`,
  });

  const tok = combatant?.token?.object ?? combatant?.token?.document ?? combatant?.token;
  if (tok) playEffectOverToken(tok, "savagery");
}

/**
 * Recharge - roll 1d6 for abilities with Recharge 5–6 (or 6)
 * Finds items with uses.recovery or recharge in description.
 */
export async function runRechargeFlow(payload, s, combat) {
  const monster = getAttackMonster(s);
  if (!monster) {
    await ChatMessage.create({ content: "<em>EBCE Recharge: No monster in combat.</em>" });
    return false;
  }
  if (game.settings.get(MODULE_ID, "debug")) {
    const poolSize = s?.monsters?.length ?? 0;
    console.debug("EBCE D&D BOT | !recharge target selection", {
      monsterPoolSize: poolSize,
      chosenMonster: monster.name,
      selectionMethod: "initiative (next monster in turn)",
    });
  }
  const combatant = s?.nextAttackCombatant ?? null;
  const actor = combatant?.actor ?? game.actors?.get(monster.id);
  if (!actor?.items) {
    await ChatMessage.create({ content: "<em>EBCE Recharge: Could not find monster.</em>" });
    return false;
  }

  const rechargeables = actor.items.filter((item) => {
    const desc = item.system?.description?.value ?? "";
    const uses = item.system?.uses ?? {};
    const hasRecharge = /recharge\s+(\d)(?:\s*[-–]\s*(\d))?/i.test(desc) ||
      (uses.recovery && (uses.max === 1 || uses.spent > 0));
    return hasRecharge;
  });

  if (rechargeables.length === 0) {
    await ChatMessage.create({ content: `<em>${monster.name} has no abilities that need recharging.</em>` });
    return;
  }

  const roll = new Roll("1d6");
  await roll.evaluate();
  const total = roll.total ?? 0;
  const speaker = ChatMessage.getSpeaker({ actor });
  await roll.toMessage({ speaker, flavor: `Recharge roll for ${monster.name}` });

  const recharged = [];
  for (const item of rechargeables) {
    const desc = item.system?.description?.value ?? "";
    const match = desc.match(/recharge\s+(\d)(?:\s*[-–]\s*(\d))?/i);
    const threshold = match ? parseInt(match[1], 10) : 5;
    if (total >= threshold) {
      await item.update({ "system.uses.spent": 0 });
      recharged.push(item.name);
    }
  }

  let msg = `<em><strong>${monster.name}</strong> recharge: 1d6 = <strong>${total}</strong>. `;
  if (recharged.length > 0) {
    msg += `<strong>Recharged:</strong> ${recharged.join(", ")}.</em>`;
  } else {
    msg += `No abilities recharged this turn.</em>`;
  }
  const rechargeAttribution = getChatterAttribution(payload, "recharge");
  await ChatMessage.create({ content: msg + rechargeAttribution });

  const tok = combatant?.token?.object ?? combatant?.token?.document ?? combatant?.token;
  if (tok) playEffectOverToken(tok, "recharge");
  playModuleSound("recharge");
}

/** Heal pool amounts by tier. All monsters share the pool; distributed by max HP (high-HP get more). */
const HEAL_POOLS = {
  minor: 10,
  mid: 25,
  major: 50,
  greater: 100,
};

/**
 * Heal - tiered pools distributed to ALL monsters. Higher max-HP monsters get a larger share.
 * Works with combatants directly so each token gets healed (handles unlinked tokens with per-token HP).
 * Commands: !heal minor, !heal mid, !heal major, !heal greater (or !healminor, !healmid, etc.)
 */
export async function runHealFlow(payload, s, combat) {
  const { getCombatantsInOrder, isMonster } = await import("./tableReader.js");

  const combatants = combat ? getCombatantsInOrder(combat) : [];
  const monsterCombatants = combatants.filter((c) => c.token && isMonster(c.actor));
  if (monsterCombatants.length === 0) {
    await ChatMessage.create({ content: "<em>EBCE Heal: No monsters in combat.</em>" });
    return false;
  }
  if (game.settings.get(MODULE_ID, "debug")) {
    console.debug("EBCE D&D BOT | !heal target selection", {
      monsterPoolSize: monsterCombatants.length,
      selectionMethod: "all monsters (no single target)",
    });
  }
  const p = payload?.payload ?? {};
  const msg = String(p.message ?? p.command ?? "").toLowerCase();
  let tier = (p.args?.[0] ?? "").toLowerCase().trim();
  if (!tier) {
    const splitMatch = msg.match(/!?heal\s+(\w+)/);
    if (splitMatch) tier = splitMatch[1];
    else {
      const compoundMatch = msg.match(/heal(minor|mid|major|greater)/);
      if (compoundMatch) tier = compoundMatch[1];
    }
  }

  let poolAmount = parseInt(p.input, 10) || parseInt(p.amount, 10);
  if (!poolAmount && tier) poolAmount = HEAL_POOLS[tier] ?? null;
  if (!poolAmount && (p.event === "channel.redeem" || payload?.event === "channel.redeem")) {
    try {
      const res = await fetch(`${game.settings.get(MODULE_ID, "botUrl")}/donations/latest`, {
        headers: { "x-foundry-secret": game.settings.get(MODULE_ID, "sharedSecret") },
      });
      if (res?.ok) {
        const data = await res.json();
        poolAmount = parseInt(data?.amount ?? data?.value ?? 0, 10);
      }
    } catch (_) { /* donations endpoint not configured */ }
  }
  if (!poolAmount && !tier) tier = "minor";
  if (!poolAmount) poolAmount = HEAL_POOLS[tier] ?? HEAL_POOLS.minor;

  if (poolAmount < 1) {
    await ChatMessage.create({
      content: `<em>EBCE Heal: Use !heal minor|mid|major|greater for tiered pools, or !heal [amount].</em>`,
    });
    return;
  }

  // Use token.actor when available - has per-token HP for unlinked tokens; otherwise combatant.actor
  const entries = [];
  for (const c of monsterCombatants) {
    const actor = c.token?.actor ?? c.actor;
    if (!actor) continue;
    const hp = actor.system?.attributes?.hp ?? {};
    const current = hp.value ?? 0;
    const max = Math.max(1, hp.max ?? 0);
    entries.push({
      combatant: c,
      actor,
      name: actor.name ?? c.name,
      current,
      max,
    });
  }

  const totalMaxHp = entries.reduce((sum, e) => sum + e.max, 0);
  if (totalMaxHp <= 0) {
    await ChatMessage.create({ content: "<em>EBCE Heal: No valid monster HP data.</em>" });
    return false;
  }

  const results = [];
  const sorted = [...entries].sort((a, b) => b.max - a.max);

  for (const e of sorted) {
    const { actor, name, current, max } = e;
    const needed = Math.max(0, max - current);
    if (needed <= 0) continue;

    const share = Math.max(0, Math.floor((poolAmount * max) / totalMaxHp));
    const healAmount = Math.min(share, needed);
    if (healAmount <= 0) continue;

    const newVal = Math.min(max, current + healAmount);
    await actor.update({ "system.attributes.hp.value": newVal });

    results.push({ name, healed: healAmount, before: current, after: newVal });

    const tok = e.combatant?.token?.object ?? e.combatant?.token?.document ?? e.combatant?.token;
    if (tok) playEffectOverToken(tok, "heal");
  }

  if (results.length > 0) {
    const soundTier = ["minor", "mid", "major", "greater"].includes(tier)
      ? tier
      : (Object.entries(HEAL_POOLS).find(([, v]) => v === poolAmount)?.[0] ?? "mid");
    playModuleSound(`heal-${soundTier}`);
  }

  if (game.settings.get(MODULE_ID, "debug")) {
    console.debug("EBCE D&D BOT | !heal results", {
      monstersHealed: results.length,
      healedNames: results.map((r) => r.name),
    });
  }
  const tierLabel = Object.entries(HEAL_POOLS).find(([, v]) => v === poolAmount)?.[0] ?? "custom";
  let content = `<em><strong>Heal ${tierLabel}</strong> (${poolAmount} HP pool): `;
  if (results.length === 0) {
    content += "All monsters at full HP. No healing applied.</em>";
  } else {
    content += results.map((r) => `${r.name} +${r.healed} (${r.before}→${r.after})`).join("; ") + ".</em>";
  }
  const healAttribution = getChatterAttribution(payload, "heal");
  await ChatMessage.create({ content: content + healAttribution });
}

/**
 * Reroll save - monster rerolls a saving throw against a condition/debuff
 */
export async function runRerollSaveFlow(payload, s, combat) {
  const monster = getAttackMonster(s);
  if (!monster) {
    await ChatMessage.create({ content: "<em>EBCE Reroll Save: No monster in combat.</em>" });
    return false;
  }
  if (game.settings.get(MODULE_ID, "debug")) {
    const poolSize = s?.monsters?.length ?? 0;
    console.debug("EBCE D&D BOT | !rerollsave target selection", {
      monsterPoolSize: poolSize,
      chosenMonster: monster.name,
      selectionMethod: "initiative (next monster in turn)",
    });
  }
  const conditions = monster.conditions ?? [];
  if (conditions.length === 0) {
    await ChatMessage.create({ content: `<em>${monster.name} has no conditions to save against.</em>` });
    return;
  }

  const combatant = s?.nextAttackCombatant ?? null;
  const actor = combatant?.actor ?? game.actors?.get(monster.id);
  const token = combatant?.token ?? null;
  if (!actor) {
    await ChatMessage.create({ content: "<em>EBCE Reroll Save: Could not find monster.</em>" });
    return false;
  }

  // Pick first condition (or could randomize). Save DC/ability often in condition - use Con DC 10 as default.
  const condition = conditions[0];
  const dc = 10; // Placeholder - would parse from condition if available
  const ability = "con";

  const roll = new Roll("1d20");
  await roll.evaluate();
  const total = roll.total ?? 0;
  const success = total >= dc;

  const speaker = ChatMessage.getSpeaker({ actor });
  await roll.toMessage({
    speaker,
    flavor: `${monster.name} rerolls save vs ${condition}`,
  });

  let msg = `<em><strong>${monster.name}</strong> rerolls save vs <strong>${condition}</strong>: 1d20 = <strong>${total}</strong> vs DC ${dc}. `;
  if (success) {
    msg += `<strong>Success!</strong> ${condition} may be removed (manually if needed).</em>`;
    // Could attempt to remove status effect from token - depends on Foundry condition system
  } else {
    msg += `<strong>Failure.</strong> Still afflicted.</em>`;
  }
  const rerollAttribution = getChatterAttribution(payload, "rerollsave");
  await ChatMessage.create({ content: msg + rerollAttribution });

  const tok = combatant?.token?.object ?? combatant?.token?.document ?? combatant?.token;
  if (tok) playEffectOverToken(tok, "rerollsave");
  playModuleSound("rerollsave");
}

/**
 * Roar - cinematic flair, no mechanical effect
 */
export async function runRoarFlow(payload, s, combat) {
  const monster = getAttackMonster(s);
  if (!monster) {
    await ChatMessage.create({ content: "<em>EBCE Roar: No monster in combat.</em>" });
    return false;
  }
  if (game.settings.get(MODULE_ID, "debug")) {
    const poolSize = s?.monsters?.length ?? 0;
    console.debug("EBCE D&D BOT | !roar target selection", {
      monsterPoolSize: poolSize,
      chosenMonster: monster.name,
      selectionMethod: "initiative (next monster in turn)",
    });
  }
  const combatant = s?.nextAttackCombatant ?? null;
  const tokenId = monster.tokenId ?? combatant?.token?.id;
  const placeables = canvas?.tokens?.placeables ?? [];
  const token = tokenId ? placeables.find((t) => (t.document?.id ?? t.id) === tokenId) : null;

  if (token?.animate) {
    try {
      await token.animate({ texture: { scaleX: 1.3, scaleY: 1.3 } }, { duration: 200 });
      await token.animate({ texture: { scaleX: 1, scaleY: 1 } }, { duration: 200 });
    } catch (_) { /* ignore */ }
  }

  const roars = [
    `${monster.name} lets out a terrifying roar!`,
    `${monster.name} bristles and snarls menacingly!`,
    `${monster.name} unleashes a bone-chilling cry!`,
  ];
  const msg = roars[Math.floor(Math.random() * roars.length)];
  const roarAttribution = getChatterAttribution(payload, "roar");
  await ChatMessage.create({ content: `<em><strong>${msg}</strong></em>${roarAttribution}` });

  if (token) playEffectOverToken(token, "roar");
  playModuleSound("roar");
}
