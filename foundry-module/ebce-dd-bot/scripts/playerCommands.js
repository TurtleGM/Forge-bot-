/**
 * EBCE D&D BOT - Player-targeting commands
 * pshield, pheal, enrage, refresh, confuse
 */

import { playEffectOverToken } from "./effectOverlay.js";
import { getChatterAttribution } from "./chatterFlavor.js";

const MODULE_ID = "ebce-dd-bot";
const PSHIELD_FLAG = "ebcePlayerShield";
const ENRAGE_FLAG = "ebceEnrage";
const CONFUSE_FLAG = "ebceConfuse";

/** Pick a random player combatant for single-target player commands (pshield, enrage, confuse, refresh). */
function getRandomPlayerCombatant(s) {
  const list = s?.playerCombatants ?? [];
  if (list.length === 0) return s?.nextPlayerCombatant ?? null;
  return list[Math.floor(Math.random() * list.length)];
}

/**
 * Shield / Raise AC - temporary AC bonus for N rounds. Randomly targets one player in combat.
 * !pshield [bonus] [rounds]  e.g. !pshield 2 3 = +2 AC for 3 rounds
 */
export async function runPlayerShieldFlow(payload, s, combat) {
  const playerCombatant = getRandomPlayerCombatant(s);
  if (!playerCombatant) {
    await ChatMessage.create({ content: "<em>EBCE Shield (player): No player in combat.</em>" });
    return false;
  }
  if (game.settings.get(MODULE_ID, "debug")) {
    const pool = s?.playerCombatants ?? [];
    const name = playerCombatant.token?.actor?.name ?? playerCombatant.actor?.name ?? playerCombatant.name;
    console.debug("EBCE D&D BOT | !pshield target selection", {
      playerPoolSize: pool.length,
      chosenPlayer: name,
      selectionMethod: "random",
    });
  }
  const actor = playerCombatant.token?.actor ?? playerCombatant.actor;
  if (!actor) {
    await ChatMessage.create({ content: "<em>EBCE Shield (player): Could not find player actor.</em>" });
    return false;
  }

  const p = payload?.payload ?? {};
  const args = p.args ?? [];
  const bonus = Math.max(1, parseInt(args[0], 10) || 2);
  const rounds = Math.max(1, parseInt(args[1], 10) || 2);

  const startRound = combat?.round ?? game.combat?.round ?? 0;
  const effectData = {
    name: `EBCE Shield (+${bonus} AC)`,
    icon: "icons/svg/shield.svg",
    origin: actor.uuid,
    duration: { startRound, rounds },
    changes: [
      { key: "system.attributes.ac.bonus", mode: CONST.ACTIVE_EFFECT_MODES.ADD, value: `+${bonus}` },
    ],
    flags: { [MODULE_ID]: { [PSHIELD_FLAG]: true, bonus, rounds } },
  };
  await actor.createEmbeddedDocuments("ActiveEffect", [effectData]);

  const name = actor.name ?? playerCombatant.name ?? "Player";
  const attribution = getChatterAttribution(payload, "pshield");
  await ChatMessage.create({
    content: `<em>The chat bolstered <strong>${name}</strong>! +${bonus} AC for ${rounds} round(s).</em>${attribution}`,
  });

  const token = playerCombatant.token?.object ?? playerCombatant.token?.document ?? playerCombatant.token;
  if (token) playEffectOverToken(token, "pshield");
}

/**
 * Heal - each player in combat heals HP equal to their character level (min 1).
 * D&D 5e: actor.system.details.level
 */
