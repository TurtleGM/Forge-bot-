/**
 * Types for D&D Monster Lookup Bot
 */

export interface Open5eMonster {
  slug: string;
  name: string;
  desc: string;
  size: string;
  type: string;
  subtype: string;
  group: string | null;
  alignment: string;
  armor_class: number;
  armor_desc: string;
  hit_points: number;
  hit_dice: string;
  speed: Record<string, number | boolean>;
  strength: number;
  dexterity: number;
  constitution: number;
  intelligence: number;
  wisdom: number;
  charisma: number;
  damage_vulnerabilities: string;
  damage_resistances: string;
  damage_immunities: string;
  condition_immunities: string;
  senses: string;
  languages: string;
  challenge_rating: string;
  cr: number;
  actions?: MonsterAction[];
  bonus_actions?: MonsterAction[] | null;
  reactions?: MonsterAction[] | null;
  legendary_actions?: MonsterAction[] | null;
  special_abilities?: MonsterAction[] | null;
  spell_list: unknown[];
  page_no: number | null;
  environments: string[];
  document__slug: string;
  document__title: string;
  document__license_url: string;
  document__url: string;
}

export interface MonsterAction {
  name: string;
  desc: string;
  attack_bonus?: number;
  damage_dice?: string;
  damage_bonus?: number;
}

export interface Open5eResponse {
  count: number;
  next: string | null;
  previous: string | null;
  results: Open5eMonster[];
}

export interface CitedSource {
  title: string;
  url: string;
  description?: string;
  type: "official" | "mythology" | "encyclopedia" | "reference";
}

export interface MythologyResult {
  title: string;
  url: string;
  snippet: string;
  extract?: string;
}

export interface WebSearchResult {
  title: string;
  url: string;
  snippet: string;
  source: string;
}

export interface EditionHistoryResult {
  title: string;
  url: string;
  extract: string;
  source: "wikipedia" | "forgottenrealms";
}

export interface MonsterLookupResult {
  monster: Open5eMonster;
  mythology: MythologyResult[];
  editionHistory: EditionHistoryResult[];
  webSources: WebSearchResult[];
  sources: CitedSource[];
}
