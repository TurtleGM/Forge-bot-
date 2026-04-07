/**
 * Build script: reads Obsidian vault, categorizes notes, outputs Foundry macro.
 * Run: node build-journal-macro.js
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
// Vault is on Desktop, sibling to "Forge bot (VTT)"
const projectRoot = dirname(__dirname);
const VAULT_PATH = join(projectRoot, "..", "New VAULT (Obsidian)", "New game");
const OUTPUT_PATH = join(__dirname, "Import-Primordium-Journals.js");

// Category mapping: filename (without .md) -> category
const CATEGORIES = {
  businesses: "Businesses in the primordium",
  npcs: "NPC's of the Primordium",
  lore: "Lore",
  monsters: "Monsters of the Primordium",
  story: "Story",
  etc: "ETC",
};

// Explicit categorization for ambiguous files (filename without .md -> category key)
const CATEGORY_MAP = {
  // Businesses (establishments, shops, taverns, services)
  "Bubble's baths": "businesses",
  "Starving frog tavern": "businesses",
  "The dragons belly": "businesses",
  "Never plain": "businesses",
  "The potters pride": "businesses",
  "Displacer Diner": "businesses",
  "Sages Lexicon": "businesses",
  "Monster museum": "businesses",
  "Hammer Bone": "businesses",
  "THE ZOO!": "businesses",
  "The Pupatorium": "businesses",
  "Prawns, pawns & Sorcery": "businesses",
  "Guarded Gazebo": "businesses",
  "Guild of faiths reward": "businesses",
  "Sorry your parents are dead orphanage": "businesses",
  "Slides and brews": "businesses",
  "The barbers blade": "businesses",
  "Colossal Craftworks": "businesses",
  "Tavanna's Cute Critters": "businesses",
  "The Sturdy Anvil": "businesses",
  "Tassel and soil": "businesses",
  "Flumph fever": "businesses",
  "Scribbles's Scribing's": "businesses",
  "Little Larry's Lair": "businesses",
  "Star's wish crafting": "businesses",
  "Final watch": "businesses",
  "The sunken cost": "businesses",
  "Gnome Blown": "businesses",
  "Businesses in the primordium": "businesses",
  "The miracle doctor": "businesses",
  "Livershank": "businesses", // Brawler business

  // NPCs (named characters)
  Emma: "npcs",
  Sloth: "npcs",
  Chatterbox: "npcs",
  Kource: "npcs",
  "Shadaru longleaper": "npcs",
  "Larry the Goblin": "npcs",
  "Old bart": "npcs",
  "Gillymon - The Elven Smith": "npcs",
  "Rit, son of Ox": "npcs",
  "Kagen Moonhold": "npcs",
  "Sage Tasselhorn": "npcs",
  "Slav Vinestrum": "npcs",
  "Elden Mink": "npcs",
  "Tilitas Windrider": "npcs",
  "Ambatur Windrider": "npcs",
  "Nutz the Orc": "npcs",
  Kessa: "npcs",
  Boekr: "npcs",
  "Overseer Brakka": "npcs",
  Gregor: "npcs",
  "Thaladur Ironshin": "npcs",
  "Hermin fiddlefrow": "npcs",
  "Bastur Caskhand": "npcs",
  "Brodean Black tank": "npcs",
  "Sutren Carosuo": "npcs",
  "Dan and pals": "npcs",
  "Uncle bloatfly": "npcs",
  Agrad: "npcs",
  "Umbesh Dusk": "npcs",
  kranle: "npcs",
  Orili: "npcs",
  Ink: "npcs",
  Aquatic: "npcs",

  // Lore (world info, history, culture)
  PRIMORDIUM: "lore",
  "History of the Primordium": "lore",
  Holidays: "lore",
  "Ritual of light": "lore",
  "Survivors celebration": "lore",

  // Monsters
  "Monsters of the primordium": "monsters",
  "Elder Oblex": "monsters",
  "Kresha, the HOLY FUCK WHAT IS THAT": "monsters",
  "Umbra stalkers": "monsters",
  Twilight: "monsters",

  // Story (session notes, plot)
  "The story": "story",
  "Session 0 notes": "story",
  "Session 1 notes": "story",
  "One sword, four hands": "story",
  "Luck in the next life": "story",
  "Twilights reign": "story",

  // ETC (misc)
  "Mourning grounds": "etc",
  "Despair's front": "etc",
  Explorers: "etc",
  "Origin Eclipse": "etc",
  "The sunken cost": "businesses", // overwrite - tavern
  Diviners: "etc",
  "Shadows tail": "etc",
};

function getCategory(filename) {
  const base = filename.replace(/\.md$/i, "");
  return CATEGORY_MAP[base] ?? inferCategory(base);
}

function inferCategory(filename) {
  const lower = filename.toLowerCase();
  if (lower.includes("tavern") || lower.includes("diner") || lower.includes("baths") ||
      lower.includes("museum") || lower.includes("zoo") || lower.includes("orphanage") ||
      lower.includes("craftworks") || lower.includes("lexicon") || lower.includes("anvil") ||
      lower.includes("critters") || lower.includes("scribing") || lower.includes("lair") ||
      lower.includes("gazebo") || lower.includes("guild") || lower.includes("watch") ||
      lower.includes("pratorium") || lower.includes("prawns") || lower.includes("barbers") ||
      lower.includes("soil") || lower.includes("brews") || lower.includes("pride") ||
      lower.includes("fever") || lower.includes("dragon") || lower.includes("frog") ||
      lower.includes("displacer") || lower.includes("bone") || lower.includes("plain"))
    return "businesses";
  if (lower.includes("session") || lower.includes("story") || lower.includes("luck") ||
      lower.includes("reign") || lower.includes("sword") || lower.includes("wish"))
    return "story";
  if (lower.includes("history") || lower.includes("holiday") || lower.includes("ritual") ||
      lower.includes("primordium") || lower.includes("survivors"))
    return "lore";
  if (lower.includes("monster") || lower.includes("oblex") || lower.includes("umbra") ||
      lower.includes("twilight") || lower.includes("kresha"))
    return "monsters";
  return "etc";
}

function mdToHtml(md) {
  if (!md || typeof md !== "string") return "";
  let html = md
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
  // Headers
  html = html.replace(/^###### (.+)$/gm, "<h6>$1</h6>");
  html = html.replace(/^##### (.+)$/gm, "<h5>$1</h5>");
  html = html.replace(/^#### (.+)$/gm, "<h4>$1</h4>");
  html = html.replace(/^### (.+)$/gm, "<h3>$1</h3>");
  html = html.replace(/^## (.+)$/gm, "<h2>$1</h2>");
  html = html.replace(/^# (.+)$/gm, "<h1>$1</h1>");
  // Bold/italic
  html = html.replace(/\*\*\*(.+?)\*\*\*/g, "<strong><em>$1</em></strong>");
  html = html.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  html = html.replace(/\*(.+?)\*/g, "<em>$1</em>");
  html = html.replace(/__(.+?)__/g, "<strong>$1</strong>");
  html = html.replace(/_(.+?)_/g, "<em>$1</em>");
  // [[Obsidian links]] -> styled span (user can add @JournalEntry links later)
  html = html.replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, link, label) =>
    `<span class="journal-link" data-link="${link}">${label || link}</span>`);
  // Paragraphs and line breaks
  const lines = html.split(/\n/);
  const result = [];
  let inList = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    if (!trimmed) {
      if (inList) result.push("</ul>");
      inList = false;
      result.push("<p></p>");
      continue;
    }
    if (/^[-*]\s/.test(trimmed) || /^\d+\.\s/.test(trimmed)) {
      if (!inList) result.push("<ul>");
      inList = true;
      const content = trimmed.replace(/^[-*]\s/, "").replace(/^\d+\.\s/, "");
      result.push(`<li>${content}</li>`);
      continue;
    }
    if (inList) result.push("</ul>");
    inList = false;
    if (trimmed.startsWith("<h")) result.push(trimmed);
    else result.push(`<p>${trimmed}</p>`);
  }
  if (inList) result.push("</ul>");
  return result.join("\n");
}

