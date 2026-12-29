// Memorial dungeons, Jellostones and the memorial gear's upgrades and enchants. Made by hand; item names and ids as the Global
// client has them.
// MEMORIALS: one row per dungeon: name, lv (base level to enter), npc (who lets you in), at (where they stand), normal / hard: the
// reward box, [item id or null, name, how many]; mobs: its monsters [id, name], the boss first, by the client's ids (npcidentity.lub, JT_MD_…) and
// monster names ("Hugh Goldling" there is a typo). A party of 7 or more gets more from Orc's Memory, Prontera Culvert and Ant Hell.
const MEMORIALS=[
{name:"Poring Village",lv:30,npc:"Emily",at:"prt_fild05 145 235",
 mobs:[[3810,"King Poring"],[3811,"Huge Goldring"],[3812,"Huge Amering"],[3815,"Enriched Poring"],[3816,"Enriched Marin"],[3813,"Enriched Drops"],[3814,"Enriched Poporing"]],
 normal:[[null,"Jello Fragment of the day (Jellostones)","1"],[19239,"Poring Village Carrot","or"],[19238,"Poring Village Leek",""],
   [null,"Jellopy crystals, herbs and an Apple",""]]},
{name:"Orc's Memory",lv:59,npc:"Calm Scientist",at:"gef_fild10 231 203",
 mobs:[[3901,"Fake Orc Hero"],[3903,"Shaman's Flower"],[3897,"Orc Skeleton"],[3898,"Orc Zombie"]],
 normal:[[25424,"Faintly Glowing Crystal","1–3"],[15220,"Subjugation Team's Armor","0–2"],[20867,"Subjugation Team's Shoulder Belt","0–2"]],
 hard:[[25424,"Faintly Glowing Crystal","6–10"],[757,"Rough Elunium","2–8"],[756,"Rough Oridecon","2–8"],[985,"Elunium","1–3"],[984,"Oridecon","1–3"],
   [25429,"Mithril Ore","1–4"],
   [990,"Red Blood","1–3"],[991,"Crystal Blue","1–3"],[992,"Wind of Verdure","1–3"],[993,"Green Live","1–3"],[25457,"Cursed Emerald","0–3"]]},
{name:"Prontera Culvert",lv:59,npc:"Underground Management Director",at:"prt_fild05 265 208",
 mobs:[[3975,"Ancient Golden ThiefBug"],[3974,"Old Thief Bug Egg"],[3972,"Culvert Giant Thief Bug"],[3973,"Culvert Thief Bug"]],
 normal:[[25424,"Faintly Glowing Crystal","1–3"],[28539,"Subjugation Team's Ring","0–2"],[22150,"Subjugation Team Boots","0–2"]],
 hard:[[25424,"Faintly Glowing Crystal","6–10"],[757,"Rough Elunium","2–8"],[756,"Rough Oridecon","2–8"],[985,"Elunium","1–3"],[984,"Oridecon","1–3"],
   [25429,"Mithril Ore","1–4"],
   [990,"Red Blood","1–3"],[991,"Crystal Blue","1–3"],[992,"Wind of Verdure","1–3"],[993,"Green Live","1–3"],[25458,"Shimmering Opal","0–3"]]},
{name:"Ant Hell",lv:70,npc:"Memorial Association Member",at:"prt_fild06 37 197",
 mobs:[[20076,"Mutant Maya"],[20077,"Mutant Deniro"],[20078,"Mutant Vitata"],[20079,"Mutant Andre"],[20080,"Mutant Piere"]],
 normal:[[25424,"Faintly Glowing Crystal",""],[25475,"Crystal of Blue Light",""],[23649,"Jellopy Fragment Box",""]],
 hard:[[25424,"Faintly Glowing Crystal",""],[757,"Rough Elunium",""],[756,"Rough Oridecon",""],[985,"Elunium",""],[984,"Oridecon",""],
   [25429,"Mithril Ore",""],
   [990,"Red Blood",""],[991,"Crystal Blue",""],[992,"Wind of Verdure",""],[993,"Green Live",""],[25460,"Ruby Soaked in Blood",""]]},
// 24 December 2026. The reward boxes are the Taiwan server's (its official notice for this dungeon, with the items' Global names; no amounts
// given), which the user says Global shares; mobs: the five names the client got with it, the first the boss (no stats in the client)
{name:"Izlude Undersea Dungeon 2F",lv:80,npc:"Memorial Association Member",at:"prt_fild06 37 197",
 mobs:[[20081,"Deep-Sea Coelacanth"],[20085,"Deep-Sea Cornutus"],[20082,"Deep-Sea Marse"],[20083,"Deep-Sea Merman"],[20084,"Deep-Sea Obeaune"]],
 normal:[[25424,"Faintly Glowing Crystal",""],[25476,"Red Magic Crystal",""],[23649,"Jellopy Fragment Box",""]],
 hard:[[25424,"Faintly Glowing Crystal",""],[757,"Rough Elunium",""],[756,"Rough Oridecon",""],[985,"Elunium",""],[984,"Oridecon",""],
   [25429,"Mithril Ore",""],
   [990,"Red Blood",""],[991,"Crystal Blue",""],[992,"Wind of Verdure",""],[993,"Green Live",""],[25459,"Sapphire of the Blue Sea",""]]}];
