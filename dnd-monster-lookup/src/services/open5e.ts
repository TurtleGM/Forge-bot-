/**
 * Open5e API client - fetches official D&D 5e monster data
 * API: https://api.open5e.com/
 * All SRD content is OGL-licensed.
 */

import type { Open5eMonster, Open5eResponse } from "../types.js";

const OPEN5E_BASE = "https://api.open5e.com";

/**
 * Search for monsters by name. Returns best matches.
 * Prefers wotc-srd (official 5e Core Rules) when multiple versions exist.
 */
export async function searchMonsters(query: string): Promise<Open5eMonster[]> {
  const searchTerm = query.replace(/\b(dnd|d&d|5e|5th edition)\b/gi, "").trim();
  if (!searchTerm) return [];

  const url = new URL(`${OPEN5E_BASE}/monsters/`);
  url.searchParams.set("search", searchTerm);
  url.searchParams.set("format", "json");
  url.searchParams.set("limit", "20");

  const res = await fetch(url.toString());
  if (!res.ok) throw new Error(`Open5e API error: ${res.status}`);

  const data: Open5eResponse = await res.json();
  const results = data.results ?? [];

  // Prefer official WotC SRD when we have multiple versions of same monster
  const byName = new Map<string, Open5eMonster>();
  for (const m of results) {
    const key = m.name.toLowerCase();
    const existing = byName.get(key);
    const preferThis =
      !existing ||
      (m.document__slug === "wotc-srd" && existing.document__slug !== "wotc-srd") ||
      (m.document__slug === "5esrd" && existing.document__slug !== "wotc-srd" && existing.document__slug !== "5esrd");
    if (preferThis) byName.set(key, m);
  }

  return Array.from(byName.values());
}

/**
 * Get a single monster by exact slug (e.g. "adult-green-dragon")
 */
export async function getMonsterBySlug(slug: string): Promise<Open5eMonster | null> {
  const url = `${OPEN5E_BASE}/monsters/${slug}/?format=json`;
  const res = await fetch(url);
  if (!res.ok) return null;
  return res.json();
}
