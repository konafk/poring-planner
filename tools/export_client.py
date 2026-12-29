"""Lay the game client's own item and monster data over the community database's: writes data/client.js and img/*-client.png from your
installed Ragnarok Zero client (official Global client, read-only), for the page to put on top of the database's data as it loads.

    python tools/export_client.py                                  # client in C:\\Gravity\\RagnarokZero
    python tools/export_client.py --client "D:\\Games\\RagnarokZero"

The database exports (equipment.js, cards.js, iteminfo.js, clientitems.js, icons.js) are refreshed every week from the internet, where
the client isn't, so what the client says goes in a file of its own that only this script writes. Wherever the client has it, it wins:
- text: every piece of gear's and card's in-game description (System\\iteminfo_enUS.lub), without the Type / DEF / Weight ... block,
  the rules and spacers, lines joined with spaces like the database's. The database's copies often stop before the refine lines.
- fix: where the client's name (unless another item already has it), card slots (System\\itemInfo_data.lub slotCount), required level, DEF, ATK, MATK, weapon level or weight
  differ from the database's, and a card's affix / affixPos (the name it gives the gear it's in, affixes()) where it differs from data/cards.js's.
- lines: bonus lines an item's client text has that its database lines don't (missing(): flat stat lines, mostly), added to it.
- cards: cards the database doesn't have yet (the Gatchaman event cards), as data/cards.js rows (card_row()).
- gear: gear the database doesn't have yet, built from the client: slot from its Type / Position ("Helm" is headgear), the numbers
  from its stat block, card slots, and bonus lines read from its simple sentences (stat lists, "For every N refine levels", "At +N
  refine", "for each refine level above +N"); a sentence it can't read stays in the text only and is printed. Weapons take their
  weapon type from Type (WEAPON_TYPE) and their base MATK from EquipmentProperties.lub, and the jobs from "Equippable by" (JOBS:
  "Swordsman Class" is the swordsman's family). Gear with no slot or weapon type the planner has (Huuma Shuriken, the guns, shadow
  gear, gear with no text) or no class it has is left for the database, and printed.
- items: items in the client that no data file has (new event items and cards, packages, costumes), with a category and their text in
  data/itemtext.js's form (tools/export_itemtext.py's clean).
- mobs: monsters the database doesn't have yet that were asked for (CLIENT_MOBS: the Clock Tower basement bosses, the Boulder Dwarf
  Swordmaster), from the client's
  spawn table (data.grf's navi_mob.lub): name, level, element, size, race and where they spawn; a boss the client doesn't mark (it spawns them as type 300 like any
  monster) is tagged by hand (CLIENT_BOSSES). The client has no HP, EXP or drops,
  so those stay unknown and the farm tables leave them out. The other monsters it has and the database doesn't (plants, Knight
  Porings, the Solid / Furious / ... champions, event monsters) stay out, as before.
- mobLv: every monster the client spawns, [name, level]: the monster list takes the client's level, and the drop lists name each
  monster as the monster list does (or as the client does, for one the list doesn't have) with its level.
- mobVar: monsters that are a version of another, {id: ["Enhanced" | "Boss", base id]}: a C<number>_ sprite (C1_ Swift, C2_ Solid,
  C3_ Ringleader, C4_ Furious, C5_ Elusive) is an enhanced version of the monster with that sprite name without the prefix, and the
  bosses are MOB_BOSSES, kept by hand because the client doesn't link them. Tags only: the base's HP, EXP and drops aren't copied.
- boxes: what's in the boxes the client lists: {box id: ["all" | "pick", [[item id, count, refine, hours]]]}, from data.grf's
  packageitem.lub (the probability lists; "all" says only that these can come from it) and SelectPackageItem_Data.lub ("pick": choose one).
- upgrades: the items that add random options (affixes) to gear, and the gear each works on: {item id: [gear ids]}, from data.grf's
  LapineUpgradeBox_data.lua (Clock Tower Gear, Nordfeld Helm Scroll...). Which affixes they roll is the server's: data/affixitems.js
  keeps what players report.
- recipes: the headgear NPCs craft (npc_recipes(): Februs's from the dialogue, the Hat Maker's from the quest log; hat_quests(): the
  Tip Box's helmet assembly guides and the quest log), as data/recipes.js's NPC rows in a Headgear category, for the Recipes tab,
  each item's details and its Where to get.
- drops: drops seen in game that neither the client nor the database lists (DROPS, kept by hand), rate unknown. They go on the monster's
  drop list and the item's Where to get it, and a row the database has for the same item and monster wins, so a published rate shows.
- art: the client's pictures, as sheets like tools/export_icons.py's (img/<kind>-client.png): card pictures (data.grf's
  data\\num2cardillustnametable.txt gives each card id its picture's name, data\\texture\\유저인터페이스\\cardbmp\\<name>.bmp,
  300 x 400, shrunk), and gear and item icons (System\\itemInfo_data.lub gives each item its identifiedResourceName,
  data\\texture\\유저인터페이스\\item\\<name>.bmp, 24 x 24, magenta see-through), and monster pictures (each spawned monster's
  standing sprite, data\\sprite\\몬스터\\<sprite>.spr / .act, or data\\sprite\\npc\\ for a few, with the sprite name from the client's
  npcidentity.lub / jobname.lub, else navi_mob.lub, drawn as tools/export_sprites.py draws a body and fitted to MOB_W x MOB_H: the
  planner's monsters and every other one in a drop list or spawned; one whose sprite another has takes that one's picture, mobPic),
  each NPC look the NPC lists use (data/navi.js NAVI_NPCS's look, the sprite's job id, named as a monster's is, from data\\sprite\\npc\\,
  drawn the same way), and every skill's icon (skill_icon_names(): the database's sheet lacks Skilled Special Singer, data\\texture\\유저인터페이스\\item\\
  skid_cg_specialsinger.bmp). Anything the client has no picture for keeps the database's.

    python tools/export_client.py --client tools/cache/patchclient --keep-art   # the weekly Refresh data workflow

--keep-art is for a client with only some of the pictures (tools/patch_client.py's, made from the patches): each picture already in a
sheet stays as it is, read back from img/<kind>-client.png, and the client's pictures are added only for what the sheets don't have
yet. A sheet with the same pictures as before isn't rewritten.
"""
import json, os, re, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import export_minimaps, pixels  # noqa: E402
from export_spawns import DATA, lua_data  # noqa: E402
from export_icons import (ROOT, CARD_W, CARD_H, CARD_COLS, GEAR_W, GEAR_H, GEAR_COLS, ITEM_COLS, MOB_W, MOB_H, MOB_COLS,  # noqa: E402
                          SKILL_W, SKILL_H, SKILL_COLS, ids, keys, pairs, shrink, sheet_job, fit)
from export_itemtext import clean  # noqa: E402
from lua_tables import load as load_lua  # noqa: E402
from check_client import EQUIP_PROPS, MOB_BOSSES, in_text, zero_name  # noqa: E402

STAT = r"Type|Position|Weight|DEF|MDEF|ATK|MATK|Required Level|Equippable [Bb]y|Weapon Level|Element|Equipped on|Property|Range|Usable by"
STAT_RE = re.compile(rf"({STAT})\s*:\s*(.*?)(?=\s+(?:{STAT})\s*:|$)")
STAT_LINE = re.compile(rf"^(?:{STAT})\s*:")
SLOT = {"Garment": ["garment"], "Armor": ["armor"], "Shoes": ["footgear"], "Footgear": ["footgear"], "Shield": ["shield"],
        "Accessory": ["accessory_1", "accessory_2"]}
HEAD = {"Upper": "head_upper", "Middle": "head_middle", "Lower": "head_lower"}
# the client's weapon Type -> data/equipment.js's type (Huuma Shuriken and the guns have none: no class here uses them yet)
WEAPON_TYPE = {"Dagger": "dagger", "Sword": "sword_1h", "One-Handed Sword": "sword_1h", "Two-Handed Sword": "sword_2h",
               "One-Handed Axe": "axe_1h", "Axe": "axe_1h", "Two-Handed Axe": "axe_2h", "One-Handed Spear": "spear_1h", "Spear": "spear_1h",
               "Two-Handed Spear": "spear_2h", "One-Handed Staff": "staff_1h", "Staff": "staff_1h", "Two-Handed Staff": "staff_2h",
               "Mace": "mace", "Book": "book", "Knuckle": "knuckle", "Musical Instrument": "instrument", "Whip": "whip", "Katar": "katar",
               "Bow": "bow"}
# the classes "Equippable by" names ("Swordsman Class") -> data/equipment.js's job keys; a 1st job's key covers its 2nd jobs
JOBS = {c: c.lower().replace(" ", "-") for c in ["Novice", "Swordsman", "Mage", "Archer", "Acolyte", "Merchant", "Thief", "Knight",
                                                  "Crusader", "Wizard", "Sage", "Hunter", "Bard", "Dancer", "Priest", "Monk", "Blacksmith",
                                                  "Alchemist", "Assassin", "Rogue", "Ninja", "Taekwon", "Soul Linker"]}
# the names the client's bonus sentences use -> the bonus types data/equipment.js uses
STATS = {"MHP": "hp", "MaxHP": "hp", "MSP": "sp", "MaxSP": "sp", "ATK": "atk", "MATK": "matk", "M.ATK": "matk", "HIT": "hit", "FLEE": "flee",
         "CRIT": "crit", "DEF": "def", "MDEF": "mdef", "STR": "str", "AGI": "agi", "VIT": "vit", "INT": "int", "DEX": "dex", "LUK": "luk"}
