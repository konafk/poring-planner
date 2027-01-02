// Update log: what changed in Poring Planner itself (not the game: that's What's new, data/news.js), newest first. Home's Update
// log button opens it, and it pops up once on Home when there's a day newer than the last one you saw (js/updates.js).
// Add a day at the top as changes go live; a line is one change in a player's words, no tool or source names
const SITE_UPDATES=[
  {date:"2027-01-02",items:[
    "MVP tracker: Times as 05:21, a switch at the top, shows countdowns and durations as 05:21 rather than 5m 21s (1:05:21 from an hour up)",
    "MVP tracker: in Focus, an MVP that's up shows how long it's been up after the time it came: up since 20:22 (+1:36)"]},
  {date:"2027-01-01",items:[
    "MVP tracker: pressing Broadcast after a guildmate logged the kill no longer asks whether to log another one: it's the same kill, and it says who logged it"]},
  {date:"2026-12-29",items:[
    "Monsters & maps is no longer tied to your farming session: its Session picker, Farm here and + Session buttons are gone, so it's just for looking things up. Pick what you farm on the Farming tab",
    "Memorial dungeons: the monsters in all five, not only Undersea Dungeon 2F's",
    "Memorial dungeons: 5 Zelstar finish a Jellostone at once instead of the 3-day wait",
    "Memorial dungeons: resetting a Poring Village Leek or Carrot enchant takes 50 Jellopy as well as the 20,000 zeny",
    "Memorial dungeons: the Jellostones section is now the last one on the tab"]},
  {date:"2026-12-28",items:[
    "Daily quests: Sparring with Mantis (Mjolnir: A Tough Sparring Match) now shows its level, 65, and so do Argiope Cleanup (70), Collect Moth Dust and Tough Little Critters (60) and Creepy Critters (55), as players report",
    "Daily quests: an EXP column, with what 12 of the dailies from Lv 55 to 75 give before any EXP bonus, as players report; click its heading to sort by it"]},
  {date:"2026-12-26",items:[
    "Where to farm, by zeny: Single monsters now counts the walk (or teleports) past the map's other monsters, as Maps does, so monsters that share a map show lower, more realistic zeny an hour",
    "Where to farm: the ranking lists every map from #1, instead of starting at #4 under the best spots",
    "The Session tab is now called Farming, as it has Where to farm and your recovery items too. Your sessions are the same, and old links still open it"]},
  {date:"2026-12-24",items:[
    "What's new and Roadmap: the 24 December update, with the Izlude memorial, Hatii and Stormy Knight, and the Christmas and year-end events",
    "MVP tracker: Hatii (Lutie Field) and Stormy Knight (Toy Factory 2F), each with its room and PvP copy; they were called Garm and Knight of Windstorm here before",
    "Equipment: the 16 Expeditionary Force pieces (Lv 80) with their refine bonuses and four sets, and Hatii's Claw, Katar of Cold Icicle, Ice Falchion, Zephyrus and Gill Helm",
    "Memorial dungeons: Undersea Dungeon 2F (base Lv 80) with its monsters and reward boxes, the Expeditionary Force upgrades, now shown without Future content, and that gear's enchants",
    "Daily quests: A Mischievous Errand and Beasts in the Snow, in Lutie to the 7 January maintenance",
    "Items and Stylist: the update's new items, boxes and costumes, Gift of Snow, Snow Powder and Night Sky over Lutie with their effects",
    "Items and Recipes: what boxing costs, 550 to 6,500 zeny for 20 potions at the Alchemist and 500 gemstones for a pouch at the Wrapping Attendant",
    "What's new: every NPC and portal has its /navi command, a click copies it, and the monsters and items named in the text show their icon and open their details",
    "Memorial dungeons and What's new: Expeditionary Force enchants, with up to two Job Essences on a +9 armor, 1st-job ones too, and a reset only once both slots are filled, as players report"]},
  {date:"2026-12-23",items:[
    "Roadmap: the 24 December update, with the Izlude memorial dungeon (moved up from January), the MVPs Hatii and Stormy Knight, and the Christmas and year-end events; level 90 stays in January",
    "Roadmap: the Noah's Tube collaboration, due in November, is crossed out as maybe cancelled",
    "Character: Improve Concentration no longer counts part of its own DEX and AGI twice, so its numbers are slightly lower",
    "Compare gear: a set with another type of weapon now gets that weapon's masteries, ASPD and buffs, not your current one's",
    "Faster: every change redraws quicker, most of all on the Session, Home and Monsters & maps tabs"]},
  {date:"2026-12-22",items:[
    "Skill damage table: Meteor Storm, Envenom, Blitz Beat, Falcon Assault, Martyr's Reckoning, Guillotine Fist, Turn Undead and Duple Light added",
    "New attacks: Arrow Repel, Phantasmic Arrow, Charge Attack, Raging Palm Strike, the Glacier Fist combo, and Earth Spike for Mage",
    "Rogue's Shadow Spell can cast Meteor Storm, Thunder Storm, Heaven's Drive, Storm Gust, Lord of Vermilion and Holy Light"]},
  {date:"2026-12-17",items:[
    "ASPD, under Simulators: attacks a second at any ASPD; Compare a flat ASPD bonus with an After Attack Delay cut, or Combine them with more AGI and DEX and see what's left to the cap, with a chart and a table by ASPD",
    "ASPD now stops at 193 from base Lv 100 (190 below)"]},
  {date:"2026-12-16",items:[
    "Refine calculator up to +20: the official rates for +11 to +20, Carnium and Bradium (a failure takes 3 off or breaks the piece), HD Carnium and HD Bradium, and Blacksmith Blessings on the tries to +8 … +14",
    "Refine calculator: HD ore now has Enriched ore's rate, as the game's Refine window shows",
    "Refine calculator: price ores in KP (the KP shop's prices are filled in) or zeny, with a KP total, and a Refine items table of every ore and where to get it",
    "Refine calculator: Cheapest with lowest risk, the chance to reach your refine with the items you have, a destroyed item replaced at your starting refine, and the success rate and refinement effect tables"]},
  {date:"2026-12-13",items:[
    "MVP tracker, a new tab: a respawn timer for each MVP room and its PvP copy, with a timeline of what's up and coming, alerts, and kill calls pasted from Discord",
    "MVP tracker online: one shared board per server that anyone can see, or a private board for your guild, joined with an invite link",
    "Cards that change the damage you take now count: Horn, Alligator and Jeniffer cut hits from ranged monsters, High Orc and Orc Lord reflect melee hits, Tao Gunka and Golden Thief Bug lower your equipment DEF",
    "Cards that cast when you're hit now count: Clock's Guard (with a shield), Amon Ra's Kyrie Eleison and Dark Lord's Meteor Storm",
    "A card counts only in an item you wear, up to the item's card slots",
    "Every monster's attack range is known (Nordfeld's all attack in melee), and 69 more monsters have their skills, poison and assist"]},
  {date:"2026-12-12",items:[
    "Update log: this popup, on Home. It opens once whenever something new has gone live",
    "Report a problem: tell the site's owner what's wrong or missing, without leaving the page",
    "Heal & potions calculators, under Simulators",
    "Inn Buff: +10% base and job EXP, not with a Growth Elixir",
    "Party EXP bonus stops at 130% from 4 members",
    "Damage per hit and hits to die, for every monster",
    "Take the tour: a seven-step walk through the planner, from Home",
    "Memorial dungeons: Poring Village Leek and Carrot enchant details, with item links",
    "Clock Tower: Penomena and the B2F monsters' HP and EXP corrected",
    "Stylist: weapons and shields, and Knights and Crusaders on a Peco Peco",
    "Character: a tidier gear table and affixes in the game's wording; stones, cards and essences counted",
    "Your numbers window and a one-slot gear editor"]},
  {date:"2026-12-11",items:[
    "Status window: what one more point of each stat gives",
    "Storage: pieces and gear sets kept for every character",
    "Costume looks: the newer garments",
    "Pictures for every monster in the drop lists, NPCs in each map's NPC list, and skill icons",
    "Items: gear without an id left out, and box contents named"]},
  {date:"2026-12-10",items:[
    "The 10 December update: new costumes, What's new, Midgard North and the roadmap"]},
  {date:"2026-12-05",items:[
    "Skill tree: a Job change NPCs list with every 2nd job's Job Master",
    "Roadmap: Lutie opens 10 December; level 90 stays in January"]},
  {date:"2026-12-03",items:[
    "The 3 December update: the Christmas events in What's new and the roadmap",
    "The sidebar logo opens Home"]},
  {date:"2026-12-01",items:[
    "Taming Ring tab: every pet egg's bonus, its taming item and where to buy the ring"]},
  {date:"2026-11-26",items:[
    "The 26 November update: MVP Raids (Maya and Phreeoni), essences and spawns",
    "Equipment: the new Lv.N weapons and headgear",
    "Star weapons: the tab's new name",
    "Open tabs reload by themselves after the site is updated"]},
  {date:"2026-11-17",items:[
    "Where to farm no longer works out selling: no sell point or town trips"]},
  {date:"2026-11-16",items:[
    "A new look: graphite greys and one blue accent",
    "Popups: framed monster heads, stats in one panel, section links, and sheets on phones",
    "Server EXP / drop / death moved to the Session tab",
    "+ New session opens Where to farm; Show archived is in the session menu",
    "Goal: a note instead of the job goal at max job level"]},
];
