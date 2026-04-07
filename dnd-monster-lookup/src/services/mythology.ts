/**
 * Wikipedia API client - fetches mythological origins, folklore, and historical context
 * for D&D monsters. All results include proper citations with URLs.
 * API: https://en.wikipedia.org/w/api.php (no API key required)
 */

import type { MythologyResult } from "../types.js";

const WIKI_API = "https://en.wikipedia.org/w/api.php";

/**
 * Derive search terms for mythological origins from monster type/name.
 * e.g. "Adult Green Dragon" -> ["dragon mythology", "green dragon folklore", "chromatic dragon"]
 */
function getMythologySearchTerms(monsterName: string, monsterType: string): string[] {
  const name = monsterName.toLowerCase();
  const type = monsterType.toLowerCase();

  const terms: string[] = [];

  // Strip D&D-specific qualifiers for mythology search
  const baseName = name
    .replace(/\b(adult|ancient|young|wyrmling|elder|great wyrm)\b/gi, "")
    .replace(/\b(dragon|beholder|mind flayer|goblin|orc|troll|ogre)\b/gi, (m) => m)
    .trim();

  // Type-specific mythology searches
  if (type.includes("dragon")) {
    terms.push("dragon mythology", "European dragon", "dragon folklore");
    if (name.includes("green")) terms.push("green dragon legend");
    if (name.includes("red")) terms.push("red dragon mythology");
    if (name.includes("blue")) terms.push("blue dragon folklore");
    if (name.includes("black")) terms.push("black dragon legend");
    if (name.includes("white")) terms.push("white dragon mythology");
  } else if (type.includes("undead") || name.includes("vampire") || name.includes("zombie")) {
    terms.push("vampire folklore", "zombie mythology", "undead legend");
  } else if (type.includes("fey") || name.includes("fairy")) {
    terms.push("fairy folklore", "fey mythology");
  } else if (type.includes("giant")) {
    terms.push("giant mythology", "giant folklore");
  } else if (type.includes("goblin") || name.includes("goblin")) {
    terms.push("goblin folklore", "goblin mythology");
  } else if (type.includes("orc") || name.includes("orc")) {
    terms.push("orc mythology", "orc folklore");
  } else if (type.includes("troll")) {
    terms.push("troll mythology", "troll folklore");
  } else if (type.includes("ogre")) {
    terms.push("ogre folklore", "ogre mythology");
  } else if (type.includes("demon") || type.includes("devil")) {
    terms.push("demon mythology", "devil folklore");
  } else if (type.includes("elemental")) {
    terms.push("elemental mythology", "elemental spirit folklore");
  }

  // Generic fallback: monster type + mythology
  if (terms.length === 0 && baseName) {
    terms.push(`${baseName} mythology`, `${baseName} folklore`);
  }
  if (terms.length === 0) terms.push("fantasy creature mythology");

  return [...new Set(terms)];
}

interface WikiSearchResult {
  title: string;
  pageid: number;
  snippet: string;
}

/**
 * Search Wikipedia for articles matching the given query.
 */
async function wikiSearch(query: string, limit = 5): Promise<WikiSearchResult[]> {
  const url = new URL(WIKI_API);
  url.searchParams.set("action", "query");
  url.searchParams.set("list", "search");
  url.searchParams.set("srsearch", query);
  url.searchParams.set("srlimit", String(limit));
  url.searchParams.set("srprop", "snippet");
  url.searchParams.set("format", "json");
  url.searchParams.set("origin", "*");

  const res = await fetch(url.toString());
  if (!res.ok) return [];

  const data = await res.json();
  const results = data?.query?.search ?? [];
  return results;
}

/**
 * Get a short extract (first paragraph) for a Wikipedia page.
 */
async function getWikiExtract(pageId: number): Promise<string | undefined> {
  const url = new URL(WIKI_API);
  url.searchParams.set("action", "query");
  url.searchParams.set("pageids", String(pageId));
  url.searchParams.set("prop", "extracts");
  url.searchParams.set("exintro", "true");
  url.searchParams.set("explaintext", "true");
  url.searchParams.set("exsentences", "3");
  url.searchParams.set("format", "json");
  url.searchParams.set("origin", "*");

  const res = await fetch(url.toString());
  if (!res.ok) return undefined;

  const data = await res.json();
  const pages = data?.query?.pages ?? {};
  const page = Object.values(pages)[0] as { extract?: string } | undefined;
  return page?.extract;
}

/**
 * Fetch mythological and folklore context for a D&D monster.
 * Returns Wikipedia articles with titles, URLs, snippets, and proper attribution.
 */
export async function fetchMythologyContext(
  monsterName: string,
  monsterType: string
): Promise<MythologyResult[]> {
  const terms = getMythologySearchTerms(monsterName, monsterType);
  const seen = new Set<string>();
  const results: MythologyResult[] = [];

  const excludeInSnippet = [
    "film", "video game", "album", "TV series", "PlayStation", "Xbox", "Nintendo",
    "Kickstarter", "Power Rangers", "superhero film", "action-adventure",
  ];

  for (const term of terms.slice(0, 4)) {
    const searchResults = await wikiSearch(term, 3);
    for (const r of searchResults) {
      const key = r.title.toLowerCase();
      if (seen.has(key)) continue;
      const snippet = (r.snippet || "").toLowerCase();
      if (excludeInSnippet.some((word) => snippet.includes(word.toLowerCase()))) continue;
      seen.add(key);

      const url = `https://en.wikipedia.org/wiki/${encodeURIComponent(r.title.replace(/ /g, "_"))}`;
      let extract: string | undefined;
      try {
        extract = await getWikiExtract(r.pageid);
      } catch {
        // ignore
      }

      results.push({
        title: r.title,
        url,
        snippet: r.snippet?.replace(/<[^>]+>/g, "") ?? "",
        extract,
      });

      if (results.length >= 8) break;
    }
    if (results.length >= 8) break;
  }

  return results;
}
