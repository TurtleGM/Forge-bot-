/**
 * EventSub WebSocket Client
 *
 * Connects to Twitch's EventSub over WebSocket to receive channel point redemptions
 * (and potentially other events). No public URL or ngrok needed — the bot connects
 * outbound to Twitch.
 *
 * Flow:
 * 1. Connect to wss://eventsub.wss.twitch.tv/ws
 * 2. Receive welcome message with session_id
 * 3. Within 10 seconds, subscribe to channel.channel_points_custom_reward_redemption.add
 * 4. Receive notification messages when viewers redeem
 */

import WebSocket from "ws";
import { randomUUID } from "node:crypto";
import { EventBus } from "../services/eventBus.js";
import { BaseMessage, ChannelPointPayload } from "../types/messages.js";
import type { Logger } from "pino";

const EVENTSUB_WS_URL = "wss://eventsub.wss.twitch.tv/ws";
const SUBSCRIPTION_WINDOW_SEC = 10;
const KEEPALIVE_TIMEOUT_SEC = 30;

interface EventSubMessage {
  metadata?: { message_type: string };
  payload?: Record<string, unknown>;
}

export interface EventSubConfig {
  channel: string;
  accessToken: string;
  clientId: string;
  /** Pre-resolved broadcaster user ID (numeric). If not set, we fetch it. */
  broadcasterId?: string;
}

export class EventSubClient {
  private ws: WebSocket | null = null;
  private sessionId: string | null = null;
  private reconnectUrl: string | null = null;
  private keepaliveTimer: ReturnType<typeof setTimeout> | null = null;
  private broadcasterId: string | null = null;

  constructor(
    private readonly config: EventSubConfig,
    private readonly bus: EventBus,
    private readonly logger: Logger
  ) {}

