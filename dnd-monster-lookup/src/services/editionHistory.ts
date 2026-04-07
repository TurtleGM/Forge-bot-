/**
 * D&D Edition History - fetches publication history, ability changes,
 * and design evolution across 1e, 2e, 3e, 4e, 5e from Wikipedia and Fandom.
 */

import type { EditionHistoryResult } from "../types.js";

const WIKI_API = "https://en.wikipedia.org/w/api.php";
const FR_WIKI_API = "https://forgottenrealms.fandom.com/api.php";

/**
 * Normalize monster name for wiki page title lookup.
 * "Adult Green Dragon" -> "Green dragon" or "Green dragon (Dungeons & Dragons)"
 */
function toWikiTitle(name: string): string {
  return name
    .replace(/\b(adult|ancient|young|wyrmling|elder|great wyrm)\b/gi, "")
    .trim()
    .replace(/^\s+|\s+$/g, "");
}

/**
 * Get base creature type for parent Wikipedia article lookup.
 * e.g. "Adult Green Dragon" -> "Dragon" (for "Dragon (Dungeons & Dragons)")
 */
function getBaseCreatureType(name: string, type: string): string {
  const lower = name.toLowerCase();
  if (type.toLowerCase().includes("dragon")) return "Dragon";
  if (lower.includes("beholder")) return "Beholder";
  if (lower.includes("mind flayer") || lower.includes("illithid")) return "Mind flayer";
  if (lower.includes("goblin")) return "Goblin";
  if (lower.includes("orc")) return "Orc";
  if (lower.includes("vampire")) return "Vampire";
  if (lower.includes("lich")) return "Lich";
  return type || "Creature";
}

interface WikiPage {
  pageid: number;
  title: string;
  extract?: string;
}

/**
 * Search Wikipedia for D&D-specific article.
 * For dragons: "Dragon (Dungeons & Dragons)" has full edition history.
 * For others: "Beholder (Dungeons & Dragons)", etc.
 */
async function searchWikipediaDnD(monsterName: string, monsterType: string): Promise<WikiPage | null> {
  const baseType = getBaseCreatureType(monsterName, monsterType);
  const baseName = toWikiTitle(monsterName);

  // Try monster-specific first (e.g. "Green dragon (Dungeons & Dragons)")
  const searchQueries = [
    `${baseName} Dungeons Dragons`,
    `${baseType} Dungeons Dragons`,
  ];

  for (const q of searchQueries) {
    const url = new URL(WIKI_API);
    url.searchParams.set("action", "query");
    url.searchParams.set("list", "search");
    url.searchParams.set("srsearch", q);
    url.searchParams.set("srlimit", "5");
    url.searchParams.set("format", "json");
    url.searchParams.set("origin", "*");

    const res = await fetch(url.toString());
    if (!res.ok) continue;

    const data = await res.json();
    const results = data?.query?.search ?? [];
    const dndArticle = results.find(
      (r: { title: string }) =>
        r.title.includes("Dungeons") ||
        r.title.includes("D&D") ||
        r.title.includes("(Dungeons)")
    );
    if (dndArticle) return { pageid: dndArticle.pageid, title: dndArticle.title };
  }
  return null;
}

/**
 * Get extended extract from Wikipedia (more sentences for edition history)
 */
async function getWikiExtract(pageId: number, sentences = 15): Promise<string | undefined> {
  const url = new URL(WIKI_API);
  url.searchParams.set("action", "query");
  url.searchParams.set("pageids", String(pageId));
  url.searchParams.set("prop", "extracts");
  url.searchParams.set("exintro", "false");
  url.searchParams.set("explaintext", "true");
  url.searchParams.set("exsentences", String(sentences));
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
 * Fetch Forgotten Realms Wiki page extract for a monster.
 */
async function fetchForgottenRealmsPage(monsterName: string): Promise<{ title: string; extract: string; url: string } | null> {
  const title = toWikiTitle(monsterName).replace(/ /g, "_");
  const url = new URL(FR_WIKI_API);
  url.searchParams.set("action", "query");
  url.searchParams.set("titles", title);
  url.searchParams.set("prop", "extracts");
  url.searchParams.set("exintro", "false");
  url.searchParams.set("explaintext", "true");
  url.searchParams.set("exsentences", "10");
  url.searchParams.set("format", "json");
  url.searchParams.set("origin", "*");

  const res = await fetch(url.toString());
  if (!res.ok) return null;

  const data = await res.json();
  const pages = data?.query?.pages ?? {};
  const pageId = Object.keys(pages)[0];
  if (pageId === "-1") return null;

  const page = pages[pageId] as { title: string; extract?: string };
  if (!page?.extract) return null;

  return {
    title: page.title,
    extract: page.extract,
    url: `https://forgottenrealms.fandom.com/wiki/${encodeURIComponent(page.title.replace(/ /g, "_"))}`,
  };
}

/**
 * Fetch edition history and D&D-specific lore for a monster.
 * Combines Wikipedia (D&D article) and Forgotten Realms Wiki.
 */
export async function fetchEditionHistory(
  monsterName: string,
  monsterType: string
): Promise<EditionHistoryResult[]> {
  const results: EditionHistoryResult[] = [];

  // 1. Wikipedia D&D article (has publication history, edition changes, design origins)
  const wikiPage = await searchWikipediaDnD(monsterName, monsterType);
  if (wikiPage) {
    const extract = await getWikiExtract(wikiPage.pageid, 20);
    if (extract) {
      const url = `https://en.wikipedia.org/wiki/${encodeURIComponent(wikiPage.title.replace(/ /g, "_"))}`;
      results.push({
        title: wikiPage.title,
        url,
        extract: extract.slice(0, 2500),
        source: "wikipedia",
      });
    }
  }

  // 2. Forgotten Realms Wiki (D&D culture, notable appearances, lore)
  const frPage = await fetchForgottenRealmsPage(monsterName);
  if (frPage) {
    results.push({
      title: `${frPage.title} (Forgotten Realms Wiki)`,
      url: frPage.url,
      extract: frPage.extract.slice(0, 2000),
      source: "forgottenrealms",
    });
  }

  return results;
}
