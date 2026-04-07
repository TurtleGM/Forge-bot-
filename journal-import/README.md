# Primordium Journal Import

Imports your Obsidian vault notes into Foundry VTT as journal entries, organized under **THE WORLD**.

## Folder Structure

```
THE WORLD
├── Businesses in the primordium
│   ├── The Dragon's Belly/
│   │   └── [Journal entry]
│   ├── The Potter's Pride/
│   └── ...
├── NPC's of the Primordium
│   ├── Emma/
│   ├── Larry the Goblin/
│   └── ...
├── Lore
├── Monsters of the Primordium
├── Story
└── ETC
```

## How to Use

1. **Run the build script** (whenever you add or edit notes in Obsidian):
   ```
   cd journal-import
   node build-journal-macro.js
   ```

2. **In Foundry/Forge:**
   - Open your world
   - Create a new **Macro** (Macros tab → Create Macro)
   - Set type to **Script**
   - Name it something like "Import Primordium Journals"
   - Open `Import-Primordium-Journals.js` in a text editor, copy all contents, paste into the macro
   - Click **Execute** (GM only)

3. The macro creates THE WORLD folder, the 6 category subfolders, and each note as a journal entry inside its own subfolder.

## Re-running

If you run the macro again, it will create **duplicate** folders and entries. To re-import after updating notes:
- Delete the existing "THE WORLD" folder in Foundry's Journal tab first, then run the macro again.

## Customizing Categories

Edit `build-journal-macro.js` and adjust the `CATEGORY_MAP` object to change which notes go into which folder. Run the build script again to regenerate the macro.