export async function runPlayerHealFlow(payload, s, combat) {
  const { getCombatantsInOrder, isPlayerCharacter } = await import("./tableReader.js");

  const combatants = combat ? getCombatantsInOrder(combat) : [];
  const playerCombatants = combatants.filter((c) => c.token && isPlayerCharacter(c.actor));
  if (playerCombatants.length === 0) {
    await ChatMessage.create({ content: "<em>EBCE Heal (players): No players in combat.</em>" });
    return false;
  }
  if (game.settings.get(MODULE_ID, "debug")) {
    console.debug("EBCE D&D BOT | !pheal target selection", {
      playerPoolSize: playerCombatants.length,
      selectionMethod: "all players (no single target)",
    });
  }
  const results = [];
  for (const c of playerCombatants) {
    const actor = c.token?.actor ?? c.actor;
    if (!actor) continue;
    const hp = actor.system?.attributes?.hp ?? {};
    const current = hp.value ?? 0;
    const max = Math.max(1, hp.max ?? 0);
    // D&D 5e: system.details.level; fallback to 1
    const level = Math.max(1, parseInt(actor.system?.details?.level ?? 1, 10) || 1);
    const healAmount = Math.min(level, Math.max(0, max - current));
    if (healAmount <= 0) continue;

    const newVal = Math.min(max, current + healAmount);
    await actor.update({ "system.attributes.hp.value": newVal });

    const name = actor.name ?? c.name;
    results.push({ name, healed: healAmount, before: current, after: newVal, level });

    const tok = c.token?.object ?? c.token?.document ?? c.token;
    if (tok) playEffectOverToken(tok, "pheal");
  }

  if (results.length === 0) {
    await ChatMessage.create({ content: "<em>EBCE Heal (players): All players at full HP.</em>" });
    return;
  }
  if (game.settings.get(MODULE_ID, "debug")) {
    console.debug("EBCE D&D BOT | !pheal results", {
      playersHealed: results.length,
      healedNames: results.map((r) => r.name),
    });
  }
  const content = `<em><strong>Heal (players)</strong> — each healed for their level: ` +
    results.map((r) => `${r.name} +${r.healed} (${r.before}→${r.after})`).join("; ") + ".</em>";
  const attribution = getChatterAttribution(payload, "pheal");
  await ChatMessage.create({ content: content + attribution });
}

/**
 * Enrage - +2 bonus on the next attack. Randomly targets one player in combat.
 * !enrage [bonus]  default +2
 */
export async function runEnrageFlow(payload, s, combat) {
  const playerCombatant = getRandomPlayerCombatant(s);
  if (!playerCombatant) {
    await ChatMessage.create({ content: "<em>EBCE Enrage: No player in combat.</em>" });
    return false;
  }
  if (game.settings.get(MODULE_ID, "debug")) {
    const pool = s?.playerCombatants ?? [];
    const name = playerCombatant.token?.actor?.name ?? playerCombatant.actor?.name ?? playerCombatant.name;
    console.debug("EBCE D&D BOT | !enrage target selection", {
      playerPoolSize: pool.length,
      chosenPlayer: name,
      selectionMethod: "random",
    });
  }
  const actor = playerCombatant.token?.actor ?? playerCombatant.actor;
  if (!actor) {
    await ChatMessage.create({ content: "<em>EBCE Enrage: Could not find player actor.</em>" });
    return false;
  }

  const p = payload?.payload ?? {};
  const args = p.args ?? [];
  const bonus = Math.max(1, parseInt(args[0], 10) || 2);

  const startRound = combat?.round ?? game.combat?.round ?? 0;
  const effectData = {
    name: `EBCE Enrage (+${bonus} to next attack)`,
    icon: "icons/svg/sword.svg",
    origin: actor.uuid,
    duration: { startRound, rounds: 1 },
    changes: [
      { key: "system.bonuses.mwak.attack", mode: CONST.ACTIVE_EFFECT_MODES.ADD, value: `+${bonus}` },
      { key: "system.bonuses.rwak.attack", mode: CONST.ACTIVE_EFFECT_MODES.ADD, value: `+${bonus}` },
      { key: "system.bonuses.msak.attack", mode: CONST.ACTIVE_EFFECT_MODES.ADD, value: `+${bonus}` },
      { key: "system.bonuses.rsak.attack", mode: CONST.ACTIVE_EFFECT_MODES.ADD, value: `+${bonus}` },
    ],
    flags: { [MODULE_ID]: { [ENRAGE_FLAG]: true, bonus } },
  };
  await actor.createEmbeddedDocuments("ActiveEffect", [effectData]);

  const name = actor.name ?? playerCombatant.name ?? "Player";
  const attribution = getChatterAttribution(payload, "enrage");
  await ChatMessage.create({
    content: `<em>The chat enraged <strong>${name}</strong>! +${bonus} to their next attack.</em>${attribution}`,
  });

  const token = playerCombatant.token?.object ?? playerCombatant.token?.document;
  if (token) playEffectOverToken(token, "enrage");
}