function escapeJs(str) {
  return str
    .replace(/\\/g, "\\\\")
    .replace(/'/g, "\\'")
    .replace(/\n/g, "\\n")
    .replace(/\r/g, "\\r");
}

function collectFiles(dir, base = "") {
  const entries = readdirSync(dir, { withFileTypes: true });
  const files = [];
  for (const e of entries) {
    const full = join(dir, e.name);
    const rel = base ? `${base}/${e.name}` : e.name;
    if (e.isDirectory()) {
      if (e.name === ".obsidian") continue;
      files.push(...collectFiles(full, rel));
    } else if (e.name.endsWith(".md")) {
      files.push({ path: full, rel, name: e.name });
    }
  }
  return files;
}

function main() {
  console.log("Reading vault from:", VAULT_PATH);
  const files = collectFiles(VAULT_PATH);
  console.log(`Found ${files.length} markdown files`);

  const byCategory = { businesses: [], npcs: [], lore: [], monsters: [], story: [], etc: [] };
  for (const f of files) {
    const cat = getCategory(f.name);
    const baseName = f.name.replace(/\.md$/, "");
    const content = readFileSync(f.path, "utf-8");
    const html = mdToHtml(content);
    byCategory[cat].push({ name: baseName, content: html });
  }

  const categories = ["businesses", "npcs", "lore", "monsters", "story", "etc"];
  const categoryFolderNames = {
    businesses: "Businesses in the primordium",
    npcs: "NPC's of the Primordium",
    lore: "Lore",
    monsters: "Monsters of the Primordium",
    story: "Story",
    etc: "ETC",
  };

  const macroLines = [];
  macroLines.push(`/**
 * Import Primordium Journals - Run once in Foundry (Script macro)
 * Creates THE WORLD folder structure and all journal entries from Obsidian notes.
 * Paste this into a new Macro (type: Script), then execute.
 */
(async () => {
  if (!game.user?.isGM) {
    ui.notifications.error("Only the GM can run this macro.");
    return;
  }
  const total = ${files.length};
  let created = 0;
  try {
    // 1. Create THE WORLD root folder
    const worldFolders = await Folder.createDocuments([{
      name: "THE WORLD",
      type: "JournalEntry",
      parent: null,
    }]);
    const worldId = worldFolders[0].id;
    console.log("Created THE WORLD folder");

    // 2. Create the 6 category subfolders
    const catNames = [
      "Businesses in the primordium",
      "NPC's of the Primordium",
      "Lore",
      "Monsters of the Primordium",
      "Story",
      "ETC",
    ];
    const catFolders = await Folder.createDocuments(
      catNames.map((name) => ({ name, type: "JournalEntry", parent: worldId }))
    );
    const catIds = Object.fromEntries(catNames.map((n, i) => [n, catFolders[i].id]));
    console.log("Created category folders");

    // 3. For each category, create subfolders and journal entries
    const entries = [`);

  // Build the entries array as JavaScript
  const entriesData = [];
  for (const cat of categories) {
    const folderName = categoryFolderNames[cat];
    for (const item of byCategory[cat]) {
      entriesData.push({
        category: folderName,
        subfolderName: item.name,
        journalName: item.name,
        content: item.content,
      });
    }
  }

  for (const e of entriesData) {
    const contentEscaped = escapeJs(e.content).replace(/`/g, "\\`").replace(/\$/g, "\\$");
    macroLines.push(`      { cat: "${escapeJs(e.category)}", subfolder: "${escapeJs(e.subfolderName)}", name: "${escapeJs(e.journalName)}", content: \`${contentEscaped}\` },`);
  }

  macroLines.push(`    ];`);

  macroLines.push(`
    for (const e of entries) {
      const catId = catIds[e.cat];
      if (!catId) continue;
      const [subFolder] = await Folder.createDocuments([{
        name: e.subfolder,
        type: "JournalEntry",
        parent: catId,
      }]);
      await JournalEntry.createDocuments([{
        name: e.name,
        folder: subFolder.id,
        pages: [{
          type: "text",
          name: e.name,
          text: { content: e.content },
        }],
      }]);
      created++;
      if (created % 10 === 0) console.log("Created", created, "entries");
    }
    ui.notifications.info(\`Primordium Journals: Created \${created} journal entries in THE WORLD.\`);
  } catch (err) {
    console.error("Import failed:", err);
    ui.notifications.error("Journal import failed: " + err.message);
  }
})();`);

  const output = macroLines.join("\n");
  writeFileSync(OUTPUT_PATH, output, "utf-8");
  console.log("Wrote macro to:", OUTPUT_PATH);
  console.log("Size:", (output.length / 1024).toFixed(1), "KB");
  console.log("\nNext: Open Foundry, create a new Macro (type: Script), paste the contents of", OUTPUT_PATH, ", and run it.");
}

main();
