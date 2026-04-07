#!/usr/bin/env node
/**
 * D&D Monster Lookup - CLI
 * Usage: npm run monster "Adult Green Dragon DND"
 *    or: npx tsx src/cli.ts "Beholder"
 */

import { searchMonsters } from "./services/open5e.js";
import { fetchMythologyContext } from "./services/mythology.js";
import { fetchEditionHistory } from "./services/editionHistory.js";
import { fetchWebSources } from "./services/webSearch.js";
import {
  formatMonsterStats,
  formatMythologySection,
  formatEditionHistorySection,
  formatWebSourcesSection,
  formatSourcesSection,
} from "./formatter.js";

async function main() {
  const query = process.argv.slice(2).join(" ").trim();
  if (!query) {
    console.log(`
D&D Monster Lookup Bot
=====================
Type a monster name to get official stats, mythological origins, edition history
(1e–5e), design inspiration, D&D culture, and cited sources.

Usage:
  npm run monster "Adult Green Dragon DND"
  npm run monster "Beholder"
  npm run monster "Mind Flayer"

Examples:
  npm run monster "Ancient Red Dragon"
  npm run monster "Goblin"
  npm run monster "Vampire"
`);
    process.exit(0);
    return;
  }

  console.log(`\nSearching for: "${query}"...\n`);

  try {
    const monsters = await searchMonsters(query);
    if (!monsters.length) {
      console.log(`No monsters found for "${query}". Try a different name or check spelling.`);
      process.exit(1);
    }

    // Use best match (first result - we already prefer wotc-srd in searchMonsters)
    const monster = monsters[0];
    if (monsters.length > 1) {
      console.log(`Found ${monsters.length} matches. Using: ${monster.name} (${monster.document__title})\n`);
    }

    console.log(formatMonsterStats(monster));

    console.log("\nFetching mythological origins...");
    const mythology = await fetchMythologyContext(monster.name, monster.type);
    if (mythology.length) {
      console.log(formatMythologySection(mythology));
    } else {
      console.log("  (No mythology sources found.)\n");
    }

    console.log("\nFetching D&D edition history & lore...");
    const editionHistory = await fetchEditionHistory(monster.name, monster.type);
    if (editionHistory.length) {
      console.log(formatEditionHistorySection(editionHistory));
    } else {
      console.log("  (No edition history found.)\n");
    }

    console.log("\nSearching web for additional sources...");
    const webSources = await fetchWebSources(monster.name, monster.type);
    if (webSources.length) {
      console.log(formatWebSourcesSection(webSources));
    } else {
      console.log("  (No additional web sources found.)\n");
    }

    console.log(formatSourcesSection(monster, mythology, editionHistory, webSources));
    console.log("Done. All sources cited above.");
  } catch (err) {
    console.error("Error:", err instanceof Error ? err.message : err);
    process.exit(1);
  }
}

main();
