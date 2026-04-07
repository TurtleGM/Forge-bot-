/**
 * Formats monster data and mythology into readable output with proper citations.
 */

import type {
  Open5eMonster,
  MythologyResult,
  EditionHistoryResult,
  WebSearchResult,
} from "./types.js";

function formatSpeed(speed: Record<string, number | boolean>): string {
  const parts: string[] = [];
  for (const [k, v] of Object.entries(speed)) {
    if (k === "hover" && v) parts.push("hover");
    else if (typeof v === "number" && v > 0) parts.push(`${k} ${v} ft.`);
  }
  return parts.join(", ") || "—";
}

function formatActions(actions: { name: string; desc: string }[] | null | undefined): string {
  if (!actions?.length) return "";
  return actions
    .map((a) => `  • ${a.name}: ${a.desc}`)
    .join("\n");
}

export function formatMonsterStats(m: Open5eMonster): string {
  const lines: string[] = [];

  lines.push(`╔══════════════════════════════════════════════════════════════╗`);
  lines.push(`║  ${m.name.toUpperCase()}${" ".repeat(Math.max(0, 54 - m.name.length))}║`);
  lines.push(`╚══════════════════════════════════════════════════════════════╝`);
  lines.push("");

  lines.push(`  Size: ${m.size}  |  Type: ${m.type}${m.subtype ? ` (${m.subtype})` : ""}  |  Alignment: ${m.alignment || "—"}`);
  lines.push(`  Armor Class: ${m.armor_class}${m.armor_desc ? ` (${m.armor_desc})` : ""}`);
  lines.push(`  Hit Points: ${m.hit_points} (${m.hit_dice})`);
  lines.push(`  Speed: ${formatSpeed(m.speed)}`);
  lines.push("");
  lines.push(`  STR ${m.strength}  DEX ${m.dexterity}  CON ${m.constitution}  INT ${m.intelligence}  WIS ${m.wisdom}  CHA ${m.charisma}`);
  lines.push("");
  if (m.damage_vulnerabilities) lines.push(`  Damage Vulnerabilities: ${m.damage_vulnerabilities}`);
  if (m.damage_resistances) lines.push(`  Damage Resistances: ${m.damage_resistances}`);
  if (m.damage_immunities) lines.push(`  Damage Immunities: ${m.damage_immunities}`);
  if (m.condition_immunities) lines.push(`  Condition Immunities: ${m.condition_immunities}`);
  if (m.senses) lines.push(`  Senses: ${m.senses}`);
  if (m.languages) lines.push(`  Languages: ${m.languages}`);
  lines.push(`  Challenge Rating: ${m.challenge_rating} (${xpForCr(m.cr)} XP)`);
  if (m.environments?.length) lines.push(`  Environments: ${m.environments.join(", ")}`);
  lines.push("");

  if (m.special_abilities?.length) {
    lines.push("  ── Special Abilities ──");
    lines.push(formatActions(m.special_abilities));
    lines.push("");
  }

  if (m.actions?.length) {
    lines.push("  ── Actions ──");
    lines.push(formatActions(m.actions));
    lines.push("");
  }

  if (m.legendary_actions?.length) {
    lines.push("  ── Legendary Actions ──");
    if (m.legendary_desc) lines.push(`  ${m.legendary_desc}`);
    lines.push(formatActions(m.legendary_actions));
    lines.push("");
  }

  if (m.reactions?.length) {
    lines.push("  ── Reactions ──");
    lines.push(formatActions(m.reactions));
    lines.push("");
  }

  return lines.join("\n");
}

function xpForCr(cr: number): number {
  const table: Record<number, number> = {
    0: 10, 0.125: 25, 0.25: 50, 0.5: 100, 1: 200, 2: 450, 3: 700, 4: 1100, 5: 1800,
    6: 2300, 7: 2900, 8: 3900, 9: 5000, 10: 5900, 11: 7200, 12: 8400, 13: 10000,
    14: 11500, 15: 13000, 16: 15000, 17: 18000, 18: 20000, 19: 22000, 20: 25000,
    21: 33000, 22: 41000, 23: 50000, 24: 62000, 25: 75000, 26: 90000, 27: 105000,
    28: 120000, 29: 135000, 30: 155000,
  };
  return table[cr] ?? 0;
}