// Poring Village's reward has one Jello Fragment, which one by weekday (day: 1 Monday … 5 Friday; Saturday and Sunday give a Jellopy
// Fragment Box instead). 5 of a fragment make its Jellostone at the Memory Craftsman's Workshop (prontera 48 227), with a 3-day wait, or at once for 5 Zelstar
// (JELLO_RUSH; the Stone Processor's dialogue).
// JELLO: frag / stone: [item id, name]
const JELLO=[
{day:1,frag:[25465,"Poring Jello Fragment"],stone:[25470,"Crimson Jellostone"]},
{day:2,frag:[25466,"Poporing Jello Fragment"],stone:[25471,"Wind of Verdure Jellostone"]},
{day:3,frag:[25467,"Drops Jello Fragment"],stone:[25472,"Dusk Jellostone"]},
{day:4,frag:[25468,"Deviling Jello Fragment"],stone:[25473,"Chaos Jellostone"]},
{day:5,frag:[25469,"Angeling Jello Fragment"],stone:[25474,"Holy Jellostone"]}];
const JELLO_PER_STONE=5,JELLO_CRAFT_DAYS=3,JELLO_RUSH=[25399,"Zelstar",5],JELLO_BOX=[23649,"Jellopy Fragment Box"],JELLO_NPC=["Memory Craftsman's Workshop","prontera 48,227"];
// Expedition gear (Ant Hell): the Equipment Enhancer (prt_in 118 34) makes it from a Subjugation Team piece, 50 Faintly Glowing Crystal and
// Jellostones. EXPEDITION: id, name, from: [id, name], stones: {Jellostone id: how many}
const EXPEDITION_CRYSTALS=[25424,"Faintly Glowing Crystal",50],EXPEDITION_NPC=["Equipment Enhancer","prt_in 118,34"];
const EXPEDITION=[
{id:15221,name:"Expedition's Armor",from:[15220,"Subjugation Team's Armor"],stones:{25470:2}},
{id:15222,name:"Expedition's Robe",from:[15220,"Subjugation Team's Armor"],stones:{25471:2}},
{id:20868,name:"Expedition Manteau",from:[20867,"Subjugation Team's Shoulder Belt"],stones:{25473:1}},
{id:20869,name:"Expedition Muffler",from:[20867,"Subjugation Team's Shoulder Belt"],stones:{25474:1}},
{id:22151,name:"Expedition Boots",from:[22150,"Subjugation Team Boots"],stones:{25470:1,25473:1}},
{id:22152,name:"Expedition Shoes",from:[22150,"Subjugation Team Boots"],stones:{25471:1,25474:1}},
{id:28540,name:"Expedition Ring",from:[28539,"Subjugation Team's Ring"],stones:{25472:3}},
{id:28541,name:"Expedition Magic Ring",from:[28539,"Subjugation Team's Ring"],stones:{25474:3}}];
// Expeditionary Force gear (base Lv 80, patch of 24 December 2026): the Equipment Enhancer makes it from an Expedition piece, Crystal of Blue
// Light and Jellostones, two ways to go from each piece, in four branches: melee, ranged, magic and healing. Names, ids, the
// crystal and the armor's and garments' stones are the Global client's; the amounts (its dialogue has none: the server fills them in) and the
// shoes' and accessories' stones are the Taiwan server's, from its official notice for the dungeon, which Global shares (the user, 24 December 2026). was: the name reported before the update, which a saved want list can
// still hold (js/state.js). EXPEDITIONARY: id, name, from: [id, name], branch, stones: {Jellostone id: how many}, was
const EXPEDITIONARY_CRYSTALS=[25475,"Crystal of Blue Light",50];
const EXPEDITIONARY=[
{id:15223,name:"Expeditionary Force Chain Mail",from:[15221,"Expedition's Armor"],branch:"melee",stones:{25470:4},was:"Contingent Mail"},
{id:20870,name:"Expeditionary Force Cloak",from:[20868,"Expedition Manteau"],branch:"melee",stones:{25473:4},was:"Contingent Manteau"},
{id:22153,name:"Expeditionary Force Greaves",from:[22151,"Expedition Boots"],branch:"melee",stones:{25470:4},was:"Contingent Greaves"},
{id:28542,name:"Expeditionary Force Ring",from:[28540,"Expedition Ring"],branch:"melee",stones:{25474:6},was:"Contingent Ring"},
{id:15224,name:"Expeditionary Force Cloth Armor",from:[15221,"Expedition's Armor"],branch:"ranged",stones:{25470:2,25473:2},was:"Contingent Cloth"},
{id:20871,name:"Expeditionary Force Scout Cloak",from:[20868,"Expedition Manteau"],branch:"ranged",stones:{25470:2,25473:2},was:"Contingent Cloak"},
{id:22154,name:"Expeditionary Force Boots",from:[22151,"Expedition Boots"],branch:"ranged",stones:{25473:4},was:"Contingent Boots"},
{id:28543,name:"Expeditionary Force Glove",from:[28540,"Expedition Ring"],branch:"ranged",stones:{25474:6},was:"Contingent Glove"},
{id:15225,name:"Expeditionary Force Robe",from:[15222,"Expedition's Robe"],branch:"magic",stones:{25471:4},was:"Contingent Robe"},
{id:20872,name:"Expeditionary Force Muffler",from:[20869,"Expedition Muffler"],branch:"magic",stones:{25471:2,25474:2},was:"Contingent Muffler"},
{id:22155,name:"Expeditionary Force Shoes",from:[22152,"Expedition Shoes"],branch:"magic",stones:{25471:4},was:"Contingent Shoes"},
{id:28544,name:"Expeditionary Force Magic Ring",from:[28541,"Expedition Magic Ring"],branch:"magic",stones:{25474:6},was:"Contingent Magic Ring"},
{id:15226,name:"Expeditionary Force Garb",from:[15222,"Expedition's Robe"],branch:"healing",stones:{25471:2,25474:2},was:"Contingent Dress"},
{id:20873,name:"Expeditionary Force Cape",from:[20869,"Expedition Muffler"],branch:"healing",stones:{25474:4},was:"Contingent Cape"},
{id:22156,name:"Expeditionary Force Magic Shoes",from:[22152,"Expedition Shoes"],branch:"healing",stones:{25474:4},was:"Contingent Sandal"},
{id:28545,name:"Expeditionary Force Necklace",from:[28541,"Expedition Magic Ring"],branch:"healing",stones:{25474:6},was:"Contingent Necklace"}];
// The rung after it, not in the Global client and not announced: Conqueror (base Lv 90), as reported from other Zero servers (rAthena's
// Zero data), so no item ids and no Crimson Crystal id. LATER_RUNGS: rung: {crystals: [id, name, how many], lv, pieces: [{name, from:
// [id, name], branch, stones: {Jellostone id: how many}}]}
const LATER_RUNGS={
conqueror:{name:"Conqueror",lv:90,crystals:[null,"Crimson Crystal",50],pieces:[
 {name:"Conqueror's Mail",from:[15223,"Expeditionary Force Chain Mail"],branch:"melee",stones:{25470:6}},
 {name:"Conqueror's Manteau",from:[20870,"Expeditionary Force Cloak"],branch:"melee",stones:{25473:6}},
 {name:"Conqueror's Greaves",from:[22153,"Expeditionary Force Greaves"],branch:"melee",stones:{25470:6}},
 {name:"Conqueror's Ring",from:[28542,"Expeditionary Force Ring"],branch:"melee",stones:{25474:9}},
 {name:"Conqueror's Cloth",from:[15224,"Expeditionary Force Cloth Armor"],branch:"ranged",stones:{25470:3,25473:3}},
 {name:"Conqueror's Cloak",from:[20871,"Expeditionary Force Scout Cloak"],branch:"ranged",stones:{25470:3,25473:3}},
 {name:"Conqueror's Boots",from:[22154,"Expeditionary Force Boots"],branch:"ranged",stones:{25473:6}},
 {name:"Conqueror's Glove",from:[28543,"Expeditionary Force Glove"],branch:"ranged",stones:{25474:10}},
 {name:"Conqueror's Robe",from:[15225,"Expeditionary Force Robe"],branch:"magic",stones:{25471:6}},
 {name:"Conqueror's Muffler",from:[20872,"Expeditionary Force Muffler"],branch:"magic",stones:{25471:3,25474:3}},
 {name:"Conqueror's Shoes",from:[22155,"Expeditionary Force Shoes"],branch:"magic",stones:{25471:6}},
 {name:"Conqueror's Magic Ring",from:[28544,"Expeditionary Force Magic Ring"],branch:"magic",stones:{25474:10}},
 {name:"Conqueror's Dress",from:[15226,"Expeditionary Force Garb"],branch:"healing",stones:{25471:3,25474:3}},
 {name:"Conqueror's Cape",from:[20873,"Expeditionary Force Cape"],branch:"healing",stones:{25474:6}},
 {name:"Conqueror's Magic Shoes",from:[22156,"Expeditionary Force Magic Shoes"],branch:"healing",stones:{25474:6}},
 {name:"Conqueror's Necklace",from:[28545,"Expeditionary Force Necklace"],branch:"healing",stones:{25474:10}}]}};
