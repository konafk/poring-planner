// Taming Ring (Special Equipment, Accessory (Right), item 24966): it seals one Cute Pet's bonus, an "<pet> Egg Lv.1 / Lv.2"
// enchant (Lv.1 = the pet's Cordial bonus, Lv.2 its Loyal one). Effects from each egg's item description on
// the community database (/api/items/<id>, ids 313582-313653).
// TAMING_EGGS: id, name, b: bonus lines [type, target kind, target, value] as build.js applies them ("Physical Damage to All Grades
// of Enemies" is physical damage +%, Poison Resistance resists the Poison element), off: effects the model doesn't count.
const TAMING_EGGS=[
{id:313582,name:"Poring Egg Lv.1",b:[["luk",null,null,2],["crit",null,null,1]]},
{id:313583,name:"Poring Egg Lv.2",b:[["luk",null,null,3],["crit",null,null,1]]},
{id:313584,name:"Drops Egg Lv.1",b:[["hit",null,null,3],["atk",null,null,3]]},
{id:313585,name:"Drops Egg Lv.2",b:[["hit",null,null,5],["atk",null,null,5]]},
{id:313586,name:"Poporing Egg Lv.1",b:[["luk",null,null,2],["damage_taken_percent","element","poison",-10]]},
{id:313587,name:"Poporing Egg Lv.2",b:[["luk",null,null,3],["damage_taken_percent","element","poison",-15]]},
{id:313588,name:"Lunatic Egg Lv.1",b:[["crit",null,null,2],["atk",null,null,2]]},
{id:313589,name:"Lunatic Egg Lv.2",b:[["crit",null,null,3],["atk",null,null,3]]},
{id:313590,name:"Picky Egg Lv.1",b:[["str",null,null,1],["atk",null,null,5]]},
{id:313591,name:"Picky Egg Lv.2",b:[["str",null,null,2],["atk",null,null,8]]},
{id:313592,name:"Chonchon Egg Lv.1",b:[["agi",null,null,1],["flee",null,null,2]]},
{id:313593,name:"Chonchon Egg Lv.2",b:[["agi",null,null,2],["flee",null,null,3]]},
{id:313594,name:"Steel Chonchon Egg Lv.1",b:[["flee",null,null,6]]},
{id:313595,name:"Steel Chonchon Egg Lv.2",b:[["flee",null,null,9]]},
{id:313596,name:"Hunter Fly Egg Lv.1",b:[],off:"Perfect Dodge +2"},
{id:313597,name:"Hunter Fly Egg Lv.2",b:[["hit",null,null,1]],off:"Perfect Dodge +2"},
{id:313598,name:"Savage Babe Egg Lv.1",b:[["vit",null,null,1],["hp",null,null,50]]},
{id:313599,name:"Savage Babe Egg Lv.2",b:[["vit",null,null,2],["hp",null,null,75]]},
{id:313600,name:"Baby Desert Wolf Egg Lv.1",b:[["int",null,null,1],["sp",null,null,50]]},
{id:313601,name:"Baby Desert Wolf Egg Lv.2",b:[["int",null,null,2],["sp",null,null,75]]},
{id:313602,name:"Rocker Egg Lv.1",b:[["hp_recovery_percent",null,null,5],["hp",null,null,25]]},
{id:313603,name:"Rocker Egg Lv.2",b:[["hp_recovery_percent",null,null,8],["hp",null,null,38]]},
{id:313604,name:"Spore Egg Lv.1",b:[["hit",null,null,5]]},
{id:313605,name:"Spore Egg Lv.2",b:[["hit",null,null,8]]},
{id:313606,name:"Poison Spore Egg Lv.1",b:[["str",null,null,1],["int",null,null,1]]},
{id:313607,name:"Poison Spore Egg Lv.2",b:[["str",null,null,2],["int",null,null,2]]},
{id:313608,name:"Peco Peco Egg Lv.1",b:[["hp",null,null,150]]},
{id:313609,name:"Peco Peco Egg Lv.2",b:[["hp",null,null,200]]},
{id:313610,name:"Smokie Egg Lv.1",b:[["agi",null,null,1]],off:"Perfect Dodge +1"},
{id:313611,name:"Smokie Egg Lv.2",b:[["agi",null,null,2]],off:"Perfect Dodge +1"},
{id:313612,name:"Yoyo Egg Lv.1",b:[["crit",null,null,3]]},
{id:313613,name:"Yoyo Egg Lv.2",b:[["crit",null,null,5]]},
{id:313614,name:"Orc Warrior Egg Lv.1",b:[["atk",null,null,10]]},
{id:313615,name:"Orc Warrior Egg Lv.2",b:[["atk",null,null,15]]},
{id:313616,name:"Munak Egg Lv.1",b:[["int",null,null,1],["def",null,null,1]]},
{id:313617,name:"Munak Egg Lv.2",b:[["int",null,null,2],["def",null,null,2]]},
{id:313618,name:"Dokebi Egg Lv.1",b:[["matk_percent",null,null,1]]},
{id:313619,name:"Dokebi Egg Lv.2",b:[["matk_percent",null,null,2]]},
{id:313620,name:"Sohee Egg Lv.1",b:[["str",null,null,1],["dex",null,null,1]]},
{id:313621,name:"Sohee Egg Lv.2",b:[["str",null,null,2],["dex",null,null,2]]},
{id:313622,name:"Isis Egg Lv.1",b:[["damage_percent",null,null,1]]},
{id:313623,name:"Isis Egg Lv.2",b:[["damage_percent",null,null,2]]},
{id:313624,name:"Ground Petite Egg Lv.1",b:[["attack_delay_percent",null,null,-1]]},
{id:313625,name:"Ground Petite Egg Lv.2",b:[["attack_delay_percent",null,null,-1],["agi",null,null,1]]},
{id:313626,name:"Deviruchi Egg Lv.1",b:[["damage_percent",null,null,1],["matk_percent",null,null,1]]},
{id:313627,name:"Deviruchi Egg Lv.2",b:[["damage_percent",null,null,1],["matk_percent",null,null,1],["hp_percent",null,null,1],["sp_percent",null,null,1]]},
{id:313628,name:"Baphomet Jr. Egg Lv.1",b:[["def",null,null,1],["mdef",null,null,1]],off:"Stun Resistance +1%"},
{id:313629,name:"Baphomet Jr. Egg Lv.2",b:[["def",null,null,2],["mdef",null,null,2]],off:"Stun Resistance +2%"},
{id:313630,name:"Bongun Egg Lv.1",b:[["vit",null,null,1]],off:"Stun Resistance +1%"},
{id:313631,name:"Bongun Egg Lv.2",b:[["vit",null,null,2]],off:"Stun Resistance +2%"},
{id:313652,name:"Little Poring Egg Lv.1",b:[["hp_recovery_percent",null,null,50]]},
{id:313653,name:"Little Poring Egg Lv.2",b:[["hp_recovery_percent",null,null,75]]}];
// TAMING_PETS: how to catch each pet, by its name as in TAMING_EGGS: [its Taming Item (use it on the monster for a chance to catch it
// as an egg), the monster]. Each taming item's in-game text names the monster ("Old broom ... Monster Dokebi loves it", data/itemtext.js),
// three by other names: Well-Dried Bone's "Desert Wolf cub" (Baby Desert Wolf, the monster Desert Wolf B), Shining Stone's "Green
// Petite" (Ground Petite, the monster Petite (Earth)) and Little Unripe Apple's "Picky Poring" (Little Poring). iRO Wiki's Cute Pet
// System page has the same pairs
const TAMING_PETS={
  "Poring":[619,1002],"Drops":[620,1113],"Poporing":[621,1031],"Lunatic":[622,1063],"Picky":[623,1049],"Chonchon":[624,1011],
  "Steel Chonchon":[625,1042],"Hunter Fly":[626,1035],"Savage Babe":[627,1167],"Baby Desert Wolf":[628,1107],"Rocker":[629,1052],
  "Spore":[630,1014],"Poison Spore":[631,1077],"Peco Peco":[632,1019],"Smokie":[633,1056],"Yoyo":[634,1057],
  "Orc Warrior":[635,1023],"Munak":[636,1026],"Dokebi":[637,1110],"Sohee":[638,1170],"Isis":[639,1029],"Ground Petite":[640,1155],
  "Deviruchi":[641,1109],"Baphomet Jr.":[642,1101],"Bongun":[659,1188],"Little Poring":[12846,2398]};
// Shadow Equipment, Shield (Special Equipment tab): the event Guild shields, each with EXP +5% (deleted when the event ends).
// Their bonuses are in data/equipment.js, which gives them no slot
const SHADOW_SHIELDS=[1270260,1270291,1270292,1270293,1270294];
// Event Equipment (Special Equipment tab, the weapon's place): the client's only "Event Equipment" item, a White Festa 2026 quest
// reward deleted when the event ends (7 January 2027). b: bonus lines as build.js applies them, txt: its effect as the client words it
const EVENT_EQUIP=[{id:1270114,name:"Winter Snowflake",b:[["damage_percent",null,null,10],["magic_damage_percent",null,null,10],["exp_percent",null,null,10]],
  txt:"Physical and magic damage against all monsters +10%, EXP from monsters +10%. Deleted when White Festa ends"}];
