import { Router } from "express";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { Logger } from "pino";
import { EventBus } from "../../services/eventBus.js";
import { FoundryQueue } from "../../services/foundryQueue.js";
import { cancelRedemption, getBroadcasterId } from "../../services/twitchRefund.js";
import { BaseMessage } from "../../types/messages.js";
import { getAttackModifiers } from "../../lib/conditionEffects.js";

export interface FoundryRouteConfig {
  sharedSecret: string;
  twitchChannel?: string;
  twitchAccessToken?: string;
  twitchClientId?: string;
}

export function createFoundryRouter(
  config: FoundryRouteConfig,
  queue: FoundryQueue,
  bus: EventBus,
  logger: Logger
) {
  const router = Router();

  router.use((req, res, next) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, x-foundry-secret, x-foundry-user-role, ngrok-skip-browser-warning");
    if (req.method === "OPTIONS") {
      return res.status(204).send();
    }
    const secret = req.header("x-foundry-secret");
    if (!secret || secret !== config.sharedSecret) {
      logger.warn("Blocked request with invalid shared secret");
      return res.status(401).json({ error: "Unauthorized" });
    }
    return next();
  });

  router.post("/events", async (req, res) => {
    const payload = req.body as BaseMessage;
    logger.debug({ payload }, "Received Foundry event");
    bus.emit("foundry:ack", payload);
    bus.emit("message", payload);
    if (payload.event === "obs.directive") {
      bus.emit("obs:directive", payload);
    }
    if (payload.event === "channel.refund") {
      const p = (payload.payload ?? {}) as Record<string, unknown>;
      const redemptionId = String(p.redemptionId ?? p.redemption_id ?? "").trim();
      const rewardId = String(p.rewardId ?? p.reward_id ?? "").trim();
      if (redemptionId && rewardId && config.twitchChannel && config.twitchAccessToken && config.twitchClientId) {
        const broadcasterId = await getBroadcasterId(
          config.twitchChannel,
          config.twitchAccessToken,
          config.twitchClientId,
          logger
        );
        if (broadcasterId) {
          await cancelRedemption(
            {
              broadcasterId,
              rewardId,
              redemptionId,
              accessToken: config.twitchAccessToken,
              clientId: config.twitchClientId,
            },
            logger
          );
        }
      } else {
        logger.debug({ redemptionId: !!redemptionId, rewardId: !!rewardId }, "channel.refund skipped (missing ids or config)");
      }
    }
    if (payload.event === "table.snapshot") {
      const data = payload.payload as Record<string, unknown>;
      writeSnapshotToFile(data, logger);
      if (data._rawSample) {
        writeRawSampleToFile(data._rawSample as Record<string, unknown>, logger);
      }
    }
    if (payload.event === "chat.command") {
      const msg = payload.payload as { user?: string; message?: string };
      const match = msg?.message?.match?.(/^!\s*(\w+)(?:\s+(.*))?/);
      queue.enqueue({
        ...payload,
        payload: {
          command: match?.[1]?.toLowerCase() ?? "",
          args: match?.[2]?.trim()?.split(/\s+/) ?? [],
          user: msg?.user ?? "unknown",
        },
      } as BaseMessage);
      logger.debug({ command: match?.[1] }, "Queued chat.command for Foundry poll");
    }
    return res.status(204).send();
  });

  router.get("/tasks", (req, res) => {
    // Only full Gamemaster (role 4) may receive tasks - prevents "lacks permission to update ActorDelta"
    const roleHeader = req.header("x-foundry-user-role");
    const role = roleHeader != null ? Number(roleHeader) : NaN;
    const GAMEMASTER_ROLE = 4;
    if (role !== GAMEMASTER_ROLE) {
      logger.debug({ role: roleHeader }, "Tasks poll rejected: not Gamemaster");
      return res.json({ count: 0, items: [] });
    }
    const limit = Number(req.query.limit ?? 10);
    const tasks = queue.drain(limit);
    logger.info({ requested: limit, delivered: tasks.length }, "Tasks poll");
    if (tasks.length > 0) {
      logger.info({ count: tasks.length }, "Delivering queued tasks to Foundry");
    }
    return res.json({
      count: tasks.length,
      items: tasks,
    });
  });

  router.post("/ack", (req, res) => {
    const payload = req.body as BaseMessage;
    logger.debug({ payload }, "Ack from Foundry");
    bus.emit("foundry:ack", payload);
    return res.status(204).send();
  });

  return router;
}

