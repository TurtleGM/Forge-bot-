/**
 * EBCE D&D BOT - Table Reader
 * Gathers combat state, actors, and sheet data for macros.
 * D&D 5e system assumed; paths may differ for other systems.
 */

/** @typedef {Object} TokenSummary */
/** @typedef {Object} ActorSheetSummary */
/** @typedef {Object} TableSnapshot */

/**
 * Check if an actor is a monster/NPC (not a player character).
 * @param {Actor} actor
 * @returns {boolean}
 */
export function isMonster(actor) {
  if (!actor) return false;
  const type = actor.type;
  const hasOwner = actor.hasPlayerOwner;
  return (type === "npc" || type === "monster") || (!hasOwner && type !== "character");
}

/**
 * Check if an actor is a player character.
 * @param {Actor} actor
 * @returns {boolean}
 */
export function isPlayerCharacter(actor) {
  if (!actor) return false;
  return actor.type === "character" && actor.hasPlayerOwner;
}

/**
 * Get weapons/attacks from an actor (D&D 5e).
 * @param {Actor} actor
 * @returns {Item[]}
 */
export function getAttacks(actor) {
  if (!actor?.items) return [];
  return actor.items.filter((i) => i.type === "weapon");
}

/**
 * Parse attack bonus, damage, and reach from Foundry description HTML.
 * Matches [[/r 1d20+X]]{+X}, [[/damage FORMULA type=TYPE]], and reach X ft.
 * @param {string} desc
 * @returns {{ attackBonus: number|null, formula: string, damageType: string, reach: number|null }}
 */
function parseAttackFromDescription(desc) {
  const result = { attackBonus: null, formula: "", damageType: "", reach: null };
  if (!desc || typeof desc !== "string") return result;
  const plusMatch = desc.match(/\{\+(\d+)\}/) || desc.match(/\(\+(\d+)\)/) || desc.match(/\[\[\/r 1d20\+(\d+)\]\]/);
  if (plusMatch) result.attackBonus = parseInt(plusMatch[1], 10);
  const damageMatch = desc.match(/\[\[\/damage\s+(.+?)\s+type=(\w+)\]\]/) || desc.match(/\[\[\/damage\s+([^\]]+)\]\]/);
  if (damageMatch) {
    result.formula = damageMatch[1].trim();
    result.damageType = damageMatch[2] || "";
  }
  const reachMatch = desc.match(/reach\s+(\d+)\s*(?:ft\.?|feet)?/i);
  if (reachMatch) result.reach = parseInt(reachMatch[1], 10);
  return result;
}

/**
 * Extract full attack details from a weapon item (D&D 5e).
 * Falls back to parsing description when standard paths are empty.
 * @param {Item} item
 * @param {Actor} actor
 * @returns {Object}
 */
function getAttackDetails(item, actor) {
  const sys = item.system || {};
  const dmg = sys.damage || {};
  const parts = dmg.parts || [];
  const formulas = parts.map((p) => (Array.isArray(p) ? p[0] : String(p))).filter(Boolean);
  const types = parts.map((p) => (Array.isArray(p) && p[1] ? p[1] : "")).filter(Boolean);
  let formula = formulas.join(" + ") || dmg.value || dmg.formula || sys.formula || "";
  let damageType = types[0] || "";

  let attackBonus = sys.attackBonus ?? sys.bonus ?? sys.modifier;
  if ((attackBonus === undefined || attackBonus === "") && actor) {
    const ability = sys.ability;
    if (ability) {
      const ab = actor.system?.abilities?.[ability];
      if (ab) attackBonus = ab.mod ?? 0;
    }
  }
  if (typeof attackBonus === "string" && attackBonus.trim() === "") attackBonus = 0;
  attackBonus = Number(attackBonus) || 0;

  let desc = sys.description?.value ?? sys.description ?? "";
  if (typeof desc !== "string" && desc?.value != null) desc = desc.value;
  desc = String(desc ?? "");
  const parsed = parseAttackFromDescription(desc);
  // Prefer parsed values from description—D&D 5e v4 often stores roll data there
  if (parsed.formula) formula = parsed.formula;
  if (parsed.damageType) damageType = parsed.damageType;
  if (parsed.attackBonus != null) attackBonus = parsed.attackBonus;

  const versatileRaw = dmg.versatile;
  const versatileVal = typeof versatileRaw === "string" && /^\d+d\d+/.test(versatileRaw)
    ? versatileRaw
    : versatileRaw && typeof versatileRaw === "object" && versatileRaw.value && /^\d+d\d+/.test(String(versatileRaw.value))
      ? String(versatileRaw.value)
      : null;

  const rangeObj = sys.range || {};
  let reach = typeof rangeObj.value === "number" ? rangeObj.value : null;
  if (reach == null && parsed.reach != null) reach = parsed.reach;

  return {
    name: item.name,
    formula,
    damageType,
    attackBonus,
    reach: reach ?? null,
    versatile: versatileVal,
    isMultiattack: (item.name || "").toLowerCase().includes("multiattack"),
  };
}

