/**
 * EBCE D&D BOT - Summon command
 * Summons a random monster from a CR-tiered folder, places it on the table, and adds to combat.
 * Requires: "Summon folder" (Actor folder) with subfolders: "Mini CR", "Small CR", "Medium CR", "Moderate CR"
 */

import { getChatterAttribution } from "./chatterFlavor.js";
import { isMonster, measureDistanceFt } from "./tableReader.js";
import { playEffectOverToken } from "./effectOverlay.js";
import { playModuleSound } from "./soundPlayer.js";

const MODULE_ID = "ebce-dd-bot";

/** CR tier -> subfolder name (must match your folder structure in Forge) */
const CR_TIER_FOLDERS = {
  mini: "Mini CR",
  small: "Small CR",
  medium: "Medium CR",
  moderate: "Moderate CR",
};

/**
 * Find the Summon parent folder (by name from settings).
 * @returns {Folder|null}
 */
function getSummonFolder() {
  const name = (game.settings.get(MODULE_ID, "summonFolderName") ?? "Summon folder").trim();
  if (!name) return null;
  const folders = game.folders?.contents ?? [];
  return folders.find((f) => f.type === "Actor" && (f.name === name || f.name?.toLowerCase() === name.toLowerCase())) ?? null;
}

/**
 * Find a subfolder by name under the Summon folder.
 * @param {Folder} parentFolder
 * @param {string} subfolderName
 * @returns {Folder|null}
 */
function getSubfolder(parentFolder, subfolderName) {
  if (!parentFolder) return null;
  const folders = game.folders?.contents ?? [];
  return folders.find(
    (f) =>
      f.type === "Actor" &&
      f.folder?.id === parentFolder.id &&
      (f.name === subfolderName || f.name?.toLowerCase() === subfolderName.toLowerCase())
  ) ?? null;
}

/**
 * Get all NPC/monster actors in a folder (non-recursive).
 * @param {Folder} folder
 * @returns {Actor[]}
 */
function getActorsInFolder(folder) {
  if (!folder?.id || !game.actors) return [];
  return game.actors.filter((a) => {
    const fid = a.folder?.id ?? a.folder;
    return fid === folder.id && isMonster(a);
  });
}

/**
 * Pick a random, grid-aligned spawn position:
 * - at least minDistanceFt away from non-monster tokens
 * - within nearDistanceFt of a random anchor token on the table
 * @param {TokenDocument} tokenDoc
 * @param {number} [minDistanceFt=5]
 * @param {number} [nearDistanceFt=40]
 * @param {number} [maxAttemptsPerAnchor=60]
 * @returns {{ x: number, y: number } | null}
 */
function getRandomSafeSpawnPosition(tokenDoc, minDistanceFt = 5, nearDistanceFt = 40, maxAttemptsPerAnchor = 60) {
  if (!canvas?.scene || !canvas?.dimensions) return null;
  const dims = canvas.dimensions;
  const gridSize = dims.size ?? 100;
  const tokenWidthCells = Math.max(1, Number(tokenDoc?.width ?? 1));
  const tokenHeightCells = Math.max(1, Number(tokenDoc?.height ?? 1));
  const tokenWidthPx = tokenWidthCells * gridSize;
  const tokenHeightPx = tokenHeightCells * gridSize;

  const blockers = (canvas.tokens?.placeables ?? []).filter((t) => t?.actor && !isMonster(t.actor));
  const anchors = (canvas.tokens?.placeables ?? []).filter((t) => t?.actor);
  if (anchors.length === 0) return null;

  // Randomize anchor order so repeated summons spread around the fight.
  const randomizedAnchors = [...anchors].sort(() => Math.random() - 0.5);
  const ftPerCell = dims.distance ?? 5;
  const nearSteps = Math.max(1, Math.ceil(nearDistanceFt / ftPerCell));

  for (const anchor of randomizedAnchors) {
    const anchorX = anchor.x ?? 0;
    const anchorY = anchor.y ?? 0;

    for (let i = 0; i < maxAttemptsPerAnchor; i++) {
      const dx = Math.floor(Math.random() * (nearSteps * 2 + 1)) - nearSteps;
      const dy = Math.floor(Math.random() * (nearSteps * 2 + 1)) - nearSteps;
      const x = Math.round((anchorX + dx * gridSize) / gridSize) * gridSize;
      const y = Math.round((anchorY + dy * gridSize) / gridSize) * gridSize;

      // Keep top-left within canvas rect when available.
      const r = dims.rect;
      if (r && Number.isFinite(r.width) && Number.isFinite(r.height)) {
        if (x < r.x || y < r.y || (x + tokenWidthPx) > (r.x + r.width) || (y + tokenHeightPx) > (r.y + r.height)) {
          continue;
        }
      }

      const candidate = { x, y, width: tokenWidthCells, height: tokenHeightCells };
      const distToAnchor = measureDistanceFt(candidate, anchor);
      if (!Number.isFinite(distToAnchor) || distToAnchor > nearDistanceFt) continue;

      const tooClose = blockers.some((tok) => measureDistanceFt(candidate, tok) < minDistanceFt);
      if (!tooClose) return { x, y };
    }
  }

  return null;
}

