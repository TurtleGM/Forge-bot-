# EBCE Bot – Bug & Stress Testing Plan

Weaknesses and edge cases to test before Session 1.

---

## 1. Cooldown & Feedback

| Risk | Test | Fix |
|------|------|-----|
| Cooldown blocks with no Twitch feedback | Redeem/command during cooldown; user gets no reply | Bot should optionally send Twitch chat message: "Command on cooldown (X seconds left)" |
| Second attack never fires | Use !attack twice in 45s | Set `COOLDOWN_ENABLED=false` for testing; or increase base |
| Channel point during cooldown – user loses points | Redeem during cooldown | **Refund system** (see below) – requires EventSub |

**Stress:** Spam 10 !attack in 10 seconds – expect first succeeds, rest blocked.

---

## 2. Foundry Connectivity

| Risk | Test | Fix |
|------|------|-----|
| Poll fails (ngrok down, bot down) | Stop bot; trigger command | Foundry logs warning; no crash. Task stays queued. |
| GM closes tab, player has Foundry open | Command from Twitch | Player poll returns empty (role ≠ 4). Tasks pile up. Restart bot + GM to drain. |
| No retry on poll failure | Simulate network blip | Foundry retries next interval. Consider exponential backoff. |
| Tasks lost if bot restarts | Restart bot mid-command | Queue is in-memory; tasks are lost. Consider Redis/persistent queue for production. |

**Stress:** Rapid poll failures – verify no crash, no duplicate processing.

---

## 3. Combat & Table State

| Risk | Test | Fix |
|------|------|-----|
| No active combat | !attack when combat not started | **Battle mode**: reject combat commands, send refund for channel points |
| No monsters in combat | !shield with only PCs | Monster command fails; refund if channel point |
| No players in combat | !pshield with only monsters | Player command fails; refund if channel point |
| No targets in range | Monster has melee, all PCs far | runAttackFlow should handle; check for "no valid target" |
| GM absent | Command when no GM client polled | Early return with refund; ChatMessage tells user |
| Combat just ended | !attack as combat ends | Battle mode rejects; refund |

**Stress:** Toggle combat on/off rapidly; spam combat commands – verify clean rejection.

---

## 4. Channel Points

| Risk | Test | Fix |
|------|------|-----|
| "Require Viewer Input" off → tmi.js may not receive | Create reward without input; redeem | Enable "Require Viewer Input" with simple prompt; or use EventSub |
| tmi.js lacks redemption ID | Use tmi for redemptions | **Use EventSub** (`USE_EVENTSUB_REDEMPTIONS=true`) for refunds |
| Unmapped reward | Redeem reward not in COOLDOWN_REWARD_IDS | Forwards to EBCE.ChannelPoint macro; no refund (not tied to command) |
| Reward created manually | Refund via API | Twitch allows refund if app has `channel:manage:redemptions`; broadcaster's rewards are manageable |

---

## 5. Targeting & Init

| Risk | Test | Fix |
|------|------|-----|
| Multiple monsters, one dead | !attack | nextAttackCombatant skips dead/hidden; random among valid |
| All monsters cannot reach anyone | !attack | runAttackFlow handles no target; refund |
| Initiative tie | Two combatants same init | Sort stable; behavior acceptable |
| Token off-map | Monster token deleted mid-combat | Combatant may have no token; filter in snapshot |

---

## 6. Effects & Overlays

| Risk | Test | Fix |
|------|------|-----|
| Effect tile not found | Missing icon path | effectOverlay tries .png, .webp, .jpg, .webm, .gif |
| Token size mismatch | Large/Huge token | Dimensions converted from grid to pixels |
| GIF not supported | Use .gif | Prefer .webp for animated overlays |

---

## 7. Summon

| Risk | Test | Fix |
|------|------|-----|
| No Summon folder | !summon mini | ChatMessage explains setup |
| Empty subfolder | !summon mini with no actors | ChatMessage explains |
| No scene active | !summon when no canvas | ChatMessage explains |
| Wrong folder name | Setting typo | Settings hint shows exact names |

---

## 8. OBS / Heartbeat

| Risk | Test | Fix |
|------|------|-----|
| OBS WebSocket down | Trigger OBS directive | Graceful failure; don’t block commands |
| Heartbeat fails | Bot URL wrong | Foundry logs; no crash |
| Shared secret mismatch | Wrong secret in .env | 401 on poll; check logs |

---

## Priority Test Order

1. **Refund flow** – Channel point → cooldown block → verify refund.
2. **Battle mode** – !attack with no combat → refund + clear message.
3. **GM absent** – Channel point when GM tab closed → refund.
4. **Monster/player command failures** – No monsters → !shield → refund.
5. **Summon** – Full flow with folders and scene.
6. **Stress** – 20 rapid commands; verify no crash, no duplicates.
