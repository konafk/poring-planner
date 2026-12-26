# Poring Planner

A farming planner and EXP tracker for **Ragnarok Zero: Global**. Enter your character, and it works out your damage, kill speed, EXP/hr and zeny/hr against every monster. Then it ranks the open maps for you and tracks your real EXP while you farm.

It's a single page that runs entirely in your browser. There's no server, no login and no build step, and your data stays in your browser's local storage.

**Live page:** https://konafk.github.io/poring-planner/

## Quick start

1. **Character tab:** pick your job and attack. Then copy ATK, MATK, HIT, FLEE, ASPD, DEF, Max HP/SP and your six stats from the in-game status window.
2. **Farming tab:** Where to farm shows the best maps for your character by EXP and by zeny; press **Farm here** on one.
3. Log your EXP % every few minutes, for example `15:05 17.9% 63%` (time, base %, job %). Leave the time off (`17.9% 63%`) to log it at the current time. You can also paste many lines at once, or press **L** (or the round **+** button) on any tab to log from anywhere. **Ctrl+K** or **/** searches every monster, item and map, and clicking a monster, item, gear or card name opens its details.
4. **Monsters & maps tab:** or pick the monster you're farming yourself and press **Farming it now**.

## What it does

- **Home:** what the planner does, the next roadmap update, where you left off (your character, session, EXP/hr and the best maps for you right now) and a card for every tab.
- **Character:** every 2nd job with Zero skill data, a build simulator that matches the status window, and a damage model covering elements, sizes, DEF, crits, dual wield, auto-casts, cards, buffs, consumables (HP / SP items included), skill items and weight. Up to 10 **other gear sets** (add or remove them as you need) are worked out next to your gear, so you can compare weapons or cards before you switch. Sets can be named ("Farm", "Boss") and swapped on as your gear, and gear you take off keeps its refine, cards and affixes for when you put it back on. **Storage** keeps pieces (with their refine, cards, affixes and a note) and whole gear sets for every character of the account, to put on any time.
- **Farming:** the best maps for you, and an EXP tracker with EXP/hr, time to level, a progress chart and level goals.
- **MVP tracker:** a timer for each of the game's 11 MVPs, its normal room and its PvP room apart: press **Start** when you start on it, **Kill** when it falls and **Broadcast** when the kill broadcast shows, and it times the fight and counts down to the window the MVP comes back in, with a timeline of the next three hours, a sound and desktop alert before each window opens, the spot it died on its room's map, and Copy for Discord / Paste timers to share the timers with your guild. Offline, the timers stay in your browser; Online, everyone on a server shares one board, and only players logged in with Discord log kills.
- **Daily quests:** every daily quest NPCs give, from the game client: the level it needs, what to hunt and where, with a tick for each one you've done today (per character, cleared at the 04:00 UTC reset).
- **Monsters & maps:** Where to farm (the best spots, one map ranking by EXP or zeny, and a world map to pick any open map, with Farm here), a Map planner, a monster table, and a green / yellow / red check of whether you can farm a map with no HP or SP items.
- **Taming Ring:** every pet egg the Taming Ring can seal and its bonus: the Lv.1 egg's (the pet's bonus at Cordial intimacy) and the Lv.2 egg's (at Loyal), the item that tames each pet (Old Broom for a Dokebi), and where to buy the ring (the Taming Merchant, 50,000 z).
- **Memorial dungeons:** a Jellostone tracker (today's Poring Village fragment, the 3-day craft, when you'll have the stones for the Expedition, Contingent and Conqueror pieces you want), and the memorial dungeons' rewards and gear enchants.
- **Star weapons:** the ★ Forging Certificates each weapon type needs to take a ★ weapon to ★★, the monster you'd get them from fastest at your kill speed, and what each Activation route costs and does to your refine (it's the Taiwan server's system; Global doesn't have it yet).
- **Roadmap:** the release roadmap: when each update comes, its level cap, and which maps and monsters are out (the rest open by themselves on their date).
- **Maps:** the game's world maps (Midgard and Nordfeld) with every spawn map on them, each map's picture from the game client with its NPCs (each with its picture from the client) and ways out marked, how to get there from the nearest town (Kafra teleport and the walk), and its monsters, one click to plan it.
- **Monster skills:** every skill monsters use and the monsters that use it: when, how often, the cast and what sets it off, filtered by monster or by kind (Ailments, Summons, Magic…).
- **Monster info, Item info, Market:** drops, NPC prices, and your market prices by category, kept per server (Skadi, Odin, Loki), and shared with other players after a Discord login. Item info can list every item in the game client too, costumes included, by category. Monster info has the monster table too. Every item shows its in-game icon, and every monster its sprite.
- **Equipment, Cards:** every weapon, armor and card, filtered by type, job, level, card slots and ATK / MATK / DEF, with one click to put it in your gear or another gear set.
- **Brewing** and **Cooking** (Simulators): each potion's or dish's chance for your stats and kit, what one costs you counting the failures, and a run of tries rolled the server's way.
- **Refine** (Simulators): what a refine takes on average with the official rates: the tries, the ore, the zeny and the pieces a failure destroys, from a piece of your gear, with normal, Enriched or HD ore, or the cheapest mix at your prices.
- **Heal & potions** (Simulators): what Heal restores at every level and the Vitata Card's Heal for your character, with its SP and HP per SP, and every HP and SP item with your bonuses, its price, zeny per HP / SP and HP / SP per weight, best first. Try other INT, Base Lv and MATK without changing your character.
- **ASPD** (Simulators): attacks a second at any ASPD, and whether a flat ASPD bonus or an After Attack Delay cut gets you more, at your ASPD and across the range, with the 190 cap (193 from base Lv 100).
- **Skill tree** (Simulators): any job's skill tree without a character, picked from every class with its icon and look from the game client, with the points and job level it takes.
- **Stylist** (Simulators): every job's clothes colours, hair styles and hair colours, and its headgear, costumes, weapons and shields, drawn from the game client and animated (stand, walk, sit, attack, 8 directions), to try a look and put it on your character.
- **Recipes:** every forging, brewing, arrow crafting, cooking, Mixture & Counteragent and Dye Making recipe, the Jellostone exchange and the Expedition upgrades, searchable by the item made or its materials, with what the materials are worth.
- **EXP tables:** base and job EXP per level, every base table the game has used, to compare and see how each grows, and party share.
- **Formulas:** every formula with your numbers.
- **Accounts:** separate characters per account, text backups and share links.

## Docs

- [Character tab](docs/character.md): build mode, damage model, cards, buffs, consumables, skill items and weight
- [Other tabs](docs/features.md): accounts and Backup, Farming, Daily quests, Monsters & maps, Roadmap, Monster info, Monster skills, Maps, Item info, Equipment and Cards, Brewing, Cooking and Refine simulators, Recipes, Market, EXP tables, Formulas, and how tables work
- [Shared prices and cloud backup](docs/shared-prices.md): the Discord login, how shared prices keep junk out, problem reports, and setting up the database
- [Development](docs/development.md): project layout, data export tools and tests
- [Data sources](docs/data-sources.md): where the data and formulas come from

The numbers are estimates. Skill values and formulas follow the [data sources](docs/data-sources.md) and may differ from the live server after a patch, so check them against your own EXP logs.