/**
 * Refresh - grants a random player another chance to save against a condition.
 * Posts a message; the GM handles the actual reroll.
 */
export async function runRefreshFlow(payload, s, combat) {
  const playerCombatant = getRandomPlayerCombatant(s);
  if (!playerCombatant) {
    await ChatMessage.create({ content: "<em>EBCE Refresh: No player in combat.</em>" });
    return false;
  }
  if (game.settings.get(MODULE_ID, "debug")) {
    const pool = s?.playerCombatants ?? [];
    const name = playerCombatant.token?.actor?.name ?? playerCombatant.actor?.name ?? playerCombatant.name;
    console.debug("EBCE D&D BOT | !refresh target selection", {
      playerPoolSize: pool.length,
      chosenPlayer: name,
      selectionMethod: "random",
    });
  }
  const actor = playerCombatant.token?.actor ?? playerCombatant.actor;
  const name = actor?.name ?? playerCombatant.name ?? "Player";

  const attribution = getChatterAttribution(payload, "refresh");
  await ChatMessage.create({
    content: `<em>The chat grants <strong>${name}</strong> another saving throw against one condition afflicting them. The GM should have them roll.</em>${attribution}`,
  });

  const token = playerCombatant.token?.object ?? playerCombatant.token?.document ?? playerCombatant.token;
  if (token) playEffectOverToken(token, "refresh");
}

/**
 * Confuse - -2 penalty to the next attack roll or ability check. Randomly targets one player in combat.
 * !confuse [penalty]  default -2
 */
export async function runConfuseFlow(payload, s, combat) {
  const playerCombatant = getRandomPlayerCombatant(s);
  if (!playerCombatant) {
    await ChatMessage.create({ content: "<em>EBCE Confuse: No player in combat.</em>" });
    return false;
  }
  if (game.settings.get(MODULE_ID, "debug")) {
    const pool = s?.playerCombatants ?? [];
    const name = playerCombatant.token?.actor?.name ?? playerCombatant.actor?.name ?? playerCombatant.name;
    console.debug("EBCE D&D BOT | !confuse target selection", {
      playerPoolSize: pool.length,
      chosenPlayer: name,
      selectionMethod: "random",
    });
  }
  const actor = playerCombatant.token?.actor ?? playerCombatant.actor;
  if (!actor) {
    await ChatMessage.create({ content: "<em>EBCE Confuse: Could not find player actor.</em>" });
    return false;
  }

  const p = payload?.payload ?? {};
  const args = p.args ?? [];
  const penalty = Math.max(1, Math.abs(parseInt(args[0], 10) || 2));

  const startRound = combat?.round ?? game.combat?.round ?? 0;
  const effectData = {
    name: `EBCE Confuse (-${penalty} to attacks & checks)`,
    icon: "icons/svg/skull.svg",
    origin: actor.uuid,
    duration: { startRound, rounds: 1 },
    changes: [
      { key: "system.bonuses.mwak.attack", mode: CONST.ACTIVE_EFFECT_MODES.ADD, value: `-${penalty}` },
      { key: "system.bonuses.rwak.attack", mode: CONST.ACTIVE_EFFECT_MODES.ADD, value: `-${penalty}` },
      { key: "system.bonuses.msak.attack", mode: CONST.ACTIVE_EFFECT_MODES.ADD, value: `-${penalty}` },
      { key: "system.bonuses.rsak.attack", mode: CONST.ACTIVE_EFFECT_MODES.ADD, value: `-${penalty}` },
      { key: "system.bonuses.abilities.check", mode: CONST.ACTIVE_EFFECT_MODES.ADD, value: `-${penalty}` },
    ],
    flags: { [MODULE_ID]: { [CONFUSE_FLAG]: true, penalty } },
  };
  await actor.createEmbeddedDocuments("ActiveEffect", [effectData]);

  const name = actor.name ?? playerCombatant.name ?? "Player";
  const attribution = getChatterAttribution(payload, "confuse");
  await ChatMessage.create({
    content: `<em>The chat confused <strong>${name}</strong>! -${penalty} to their next attack or ability check.</em>${attribution}`,
  });

  const token = playerCombatant.token?.object ?? playerCombatant.token?.document ?? playerCombatant.token;
  if (token) playEffectOverToken(token, "confuse");
}
