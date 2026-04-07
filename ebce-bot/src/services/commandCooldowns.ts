/**
 * EBCE D&D BOT - Escalating command cooldowns (Twitch/bot side)
 * Blocks Twitch chat commands and channel redemptions from reaching Foundry when on cooldown.
 * Cooldown grows when the same type is used repeatedly in a short time window.
 */

export type CooldownType =
  | "attack"
  | "heal"
  | "shield"
  | "recharge"
  | "rerollsave"
  | "roar"
  | "savagery"
  | "pshield"
  | "enrage"
  | "refresh"
  | "confuse"
  | "summon";

const CMD_TO_TYPE: Record<string, CooldownType> = {
  attack: "attack",
  shield: "shield",
  raiseac: "shield",
  defend: "shield",
  recharge: "recharge",
  savagery: "savagery",
  heal: "heal",
  healminor: "heal",
  healmid: "heal",
  healmajor: "heal",
  healgreater: "heal",
  rerollsave: "rerollsave",
  save: "rerollsave",
  breaksave: "rerollsave",
  roar: "roar",
  intimidate: "roar",
  taunt: "roar",
  pshield: "pshield",
  pshieldplayer: "pshield",
  shieldplayer: "pshield",
  enrage: "enrage",
  refresh: "refresh",
  confuse: "confuse",
  summon: "summon",
};

const useTimestamps: Record<CooldownType, number[]> = {} as any;
const lastUse: Record<CooldownType, { useAt: number; cooldownSec: number }> = {} as any;

export interface CooldownConfig {
  enabled: boolean;
  windowSec: number;
  penaltySec: number;
  base: Record<CooldownType, number>;
  /** Map reward UUID -> cooldown type for channel point redemptions */
  rewardIds: Record<string, CooldownType>;
}

const DEFAULT_CONFIG: CooldownConfig = {
  enabled: false,
  windowSec: 120,
  penaltySec: 15,
  base: {
    attack: 45,
    heal: 30,
    shield: 20,
    recharge: 30,
    rerollsave: 25,
    roar: 10,
    savagery: 25,
    pshield: 20,
    enrage: 20,
    refresh: 25,
    confuse: 15,
    summon: 60,
  },
  rewardIds: {},
};

let config: CooldownConfig = { ...DEFAULT_CONFIG };

export function setCooldownConfig(cfg: Partial<CooldownConfig>) {
  config = { ...DEFAULT_CONFIG, ...config, ...cfg };
}

function getRecentCount(type: CooldownType): number {
  const now = Date.now();
  const cutoff = now - config.windowSec * 1000;
  if (!useTimestamps[type]) return 0;
  useTimestamps[type] = useTimestamps[type].filter((t) => t > cutoff);
  return useTimestamps[type].length;
}

export function getCooldownTypeFromCommand(cmd: string): CooldownType | null {
  if (!cmd || typeof cmd !== "string") return null;
  const key = cmd.toLowerCase().trim();
  if (CMD_TO_TYPE[key]) return CMD_TO_TYPE[key];
  if (key.includes("heal")) return "heal";
  if (key.includes("attack")) return "attack";
  return null;
}

export function getCooldownTypeFromRewardId(rewardId: string): CooldownType | null {
  if (!rewardId || typeof rewardId !== "string") return null;
  const id = rewardId.toLowerCase().trim();
  return config.rewardIds[id] ?? null;
}

export interface CooldownCheckResult {
  allowed: boolean;
  remainingSeconds?: number;
  nextAllowedAt?: number;
}

export function checkCooldown(type: CooldownType): CooldownCheckResult {
  if (!config.enabled || !type) return { allowed: true };

  const now = Date.now();
  const lu = lastUse[type];
  if (!lu) return { allowed: true };

  const nextAllowedAt = lu.useAt + lu.cooldownSec * 1000;
  const remainingMs = nextAllowedAt - now;

  if (remainingMs <= 0) return { allowed: true };
  return {
    allowed: false,
    remainingSeconds: Math.ceil(remainingMs / 1000),
    nextAllowedAt,
  };
}

export function recordUse(type: CooldownType): void {
  if (!type || !config.enabled) return;

  const now = Date.now();
  const cutoff = now - config.windowSec * 1000;
  if (!useTimestamps[type]) useTimestamps[type] = [];
  useTimestamps[type] = useTimestamps[type].filter((t) => t > cutoff);
  const recentCount = useTimestamps[type].length;
  useTimestamps[type].push(now);

  const base = config.base[type] ?? 30;
  const penalty = recentCount * config.penaltySec;
  const cooldownSec = base + penalty;

  lastUse[type] = { useAt: now, cooldownSec };
}
