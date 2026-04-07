import tmi from "tmi.js";
import { randomUUID } from "node:crypto";
import { EventBus } from "../services/eventBus.js";
import { BaseMessage, ChannelPointPayload, TwitchCommandPayload } from "../types/messages.js";
import { Logger } from "pino";

export interface TwitchClientConfig {
  channel: string;
  accessToken: string;
  refreshToken: string;
  clientId: string;
  clientSecret: string;
  /** When true, don't emit redemptions here — EventSub handles them */
  useEventSubForRedemptions?: boolean;
}

export class TwitchClient {
  private client: tmi.Client | null = null;

  constructor(
    private readonly config: TwitchClientConfig,
    private readonly bus: EventBus,
    private readonly logger: Logger
  ) {}

  async connect() {
    if (this.client) {
      return;
    }

    this.client = new tmi.Client({
      options: { debug: false },
      identity: {
        username: this.config.channel,
        password: `oauth:${this.config.accessToken}`,
      },
      channels: [this.config.channel],
    });

    this.registerHandlers(this.client);

    await this.client.connect();
    this.logger.info({ channel: this.config.channel }, "Connected to Twitch chat");
  }

  private registerHandlers(client: tmi.Client) {
    client.on("message", (_channel, tags, message, self) => {
      if (self) return;

      const user = tags["display-name"] ?? tags["username"] ?? "unknown";
      if (!message.startsWith("!")) {
        return;
      }

      const [command, ...rest] = message.slice(1).trim().split(/\s+/);
      const base: BaseMessage<TwitchCommandPayload> = {
        source: "twitch",
        event: "chat.command",
        timestamp: new Date().toISOString(),
        nonce: randomUUID(),
        payload: {
          command: command.toLowerCase(),
          user,
          args: rest,
          messageId: tags.id,
          isMod: Boolean(tags.mod),
          isBroadcaster: Boolean(tags.badges?.broadcaster),
        },
      };

      this.bus.emit("twitch:command", base as unknown as BaseMessage);
      this.bus.emit("message", base as unknown as BaseMessage);
    });

    client.on("message", (_channel, tags, message, self) => {
      if (self) return;
      const rewardId = tags["custom-reward-id"];
      if (!rewardId) return;
      if (this.config.useEventSubForRedemptions) return;

      const base: BaseMessage<ChannelPointPayload> = {
        source: "twitch",
        event: "channel.redeem",
        timestamp: new Date().toISOString(),
        nonce: randomUUID(),
        payload: {
          rewardId,
          user: tags["display-name"] ?? tags["username"] ?? "unknown",
          input: message,
          cost: Number(tags["reward-cost"]) || undefined,
        },
      };

      this.bus.emit("twitch:redeem", base as unknown as BaseMessage);
      this.bus.emit("message", base as unknown as BaseMessage);
    });
  }
}