export function formatMythologySection(mythology: MythologyResult[]): string {
  if (!mythology.length) return "";

  const lines: string[] = [];
  lines.push("╔══════════════════════════════════════════════════════════════╗");
  lines.push("║  MYTHOLOGICAL ORIGINS & FOLKLORE                             ║");
  lines.push("╚══════════════════════════════════════════════════════════════╝");
  lines.push("");
  lines.push("  Legends and myths that may have inspired this creature:");
  lines.push("");

  for (let i = 0; i < mythology.length; i++) {
    const m = mythology[i];
    lines.push(`  [${i + 1}] ${m.title}`);
    const text = (m.extract || m.snippet).slice(0, 400);
    if (text) lines.push(`      ${text}${text.length >= 400 ? "…" : ""}`);
    lines.push(`      Source: ${m.url}`);
    lines.push("");
  }

  return lines.join("\n");
}

export function formatEditionHistorySection(editionHistory: EditionHistoryResult[]): string {
  if (!editionHistory.length) return "";

  const lines: string[] = [];
  lines.push("╔══════════════════════════════════════════════════════════════╗");
  lines.push("║  D&D EDITION HISTORY & LORE                                 ║");
  lines.push("╚══════════════════════════════════════════════════════════════╝");
  lines.push("");
  lines.push("  Publication history, ability changes across 1e–5e, design inspiration,");
  lines.push("  and presence in D&D stories, modules, and culture:");
  lines.push("");

  for (let i = 0; i < editionHistory.length; i++) {
    const e = editionHistory[i];
    const sourceLabel = e.source === "wikipedia" ? "Wikipedia" : "Forgotten Realms Wiki";
    lines.push(`  [${i + 1}] ${e.title} (${sourceLabel})`);
    lines.push(`      ${e.url}`);
    const text = e.extract.slice(0, 800).trim();
    if (text) {
      lines.push("");
      lines.push(`      ${text.split("\n").join("\n      ")}${text.length >= 800 ? "…" : ""}`);
    }
    lines.push("");
  }

  return lines.join("\n");
}

export function formatWebSourcesSection(webSources: WebSearchResult[]): string {
  if (!webSources.length) return "";

  const lines: string[] = [];
  lines.push("╔══════════════════════════════════════════════════════════════╗");
  lines.push("║  ADDITIONAL WEB SOURCES                                    ║");
  lines.push("╚══════════════════════════════════════════════════════════════╝");
  lines.push("");
  lines.push("  Other sites that may have edition comparisons, design notes,");
  lines.push("  or D&D-specific lore (visit URLs for full content):");
  lines.push("");

  for (let i = 0; i < webSources.length; i++) {
    const w = webSources[i];
    lines.push(`  [${i + 1}] ${w.title}`);
    if (w.snippet) lines.push(`      ${w.snippet.slice(0, 200)}${w.snippet.length > 200 ? "…" : ""}`);
    lines.push(`      ${w.url} (${w.source})`);
    lines.push("");
  }

  return lines.join("\n");
}

export function formatSourcesSection(
  monster: Open5eMonster,
  mythology: MythologyResult[],
  editionHistory: EditionHistoryResult[],
  webSources: WebSearchResult[]
): string {
  const lines: string[] = [];
  lines.push("╔══════════════════════════════════════════════════════════════╗");
  lines.push("║  SOURCES (All citations)                                    ║");
  lines.push("╚══════════════════════════════════════════════════════════════╝");
  lines.push("");
  lines.push("  Official D&D / Game Data:");
  lines.push(`  • ${monster.document__title}`);
  lines.push(`    URL: ${monster.document__url}`);
  lines.push(`    License: ${monster.document__license_url}`);
  lines.push(`    Via: Open5e API (https://api.open5e.com)`);
  lines.push("");
  lines.push("  Mythology & Folklore:");
  for (let i = 0; i < mythology.length; i++) {
    const m = mythology[i];
    lines.push(`  [${i + 1}] ${m.title}`);
    lines.push(`      ${m.url}`);
  }
  if (editionHistory.length) {
    lines.push("");
    lines.push("  D&D Edition History & Lore:");
    for (let i = 0; i < editionHistory.length; i++) {
      const e = editionHistory[i];
      lines.push(`  [${i + 1}] ${e.title}`);
      lines.push(`      ${e.url}`);
    }
  }
  if (webSources.length) {
    lines.push("");
    lines.push("  Additional Web Sources:");
    for (let i = 0; i < webSources.length; i++) {
      const w = webSources[i];
      lines.push(`  [${i + 1}] ${w.title}`);
      lines.push(`      ${w.url}`);
    }
  }
  lines.push("");
  return lines.join("\n");
}
