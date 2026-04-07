/**
 * EBCE D&D BOT - Chatter attribution flavor text
 * Adds a small note crediting the Twitch chatter who triggered the command.
 */

const CHATTER_PHRASES = {
  attack: [
    "Commanded by {user}",
    "The monster strikes at {user}'s bidding",
    "{user} spurs the monster to attack",
    "The attack was spurred by {user}",
    "{user} drives the monster to strike",
  ],
  shield: [
    "Bolstered by {user}",
    "{user} urges the monster to defend",
    "The shield was called forth by {user}",
    "{user} lends their support",
  ],
  savagery: [
    "Enraged by {user}",
    "{user} drives the monster into a frenzy",
    "Savage fury unleashed at {user}'s call",
    "{user} incites the monster's wrath",
  ],
  recharge: [
    "Recharged by {user}",
    "{user} channels energy into the monster",
    "The monster draws power from {user}",
  ],
  heal: [
    "Healing pooled by {user}",
    "{user} channels restorative energy",
    "The heal was gifted by {user}",
    "{user} sustains the monsters",
  ],
  rerollsave: [
    "Save granted by {user}",
    "{user} wills the monster to resist",
    "Another chance granted by {user}",
  ],
  roar: [
    "Roar prompted by {user}",
    "{user} riles the monster",
    "The roar was summoned by {user}",
  ],
  pshield: [
    "Shield gifted by {user}",
    "{user} bolsters a player",
    "Player shielded thanks to {user}",
  ],
  pheal: [
    "Healing sent by {user}",
    "{user} heals the party",
    "The party is restored by {user}",
  ],
  enrage: [
    "Enrage bestowed by {user}",
    "{user} fires up a player",
    "A player is empowered by {user}",
  ],
  refresh: [
    "Refresh granted by {user}",
    "{user} grants another save",
    "A second chance from {user}",
  ],
  confuse: [
    "Confusion cast by {user}",
    "{user} clouds a player's mind",
    "A player is bewildered by {user}",
  ],
  summon: [
    "Summoned by {user}",
    "{user} calls forth a creature",
    "The creature was summoned at {user}'s behest",
    "{user} opens a rift to bring aid",
  ],
};

/**
 * Get a random chatter attribution string for a command. Returns empty string if no user.
 * @param {Object} payload - Task payload (has payload.user from Twitch/Foundry chat)
 * @param {string} commandKey - e.g. "attack", "shield", "heal"
 * @returns {string} HTML snippet to append, or ""
 */
export function getChatterAttribution(payload, commandKey) {
  const user = payload?.payload?.user;
  if (!user || String(user).toLowerCase() === "unknown") return "";

  const lines = CHATTER_PHRASES[commandKey];
  if (!lines?.length) return "";

  const line = lines[Math.floor(Math.random() * lines.length)];
  const text = line.replace(/\{user\}/g, user);
  return ` <em>(${text})</em>`;
}