/**
 * Roll initiative for a combatant (D&D 5e: 1d20 + Dexterity modifier).
 * Posts to chat so Dice So Nice / chat log show the roll (same pattern as recharge).
 * @param {Actor} actor
 * @param {TokenDocument} [tokenDoc] — for ChatMessage speaker
 * @returns {Promise<number>}
 */
async function rollInitiative(actor, tokenDoc) {
  const sys = actor?.system ?? {};
  const dex = sys.abilities?.dex ?? sys.attributes?.dex ?? {};
  const mod = dex.mod ?? dex.value ?? 0;
  const formula = `1d20 + ${mod}`;
  const roll = new Roll(formula);
  await roll.evaluate();
  const total = roll.total ?? 0;
  const speaker = ChatMessage.getSpeaker({ actor, token: tokenDoc ?? undefined });
  await roll.toMessage({ speaker, flavor: `Initiative for ${actor.name}` });
  return total;
}

/**
 * Play a short summon reveal animation:
 * - overlay effect (if present)
 * - token pop (grow/shrink)
 * - subtle camera shake around summon location
 * @param {Token} tokenPlaceable
 */
async function playSummonReveal(tokenPlaceable) {
  if (!tokenPlaceable) return;

  playEffectOverToken(tokenPlaceable, "summon");
  playModuleSound("summon");

  if (tokenPlaceable.animate) {
    try {
      await tokenPlaceable.animate({ texture: { scaleX: 0.75, scaleY: 0.75 } }, { duration: 110 });
      await tokenPlaceable.animate({ texture: { scaleX: 1.15, scaleY: 1.15 } }, { duration: 140 });
      await tokenPlaceable.animate({ texture: { scaleX: 1.0, scaleY: 1.0 } }, { duration: 120 });
    } catch (_) {
      /* visual-only; ignore animation failures */
    }
  }

  if (tokenPlaceable.center && typeof canvas.animatePan === "function") {
    const { x, y } = tokenPlaceable.center;
    const jiggle = [0, 10, -10, 7, -7, 0];
    for (const dx of jiggle) {
      await canvas.animatePan({ x: x + dx, y, duration: 70 });
    }
  }
}

/**
 * Run the summon flow: pick random monster, create token, add to combat, roll initiative.
 * Commands: !summon mini | small | medium | moderate
 * @returns {Promise<boolean>} true if a creature was placed successfully, false otherwise (for refunds)
 */