// every upgrade the Jellostone tracker can count, with its crystals: an Expedition or Expeditionary Force piece's key is its item id, a later one's its name
const MEM_LADDER=[...EXPEDITION.map(x=>({...x,key:x.id,crystals:EXPEDITION_CRYSTALS})),
  ...EXPEDITIONARY.map(x=>({...x,key:x.id,crystals:EXPEDITIONARY_CRYSTALS})),
  ...Object.values(LATER_RUNGS).flatMap(r=>r.pieces.map(x=>({...x,key:x.name,crystals:r.crystals})))];
// what the hard mode gems and Mithril Ore make: Thor's Flame (alberta_in 18 58, prt_in 64 68, morocc_in 74 35, payon 143 169,
// geffen_in 102 176, aldeba_in 33 50) turns 10 Mithril Ore into a Mithril, and the Mysterious Artisan (morocc_in 76 167) makes each
// Oath ring and earring from 15 of its gem and 10 Mithril, ready in a week, or at once for 10 more Mithril (its dialogue, client patch
// of 12 November 2026, which names it; the amounts are filled in by the server, not in the client). MEM_CRAFTS: id, name, npc [name, map
// x,y], mats [[id, name, how many]]
const MEM_CRAFT_NPC=["Mysterious Artisan","morocc_in 76,167"];
const MEM_CRAFTS=[
{id:25430,name:"Mithril",npc:["Thor's Flame","prt_in 64,68"],mats:[[25429,"Mithril Ore",10]]},
{id:28568,name:"Cursed Emerald Earring",npc:MEM_CRAFT_NPC,mats:[[25457,"Cursed Emerald",15],[25430,"Mithril",10]]},
{id:28569,name:"Shimmering Opal Earrings",npc:MEM_CRAFT_NPC,mats:[[25458,"Shimmering Opal",15],[25430,"Mithril",10]]},
{id:28570,name:"Ring of Blue Oath",npc:MEM_CRAFT_NPC,mats:[[25459,"Sapphire of the Blue Sea",15],[25430,"Mithril",10]]},
{id:28571,name:"Red Oath Ring",npc:MEM_CRAFT_NPC,mats:[[25460,"Ruby Soaked in Blood",15],[25430,"Mithril",10]]}];
// the enchant in card slot 4 of Subjugation Team and Expedition armor, garments and shoes (Enchant Association staff, prt_in 135 35
// for 1st-job essences, prt_in 135 28 for 2nd-job ones; since 24 December 2026 also Expeditionary Force gear, which takes one in card slot 3 too): 100,000 zeny for one random
// line; a reset is 100,000 zeny (about 30% to break the piece) or a Zelstar (their dialogue). Its pool depends on the gear and on
// refine: MEM_ENCHANT[gear][pool] = [[line, %], …]; "essence" rows are the Job Essences, together (see MEM_ESSENCE)
const MEM_STATS=["STR","AGI","VIT","INT","DEX","LUK"];
const memPool=(s1,s2,flee,crit,def,mdef,hp)=>[...MEM_STATS.map(s=>[s+" +1",s1]),...MEM_STATS.map(s=>[s+" +2",s2]),["FLEE +3",flee],["CRIT +1",crit],
  ["DEF +15",def],["MDEF +2",mdef],...hp.map(([v,p])=>["MaxHP +"+v,p])];
