// Refining at a Blacksmith, +1 to +20 (Ragnarok Zero Global's official game guide, roz.mygnjoy.com/en/intro/guide/20, as rozerodb.com and
// roz.prontera.info copy it; they agree on every rate). REFINE_RATES[gear][ore]: the success % of the try that takes it to +1 … +20.
// n: the normal ore (to +20). e: the Enriched ore (the guide calls it Concentrated) with the guide's "Special" rates, to +10 only: the
// client's text says it "cannot refine beyond +10", and the guide's "Special" rates above +10 are the normal ones. The HD ores (h) have the
// "Special" rate too: the game's Refine window shows 20% for HD Elunium on +9 armor (normal 9%), and on +7 armor 20% for Elunium, 40% for
// Enriched Elunium and 40% for HD Elunium, and on a +9 Lv 3 weapon 19% for Oridecon, 30% for Enriched Oridecon and 30% for HD Oridecon,
// with the fees below and 4 Blacksmith Blessings (a player's screenshots, 16 December 2026). Above +10 that's the normal rate, so HD Carnium and HD Bradium have Carnium's and Bradium's.
const REFINE_RATES={
  armor:     {n:[90,90,90,80,60,40,40,20,20, 9, 8, 8, 8, 8, 7, 7, 7, 7, 5, 5],e:[100,100,100,100,90,70,70,40,40,20]},
  weapon_lv1:{n:[90,90,90,90,90,90,80,60,40,19,18,18,18,18,18,17,17,17,15,15],e:[100,100,100,100,100,100,100,90,70,30]},
  weapon_lv2:{n:[90,90,90,90,90,80,60,40,20,19,18,18,18,18,18,17,17,17,15,15],e:[100,100,100,100,100,100,90,70,40,30]},
  weapon_lv3:{n:[90,90,90,90,80,60,50,20,20,19,15,15,15,15,11,11,11,11, 9, 9],e:[100,100,100,100,100,90,80,40,40,30]},
  weapon_lv4:{n:[90,90,90,80,60,40,40,20,20, 9, 8, 8, 8, 8, 7, 7, 7, 7, 5, 5],e:[100,100,100,100,90,70,70,40,40,20]}};
// The ores for the tries to +1 … +10, per gear: [item id, name, the Blacksmith's fee
// a try (null: not known), NPC price or null]. A failed try with the normal or Enriched ore destroys the gear, its cards and the ore. The HD
// ore works from +7 (the tries to +8, +9 and +10) on armor and level 3–4 weapons, and a failure takes 1 off the refine instead (the
// client's item text: "failure will not destroy the Weapon, and the current refine level becomes -1. This ore cannot refine beyond +10")
const REFINE_ORE={
  armor:     {n:[985,"Elunium",10000,null],e:[7619,"Enriched Elunium",10000,null],h:[1001206,"HD Elunium",20000,null]},
  weapon_lv1:{n:[1010,"Phracon",1000,200],e:[7620,"Enriched Oridecon",10000,null]},
  weapon_lv2:{n:[1011,"Emveretarcon",2000,1000],e:[7620,"Enriched Oridecon",10000,null]},
  weapon_lv3:{n:[984,"Oridecon",10000,null],e:[7620,"Enriched Oridecon",10000,null],h:[1001205,"HD Oridecon",20000,null]},
  weapon_lv4:{n:[984,"Oridecon",10000,null],e:[7620,"Enriched Oridecon",10000,null],h:[1001205,"HD Oridecon",20000,null]}};
const REFINE_HD_FROM=7;
// The tries to +11 … +20 (from REFINE_HI_FROM up), from the client's item text: Carnium "can refine Lv. 1 armor with a refine level of +10
// or higher", Bradium "Lv. 1~4 weapons with a refine level of +10 or higher", and for both "If refining fails, the equipment's refine level
// may decrease by 3 or the equipment may break" (how often each isn't said). HD Carnium (1001209) and HD Bradium (1001210), sold in boxes of 10: "When refining
// armor [Weapon] at +10 or higher, failure will not destroy" it, "the refine level decreases by 1". The guide lists none of these ores and
// no fee above +10, so the fees are null.
const REFINE_HI_FROM=10,REFINE_HI_DROP=3;
// future content: plain Carnium and Bradium drop in the Lv 90 and 100 memorial dungeons on Taiwan's Ragnarok Zero, not out on Global
// yet: the calculator leaves them out unless Future content is on (Settings), so above +10 it's HD Carnium and HD Bradium
const REFINE_FUTURE=new Set([6223,6224]);
const REFINE_ORE_HI={armor:{n:[6223,"Carnium",null,null],h:[1001209,"HD Carnium",null,null]}};
for(const k of ["weapon_lv1","weapon_lv2","weapon_lv3","weapon_lv4"])REFINE_ORE_HI[k]={n:[6224,"Bradium",null,null],h:[1001210,"HD Bradium",null,null]};
// Blacksmith Blessing (client item text): "Negates refinement level decrease or equipment destruction once upon failure, and disappears after
// granting its blessing regardless of success or failure", for the tries to +8 … +14 ("Applies only up to refinement attempt +14"), this
// many a try, by the refine the try takes it to
const REFINE_BLESS=[6635,"Blacksmith Blessing",0,null],REFINE_BLESS_N={8:1,9:2,10:4,11:7,12:11,13:16,14:22};
// The KP shop's price for one, by item id: Enriched Elunium and Enriched Oridecon Box (10) 3,500 KP, HD Elunium, HD Oridecon, HD Bradium
// and HD Carnium 10ea Box 5,000 KP, Zelstar 4ea Box 700 KP and 40ea Box 7,000 KP (a player's screenshots of the shop, 16 December 2026).
// A Blacksmith Blessing is Yakt's exchange (the client's NPC recipes): 30 Blacksmith Blessing Powder and 10 Zelstar
const REFINE_KP={7619:350,7620:350,1001206:500,1001205:500,1001210:500,1001209:500,25399:175};
// where each ore comes from, the official guide's words: Elunium and Oridecon drop from monsters (the Enriched and HD ores show only the
// KP shop, REFINE_KP; an NPC's price is REFINE_ORE's last field)
const REFINE_SRC={985:"Monster drop",984:"Monster drop"};
// the official guide's "Special Weapon Refinement Effects": above a weapon level's safe refine each refine adds a random extra ATK and
// MATK of 1 up to a maximum that grows by the same step every refine: [first refine with an extra, step] (Lv 1: +8 up to 3, +9 up to 6 …)
const REFINE_OVER={weapon_lv1:[8,3],weapon_lv2:[7,5],weapon_lv3:[6,8],weapon_lv4:[5,14]};
