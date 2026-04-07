/**
 * EBCE D&D BOT - Sound playback
 * Plays .ogg/.webm from modules/ebce-dd-bot/sounds/
 * Uses AudioHelper static play() to broadcast to all clients.
 * Missing files are skipped (no error thrown).
 */

const SOUND_BASE = "modules/ebce-dd-bot/sounds";
const MODULE_ID = "ebce-dd-bot";

/**
 * Play a module sound for all clients. Tries .ogg first, then .webm.
 * Uses game.audio.constructor.play() (static AudioHelper.play) for broadcast.
 * @param {string} soundKey - e.g. "shield", "heal-mid", "roar", "attack-hit"
 * @param {number} [volume=0.7] - Volume 0–1
 */
export function playModuleSound(soundKey, volume = 0.7) {
  if (!soundKey || !game?.audio) return;
  const AudioHelper = game.audio.constructor;
  if (typeof AudioHelper?.play !== "function") return;

  // v12+ uses channel; v11 only needs src, volume, autoplay, loop
  const playConfig = {
    src: `${SOUND_BASE}/${soundKey}.ogg`,
    volume,
    autoplay: true,
    loop: false,
  };
  if (typeof CONST !== "undefined" && CONST.AUDIO_CHANNELS?.interface) {
    playConfig.channel = CONST.AUDIO_CHANNELS.interface;
  }

  const doPlay = () => {
    try {
      if (game.settings.get(MODULE_ID, "debug")) {
        console.debug("EBCE D&D BOT | Playing sound:", playConfig.src);
      }
      AudioHelper.play(playConfig, true); // true = broadcast to all clients
    } catch (err) {
      if (game.settings.get(MODULE_ID, "debug")) {
        console.debug("EBCE D&D BOT | Sound failed (.ogg), trying .webm:", err?.message ?? err);
      }
      try {
        playConfig.src = `${SOUND_BASE}/${soundKey}.webm`;
        AudioHelper.play(playConfig, true);
      } catch (_) { /* missing file – skip silently */ }
    }
  };

  // Wait for audio unlock (user gesture) if needed, then play
  if (game.audio.unlock instanceof Promise) {
    game.audio.unlock.then(doPlay).catch(() => {});
  } else {
    doPlay();
  }
}
