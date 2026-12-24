// Ragnarok Zero Global release roadmap: the official one (mygnjoy.com/en/event/roadmap), as
// jpgames.de's copy of it lists it. ROADMAP: one update each, in order: when (YYYY-MM, or YYYY-MM-DD once the day is announced, or YYYY-H1 / YYYY-H2 for half a year), name, maybe (a guess at what it is), off (why it's crossed out: it didn't come),
// cap (the base / job level cap it raises to), add (what it brings), and regions: the maps it opens, as {id, name, pre: map code prefixes in
// data/spawn.js}. A region opens by itself once its update's day has come, or the month after its update's month when the day isn't known;
// mark it open or closed yourself on the Roadmap tab. Maps in no region are open: Comodo's and Umbala's fields, Sphinx, Prontera Labyrinth and Mjolnir Dead Pit, which the roadmap puts with Clock Tower
// but came with the 1 October update (its maintenance notice; the 29 October one lists what the Clock Tower update brings, and the 12 November reminder what that one brings), and Ant Hell 1F and 2F, open before their memorial dungeon.
const ROADMAP=[
{when:"2026-08",name:"Global launch",cap:{base:50},add:["1st classes","Episode 1-1","Collaboration event: Baby Shark"]},
{when:"2026-09",name:"2nd classes & Episode 1-2",cap:{base:60,job:60},add:["2nd job change","Memorial dungeons: Prontera Culvert, Orc's Memory","War of Emperium","Collaboration event: Kumamon"]},
{when:"2026-10-01",name:"Level 70 & new dungeons",cap:{base:70,job:70},add:["Dungeons: Labyrinth Forest, Sphinx, Mjolnir Abandoned Mine","Daily quest tiers for levels 60-70","Event quests: The Legend of Amon Ra, The Baphomet Cult"]},
{when:"2026-10-29",name:"Clock Tower",add:["Dungeon: Clock Tower (Al De Baran)","Clock Tower equipment","Clock Tower daily quest","Event quest: Curse of the Clock Tower","Collaboration event: Gatchaman","War of Emperium: EU schedule adjusted"],
 regions:[{id:"ct",name:"Clock Tower",pre:["c_tower","tow_d","alde_dun"]}]},
{when:"2026-11-12",name:"Level 80 & Ant Hell",cap:{base:80},add:["Base level cap 80","Daily quests for level 80","Dungeons: Western Cave Karu (Comodo), Byalan Dungeon (Undersea Cave) 4F and 5F","Memorial dungeon: Ant Hell (Mutant Maya, base Lv 70): Expedition gear, upgraded from Subjugation Team gear with 50 Faintly Glowing Crystal and Jellostones","Ant Hell 1F and 2F are open already","Hunting Season event: Hode and Orc Warrior","Event: Blacksmith's Blessing exchange","Reset Cat returns: free stat and skill resets","Less base EXP needed for levels 2 to 70","Light Gacha Scroll (SEA), costume package (EU)"],
 regions:[{id:"by",name:"Byalan 4F & 5F",pre:["iz_d03","iz_d04","iz_dun03","iz_dun04"]},{id:"ka",name:"Western Cave Karu",pre:["bea_d01","bea_dun01"]}]},
// from its maintenance reminder and update post: no new maps. The events it ends are the ones the 12 November and 29 October updates brought, and Lifting Curse
{when:"2026-11-26",name:"MVP Raids",add:["MVP Raids: Maya (Ant Hell 2F) and Phreeoni (Sograt Desert), with daily subjugation quests","Event quests (Global only, to 10 December): A Hard Choice, Bug Extermination","Black Friday: the KP Shop-wide 10% discount's 2nd round, to 3 December","Ending with this maintenance: Lifting Curse, Hunting Season (Hode and Orc Warrior) and the Gatchaman collaboration","Blacksmith's Blessing exchange extended to the 3 December maintenance"]},
// its month went by without it; no official word seen that it's cancelled
{when:"2026-11",name:"Noah's Tube",off:"Maybe cancelled",add:["Collaboration event: Noah's Tube"]},
// from its maintenance notices (3 December, 1:00 to 6:00 AM UTC): events and a KP Shop collection, no new maps. What it ends is from the 26 November update
{when:"2026-12-03",name:"Christmas events",add:["Event: Snowy Gifts Login Event","Event: White Festa 2026","Event: Find the Santa","KP Shop: Christmas Costume Collection","Ending with this maintenance: Black Friday's KP Shop discount and the Blacksmith's Blessing exchange"]},
// the roadmap puts Lutie in January 2027 with the level-90 cap; Lutie opened on 10 December, the Izlude memorial comes on 24 December, the cap stays in January.
// The rest from its maintenance reminder (10 December, from 1:00 AM UTC, no end time given)
{when:"2026-12-10",name:"Lutie",add:["Lutie, Lutie Field and the Toy Factory","Event: Card Exchange Event","Coming 16 December: the 9 Days Advent Calendar, to 24 December","Ending with this maintenance: the A Hard Choice and Bug Extermination event quests"],
 regions:[{id:"lu",name:"Lutie",pre:["xma_"]}]},
// from its maintenance reminder (24 December, from 1:00 AM UTC, no end time given), which doesn't mention Glast Heim, its update and event posts, and
// the client's names for the "Level 80 Memorial Dungeon Equipment" (Expeditionary Force; how many crystals and Jellostones an upgrade takes isn't in the client)
{when:"2026-12-24",name:"Izlude memorial & Lutie MVPs",add:["Memorial dungeon: Izlude Undersea Dungeon 2F (Byalan Dungeon 2F), base Lv 80","Level 80 memorial dungeon equipment: Expeditionary Force gear, upgraded from Expedition gear with Crystal of Blue Light and Jellostones","New MVPs: Hatii (Lutie Field) and Stormy Knight (Toy Factory 2F)","Events: Christmas Special 2026 (Make a Tree, Let It Snow) on 24 and 25 December, Year End Rush to 31 December, A Song of Ice and Wind to the 7 January maintenance","Reset Cat returns to 28 December: free stat and skill resets","Potion and gemstone boxing","KP Shop: Wonder Costume Collection, to 7 January","Fixes: War of Emperium performance, and Elemental Converters not being used up correctly in Auto-Hunt","Ending with this maintenance: Card Exchange Event and Snowy Gifts Login Event"]},
{when:"2026-12",name:"Glast Heim",add:["Glast Heim: the Monastery, Catacombs, caves, Underground Prison and Culvert"],
 regions:[{id:"gh",name:"Glast Heim",pre:["gl_","glast_"]}]},
{when:"2027-01",name:"Level 90",cap:{base:90},add:["Base level cap 90"]},
{when:"2027-02",name:"Marriage",add:["Marriage system","Niflheim and Turtle Island"],
 regions:[{id:"nf",name:"Niflheim",pre:["nif_","niflheim"]},{id:"tu",name:"Turtle Island",pre:["tur_"]}]},
{when:"2027-03",name:"Gonryun",cap:{base:99},add:["Gonryun","Memorial dungeon: Sunken Ship"],
 regions:[{id:"go",name:"Gonryun",pre:["gon_"]}]},
{when:"2027-04",name:"Louyang & Ayothaya",add:["Louyang (royal tomb)","Ayothaya (ruins)"],
 regions:[{id:"lo",name:"Louyang",pre:["lou_"]},{id:"ay",name:"Ayothaya",pre:["ayo_"]}]},
{when:"2027-05",name:"Ninja",add:["Ninja class","Amatsu"],
 regions:[{id:"am",name:"Amatsu",pre:["ama_"]}]},
{when:"2027-06",name:"Juno",add:["Juno","Dungeon: Nogg Road"],
 regions:[{id:"ju",name:"Juno",pre:["yun_","mag_d"]}]},
{when:"2027-07",name:"Episode 1-3",cap:{base:110},add:["Memorial dungeon: Old Glast Heim"]},
// not on the official roadmap: the Bangkok media showcase (August 2026) gave it only the second half of 2027 and didn't say what it is
{when:"2027-H2",name:"Awakening System",maybe:"transcendent 2nd jobs",add:["Awakening System: Gravity hasn't said what it is yet","Maybe transcendent 2nd jobs, kRO Zero's next step after 2nd jobs (rebirth at base Lv 99)"]}];