PCT = {"variable casting time": "cast_time_variable_percent", "after attack delay": "attack_delay_percent"}
CLIENT_MOBS = {20175, 20176, 20177, 20178, 20179, 25336}  # Extra Joker, Erzsebet, Jeniffer, Orc General, Sieglouse, Boulder Dwarf Swordmaster
CLIENT_BOSSES = {25336}  # of those, the ones tagged as a boss (mini boss): the Swordmaster, a boss as the user told it
# Tip Box helmet assembly guides for hats no source says Global offers yet: Headset, Oxygen Mask, Model Training Hat, Apple of Archer,
# the ribbon dyeing, Frog Hat, Smokie Leaf, Blue Fish
HATS_LATER = {5001, 5004, 5073, 2285, 2250, 5447, 5064, 5065}
# hats with a crafting quest but no Tip Box guide: their materials, from the NPC's lines (the quest log only names them, as "Cake Slice")
HATS_LOG_ONLY = {5026: [[539, 20], [982, 1], [949, 30]], 5024: [[539, 20], [530, 5], [538, 15], [529, 10], [999, 10]], 5028: [[2279, 1], [7035, 1]]}
# NPC exchanges whose cost the client doesn't have (its dialogue only names the NPC): item id -> (NPC, where, what it takes, its menu,
# Recipes tab category). The Quartermaster <Helm Exchange> stands where the client's navi_npc.lub has it (nrd_in 125,305, sprite
# nrd_helmet); its shop as seen in game (the user's screenshots, 5 November 2026): Nordfeld Onyx Helm for 100 Gleaming Pebble, 100
# Nordium Fragment and 100 Boulder Dwarf Token, Nordfeld Platinum Helm for 300 Advanced Boulder Dwarf Token, Nordfeld Helm Scroll for
# 10 Advanced Boulder Dwarf Token
QM = ("Quartermaster", "nrd_in 125,305")
EXCHANGES = {401509: (*QM, [[1002995, 100], [1002996, 100], [1002997, 100]], "Helm Exchange", "Headgear"),
             401510: (*QM, [[1002998, 300]], "Helm Exchange", "Headgear"),
             107871: (*QM, [[1002998, 10]], "Helm Exchange", "Misc")}
# Jade (Payon 173,238, where the Payon Guide points) swaps 2 Gemstones of one color for 1 of the next, up to 100 at a time, no fee.
# Jade's lines say so ("If you don't have 2 Blue Gemstone, I can't give you a Red Gemstone!"), but as plain text, so they're written here
JADE = ("Jade", "payon 173,238")
EXCHANGES.update({716: (*JADE, [[717, 2]], "Gemstone Exchange", "Misc"),
                  715: (*JADE, [[716, 2]], "Gemstone Exchange", "Misc"),
                  717: (*JADE, [[715, 2]], "Gemstone Exchange", "Misc")})
# the most an NPC swaps in one trade, by NPC: Jade's "Tell me an amount of 100 or less"
EXCHANGE_MAX = {"Jade": 100}
# Puchuchartan, the Utan shaman (Shaman's House, umbala 219,188, where the Umbala Guide points), fuses monster loot into elemental
# ores once chief Karkatan allows it (for a Mr. Smile): 15 Horn, 20 Snail's Shell, 20 Scorpion Tail, 25 Rainbow Shell, from the shaman's lines
# ("You need 20 Scorpion Tail from Scorpion"). The ritual can fail and the lines don't say how many ores it gives: written as one
SHAMAN = ("Puchuchartan", "umbala 219,188")
EXCHANGES.update({993: (*SHAMAN, [[947, 15]], "Elemental Fusion", "Misc"),
                  991: (*SHAMAN, [[946, 20]], "Elemental Fusion", "Misc"),
                  990: (*SHAMAN, [[904, 20]], "Elemental Fusion", "Misc"),
                  992: (*SHAMAN, [[1013, 25]], "Elemental Fusion", "Misc")})
# 5 Rough Oridecon into 1 Oridecon, 5 Rough Elunium into 1 Elunium: Christopher Gillenlow's lines ("you can't make Oridecon unless you
# have 5 Rough Oridecon"). Gillenlow isn't in the client's navigation, but stands in Prontera's Blacksmith Shop (the user, 6 November 2026),
# whose door the Prontera Guide marks at prontera 179,184. Two Blacksmiths in navi_npc.lub have the same "Process refining stones"
# menu: Tadde in Izlude ("I process Rough Elunium and Rough Oridecon") and Kantstaff in the Prontera market
TADDE, KANT, GILL = ("Tadde", "izlude 145,122"), ("Kantstaff", "prt_mk 153,162"), ("Christopher Gillenlow", "prontera 179,184")
EXCHANGES.update({984: (*TADDE, [[756, 5]], "Process refining stones", "Forging"),
                  985: (*TADDE, [[757, 5]], "Process refining stones", "Forging")})
# Yakt, the Raid Manager (navi_npc.lub: moc_para01 22,35, the Eden Group's headquarters), trades Blacksmith Blessing Powder ("I'll
# exchange Blacksmith Blessing Powder", "You can exchange 30 Blacksmith Blessing Powder for a Reward Box") with a choice of "Exchange
# with Goblin Coin Shard" or "Exchange with Zelstar". The Zelstar shop as seen in game (the user's screenshot, 7 November 2026): 1
# Blacksmith Blessing for 30 Blacksmith Blessing Powder and 10 Zelstar, no zeny. The Goblin Coin Shard cost isn't known yet: left out
YAKT = ("Yakt", "moc_para01 22,35")
EXCHANGES.update({6635: (*YAKT, [[1002357, 30], [25399, 10]], "Exchange with Zelstar", "Misc")})
# Brewer Burkel (nordfeld 205,142) brews one Nordfeld Beer a day for the quest log's "Nordfeld: Special Beer!" (quest 1000213: 5 Red Herb,
# 5 Apple, 2 Gleaming Pebble, 2 Nordium Fragment; "please come back tomorrow"). After it Brewer Telsa sells more (data/shops.js)
BURKEL = ("Brewer Burkel", "nordfeld 205,142")
EXCHANGES.update({107452: (*BURKEL, [[507, 5], [512, 5], [1002995, 2], [1002996, 2]], "Nordfeld: Special Beer! daily quest", "Misc")})
# The Wrapping Attendant's "Gemstone Pouch Exchange" (since 24 December 2026): a pouch of 500 for 500 of that gemstone, no zeny. The shop as
# seen in game (the user's screenshot, 24 December 2026). One stands by the item shop of any major town: written with Payon's, where navi_npc.lub has it (Morocc's is at 143,101)
WRAP = ("Wrapping Attendant", "payon 163,96")
EXCHANGES.update({100192: (*WRAP, [[717, 500]], "Gemstone Pouch Exchange", "Misc"),
                  100193: (*WRAP, [[715, 500]], "Gemstone Pouch Exchange", "Misc"),
                  100194: (*WRAP, [[716, 500]], "Gemstone Pouch Exchange", "Misc")})
# The Alchemist's "Potion Box Exchange" (since 24 December 2026): a box of 20 for 20 of that potion and a fee, the same for event potions
# ("They're potions from an event!"), which make [Event] boxes. The two shops as seen in game (the user's screenshots, 24 December 2026).
# In Prontera (prt_in), Geffen (geffen_in 63,172) and Comodo (cmd_in01 72,182): written with Prontera's
ALCH, EXCHANGE_FEE = ("Alchemist", "prt_in 129,67"), {}
for box, event_box, potion, event_potion, fee in [(108772, 107721, 501, 11570, 550), (108773, 107722, 502, 11569, 750),
                                                  (108774, 107723, 503, 11566, 1400), (108775, 107724, 504, 11565, 6500),
                                                  (108776, 108777, 505, 11572, 6500)]:
    EXCHANGES.update({box: (*ALCH, [[potion, 20]], "Potion Box Exchange", "Misc"),
                      event_box: (*ALCH, [[event_potion, 20]], "Potion Box Exchange", "Misc")})
    EXCHANGE_FEE.update({box: fee, event_box: fee})
# a second NPC for an item EXCHANGES already has: [(item id, (NPC, where, what it takes, its menu, category))]
EXCHANGES_ALSO = [(984, (*KANT, [[756, 5]], "Process refining stones", "Forging")),
                  (985, (*KANT, [[757, 5]], "Process refining stones", "Forging")),
                  (984, (*GILL, [[756, 5]], "Make Oridecon", "Forging")),
                  (985, (*GILL, [[757, 5]], "Make Elunium", "Forging"))]
# item id -> monsters, rate unknown. Seen in game: General's Cape from Orc General, Hunter's Cape from Brilight, Rotating Gear from Clock.
# The Clock Tower hat materials from the basement field bosses, as the user asked (5 November 2026; reported, not confirmed in game):
# Shining Round Shell from Sieglouse, Orc General Token from Orc General, Fancy Coral Reef from Jeniffer, Cute Broom from Erzsebet,
# Jokers Wild from Extra Joker. And the Clock Tower costumes from the tower's monsters (reported the same way): Alarm Mask from Alarm,
# Golden Brain Hat from Bathory, Orc Helm from High Orc, Owlduke Silk Hat from Owl Duke, Rideword from Rideword, Rotating Gears from
# Clock, Soda in Mouth from Penomena. Nordium Fragment from Nordium Golem: the client's own dialogue says so (Blacksmith Erisa: "Please
# obtain Nordium Fragments from Nordium Golems"), and the user too (5 November 2026)
DROPS = {480999: [20178], 481000: [1211], 481001: [1269], 25509: [20179], 25508: [20178], 25507: [20177], 25506: [20176], 25505: [20175],
         19791: [1193], 20063: [1102], 19901: [1213], 20037: [1320], 20216: [1195], 20990: [1269], 31261: [1216],
         1002996: [25324]}
# Nordfeld Cave Level 2's gear, as the user told it (5 November 2026): monster -> (the gear it drops, how many random affixes it comes
# with). Siege Trooper: Hill Patrol Boots, Nordfeld Soldier's Armor; Squad Leader: Nordfeld Mantle, Archeologist's Shoes; Captain:
# Nordium Plate, Guard's Boots; each with 3 affixes. The Boulder Dwarf Swordmaster (a boss, in the client's spawns only) drops all six
# with 4 affixes
NRD_GEAR = {25327: ([470466, 450588], 3), 25328: ([450587, 470465], 3), 25329: ([450586, 470464], 3),
            25336: ([470466, 450588, 450587, 470465, 450586, 470464], 4)}
DROP_AFFIXES = {}  # item id -> {monster id: affixes it drops with}
for _m, (_ids, _n) in NRD_GEAR.items():
    for _i in _ids:
        DROPS.setdefault(_i, []).append(_m)
        DROP_AFFIXES.setdefault(_i, {})[_m] = _n
