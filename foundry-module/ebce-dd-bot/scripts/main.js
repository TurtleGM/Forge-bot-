const MODULE_ID = "ebce-dd-bot";
const HEARTBEAT_INTERVAL = 30000;
const DEFAULT_POLL_INTERVAL = 5;

/** Commands that require active combat. Rejected when combat is inactive; channel points refunded. */
const COMBAT_ONLY_COMMANDS = [
  "attack", "shield", "raiseac", "defend", "recharge",
  "heal", "healminor", "healmid", "healmajor", "healgreater",
  "rerollsave", "save", "breaksave", "roar", "intimidate", "taunt",
  "savagery", "pshield", "pshieldplayer", "shieldplayer",
  "pheal", "phealplayers", "healplayers", "enrage", "refresh", "confuse"
];

/** Commands that work without combat: table, status, summon */
const NON_COMBAT_COMMANDS = ["table", "next", "status", "tableview", "tablesource", "summon"];

/** Only full Gamemaster (role 4) can update actors/tokens. Assistant GM (3) lacks some permissions. */
function canProcessBotTasks() {
  const u = game.user;
  if (!u) return false;
  if (typeof CONST !== "undefined" && CONST.USER_ROLES?.GAMEMASTER != null) {
    return u.role === CONST.USER_ROLES.GAMEMASTER;
  }
  return !!u.isGM;
}

Hooks.once("init", () => {
  registerSettings();
  console.info("EBCE D&D BOT | settings registered");
});

Hooks.once("ready", async () => {
  EBCEBridge.init();
  const { gatherTableSnapshot } = await import("./tableReader.js");
  if (game.modules.get(MODULE_ID)) {
    game.modules.get(MODULE_ID).api = {
      sendEvent: (event, payload) => EBCEBridge.sendEvent(event, payload),
      enqueueTask: (payload) => EBCEBridge.enqueueCustomTask(payload),
      gatherTableSnapshot,
      tableSnapshot: null,
    };
  }
});

function registerSettings() {
  game.settings.register(MODULE_ID, "botUrl", {
    name: game.i18n.localize("EBCE.Settings.botUrl.name"),
    hint: game.i18n.localize("EBCE.Settings.botUrl.hint"),
    scope: "world",
    config: true,
    type: String,
    default: "",
  });

  game.settings.register(MODULE_ID, "sharedSecret", {
    name: game.i18n.localize("EBCE.Settings.sharedSecret.name"),
    hint: game.i18n.localize("EBCE.Settings.sharedSecret.hint"),
    scope: "world",
    config: true,
    type: String,
    default: "",
  });

  game.settings.register(MODULE_ID, "pollInterval", {
    name: game.i18n.localize("EBCE.Settings.pollInterval.name"),
    hint: game.i18n.localize("EBCE.Settings.pollInterval.hint"),
    scope: "world",
    config: true,
    type: Number,
    default: DEFAULT_POLL_INTERVAL,
    range: { min: 5, max: 60, step: 1 },
  });

  game.settings.register(MODULE_ID, "forwardCommands", {
    name: game.i18n.localize("EBCE.Settings.forwardCommands.name"),
    hint: game.i18n.localize("EBCE.Settings.forwardCommands.hint"),
    scope: "world",
    config: true,
    type: Boolean,
    default: true,
  });

  game.settings.register(MODULE_ID, "forwardRedeems", {
    name: game.i18n.localize("EBCE.Settings.forwardRedeems.name"),
    hint: game.i18n.localize("EBCE.Settings.forwardRedeems.hint"),
    scope: "world",
    config: true,
    type: Boolean,
    default: true,
  });

  game.settings.register(MODULE_ID, "debug", {
    name: game.i18n.localize("EBCE.Settings.debug.name"),
    hint: game.i18n.localize("EBCE.Settings.debug.hint"),
    scope: "client",
    config: true,
    type: Boolean,
    default: false,
  });

  game.settings.register(MODULE_ID, "summonFolderName", {
    name: game.i18n.localize("EBCE.Settings.summonFolderName.name"),
    hint: game.i18n.localize("EBCE.Settings.summonFolderName.hint"),
    scope: "world",
    config: true,
    type: String,
    default: "Summon folder",
  });
}

