import cors from "cors";
import express from "express";
import type { Server } from "http";
import { Logger } from "pino";
import { AppConfig } from "../config/env.js";
import { EventBus } from "../services/eventBus.js";
import { FoundryQueue } from "../services/foundryQueue.js";
import {
  getCooldownTypeFromCommand,
  getCooldownTypeFromRewardId,
  checkCooldown,
  recordUse,
} from "../services/commandCooldowns.js";
import { cancelRedemption, getBroadcasterId } from "../services/twitchRefund.js";
import { createFoundryRouter } from "./routes/foundry.js";

export interface HttpServerDeps {
  config: AppConfig;
  bus: EventBus;
  queue: FoundryQueue;
  logger: Logger;
}

export function startHttpServer({ config, bus, queue, logger }: HttpServerDeps): Server {
  const app = express();
  // CORS must run first so Foundry (browser) can reach /foundry/tasks and /foundry/events
  app.use(cors({ origin: true, credentials: false }));
  app.use(express.json());

  app.get("/healthz", (_req, res) => {
    res.json({ status: "ok", timestamp: new Date().toISOString() });
  });

  app.get("/donations/latest", (req, res) => {
    const secret = req.header("x-foundry-secret");
    if (!secret || secret !== config.FOUNDRY_SHARED_SECRET) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    // TODO: Read from StreamElements/StreamLabs/donations file
    res.json({ amount: 0, note: "Donations not configured" });
  });

  app.use(
    "/foundry",
    createFoundryRouter(
      {
        sharedSecret: config.FOUNDRY_SHARED_SECRET,
        twitchChannel: config.TWITCH_CHANNEL,
        twitchAccessToken: config.TWITCH_BOT_ACCESS_TOKEN,
        twitchClientId: config.TWITCH_CLIENT_ID,
      },
      queue,
      bus,
      logger
    )
  );

  const server = app.listen(config.PORT, () => {
    logger.info({ port: config.PORT }, "HTTP server listening");
  });

  wireBusToQueue(bus, queue, config, logger);

  return server;
}

function wireBusToQueue(bus: EventBus, queue: FoundryQueue, config: AppConfig, logger: Logger) {
  const forward = (messageName: string) => (payload: any) => {
    queue.enqueue(payload);
    logger.debug({ event: messageName, queueSize: queue.size() }, "Queued message for Foundry");
  };

  bus.on("twitch:command", (payload: any) => {
    const cmd = payload?.payload?.command ?? "";
    const type = getCooldownTypeFromCommand(cmd);
    if (type) {
      const check = checkCooldown(type);
      if (!check.allowed) {
        logger.info(
          { command: cmd, type, remainingSeconds: check.remainingSeconds },
          "Cooldown active — not queuing Twitch command"
        );
        return;
      }
    }
    forward("twitch:command")(payload);
    if (type) recordUse(type);
  });

  bus.on("twitch:redeem", async (payload: any) => {
    const redeem = payload?.payload ?? {};
    const rewardId = redeem.rewardId ?? redeem.reward_id ?? "";
    const redemptionId = redeem.redemptionId ?? redeem.redemption_id ?? "";
    const type = getCooldownTypeFromRewardId(rewardId);
    if (type) {
      const check = checkCooldown(type);
      if (!check.allowed) {
        logger.info(
          { rewardId, type, remainingSeconds: check.remainingSeconds },
          "Cooldown active — not queuing channel redeem"
        );
        if (redemptionId) {
          const broadcasterId = await getBroadcasterId(
            config.TWITCH_CHANNEL,
            config.TWITCH_BOT_ACCESS_TOKEN,
            config.TWITCH_CLIENT_ID,
            logger
          );
          if (broadcasterId) {
            await cancelRedemption(
              {
                broadcasterId,
                rewardId,
                redemptionId,
                accessToken: config.TWITCH_BOT_ACCESS_TOKEN,
                clientId: config.TWITCH_CLIENT_ID,
              },
              logger
            );
          }
        }
        return;
      }
      // Map channel point redemption to chat.command so Foundry routes to the right flow
      const input = String(redeem.input ?? redeem.message ?? "").trim().toLowerCase();
      const args = input ? input.split(/\s+/) : [];
      const chatPayload = {
        ...payload,
        event: "chat.command",
        payload: {
          command: type,
          args,
          user: redeem.user ?? "viewer",
          message: `!${type}${input ? ` ${input}` : ""}`,
          source: "channel.redeem",
          rewardId,
          redemptionId: redeem.redemptionId ?? redeem.redemption_id,
          input,
          cost: redeem.cost,
        },
      };
      forward("twitch:redeem")(chatPayload);
      recordUse(type);
    } else {
      // No mapping: forward raw channel.redeem for EBCE.ChannelPoint macro
      forward("twitch:redeem")(payload);
    }
  });

  bus.on("obs:directive", forward("obs:directive"));
}
