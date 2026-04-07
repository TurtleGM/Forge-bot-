/**
 * EBCE D&D BOT - Effect overlay on tokens
 * Plays GIF/WebM/PNG from modules/ebce-dd-bot/effects/ over a token at ~59% opacity.
 * Add your files (enrage.gif, pshield.webm, etc.) to the effects folder - see effects/README.md
 */

const EFFECT_BASE = "modules/ebce-dd-bot/effects";
const MODULE_ID = "ebce-dd-bot";
const OPACITY = 0.59;
const DURATION_MS = 2500;

// Try PNG/WebP first—Foundry recommends these. GIF is not universally supported for Tile textures.
const EXTENSIONS = [".png", ".webp", ".jpg", ".webm", ".gif"];

/**
 * Play an effect overlay on a token. Tries {effectKey}.png, .webp, .jpg, .webm, .gif in the effects folder.
 * Use PNG or WebP for best compatibility; GIF may not work for Tiles in Foundry.
 * @param {TokenDocument|Token} tokenOrDoc - Token or token document
 * @param {string} effectKey - e.g. "enrage", "pshield", "confuse"
 */
export async function playEffectOverToken(tokenOrDoc, effectKey) {
  const doc = tokenOrDoc?.document ?? tokenOrDoc;
  if (!doc) return;

  const scene = doc.parent ?? canvas?.scene ?? game.scenes?.current;
  if (!scene) return;

  // Token width/height are in grid units; Tile expects pixels. Use PlaceableObject .w/.h when available.
  const gridSize = canvas?.dimensions?.size ?? 100;
  const tileWidth = (tokenOrDoc?.w != null) ? tokenOrDoc.w : ((doc.width ?? 1) * gridSize);
  const tileHeight = (tokenOrDoc?.h != null) ? tokenOrDoc.h : ((doc.height ?? 1) * gridSize);

  const debug = game.settings.get(MODULE_ID, "debug");
  const tried = [];

  for (const ext of EXTENSIONS) {
    const img = `${EFFECT_BASE}/${effectKey}${ext}`;
    tried.push(img);
    try {
      const tiles = await scene.createEmbeddedDocuments("Tile", [
        {
          img,
          x: doc.x ?? 0,
          y: doc.y ?? 0,
          width: tileWidth,
          height: tileHeight,
          alpha: OPACITY,
          hidden: false,
          z: 1000,
          flags: { [MODULE_ID]: { effectOverlay: true, effectKey } },
        },
      ]);

      if (tiles?.[0]?.id) {
        if (debug) console.debug(`EBCE D&D BOT | Effect overlay playing for "${effectKey}"`, { img, tileWidth, tileHeight });
        setTimeout(async () => {
          try {
            await tiles[0].delete();
          } catch (_) {
            /* already removed */
          }
        }, DURATION_MS);
        return;
      }
    } catch (err) {
      if (debug) console.debug(`EBCE D&D BOT | Effect "${effectKey}" failed for ${img}:`, err?.message ?? err);
      /* try next extension */
    }
  }

  if (debug) {
    console.debug(`EBCE D&D BOT | No effect file found for "${effectKey}"`, { tried });
  }
}