/**
 * Get the first / top-most basic attack.
 * @param {Actor} actor
 * @returns {Item|null}
 */
export function getFirstAttack(actor) {
  const attacks = getAttacks(actor);
  return attacks[0] || null;
}

/**
 * Get active conditions/status effects on a token.
 * Uses CONFIG.statusEffects and token.hasStatusEffect().
 * Handles both array (D&D 5e) and object (core) status effect configs.
 * @param {TokenDocument|Token|null} tokenOrDoc
 * @returns {string[]}
 */
function getConditions(tokenOrDoc) {
  const tokenDoc = tokenOrDoc?.document ?? tokenOrDoc;
  if (!tokenDoc?.hasStatusEffect) return [];
  const statusEffects = CONFIG?.statusEffects ?? [];
  const ids = Array.isArray(statusEffects)
    ? statusEffects.map((s) => s?.id).filter(Boolean)
    : Object.keys(statusEffects || {});
  const active = [];
  for (const id of ids) {
    try {
      if (tokenDoc.hasStatusEffect(id)) {
        const def = Array.isArray(statusEffects)
          ? statusEffects.find((s) => s?.id === id)
          : statusEffects[id];
        let label = def?.label ?? def?.name ?? id;
        if (typeof label === "string" && game?.i18n?.localize) {
          const localized = game.i18n.localize(label);
          if (localized !== label) label = localized;
        }
        active.push(typeof label === "string" ? label : String(id));
      }
    } catch (_) {
      /* skip */
    }
  }
  return active;
}

/**
 * Summarize an actor's sheet for display and storage.
 * @param {Actor} actor
 * @param {TokenDocument} [token]
 * @returns {Object}
 */
export function summarizeActor(actor, token) {
  if (!actor) return null;
  const sys = actor.system || {};
  const attrs = sys.attributes || {};
  const hp = attrs.hp ?? {};
  const ac = attrs.ac ?? {};
  const firstAttack = getFirstAttack(actor);

  const tokenDoc = token?.document ?? token;
  const conditions = getConditions(tokenDoc);

  const summary = {
    id: actor.id,
    name: actor.name,
    type: actor.type,
    isMonster: isMonster(actor),
    isPC: isPlayerCharacter(actor),
    hp: {
      value: hp.value ?? 0,
      max: hp.max ?? 0,
      temp: hp.temp ?? 0,
    },
    ac: ac.value ?? 0,
    tokenId: token?.id ?? token?.document?.id ?? null,
    position: token ? { x: token.x ?? token.document?.x, y: token.y ?? token.document?.y } : null,
    conditions,
    attacks: getAttacks(actor).map((a) => getAttackDetails(a, actor)),
    firstAttack: firstAttack ? getAttackDetails(firstAttack, actor) : null,
  };
  return summary;
}

/**
 * Get combatants sorted by initiative (current order).
 * @param {Combat} combat
 * @returns {Combatant[]}
 */
export function getCombatantsInOrder(combat) {
  if (!combat?.combatants) return [];
  return Array.from(combat.combatants).sort((a, b) => (b.initiative ?? -999) - (a.initiative ?? -999));
}

/**
 * Get the combatant who is NEXT in turn order (or current if at end of round).
 * @param {Combat} combat
 * @returns {Combatant|null}
 */