class EBCEBridge {
  static enabled = true;
  static pollHandle = null;
  /** Tracks last (round, turn) we notified for Chat's turn to avoid spam */
  static lastChatTurnNotified = { round: -1, turn: -1 };

  static init() {
    const botUrl = this.botUrl;
    const secret = this.sharedSecret;
    if (!botUrl || !secret) {
      ui.notifications.warn("EBCE D&D BOT: Configure Bot URL and Shared Secret.");
      return;
    }

    this.startHeartbeat();
    this.startPolling();
    this.registerChatHooks();
    console.info("EBCE D&D BOT | bridge ready");

    // Connection check: delay + retries so bot/ngrok have time to be ready
    this.scheduleConnectionCheck();
  }

  static scheduleConnectionCheck(retryCount = 0) {
    const delay = retryCount === 0 ? 5000 : 5000;
    setTimeout(() => this.checkConnection(retryCount), delay);
  }

  static async checkConnection(retryCount = 0) {
    const botUrl = this.botUrl;
    const secret = this.sharedSecret;
    if (!botUrl || !secret) return;

    const maxRetries = 2;
    try {
      const res = await fetch(`${botUrl}/tasks?limit=1`, {
        headers: {
          "x-foundry-secret": secret,
          "ngrok-skip-browser-warning": "true",
        },
      });
      if (res.ok) {
        const gmIds = game.users.filter((u) => u.isGM).map((u) => u.id);
        if (gmIds.length) {
          await ChatMessage.create({
            content: "<em>EBCE D&D BOT is online.</em>",
            whisper: gmIds,
          });
        }
        return;
      }
      if (res.status === 401) {
        ui.notifications.error("EBCE D&D BOT: Wrong Shared Secret. Check module settings.");
        return;
      }
    } catch (err) {
      if (game.settings.get(MODULE_ID, "debug")) {
        console.warn("EBCE D&D BOT | connection check failed", err);
      }
    }

    if (retryCount < maxRetries) {
      this.scheduleConnectionCheck(retryCount + 1);
    } else {
      ui.notifications.error(
        "EBCE D&D BOT could not reach the bot service. Is the bot running? Is ngrok active?"
      );
    }
  }

  static get botUrl() {
    return game.settings.get(MODULE_ID, "botUrl")?.trim();
  }

  static get sharedSecret() {
    return game.settings.get(MODULE_ID, "sharedSecret")?.trim();
  }

  static get pollInterval() {
    return Number(game.settings.get(MODULE_ID, "pollInterval") ?? DEFAULT_POLL_INTERVAL);
  }