  async connect(): Promise<void> {
    if (this.ws?.readyState === WebSocket.OPEN) {
      return;
    }

    const isReconnect = Boolean(this.reconnectUrl);
    const url = this.reconnectUrl ?? EVENTSUB_WS_URL;
    this.logger.info({ url, isReconnect }, "EventSub: Connecting to Twitch...");
    this.reconnectUrl = null;

    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(`${url}?keepalive_timeout_seconds=${KEEPALIVE_TIMEOUT_SEC}`);

      const onMessage = (data: WebSocket.RawData) => {
        try {
          const parsed = JSON.parse(data.toString()) as EventSubMessage;
          this.handleMessage(parsed);
        } catch (err) {
          this.logger.warn({ err }, "EventSub: Failed to parse message");
        }
      };

      this.ws.on("open", () => {
        this.logger.info("EventSub: WebSocket connected");
      });

      this.ws.on("message", onMessage);

      this.ws.on("close", (code, reason) => {
        this.logger.info({ code, reason: reason.toString() }, "EventSub: Connection closed");
        this.clearKeepalive();
        this.ws = null;
        this.sessionId = null;
      });

      this.ws.on("error", (err) => {
        this.logger.error({ err }, "EventSub: WebSocket error");
        reject(err);
      });

      this.ws.once("message", (data: WebSocket.RawData) => {
        try {
          const parsed = JSON.parse(data.toString()) as EventSubMessage;
          if (parsed.metadata?.message_type === "session_welcome") {
            this.sessionId = (parsed.payload?.session as { id?: string })?.id ?? null;
            if (!this.sessionId) {
              reject(new Error("EventSub: No session_id in welcome"));
              return;
            }
            if (isReconnect) {
              this.logger.info("EventSub: Reconnected, subscriptions preserved");
              resolve();
              return;
            }
            this.logger.info({ sessionId: this.sessionId }, "EventSub: Got session, subscribing...");
            this.subscribeToRedemptions()
              .then(() => resolve())
              .catch(reject);
          } else {
            reject(new Error(`EventSub: Unexpected first message: ${parsed.metadata?.message_type}`));
          }
        } catch (err) {
          reject(err);
        }
      });
    });
  }

  disconnect(): void {
    this.clearKeepalive();
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.sessionId = null;
    this.reconnectUrl = null;
    this.logger.info("EventSub: Disconnected");
  }

  private async getBroadcasterId(): Promise<string> {
    if (this.broadcasterId) return this.broadcasterId;
    if (this.config.broadcasterId) {
      this.broadcasterId = this.config.broadcasterId;
      return this.broadcasterId;
    }

    const res = await fetch(
      `https://api.twitch.tv/helix/users?login=${encodeURIComponent(this.config.channel)}`,
      {
        headers: {
          Authorization: `Bearer ${this.config.accessToken}`,
          "Client-Id": this.config.clientId,
        },
      }
    );

    if (!res.ok) {
      throw new Error(`EventSub: Failed to get broadcaster ID: ${res.status} ${await res.text()}`);
    }

    const json = (await res.json()) as { data?: { id?: string }[] };
    const id = json.data?.[0]?.id;
    if (!id) {
      throw new Error(`EventSub: No user found for channel ${this.config.channel}`);
    }
    this.broadcasterId = id;
    this.logger.info({ broadcasterId: id }, "EventSub: Resolved broadcaster ID");
    return id;
  }

  private async subscribeToRedemptions(): Promise<void> {
    const broadcasterId = await this.getBroadcasterId();
    if (!this.sessionId) throw new Error("EventSub: No session ID");

    const body = {
      type: "channel.channel_points_custom_reward_redemption.add",
      version: "1",
      condition: { broadcaster_user_id: broadcasterId },
      transport: { method: "websocket", session_id: this.sessionId },
    };

    const res = await fetch("https://api.twitch.tv/helix/eventsub/subscriptions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.config.accessToken}`,
        "Client-Id": this.config.clientId,
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const text = await res.text();
      throw new Error(`EventSub: Failed to subscribe: ${res.status} ${text}`);
    }

    const json = (await res.json()) as { data?: unknown[] };
    this.logger.info(
      { subscriptionCount: json.data?.length ?? 0 },
      "EventSub: Subscribed to channel point redemptions"
    );
  }

  private handleMessage(msg: EventSubMessage): void {
    const type = msg.metadata?.message_type;

    switch (type) {
      case "session_welcome":
        this.resetKeepalive();
        break;

      case "session_keepalive":
        this.resetKeepalive();
        break;

      case "session_reconnect":
        this.reconnectUrl = (msg.payload?.session as { reconnect_url?: string })?.reconnect_url ?? null;
        if (this.reconnectUrl) {
          this.logger.info("EventSub: Reconnect requested, switching to new URL...");
          this.ws?.close();
          this.ws = null;
          this.sessionId = null;
          this.connect().catch((err) => this.logger.error({ err }, "EventSub: Reconnect failed"));
        }
        break;

      case "revocation":
        this.logger.warn(
          { payload: msg.payload },
          "EventSub: Subscription revoked (token expired, user removed, or version deprecated)"
        );
        break;

      case "notification": {
        this.resetKeepalive();
        const subType = (msg.metadata as { subscription_type?: string })?.subscription_type;
        if (subType === "channel.channel_points_custom_reward_redemption.add") {
          this.handleRedemption(msg.payload);
        }
        break;
      }

      default:
        this.logger.debug({ type }, "EventSub: Unhandled message type");
    }
  }

  private handleRedemption(payload: Record<string, unknown> | undefined): void {
    const event = payload?.event as {
      id?: string;
      user_id?: string;
      user_login?: string;
      user_name?: string;
      user_input?: string;
      reward?: { id?: string; title?: string; cost?: number };
      redeemed_at?: string;
    } | undefined;

    if (!event?.reward?.id) {
      this.logger.warn({ payload }, "EventSub: Malformed redemption event");
      return;
    }

    const channelPayload: ChannelPointPayload = {
      rewardId: event.reward.id,
      user: event.user_name ?? event.user_login ?? "unknown",
      input: event.user_input ?? undefined,
      cost: event.reward.cost,
      redemptionId: event.id,
    };

    const base: BaseMessage<ChannelPointPayload> = {
      source: "twitch",
      event: "channel.redeem",
      timestamp: new Date().toISOString(),
      nonce: randomUUID(),
      payload: channelPayload,
    };

    this.logger.debug(
      { rewardId: channelPayload.rewardId, user: channelPayload.user, redemptionId: channelPayload.redemptionId },
      "EventSub: Redemption received"
    );

    this.bus.emit("twitch:redeem", base as unknown as BaseMessage);
    this.bus.emit("message", base as unknown as BaseMessage);
  }

  private resetKeepalive(): void {
    this.clearKeepalive();
    this.keepaliveTimer = setTimeout(() => {
      this.logger.warn("EventSub: Keepalive timeout, reconnecting...");
      this.ws?.close();
      this.ws = null;
      this.sessionId = null;
      this.connect().catch((err) => this.logger.error({ err }, "EventSub: Reconnect failed"));
    }, (KEEPALIVE_TIMEOUT_SEC + 5) * 1000);
  }

  private clearKeepalive(): void {
    if (this.keepaliveTimer) {
      clearTimeout(this.keepaliveTimer);
      this.keepaliveTimer = null;
    }
  }
}
