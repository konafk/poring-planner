"""Export the game's own affix (random option) wording into data/affixnames.js.

The client's data.grf has data\\luafiles514\\lua files\\datainfo\\addrandomoptionnametable_enus.lub: each option's enum name
(VAR_MAXHPAMOUNT) and the text the item window shows for it ("MHP +%d"). The planner's affixes (build.js OPTIONS, keyed as
affixOpt names them) are matched to those enum names here, and the file holds {planner key: game text}; build.js shows the text
in the affix lists and fills %d with the value ("MHP +213", "Damage Taken from Insect Monsters -7%"). Affixes the game has no
text for (Physical damage %, Ignore DEF %, the size and element Ignore Def ones) keep the planner's own label.

Usage: python tools/export_affixnames.py [path to data.grf]
"""
import json, os, re, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from export_spawns import DATA, grf_file  # noqa: E402

GRF = sys.argv[1] if len(sys.argv) > 1 else "C:/Gravity/RagnarokZero/data.grf"
NAME = "data\\luafiles514\\lua files\\datainfo\\addrandomoptionnametable_enus.lub"

ELE = {"neutral": "NOTHING", "water": "WATER", "earth": "GROUND", "fire": "FIRE", "wind": "WIND", "poison": "POISON",
       "holy": "SAINT", "shadow": "DARKNESS", "ghost": "TELEKINESIS", "undead": "UNDEAD"}
RACE = {"formless": "NOTHING", "undead": "UNDEAD", "brute": "ANIMAL", "plant": "PLANT", "insect": "INSECT", "fish": "FISHS",
        "demon": "DEVIL", "demi_human": "HUMAN", "angel": "ANGEL", "dragon": "DRAGON"}
SIZE = {"small": "SMALL", "medium": "MIDIUM", "large": "LARGE"}  # MIDIUM: the client's spelling
KIND = {"normal": "NORMAL", "boss": "BOSS"}


def keys():
    """planner key -> client enum name"""
    k = {"atk": "VAR_ATTPOWER", "atk_percent": "VAR_ATKPERCENT", "matk": "VAR_ATTMPOWER", "matk_percent": "VAR_MAGICATKPERCENT",
         "aspd": "VAR_PLUSASPD", "aspd_percent": "VAR_PLUSASPDPERCENT", "hit": "VAR_HITSUCCESSVALUE", "flee": "VAR_AVOIDSUCCESSVALUE",
         "crit": "VAR_CRITICALSUCCESSVALUE", "crit_damage_percent": "DAMAGE_CRI_TARGET", "heal_percent": "HEAL_VALUE",
         "heal_received_percent": "HEAL_MODIFY_PERCENT", "cast_time_variable_percent": "DEC_SPELL_CAST_TIME",
         "after_cast_delay_percent": "DEC_SPELL_DELAY_TIME", "sp_cost_percent": "DEC_SP_CONSUMPTION",
         "hp": "VAR_MAXHPAMOUNT", "sp": "VAR_MAXSPAMOUNT", "hp_percent": "VAR_MAXHPPERCENT", "sp_percent": "VAR_MAXSPPERCENT",
         "hp_recovery_percent": "VAR_HPACCELERATION", "sp_recovery_percent": "VAR_SPACCELERATION",
         "def": "VAR_ITEMDEFPOWER", "mdef": "VAR_MDEFPOWER", "ranged_damage_percent": "RANGE_ATTACK_DAMAGE_TARGET",
         "melee_damage_percent": "MELEE_ATTACK_DAMAGE_TARGET"}
    for s in ("str", "agi", "vit", "int", "dex", "luk"):
        k[s] = f"VAR_{s.upper()}AMOUNT"
    for e, c in ELE.items():
        k[f"dmg_ele_{e}"] = f"DAMAGE_PROPERTY_{c}_TARGET"; k[f"pres_ele_{e}"] = f"DAMAGE_PROPERTY_{c}_USER"
        k[f"mdmg_ele_{e}"] = f"MDAMAGE_PROPERTY_{c}_TARGET"; k[f"mres_ele_{e}"] = f"MDAMAGE_PROPERTY_{c}_USER"
        k[f"res_ele_{e}"] = f"ATTR_TOLERACE_{c}"; k[f"mele_{e}"] = f"ADDSKILLMDAMAGE_{c}"
    for r, c in RACE.items():
        k[f"dmg_race_{r}"] = f"RACE_DAMAGE_{c}"; k[f"mdmg_race_{r}"] = f"RACE_MDAMAGE_{c}"
        # "Damage Taken from Insect Monsters -7%", as the item window shows the race resistance an affix rolls
        k[f"res_race_{r}"] = f"RACE_TOLERACE_{c}"
        k[f"ign_def_race_{r}"] = f"RACE_IGNORE_DEF_PERCENT_{c}"; k[f"ign_mdef_race_{r}"] = f"RACE_IGNORE_MDEF_PERCENT_{c}"
    for z, c in SIZE.items():
        k[f"dmg_size_{z}"] = f"DAMAGE_SIZE_{c}_TARGET"; k[f"res_size_{z}"] = f"DAMAGE_SIZE_{c}_USER"
        k[f"mdmg_size_{z}"] = f"MDAMAGE_SIZE_{c}_TARGET"
    for t, c in KIND.items():
        k[f"dmg_kind_{t}"] = f"CLASS_DAMAGE_{c}_TARGET"; k[f"mdmg_kind_{t}"] = f"CLASS_MDAMAGE_{c}"
        k[f"ign_def_kind_{t}"] = f"CLASS_IGNORE_DEF_PERCENT_{c}"; k[f"ign_mdef_kind_{t}"] = f"CLASS_IGNORE_MDEF_PERCENT_{c}"
    return k


def table(raw):
    """enum name -> text, from the compiled Lua's strings: each enum name followed by its text (a few have none)"""
    s = [m.decode("utf-8") for m in re.findall(rb"[\x20-\x7e]{2,}", raw)]
    out, i = {}, s.index("EnumVAR") + 1
    while i < len(s) and s[i] != "EnumVAR_LAST":
        n = s[i]; i += 1
        if i < len(s) and not re.fullmatch(r"[A-Z][A-Z0-9_]+", s[i]):
            out[n] = s[i]; i += 1
    return out


def main():
    t = table(grf_file(GRF, NAME))
    out, miss = {}, []
    for k, v in keys().items():
        if v in t:
            # "ASPD +%d%% (After Attack Delay Reduction)": the window says it, the planner's lists keep it short
            out[k] = re.sub(r"\s*\(After Attack Delay Reduction\)", "", t[v])
        else:
            miss.append(f"{k} ({v})")
    if miss:
        raise SystemExit("not in the client's table: " + ", ".join(miss))
    with open(os.path.join(DATA, "affixnames.js"), "w", encoding="utf-8", newline="\r\n") as f:
        f.write("// The game's wording for each affix, from the client's addrandomoptionnametable_enus.lub (tools/export_affixnames.py):\n")
        f.write("// planner affix key -> the item window's text, %d the value and %% a percent sign.\n")
        f.write("const AFFIX_NAMES=" + json.dumps(out, ensure_ascii=False, separators=(",", ":")) + ";\n")
    print(f"{len(out)} affix names")


if __name__ == "__main__":
    main()