const MEM_ENCHANT={
 subjugation:{low:memPool(10.52,0.09,6.03,6.03,5.17,5.17,[[50,6.18],[100,4.31],[200,3.45]]),
   garment:memPool(7.13,0.89,3.48,3.48,3.48,3.48,[[50,10.70],[100,8.91],[200,7.58],[300,6.31],[400,4.46]]),
   shoes:memPool(7.58,3.57,4.90,4.90,4.90,4.90,[[50,4.90],[100,3.50],[200,2.60],[300,1.70],[400,0.80]]),
   armor:[...memPool(6.75,0.81,6.54,6.54,6.54,6.54,[[50,4.88],[100,4.07],[200,3.25],[300,2.44],[400,1.66]]),["essence",12.18]]},
 expedition:{low:memPool(6.00,5.00,5.00,5.00,5.00,5.00,[[50,6.00],[100,5.00],[200,3.00]]),
   garment:memPool(7.13,0.89,3.48,3.48,3.48,3.48,[[50,10.70],[100,8.91],[200,7.58],[300,6.31],[400,4.46]]),
   shoes:memPool(7.58,3.57,4.90,4.90,4.90,4.90,[[50,4.90],[100,3.50],[200,2.60],[300,1.70],[400,0.80]]),
   armor:[...memPool(5.25,4.90,4.28,4.28,4.28,4.28,[[50,5.25],[100,5.25],[200,5.25],[300,3.50],[400,0.805]]),["essence",1.925]]},
 // the Taiwan server's official table: slots 3 and 4 roll the same lines but for +9 armor, whose slot 3 (armor3) has no Job Essence.
 // On Global both slots give essences (players' screenshots, 24 December 2026, the same one twice too), at the same chances, which the page adds to
 // armor3; its other lines stay Taiwan's, a little high for Global as they add up to 100% without the essences
 expeditionary:{low:memPool(6.00,5.00,5.00,5.00,5.00,5.00,[[50,6.00],[100,5.00],[200,3.00]]),
   garment:memPool(7.13,0.89,3.48,3.48,3.48,3.48,[[50,10.70],[100,8.91],[200,7.58],[300,6.31],[400,4.46]]),
   shoes:memPool(7.58,3.57,4.90,4.90,4.90,4.90,[[50,4.90],[100,3.50],[200,2.60],[300,1.70],[400,0.80]]),
   armor3:memPool(5.00,5.00,5.00,5.00,5.00,5.00,[[50,6.00],[100,5.00],[200,4.00],[300,3.00],[400,2.00]]),
   armor:[...memPool(4.95,5.00,5.00,5.00,5.00,5.00,[[50,5.00],[100,5.00],[200,3.00],[300,2.00],[400,1.40]]),["essence",3.9]]}};