export function getNextInTurnOrder(combat) {
  const ordered = getCombatantsInOrder(combat);
  if (ordered.length === 0) return null;
  const idx = combat.turn ?? 0;
  return ordered[idx] ?? ordered[0];
}

/**
 * Get the monster who should perform the !attack command.
 * Works on any turn: if current is a monster, use it; else use the next monster in initiative.
 * @param {Combat} combat
 * @returns {Combatant|null}
 */
export function getNextAttackMonster(combat) {
  const ordered = getCombatantsInOrder(combat);
  if (ordered.length === 0) return null;
  const idx = combat.turn ?? 0;
  // Check current turn first
  const current = ordered[idx] ?? ordered[0];
  if (isMonster(current?.actor)) return current;
  // Find next monster in order (wrap around)
  for (let i = 1; i <= ordered.length; i++) {
    const c = ordered[(idx + i) % ordered.length];
    if (isMonster(c?.actor)) return c;
  }
  return null;
}

/**
 * Get the next player character in turn order (for !pshield, etc.).
 * If current is a PC, use it; else find next PC in initiative.
 * @param {Combat} combat
 * @returns {Combatant|null}
 */
export function getNextPlayerInTurn(combat) {
  const ordered = getCombatantsInOrder(combat);
  if (ordered.length === 0) return null;
  const idx = combat.turn ?? 0;
  const current = ordered[idx] ?? ordered[0];
  if (isPlayerCharacter(current?.actor)) return current;
  for (let i = 1; i <= ordered.length; i++) {
    const c = ordered[(idx + i) % ordered.length];
    if (isPlayerCharacter(c?.actor)) return c;
  }
  return null;
}

/**
 * Resolve a Token placeable from a Combatant or token ref.
 * Canvas placeables have correct x, y, width, height for measurement.
 */
function resolveTokenPlaceable(combatantOrToken) {
  const placeables = canvas?.tokens?.placeables ?? [];
  const tokenId =
    combatantOrToken?.token?.id ??
    combatantOrToken?.tokenId ??
    combatantOrToken?.id;
  if (!tokenId) return combatantOrToken?.token ?? combatantOrToken?.document ?? combatantOrToken;
  return placeables.find((t) => t.id === tokenId) ?? combatantOrToken?.token ?? combatantOrToken;
}

/**
 * Get token bounds (center + half-dimensions) in pixels.
 * Token placeables use .w/.h for pixel dimensions; documents use .width/.height (grid units).
 */
function getTokenBounds(tok) {
  if (!tok) return null;
  const doc = tok.document ?? tok;
  const gridSize = canvas?.dimensions?.size ?? 100;
  const x = tok.x ?? doc.x ?? 0;
  const y = tok.y ?? doc.y ?? 0;
  let w = tok.w ?? tok.width;
  let h = tok.h ?? tok.height;
  if (w == null || w < 20) w = (doc.width ?? 1) * gridSize;
  if (h == null || h < 20) h = (doc.height ?? 1) * gridSize;
  if (w <= 0 || h <= 0) return null;
  return { cx: x + w / 2, cy: y + h / 2, halfW: w / 2, halfH: h / 2 };
}

/**
 * Measure space-to-space distance between two tokens in feet.
 * Uses the gap between the nearest edges of their rectangles.
 * @param {Token|Combatant} a - Token or combatant with .token / .tokenId
 * @param {Token|Combatant} b
 * @returns {number} Distance in feet (0 if overlapping), or Infinity if cannot compute
 */
export function measureDistanceFt(a, b) {
  const t1 = resolveTokenPlaceable(a);
  const t2 = resolveTokenPlaceable(b);
  const b1 = getTokenBounds(t1);
  const b2 = getTokenBounds(t2);
  if (!b1 || !b2 || !canvas?.grid) return Infinity;
  const dims = canvas.dimensions;
  if (!dims?.size || !dims?.distance) return Infinity;

  const dx = Math.abs(b2.cx - b1.cx) / dims.size;
  const dy = Math.abs(b2.cy - b1.cy) / dims.size;
  const halfW1 = b1.halfW / dims.size;
  const halfH1 = b1.halfH / dims.size;
  const halfW2 = b2.halfW / dims.size;
  const halfH2 = b2.halfH / dims.size;

  const gapX = Math.max(0, dx - halfW1 - halfW2);
  const gapY = Math.max(0, dy - halfH1 - halfH2);
  const gapCells = Math.sqrt(gapX * gapX + gapY * gapY);
  return gapCells * (dims.distance ?? 5);
}