DROP_KIND = {25336: "mini"}  # monsters the drop lists tag (mini boss), for those the monster list doesn't have
# drops the community database lists that Global doesn't have, taken out as the page loads: item id -> monsters. Archeologist's Shoes
# from the Siege Trooper (the user, 5 November 2026: it drops Hill Patrol Boots and Nordfeld Soldier's Armor; the shoes come from the
# Squad Leader and the Swordmaster)
NO_DROPS = {470465: [25327]}
# navi_mob.lub's element numbers -> data/elem.js's names; sizes S M L; races in data/sizes.js's RACES order
# gear whose lines bonus() can't read right, by hand from the client's text: the Expeditionary Force gear (24 December 2026, patch 462). Its
# "At +5 refine or higher:" is a line of its own, and the armour's text ends with its set's lines, which are in GEAR_SETS, not the armour's
def _own(*b, r5=()):
    line = lambda x: [x[0], *(x[2:] or (None, None)), x[1]]
    return [{"b": [line(x) for x in b]}] + ([{"r": 5, "b": [line(x) for x in r5]}] if r5 else [])


GEAR_G = {
    15223: _own(("str", 1), ("agi", 1), ("hp", 700), ("sp", 50), ("mdef", 5), ("def", 40), r5=[("def", 15), ("hp", 100)]),
    15224: _own(("dex", 1), ("agi", 1), ("hp", 500), ("sp", 60), ("mdef", 5), ("def", 40), r5=[("def", 15), ("sp", 20)]),
    15225: _own(("int", 1), ("dex", 1), ("hp", 500), ("sp", 70), ("mdef", 5), ("def", 40), r5=[("def", 10), ("sp", 20)]),
    15226: _own(("int", 1), ("vit", 1), ("hp", 600), ("sp", 60), ("mdef", 5), ("def", 40), r5=[("def", 10), ("hp", 100)]),
    20870: _own(("attack_delay_percent", -5), ("flee", 15), r5=[("agi", 1)]),
    20871: _own(("attack_delay_percent", -3), ("flee", 20), r5=[("attack_delay_percent", -2)]),
    20872: _own(("cast_time_variable_percent", -3), ("flee", 16), r5=[("cast_time_variable_percent", -4)]),
    20873: _own(("cast_time_variable_percent", -5), ("flee", 12), r5=[("resistance_percent", 3, "element", "neutral")]),
    22153: _own(("item_heal_percent", 18), ("sp_heal_percent", 5), r5=[("str", 2)]),
    22154: _own(("item_heal_percent", 15), ("sp_heal_percent", 7), r5=[("dex", 2)]),
    22155: _own(("item_heal_percent", 12), ("sp_heal_percent", 10), r5=[("int", 2)]),
    22156: _own(("item_heal_percent", 15), ("sp_heal_percent", 7), r5=[("heal_amount_percent", 2)]),
    28545: _own(("int", 3), ("vit", 1)),
    1815: _own(("hp_percent", -2)),  # Hatii's Claw: "MHP - 2%"
}
# sets the database doesn't have: name, pieces by item id, flat lines, and the lines from a combined refine of 25
GEAR_SETS = [
    ("Expeditionary Force Set (Melee)", [15223, 20870, 22153, 28542], [("atk", 25)],
     [("attack_delay_percent", -7), ("crit_damage_percent", 2), ("cast_time_fixed_percent", -10)]),
    ("Expeditionary Force Set (Ranged)", [15224, 20871, 22154, 28543], [("atk", 25)],
     [("attack_delay_percent", -7), ("ranged_damage_percent", 2), ("cast_time_fixed_percent", -10)]),
    ("Expeditionary Force Set (Magic)", [15225, 20872, 22155, 28544], [("matk", 25)],
     [("matk_percent", 2), ("cast_time_variable_percent", -7), ("cast_time_fixed_percent", -10)]),
    ("Expeditionary Force Set (Healing)", [15226, 20873, 22156, 28545], [("matk", 25)],
     [("heal_amount_percent", 2), ("cast_time_variable_percent", -7), ("cast_time_fixed_percent", -10)]),
]
ELEMENTS = ["Neutral", "Water", "Earth", "Fire", "Wind", "Poison", "Holy", "Shadow", "Ghost", "Undead"]
RACES = ["Formless", "Undead", "Brute", "Plant", "Insect", "Fish", "Demon", "Demi-Human", "Angel", "Dragon"]
MOB_SPR = "data\\sprite\\몬스터\\"
NPC_SPR = "data\\sprite\\npc\\"
UI_ITEM = "data\\texture\\유저인터페이스\\item\\"
HD = 2  # card and monster pictures are stored at twice the size the page shows them; the sheet's hd says so (js/build-ui.js iconHtml)


def rows(name, const):
    src = open(os.path.join(DATA, name), encoding="utf-8").read()
    return [x for x in json.JSONDecoder().raw_decode(src, src.index("[", src.index(f"const {const}=")))[0] if "id" in x]


def lines(v):
    d = v.get("identifiedDescriptionName") or {}
    return [re.sub(r"\^[0-9A-Fa-f]{6}", "", str(d[k])).strip() for k in sorted(d)]


def stats(ls):
    """The stat block's key -> value ("Type" -> "Garment", "DEF" -> "7")."""
    return {m.group(1).title().replace("By", "by"): m.group(2).strip() for line in ls if STAT_LINE.match(line) for m in STAT_RE.finditer(line)}


def desc(ls):
    """The description without the stat block, rules and spacers, joined with spaces (data/iteminfo.js's t)."""
    return re.sub(r"\s+", " ", " ".join(x for x in ls if x and x != "_" and not re.fullmatch(r"-+", x) and not STAT_LINE.match(x))).strip()


def num(s):
    m = re.match(r"\d+", s or "")
    return int(m.group()) if m else None


def bonus(sentence):
    """Bonus groups for one sentence, or None when it isn't one of the simple kinds."""
    def parts(s, per=None):
        out = []
        for p in re.split(r",\s*|\s+and\s+", s.strip().rstrip(".")):
            m = re.fullmatch(r"([A-Za-z.]+)\s*([+-]\d+)", p.strip())
            n = re.fullmatch(r"(?:reduces\s+)?([A-Za-z ]+?)\s+by\s+(\d+)%", p.strip(), re.I)
            if m and m.group(1) in STATS:
                out.append([STATS[m.group(1)], None, None, int(m.group(2))] + ([per] if per else []))
            elif n and n.group(1).lower() in PCT:
                out.append([PCT[n.group(1).lower()], None, None, -int(n.group(2))] + ([per] if per else []))
            else:
                return None
        return out
    s = sentence.strip()
    if m := re.fullmatch(r"At \+(\d+) refine or higher, (.+?) for each refine level above \+(\d+)\.?", s):
        b = parts(m.group(2), 1)
        # +1 per refine, less the refines up to +N: one group, so it reads "at +6: ATK +1 per refine, ATK -5"
        return b and [{"r": int(m.group(1)), "b": [y for x in b for y in (x, [x[0], None, None, -x[3] * int(m.group(3))])]}]
    if m := re.fullmatch(r"For every (\d+) refine levels?, (.+)", s):
        b = parts(m.group(2), int(m.group(1)))
        return b and [{"b": b}]
    if m := re.fullmatch(r"At \+(\d+) refine, (.+)", s):
        b = parts(m.group(2))
        return b and [{"r": int(m.group(1)), "b": b}]
    b = parts(s)
    return b and [{"b": b}]


def line_key(g, b):
    return (g.get("r") or 0, *b[:4], (b[4] if len(b) > 4 else None) or None)


def missing(t, x):
    """Bonus groups the client's text has and the item's lines don't: the database's often leave out a flat stat line (Clock Tower
    headgear's ATK / MATK +20, a card's INT +1 next to its class line). Only the sentences bonus() reads, and only before "※" (the
    siege-only options), and only sentences that end in a full stop; a line the item has unconditionally, or as its ATK / MATK / DEF / MDEF column, isn't added again."""
    have = {line_key(g, b) for g in x.get("g") or [] if not (g.get("cls") or g.get("lv") or g.get("rs") or g.get("lvPer")) for b in g.get("b", [])}
    flat = {(k, x.get(k)) for k in ("atk", "matk", "def", "mdef") if x.get(k)}
    out = []
    for s in re.split(r"(?<=\.)\s+", (t or "").split("※")[0]):
        # a sentence with no full stop runs into the next ("At refine level 7, ATK +18. MATK +65"): not read
        for g in (bonus(s) if s.strip().endswith(".") else None) or []:
            b = [b for b in g["b"] if line_key(g, b) not in have and not (not g.get("r") and len(b) < 5 and (b[0], b[3]) in flat)]
            if b:
                out.append({**g, "b": b})
    return out


CARD_SLOT = {"Weapon": "weapon", "Armor": "armor", "Shield": "shield", "Garment": "garment", "Shoes": "footgear", "Footgear": "footgear",
             "Accessory": "accessory_1", "Headgear": "head_upper"}


def affixes(grf):
    """{card id: [the name it gives gear, "prefix" | "suffix"]}, from the client's cardprefixnametable_enus.txt (cardpostfixnametable.txt
    lists the ones that go after the item's name: Hellborn, Under-Cast, Kung Fu Panda and most "of ..." names). Every card takes these
    over data/cards.js's (divine-pride's names are often another server's: A-Ji & Geffen Card's "Happy" is "Azi" on Global). Five
    "of ..." names aren't in the postfix table (Zombie Card's "of Health", Crab Card's "of Cancer"); they go after the name too."""
    post = {int(l.split("#")[0]) for l in grf.read("data\\cardpostfixnametable.txt").decode("utf-8", "replace").splitlines() if l.split("#")[0].isdigit()}
    out = {}
    for line in grf.read("data\\cardprefixnametable_enus.txt").decode("utf-8", "replace").splitlines():
        c = line.split("#")
        if len(c) > 1 and c[0].isdigit() and c[1]:
            out[int(c[0])] = [c[1], "suffix" if int(c[0]) in post or c[1].startswith("of ") else "prefix"]
    return out


