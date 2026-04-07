# EBCE Bot – New Features & Command Ideas

Ideas for Session 1 and beyond.

---

## Quick Wins

### !help
- Lists available commands and a short description.
- Optionally split: `!help combat` vs `!help table` vs `!help all`.

### Twitch Reply on Cooldown
- When cooldown blocks a command, optionally send a whisper or reply: *"@user Command on cooldown (30s left)"*.
- Requires TMI scope for whispers or moderator reply.

### OBS Overlay
- Browser source showing current turn, HP, conditions.
- Foundry could POST to a small overlay service; OBS loads the URL.

---

## Session Control

### !pause / !resume
- GM or mod can pause the bot from processing combat commands.
- Stored in Foundry or bot; reverts after X minutes or explicit !resume.

### !skip / !next
- Advances combat to the next turn (GM-only or mod).
- Useful when Chat's turn is skipped.

---

## Combat Enhancements

### !focus
- Mark a specific monster or player as "focus" for the next attack/heal.
- Overrides default target selection.

### !multiattack
- Monster uses Multiattack (if available) instead of single attack.

### !crit / !fumble
- Force next roll to be treated as critical or fumble.
- Flavor for dramatic moments.

---

## Social / Flavor

### !taunt (expansion)
- Already aliased to roar; could add unique flavor text per monster.

### !cheer
- Viewer cheers for a random player; small temp HP or inspiration-style bonus.
- New macro or simple effect.

---

## Infrastructure

### Persistent Queue
- Redis or file-based queue so tasks survive bot restarts.

### Web Dashboard
- Simple UI to see: queue size, last task, cooldown status, combat state.
- Uses existing `/healthz` + new `/status` endpoint.

### Retry Logic
- If Foundry poll fails, retry with backoff before giving up.
- Mark task for retry instead of dropping.

---

## Priority for Session 1

1. **!help** – Low effort, high value for new viewers.
2. **Twitch reply on cooldown** – Better UX when commands are blocked.
3. **OBS overlay** – If stream layout has space; requires a bit of wiring.
