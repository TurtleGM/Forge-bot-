/**
 * Web search via DuckDuckGo - finds D&D wikis, forums, design notes,
 * edition comparisons, and other sources beyond the main APIs.
 */

import { search, SafeSearchType } from "duck-duck-scrape";
import type { WebSearchResult } from "../types.js";

const EXCLUDE_DOMAINS = [
  "youtube.com", "twitter.com", "x.com", "facebook.com", "instagram.com",
  "reddit.com", "tiktok.com", "pinterest.com",
];
const PREFER_DOMAINS = [
  "fandom.com", "dandwiki.com", "dnd.wizards.com", "en.wikipedia.org",
  "dndbeyond.com", "rpg.stackexchange.com", "dmsguild.com",
];

function getHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

function isExcluded(url: string): boolean {
  const host = getHostname(url);
  return EXCLUDE_DOMAINS.some((d) => host.includes(d));
}

/**
 * Build search queries for edition history, design inspiration, and D&D culture.
 */
function getSearchQueries(monsterName: string, monsterType: string): string[] {
  const base = monsterName
    .replace(/\b(adult|ancient|young|wyrmling|elder|great wyrm)\b/gi, "")
    .trim();
  return [
    `${base} D&D edition history`,
    `${base} Dungeons Dragons 1e 2e 3e`,
    `${base} D&D design inspiration`,
    `${base} Dungeons Dragons lore abilities`,
  ];
}

/**
 * Search the web for D&D-related sources about a monster.
 * Returns results from wikis, official sites, and other cited sources.
 */
export async function fetchWebSources(
  monsterName: string,
  monsterType: string
): Promise<WebSearchResult[]> {
  const queries = getSearchQueries(monsterName, monsterType);
  const seen = new Set<string>();
  const results: WebSearchResult[] = [];

  for (const q of queries.slice(0, 3)) {
    try {
      const searchResults = await search(q, { safeSearch: SafeSearchType.STRICT });
      const items = searchResults?.results ?? [];

      for (const item of items) {
        const url = item.url ?? "";
        if (!url || isExcluded(url)) continue;

        const key = url.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);

        const host = getHostname(url);
        const source = PREFER_DOMAINS.some((d) => host.includes(d)) ? host : host;

        results.push({
          title: (item.title ?? "").replace(/<[^>]+>/g, "").slice(0, 120),
          url,
          snippet: (item.description ?? item.rawDescription ?? "").replace(/<[^>]+>/g, "").slice(0, 300),
          source,
        });

        if (results.length >= 10) break;
      }
    } catch {
      // DuckDuckGo can fail; continue with other queries
    }
    if (results.length >= 10) break;
  }

  // Sort: prefer fandom, dandwiki, wikipedia, dnd.wizards
  results.sort((a, b) => {
    const score = (r: WebSearchResult) => {
      const h = r.source.toLowerCase();
      if (h.includes("fandom")) return 4;
      if (h.includes("dandwiki") || h.includes("dndwiki")) return 3;
      if (h.includes("wikipedia")) return 2;
      if (h.includes("wizards") || h.includes("dndbeyond")) return 1;
      return 0;
    };
    return score(b) - score(a);
  });

  return results.slice(0, 8);
}