# event-limited options of cards, as bonus lines with the day the event ends (ev: counted before that day). The Gatchaman collaboration's
# three garment cards (29 October to the 26 November 2026 maintenance), each: "Physical/Magical damage dealt to monsters of all races +10%
# (excluding Players). Physical/Magical damage dealt to enemies of all sizes +10%. EXP gained from defeating monsters +15%. Item drop rate +7%."
GATCHAMAN_EV = {"ev": "2026-11-26", "b": [["damage_percent", "race", "all", 10], ["magic_damage_percent", "race", "all", 10],
                                         ["damage_percent", "size", "all", 10], ["magic_damage_percent", "size", "all", 10],
                                         ["exp_percent", None, None, 15], ["drop_percent", None, None, 7]]}
EVENT_OPT = {300732: GATCHAMAN_EV, 300733: GATCHAMAN_EV, 300734: GATCHAMAN_EV}


def card_row(i, v, st, affix):
    """A data/cards.js row for a card the database doesn't have yet: its slot from "Equipped on" / "Equippable by", bonus lines from
    its text up to "[Event-Limited Option]" (an event's options go when it ends: only the ones in EVENT_OPT count, until their day),
    "For every 10 BaseLv, ... (Applies up to BaseLv 50.)" as lvPer / lvMax."""
    slot = CARD_SLOT.get(st.get("Equipped On") or st.get("Equippable by") or "")
    if not slot:
        return None
    name, t = v["identifiedDisplayName"].replace("’", "'"), desc(lines(v)).split("[Event-Limited Option]")[0]
    g, cap = [], re.search(r"Applies up to BaseLv (\d+)", t)
    for s in re.split(r"(?<=\.)\s+", t):
        if m := re.fullmatch(r"For every (\d+) BaseLv, (.+)", re.sub(r"([+-]) (\d)", r"\1\2", s.strip())):
            b = bonus(m.group(2))
            if b:
                g.append({"lvPer": int(m.group(1)), **({"lvMax": int(cap.group(1))} if cap else {}), "b": b[0]["b"]})
        elif b := bonus(s):
            g += b
    if i in EVENT_OPT:
        g.append(EVENT_OPT[i])
    row = {"id": i, "slug": re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-") + f"-{i}", "name": name, "slot": [slot], "slots": 0, "lv": 0,
           "wlv": 0, "g": g, **({"affix": affix[0], "affixPos": affix[1]} if affix else {})}
    return {k: x for k, x in row.items() if x not in (None, [], "")}


def jobs_of(s):
    """data/equipment.js's jobs for an "Equippable by" list: [] for All Jobs (every job wears it), None when it names no class the
    planner has (a Druid or Gunslinger weapon)."""
    if re.fullmatch(r"all jobs", s or "", re.I):
        return []
    out = [JOBS[c] for c in (re.sub(r"\s+Class$", "", x.strip()) for x in (s or "").split(",")) if c in JOBS]
    return list(dict.fromkeys(out)) or None


