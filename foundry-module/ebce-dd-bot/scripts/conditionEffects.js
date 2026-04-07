/**
 * EBCE D&D BOT - Condition Effects (Foundry module)
 *
 * D&D 5e condition mechanics for attack modifiers, targeting, and automation.
 * Mirrors ebce-bot/src/lib/conditionEffects.ts - used by macros and snapshot enrichment.
 *
 * Each condition defines whenAttacking, whenTargeted, proneSpecial, cannotSee, etc.
 */

/** @type {Record<string, { whenAttacking?: 'advantage'|'disadvantage', whenTargeted?: 'advantage'|'disadvantage', proneSpecial?: { meleeWithin5Ft: string, ranged: string }, cannotSee?: boolean, cannotTakeActions?: boolean, cannotMove?: boolean }>} */
export const CONDITION_EFFECTS = {
  blinded: {
    whenAttacking: "disadvantage",
    whenTargeted: "advantage",
    cannotSee: true,
  },
  charmed: {},
  deafened: {},
  exhaustion: {},
  frightened: {
    whenAttacking: "disadvantage",
  },
  grappled: {
    cannotMove: true,
  },
  incapacitated: {
    cannotTakeActions: true,
  },
  invisible: {
    whenAttacking: "advantage",
    whenTargeted: "disadvantage",
  },
  paralyzed: {
    cannotTakeActions: true,
    whenTargeted: "advantage",
  },
  petrified: {
    cannotTakeActions: true,
    cannotMove: true,
  },
  poisoned: {
    whenAttacking: "disadvantage",
  },
  prone: {
    proneSpecial: {
      meleeWithin5Ft: "advantage",
      ranged: "disadvantage",
    },
  },
  restrained: {
    whenAttacking: "disadvantage",
    whenTargeted: "advantage",
    cannotMove: true,
  },
  stunned: {
    cannotTakeActions: true,
    whenTargeted: "advantage",
  },
  unconscious: {
    cannotTakeActions: true,
    whenTargeted: "advantage",
  },
};

const CONDITION_NAME_TO_ID = {};
for (const id of Object.keys(CONDITION_EFFECTS)) {
  CONDITION_NAME_TO_ID[id] = id;
  CONDITION_NAME_TO_ID[id.toLowerCase()] = id;
  CONDITION_NAME_TO_ID[id.charAt(0).toUpperCase() + id.slice(1)] = id;
}

/**
 * Normalize condition name (from snapshot) to canonical id.
 */
export function normalizeConditionId(nameOrId) {
  if (!nameOrId || typeof nameOrId !== "string") return null;
  const trimmed = nameOrId.trim();
  const key = trimmed.toLowerCase();
  return CONDITION_NAME_TO_ID[trimmed] ?? CONDITION_NAME_TO_ID[key] ?? (CONDITION_EFFECTS[key] ? key : null);
}

/**
 * Compute attack roll modifiers from attacker and target conditions.
 * @param {string[]} attackerConditions
 * @param {string[]} targetConditions
 * @param {{ isRanged?: boolean, distanceFt?: number, attackerReachFt?: number }} context
 * @returns {{ advantage: number, disadvantage: number, net: number, summary: string }}
 */
export function getAttackModifiers(attackerConditions, targetConditions, context = {}) {
  const { isRanged = false, distanceFt = 5, attackerReachFt = 5 } = context;
  const withinMeleeRange = !isRanged && distanceFt <= Math.max(attackerReachFt, 5);

  let advantage = 0;
  let disadvantage = 0;
  const reasons = [];

  const addAdvantage = (reason) => {
    advantage++;
    reasons.push(`+ ${reason}`);
  };
  const addDisadvantage = (reason) => {
    disadvantage++;
    reasons.push(`- ${reason}`);
  };

  for (const c of attackerConditions) {
    const id = normalizeConditionId(c);
    if (!id) continue;
    const eff = CONDITION_EFFECTS[id];
    if (!eff) continue;
    if (eff.whenAttacking === "advantage") addAdvantage(`${c} (attacker)`);
    if (eff.whenAttacking === "disadvantage") addDisadvantage(`${c} (attacker)`);
  }

  for (const c of targetConditions) {
    const id = normalizeConditionId(c);
    if (!id) continue;
    const eff = CONDITION_EFFECTS[id];
    if (!eff) continue;

    if (eff.proneSpecial) {
      if (withinMeleeRange && eff.proneSpecial.meleeWithin5Ft === "advantage") {
        addAdvantage("target Prone (melee within 5 ft)");
      }
      if (isRanged && eff.proneSpecial.ranged === "disadvantage") {
        addDisadvantage("target Prone (ranged)");
      }
    } else {
      if (eff.whenTargeted === "advantage") addAdvantage(`target ${c}`);
      if (eff.whenTargeted === "disadvantage") addDisadvantage(`target ${c}`);
    }
  }

  const net = advantage - disadvantage;
  const summary = net > 0 ? "advantage" : net < 0 ? "disadvantage" : "normal";

  return {
    advantage,
    disadvantage,
    net,
    summary: reasons.length ? `${summary} (${reasons.join("; ")})` : summary,
  };
}

export function canTakeActions(conditions) {
  for (const c of conditions) {
    const id = normalizeConditionId(c);
    if (!id) continue;
    const eff = CONDITION_EFFECTS[id];
    if (eff?.cannotTakeActions) return false;
  }
  return true;
}

export function canSee(conditions) {
  for (const c of conditions) {
    const id = normalizeConditionId(c);
    if (!id) continue;
    const eff = CONDITION_EFFECTS[id];
    if (eff?.cannotSee) return false;
  }
  return true;
}

export function canMove(conditions) {
  for (const c of conditions) {
    const id = normalizeConditionId(c);
    if (!id) continue;
    const eff = CONDITION_EFFECTS[id];
    if (eff?.cannotMove) return false;
  }
  return true;
}