function formatSnapshotAsText(s: Record<string, unknown>): string {
  const lines: string[] = [];
  lines.push("=== EBCE Table Snapshot ===");
  lines.push(new Date().toISOString());
  lines.push("");
  lines.push(`Combat: ${(s.hasCombat as boolean) ? `Round ${s.round}, Turn ${s.turn}` : "None"}`);
  const counts = s.counts as Record<string, number> | undefined;
  lines.push(`On table: ${counts?.players ?? 0} player(s), ${counts?.monsters ?? 0} monster(s)`);
  lines.push("");

  const turnOrder = (s.turnOrder as Array<{ name: string; isMonster: boolean }>) ?? [];
  if (turnOrder.length) {
    lines.push("Turn order:");
    turnOrder.forEach((c, i) => {
      const mark = i === s.turn ? " <- CURRENT" : "";
      lines.push(`  ${c.name} (${c.isMonster ? "monster" : "player"})${mark}`);
    });
    lines.push("");
  }

  const next = s.nextInTurn as Record<string, unknown> | undefined;
  if (next) {
    const hp = next.hp as Record<string, number> | undefined;
    const firstAttack = next.firstAttack as Record<string, unknown> | undefined;
    const conds = (next.conditions as string[]) ?? [];
    const condStr = conds.length ? ` | Conditions: ${conds.join(", ")}` : "";
    lines.push(`Current: ${next.name} | HP ${hp?.value ?? 0}/${hp?.max ?? 0} | AC ${next.ac ?? "?"}${condStr}`);
    if (firstAttack) {
      const formula = firstAttack.formula ? `, ${firstAttack.formula} damage` : "";
      const dmgType = firstAttack.damageType ? ` ${firstAttack.damageType}` : "";
      const v = firstAttack.versatile;
      const versatile = typeof v === "string" && v ? ` (or ${v} versatile)` : "";
      const r = firstAttack.reach;
      const reach = typeof r === "number" ? `, reach ${r} ft.` : "";
      lines.push(`  Attack: ${firstAttack.name} (+${firstAttack.attackBonus ?? 0} to hit${formula}${dmgType}${reach}${versatile})`);
    }
    lines.push("");
  }

  const monsters = (s.monsters as Array<Record<string, unknown>>) ?? [];
  if (monsters.length) {
    lines.push("Monsters:");
    monsters.forEach((m) => {
      const hp = m.hp as Record<string, number> | undefined;
      const attacks = (m.attacks as Array<Record<string, unknown>>) ?? [];
      const conds = (m.conditions as string[]) ?? [];
      const condStr = conds.length ? ` | Conditions: ${conds.join(", ")}` : "";
      lines.push(`  ${m.name} | HP ${hp?.value ?? 0}/${hp?.max ?? 0} | AC ${m.ac ?? "?"}${condStr}`);
      attacks.forEach((a) => {
        const formula = a.formula ? `, ${a.formula} damage` : "";
        const dmgType = a.damageType ? ` ${a.damageType}` : "";
        const v = a.versatile;
        const versatile = typeof v === "string" && v ? ` (or ${v} versatile)` : "";
        const r = a.reach;
        const reach = typeof r === "number" ? `, reach ${r} ft.` : "";
        lines.push(`    - ${a.name}: +${a.attackBonus ?? 0} to hit${formula}${dmgType}${reach}${versatile}`);
      });
    });
    lines.push("");
  }

  const players = (s.players as Array<Record<string, unknown>>) ?? [];
  if (players.length) {
    lines.push("Players:");
    players.forEach((p) => {
      const hp = p.hp as Record<string, number> | undefined;
      const conds = (p.conditions as string[]) ?? [];
      const condStr = conds.length ? ` | Conditions: ${conds.join(", ")}` : "";
      lines.push(`  ${p.name} | HP ${hp?.value ?? 0}/${hp?.max ?? 0} | AC ${p.ac ?? "?"}${condStr}`);
    });
    lines.push("");
  }

  // Targeting modifiers: when current turn is a monster, show attack modifiers vs each player
  const nextActor = s.nextInTurn as Record<string, unknown> | undefined;
  const nextIsMonster = nextActor && (nextActor.isMonster as boolean);
  const nextAttack = nextActor?.firstAttack as Record<string, unknown> | undefined;
  const attackReach = typeof nextAttack?.reach === "number" ? (nextAttack.reach as number) : 5;
  const isRanged = Boolean((nextAttack as Record<string, unknown>)?.isRanged);
  if (nextIsMonster && players.length > 0) {
    lines.push("Targeting (condition modifiers):");
    const attackerConds = (nextActor?.conditions as string[]) ?? [];
    players.forEach((p) => {
      const targetConds = (p.conditions as string[]) ?? [];
      const mod = getAttackModifiers(attackerConds, targetConds, {
        isRanged,
        distanceFt: 5,
        attackerReachFt: attackReach,
      });
      const modLabel = mod.summary !== "normal" ? ` → ${mod.summary}` : "";
      lines.push(`  ${nextActor?.name} vs ${p.name}${modLabel}`);
    });
  }

  return lines.join("\n");
}

function writeSnapshotToFile(snapshot: Record<string, unknown>, logger: Logger) {
  try {
    const text = formatSnapshotAsText(snapshot);
    const path = join(process.cwd(), "table-snapshot.txt");
    writeFileSync(path, text, "utf-8");
    logger.debug({ path }, "Wrote table snapshot to file");
  } catch (err) {
    logger.warn({ err }, "Failed to write table snapshot file");
  }
}

function writeRawSampleToFile(raw: Record<string, unknown>, logger: Logger) {
  try {
    const path = join(process.cwd(), "table-snapshot-raw.json");
    writeFileSync(path, JSON.stringify(raw, null, 2), "utf-8");
    logger.debug({ path }, "Wrote raw sample to file");
  } catch (err) {
    logger.warn({ err }, "Failed to write raw sample file");
  }
}
