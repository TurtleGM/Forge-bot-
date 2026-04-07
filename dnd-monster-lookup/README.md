# D&D Monster Lookup Bot

A bot that pulls up D&D monster information, mythological origins, and **cites every source correctly**.

Type a monster name like `Adult Green Dragon DND` and get:

- **Official stats** – AC, HP, abilities, actions, legendary actions (from Open5e / 5e SRD)
- **Mythological origins** – Folklore and legends that may have inspired the creature
- **Full citations** – Every source with URL, document title, and license

## Quick Start

```bash
cd dnd-monster-lookup
npm install
npm run monster "Adult Green Dragon DND"
```

## Usage

```bash
# Basic usage
npm run monster "Beholder"
npm run monster "Mind Flayer"
npm run monster "Ancient Red Dragon"

# You can include "DND" or "5e" - it gets stripped for the search
npm run monster "Vampire DND"
```

## What It Does

1. **Searches Open5e API** – Free, OGL-licensed D&D 5e monster data (3,200+ creatures)
2. **Prefers official SRD** – When multiple versions exist (e.g. WotC vs third-party), it picks the official 5e Core Rules
3. **Fetches mythological context** – Wikipedia articles on dragon folklore, vampire legends, etc.
4. **Cites everything** – Official document URL, license, and Wikipedia article URLs

## Sources Cited

| Data | Source | Citation |
|------|--------|----------|
| Monster stats | Open5e API | `document__url`, `document__title`, `document__license_url` |
| Mythology | Wikipedia | Article title + `https://en.wikipedia.org/wiki/...` |

## Requirements

- Node.js 18+
- Internet connection (APIs are remote)

## Project Structure

```
dnd-monster-lookup/
├── src/
│   ├── cli.ts           # Entry point
│   ├── formatter.ts     # Output formatting
│   ├── types.ts         # TypeScript types
│   └── services/
│       ├── open5e.ts    # Open5e API client
│       └── mythology.ts # Wikipedia API client
├── package.json
└── README.md
```

## APIs Used (No Keys Required)

- **Open5e** – https://api.open5e.com (D&D 5e SRD content)
- **Wikipedia** – https://en.wikipedia.org/w/api.php (mythology & folklore)
