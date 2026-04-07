import OBSWebSocket, { EventSubscription } from "obs-websocket-js";
import { Logger } from "pino";
import { randomUUID } from "node:crypto";
import { EventBus } from "../services/eventBus.js";
import { BaseMessage, ObsDirectivePayload } from "../types/messages.js";

export interface ObsClientConfig {
  url: string;
  password: string;
}

export class ObsClient {
  private obs = new OBSWebSocket();
  private connected = false;

  constructor(
    private readonly config: ObsClientConfig,
    private readonly bus: EventBus,
    private readonly logger: Logger
  ) {}

  async connect() {
    if (this.connected) return;
    await this.obs.connect(this.config.url, this.config.password, {
      rpcVersion: 1,
      eventSubscriptions: EventSubscription.All,
    });

    this.connected = true;
    this.logger.info("Connected to OBS WebSocket");

    this.obs.on("ConnectionClosed", () => {
      this.connected = false;
      this.logger.warn("OBS connection closed");
    });

    this.bus.on("obs:directive", async (msg) => {
      await this.handleDirective(msg.payload as unknown as ObsDirectivePayload);
    });
  }

  async showSource(sceneName: string, sourceName: string, visible: boolean) {
    await this.ensureConnected();
    const sceneItemId = await this.resolveSceneItemId(sceneName, sourceName);
    if (sceneItemId == null) throw new Error(`Scene item ${sourceName} not found`);
    await this.obs.call("SetSceneItemEnabled", {
      sceneName,
      sceneItemId,
      sceneItemEnabled: visible,
    });
  }

  private async handleDirective(payload: ObsDirectivePayload) {
    switch (payload.action) {
      case "showSource": {
        const sceneName = String(payload.data.sceneName);
        const sourceName = String(payload.data.sourceName);
        const visible = Boolean(payload.data.visible);
        await this.showSource(sceneName, sourceName, visible);
        break;
      }
      default:
        this.logger.warn({ payload }, "Unknown OBS directive");
    }
  }

  private async resolveSceneItemId(sceneName: string, sourceName: string): Promise<number> {
    await this.ensureConnected();
    const sceneItems = await this.obs.call("GetSceneItemList", { sceneName });
    const target = sceneItems.sceneItems.find((item) => (item as { sourceName?: string }).sourceName === sourceName) as { sceneItemId: number } | undefined;
    if (!target || target.sceneItemId == null) {
      throw new Error(`Source ${sourceName} not found in scene ${sceneName}`);
    }
    return Number(target.sceneItemId);
  }

  private async ensureConnected() {
    if (!this.connected) {
      await this.connect();
    }
  }

  emitAck(action: string) {
    const message: BaseMessage = {
      source: "obs",
      event: action,
      timestamp: new Date().toISOString(),
      nonce: randomUUID(),
      payload: {},
    };
    this.bus.emit("message", message);
  }
}
