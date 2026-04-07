import { z } from "zod";

function parseRewardIdMapping(val: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!val?.trim()) return out;
  try {
    const parsed = JSON.parse(val) as Record<string, string>;
    const valid = [
      "attack",
      "heal",
      "shield",
      "recharge",
      "rerollsave",
      "roar",
      "savagery",
      "pshield",
      "enrage",
      "refresh",
      "confuse",
      "summon",
    ];
    for (const [id, type] of Object.entries(parsed)) {
      if (valid.includes(type as any)) out[id.toLowerCase().trim()] = type as any;
    }
  } catch {
    // Ignore invalid JSON
  }
  return out;
}

const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  LOG_LEVEL: z.string().default("info"),
  TWITCH_CHANNEL: z.string().min(1),
  TWITCH_CLIENT_ID: z.string().min(1),
  TWITCH_CLIENT_SECRET: z.string().min(1),
  TWITCH_BOT_ACCESS_TOKEN: z.string().min(1),
  TWITCH_BOT_REFRESH_TOKEN: z.string().min(1),
  TWITCH_REDIRECT_URI: z.string().url(),
  /** Use EventSub WebSocket for redemptions instead of tmi.js (needed for refunds) */
  USE_EVENTSUB_REDEMPTIONS: z
    .string()
    .optional()
    .default("false")
    .transform((v) => v === "true" || v === "1"),
  OBS_WS_URL: z.string().url(),
  OBS_WS_PASSWORD: z.string().min(1),
  FOUNDRY_SHARED_SECRET: z.string().min(12),
  // Cooldown: block Twitch commands/redemptions when on cooldown
  COOLDOWN_ENABLED: z
    .string()
    .optional()
    .default("false")
    .transform((v) => v === "true" || v === "1"),
  COOLDOWN_WINDOW: z.coerce.number().int().positive().default(120),
  COOLDOWN_PENALTY: z.coerce.number().int().min(0).default(15),
  COOLDOWN_BASE_ATTACK: z.coerce.number().int().min(5).default(45),
  COOLDOWN_BASE_HEAL: z.coerce.number().int().min(5).default(30),
  COOLDOWN_BASE_SHIELD: z.coerce.number().int().min(5).default(20),
  COOLDOWN_BASE_RECHARGE: z.coerce.number().int().min(5).default(30),
  COOLDOWN_BASE_REROLLSAVE: z.coerce.number().int().min(5).default(25),
  COOLDOWN_BASE_ROAR: z.coerce.number().int().min(5).default(10),
  COOLDOWN_BASE_SUMMON: z.coerce.number().int().min(5).default(60),
  /** JSON object: {"reward-uuid":"heal","other-uuid":"attack"} */
  COOLDOWN_REWARD_IDS: z.string().optional().transform(parseRewardIdMapping),
});

export type AppConfig = z.infer<typeof EnvSchema>;

export function loadEnv(): AppConfig {
  const parsed = EnvSchema.safeParse(process.env);
  if (!parsed.success) {
    const flattened = parsed.error.flatten();
    throw new Error(
      `Invalid environment configuration: ${JSON.stringify(flattened.fieldErrors)}`
    );
  }

  return parsed.data;
}
