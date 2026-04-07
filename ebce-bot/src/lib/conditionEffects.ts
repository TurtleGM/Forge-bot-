/**
 * EBCE D&D BOT - Condition Effects
 *
 * D&D 5e condition mechanics for attack modifiers, targeting, and automation.
 * Used when interpreting table snapshot data for dice rolls, targeting decisions, etc.
 *
 * Each condition defines:
 * - whenAttacking: modifier on this creature's attack rolls (attacker has condition)
 * - whenTargeted: modifier on attacks against this creature (target has condition)
 * - proneSpecial: for Prone only - melee within 5ft vs ranged
 * - cannotSee: affects sight-based targeting
 * - cannotTakeActions: incapacitated-type effects
 */

export type Modifier = "advantage" | "disadvantage";

export interface ConditionEffect {
  /** When this creature attacks: modifier on its attack rolls */
  whenAttacking?: Modifier;
  /** When this creature is targeted: modifier on attackers' rolls against it */
  whenTargeted?: Modifier;
  /** Prone-specific: melee within 5ft gets advantage, ranged gets disadvantage */
  proneSpecial?: {
    meleeWithin5Ft: Modifier;
    ranged: Modifier;
  };
  /** Creature cannot see (blind, heavily obscured) - affects targeting logic */
  cannotSee?: boolean;
  /** Creature cannot take actions or reactions */
  cannotTakeActions?: boolean;
  /** Creature cannot move (speed 0) */
  cannotMove?: boolean;
}

/** Condition id (lowercase) to effect config. Matches Foundry/D&D 5e status effect ids. */
export const CONDITION_EFFECTS: Record<string, ConditionEffect> = {
  blinded: {
    whenAttacking: "disadvantage",
    whenTargeted: "advantage",
    cannotSee: true,
  },
  charmed: {
    // Can't attack charmer; charmer has advantage on social - not attack modifier
  },
  deafened: {
    // Can't hear, fails hearing checks - no attack modifier
  },
  exhaustion: {
    // Level-dependent (1–6); level 3+ gives disadvantage on attacks. We don't have level in snapshot.
  },
  frightened: {
    whenAttacking: "disadvantage",
    // Can't willingly move closer to source of fear
  },
  grappled: {
    cannotMove: true,
    // No direct attack modifier; grappler may restrain
  },
  incapacitated: {
    cannotTakeActions: true,
  },
  invisible: {
    whenAttacking: "advantage",
    whenTargeted: "disadvantage",
    // Can't be seen without special senses
  },
  paralyzed: {
    cannotTakeActions: true,
    whenTargeted: "advantage",
    // Melee within 5ft = auto crit (handled separately)
  },
  petrified: {
    cannotTakeActions: true,
    cannotMove: true,
    // Treated as object
  },
  poisoned: {
    whenAttacking: "disadvantage",
    // Ability checks too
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
    // Melee within 5ft = auto crit; drops items; etc.
  },
};

/** Map display names / variants to canonical id */
const CONDITION_NAME_TO_ID: Record<string, string> = {};
for (const id of Object.keys(CONDITION_EFFECTS)) {
  CONDITION_NAME_TO_ID[id] = id;
  CONDITION_NAME_TO_ID[id.toLowerCase()] = id;
  const cap = id.charAt(0).toUpperCase() + id.slice(1);
  CONDITION_NAME_TO_ID[cap] = id;
}

/**
 * Normalize a condition name (from snapshot) to canonical id.
 * Handles "Grappled", "grappled", "Blinded", etc.
 */
export function normalizeConditionId(nameOrId: string): string | null {
  if (!nameOrId || typeof nameOrId !== "string") return null;
  const trimmed = nameOrId.trim();
  const key = trimmed.toLowerCase();
  return CONDITION_NAME_TO_ID[trimmed] ?? CONDITION_NAME_TO_ID[key] ?? (CONDITION_EFFECTS[key] ? key : null);
}

export interface AttackContext {
  isRanged?: boolean;
  /** Distance from attacker to target in feet (for prone: within 5ft = melee advantage) */
  distanceFt?: number;
  /** Attacker's reach in feet (for melee) */
  attackerReachFt?: number;
}

export interface AttackModifierResult {
  advantage: number;
  disadvantage: number;
  /** Net: positive = advantage, negative = disadvantage, 0 = normal */
  net: number;
  /** Human-readable summary */
  summary: string;
}

/**
 * Compute attack roll modifiers from attacker and target conditions.
 * Multiple advantage/disadvantage instances don't stack; they cancel (one of each = normal).
 *
 * @param attackerConditions - Conditions on the attacking creature (e.g. monster)
 * @param targetConditions - Conditions on the target (e.g. player)
 * @param context - Attack type and distance for prone/ranged rules
 */
export function getAttackModifiers(
  attackerConditions: string[],
  targetConditions: string[],
  context: AttackContext = {}
): AttackModifierResult {
  const { isRanged = false, distanceFt = 5, attackerReachFt = 5 } = context;
  const withinMeleeRange = !isRanged && distanceFt <= Math.max(attackerReachFt, 5);

  let advantage = 0;
  let disadvantage = 0;
  const reasons: string[] = [];

  const addAdvantage = (reason: string) => {
    advantage++;
    reasons.push(`+ ${reason}`);
  };
  const addDisadvantage = (reason: string) => {
    disadvantage++;
    reasons.push(`- ${reason}`);
  };

  // Attacker conditions (affect attacker's roll)
  for (const c of attackerConditions) {
    const id = normalizeConditionId(c);
    if (!id) continue;
    const eff = CONDITION_EFFECTS[id];
    if (!eff) continue;
    if (eff.whenAttacking === "advantage") addAdvantage(`${c} (attacker)`);
    if (eff.whenAttacking === "disadvantage") addDisadvantage(`${c} (attacker)`);
  }

  // Target conditions (affect attacks against target)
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
  let summary = "normal";
  if (net > 0) summary = "advantage";
  else if (net < 0) summary = "disadvantage";

  return {
    advantage,
    disadvantage,
    net,
    summary: reasons.length ? `${summary} (${reasons.join("; ")})` : summary,
  };
}

/**
 * Check if a creature can take actions (not incapacitated, stunned, etc.).
 */
export function canTakeActions(conditions: string[]): boolean {
  for (const c of conditions) {
    const id = normalizeConditionId(c);
    if (!id) continue;
    const eff = CONDITION_EFFECTS[id];
    if (eff?.cannotTakeActions) return false;
  }
  return true;
}

/**
 * Check if a creature can see (for targeting - blinded creatures can't see).
 */
export function canSee(conditions: string[]): boolean {
  for (const c of conditions) {
    const id = normalizeConditionId(c);
    if (!id) continue;
    const eff = CONDITION_EFFECTS[id];
    if (eff?.cannotSee) return false;
  }
  return true;
}

/**
 * Check if a creature can move (grappled, restrained, etc.).
 */
export function canMove(conditions: string[]): boolean {
  for (const c of conditions) {
    const id = normalizeConditionId(c);
    if (!id) continue;
    const eff = CONDITION_EFFECTS[id];
    if (eff?.cannotMove) return false;
  }
  return true;
}