  static async sendEvent(event, payload) {
    if (!this.botUrl || !this.sharedSecret) {
      return;
    }

    const body = {
      source: "foundry",
      event,
      timestamp: new Date().toISOString(),
      nonce: foundry.utils.randomID(),
      payload,
    };

    try {
      await fetch(`${this.botUrl}/events`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-foundry-secret": this.sharedSecret,
          "ngrok-skip-browser-warning": "true",
        },
        body: JSON.stringify(body),
      });
    } catch (error) {
      console.error("EBCE D&D BOT | failed to send event", error);
    }
  }

  static enqueueCustomTask(payload) {
    return this.sendEvent("queue.task", payload);
  }

  /**
   * When a channel point redemption cannot be fulfilled, ask the bot to refund via Helix.
   * Sends when EventSub supplied redemptionId + rewardId: raw channel.redeem, or mapped
   * redeems (server rewrites to chat.command but keeps ids on payload).
   */
  static requestChannelPointRefund(task, payload) {
    const p = payload?.payload ?? {};
    const redemptionId = p.redemptionId ?? p.redemption_id ?? "";
    const rewardId = p.rewardId ?? p.reward_id ?? "";
    if (!redemptionId || !rewardId) return;
    this.sendEvent("channel.refund", { redemptionId, rewardId });
  }

  static startHeartbeat() {
    setInterval(() => {
      this.sendEvent("heartbeat", { world: game.world?.title ?? "unknown" });
    }, HEARTBEAT_INTERVAL);
  }

  static startPolling() {
    const interval = Math.max(this.pollInterval, 5) * 1000;
    const poll = async () => {
      if (!this.botUrl || !this.sharedSecret) return;
      // Only full GM clients may fetch tasks - actor/token updates require GM permissions.
      // Players and Assistant GMs get "lacks permission to update ActorDelta" on heal/shield/attack.
      if (!canProcessBotTasks()) {
        this.pollHandle = window.setTimeout(poll, interval);
        return;
      }
      try {
        const role = (typeof CONST !== "undefined" && CONST.USER_ROLES?.GAMEMASTER != null)
          ? (game.user?.role ?? -1)
          : (game.user?.isGM ? 4 : -1);
        const response = await fetch(
          `${this.botUrl}/tasks?limit=5&ts=${Date.now()}`,
          {
            headers: {
              "x-foundry-secret": this.sharedSecret,
              "x-foundry-user-role": String(role),
              "ngrok-skip-browser-warning": "true",
            },
          }
        );
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.json();
        for (const item of data.items ?? []) {
          await this.handleTask(item);
        }
      } catch (error) {
        if (game.settings.get(MODULE_ID, "debug")) {
          console.warn("EBCE D&D BOT | polling failed", error);
        }
      } finally {
        this.checkAndNotifyChatTurn();
        this.pollHandle = window.setTimeout(poll, interval);
      }
    };

    poll();
  }

  /**
   * When initiative lands on a combatant named "Chat", whisper the GM.
   * Used for testing the Chat-turn flow and future initiative-gated commands.
   */
  static async checkAndNotifyChatTurn() {
    const api = game.modules.get(MODULE_ID)?.api;
    if (!api?.gatherTableSnapshot) return;
    const s = api.gatherTableSnapshot();
    api.tableSnapshot = s;
    if (!s?.hasCombat || !s.nextInTurn) return;
    const name = (s.nextInTurn.name ?? "").trim().toLowerCase();
    if (!name || !name.startsWith("chat")) return;
    const round = s.round ?? 0;
    const turn = s.turn ?? 0;
    const last = this.lastChatTurnNotified;
    if (last.round === round && last.turn === turn) return;
    last.round = round;
    last.turn = turn;
    const gmIds = game.users.filter((u) => u.isGM).map((u) => u.id);
    if (gmIds.length === 0) return;
    await ChatMessage.create({
      content: "<em>It's Chat's turn.</em>",
      whisper: gmIds,
    });
  }

  static registerChatHooks() {
    Hooks.on("chatMessage", (chatLog, messageText, chatData) => {
      if (!game.settings.get(MODULE_ID, "forwardCommands")) return true;
      if (!messageText.startsWith("!")) return true;
      const data = {
        user: game.user?.name ?? "unknown",
        message: messageText,
      };
      this.sendEvent("chat.command", data);
      return true;
    });
  }

  static async handleTask(task) {
    const payload = task.message ?? task;
    // Belt-and-suspenders: if a non-GM client somehow received a modifying task, skip to avoid permission errors
    const modifyingEvents = ["chat.command", "channel.redeem"];
    const p = payload.payload ?? {};
    const cmd = (p.command ?? (p.message?.match?.(/^!\s*(\w+)/)?.[1] ?? "")).toLowerCase().trim();
    const modifyingCommands = ["attack", "shield", "raiseac", "defend", "recharge", "heal", "healminor", "healmid", "healmajor", "healgreater", "rerollsave", "save", "breaksave", "roar", "intimidate", "taunt", "savagery", "pshield", "pheal", "phealplayers", "healplayers", "enrage", "refresh", "confuse", "summon"];
    const isHealRedeem = payload.event === "channel.redeem" && ((p.rewardId ?? p.reward_id ?? "").toLowerCase().includes("heal") || (p.rewardId ?? p.reward_id ?? "").toLowerCase().includes("donation"));
    const needsGM = (modifyingEvents.includes(payload.event) && (modifyingCommands.includes(cmd) || isHealRedeem));
    if (needsGM && !canProcessBotTasks()) {
      await ChatMessage.create({
        content: "<em>EBCE: A Gamemaster must have Foundry open to process bot commands (heal, shield, attack, etc.). Please ensure the GM has the game focused.</em>",
      });
      this.requestChannelPointRefund(task, payload);
      await this.sendEvent("task.completed", { taskId: task.id, event: payload.event });
      return;
    }
    // Battle mode: reject combat-only commands when no active combat
    if (payload.event === "chat.command" && COMBAT_ONLY_COMMANDS.includes(cmd) && !game.combat) {
      await ChatMessage.create({
        content: "<em>EBCE: Combat is not active. Use !table or !status to check the table. Channel points refunded.</em>",
      });
      this.requestChannelPointRefund(task, payload);
      await this.sendEvent("task.completed", { taskId: task.id, event: payload.event });
      return;
    }
    // Cooldown is enforced on the bot (Twitch side), not here
    switch (payload.event) {
      case "chat.command": {
        const p = payload.payload ?? {};
        const cmd = (p.command ?? (p.message?.match?.(/^!\s*(\w+)/)?.[1] ?? "")).toLowerCase().trim();
        if (game.settings.get(MODULE_ID, "debug")) {
          console.debug("EBCE D&D BOT | chat.command received", { cmd, rawCommand: p.command, payloadKeys: Object.keys(p) });
          if (cmd === "attack" || p.command === "attack") {
            ChatMessage.create({
              content: `<em>EBCE Debug: cmd="${cmd}", raw="${p.command ?? "undefined"}" – ${cmd === "attack" ? "should run attack flow" : "will use generic handler"}</em>`,
              whisper: game.users.filter((u) => u.isGM).map((u) => u.id),
            });
          }
        }
        const tableCommands = ["table", "next", "status"];
        const tableViewCommand = "tableview";
        const tableSourceCommand = "tablesource";
        if (tableCommands.includes(cmd)) {
          await this.runTableReport(false, false);
        } else if (cmd === tableViewCommand) {
          await this.runTableReport(true, false);
        } else if (cmd === tableSourceCommand) {
          await this.runTableReport(false, true);
        } else if (cmd === "attack") {
          const attackOk = await this.runAttackFlow(payload);
          if (!attackOk) this.requestChannelPointRefund(null, payload);
        } else if (["shield", "raiseac", "defend"].includes(cmd)) {
          await this.runMonsterCommand("shield", payload);
        } else if (cmd === "recharge") {
          await this.runMonsterCommand("recharge", payload);
        } else if (["heal", "healminor", "healmid", "healmajor", "healgreater"].includes(cmd)) {
          await this.runMonsterCommand("heal", payload);
        } else if (["rerollsave", "save", "breaksave"].includes(cmd)) {
          await this.runMonsterCommand("rerollsave", payload);
        } else if (["roar", "intimidate", "taunt"].includes(cmd)) {
          await this.runMonsterCommand("roar", payload);
        } else if (cmd === "savagery") {
          await this.runMonsterCommand("savagery", payload);
        } else if (["pshield", "pshieldplayer", "shieldplayer"].includes(cmd)) {
          await this.runPlayerCommand("pshield", payload);
        } else if (["pheal", "phealplayers", "healplayers"].includes(cmd)) {
          await this.runPlayerCommand("pheal", payload);
        } else if (cmd === "enrage") {
          await this.runPlayerCommand("enrage", payload);
        } else if (cmd === "refresh") {
          await this.runPlayerCommand("refresh", payload);
        } else if (cmd === "confuse") {
          await this.runPlayerCommand("confuse", payload);
        } else if (cmd === "summon") {
          const { runSummonFlow } = await import("./summonCommands.js");
          const summonOk = await runSummonFlow(payload);
          if (summonOk === false) this.requestChannelPointRefund(null, payload);
        } else {
          await this.runMacroByName("EBCE.BotCommand", payload.payload);
          await ChatMessage.create({
            content: `EBCE Bot: handled !${cmd}`,
          });
        }
        break;
      }
      case "channel.redeem": {
        const redeem = payload.payload ?? {};
        const rewardId = (redeem.rewardId ?? redeem.reward_id ?? "").toLowerCase();
        if (rewardId.includes("heal") || rewardId.includes("donation")) {
          await this.runMonsterCommand("heal", payload);
        } else {
          await this.runMacroByName("EBCE.ChannelPoint", payload.payload);
        }
        break;
      }
      case "obs.directive":
        ui.notifications.info("EBCE Bot: Triggered OBS directive");
        break;
      default:
        if (game.settings.get(MODULE_ID, "debug")) {
          console.debug("EBCE D&D BOT | unhandled task", payload);
        }
    }

    await this.sendEvent("task.completed", { taskId: task.id, event: payload.event });
  }

  static async runMacroByName(name, context) {
    const macro = game.macros?.getName?.(name);
    if (!macro) return;
    try {
      await macro.execute(context);
    } catch (error) {
      console.error(`EBCE D&D BOT | macro ${name} failed`, error);
    }
  }

  static async runMonsterCommand(cmd, payload) {
    const api = game.modules.get(MODULE_ID)?.api;
    if (!api?.gatherTableSnapshot) {
      await ChatMessage.create({ content: "<em>EBCE: Table reader not loaded.</em>" });
      return;
    }
    await this.runTableReport(false, true);
    const s = api.tableSnapshot;
    const combat = game.combat;
    const { runShieldFlow, runSavageryFlow, runRechargeFlow, runHealFlow, runRerollSaveFlow, runRoarFlow } =
      await import("./monsterCommands.js");
    let success = true;
    try {
      switch (cmd) {
        case "shield":
          success = (await runShieldFlow(payload, s, combat)) !== false;
          break;
        case "savagery":
          success = (await runSavageryFlow(payload, s, combat)) !== false;
          break;
        case "recharge":
          success = (await runRechargeFlow(payload, s, combat)) !== false;
          break;
        case "heal":
          success = (await runHealFlow(payload, s, combat)) !== false;
          break;
        case "rerollsave":
          success = (await runRerollSaveFlow(payload, s, combat)) !== false;
          break;
        case "roar":
          success = (await runRoarFlow(payload, s, combat)) !== false;
          break;
        default:
          break;
      }
    } catch (err) {
      console.error(`EBCE D&D BOT | ${cmd} failed`, err);
      await ChatMessage.create({ content: `<em>EBCE ${cmd}: ${err?.message ?? "Failed."}</em>` });
      success = false;
    }
    if (!success) this.requestChannelPointRefund(null, payload);
    await this.runTableReport(false, false);
  }

  static async runPlayerCommand(cmd, payload) {
    const api = game.modules.get(MODULE_ID)?.api;
    if (!api?.gatherTableSnapshot) {
      await ChatMessage.create({ content: "<em>EBCE: Table reader not loaded.</em>" });
      return;
    }
    await this.runTableReport(false, true);
    const s = api.tableSnapshot;
    const combat = game.combat;
    const { runPlayerShieldFlow, runPlayerHealFlow, runEnrageFlow, runRefreshFlow, runConfuseFlow } = await import("./playerCommands.js");
    let success = true;
    try {
      switch (cmd) {
        case "pshield":
          success = (await runPlayerShieldFlow(payload, s, combat)) !== false;
          break;
        case "pheal":
          success = (await runPlayerHealFlow(payload, s, combat)) !== false;
          break;
        case "enrage":
          success = (await runEnrageFlow(payload, s, combat)) !== false;
          break;
        case "refresh":
          success = (await runRefreshFlow(payload, s, combat)) !== false;
          break;
        case "confuse":
          success = (await runConfuseFlow(payload, s, combat)) !== false;
          break;
        default:
          break;
      }
    } catch (err) {
      console.error(`EBCE D&D BOT | ${cmd} failed`, err);
      await ChatMessage.create({ content: `<em>EBCE ${cmd}: ${err?.message ?? "Failed."}</em>` });
      success = false;
    }
    if (!success) this.requestChannelPointRefund(null, payload);
    await this.runTableReport(false, false);
  }

  static async runAttackFlow(payload) {
    const { canTakeActions, getAttackModifiers } = await import("./conditionEffects.js");
    const { reachFtToSteps } = await import("./tableReader.js");
    const api = game.modules.get(MODULE_ID)?.api;
    if (!api?.gatherTableSnapshot) {
      await ChatMessage.create({ content: "<em>EBCE Attack: Table reader not loaded.</em>" });
      return;
    }

    await this.runTableReport(false, true);
    const s = api.tableSnapshot;
    // Prefer monsters that CAN attack (have a target in range). Random choice among valid monsters.
    const canAttackList = s?.monstersThatCanAttack ?? [];
    const chosenMonster = canAttackList.length > 0
      ? canAttackList[Math.floor(Math.random() * canAttackList.length)]
      : null;
    const monster = chosenMonster?.summary ?? s?.nextAttackInTurn ?? s?.nextInTurn;
    const targetDistances = chosenMonster?.targetDistances ?? s?.targetDistances ?? [];

    if (!monster?.isMonster) {
      await ChatMessage.create({ content: "<em>EBCE Attack: No monster in combat.</em>" });
      await this.runTableReport(false, false);
      return false;
    }

    if (canAttackList.length === 0) {
      await ChatMessage.create({
        content: "<em>No monster can attack—none have a target in range! (Death worms must engage first.)</em>",
      });
      await this.runTableReport(false, false);
      return false;
    }

    if (!canTakeActions(monster.conditions ?? [])) {
      await ChatMessage.create({ content: "<em>The monster flails wildly—it cannot take actions!</em>" });
      await this.runTableReport(false, false);
      return false;
    }

    if (game.settings.get(MODULE_ID, "debug")) {
      console.debug("EBCE D&D BOT | !attack monster selection", {
        monsterPoolSize: canAttackList.length,
        chosenMonster: monster.name,
      });
    }

    const attacks = monster.attacks ?? (monster.firstAttack ? [monster.firstAttack] : []);
    const ftPerStep = s?.grid?.distance ?? 5;

    // Tile-based reach: 5 ft = 1 step (adjacent), 10 ft = 2 steps. No tolerance.
    let attack = null;
    let target = null;
    const sortedTargets = [...targetDistances].sort((a, b) => (a.distanceSteps ?? 999) - (b.distanceSteps ?? 999));
    let targetsInRangeCount = 0;
    for (const atk of attacks) {
      const reachFt = atk?.reach ?? 5;
      const maxSteps = reachFtToSteps(reachFt, ftPerStep);
      const inRange = sortedTargets.filter((t) => (t.distanceSteps ?? 999) <= maxSteps);
      if (inRange.length > 0) {
        attack = atk;
        targetsInRangeCount = inRange.length;
        target = inRange[Math.floor(Math.random() * inRange.length)];
        break;
      }
    }

    if (!attack) attack = monster.firstAttack ?? attacks[0];
    if (game.settings.get(MODULE_ID, "debug") && target) {
      console.debug("EBCE D&D BOT | !attack target selection", {
        targetsInRange: targetsInRangeCount,
        chosenTarget: target.targetName,
      });
    }
    if (!target) {
      await ChatMessage.create({ content: "<em>The monster flails wildly—no legal target in range!</em>" });
      await this.runTableReport(false, false);
      return false;
    }

    const reachFt = attack?.reach ?? 5;

    const ranged = reachFt > 15;
    const mod = getAttackModifiers(
      monster.conditions ?? [],
      target.conditions ?? [],
      { isRanged: ranged, distanceFt: target.distanceFt, attackerReachFt: reachFt }
    );

    // Resolve actual Actor/Token from combatants so macro doesn't need lookup (fixes scene actors)
    const combat = game.combat;
    const ordered = combat?.combatants
      ? Array.from(combat.combatants).sort((a, b) => (b.initiative ?? -999) - (a.initiative ?? -999))
      : [];
    const monsterCombatant = chosenMonster?.combatant ?? s?.nextAttackCombatant ?? s?.nextCombatant;
    const targetCombatant = ordered.find((c) => c.actor?.id === target.targetId);

    if (!monsterCombatant?.actor || !targetCombatant?.actor) {
      await ChatMessage.create({
        content: `<em>EBCE Attack: Could not resolve attacker or target—they may have been removed from combat.</em>`,
      });
      await this.runTableReport(false, false);
      return;
    }

    const attackContext = {
      actor: monsterCombatant?.actor ?? null,
      token: monsterCombatant?.token ?? null,
      target: targetCombatant?.actor ?? null,
      targetToken: targetCombatant?.token ?? null,
      targetTokenId: targetCombatant?.token?.id ?? null,
      monsterId: monster.id,
      monsterName: monster.name,
      attackName: attack?.name ?? "Attack",
      attackFormula: attack?.formula,
      attackBonus: attack?.attackBonus ?? 0,
      targetId: target.targetId,
      targetName: target.targetName,
      targetAC: target.ac,
      advantage: mod.net > 0,
      disadvantage: mod.net < 0,
      tokenId: monster.tokenId,
    };

    await this.runMacroByName("EBCE.Attack", attackContext);

    const { playEffectOverToken } = await import("./effectOverlay.js");
    const targetTok = targetCombatant?.token?.object ?? targetCombatant?.token?.document ?? targetCombatant?.token;
    if (targetTok) playEffectOverToken(targetTok, "attack");

    await this.runTableReport(false, false);

    const { getChatterAttribution } = await import("./chatterFlavor.js");
    const attribution = getChatterAttribution(payload, "attack");
    await ChatMessage.create({
      content: `<em>EBCE Attack complete. ${monster.name} attacked ${target.targetName}. Table updated.</em>${attribution}`,
    });
  }

  static async runTableReport(showReport = false, includeRaw = false) {
    const api = game.modules.get(MODULE_ID)?.api;
    if (!api?.gatherTableSnapshot) return;
    api.tableSnapshot = api.gatherTableSnapshot();
    if (game.settings.get(MODULE_ID, "debug")) {
      console.debug("EBCE D&D BOT | table snapshot updated", api.tableSnapshot?.counts);
    }
    // Send snapshot to bot so it can write to table-snapshot.txt
    const payload = { ...api.tableSnapshot };
    if (includeRaw && api.tableSnapshot?.monsters?.length) {
      const first = api.tableSnapshot.monsters[0];
      const actor = game.actors?.get(first.id);
      if (actor) {
        payload._rawSample = {
          actorName: actor.name,
          actorSystemKeys: Object.keys(actor.system || {}),
          weapons: [],
        };
        const weapons = actor.items?.filter((i) => i.type === "weapon") ?? [];
        weapons.forEach((w) => {
          payload._rawSample.weapons.push({ name: w.name, system: w.system });
        });
      }
    }
    EBCEBridge.sendEvent("table.snapshot", payload);

    const gmIds = game.users.filter((u) => u.isGM).map((u) => u.id);
    if (gmIds.length === 0) return;

    if (showReport) {
      const s = api.tableSnapshot;
      let msg = "<h3>EBCE Snapshot (GM only)</h3>";
      msg += `<p><strong>Combat:</strong> ${s.hasCombat ? `Round ${s.round}, Turn ${s.turn}` : "None"}</p>`;
      msg += `<p><strong>On table:</strong> ${s.counts.players} player(s), ${s.counts.monsters} monster(s)</p>`;
      if (s.turnOrder?.length) {
        msg += "<p><strong>Turn order:</strong></p><ul>";
        s.turnOrder.forEach((c, i) => {
          const mark = i === s.turn ? " ← CURRENT" : "";
          msg += `<li>${c.name} (${c.isMonster ? "monster" : "player"})${mark}</li>`;
        });
        msg += "</ul>";
      }
      if (s.nextInTurn) {
        const n = s.nextInTurn;
        msg += `<p><strong>Current:</strong> ${n.name} | HP ${n.hp.value}/${n.hp.max} | AC ${n.ac}`;
        if (n.firstAttack) msg += ` | Attack: ${n.firstAttack.name} (+${n.firstAttack.attackBonus})`;
        msg += "</p>";
      }
      if (s.monsters?.length) {
        msg += "<p><strong>Monsters:</strong></p><ul>";
        s.monsters.forEach((m) => {
          const atk = m.attacks?.length ? m.attacks.map((a) => a.name).join(", ") : "—";
          msg += `<li>${m.name} | HP ${m.hp.value}/${m.hp.max} | AC ${m.ac} | Attacks: ${atk}</li>`;
        });
        msg += "</ul>";
      }
      if (s.players?.length) {
        msg += "<p><strong>Players:</strong></p><ul>";
        s.players.forEach((p) => {
          msg += `<li>${p.name} | HP ${p.hp.value}/${p.hp.max} | AC ${p.ac}</li>`;
        });
        msg += "</ul>";
      }
      await ChatMessage.create({ content: msg, whisper: gmIds });
    } else {
      await ChatMessage.create({
        content: "<em>EBCE: Battle snapshot taken.</em>",
        whisper: gmIds,
      });
    }
  }
}
