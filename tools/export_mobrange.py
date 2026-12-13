"""Build data/mobrange.js: each monster's attack range in cells (MOBRANGE), for the cards that cut ranged damage taken (Horn,
Alligator, Jeniffer) and reflect melee damage (High Orc, Orc Lord).

    python tools/export_mobrange.py            # fetch mob_db.yml if it isn't cached, then write data/mobrange.js
    python tools/export_mobrange.py --refresh  # fetch it again

The client has no monster attack ranges (they live on the game server). They come from rAthena's pre-renewal mob_db.yml
(AttackRange), the file tools/export_mobskills.py reads for MOBASSIST, cached in tools/cache/ (gitignored). A normal attack from 4
cells or more is ranged (rAthena: a range under 4 is short). Only the monster ids in data/mobs.js are kept; Zero's own monsters
(Boulder Dwarves ...) and its enhanced versions aren't in rAthena, so they have no range (null: neither card counts against them).
"""
import os, re, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from export_mobskills import fetch, our_ids  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PATH = os.path.join(ROOT, "data", "mobrange.js")


def ranges(text, ids):
    """{id: attack range} for the ids rAthena has (a missing AttackRange is rAthena's default, 0)"""
    out = {}
    for block in re.split(r"\n  - Id: ", text)[1:]:
        mid = int(block.split("\n", 1)[0])
        if mid in ids:
            r = re.search(r"\n    AttackRange: (\d+)", block)
            out[mid] = int(r.group(1)) if r else 0
    return out


def main():
    rng = ranges(fetch("mob_db.yml", "--refresh" in sys.argv), our_ids())
    body = ",".join(f"{k}:{v}" for k, v in sorted(rng.items()))
    with open(PATH, "w", encoding="utf-8", newline="\n") as f:
        f.write("// Monster attack range in cells, from rAthena's pre-renewal mob_db.yml (tools/export_mobrange.py). 4 or more is a ranged\n")
        f.write("// attack. Monsters it doesn't have (Zero's own, the enhanced versions) aren't listed: their range isn't known\n")
        f.write("const MOBRANGE={" + body + "};\n")
    print(f"{len(rng)} monsters, {sum(1 for v in rng.values() if v >= 4)} ranged", file=sys.stderr)


if __name__ == "__main__":
    main()