def build(i, v, d, st, prop=None):
    """An equipment.js row for gear the database doesn't have, and the sentences it couldn't read; None when it can't be built.
    prop: its EquipmentProperties.lub entry, for a weapon's base MATK ("MATK +10" in its text is the weapon's own, not a bonus)."""
    ty, pos = st.get("Type", ""), st.get("Position", "")
    wtype = WEAPON_TYPE.get(ty) if "Weapon Level" in st else None
    slot = ["weapon"] if wtype else SLOT.get(ty) or ([HEAD[p.strip()] for p in pos.split("/") if p.strip() in HEAD] if ty in ("Headgear", "Helm") else None)
    jobs = jobs_of(st.get("Equippable by"))
    if not slot or jobs is None:
        return None, []
    name = v["identifiedDisplayName"].replace("’", "'")
    stat = prop.get("Stat") if isinstance(prop, dict) and prop.get("Type") == "Mweapon" and isinstance(prop.get("Stat"), dict) else {}
    matk = (stat.get(4) or 0) if wtype else 0
    g, unread = [], []
    for sentence in re.split(r"(?<=\.)\s+|\s+(?=MATK [+-])", desc(lines(v))):
        if matk and re.fullmatch(rf"MATK \+\s*{matk}\.?", sentence.strip()):
            continue  # the weapon's base MATK
        b = bonus(sentence)
        if b:
            g += b
        elif re.search(r"[+-]\d|\d+%", sentence):
            unread.append(sentence)
    if i in GEAR_G:
        g, unread = GEAR_G[i], []
    row = {"id": i, "slug": re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-") + f"-{i}", "name": name, "slot": slot}
    if wtype:
        wlv = num(st.get("Weapon Level")) or 1
        row.update({"type": wtype, "slots": d.get("slotCount") or 0, "lv": num(st.get("Required Level")) or 0, "wlv": wlv,
                    "w": num(st.get("Weight")) or 0, "refine": f"weapon_lv{wlv}", "atk": num(st.get("Atk")) or 0, "matk": matk,
                    "el": "" if st.get("Element", "Neutral") == "Neutral" else st["Element"].lower()})
    else:
        # the weight too, as weapons have it: the shield skills add a shield's (Lv.1 / Lv.2 Shield: 0)
        row.update({"slots": d.get("slotCount") or 0, "lv": num(st.get("Required Level")) or 0, "w": num(st.get("Weight")) or 0,
                    "refine": "armor", "def": num(st.get("Def")) or 0})
    row.update({"jobs": jobs, "g": g})  # no jobs: every job wears it
    return {k: x for k, x in row.items() if x not in (None, [], "")}, unread


def category(name, d, st):
    if st.get("Type") == "Card":
        return "Card"
    if d.get("costume") or name.startswith("[Costume]"):
        return "Costume"
    if name.endswith(" Egg"):
        return "Pet Egg"
    return "Package/Box" if re.search(r"\b(Package|Box|Pack|Bundle|Pouch)\b", name) else "ETC"


def scaled(img, W, H):
    """img at W x H: area-averaged down, or each pixel repeated up (a small sprite is pixel art, so it stays crisp)."""
    w, h, px = img
    if W <= w and H <= h:
        return shrink(img, W, H)
    return W, H, pixels.resample(img, W, H)


ITEM_TAG = re.compile(r"<ITEM>\[.*?\]<INFO>(\d+)</INFO></ITEM>")  # a name can hold brackets itself: "[Clock Casket[1]]"


def npc_at(name):
    """Where data/navi.js puts an NPC: "map x,y" (the first it finds), or None."""
    src = open(os.path.join(DATA, "navi.js"), encoding="utf-8").read()
    npcs = json.JSONDecoder().raw_decode(src, src.index("{", src.index("const NAVI_NPCS=")))[0]
    return next((f"{m} {r[1]},{r[2]}" for m, rs in npcs.items() for r in rs if r[0] == name), None)


def box_contents(grf):
    """{box id: ["all" | "pick", [[item id, count, refine, hours]]]} from the client's box tables; a box in both is the selection."""
    lua = "data\\luafiles514\\lua files\\"
    out = {}
    for i, rows in load_lua(grf.read(lua + "probabilityinfo\\packageitem.lub")).get("tbl", {}).items():
        if isinstance(i, int) and isinstance(rows, dict):
            out[i] = ["all", [[r["id"], 1, 0, 0] for r in rows.values() if isinstance(r, dict) and isinstance(r.get("id"), int)]]
    pick = load_lua(grf.read(lua + "selectpackage\\selectpackageitem_data.lub")).get("SelectPackageItemData", {}).get("PackageTbl", {})
    for i, groups in pick.items():
        rows = [r for g in groups.values() if isinstance(g, dict) for r in g.values() if isinstance(r, dict) and isinstance(r.get("item"), int)]
        if isinstance(i, int) and rows:
            out[i] = ["pick", [[r["item"], r.get("cnt") or 1, r.get("refine") or 0, r.get("hour") or 0] for r in rows]]
    return {i: out[i] for i in sorted(out) if out[i][1]}


def upgrades(grf):
    """{item id: [gear ids]}: the client's Lapine upgrade items (add random options) and the gear each one takes."""
    t = load_lua(grf.read("data\\luafiles514\\lua files\\datainfo\\lapineupgradebox_data.lub")).get("tblLapineUpgradeBox_data", {}).get("targets", {})
    return {v["ItemID"]: [r[2] for r in v.get("TargetItems", {}).values() if isinstance(r, dict) and isinstance(r.get(2), int)]
            for v in sorted(t.values(), key=lambda v: v.get("ItemID", 0)) if isinstance(v, dict) and isinstance(v.get("ItemID"), int)}


def hat_quests(client, quests):
    """The hats NPCs make through a quest, as data/recipes.js's NPC rows. The Tip Box's helmet assembly guides (tips 8001-8043, "Talk to
    <NAVI>[Dog]<INFO>map,x,y..</INFO></NAVI> ... <ITEM>[hat]<INFO>id</INFO></ITEM> Combination Materials ... ▷<ITEM>..</ITEM> xN ... ▷2,000
    Zeny", then "After reaching Lv. 40" on page 2) have the materials and fee by item id, in an older translation; the quest log's
    crafting quest (naming the hat by item or by tip) has the NPC's name, and where they stand when the guide starts somewhere else
    (start: the Puppy leads to the Hat Artisan). quest: the quest's name, qlv: its level."""
    navi = open(os.path.join(DATA, "navi.js"), encoding="utf-8").read()
    named = json.JSONDecoder().raw_decode(navi, navi.index("{", navi.index("const NAVI_NPCS=")))[0]
    tag = r"<NAVI>\[([^\]]+)\]<INFO>(\w+)(?:\.gat)?,(\d*),(\d*)[^<]*</INFO></NAVI>"
    tips = lua_data(open(os.path.join(client, "System", "tipbox_enUS.lub"), "rb").read(), "utf-8")["tbl_string"]
    logged = {}  # item id or tip id -> (quest name, its last NAVI)
    for _, q in sorted(quests.items()):
        t = " ".join(str(x) for x in (q.get("Description") or {}).values())
        at = re.findall(tag, t)
        for i in re.findall(r"<(?:ITEM|TIPBOX)>\[[^<]*<INFO>(\d+)</INFO>", t) if at else []:
            logged.setdefault(int(i), (re.sub(r"«T:(.*?)»", r"\1", q["Title"]), at[-1]))
    # the name the Navigation has for who stands there (the Tip Box's are an older translation: Pichi for Peach), else the Tip Box's
    def navi_name(n, m, x, y):
        return next((r[0] for r in named.get(m, []) if [str(r[1]), str(r[2])] == [x, y]), n)
    rows = []
    for tip, v in tips.items():
        if "HeadgearHatCombineM" not in str(v.get("Title")):
            continue
        p1, p2 = (" ".join(str(x) for x in p.values()) for p in [v["Page"][1], v["Page"].get(2, {})])
        hat = int(re.search(r"◈ <ITEM>\[[^<]*<INFO>(\d+)</INFO></ITEM>", p1).group(1))
        if hat in HATS_LATER:
            continue
        talk = re.search(tag, p1).groups()
        title, crafter = logged.get(hat) or logged.get(tip) or (None, None)
        # the guide's place when it's the same NPC (Pero: it and the Navigation say 214,184, the quest log 214,186); the quest log's when it has none (Olli)
        same = crafter and talk[2] and talk[1] == crafter[1] and abs(int(talk[2]) - int(crafter[2])) + abs(int(talk[3]) - int(crafter[3])) < 9
        at = talk if same or not crafter else crafter
        fee, lv = re.search(r"▷([\d,]+) Zeny", p1), re.search(r"Lv\. ?(\d+)", p2)
        row = {"cat": "Headgear", "type": "npc", "id": hat, "n": 1, "lv": None,
               "mats": [[int(i), int(n)] for i, n in re.findall(r"▷" + ITEM_TAG.pattern + r"\s*x(\d+)", p1)],
               "fee": int(fee.group(1).replace(",", "")) if fee else None,
               "npc": [crafter[0] if crafter else navi_name(*talk), f"{at[1]} {at[2]},{at[3]}"],
               "quest": title or True, "qlv": int(lv.group(1)) if lv else None}
        if crafter and talk[2] and not same:
            row["start"] = [navi_name(*talk), f"{talk[1]} {talk[2]},{talk[3]}"]
        rows.append(row)
    for hat, mats in HATS_LOG_ONLY.items():
        title, at = logged[hat]
        rows.append({"cat": "Headgear", "type": "npc", "id": hat, "n": 1, "lv": None, "mats": mats, "npc": [at[0], f"{at[1]} {at[2]},{at[3]}"], "quest": title})
    return rows


def npc_recipes(grf, client):
    """The headgear NPCs craft, as data/recipes.js's NPC rows (cat Headgear): from the client's NPC dialogue (data\\i18n\\sc\\*.csv,
    the lines the server sends by key), "[Februs] / You mean the <ITEM>..</ITEM>. / Here's the material estimate. / <ITEM>..</ITEM> xN
    ... / A crafting fee of 50,000z is required.", and from the quest log (System\\OngoingQuestInfoList_enUS.lub), "The <NAVI>[Hat
    Maker]<INFO>map,x,y..</INFO></NAVI> ... if you need <ITEM>..</ITEM> ... Bring 1 <ITEM>..</ITEM>, 100 <ITEM>..</ITEM> ...", with
    where the NPC is from data/navi.js (or the quest's NAVI tag)."""
    import base64
    out, offered = {}, {}
    for f in (n for n in grf.ents if n.startswith("data\\i18n\\sc\\") and n.endswith(".csv")):
        for line in grf.read(f).decode("utf-8", "replace").splitlines():
            c = line.split(",")
            if len(c) < 3 or not c[2]:
                continue
            t = base64.b64decode(c[2]).decode("utf-8", "replace")
            # the NPC's list of what it makes now: Februs has two, the full menu's (Tip Box links to all five) and one with item links
            # (Clock Casket, Black Witch Hat), which is what Global offers (seen in game, 29 October 2026)
            a = re.match(r"\[([^\]]+)\]\s*Here.s the list of items available for commission\.(.*)", t.replace("\n", " "))
            if a and ITEM_TAG.search(a.group(2)):
                offered.setdefault(a.group(1), set()).update(int(i) for i in ITEM_TAG.findall(a.group(2)))
            m = re.match(r"\[([^\]]+)\]\s*You mean the " + ITEM_TAG.pattern + r"\.\s*Here.s the material estimate\.(.*?)A crafting fee of ([\d,]+)z",
                         t.replace("\n", " "))
            if m:
                mats = [[int(i), int(n)] for i, n in re.findall(ITEM_TAG.pattern + r"\s*x(\d+)", m.group(3))]
                out[(m.group(1), int(m.group(2)))] = {"cat": "Headgear", "type": "npc", "id": int(m.group(2)), "n": 1, "lv": None, "mats": mats,
                                                       "fee": int(m.group(4).replace(",", "")), "npc": [m.group(1), npc_at(m.group(1))]}
    quests = lua_data(open(os.path.join(client, "System", "OngoingQuestInfoList_enUS.lub"), "rb").read(), "utf-8")["QuestInfoList_string"]
    for q in quests.values():
        t = " ".join(str(x) for x in (q.get("Description") or {}).values())
        m = re.search(r"<NAVI>\[([^\]]+)\]<INFO>(\w+),(\d+),(\d+)[^<]*</INFO></NAVI>.*?if you need " + ITEM_TAG.pattern + r".*?Bring (.*)", t)
        if m:
            mats = [[int(i), int(n)] for n, i in re.findall(r"(\d+) " + ITEM_TAG.pattern, m.group(6))]
            out[(m.group(1), int(m.group(5)))] = {"cat": "Headgear", "type": "npc", "id": int(m.group(5)), "n": 1, "lv": None, "mats": mats,
                                                   "npc": [m.group(1), npc_at(m.group(1)) or f"{m.group(2)} {m.group(3)},{m.group(4)}"], "quest": q["Title"]}
    # an NPC with an item-linked list only makes what's on it; the rest of its recipes are in the client for later
    later = sorted(r["id"] for (npc, i), r in out.items() if npc in offered and i not in offered[npc])
    if later:
        print(f"  in the dialogue but not offered yet, left out: {later}")
    made = [r for (npc, i), r in sorted(out.items()) if npc not in offered or i in offered[npc]]
    swaps = [{"cat": cat, "type": "npc", "id": i, "n": 1, "lv": None, "mats": mats, "fee": EXCHANGE_FEE.get(i), "npc": [npc, at], "swap": menu,
              "max": EXCHANGE_MAX.get(npc)}
             for i, (npc, at, mats, menu, cat) in [*EXCHANGES.items(), *EXCHANGES_ALSO]]
    return [{k: x for k, x in r.items() if x is not None or k == "lv"} for r in made + hat_quests(client, quests) + swaps]


def card_names(grf):
    """{card id: picture name}, from the client's num2cardillustnametable.txt."""
    out = {}
    for line in grf.read("data\\num2cardillustnametable.txt").decode("cp949", "replace").splitlines():
        c = line.split("#")
        if len(c) > 1 and c[0].isdigit():
            out[int(c[0])] = c[1]
    return out


def pictures(grf, names, folder):
    """{id: (w, h, RGBA bytearray)} for each {id: picture name} the GRF has under texture\\유저인터페이스\\<folder>."""
    from export_minimaps import UI
    out = {}
    for i, n in names.items():
        bmp = UI + folder + "\\" + (n or "") + ".bmp"
        if n and grf.has(bmp):
            out[i] = pixels.bmp(grf.read(bmp))
    return out


def old_art():
    """data/client.js's art as it is now, or {} (for --keep-art)."""
    path = os.path.join(DATA, "client.js")
    if not os.path.exists(path):
        return {}
    src = open(path, encoding="utf-8").read()
    return json.JSONDecoder().raw_decode(src, src.index("{", src.index("const CLIENT=")))[0].get("art", {})


def sheet_cells(a):
    """{id: (w, h, RGBA bytearray)}: each cell of a sheet in data/client.js's art, read back from its PNG, at the size it was drawn."""
    from export_icons import png_read
    path = os.path.join(ROOT, a["file"])
    img = png_read(open(path, "rb").read()) if os.path.exists(path) else None
    if not img:
        return {}
    SW, _, px = img
    W, H = a["w"] * a.get("hd", 1), a["h"] * a.get("hd", 1)
    out = {}
    for k, i in enumerate(a["ids"]):
        x0, y0 = k % a["cols"] * W, k // a["cols"] * H
        out[i] = (W, H, bytearray(b"".join(px[((y0 + y) * SW + x0) * 4:((y0 + y) * SW + x0 + W) * 4] for y in range(H))))
    return out


SHEETS = []


def write_sheets(art, archive):
    """Write the sheets art_sheet() lined up, over the cores, and put their checksums in art."""
    for (kind, _), v in zip(SHEETS, pixels.pool(sheet_job, [a for _, a in SHEETS], *archive)):
        art[kind]["v"] = v


def card_picture(job):
    """One card's picture, (its BMP in the client, W, H): shrunk to W x H, see-through nowhere."""
    bmp, W, H = job; w, h, px = pixels.bmp(export_minimaps.GRF.read(bmp)); px[3::4] = b"\xff" * (w * h)
    return shrink((w, h, px), W, H)


def sprite_picture(base):
    """A monster's or an NPC's sprite standing (base: its SPR/ACT without the extension), at HD times the size the page shows it."""
    from export_sprites import draw, crop
    grf = export_minimaps.GRF; img = draw(grf.read(base + ".spr"), grf.read(base + ".act"), glow=False)[0]
    if img:
        w, h, px, _, _ = crop(img)
        # the size the page shows it (fitted to MOB_W x MOB_H, never enlarged), drawn at HD times that
        k = min(1, MOB_W / w, MOB_H / h)
        return scaled((w, h, px), max(1, round(w * k * HD)), max(1, round(h * k * HD)))


def art_sheet(kind, want, drawn, W, H, cols, hd, before=None):
    """data/client.js's art for one sheet, written to img/<kind>-client.png: the pictures drawn ({id: picture, at hd times W x H}) in
    want's order. With --keep-art, before is the sheet's art as it was: its pictures stay, drawn only adds the ones it didn't have, and
    a sheet with the same pictures as before isn't rewritten."""
    file = f"img/{kind}-client.png"
    if before:
        drawn = {**drawn, **sheet_cells(before)}
    got = [i for i in want if i in drawn]
    if before and got == before["ids"] and os.path.exists(os.path.join(ROOT, file)):
        v = before["v"]
    else:
        v = None    # drawn at the end with the others, side by side (write_sheets)
        SHEETS.append((kind, ([drawn[i] for i in got], W * hd, H * hd, cols, os.path.join(ROOT, file))))
    return {"file": file, "v": v, "w": W, "h": H, "cols": cols, "ids": got, **({"hd": hd} if hd > 1 else {})}


def skill_trees():
    """data/skills.js's SKILLS: job -> its skill trees."""
    src = open(os.path.join(DATA, "skills.js"), encoding="utf-8").read()
    return json.JSONDecoder().raw_decode(src, src.index("{", src.index("const SKILLS=")))[0]


SKILL_TABLES = [f"data\\luafiles514\\lua files\\skillinfoz\\{n}.lub" for n in ("skillid", "skillinfolist_enus")]


def skill_icon_names(grf, skills):
    """{slug: the client's icon name (data\\texture\\유저인터페이스\\item\\<name>.bmp)} for {slug: skill name}: the skill found by its English
    name in skillinfolist_enus.lub, the icon named after its SKID ("sm_bash"), or with "skid_" before it for some ("skid_cg_specialsinger")."""
    ids = lua_data(grf.read(SKILL_TABLES[0]), "utf-8", lenient=True)
    info = lua_data(grf.read(SKILL_TABLES[1]), "utf-8", lenient=True, env=ids)["SkillInfoList_string"]
    skid = {i: k.lower() for k, i in ids["SKID"].items()}
    by_name = {}
    for i, v in info.items():
        if isinstance(i, int) and isinstance(v, dict) and v.get("SkillName") and i in skid:
            by_name.setdefault(v["SkillName"].replace("’", "'").lower(), []).append(skid[i])
    out = {}
    for slug, name in skills.items():
        out[slug] = next((n for k in by_name.get(name.lower(), []) for n in (k, "skid_" + k) if grf.has(f"{UI_ITEM}{n}.bmp")), None)
    return out


def skill_pictures(grf, skills, keep=False):
    """{slug: its icon}. keep (--keep-art, with a sheet to keep): none when the client lacks the tables that name them, as the stand-in
    client does until a patch carries them. The sheet then keeps the icons it has, and a new skill's comes from roz.prontera.info's sheet
    until this runs with the installed client. Without it a missing table stops the export: the sheet would lose its icons."""
    missing = [t for t in SKILL_TABLES if not grf.has(t)]
    if keep and missing:
        print(f"  skill icons kept as they were, not in this client: {', '.join(missing)}")
        return {}
    return pictures(grf, skill_icon_names(grf, skills), "item")


def mob_sprites(grf):
    """{monster id: sprite name}, from the client's npcidentity.lub (JT_ name -> id) and jobname.lub (JT_ name -> sprite): every
    monster it knows, spawned or not. An enhanced version's is its base's (2717 Furious Penomena is penomena). {} without them."""
    at = "data\\luafiles514\\lua files\\datainfo\\"
    if not (grf.has(at + "npcidentity.lub") and grf.has(at + "jobname.lub")):
        return {}
    ident, names = load_lua(grf.read(at + "npcidentity.lub"))["jobtbl"], load_lua(grf.read(at + "jobname.lub"))["JobNameTable"]
    return {i: str(names.get("jobtbl." + k, k[3:])).lower() for k, i in ident.items() if isinstance(i, int)}


def monsters(grf, path):
    """{monster id: {name, lv, el, elv, size, race, sprite, spawn: {map key: count}}} from navi_mob.lub, for every monster it spawns on
    a map in data/maps.js (the most on one normal channel). Rows: [map, uid, 300 / 301, count << 16 | id, name code, sprite, level,
    (element level * 20 + element) << 16 | size << 8 | race]."""
    from export_spawns import NAVI
    from export_mobnames import english
    src = open(os.path.join(DATA, "maps.js"), encoding="utf-8").read()
    maps = json.JSONDecoder().raw_decode(src, src.index("{", src.index("const MAPNAMES=")))[0]
    # a map's boss tables can be under its Zero name only (Phreeoni: moc_fild17 is b_moc_f17), so both names count
    key = {z: k for k, v in maps.items() for c in [k, v[0], *v[2:]] for z in (zero_name(c), c)}
    en, out = english(path), {}
    for e in lua_data(grf.read(NAVI))["Navi_Mob"].values():
        i, n, table = e[4] & 0xFFFF, e[4] >> 16, re.sub(r"^b_", "", e[1])
        k = key.get(table) or key.get(re.sub(r"_a$", "", table))
        if not i or not k:
            continue
        v = e[8]
        m = out.setdefault(i, {"name": en.get(e[5].strip("\x1c"), e[5]), "lv": e[7], "el": ELEMENTS[(v >> 16) % 20], "elv": (v >> 16) // 20,
                                "size": "SML"[(v >> 8) & 0xFF], "race": RACES[v & 0xFF], "sprite": e[6], "spawn": {}})
        m["spawn"][k] = max(m["spawn"].get(k, 0), n)
    return out


def main():
    client = sys.argv[sys.argv.index("--client") + 1] if "--client" in sys.argv else r"C:\Gravity\RagnarokZero"
    before = old_art() if "--keep-art" in sys.argv else {}
    info = lua_data(open(os.path.join(client, "System", "iteminfo_enUS.lub"), "rb").read(), "utf-8")["tbl_string"]
    data = lua_data(open(os.path.join(client, "System", "itemInfo_data.lub"), "rb").read(), "utf-8", lenient=True)["tbl_data"]
    eq, cards = rows("equipment.js", "EQUIP"), rows("cards.js", "CARDS")
    from export_minimaps import DesGrf
    affix, new_cards = affixes(DesGrf(os.path.join(client, "data.grf"))), []
    known = {e["id"] for e in eq} | {c["id"] for c in cards} | set(ids("equipment.js", "EQUIP"))
    owned = set(known)  # what the database's own gear and card lists have
    known |= {i for f, c in [("items.js", "ITEMN"), ("recipes.js", "RECIPE_ITEMN"), ("consumables.js", "CONSUM"), ("recovery.js", "RECOVERY"),
                             ("clientitems.js", "CLIENT_ITEMS")] for i in keys(f, c)} | set(pairs("memorial.js"))
    eq_ids, names = {e["id"] for e in eq}, {x["name"] for x in eq + cards}
    text, fix, gear, items, skipped, unread, extra = {}, {}, [], {}, [], {}, {}
    props = load_lua(DesGrf(os.path.join(client, "data.grf")).read(EQUIP_PROPS))["Item"]
    for x in eq + cards:
        v = info.get(x["id"])
        if not v:
            continue
        ls, d = lines(v), data.get(x["id"]) or {}
        t = desc(ls)
        if t:
            text[x["id"]] = t
        st, f = stats(ls), {}
        name = (v.get("identifiedDisplayName") or "").replace("’", "'")
        if name and name != x["name"] and name not in names:  # Bow Thimble [1]: the client calls both Bow Thimbles that
            f["name"] = name
        if x["id"] in eq_ids:
            if "slotCount" in d and d["slotCount"] != (x.get("slots") or 0):
                f["slots"] = d["slotCount"]
            for k, field in (("Required Level", "lv"), ("Def", "def"), ("Atk", "atk"), ("Matk", "matk"), ("Weapon Level", "wlv"), ("Weight", "w")):
                n = num(st.get(k))
                if n is not None and n != (x.get(field) or 0):
                    f[field] = n
            # a weapon's base MATK that's a sentence, not in the stat block (the guild staffs' "MATK +140"): the stats table has it too
            p = props.get(x["id"])
            m = p["Stat"].get(4) if isinstance(p, dict) and p.get("Type") == "Mweapon" and isinstance(p.get("Stat"), dict) else 0
            if m and not x.get("matk") and "matk" not in f and in_text(ls, "matk", m):
                f["matk"] = m
        a = affix.get(x["id"]) if x["id"] not in eq_ids else None
        if a and (a[0], a[1]) != (x.get("affix"), x.get("affixPos")):
            f["affix"], f["affixPos"] = a
        if f:
            fix[x["id"]] = f
        add = missing(t, x)
        if add:
            extra[x["id"]] = add
    for i, v in sorted(info.items()):
        name = (v.get("identifiedDisplayName") or "").replace("’", "'")
        if i in owned or not name:
            continue
        ls, d = lines(v), data.get(i) or {}
        st = stats(ls)
        # gear only named in another list (an MVP's drop: Hatii's Claw) is still gear the Equipment tab needs
        if st.get("Type") in SLOT or st.get("Type") in ("Headgear", "Helm") or "Weapon Level" in st:
            row, bad = build(i, v, d, st, props.get(i))
            if row:
                gear.append(row); text[i] = desc(ls)
                if bad:
                    unread[name] = bad
                continue
            if i not in known:
                skipped.append(f"{name} ({st.get('Type')})")
        if i in known:
            continue
        items[i] = [name, category(name, d, st), clean(ls)]
        if items[i][1] == "Card" and (row := card_row(i, v, st, affix.get(i))):
            new_cards.append(row); text[i] = desc(ls)
    from export_minimaps import UI
    wanted, archive = {}, (export_minimaps.open_client, (os.path.join(client, "data.grf"),))
    grf, art, res = DesGrf(os.path.join(client, "data.grf")), {}, {i: d.get("identifiedResourceName") for i, d in data.items()}
    card_ids, gear_ids = [c["id"] for c in cards], [e["id"] for e in eq] + [g["id"] for g in gear]
    other = sorted(({i for f, c in [("items.js", "ITEMN"), ("recipes.js", "RECIPE_ITEMN"), ("consumables.js", "CONSUM"), ("recovery.js", "RECOVERY"),
                                    ("clientitems.js", "CLIENT_ITEMS")] for i in keys(f, c)} | set(pairs("memorial.js")) | set(items))
                   - set(card_ids) - set(gear_ids))
    # card pictures shrunk to their cell, at HD times the size the page shows them (sharp on high-DPI screens); icons as they are
    # (24 x 24, the client has none bigger), and only when they're icon-sized
    for kind, want, names, folder, (W, H, cols), card in (
            # cards the database doesn't have yet (the Gatchaman event cards) get their picture too
            ("card", card_ids + [i for i, x in items.items() if x[1] == "Card"], card_names(grf), "cardbmp", (CARD_W, CARD_H, CARD_COLS), True),
            ("gear", gear_ids, res, "item", (GEAR_W, GEAR_H, GEAR_COLS), False),
            ("item", other, res, "item", (GEAR_W, GEAR_H, ITEM_COLS), False)):
        k = HD if card else 1
        if card:
            bmps = {i: b for i in want if names.get(i) and grf.has(b := UI + folder + "\\" + names[i] + ".bmp")}
            drawn = dict(zip(bmps, pixels.pool(card_picture, [(b, W * k, H * k) for b in bmps.values()], *archive, 8)))
        else:
            drawn = {i: p for i, p in pictures(grf, {i: names.get(i) for i in want}, folder).items() if p[0] <= 32 and p[1] <= 32}
        art[kind] = art_sheet(kind, want, drawn, W, H, cols, k, before.get(kind))
        wanted[kind] = len(want)
    # every skill's icon from the client, as for cards, gear and items; roz.prontera.info's sheet (skillDb) is the fallback
    skills = {s["slug"]: s["name"] for trees in skill_trees().values() for t in trees for s in t["skills"]}
    pics = skill_pictures(grf, skills, bool(before.get("skill")))
    art["skill"] = art_sheet("skill", list(skills), pics, SKILL_W, SKILL_H, SKILL_COLS, 1, before.get("skill"))
    wanted["skill"] = len(skills)
    # a new item with no icon in the client isn't out on Global yet (Fei-Chai Egg, Tai-zi Egg): left out
    boxes = box_contents(grf)
    in_box = {r[0] for b, (_, l) in boxes.items() if b in art["item"]["ids"] for r in l}
    unreleased = {i: items.pop(i)[0] for i in list(items) if i not in art["item"]["ids"]}
    # but a box that's out names what it holds (boxNames: the [VVIP] Veteran Costume Selection Box's four costumes have no icon)
    box_names = {i: n for i, n in unreleased.items() if i in in_box}
    unreleased = [n for i, n in unreleased.items() if i not in in_box]
    if unreleased:
        print(f"  no icon in the client, left out: {', '.join(unreleased)}")
    # monsters: the new ones asked for, and a picture of every one the client spawns (the planner's too)
    src = open(os.path.join(DATA, "mobs.js"), encoding="utf-8").read()
    ours = [int(k) for k in re.findall(r'\[(\d+),\s*"', src[src.index("const MOBS="):src.index("].map(")])]
    spawned = monsters(grf, os.path.join(client, "data.grf"))
    mobs = [{"id": i, **{k: x for k, x in spawned[i].items() if k not in ("sprite", "spawn")}, **({"boss": True} if i in CLIENT_BOSSES else {}),
             "spawn": sorted(([k, n] for k, n in spawned[i]["spawn"].items()), key=lambda x: -x[1])}
            for i in sorted(CLIENT_MOBS - set(ours)) if i in spawned]
    sprites = mob_sprites(grf)
    # the ID table's sprite first (it names an enhanced version's base, worm_tail for C3_WORM_TAIL, which the client doesn't ship), then
    # the spawn table's without its C1_ to C5_
    sprite = lambda i: sprites.get(i) or (re.sub(r"^c\d_", "", spawned[i]["sprite"].lower()) if i in spawned and spawned[i]["sprite"] else None)

    base_of = lambda s, folders: next((f + s for f in folders if grf.has(f + s + ".spr") and grf.has(f + s + ".act")), "") if s else ""
    faces = {}

    def sprite_pics(bases):
        """Draw the sprites that aren't yet, over the cores."""
        new = [b for b in dict.fromkeys(bases) if b and b not in faces]
        faces.update(zip(new, pixels.pool(sprite_picture, new, *archive, 4)))

    # a sprite is under the monster folder, or for some (Peco Peco Egg, Thief Bugs) the NPC one
    picture = lambda i: faces.get(base_of(sprite(i), (MOB_SPR, NPC_SPR)))
    pic_ids = ours + [m["id"] for m in mobs]
    sprite_pics(base_of(sprite(i), (MOB_SPR, NPC_SPR)) for i in pic_ids)
    drawn = {i: p for i in pic_ids if (p := picture(i))}
    # every other monster the page shows, in a drop list or spawned: one whose sprite another has (an enhanced version: the client draws
    # Furious Zombie, C4_ZOMBIE, as a Zombie) takes that one's picture (mobPic, js/build-ui.js mobPicId); else its own sprite is drawn
    # (Red Plant, Knight Porings); else an enhanced one the client doesn't know takes its base's by name ("Elusive Wicked Nymph")
    icons = open(os.path.join(DATA, "icons.js"), encoding="utf-8").read()
    db_pics = set(json.JSONDecoder().raw_decode(icons, icons.index("{", icons.index("const ICON_SHEETS=")))[0]["mob"]["ids"])
    db_pics |= set((before.get("mob") or {}).get("ids") or [])  # --keep-art: the pictures the sheet already has
    # data/iteminfo.js's drop rows: [monster id, name, level, "mvp" | "mini" | "normal", drop %]
    shown = {int(i): json.loads(f'"{n}"') for i, n in re.findall(r'\[(\d+),"((?:[^"\\]|\\.)*)",\d+,"(?:mvp|mini|normal)"',
                                                                  open(os.path.join(DATA, "iteminfo.js"), encoding="utf-8").read())}
    shown.update({m: "" for l in DROPS.values() for m in l if m not in shown})
    shown.update({i: m["name"] for i, m in spawned.items()})
    # the memorial dungeons' (data/memorial.js MEMORIALS, mobs), which the client spawns nowhere
    memorial = open(os.path.join(DATA, "memorial.js"), encoding="utf-8").read()
    shown.update({int(i): "" for l in re.findall(r"mobs:\[(\[.*?\])\]", memorial) for i in re.findall(r"\[(\d+),", l) if int(i) not in shown})
    named = {json.loads(f'"{n}"').lower(): int(i) for i, n in re.findall(r'\[(\d+),\s*"((?:[^"\\]|\\.)*)"', src[src.index("const MOBS="):src.index("].map(")])}
    has_pic = lambda i: i in drawn or i in db_pics
    owner = {sprite(i): i for i in reversed(pic_ids) if has_pic(i) and sprite(i)}
    mob_pic = {}
    sprite_pics(base_of(s, (MOB_SPR, NPC_SPR)) for i in sorted(set(shown) - set(pic_ids)) if (s := sprite(i)) not in owner
                and i not in (before.get("mob") or {}).get("ids", []))
    for i in sorted(set(shown) - set(pic_ids)):
        s = sprite(i)
        if s and s in owner:
            mob_pic[i] = owner[s]
        elif i in (before.get("mob") or {}).get("ids", []):  # --keep-art: drawn before, from the installed client
            pic_ids.append(i); owner[s] = i
        elif p := picture(i):
            drawn[i] = p; pic_ids.append(i); owner[s] = i
        elif (b := named.get(re.sub(r"^(?:Furious|Swift|Solid|Elusive|Ringleader) | Ringleader$", "", shown[i] or "").lower())) and has_pic(b):
            mob_pic[i] = b
    art["mob"] = art_sheet("mob", pic_ids, drawn, MOB_W, MOB_H, MOB_COLS, HD, before.get("mob"))
    wanted["mob"] = len(pic_ids)
    # NPCs: each look the NPC lists use (data/navi.js NAVI_NPCS, the sprite's job id), drawn as a monster is, from the NPC folder
    navi = open(os.path.join(DATA, "navi.js"), encoding="utf-8").read()
    looks = sorted({r[4] for rs in json.JSONDecoder().raw_decode(navi, navi.index("{", navi.index("const NAVI_NPCS=")))[0].values()
                    for r in rs if len(r) > 4})
    new = {i: base_of(sprites.get(i), (NPC_SPR, MOB_SPR)) for i in looks if i not in (before.get("npc") or {}).get("ids", [])}
    sprite_pics(new.values())
    npc_pics = {i: faces[b] for i, b in new.items() if b and faces[b]}
    art["npc"] = art_sheet("npc", looks, npc_pics, MOB_W, MOB_H, MOB_COLS, HD, before.get("npc"))
    wanted["npc"] = len(looks)
    write_sheets(art, archive)
    # every monster the client spawns: [name, level], for the monster list's levels and the drop lists (the database's are often another
    # server's: Baphomet Lv 105 for the client's 81, Extra Joker 126 for 105)
    mob_lv = {i: [m["name"], m["lv"]] for i, m in sorted(spawned.items())}
    # which monsters are a version of another: the sprite names the enhanced ones, MOB_BOSSES the bosses
    by_sprite = {m["sprite"]: i for i, m in spawned.items()}
    mob_var = {i: ["Enhanced", by_sprite[re.sub(r"^C\d+_", "", m["sprite"])]] for i, m in sorted(spawned.items())
               if re.match(r"C\d+_", m["sprite"] or "") and re.sub(r"^C\d+_", "", m["sprite"]) in by_sprite}
    mob_var.update({i: ["Boss", b] for i, b in MOB_BOSSES.items()})
    ups = upgrades(grf)
    slug = {g["id"]: g["slug"] for g in eq + gear}
    line = lambda x: [x[0], None, None, x[1]]
    sets = [{"slug": re.sub(r"[^a-z0-9]+", "-", n.lower()).strip("-"), "name": n, "pieces": [slug[p] for p in ps],
             "g": [{"b": [line(x) for x in flat]}, {"rs": 25, "b": [line(x) for x in at25]}]}
            for n, ps, flat, at25 in GEAR_SETS if all(p in slug for p in ps)]
    recipes = npc_recipes(grf, client)
    # the names of what they make and use, as the client has them, for the Recipes tab (data/recipes.js's RECIPE_ITEMN lacks some)
    recipe_names = {i: (info[i].get("identifiedDisplayName") or "").replace("’", "'") for r in recipes for i in [r["id"], *(m[0] for m in r["mats"])]
                    if i in info}
    # drops the client calls something else ("Fang of Hatii": Hatii's Fang), whatever the case and marks
    src, plain = open(os.path.join(DATA, "items.js"), encoding="utf-8").read(), lambda s: re.sub(r"[^a-z0-9]", "", re.sub(r"\[\d\]$", "", s).lower())
    drop_names = {int(i): n for i, was in json.JSONDecoder().raw_decode(src, src.index("{", src.index("const ITEMN=")))[0].items()
                  if (n := (info.get(int(i), {}).get("identifiedDisplayName") or "").replace("’", "'")) and plain(n) != plain(was)}
    out = {"text": text, "fix": fix, "names": drop_names, "lines": extra, "gear": gear, "sets": sets, "cards": new_cards, "items": items, "mobs": mobs, "mobLv": mob_lv, "mobVar": mob_var, "mobPic": mob_pic, "boxes": boxes, "boxNames": box_names, "upgrades": ups,
           "recipes": recipes, "recipeNames": recipe_names, "drops": DROPS, "dropAffixes": DROP_AFFIXES, "dropKind": DROP_KIND, "noDrops": NO_DROPS, "art": art}
    with open(os.path.join(DATA, "client.js"), "w", encoding="utf-8", newline="\n") as f:
        f.write("// The game client's own item data (tools/export_client.py, from the installed Global client), laid over the community database's\n"
                "// as the page loads: wherever the client has it, it wins. text: gear's and cards' in-game descriptions; fix: name, card slots, level,\n"
                "// DEF, ATK, MATK, weapon level where the database's differ; names: a drop's name where it differs; gear: armour the database doesn't have yet, as data/equipment.js rows; sets: its sets, as SETS rows;\n"
                "// items: other items no data file has, [name, category, in-game text]; mobs: monsters the database doesn't have yet (no HP or\n"
                "// EXP in the client); art: the client's card pictures, gear and item icons and monster pictures (sheets like data/icons.js's);\n"
                "// mobLv: every monster the client spawns, [name, level], for the monster list's levels and the drop lists; mobVar: which monsters are an\n"
                "// enhanced or boss version of another, [kind, base id], read into MOB_VARIANT (\"Boss Bathory\") for their tags; mobPic: monster id ->\n"
                "// the monster whose picture it has (an enhanced version: its base's), for the drop lists; boxes: what's in a\n"
                "// box, [\"all\" | \"pick\", [[item id, count, refine, hours]]] (js/info.js shows it); boxNames: the names of what a box holds that's\n"
                "// not out yet (no icon), for the box only; upgrades: items that add affixes, item id ->\n"
                "// the gear it takes (the Affixes tab); recipes: the headgear\n"
                "// NPCs craft, as data/recipes.js's NPC rows (js/recipes.js adds them); drops: item id -> monsters, seen in game with no known rate;\n"
                "// dropAffixes: item id -> {monster id: how many random affixes that drop comes with}; dropKind: monster id -> its tag in the drop lists\n")
        f.write("const CLIENT=" + json.dumps(out, ensure_ascii=False, separators=(",", ":")) + ";\n")
        f.write("const MOB_VARIANT={};\n")
        f.write("(function(){const has=new Set(EQUIP.map(e=>e.id));CLIENT.gear.forEach(r=>{if(!has.has(r.id))EQUIP.push(r)});\n"
                "  const hasSet=new Set(SETS.map(s=>[...s.pieces].sort().join()));CLIENT.sets.forEach(s=>{if(!hasSet.has([...s.pieces].sort().join()))SETS.push(s)});\n"
                "  const hasCard=new Set(CARDS.map(c=>c.id));CLIENT.cards.forEach(r=>{if(!hasCard.has(r.id))CARDS.push(r)});\n"
                "  const byId=new Map([...EQUIP,...CARDS].map(x=>[x.id,x]));Object.entries(CLIENT.fix).forEach(([id,f])=>{const x=byId.get(+id);if(x)Object.assign(x,f)});\n"
                "  Object.entries(CLIENT.names).forEach(([id,n])=>{if(ITEMN[id])ITEMN[id]=n});\n"
                "  // bonus lines the client's text has and the database's lines don't\n"
                "  Object.entries(CLIENT.lines).forEach(([id,g])=>{const x=byId.get(+id);if(x)x.g=(x.g||[]).concat(g)});\n"
                "  Object.entries(CLIENT.text).forEach(([id,t])=>{ITEM_INFO[id]=Object.assign(ITEM_INFO[id]||{},{t})});\n"
                "  // monsters from the client: HP and EXP unknown (expUnknown keeps them out of the farm tables); element, size and race go in the\n"
                "  // tables js/game.js reads them from, and their spawns in SPAWN\n"
                "  const mob=new Set(MOBS.map(m=>m.id));CLIENT.mobs.forEach(m=>{if(mob.has(m.id))return;\n"
                "    MOBS.push({id:m.id,name:m.name,lv:m.lv,hp:null,exp:0,job:0,expUnknown:true,boss:!!m.boss,mini:!!m.boss,mvp:false});\n"
                "    ELEM[m.id]=ELEM[m.id]||[m.el,m.elv,null,null];SIZES[m.id]=SIZES[m.id]||[m.size,RACES.indexOf(m.race)];SPAWN[m.id]=SPAWN[m.id]||m.spawn});\n"
                "  // drops seen in game or reported (armour, materials), rate unknown; a row the database has for the same item and monster stays. The\n"
                "  // tables data/loot.js's items are all in get these too: no known NPC price, looted as armour or as other items\n"
                "  Object.entries(CLIENT.drops).forEach(([id,mobs])=>{const g=byId.get(+id),ci=CLIENT_ITEMS[id]||CLIENT.items[id]||[];if(!ITEMN[id])ITEMN[id]=g?g.name:ci[0]||RECIPE_ITEMN[id]||\"#\"+id;if(!(id in NPCSELL))NPCSELL[id]=null;if(!ITEMTYPE[id])ITEMTYPE[id]=g?\"a\":ci[1]===\"Costume\"?\"o\":\"e\";\n"
                "    const x=ITEM_INFO[id]=ITEM_INFO[id]||{};x.d=x.d||[];mobs.forEach(mid=>{const l=LOOT[mid]=LOOT[mid]||[null,0,0,[]];if(!l[3].some(d=>d[0]===+id)){l[3].push([+id,null]);l[2]++}\n"
                "      if(!x.d.some(r=>r[0]===mid))x.d.push([mid,\"\",0,CLIENT.dropKind[mid]||\"normal\",null])})});\n"
                "  // drops the database has that Global doesn't: out of the monster's loot and the item's sources\n"
                "  Object.entries(CLIENT.noDrops).forEach(([id,mobs])=>{const x=ITEM_INFO[id];mobs.forEach(mid=>{const l=LOOT[mid];\n"
                "    if(l){const n=l[3].length;l[3]=l[3].filter(d=>d[0]!==+id);l[2]-=n-l[3].length}if(x&&x.d)x.d=x.d.filter(r=>r[0]!==mid)})});\n"
                "  // every monster's level as the client spawns it; the drop lists name a monster as the monster list does, or as the client does\n"
                "  const byMob=new Map(MOBS.map(m=>[m.id,m]));Object.entries(CLIENT.mobLv).forEach(([id,[n,lv]])=>{const m=byMob.get(+id);if(m)m.lv=lv});\n"
                "  // each enhanced or boss monster's tag, naming its base as the client does\n"
                "  Object.entries(CLIENT.mobVar).forEach(([id,[k,b]])=>{const n=(CLIENT.mobLv[b]||[])[0];if(n)MOB_VARIANT[id]=k+\" \"+n});\n"
                "  Object.values(ITEM_INFO).forEach(x=>(x.d||[]).forEach(r=>{const m=byMob.get(r[0]),c=CLIENT.mobLv[r[0]];\n"
                "    if(m){r[1]=m.name;r[2]=m.lv}else if(c){r[1]=c[0];r[2]=c[1]}}));\n"
                "  Object.entries(CLIENT.items).forEach(([id,[n,c,t]])=>{if(!CLIENT_ITEMS[id])CLIENT_ITEMS[id]=[n,c];if(t&&!ITEM_TEXT[id])ITEM_TEXT[id]=t});\n"
                "  Object.entries(CLIENT.recipeNames).forEach(([id,n])=>{if(n&&!RECIPE_ITEMN[id])RECIPE_ITEMN[id]=n});\n"
                "  // the headgear NPCs make: their quest, the NPC's exchange, or who makes it, as its Where to get when the database names none\n"
                "  CLIENT.recipes.forEach(r=>{const x=ITEM_INFO[r.id]=ITEM_INFO[r.id]||{};if(!(x.q||[]).length)x.q=[r.swap?`${r.npc[0]}'s ${r.swap}`:typeof r.quest===\"string\"?r.quest:`Made by ${r.npc[0]}`]});\n"
                "  // the database's sheets stay as the fallback for what the client has no picture for (js/build-ui.js iconHtml)\n"
                "  Object.entries(CLIENT.art).forEach(([k,s])=>{if(s.ids.length){if(ICON_SHEETS[k])ICON_SHEETS[k+\"Db\"]=ICON_SHEETS[k];ICON_SHEETS[k]=s}})})();\n")
    print(f"{len(text)} texts, {len(fix)} fixes, {len(gear)} new gear ({', '.join(g['name'] for g in gear)}), {len(items)} new items, "
          f"{len(mobs)} new monsters ({', '.join(m['name'] for m in mobs)}); pictures: "
          + ", ".join(f"{len(s['ids'])} of {wanted[k]} {k}" for k, s in art.items()))
    for r in recipes:
        fee = f", {r['fee']:,}z" if r.get("fee") else ""
        print(f"  recipe: {r['npc'][0]} ({r['npc'][1]}) makes {r['id']} from {r['mats']}{fee}")
    print(f"  {len(new_cards)} new cards ({', '.join(c['name'] for c in new_cards)}); bonus lines added from the client's text to {len(extra)} items:")
    for i, g in extra.items():
        print(f"    {i}: {json.dumps(g)}")
    for k in ("name", "slots", "lv", "def", "atk", "matk", "wlv", "w"):
        n = [f"{i}" for i, f in fix.items() if k in f]
        if n:
            print(f"  {k} differs: {len(n)} ({', '.join(n[:15])}{'…' if len(n) > 15 else ''})")
    for name, bad in unread.items():
        print(f"  {name}: not read into bonus lines: {' | '.join(bad)}")
    if skipped:
        print(f"  gear left for the database: {', '.join(skipped)}")


if __name__ == "__main__":
    main()