// the Vegetable Enhancer's one enchant (card slot 4) on the Poring Village Leek or Carrot you're wearing (Global's Navigation has the
// NPC; the cost and the 70%, the same for an enchant and a reset, from its dialogue; the lines from Global's enchant window, with no chances per line;
// that a failure breaks it is reported from other Zero servers): VEGGIE_ENCHANT: gear [[id, name]], cost (zeny, [[id, name, how many]]),
// success % (a reset costs and succeeds the same), lines
const VEGGIE_ENCHANT={gear:[[19238,"Poring Village Leek"],[19239,"Poring Village Carrot"]],zeny:20000,mats:[[909,"Jellopy",50]],ok:70,
  lines:[...MEM_STATS.map(s=>s+" +1"),"MaxSP +10","MaxSP +25","MaxSP +50","MaxHP +100","MaxHP +200"]};
// the Job Essences on +9 armor (names and effects in data/essences.js), % each by essence level: Subjugation Team armor rolls a 1st
// job's Lv 1; Expedition and Expeditionary Force armor roll a 2nd job's. What the essences here don't add up to in MEM_ENCHANT is the Ninja's, which the client doesn't have
// (hidden on the page while Ninja isn't in the game)
// first: the 1st-job essence levels seen on it: the First Job Officer enchants Lv 70 to 99 gear too, with 1st-job essences (the officer's
// dialogue), at chances nobody has given; whether Lv.2 ones come up isn't known
const MEM_ESSENCE={subjugation:{tier:1,lv:{1:2.03}},expedition:{tier:2,lv:{1:0.05,2:0.025}},expeditionary:{tier:2,lv:{1:0.1,2:0.05},first:[1]}};
// every NPC the tab's memorials, Jellostones, upgrades, crafts and enchants need, for the NPCs card: [name, where ("map x y", or a
// list when there are several), what they do]
const MEM_NPCS=[
["Emily","prt_fild05 145 235","lets you into Poring Village (base Lv 30)"],
["Calm Scientist","gef_fild10 231 203","lets you into Orc's Memory (base Lv 59)"],
["Underground Management Director","prt_fild05 265 208","lets you into Prontera Culvert (base Lv 59)"],
["Memorial Association Member","prt_fild06 37 197","lets you into Ant Hell (base Lv 70) and Izlude Undersea Dungeon 2F (base Lv 80): the party leader opens it, then everyone enters through the Dimensional Transporter beside them"],
["Memory Craftsman's Workshop","prontera 48 227","makes a Jellostone from 5 of its Jello Fragment, after a 3-day wait (one at a time), or at once for 5 Zelstar"],
["Stone Transmuter","prt_in 118 28","turns a Jellostone you have spare into another with a Zelstar (KP shop)"],
["Equipment Enhancer","prt_in 118 34","makes an Expedition piece from a Subjugation Team piece, 50 Faintly Glowing Crystal and Jellostones, and an Expeditionary Force piece from an Expedition piece, Crystal of Blue Light and Jellostones"],
["First Job Officer","prt_in 135 35","enchants Subjugation Team armor, garments and shoes, and Lv 70 to 99 memorial gear like the Second Job Officer, but a +9 armor can get a 1st-job essence"],
["Second Job Officer","prt_in 135 28","enchants Expedition armor, garments and shoes (card slot 4), and Expeditionary Force ones (card slots 3 and 4); a +9 armor can get a 2nd-job essence"],
["Vegetable Enhancer","prt_fild05 174 238","enchants the Poring Village Leek or Carrot you're wearing (one line, card slot 4) for 50 Jellopy and 20,000 zeny, 70% success; a reset costs the same, also 70%"],
["Thor's Flame",["prt_in 64 68","alberta_in 18 58","morocc_in 74 35","payon 143 169","geffen_in 102 176","aldeba_in 33 50"],"turns 10 Mithril Ore into a Mithril"],
["Mysterious Artisan","morocc_in 76 167","makes the Oath rings and the earrings from 15 of their gem and 10 Mithril, in a week or at once for 10 more Mithril"]];