/**
 * Get grid cells occupied by a token. Size: Medium=1, Large=4, Huge=9 tiles.
 * Uses Chebyshev (king-move) step distance: adjacent = 1 step.
 * @param {Token|Combatant} tokOrCombatant - Token or combatant with .token
 * @returns {{ gx: number, gy: number }[]} Array of grid cell coordinates (in grid units)
 */
function getTokenGridCells(tokOrCombatant) {
  const tok = resolveTokenPlaceable(tokOrCombatant);
  if (!tok || !canvas?.dimensions?.size) return [];
  const doc = tok.document ?? tok;
  const gridSize = canvas.dimensions.size;
  const x = tok.x ?? doc.x ?? 0;
  const y = tok.y ?? doc.y ?? 0;
  let w = doc.width ?? 1;
  let h = doc.height ?? 1;
  if (typeof w !== "number" || w < 1) w = 1;
  if (typeof h !== "number" || h < 1) h = 1;
  const gx0 = Math.floor(x / gridSize);
  const gy0 = Math.floor(y / gridSize);
  const cells = [];
  for (let dy = 0; dy < h; dy++) {
    for (let dx = 0; dx < w; dx++) {
      cells.push({ gx: gx0 + dx, gy: gy0 + dy });
    }
  }
  return cells;
}

/**
 * Measure distance between two tokens in grid steps (Chebyshev).
 * 5 ft reach = 1 step (adjacent), 10 ft = 2 steps.
 * @param {Token|Combatant} a
 * @param {Token|Combatant} b
 * @returns {number} Min steps between any cell of A and any cell of B (0 = overlapping)
 */
export function measureDistanceGridSteps(a, b) {
  const cellsA = getTokenGridCells(a);
  const cellsB = getTokenGridCells(b);
  if (cellsA.length === 0 || cellsB.length === 0) return Infinity;
  let minSteps = Infinity;
  for (const ca of cellsA) {
    for (const cb of cellsB) {
      const steps = Math.max(Math.abs(cb.gx - ca.gx), Math.abs(cb.gy - ca.gy));
      if (steps < minSteps) minSteps = steps;
    }
  }
  return minSteps;
}

/**
 * Convert reach/range in feet to grid steps for tile-based targeting.
 * 5 ft = 1 step (adjacent), 10 ft = 2 steps, 15/30/150 for ranged.
 * @param {number} reachFt - Attack reach or range
 * @param {number} [ftPerStep=5] - Feet per grid step
 * @returns {number} Max grid steps the attack can reach
 */
export function reachFtToSteps(reachFt, ftPerStep = 5) {
  if (reachFt <= 0) return 0;
  return Math.ceil(reachFt / ftPerStep);
}

/**
 * Build a full table snapshot: combat state, who's on the table, stats, turn order.
 * When next in turn is a monster, adds targetDistances and grid config for targeting.
 * Stores result on game.modules.get("ebce-dd-bot").api.tableSnapshot
 * @returns {TableSnapshot}
 */