export async function runSummonFlow(payload) {
  const folderName = game.settings.get(MODULE_ID, "summonFolderName") ?? "Summon folder";
  const summonFolder = getSummonFolder();
  if (!summonFolder) {
    await ChatMessage.create({
      content: `<em>EBCE Summon: No Actor folder named "<strong>${folderName}</strong>" found. Create an Actor folder with that name and add subfolders: Mini CR, Small CR, Medium CR, Moderate CR.</em>`,
    });
    return false;
  }

  const p = payload?.payload ?? {};
  const msg = String(p.message ?? p.command ?? "").toLowerCase();
  const args = p.args ?? [];
  let tier = (args[0] ?? "").toLowerCase().trim();
  if (!tier) {
    const match = msg.match(/!?summon\s+(\w+)/);
    tier = match ? match[1].toLowerCase() : "";
  }
  if (!tier || !CR_TIER_FOLDERS[tier]) {
    await ChatMessage.create({
      content: `<em>EBCE Summon: Use <strong>!summon mini</strong>, <strong>!summon small</strong>, <strong>!summon medium</strong>, or <strong>!summon moderate</strong>.</em>`,
    });
    return false;
  }

  const subfolderName = CR_TIER_FOLDERS[tier];
  const subfolder = getSubfolder(summonFolder, subfolderName);
  if (!subfolder) {
    await ChatMessage.create({
      content: `<em>EBCE Summon: No subfolder "<strong>${subfolderName}</strong>" inside ${folderName}. Create it and add monster actors.</em>`,
    });
    return false;
  }

  const actors = getActorsInFolder(subfolder);
  if (actors.length === 0) {
    await ChatMessage.create({
      content: `<em>EBCE Summon: No monsters in "<strong>${subfolderName}</strong>". Add NPC/monster actors to that folder.</em>`,
    });
    return false;
  }

  const actor = actors[Math.floor(Math.random() * actors.length)];

  if (!canvas?.scene) {
    await ChatMessage.create({
      content: `<em>EBCE Summon: No scene is currently active. Open a scene to place the summoned creature.</em>`,
    });
    return false;
  }

  try {
    const focusTokenBeforeSummon = game.combat?.combatant?.token?.object ?? null;

    const tokenDoc = await actor.getTokenDocument();
    const pos = getRandomSafeSpawnPosition(tokenDoc, 5, 40, 60);
    if (!pos) {
      await ChatMessage.create({
        content: "<em>EBCE Summon: No valid spawn space found within 40 ft of nearby tokens while staying at least 5 ft away from non-monsters.</em>",
      });
      return false;
    }

    if (game.settings.get(MODULE_ID, "debug")) {
      console.debug("EBCE D&D BOT | !summon", { tier, subfolderName, actor: actor.name, pos });
    }

    const obj = tokenDoc.toObject();
    delete obj._id;
    Object.assign(obj, { x: pos.x, y: pos.y, hidden: false });
    const tokens = await canvas.scene.createEmbeddedDocuments("Token", [obj]);
    const tokenDocCreated = tokens[0];
    if (!tokenDocCreated) throw new Error("Token creation failed");

    const tokenPlaceable = canvas.tokens?.get?.(tokenDocCreated.id);
    if (tokenPlaceable?.center && typeof canvas.animatePan === "function") {
      canvas.animatePan({ x: tokenPlaceable.center.x, y: tokenPlaceable.center.y, duration: 250 });
    }
    await playSummonReveal(tokenPlaceable);

    let combatant = null;
    let initiativeTotal = null;
    const combat = game.combat;
    if (combat) {
      const combatants = await combat.createEmbeddedDocuments("Combatant", [
        {
          tokenId: tokenDocCreated.id,
          actorId: actor.id,
          hidden: false,
        },
      ]);
      combatant = combatants[0];
      if (combatant) {
        initiativeTotal = await rollInitiative(actor, tokenDocCreated);
        await combatant.update({ initiative: initiativeTotal });
      }
    }

    const attribution = getChatterAttribution(payload, "summon");
    const combatMsg = combatant
      ? ` Added to combat with initiative ${initiativeTotal ?? "—"}.`
      : " No active combat — token placed on the scene.";
    await ChatMessage.create({
      content: `<em><strong>${actor.name}</strong> has been summoned (${tier} CR)!${combatMsg}${attribution}</em>`,
    });

    // Return table focus to the currently active combatant, if different from summoned token.
    const activeToken = game.combat?.combatant?.token?.object ?? focusTokenBeforeSummon;
    if (
      activeToken?.center &&
      tokenDocCreated?.id &&
      (activeToken.id ?? activeToken.document?.id) !== tokenDocCreated.id &&
      typeof canvas.animatePan === "function"
    ) {
      await canvas.animatePan({ x: activeToken.center.x, y: activeToken.center.y, duration: 320 });
    }

    return true;
  } catch (err) {
    console.error("EBCE D&D BOT | !summon failed", err);
    await ChatMessage.create({
      content: `<em>EBCE Summon: Failed to create token — ${err?.message ?? err}</em>`,
    });
    return false;
  }
}
