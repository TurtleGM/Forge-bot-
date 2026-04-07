import "dotenv/config";
import { loadEnv } from "./config/env.js";
import { createLogger } from "./logger.js";
import { EventBus } from "./services/eventBus.js";
import { FoundryQueue } from "./services/foundryQueue.js";
import { startHttpServer } from "./http/server.js";
import { TwitchClient } from "./adapters/twitchClient.js";
import { ObsClient } from "./adapters/obsClient.js";
import { setCooldownConfig } from "./services/commandCooldowns.js";

async function main() {
  const config = loadEnv();
  const logger = createLogger(config.LOG_LEVEL);

  // Validate Twitch token and refresh if expired (fixes 401 Invalid OAuth token)
  const { ensureValidTwitchToken } = await import("./services/twitchAuth.js");
  const validatedConfig = await ensureValidTwitchToken(config, logger);

  const bus = new EventBus();
  const queue = new FoundryQueue();

  setCooldownConfig({
    enabled: validatedConfig.COOLDOWN_ENABLED ?? false,
    windowSec: validatedConfig.COOLDOWN_WINDOW ?? 120,
    penaltySec: validatedConfig.COOLDOWN_PENALTY ?? 15,
    base: {
      attack: validatedConfig.COOLDOWN_BASE_ATTACK ?? 45,
      heal: validatedConfig.COOLDOWN_BASE_HEAL ?? 30,
      shield: validatedConfig.COOLDOWN_BASE_SHIELD ?? 20,
      recharge: validatedConfig.COOLDOWN_BASE_RECHARGE ?? 30,
      rerollsave: validatedConfig.COOLDOWN_BASE_REROLLSAVE ?? 25,
      roar: validatedConfig.COOLDOWN_BASE_ROAR ?? 10,
      savagery: 25,
      pshield: 20,
      enrage: 20,
      refresh: 25,
      confuse: 15,
      summon: validatedConfig.COOLDOWN_BASE_SUMMON ?? 60,
    },
    rewardIds: (validatedConfig.COOLDOWN_REWARD_IDS ?? {}) as Record<string, import("./services/commandCooldowns.js").CooldownType>,
  });

  startHttpServer({ config: validatedConfig, bus, queue, logger });

  const twitchClient = new TwitchClient(
    {
      channel: validatedConfig.TWITCH_CHANNEL,
      accessToken: validatedConfig.TWITCH_BOT_ACCESS_TOKEN,
      refreshToken: validatedConfig.TWITCH_BOT_REFRESH_TOKEN,
      clientId: validatedConfig.TWITCH_CLIENT_ID,
      clientSecret: validatedConfig.TWITCH_CLIENT_SECRET,
      useEventSubForRedemptions: validatedConfig.USE_EVENTSUB_REDEMPTIONS,
    },
    bus,
    logger.child({ adapter: "twitch" })
  );

  let eventSubClient: import("./adapters/eventSubClient.js").EventSubClient | null = null;
  if (validatedConfig.USE_EVENTSUB_REDEMPTIONS) {
    const { EventSubClient } = await import("./adapters/eventSubClient.js");
    eventSubClient = new EventSubClient(
      {
        channel: validatedConfig.TWITCH_CHANNEL,
        accessToken: validatedConfig.TWITCH_BOT_ACCESS_TOKEN,
        clientId: validatedConfig.TWITCH_CLIENT_ID,
      },
      bus,
      logger.child({ adapter: "eventsub" })
    );
    await eventSubClient.connect();
  }

  const obsClient = new ObsClient(
    {
      url: validatedConfig.OBS_WS_URL,
      password: validatedConfig.OBS_WS_PASSWORD,
    },
    bus,
    logger.child({ adapter: "obs" })
  );

  await Promise.all([twitchClient.connect(), obsClient.connect()]);
  logger.info("EBCE D&D BOT is online");
}

main().catch((error) => {
  console.error("Fatal error bootstrapping EBCE D&D BOT", error);
  process.exitCode = 1;
});