export function gatherTableSnapshot() {
  const combat = game.combat;
  const scene = canvas.scene;
  const tokens = canvas.tokens?.placeables ?? [];

  const snapshot = {
    timestamp: Date.now(),
    hasCombat: !!combat,
    round: combat?.round ?? 0,
    turn: combat?.turn ?? 0,
    combatants: [],
    turnOrder: [],
    nextCombatant: null,
    monsters: [],
    players: [],
    allOnTable: [],
  };

  if (scene?.grid) {
    snapshot.grid = {
      distance: scene.grid.distance ?? 5,
      units: scene.grid.units ?? "ft",
    };
  }

  if (combat) {
    const ordered = getCombatantsInOrder(combat);
    snapshot.turnOrder = ordered.map((c) => ({
      name: c.actor?.name ?? c.name,
      initiative: c.initiative,
      isMonster: isMonster(c.actor),
      isPC: isPlayerCharacter(c.actor),
    }));

    snapshot.nextCombatant = getNextInTurnOrder(combat);
    if (snapshot.nextCombatant) {
      const sum = summarizeActor(snapshot.nextCombatant.actor, snapshot.nextCombatant.token);
      snapshot.nextInTurn = sum;
      if (sum?.isMonster) snapshot.nextMonster = sum;
      if (sum?.isPC) snapshot.nextPlayer = sum;
    }

    snapshot.nextPlayerCombatant = getNextPlayerInTurn(combat);
    snapshot.playerCombatants = ordered.filter((c) => c.token && isPlayerCharacter(c.actor));

    // !attack: use next monster in initiative as fallback; prefer monsters that CAN attack
    snapshot.nextAttackCombatant = getNextAttackMonster(combat);
    const targetCombatants = ordered.filter((c) => !isMonster(c.actor) && c.token);
    const monsterCombatants = ordered.filter((c) => isMonster(c.actor) && c.token);
    const ftPerStep = snapshot.grid?.distance ?? 5;

    // Build monstersThatCanAttack: only monsters with at least one target in range (tile-based)
    snapshot.monstersThatCanAttack = [];
    for (const mc of monsterCombatants) {
      const attackSum = summarizeActor(mc.actor, mc.token);
      const attacks = attackSum?.attacks ?? (attackSum?.firstAttack ? [attackSum.firstAttack] : []);
      const targs = targetCombatants.map((c) => {
        const steps = measureDistanceGridSteps(mc, c);
        const s = summarizeActor(c.actor, c.token);
        return {
          targetId: c.actor?.id,
          targetName: c.actor?.name ?? c.name,
          distanceFt: Math.round(measureDistanceFt(mc, c) * 10) / 10,
          distanceSteps: steps,
          ac: s?.ac ?? 10,
          conditions: s?.conditions ?? [],
        };
      });
      const canHitAny = attacks.some((atk) => {
        const reachFt = atk?.reach ?? 5;
        const maxSteps = reachFtToSteps(reachFt, ftPerStep);
        return targs.some((t) => t.distanceSteps <= maxSteps);
      });
      if (canHitAny) {
        snapshot.monstersThatCanAttack.push({
          combatant: mc,
          summary: attackSum,
          targetDistances: targs,
          attacks,
        });
      }
    }

    // Next-attack monster: prefer first monster-that-can-attack in initiative, else next-in-turn monster
    const canAttack = snapshot.monstersThatCanAttack[0];
    if (canAttack) {
      snapshot.nextAttackCombatant = canAttack.combatant;
      snapshot.nextAttackInTurn = canAttack.summary;
      snapshot.targetDistances = canAttack.targetDistances;
    } else if (snapshot.nextAttackCombatant?.token) {
      const attackSum = summarizeActor(snapshot.nextAttackCombatant.actor, snapshot.nextAttackCombatant.token);
      snapshot.nextAttackInTurn = attackSum;
      snapshot.targetDistances = targetCombatants.map((c) => {
        const steps = measureDistanceGridSteps(snapshot.nextAttackCombatant, c);
        const s = summarizeActor(c.actor, c.token);
        return {
          targetId: c.actor?.id,
          targetName: c.actor?.name ?? c.name,
          distanceFt: Math.round(measureDistanceFt(snapshot.nextAttackCombatant, c) * 10) / 10,
          distanceSteps: steps,
          ac: s?.ac ?? 10,
          conditions: s?.conditions ?? [],
        };
      });
    }

    for (const c of ordered) {
      const sum = summarizeActor(c.actor, c.token);
      if (sum) {
        snapshot.combatants.push(sum);
        if (sum.isMonster) snapshot.monsters.push(sum);
        if (sum.isPC) snapshot.players.push(sum);
      }
    }
  }

  // Also consider tokens on canvas that might not be in combat
  for (const t of tokens) {
    if (!t.actor) continue;
    const sum = summarizeActor(t.actor, t.document);
    if (sum && !snapshot.allOnTable.find((s) => s.id === sum.id)) {
      snapshot.allOnTable.push(sum);
    }
  }

  // Counts
  snapshot.counts = {
    monsters: snapshot.monsters.length,
    players: snapshot.players.length,
    total: snapshot.combatants.length,
  };

  return snapshot;
}
